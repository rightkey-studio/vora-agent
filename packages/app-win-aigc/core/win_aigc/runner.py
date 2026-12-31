"""Engine-agnostic single-GPU runner handling switching, VRAM guards, and asset ingest."""

from __future__ import annotations

import pathlib
import time
import uuid
from dataclasses import dataclass, field, replace
from typing import Any, Callable

from win_aigc.config import CoreConfig
from win_aigc.engines.base import Engine, GenerateRequest, JobKind, PollResult, ReleaseResult
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.mock import MockEngine
from win_aigc.engines.tela import TelaEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, gpu_snapshot, query_gpu
from win_aigc.store import CoreStore

META_LAST_GPU_ENGINE = "last_gpu_engine"
META_LAST_GPU_WORKFLOW = "last_gpu_workflow"
META_LAST_GPU_AFTER_FREE_MIB = "last_gpu_after_free_mib"
_WARM_FREE_DRIFT_TOLERANCE_MIB = 1024


@dataclass(frozen=True)
class RunResult:
    """Result of executing one generation job through CoreRunner."""

    job_id: str
    asset: dict[str, Any]
    asset_path: pathlib.Path
    engine_id: str
    workflow_id: str
    metrics: dict[str, Any] = field(default_factory=dict)


def build_engines(
    config: CoreConfig,
    *,
    video_timings: Callable[[], dict[str, Any]] | None = None,
    gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
    comfy_external_wait_s: float = 120.0,
) -> dict[str, Engine]:
    """Instantiate the engine registry for the configured mode."""
    if config.engine_mode == "mock":
        mock = MockEngine()
        mock.user_dir = config.data_dir / "workflows"
        return {mock.engine_id: mock}
    comfy = ComfyUIEngine(
        config.comfyui_url,
        gpu_query_fn=gpu_query_fn,
        external_queue_wait_s=comfy_external_wait_s,
    )
    tela = TelaEngine(
        tela_bin=config.tela_bin,
        models_dir=config.tela_models_dir,
        video_timings=video_timings,
        gpu_query_fn=gpu_query_fn,
    )
    comfy.user_dir = config.data_dir / "workflows"
    return {comfy.engine_id: comfy, tela.engine_id: tela}


def record_gpu_start(store: CoreStore, engine: Engine, workflow_id: str) -> None:
    """Invalidate the previous free-memory sample until the new workflow finishes."""
    if engine.uses_gpu:
        store.delete_meta(META_LAST_GPU_AFTER_FREE_MIB)
        store.set_meta(META_LAST_GPU_ENGINE, engine.engine_id)
        store.set_meta(META_LAST_GPU_WORKFLOW, workflow_id)


def prepare_gpu_for(
    store: CoreStore,
    engines: dict[str, Engine],
    target_engine: Engine,
    workflow_id: str,
    required_free_mib: int,
    *,
    gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
) -> tuple[GpuInfo | None, dict[str, Any]]:
    """Release stale models and defer only for recoverable VRAM pressure.

    Consecutive runs on the same engine and workflow keep cached weights warm
    without forcing a reload, provided free VRAM has not dropped sharply due
    to another application.
    """
    if not target_engine.uses_gpu:
        return None, {}

    # Never interrupt or contend with external tasks running on any GPU engine.
    for other_id, other in engines.items():
        if not other.uses_gpu:
            continue
        try:
            busy_ext = other.has_external_work()
        except CoreError:
            busy_ext = False
        if busy_ext:
            raise CoreError(
                "engine_busy_external",
                f"{other_id} 正在执行其他任务，等待完成后继续",
                {"engine_id": other_id},
            )

    gpu = gpu_snapshot(gpu_query_fn)
    last_engine_id = store.get_meta(META_LAST_GPU_ENGINE)
    last_workflow_id = store.get_meta(META_LAST_GPU_WORKFLOW)
    raw_last_free = store.get_meta(META_LAST_GPU_AFTER_FREE_MIB)
    last_after_free_mib = int(raw_last_free) if raw_last_free and raw_last_free.isdigit() else None

    released_other: list[dict[str, Any]] = []
    same_engine_warm = (
        last_engine_id == target_engine.engine_id
        and last_workflow_id == workflow_id
        and gpu is not None
        and last_after_free_mib is not None
        and gpu.free_mib >= max(0, last_after_free_mib - _WARM_FREE_DRIFT_TOLERANCE_MIB)
    )
    if same_engine_warm:
        return gpu, {"released_other": released_other, "warm_cache_reuse": True}

    need_switch_release = bool(last_engine_id and last_engine_id != target_engine.engine_id)
    need_vram_release = gpu is not None and gpu.free_mib < required_free_mib

    if need_switch_release or need_vram_release:
        for other_id, other in engines.items():
            if other_id == target_engine.engine_id or not other.uses_gpu:
                continue
            if other_id == last_engine_id or need_vram_release:
                res = other.release()
                if not res.released and res.reason_code == "comfyui_busy_external":
                    raise CoreError(
                        "engine_busy_external",
                        res.message,
                        {"engine_id": other_id},
                    )
                released_other.append({"engine_id": other_id, **res.to_dict()})
        gpu = gpu_snapshot(gpu_query_fn)

    # If VRAM is still below threshold, ask target_engine to evict any stale cached weights
    # (e.g. from a different workflow or a prior manual run outside this core).
    if gpu is not None and gpu.free_mib < required_free_mib:
        self_res = target_engine.release()
        if not self_res.released and self_res.reason_code == "comfyui_busy_external":
            raise CoreError(
                "engine_busy_external",
                self_res.message,
                {"engine_id": target_engine.engine_id},
            )
        released_other.append({"engine_id": target_engine.engine_id, **self_res.to_dict()})
        gpu = gpu_snapshot(gpu_query_fn)

    # A smaller card cannot reach this estimate even if every other application exits.
    if gpu is not None and gpu.free_mib < required_free_mib <= gpu.total_mib:
        need_gb = required_free_mib / 1024.0
        free_gb = gpu.free_mib / 1024.0
        raise CoreError(
            "insufficient_vram",
            f"可用显存不足，需要约 {need_gb:.1f} GB，当前剩余 {free_gb:.1f} GB，显存释放后自动继续",
            {
                "required_free_mib": required_free_mib,
                "current_free_mib": gpu.free_mib,
                "current_used_mib": gpu.used_mib,
                "total_mib": gpu.total_mib,
                "released_other": released_other,
            },
        )
    return gpu, {"released_other": released_other, "warm_cache_reuse": False}


class CoreRunner:
    """Single-GPU execution orchestrator operating strictly through the Engine interface."""

    def __init__(
        self,
        store: CoreStore,
        engines: dict[str, Engine],
        *,
        gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
        poll_interval_s: float = 0.5,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        self.store = store
        self.engines = engines
        self._gpu_query_fn = gpu_query_fn
        self._poll_interval_s = poll_interval_s
        self._sleep_fn = sleep_fn
        self._clock_fn = clock_fn

    def select_engine(self, kind: JobKind) -> Engine:
        """Choose the registered engine supporting the requested generation kind."""
        for engine in self.engines.values():
            if kind in engine.supported_kinds:
                return engine
        raise CoreError("engine_not_found", f"没有支持 {kind} 的已注册引擎", {"kind": kind})

    def release_engine(self, engine_id: str) -> ReleaseResult:
        """Release VRAM on a single engine by id."""
        engine = self.engines.get(engine_id)
        if engine is None:
            raise CoreError("engine_not_found", f"找不到引擎：{engine_id}", {"engine_id": engine_id})
        return engine.release()

    def release_all(self) -> dict[str, ReleaseResult]:
        """Release VRAM across all registered GPU engines."""
        results: dict[str, ReleaseResult] = {}
        for eid, engine in self.engines.items():
            if engine.uses_gpu:
                results[eid] = engine.release()
        return results

    def _prepare_gpu_for(
        self,
        target_engine: Engine,
        workflow_id: str,
        required_free_mib: int,
    ) -> tuple[GpuInfo | None, dict[str, Any]]:
        return prepare_gpu_for(
            self.store,
            self.engines,
            target_engine,
            workflow_id,
            required_free_mib,
            gpu_query_fn=self._gpu_query_fn,
        )

    def run_one(
        self,
        request: GenerateRequest,
        *,
        inputs: dict[str, str] | None = None,
        batch_id: str | None = None,
        request_id: str | None = None,
        on_progress: Callable[[int | None, str], None] | None = None,
    ) -> RunResult:
        """Validate, prepare VRAM, execute, poll, and atomically ingest one asset."""
        engine = self.select_engine(request.kind)
        validation = engine.validate(request)
        if not validation.ok:
            assert isinstance(validation.error, CoreError)
            raise validation.error

        before_gpu, switch_info = self._prepare_gpu_for(
            engine, validation.workflow_id, validation.min_free_vram_mib
        )

        job = self.store.create_job(
            request_id=request_id or f"req_{uuid.uuid4().hex[:12]}",
            batch_id=batch_id or f"bat_{uuid.uuid4().hex[:10]}",
            kind=request.kind,
            engine=engine.engine_id,
            workflow_id=validation.workflow_id,
            params=validation.resolved_params,
            prompt=request.prompt,
            inputs=inputs,
            template=request.template,
            status="running",
        )
        job_id = str(job["id"])
        started_ts = time.time()
        t0 = self._clock_fn()

        record_gpu_start(self.store, engine, validation.workflow_id)

        try:
            ref = engine.submit(replace(request, params=validation.resolved_params, client_tag=job_id))
        except CoreError as exc:
            self.store.update_job(
                job_id,
                status="failed",
                error_code=exc.code,
                error_detail=exc.message,
                started_at=started_ts,
                finished_at=time.time(),
            )
            raise

        self.store.update_job(
            job_id,
            engine_ref=ref.ref_id,
            engine_version=ref.engine_version,
            started_at=started_ts,
        )

        peak_used_mib = before_gpu.used_mib if before_gpu else None
        min_free_mib = before_gpu.free_mib if before_gpu else None
        last_progress = -1
        last_stage = ""

        try:
            while True:
                poll_res: PollResult = engine.poll(ref)
                snap = gpu_snapshot(self._gpu_query_fn) if engine.uses_gpu else None
                if snap is not None:
                    if peak_used_mib is None or snap.used_mib > peak_used_mib:
                        peak_used_mib = snap.used_mib
                    if min_free_mib is None or snap.free_mib < min_free_mib:
                        min_free_mib = snap.free_mib

                if poll_res.status == "running":
                    if poll_res.progress != last_progress or poll_res.stage != last_stage:
                        last_progress = poll_res.progress
                        last_stage = poll_res.stage
                        self.store.update_job(job_id, progress=poll_res.progress)
                        if on_progress:
                            on_progress(poll_res.progress, poll_res.stage)
                    self._sleep_fn(self._poll_interval_s)
                    continue

                if poll_res.status == "canceled":
                    self.store.update_job(
                        job_id,
                        status="canceled",
                        finished_at=time.time(),
                    )
                    raise CoreError("canceled", "任务已取消")

                if poll_res.status == "failed":
                    err = poll_res.error
                    if not isinstance(err, CoreError):
                        err = CoreError("generation_failed", "生成失败", {"raw": str(err)})
                    self.store.update_job(
                        job_id,
                        status="failed",
                        error_code=err.code,
                        error_detail=err.message,
                        finished_at=time.time(),
                    )
                    raise err

                # Succeeded: ingest atomically
                if poll_res.output_path is None:
                    err = CoreError("output_missing", "引擎报告完成但未返回成品文件")
                    self.store.update_job(
                        job_id,
                        status="failed",
                        error_code=err.code,
                        error_detail=err.message,
                        finished_at=time.time(),
                    )
                    raise err

                width, height = request.template.dimensions(validation.resolved_params)
                asset = self.store.ingest_asset(
                    poll_res.output_path,
                    kind=request.kind,
                    origin="generated",
                    job_id=job_id,
                    move_source=True,
                    fallback_width=int(poll_res.media_info.get("width", width)),
                    fallback_height=int(poll_res.media_info.get("height", height)),
                    fallback_duration_ms=poll_res.media_info.get("duration_ms"),
                    thumb_source_path=next(iter(request.inputs.values()), None) if request.kind == "video" else None,
                    complete_job=True,
                )
                elapsed_s = round(self._clock_fn() - t0, 2)
                after_gpu = gpu_snapshot(self._gpu_query_fn) if engine.uses_gpu else None
                if after_gpu is not None:
                    self.store.set_meta(META_LAST_GPU_AFTER_FREE_MIB, str(after_gpu.free_mib))
                metrics: dict[str, Any] = {
                    "elapsed_s": elapsed_s,
                    "before_free_mib": before_gpu.free_mib if before_gpu else None,
                    "peak_used_mib": peak_used_mib,
                    "min_free_mib": min_free_mib,
                    "after_used_mib": after_gpu.used_mib if after_gpu else None,
                    "after_free_mib": after_gpu.free_mib if after_gpu else None,
                    **switch_info,
                    **poll_res.media_info,
                }
                return RunResult(
                    job_id=job_id,
                    asset=asset,
                    asset_path=self.store.resolve_asset_path(asset),
                    engine_id=engine.engine_id,
                    workflow_id=ref.workflow_id,
                    metrics=metrics,
                )
        except KeyboardInterrupt:
            try:
                engine.cancel(ref)
            except CoreError:
                pass
            self.store.update_job(
                job_id,
                status="canceled",
                error_code="canceled",
                error_detail="用户中断了任务",
                finished_at=time.time(),
            )
            raise CoreError("canceled", "任务已被中断并通知引擎停止")
