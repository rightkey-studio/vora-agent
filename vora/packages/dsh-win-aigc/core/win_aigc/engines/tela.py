"""Tela CLI engine adapter (MiniMax-H3 INT4 I2V, Job Object process guard, stage tracking)."""

from __future__ import annotations

import json
import os
import pathlib
import random
import re
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

from win_aigc.engines.base import (
    Engine,
    EngineJobRef,
    EngineOptions,
    EngineProbe,
    GenerateRequest,
    JobKind,
    PollResult,
    ReleaseResult,
    ValidationResult,
)
from win_aigc.errors import CoreError
from win_aigc.gpu import (
    GpuInfo,
    ProcessJobGuard,
    ensure_utf8_env,
    query_gpu,
    retry_win_fs,
    subprocess_creationflags,
)
from win_aigc.workflows import WorkflowTemplate, get_workflow, load_workflows

_PERF_PEAK_RE = re.compile(r"peak_vram=([0-9.]+)GiB")
_PERF_TOTAL_RE = re.compile(r"total=([0-9.]+)s")


@dataclass
class _ActiveTelaJob:
    ref_id: str
    proc: subprocess.Popen[str]
    guard: ProcessJobGuard
    output_path: pathlib.Path
    started_at: float
    estimated_s: float
    lock: threading.Lock = field(default_factory=threading.Lock)
    stage: str = "loading"
    progress: int = 5
    canceled: bool = False
    logs: list[str] = field(default_factory=list)
    perf: dict[str, Any] = field(default_factory=dict)


def _norm_name(name: str) -> str:
    return name.replace("\\", "/").strip().lower()


def _parse_tela_log_line(line: str, job: _ActiveTelaJob) -> None:
    stripped = line.strip()
    if not stripped:
        return
    with job.lock:
        job.logs.append(stripped)
        if len(job.logs) > 200:
            del job.logs[: len(job.logs) - 200]

        if "dit_load " in stripped or stripped.startswith("model "):
            job.stage = "loading"
            job.progress = max(job.progress, 10)
        elif "text_encoder " in stripped or "text_w4a8 " in stripped:
            job.stage = "encoding"
            job.progress = max(job.progress, 18)
        elif "dit_stream " in stripped or "codecs evicted text_encoder" in stripped:
            job.stage = "sampling"
            job.progress = max(job.progress, 24)
        elif "video_vae loaded" in stripped or stripped.startswith("decode video_vae"):
            job.stage = "decoding"
            job.progress = max(job.progress, 90)
        elif stripped.startswith("clip "):
            job.stage = "muxing"
            job.progress = max(job.progress, 97)
        elif "[tela:perf]" in stripped:
            job.perf["raw"] = stripped
            m_peak = _PERF_PEAK_RE.search(stripped)
            if m_peak:
                job.perf["peak_vram_gib"] = float(m_peak.group(1))
            m_total = _PERF_TOTAL_RE.search(stripped)
            if m_total:
                job.perf["total_s"] = float(m_total.group(1))


class TelaEngine(Engine):
    """Tela MiniMax-H3 INT4 image-to-video engine executed as a guarded CLI subprocess."""

    engine_id = "tela"
    supported_kinds: tuple[JobKind, ...] = ("video",)
    uses_gpu = True

    def __init__(
        self,
        tela_bin: str | None = None,
        models_dir: pathlib.Path | None = None,
        *,
        doctor_runner: Callable[[list[str], dict[str, str]], subprocess.CompletedProcess[str]] | None = None,
        popen_fn: Callable[..., subprocess.Popen[str]] | None = None,
        gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        self.tela_bin = tela_bin
        self.models_dir = models_dir
        self._doctor_runner = doctor_runner
        self._popen_fn = popen_fn or subprocess.Popen
        self._gpu_query_fn = gpu_query_fn
        self._clock_fn = clock_fn
        self._active_jobs: dict[str, _ActiveTelaJob] = {}

    def _build_env(self) -> dict[str, str]:
        env = ensure_utf8_env()
        if self.models_dir is not None:
            env["TELA_MODELS"] = str(self.models_dir)
        env["TELA_OVERWRITE"] = "1"
        return env

    def run_tela_doctor(self) -> dict[str, Any]:
        """Execute `tela doctor --json` and return parsed JSON output."""
        if not self.tela_bin:
            raise CoreError(
                "tela_not_found",
                "未找到 Tela 程序，请先安装 Tela 或在配置中指定 tela.exe 路径",
            )
        cmd = [self.tela_bin, "doctor", "--json"]
        if self.models_dir is not None:
            cmd.extend(["--models", str(self.models_dir)])
        env = self._build_env()

        if self._doctor_runner is not None:
            completed = self._doctor_runner(cmd, env)
        else:
            try:
                completed = subprocess.run(
                    cmd,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=15.0,
                    env=env,
                    creationflags=subprocess_creationflags(),
                    check=False,
                )
            except FileNotFoundError as exc:
                raise CoreError(
                    "tela_not_found",
                    f"找不到 Tela 程序：{self.tela_bin}",
                    {"tela_bin": self.tela_bin},
                ) from exc
            except subprocess.TimeoutExpired as exc:
                raise CoreError(
                    "tela_probe_failed",
                    "执行 tela doctor 超时",
                    {"tela_bin": self.tela_bin},
                ) from exc

        raw = completed.stdout.strip()
        if not raw:
            raise CoreError(
                "tela_probe_failed",
                "Tela 环境检测未返回有效信息",
                {"returncode": completed.returncode, "stderr": completed.stderr.strip()},
            )
        try:
            return dict(json.loads(raw))
        except json.JSONDecodeError as exc:
            raise CoreError(
                "tela_probe_failed",
                "无法解析 tela doctor 返回的 JSON",
                {"error": str(exc), "stdout": raw[:500]},
            ) from exc

    def _extract_model_sets(self, doctor_data: dict[str, Any]) -> dict[str, set[str]]:
        models = doctor_data.get("models") or {}
        checkpoints = {
            _norm_name(str(item.get("name", "")))
            for item in (models.get("checkpoints") or [])
            if isinstance(item, dict) and item.get("name")
        }
        return {
            "checkpoints": checkpoints,
            "text_encoders": {_norm_name(str(x)) for x in (models.get("text_encoders") or [])},
            "vaes": {_norm_name(str(x)) for x in (models.get("vaes") or [])},
            "loras": {_norm_name(str(x)) for x in (models.get("loras") or [])},
        }

    def check_workflow_dependencies(
        self,
        template: WorkflowTemplate,
        doctor_data: dict[str, Any],
    ) -> list[dict[str, Any]]:
        """Verify FFmpeg/ffprobe and required MiniMax-H3 model files from tela doctor JSON."""
        missing: list[dict[str, Any]] = []
        media = doctor_data.get("media") or {}
        if not media.get("ffmpeg"):
            missing.append(
                {
                    "type": "ffmpeg",
                    "workflow_id": template.id,
                    "name": "ffmpeg",
                    "message": "缺少 FFmpeg（Tela 封装 MP4 视频必需），请安装 FFmpeg 并加入 PATH 或设置 TELA_FFMPEG",
                }
            )
        models_dir = str((doctor_data.get("models") or {}).get("dir") or self.models_dir or "TELA_MODELS")
        available_sets = self._extract_model_sets(doctor_data)
        for req in template.required_models:
            category = str(req["category"])
            filename = str(req["filename"])
            target_dir = str(req["target_dir"])
            if _norm_name(filename) not in available_sets.get(category, set()):
                missing.append(
                    {
                        "type": "model",
                        "workflow_id": template.id,
                        "role": str(req.get("role", "")),
                        "name": filename,
                        "target_dir": target_dir,
                        "message": f"缺少 Tela 模型文件 {filename}（应放到 {models_dir}/{target_dir}）",
                    }
                )
        return missing

    def probe(self) -> EngineProbe:
        try:
            data = self.run_tela_doctor()
        except CoreError as exc:
            return EngineProbe(
                engine_id=self.engine_id,
                available=False,
                address=self.tela_bin or "",
                reason_code=exc.code,
                message=exc.message,
                details=exc.details,
            )

        version = str(data.get("version") or "unknown")
        media = data.get("media") or {}
        if not media.get("ffmpeg"):
            return EngineProbe(
                engine_id=self.engine_id,
                available=False,
                version=version,
                address=self.tela_bin or "",
                reason_code="ffmpeg_missing",
                message="Tela 检测到缺少 FFmpeg，无法输出 MP4 视频，请先安装 FFmpeg 并加入 PATH",
                details={"media": media, "models_dir": (data.get("models") or {}).get("dir")},
            )
        gpu = data.get("gpu") or {}
        if gpu and not gpu.get("ok", True):
            return EngineProbe(
                engine_id=self.engine_id,
                available=False,
                version=version,
                address=self.tela_bin or "",
                reason_code="gpu_unsupported",
                message="当前显卡不被 Tela 支持",
                details={"gpu": gpu},
            )
        return EngineProbe(
            engine_id=self.engine_id,
            available=True,
            version=version,
            address=self.tela_bin or "",
            reason_code="ok",
            message=f"Tela {version} 就绪",
            details={
                "models_dir": (data.get("models") or {}).get("dir", ""),
                "ffmpeg_version": media.get("version", ""),
                "doctor": data,
            },
        )

    def options(self) -> EngineOptions:
        workflows = [tpl.to_option_dict() for tpl in load_workflows(engine=self.engine_id)]
        models: dict[str, list[str]] = {}
        loras: list[str] = []
        try:
            data = self.run_tela_doctor()
            m = data.get("models") or {}
            models["checkpoints"] = [
                str(c["name"]) for c in (m.get("checkpoints") or []) if isinstance(c, dict) and c.get("name")
            ]
            models["text_encoders"] = [str(x) for x in (m.get("text_encoders") or [])]
            models["vaes"] = [str(x) for x in (m.get("vaes") or [])]
            loras = [str(x) for x in (m.get("loras") or [])]
        except CoreError:
            pass
        return EngineOptions(
            engine_id=self.engine_id,
            workflows=workflows,
            models=models,
            loras=loras,
        )

    def _resolve_params(self, template: WorkflowTemplate, request: GenerateRequest) -> dict[str, Any]:
        defaults = template.defaults
        limits = template.limits

        prompt = request.prompt.strip()
        if not prompt:
            raise CoreError("invalid_params", "视频提示词不能为空")
        if request.input_image_path is None or not request.input_image_path.is_file():
            raise CoreError(
                "asset_not_found",
                "找不到作为首帧的图片文件",
                {"input_image_path": str(request.input_image_path or "")},
            )

        width = int(request.width if request.width is not None else defaults["width"])
        height = int(request.height if request.height is not None else defaults["height"])
        frames = int(request.frames if request.frames is not None else defaults["frames"])
        shift = str(request.shift if request.shift is not None else defaults["shift"])
        audio = str(request.audio if request.audio is not None else defaults["audio"])
        seed = int(request.seed) if request.seed is not None else random.randint(1, 2**31 - 1)

        for key, value in (("width", width), ("height", height)):
            lim = limits.get(key) or {}
            if value < int(lim.get("min", 256)) or value > int(lim.get("max", 2048)):
                raise CoreError(
                    "invalid_params",
                    f"{key} 超出允许范围（{lim.get('min')}–{lim.get('max')}）：{value}",
                    {"field": key, "value": value},
                )
            mult = int(lim.get("multiple_of", 1))
            if mult > 1 and value % mult != 0:
                raise CoreError(
                    "invalid_params",
                    f"{key} 必须是 {mult} 的整数倍：{value}",
                    {"field": key, "value": value, "multiple_of": mult},
                )

        allowed_frames = [int(x) for x in (limits.get("frames_choices") or [97, 121])]
        if frames not in allowed_frames:
            raise CoreError(
                "invalid_params",
                f"帧数仅支持 {', '.join(str(x) for x in allowed_frames)}，当前传入 {frames}",
                {"frames": frames, "allowed": allowed_frames},
            )

        allowed_audio = list(limits.get("audio_choices") or ["generate", "none"])
        if audio not in allowed_audio:
            raise CoreError(
                "invalid_params",
                f"音频模式仅支持 {', '.join(allowed_audio)}，当前传入 {audio}",
                {"audio": audio, "allowed": allowed_audio},
            )

        return {
            "prompt": prompt,
            "width": width,
            "height": height,
            "frames": frames,
            "shift": shift,
            "audio": audio,
            "seed": seed,
            "checkpoint": str(defaults["checkpoint"]),
            "text_encoder": str(defaults["text_encoder"]),
            "lora": str(defaults.get("lora", "")),
            "knots": str(defaults.get("knots", "")),
        }

    def validate(self, request: GenerateRequest) -> ValidationResult:
        if request.kind != "video":
            return ValidationResult(
                ok=False,
                error=CoreError("unsupported_kind", f"Tela 引擎当前仅支持图生视频，不支持 {request.kind}"),
            )
        try:
            template = get_workflow(request.workflow_id, engine=self.engine_id, kind="video")
            resolved = self._resolve_params(template, request)
        except CoreError as exc:
            return ValidationResult(ok=False, error=exc)

        try:
            doctor_data = self.run_tela_doctor()
        except CoreError as exc:
            return ValidationResult(
                ok=False,
                workflow_id=template.id,
                workflow_hash=template.content_hash,
                min_free_vram_mib=template.min_free_vram_mib,
                error=exc,
            )

        missing = self.check_workflow_dependencies(template, doctor_data)
        if missing:
            first = missing[0]
            code = "ffmpeg_missing" if first["type"] == "ffmpeg" else "model_missing"
            summary = "；".join(item["message"] for item in missing[:3])
            return ValidationResult(
                ok=False,
                workflow_id=template.id,
                workflow_hash=template.content_hash,
                min_free_vram_mib=template.min_free_vram_mib,
                error=CoreError(code, summary, {"missing": missing}),
            )

        return ValidationResult(
            ok=True,
            workflow_id=template.id,
            workflow_hash=template.content_hash,
            min_free_vram_mib=template.min_free_vram_mib,
            resolved_params=resolved,
        )

    def build_render_command(
        self,
        resolved: dict[str, Any],
        *,
        input_image_path: pathlib.Path,
        output_path: pathlib.Path,
    ) -> list[str]:
        """Construct the deterministic `tela render` command line."""
        assert self.tela_bin is not None
        cmd = [
            self.tela_bin,
            "render",
            "--checkpoint",
            str(resolved["checkpoint"]),
            "--text-encoder",
            str(resolved["text_encoder"]),
        ]
        if resolved.get("lora"):
            cmd.extend(["--lora", str(resolved["lora"])])
        if resolved.get("knots"):
            cmd.extend(["--knots", str(resolved["knots"])])
        if self.models_dir is not None:
            cmd.extend(["--models", str(self.models_dir)])
        cmd.extend(
            [
                "--shift",
                str(resolved["shift"]),
                "--first-frame",
                str(input_image_path),
                "--prompt",
                str(resolved["prompt"]),
                "--size",
                f"{resolved['width']}x{resolved['height']}",
                "--frames",
                str(resolved["frames"]),
                "--seed",
                str(resolved["seed"]),
                "--audio",
                str(resolved["audio"]),
                "--preview",
                "off",
                "-o",
                str(output_path),
            ]
        )
        return cmd

    def submit(self, request: GenerateRequest) -> EngineJobRef:
        validation = self.validate(request)
        if not validation.ok:
            assert isinstance(validation.error, CoreError)
            raise validation.error

        assert request.input_image_path is not None
        template = get_workflow(validation.workflow_id, engine=self.engine_id, kind="video")
        resolved = dict(validation.resolved_params)
        doctor_data = self.run_tela_doctor()
        version = str(doctor_data.get("version") or "unknown")

        ref_id = f"tela_{uuid.uuid4().hex[:12]}"
        request.output_dir.mkdir(parents=True, exist_ok=True)
        out_path = request.output_dir / f".tmp_{ref_id}.mp4"
        cmd = self.build_render_command(
            resolved,
            input_image_path=request.input_image_path,
            output_path=out_path,
        )

        guard = ProcessJobGuard()
        try:
            proc = self._popen_fn(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                env=self._build_env(),
                creationflags=subprocess_creationflags(),
            )
            guard.attach(proc)
        except OSError as exc:
            guard.close()
            raise CoreError(
                "tela_launch_failed",
                "启动 Tela 渲染进程失败",
                {"command": cmd, "error": str(exc)},
            ) from exc

        measured = (template.spec.get("vram") or {}).get("measured") or {}
        estimated_s = float(measured.get("elapsed_s", 195.0))
        if int(resolved["frames"]) > 97:
            estimated_s = max(estimated_s, 220.0)

        job = _ActiveTelaJob(
            ref_id=ref_id,
            proc=proc,
            guard=guard,
            output_path=out_path,
            started_at=self._clock_fn(),
            estimated_s=estimated_s,
        )
        self._active_jobs[ref_id] = job

        def _drain() -> None:
            if proc.stdout is None:
                return
            for line in proc.stdout:
                _parse_tela_log_line(line, job)

        reader = threading.Thread(target=_drain, daemon=True)
        reader.start()

        return EngineJobRef(
            engine_id=self.engine_id,
            ref_id=ref_id,
            workflow_id=template.id,
            workflow_hash=template.content_hash,
            engine_version=version,
            resolved_params=resolved,
            extra={"output_path": str(out_path)},
        )

    def poll(self, ref: EngineJobRef) -> PollResult:
        job = self._active_jobs.get(ref.ref_id)
        if job is None:
            return PollResult(
                status="failed",
                progress=0,
                stage="lost",
                error=CoreError("job_interrupted", "生成中断：找不到运行中的 Tela 任务"),
            )

        rc = job.proc.poll()
        if rc is None:
            with job.lock:
                stage = job.stage
                progress = job.progress
            if stage == "sampling":
                elapsed = max(0.0, self._clock_fn() - job.started_at)
                est = max(30.0, job.estimated_s)
                ratio = min(1.0, elapsed / est)
                progress = max(progress, min(88, 24 + int(ratio * 64)))
            return PollResult(status="running", progress=progress, stage=stage)

        self._active_jobs.pop(ref.ref_id, None)
        job.guard.close()

        with job.lock:
            canceled = job.canceled
            tail = list(job.logs[-25:])
            perf = dict(job.perf)

        if canceled:
            return PollResult(status="canceled", progress=0, stage="canceled")

        if rc == 0 and job.output_path.is_file() and job.output_path.stat().st_size > 0:
            return PollResult(
                status="succeeded",
                progress=100,
                stage="done",
                output_path=job.output_path,
                media_info={"tela_perf": perf},
            )

        joined = "\n".join(tail)
        lowered = joined.lower()
        if "ffmpeg was not found" in lowered:
            err = CoreError(
                "ffmpeg_missing",
                "Tela 缺少 FFmpeg，无法生成 MP4 视频",
                {"returncode": rc, "logs": tail},
            )
        elif "out of memory" in lowered or "oom" in lowered:
            err = CoreError(
                "insufficient_vram",
                "Tela 生成视频时显存不足，请先释放 ComfyUI 显存或关闭占用显存的程序",
                {"returncode": rc, "logs": tail},
            )
        elif "not found" in lowered and ("checkpoint" in lowered or "safetensors" in lowered):
            err = CoreError(
                "model_missing",
                "Tela 找不到所需的 MiniMax-H3 模型文件，请检查 TELA_MODELS 目录",
                {"returncode": rc, "logs": tail},
            )
        else:
            err = CoreError(
                "generation_failed",
                f"Tela 视频生成失败（退出码 {rc}）",
                {"returncode": rc, "logs": tail},
            )
        return PollResult(status="failed", progress=0, stage="failed", error=err)

    def cancel(self, ref: EngineJobRef) -> None:
        job = self._active_jobs.get(ref.ref_id)
        if job is None:
            return
        with job.lock:
            job.canceled = True
        job.guard.terminate_all(exit_code=1)
        try:
            job.proc.wait(timeout=5.0)
        except subprocess.TimeoutExpired:
            job.proc.kill()
            job.proc.wait(timeout=5.0)
        finally:
            job.guard.close()
            self._active_jobs.pop(ref.ref_id, None)
            if job.output_path.exists():
                try:
                    retry_win_fs(job.output_path.unlink)
                except OSError:
                    pass

    def shutdown(self) -> None:
        """Terminate all core-owned Tela render subprocesses on exit so VRAM returns to zero."""
        for ref_id in list(self._active_jobs):
            job = self._active_jobs.get(ref_id)
            if job is not None:
                self.cancel(
                    EngineJobRef(
                        engine_id=self.engine_id,
                        ref_id=ref_id,
                        workflow_id="",
                        workflow_hash="",
                        engine_version="",
                    )
                )

    def release(self) -> ReleaseResult:
        self.shutdown()
        try:
            gpu = self._gpu_query_fn()
            return ReleaseResult(
                released=True,
                reason_code="ok",
                message=f"Tela 无常驻显存占用，当前剩余 {gpu.free_gb:.2f} GB",
                free_mib=gpu.free_mib,
                used_mib=gpu.used_mib,
            )
        except CoreError:
            return ReleaseResult(released=True, reason_code="ok", message="Tela 无常驻显存占用")
