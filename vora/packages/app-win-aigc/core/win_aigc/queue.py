"""Persistent single-GPU FIFO job queue with crash recovery and engine-agnostic scheduling."""

from __future__ import annotations

import json
import logging
import os
import threading
import time
import uuid
from typing import Any, Callable

from win_aigc.engines.base import Engine, EngineJobRef, GenerateRequest
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, gpu_snapshot, query_gpu
from win_aigc.runner import (
    META_LAST_GPU_AFTER_FREE_MIB,
    META_LAST_GPU_ENGINE,
    META_LAST_GPU_WORKFLOW,
    prepare_gpu_for,
    record_gpu_start,
)
from win_aigc.store import CoreStore
from win_aigc.workflows import WorkflowTemplate, get_workflow
from win_aigc.workflows.parameters import check, resolve, safe_key, split_batch

META_QUEUE_PAUSED = "queue_paused"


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
        self._wakeup = threading.Event()
        self._stop_event = threading.Event()
        self._worker: threading.Thread | None = None

        self._paused: bool = self.store.get_meta(META_QUEUE_PAUSED, "0") == "1"
        self._releasing: bool = False
        self._active_job_id: str | None = None
        self._cancel_requested: set[str] = set()
        self._discard: dict[str, str] = {}
        self._recovered_active: list[tuple[dict[str, Any], Engine, EngineJobRef]] = []

    @property
    def paused(self) -> bool:
        with self._state_lock:
            return self._paused

    @property
    def active_job_id(self) -> str | None:
        with self._state_lock:
            return self._active_job_id

    def start(self) -> None:
        """Reconcile any crashed running jobs, then launch the background FIFO worker."""
        with self._state_lock:
            if self._worker is not None and self._worker.is_alive():
                return
            self.store.cleanup_temp_files()
            self.store.discard_trials()
            self.recover_on_startup()
            self._stop_event.clear()
            self._worker = threading.Thread(
                target=self._worker_loop,
                name="win-aigc-queue",
                daemon=True,
            )
            self._worker.start()

    def stop(self) -> None:
        """Stop the worker thread and shut down core-owned local child processes."""
        with self._state_lock:
            self._stop_event.set()
            trial = self._active_job_id and self._active_job_id.startswith("trial_")
            if trial:
                self._cancel_requested.add(self._active_job_id)
        self._wakeup.set()
        worker = self._worker
        if worker is not None and worker.is_alive():
            worker.join()
        for engine in self.engines.values():
            try:
                engine.shutdown()
            except Exception:
                pass
        self.store.discard_trials()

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
        with self._state_lock:
            counts = self.store.count_jobs_by_status()
            paused = self._paused
            active_id = self._active_job_id if counts.get("running") else None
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
            if running:
                raise CoreError(
                    "engine_busy",
                    "当前有任务正在生成，无法释放显存，请等待完成或先取消任务",
                    {"active_job_id": running[0]["id"]},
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
        workflow_id: str,
        prompt: str = "",
        params: dict[str, Any] | None = None,
        inputs: dict[str, str] | None = None,
        source: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Resolve declarations before enqueue. Replays do not depend on a still-installed workflow."""
        check(isinstance(request_id, str) and 0 < len(request_id.strip()) <= 128 and "\0" not in request_id and "#" not in request_id,
              "请提供有效的请求编号")
        req_id = request_id.strip()
        existing = self.store.find_jobs_by_request_id(req_id)
        if existing:
            return {"batch_id": existing[0], "jobs": existing[1], "deduplicated": True}
        check(safe_key(workflow_id), "工作流编号无效")
        template = get_workflow(workflow_id, user_dir=self.store.db_path.parent / "workflows")
        return self._enqueue(req_id, template, prompt, {} if params is None else params,
                             {} if inputs is None else inputs, source)

    def submit_trial(self, owner: str, template: WorkflowTemplate, prompt: str, params: dict, inputs: dict) -> dict:
        """Run exactly one output through the same validation, FIFO and GPU scheduler."""
        return self._enqueue("#" + uuid.uuid4().hex, template, prompt, params, inputs, None,
                             single=True, trial=owner)["jobs"][0]

    def discard_trial(self, owner: str, job_id: str | None) -> None:
        """Keep an active trial's files alive until the worker has finished using them."""
        with self._state_lock:
            if job_id and job_id == self._active_job_id:
                self._discard[job_id] = owner
                self._cancel_requested.add(job_id)
                self._wakeup.set()
            else:
                self.store.discard_trials(owner)

    def _opening(self, engine: Engine) -> bool:
        """Only the current desktop host can defer ComfyUI checks, including across a core restart."""
        host = os.getenv("WIN_AIGC_HOST_ID")
        if engine.engine_id != "comfyui" or not host:
            return False
        try:
            state = json.loads((self.store.db_path.parent / "comfy-start.json").read_text(encoding="utf-8"))
        except FileNotFoundError:
            return False
        except (OSError, ValueError) as exc:
            raise CoreError("launch_failed", "无法读取 ComfyUI 启动状态，请重新打开") from exc
        if not isinstance(state, dict) or state.get("host") != host:
            return False
        until = state.get("until")
        if isinstance(until, int):
            if time.time() * 1000 < until <= time.time() * 1000 + 240_000:
                return True
            raise CoreError("launch_failed", "打开 ComfyUI 超时，请查看启动日志后重试")
        if state.get("error") and state.get("url") == os.getenv("WIN_AIGC_COMFY_URL"):
            raise CoreError("launch_failed", str(state["error"]))
        return False

    def _enqueue(self, request_id: str, template: WorkflowTemplate, prompt: str, params: dict[str, Any],
                 inputs: dict[str, str], source: dict[str, Any] | None, *, single: bool = False,
                 trial: str | None = None) -> dict[str, Any]:
        check(source is None or (isinstance(source, dict) and source.get("by", "me") in ("me", "vora")
                                 and len(json.dumps(source, ensure_ascii=False).encode()) <= 8192), "提交来源无效")
        values = resolve(template.spec, prompt, params, inputs)
        paths = self.store.input_paths(template, inputs, trial=trial)
        engine = next((e for e in self.engines.values() if e.simulates_all or e.engine_id == template.engine), None)
        if engine is None:
            raise CoreError("engine_not_found", f"找不到工作流需要的引擎：{template.engine}")
        request = GenerateRequest(template, prompt, self.store.temp_dir, values, paths)
        if self._opening(engine):
            # ComfyUIEngine.submit repeats dependency and LoRA validation before uploading any input.
            resolved = request.resolved()
        else:
            validation = engine.validate(request)
            if not validation.ok:
                raise validation.error
            resolved = validation.resolved_params
        batch = [resolved] if single else split_batch(template.spec, resolved)
        items = [
            {"kind": template.kind, "engine": engine.engine_id, "workflow_id": template.id,
             "params": item, "prompt": prompt, "inputs": inputs, "source": source}
            for item in batch
        ]
        if trial:
            items[0]["job_id"] = "trial_" + uuid.uuid4().hex
        batch_id, jobs, deduplicated = self.store.create_job_batch(
            request_id=request_id, batch_id=trial, items=items, template=template,
        )
        if not deduplicated:
            self._wakeup.set()
        return {"batch_id": batch_id, "jobs": jobs, "deduplicated": deduplicated}

    def retry_job(
        self,
        job_id: str,
        *,
        request_id: str | None = None,
        new_seed: bool = False,
    ) -> dict[str, Any]:
        """Retry a single output with its original graph, inputs and resolved settings."""
        original = self.store.get_job(job_id)
        if original is None or job_id.startswith("trial_"):
            raise CoreError("job_not_found", f"找不到任务：{job_id}", {"job_id": job_id})
        check(request_id is None or (isinstance(request_id, str) and 0 < len(request_id.strip()) <= 128 and "#" not in request_id),
              "请求编号无效")
        check(type(new_seed) is bool, "重新生成种子的设置无效")
        req_id = request_id.strip() if request_id else f"retry_{job_id}_{uuid.uuid4().hex[:8]}"
        existing = self.store.find_jobs_by_request_id(req_id)
        if existing:
            return {"batch_id": existing[0], "job": existing[1][0], "jobs": existing[1], "deduplicated": True}
        template = self.store.job_template(original)
        params = dict(original["params"])
        for item in template.spec["params"]:
            key = item["key"]
            if item["type"] == "count" and key in params and item["min"] == 1 and item.get("group") != "hidden":
                params[key] = 1
            if item["type"] == "seed" and new_seed and key in params and item.get("group") != "hidden":
                params[key] = ""
        result = self._enqueue(req_id, template, original["prompt"], params, original["inputs"], original["source"], single=True)
        return {**result, "job": result["jobs"][0]}

    def cancel_job(self, job_id: str) -> dict[str, Any]:
        """Cancel a queued or running job and wait for engine confirmation when active."""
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

            # Only the worker may cancel an engine, between polls and before the next job.
            self._cancel_requested.add(job_id)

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
                    self._active_job_id = recovered_item[0]["id"]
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
            with self._state_lock:
                fresh = self.store.get_job(job["id"])
                if fresh and fresh["status"] == "queued":
                    self.store.update_job(job["id"], queue_reason=reason)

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

        try:
            if self._opening(engine):
                self._set_queue_reason_if_changed(job, "正在打开 ComfyUI")
                return self._poll_interval_s
            template = self.store.job_template(job)
            paths = self.store.input_paths(template, job["inputs"],
                                           trial=job["batch_id"] if job_id.startswith("trial_") else None)
            min_free_mib = template.min_free_vram_mib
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
            with self._state_lock:
                fresh = self.store.get_job(job_id)
                if fresh and fresh["status"] == "queued":
                    self.store.update_job(job_id, status="failed", queue_reason=None, error_code=exc.code,
                                          error_detail=exc.message, finished_at=time.time())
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
                progress=None,
                queue_reason=None,
                started_at=started_ts,
            )
            self._active_job_id = job_id
            self._cancel_requested.discard(job_id)

        record_gpu_start(self.store, engine, str(job["workflow_id"]))

        def interrupted() -> bool:
            with self._state_lock:
                return self._stop_event.is_set() or job_id in self._cancel_requested

        req = GenerateRequest(template, job["prompt"], self.store.temp_dir, job["params"], paths, job_id, interrupted)

        ref: EngineJobRef | None = None
        try:
            ref = engine.submit(req)
        except CoreError as exc:
            if exc.code in ("comfyui_busy_external", "engine_busy_external", "submit_interrupted"):
                with self._state_lock:
                    if job_id in self._cancel_requested:
                        self.store.update_job(job_id, status="canceled", finished_at=time.time())
                    else:
                        reason = None if exc.code == "submit_interrupted" else exc.message
                        self.store.update_job(job_id, status="queued", started_at=None, queue_reason=reason)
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

        # Jobs queued during startup first receive ComfyUI's exact LoRA names at submission.
        resolved_loras = {
            field["key"]: ref.resolved_params[field["key"]]
            for field in template.spec["params"] if field["type"] == "loras"
            and field["key"] in ref.resolved_params and ref.resolved_params[field["key"]] != job["params"].get(field["key"])
        }
        self.store.update_job(job_id, engine_ref=ref.ref_id, engine_version=ref.engine_version,
                              params={**job["params"], **resolved_loras} if resolved_loras else None)

        latest_job = self.store.get_job(job_id) or job
        self._run_poll_phase(latest_job, engine, ref)
        return 0.0

    def _clear_active(self) -> None:
        with self._state_lock:
            discard = self._discard.pop(self._active_job_id, None)
            if self._active_job_id is not None:
                self._cancel_requested.discard(self._active_job_id)
            self._active_job_id = None
        if discard:
            try:
                self.store.discard_trials(discard)
            except (OSError, CoreError):
                # Locked temporary files are retried before the next startup recovery.
                logging.getLogger(__name__).warning("试跑文件仍被占用，将在下次启动时清理")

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
        if job["kind"] == "video" and job["inputs"]:
            in_asset = self.store.get_asset(next(iter(job["inputs"].values())), include_deleted=True)
            if in_asset is not None:
                try:
                    thumb_source = self.store.resolve_asset_path(in_asset)
                except CoreError:
                    thumb_source = None

        # Publish the cache reading before the completed job makes manual release available.
        if engine.uses_gpu:
            after_gpu = gpu_snapshot(self._gpu_query_fn)
            if after_gpu is not None:
                self.store.set_meta(META_LAST_GPU_AFTER_FREE_MIB, str(after_gpu.free_mib))
        try:
            width, height = self.store.job_template(job).dimensions(job["params"]) if job.get("workflow_hash") else (0, 0)
            self.store.ingest_asset(
                poll_res.output_path,
                kind=str(job["kind"]),
                origin=job["batch_id"] if job_id.startswith("trial_") else "generated",
                job_id=job_id,
                move_source=True,
                fallback_width=int(poll_res.media_info.get("width", width)),
                fallback_height=int(poll_res.media_info.get("height", height)),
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

    def _run_poll_phase(self, job: dict[str, Any], engine: Engine, ref: EngineJobRef) -> None:
        job_id = str(job["id"])
        last_progress = job["progress"]
        cancel_sent = False
        try:
            while True:
                with self._state_lock:
                    canceled = job_id in self._cancel_requested
                    stopping = self._stop_event.is_set()
                if canceled and not cancel_sent:
                    try:
                        engine.cancel(ref)
                        cancel_sent = True
                    except CoreError as exc:
                        logging.getLogger(__name__).warning("通知引擎停止任务失败：%s", exc.message)
                if stopping and not canceled:
                    return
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
                    if stopping:
                        return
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
