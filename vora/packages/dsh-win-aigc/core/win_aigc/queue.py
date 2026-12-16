"""Persistent single-GPU FIFO job queue with crash recovery and engine-agnostic scheduling."""

from __future__ import annotations

import pathlib
import random
import threading
import time
import uuid
from typing import Any, Callable

from win_aigc.engines.base import Engine, EngineJobRef, GenerateRequest, JobKind, LoraItem
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, query_gpu
from win_aigc.runner import (
    META_LAST_GPU_AFTER_FREE_MIB,
    META_LAST_GPU_ENGINE,
    META_LAST_GPU_WORKFLOW,
    prepare_gpu_for,
)
from win_aigc.store import CoreStore

META_QUEUE_PAUSED = "queue_paused"


def _parse_loras(raw_loras: Any) -> tuple[LoraItem, ...]:
    if not raw_loras:
        return ()
    if not isinstance(raw_loras, list):
        raise CoreError("invalid_params", "loras 参数必须是数组")
    items: list[LoraItem] = []
    for entry in raw_loras:
        if not isinstance(entry, dict) or not str(entry.get("name", "")).strip():
            raise CoreError("invalid_params", "LoRA 项必须包含非空的 name 字段")
        try:
            weight = float(entry.get("weight", 1.0))
        except (TypeError, ValueError) as exc:
            raise CoreError("invalid_params", f"LoRA 权重无效：{entry.get('weight')}") from exc
        items.append(LoraItem(name=str(entry["name"]).strip(), weight=weight))
    return tuple(items)


def _request_from_job(
    job: dict[str, Any],
    *,
    output_dir: pathlib.Path,
    input_image_path: pathlib.Path | None,
) -> GenerateRequest:
    params = dict(job["params"])
    loras = _parse_loras(params.get("loras"))
    return GenerateRequest(
        kind=job["kind"],
        prompt=str(params.get("prompt", "")),
        output_dir=output_dir,
        workflow_id=job["workflow_id"],
        seed=int(params["seed"]) if params.get("seed") is not None else None,
        width=int(params["width"]) if params.get("width") is not None else None,
        height=int(params["height"]) if params.get("height") is not None else None,
        steps=int(params["steps"]) if params.get("steps") is not None else None,
        cfg=float(params["cfg"]) if params.get("cfg") is not None else None,
        sampler=str(params["sampler"]) if params.get("sampler") is not None else None,
        scheduler=str(params["scheduler"]) if params.get("scheduler") is not None else None,
        loras=loras,
        frames=int(params["frames"]) if params.get("frames") is not None else None,
        shift=str(params["shift"]) if params.get("shift") is not None else None,
        audio=str(params["audio"]) if params.get("audio") is not None else None,
        input_image_path=input_image_path,
        client_tag=str(job["id"]),
    )


class JobQueue:
    """Single-GPU persistent FIFO queue operating strictly through the Engine protocol."""

    def __init__(
        self,
        store: CoreStore,
        engines: dict[str, Engine],
        *,
        gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
        poll_interval_s: float = 0.5,
        vram_retry_interval_s: float = 3.0,
        external_retry_interval_s: float = 2.0,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        self.store = store
        self.engines = engines
        self._gpu_query_fn = gpu_query_fn
        self._poll_interval_s = poll_interval_s
        self._vram_retry_interval_s = vram_retry_interval_s
        self._external_retry_interval_s = external_retry_interval_s
        self._clock_fn = clock_fn

        self._state_lock = threading.RLock()
        self._cancel_lock = threading.Lock()
        self._wakeup = threading.Event()
        self._stop_event = threading.Event()
        self._worker: threading.Thread | None = None

        self._paused: bool = self.store.get_meta(META_QUEUE_PAUSED, "0") == "1"
        self._releasing: bool = False
        self._active_job_id: str | None = None
        self._active_engine: Engine | None = None
        self._active_ref: EngineJobRef | None = None
        self._cancel_requested: set[str] = set()
        self._recovered_active: list[tuple[dict[str, Any], Engine, EngineJobRef]] = []

    @property
    def paused(self) -> bool:
        with self._state_lock:
            return self._paused

    @property
    def active_job_id(self) -> str | None:
        with self._state_lock:
            return self._active_job_id

    def select_engine(self, kind: JobKind) -> Engine:
        for engine in self.engines.values():
            if kind in engine.supported_kinds:
                return engine
        raise CoreError("engine_not_found", f"没有支持 {kind} 的已注册引擎", {"kind": kind})

    def start(self) -> None:
        """Reconcile any crashed running jobs, then launch the background FIFO worker."""
        self.store.cleanup_temp_files()
        self.recover_on_startup()
        with self._state_lock:
            if self._worker is not None and self._worker.is_alive():
                return
            self._stop_event.clear()
            self._worker = threading.Thread(
                target=self._worker_loop,
                name="win-aigc-queue",
                daemon=True,
            )
            self._worker.start()

    def stop(self, timeout_s: float = 5.0) -> None:
        """Stop the worker thread and shut down core-owned local child processes."""
        self._stop_event.set()
        self._wakeup.set()
        worker = self._worker
        if worker is not None and worker.is_alive():
            worker.join(timeout=timeout_s)
        for engine in self.engines.values():
            try:
                engine.shutdown()
            except Exception:
                pass

    def recover_on_startup(self) -> list[dict[str, Any]]:
        """Inspect persisted `running` jobs from a previous run without ever auto-restarting them.

        - If `engine_ref` is missing, attempt engine-side lookup via `client_tag`.
        - Poll the engine: if still running, reattach for continued polling; if completed,
          atomically ingest the asset; if gone or failed, mark `failed` (`job_interrupted`).
        """
        running_jobs = self.store.list_jobs_by_status("running")
        outcomes: list[dict[str, Any]] = []

        for job in running_jobs:
            job_id = str(job["id"])
            engine = self.engines.get(str(job["engine"]))
            if engine is None:
                self.store.update_job(
                    job_id,
                    status="failed",
                    queue_reason=None,
                    error_code="job_interrupted",
                    error_detail="生成中断：重启后找不到原执行引擎",
                    finished_at=time.time(),
                )
                outcomes.append({"job_id": job_id, "action": "failed_no_engine"})
                continue

            engine_ref = job.get("engine_ref")
            ref: EngineJobRef | None = None
            if not engine_ref:
                ref = engine.find_submitted(
                    job_id,
                    output_dir=self.store.temp_dir,
                    workflow_id=str(job["workflow_id"]),
                    params=dict(job["params"]),
                )
                if ref is None:
                    self.store.update_job(
                        job_id,
                        status="failed",
                        queue_reason=None,
                        error_code="job_interrupted",
                        error_detail="生成中断：核心异常退出前未能确认任务已提交至引擎",
                        finished_at=time.time(),
                    )
                    outcomes.append({"job_id": job_id, "action": "failed_unconfirmed"})
                    continue
                self.store.update_job(job_id, engine_ref=ref.ref_id)
                job = self.store.get_job(job_id) or job
            else:
                ref = engine.reattach(
                    str(engine_ref),
                    output_dir=self.store.temp_dir,
                    workflow_id=str(job["workflow_id"]),
                    params=dict(job["params"]),
                )

            try:
                poll_res = engine.poll(ref)
            except CoreError as exc:
                self.store.update_job(
                    job_id,
                    status="failed",
                    queue_reason=None,
                    error_code="job_interrupted",
                    error_detail=f"生成中断：{exc.message}",
                    finished_at=time.time(),
                )
                outcomes.append({"job_id": job_id, "action": "failed_poll_error"})
                continue

            if poll_res.status == "running":
                with self._state_lock:
                    self._recovered_active.append((job, engine, ref))
                    if self._active_job_id is None:
                        self._active_job_id = job_id
                        self._active_engine = engine
                        self._active_ref = ref
                self.store.update_job(job_id, progress=poll_res.progress)
                outcomes.append({"job_id": job_id, "action": "reattached"})
            elif poll_res.status == "succeeded":
                self._finalize_succeeded(job, engine, ref, poll_res)
                outcomes.append({"job_id": job_id, "action": "ingested"})
            elif poll_res.status == "canceled":
                self.store.update_job(
                    job_id,
                    status="canceled",
                    queue_reason=None,
                    finished_at=time.time(),
                )
                outcomes.append({"job_id": job_id, "action": "canceled"})
            else:
                err = poll_res.error
                if not isinstance(err, CoreError):
                    err = CoreError("job_interrupted", "生成中断")
                self.store.update_job(
                    job_id,
                    status="failed",
                    queue_reason=None,
                    error_code=err.code,
                    error_detail=err.message,
                    finished_at=time.time(),
                )
                outcomes.append({"job_id": job_id, "action": "failed_lost"})

        return outcomes

    def pause(self) -> bool:
        with self._state_lock:
            self._paused = True
            self.store.set_meta(META_QUEUE_PAUSED, "1")
            return self._paused

    def resume(self) -> bool:
        with self._state_lock:
            self._paused = False
            self.store.set_meta(META_QUEUE_PAUSED, "0")
        self._wakeup.set()
        return False

    def queue_summary(self) -> dict[str, Any]:
        counts = self.store.count_jobs_by_status()
        with self._state_lock:
            paused = self._paused
            active_id = self._active_job_id
        return {
            "paused": paused,
            "active_job_id": active_id,
            "queued": counts.get("queued", 0),
            "running": counts.get("running", 0),
            "succeeded": counts.get("succeeded", 0),
            "failed": counts.get("failed", 0),
            "canceled": counts.get("canceled", 0),
        }

    def release_engine(self, engine_id: str) -> dict[str, Any]:
        """Release VRAM on a specific engine; reject when any job is currently running."""
        engine = self.engines.get(engine_id)
        if engine is None:
            raise CoreError("engine_not_found", f"找不到引擎：{engine_id}", {"engine_id": engine_id})

        with self._state_lock:
            running = self.store.list_jobs_by_status("running")
            active_id = self._active_job_id or (str(running[0]["id"]) if running else None)
            if active_id is not None:
                raise CoreError(
                    "engine_busy",
                    "当前有任务正在生成，无法释放显存，请等待完成或先取消任务",
                    {"active_job_id": active_id},
                )
            if self._releasing:
                raise CoreError("engine_busy", "正在释放显存，请稍候", {"engine_id": engine_id})
            self._releasing = True

        try:
            res = engine.release()
            if res.released:
                if self.store.get_meta(META_LAST_GPU_ENGINE) == engine_id:
                    self.store.delete_meta(META_LAST_GPU_ENGINE)
                    self.store.delete_meta(META_LAST_GPU_WORKFLOW)
                if res.free_mib is not None:
                    self.store.set_meta(META_LAST_GPU_AFTER_FREE_MIB, str(res.free_mib))
            return {"engine_id": engine_id, **res.to_dict()}
        finally:
            with self._state_lock:
                self._releasing = False
            self._wakeup.set()

    def submit_jobs(
        self,
        *,
        request_id: str,
        kind: str,
        prompt: str,
        count: int = 1,
        workflow_id: str | None = None,
        width: int | None = None,
        height: int | None = None,
        steps: int | None = None,
        cfg: float | None = None,
        sampler: str | None = None,
        scheduler: str | None = None,
        loras: Any = None,
        frames: int | None = None,
        shift: str | None = None,
        audio: str | None = None,
        seed: int | None = None,
        input_asset_id: str | None = None,
        source: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Validate and idempotently enqueue 1..N generation jobs."""
        req_id = str(request_id or "").strip()
        if not req_id:
            raise CoreError("invalid_params", "提交任务必须提供非空的 request_id")

        existing = self.store.find_jobs_by_request_id(req_id)
        if existing is not None:
            return {
                "batch_id": existing[0],
                "jobs": existing[1],
                "deduplicated": True,
            }

        if kind not in ("image", "video"):
            raise CoreError("invalid_params", f"不支持的任务类型：{kind}（仅支持 image 或 video）")
        job_kind: JobKind = kind  # type: ignore[assignment]

        try:
            n_count = int(count)
        except (TypeError, ValueError) as exc:
            raise CoreError("invalid_params", f"生成数量无效：{count}") from exc

        if job_kind == "image":
            if n_count < 1 or n_count > 8:
                raise CoreError("invalid_params", f"单次生图张数须在 1–8 之间，当前为 {n_count}")
        elif n_count != 1:
            raise CoreError("invalid_params", f"单次图生视频仅支持提交 1 段，当前为 {n_count}")

        if source is not None and not isinstance(source, dict):
            raise CoreError("invalid_params", "source 字段必须是 JSON 对象")

        parsed_loras = _parse_loras(loras)
        input_image_path: pathlib.Path | None = None
        if job_kind == "video":
            if not input_asset_id or not str(input_asset_id).strip():
                raise CoreError("invalid_params", "图生视频必须提供首帧成品编号 input_asset_id")
            asset = self.store.get_asset(str(input_asset_id).strip())
            if asset is None:
                raise CoreError(
                    "asset_not_found",
                    f"找不到首帧成品：{input_asset_id}",
                    {"asset_id": str(input_asset_id)},
                )
            if asset["kind"] != "image":
                raise CoreError(
                    "invalid_params",
                    f"图生视频的首帧必须是图片成品，{input_asset_id} 的类型为 {asset['kind']}",
                )
            input_image_path = self.store.resolve_asset_path(asset)
            input_asset_id = str(asset["id"])
        else:
            input_asset_id = None

        engine = self.select_engine(job_kind)

        # Fix concrete seeds at submission time so every persisted job records exact execution params.
        base_seed = int(seed) if seed is not None else random.randint(1, 2**31 - 1 - n_count)
        first_req = GenerateRequest(
            kind=job_kind,
            prompt=str(prompt or ""),
            output_dir=self.store.temp_dir,
            workflow_id=workflow_id,
            seed=base_seed,
            width=width,
            height=height,
            steps=steps,
            cfg=cfg,
            sampler=sampler,
            scheduler=scheduler,
            loras=parsed_loras,
            frames=frames,
            shift=shift,
            audio=audio,
            input_image_path=input_image_path,
        )
        validation = engine.validate(first_req)
        if not validation.ok:
            assert isinstance(validation.error, CoreError)
            raise validation.error

        items: list[dict[str, Any]] = []
        for idx in range(n_count):
            item_seed = base_seed + idx if seed is not None else random.randint(1, 2**31 - 1)
            if idx == 0:
                item_seed = int(validation.resolved_params.get("seed", base_seed))
            item_params = dict(validation.resolved_params)
            item_params["seed"] = item_seed
            item_params["workflow_hash"] = validation.workflow_hash
            item_params["min_free_vram_mib"] = validation.min_free_vram_mib
            items.append(
                {
                    "kind": job_kind,
                    "engine": engine.engine_id,
                    "workflow_id": validation.workflow_id,
                    "params": item_params,
                    "input_asset_id": input_asset_id,
                    "source": source,
                }
            )

        batch_id, jobs, deduplicated = self.store.create_job_batch(
            request_id=req_id,
            items=items,
        )
        if not deduplicated:
            self._wakeup.set()
        return {
            "batch_id": batch_id,
            "jobs": jobs,
            "deduplicated": deduplicated,
        }

    def retry_job(
        self,
        job_id: str,
        *,
        request_id: str | None = None,
        new_seed: bool = False,
    ) -> dict[str, Any]:
        """Create a brand-new queued job from an existing job's parameters; original stays intact."""
        original = self.store.get_job(job_id)
        if original is None:
            raise CoreError("job_not_found", f"找不到任务：{job_id}", {"job_id": job_id})

        params = dict(original["params"])
        req_id = (request_id or "").strip() or f"retry_{job_id}_{uuid.uuid4().hex[:8]}"
        res = self.submit_jobs(
            request_id=req_id,
            kind=str(original["kind"]),
            prompt=str(params.get("prompt", "")),
            count=1,
            workflow_id=str(original["workflow_id"]),
            width=params.get("width"),
            height=params.get("height"),
            steps=params.get("steps"),
            cfg=params.get("cfg"),
            sampler=params.get("sampler"),
            scheduler=params.get("scheduler"),
            loras=params.get("loras"),
            frames=params.get("frames"),
            shift=params.get("shift"),
            audio=params.get("audio"),
            seed=None if new_seed else params.get("seed"),
            input_asset_id=original.get("input_asset_id"),
            source=original.get("source"),
        )
        return {
            "batch_id": res["batch_id"],
            "job": res["jobs"][0],
            "jobs": res["jobs"],
            "deduplicated": res["deduplicated"],
        }

    def cancel_job(self, job_id: str) -> dict[str, Any]:
        """Cancel a queued or running job and wait for engine confirmation when active."""
        engine_to_cancel: Engine | None = None
        ref_to_cancel: EngineJobRef | None = None

        with self._state_lock:
            job = self.store.get_job(job_id)
            if job is None:
                raise CoreError("job_not_found", f"找不到任务：{job_id}", {"job_id": job_id})
            status = str(job["status"])
            if status == "canceled":
                return job
            if status in ("succeeded", "failed"):
                raise CoreError(
                    "job_not_cancelable",
                    "任务已结束，无法取消",
                    {"job_id": job_id, "status": status},
                )
            if status == "queued":
                self.store.update_job(
                    job_id,
                    status="canceled",
                    queue_reason=None,
                    finished_at=time.time(),
                )
                updated = self.store.get_job(job_id)
                assert updated is not None
                return updated

            # Running job
            self._cancel_requested.add(job_id)
            if self._active_job_id == job_id:
                engine_to_cancel = self._active_engine
                ref_to_cancel = self._active_ref

        if engine_to_cancel is not None and ref_to_cancel is not None:
            with self._cancel_lock:
                engine_to_cancel.cancel(ref_to_cancel)

        self._wakeup.set()

        # Wait briefly for worker loop to confirm engine stop and persist canceled state.
        deadline = self._clock_fn() + 5.0
        while self._clock_fn() < deadline:
            current = self.store.get_job(job_id)
            if current is not None and current["status"] in ("canceled", "succeeded", "failed"):
                return current
            time.sleep(0.05)

        current = self.store.get_job(job_id)
        assert current is not None
        return current

    def _worker_loop(self) -> None:
        while not self._stop_event.is_set():
            # First finish polling any job reattached during startup recovery.
            recovered_item: tuple[dict[str, Any], Engine, EngineJobRef] | None = None
            with self._state_lock:
                if self._recovered_active:
                    recovered_item = self._recovered_active.pop(0)
            if recovered_item is not None:
                job, engine, ref = recovered_item
                self._run_poll_phase(job, engine, ref)
                continue

            with self._state_lock:
                if self._paused or self._releasing:
                    should_wait = True
                else:
                    should_wait = False
            if should_wait:
                self._wait(0.5)
                continue

            next_job = self.store.get_next_queued_job()
            if next_job is None:
                self._wait(1.0)
                continue

            wait_s = self._attempt_start_job(next_job)
            if wait_s > 0:
                self._wait(wait_s)

    def _wait(self, seconds: float) -> None:
        self._wakeup.wait(timeout=seconds)
        self._wakeup.clear()

    def _set_queue_reason_if_changed(self, job: dict[str, Any], reason: str) -> None:
        if job.get("queue_reason") != reason:
            self.store.update_job(str(job["id"]), queue_reason=reason)

    def _attempt_start_job(self, job: dict[str, Any]) -> float:
        """Prepare GPU, transition queued -> running, submit, and poll to completion.

        Returns a positive backoff duration (seconds) when the job should stay queued
        (e.g. insufficient VRAM or external engine activity), or 0 when handled.
        """
        job_id = str(job["id"])
        engine = self.engines.get(str(job["engine"]))
        if engine is None:
            self.store.update_job(
                job_id,
                status="failed",
                queue_reason=None,
                error_code="engine_not_found",
                error_detail=f"找不到已注册的执行引擎：{job['engine']}",
                finished_at=time.time(),
            )
            return 0.0

        input_image_path: pathlib.Path | None = None
        if job["kind"] == "video":
            input_id = job.get("input_asset_id")
            asset = self.store.get_asset(str(input_id)) if input_id else None
            if asset is None:
                self.store.update_job(
                    job_id,
                    status="failed",
                    queue_reason=None,
                    error_code="asset_not_found",
                    error_detail=f"首帧图片已不存在或已被删除：{input_id}",
                    finished_at=time.time(),
                )
                return 0.0
            try:
                input_image_path = self.store.resolve_asset_path(asset)
            except CoreError as exc:
                self.store.update_job(
                    job_id,
                    status="failed",
                    queue_reason=None,
                    error_code=exc.code,
                    error_detail=exc.message,
                    finished_at=time.time(),
                )
                return 0.0

        min_free_mib = int(job["params"].get("min_free_vram_mib", 0))
        try:
            prepare_gpu_for(
                self.store,
                self.engines,
                engine,
                str(job["workflow_id"]),
                min_free_mib,
                gpu_query_fn=self._gpu_query_fn,
            )
        except CoreError as exc:
            if exc.code == "insufficient_vram":
                self._set_queue_reason_if_changed(job, exc.message)
                return self._vram_retry_interval_s
            if exc.code in ("engine_busy_external", "comfyui_busy_external"):
                self._set_queue_reason_if_changed(job, exc.message)
                return self._external_retry_interval_s
            self.store.update_job(
                job_id,
                status="failed",
                queue_reason=None,
                error_code=exc.code,
                error_detail=exc.message,
                finished_at=time.time(),
            )
            return 0.0

        # Re-verify state right before committing queued -> running.
        with self._state_lock:
            if self._stop_event.is_set() or self._paused or self._releasing:
                return 0.2
            fresh = self.store.get_job(job_id)
            if fresh is None or fresh["status"] != "queued":
                return 0.0
            started_ts = time.time()
            self.store.update_job(
                job_id,
                status="running",
                queue_reason=None,
                started_at=started_ts,
            )
            self._active_job_id = job_id
            self._active_engine = engine
            self._active_ref = None
            self._cancel_requested.discard(job_id)

        if engine.uses_gpu:
            self.store.set_meta(META_LAST_GPU_ENGINE, engine.engine_id)
            self.store.set_meta(META_LAST_GPU_WORKFLOW, str(job["workflow_id"]))

        req = _request_from_job(
            job,
            output_dir=self.store.temp_dir,
            input_image_path=input_image_path,
        )

        ref: EngineJobRef | None = None
        try:
            ref = engine.submit(req)
        except CoreError as exc:
            if exc.code in ("comfyui_busy_external", "engine_busy_external"):
                # External task slipped in right before submit; keep queued cleanly.
                self.store.update_job(
                    job_id,
                    status="queued",
                    started_at=None,
                    queue_reason=exc.message,
                )
                self._clear_active()
                return self._external_retry_interval_s

            # Ambiguous submit: check whether the engine actually received our tagged request.
            recovered = engine.find_submitted(
                job_id,
                output_dir=self.store.temp_dir,
                workflow_id=str(job["workflow_id"]),
                params=dict(job["params"]),
            )
            if recovered is not None:
                ref = recovered
            else:
                self.store.update_job(
                    job_id,
                    status="failed",
                    error_code=exc.code,
                    error_detail=exc.message,
                    finished_at=time.time(),
                )
                self._clear_active()
                return 0.0
        except Exception as exc:
            self.store.update_job(
                job_id,
                status="failed",
                error_code="generation_failed",
                error_detail=f"提交任务时发生未知错误：{exc}",
                finished_at=time.time(),
            )
            self._clear_active()
            return 0.0

        updated_params = dict(job["params"])
        updated_params.update(ref.resolved_params)
        updated_params["workflow_hash"] = ref.workflow_hash or updated_params.get("workflow_hash", "")
        updated_params["engine_version"] = ref.engine_version or updated_params.get("engine_version", "")
        self.store.update_job(job_id, engine_ref=ref.ref_id, params=updated_params)

        with self._state_lock:
            self._active_ref = ref
            cancel_now = job_id in self._cancel_requested
        if cancel_now:
            with self._cancel_lock:
                try:
                    engine.cancel(ref)
                except CoreError:
                    pass

        latest_job = self.store.get_job(job_id) or job
        self._run_poll_phase(latest_job, engine, ref)
        return 0.0

    def _clear_active(self) -> None:
        with self._state_lock:
            if self._active_job_id is not None:
                self._cancel_requested.discard(self._active_job_id)
            self._active_job_id = None
            self._active_engine = None
            self._active_ref = None

    def _finalize_succeeded(
        self,
        job: dict[str, Any],
        engine: Engine,
        ref: EngineJobRef,
        poll_res: Any,
    ) -> None:
        job_id = str(job["id"])
        if poll_res.output_path is None:
            self.store.update_job(
                job_id,
                status="failed",
                queue_reason=None,
                error_code="output_missing",
                error_detail="引擎报告完成但未返回成品文件",
                finished_at=time.time(),
            )
            return

        thumb_source: pathlib.Path | None = None
        if job["kind"] == "video" and job.get("input_asset_id"):
            in_asset = self.store.get_asset(str(job["input_asset_id"]), include_deleted=True)
            if in_asset is not None:
                try:
                    thumb_source = self.store.resolve_asset_path(in_asset)
                except CoreError:
                    thumb_source = None

        try:
            self.store.ingest_asset(
                poll_res.output_path,
                kind=str(job["kind"]),
                origin="generated",
                job_id=job_id,
                move_source=True,
                fallback_width=int(job["params"].get("width", 0)),
                fallback_height=int(job["params"].get("height", 0)),
                fallback_duration_ms=poll_res.media_info.get("duration_ms"),
                thumb_source_path=thumb_source,
                complete_job=True,
            )
        except CoreError as exc:
            self.store.update_job(
                job_id,
                status="failed",
                queue_reason=None,
                error_code=exc.code,
                error_detail=exc.message,
                finished_at=time.time(),
            )
            return

        if engine.uses_gpu:
            try:
                after_gpu = self._gpu_query_fn()
                self.store.set_meta(META_LAST_GPU_AFTER_FREE_MIB, str(after_gpu.free_mib))
            except CoreError:
                pass

    def _run_poll_phase(self, job: dict[str, Any], engine: Engine, ref: EngineJobRef) -> None:
        job_id = str(job["id"])
        last_progress = int(job.get("progress", 0))
        try:
            while not self._stop_event.is_set():
                try:
                    poll_res = engine.poll(ref)
                except CoreError as exc:
                    if self._stop_event.is_set():
                        return
                    self.store.update_job(
                        job_id,
                        status="failed",
                        queue_reason=None,
                        error_code=exc.code,
                        error_detail=exc.message,
                        finished_at=time.time(),
                    )
                    return

                if poll_res.status == "running":
                    if poll_res.progress != last_progress:
                        last_progress = poll_res.progress
                        self.store.update_job(job_id, progress=poll_res.progress)
                    with self._state_lock:
                        canceled = job_id in self._cancel_requested
                    if canceled:
                        with self._cancel_lock:
                            try:
                                engine.cancel(ref)
                            except CoreError:
                                pass
                    self._wait(self._poll_interval_s)
                    continue

                if poll_res.status == "canceled":
                    self.store.update_job(
                        job_id,
                        status="canceled",
                        queue_reason=None,
                        finished_at=time.time(),
                    )
                    return

                if poll_res.status == "failed":
                    err = poll_res.error
                    if not isinstance(err, CoreError):
                        err = CoreError("generation_failed", "生成失败", {"raw": str(err)})
                    with self._state_lock:
                        was_canceled = job_id in self._cancel_requested
                    if was_canceled and err.code == "job_interrupted":
                        self.store.update_job(
                            job_id,
                            status="canceled",
                            queue_reason=None,
                            finished_at=time.time(),
                        )
                        return
                    self.store.update_job(
                        job_id,
                        status="failed",
                        queue_reason=None,
                        error_code=err.code,
                        error_detail=err.message,
                        finished_at=time.time(),
                    )
                    return

                # Succeeded
                self._finalize_succeeded(job, engine, ref, poll_res)
                return
        finally:
            self._clear_active()
