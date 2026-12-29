"""Unified environment doctor shared by CLI, future HTTP API, and Agent tools."""

from __future__ import annotations

import os
import platform
import shutil
import sys
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

from win_aigc.config import CoreConfig, discover_tela_bin
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.tela import TelaEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, query_gpu, retry_win_fs
from win_aigc.workflows import load_workflows

MIN_DISK_WARN_GB = 10.0
MIN_DISK_BLOCK_GB = 1.0
MIN_VRAM_GB = 12.0


@dataclass(frozen=True)
class DoctorCheck:
    """Single item in the doctor checklist."""

    id: str
    name: str
    status: str  # "ok" | "warning" | "blocked"
    reason_code: str
    message: str
    hint: str = ""
    details: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "status": self.status,
            "reason_code": self.reason_code,
            "message": self.message,
            "hint": self.hint,
            "details": self.details,
        }


def _check_assets_dir(assets_dir: os.PathLike[str] | str) -> DoctorCheck:
    import pathlib

    target = pathlib.Path(assets_dir)
    try:
        target.mkdir(parents=True, exist_ok=True)
        probe_file = target / f".write_probe_{uuid.uuid4().hex[:8]}"
        probe_file.write_bytes(b"ok")
        retry_win_fs(probe_file.unlink)
        usage = shutil.disk_usage(target)
        free_gb = round(usage.free / (1024**3), 2)
    except OSError as exc:
        return DoctorCheck(
            id="assets_dir",
            name="成品目录与磁盘空间",
            status="blocked",
            reason_code="assets_dir_unwritable",
            message=f"成品目录不可写：{target}",
            hint="请更换到有写入权限的本地目录",
            details={"path": str(target), "error": str(exc)},
        )

    if free_gb < MIN_DISK_BLOCK_GB:
        return DoctorCheck(
            id="assets_dir",
            name="成品目录与磁盘空间",
            status="blocked",
            reason_code="disk_space_low",
            message=f"成品目录所在磁盘剩余空间不足（仅剩 {free_gb:.2f} GB）",
            hint="请清理磁盘空间或将成品目录改到其他硬盘",
            details={"path": str(target), "free_gb": free_gb},
        )
    if free_gb < MIN_DISK_WARN_GB:
        return DoctorCheck(
            id="assets_dir",
            name="成品目录与磁盘空间",
            status="warning",
            reason_code="disk_space_warning",
            message=f"成品目录可写，但剩余空间偏紧（{free_gb:.2f} GB）",
            hint="建议预留至少 10 GB 空间保存图片与视频",
            details={"path": str(target), "free_gb": free_gb},
        )
    return DoctorCheck(
        id="assets_dir",
        name="成品目录与磁盘空间",
        status="ok",
        reason_code="ok",
        message=f"成品目录可写，剩余 {free_gb:.1f} GB",
        details={"path": str(target), "free_gb": free_gb},
    )


def run_doctor(
    config: CoreConfig,
    *,
    comfy_engine: ComfyUIEngine | None = None,
    tela_engine: TelaEngine | None = None,
    gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
    platform_name: str | None = None,
    machine_arch: str | None = None,
) -> dict[str, Any]:
    """Run the full environment checklist and return structured capability status."""
    checks: list[DoctorCheck] = []

    if config.engine_mode == "mock":
        checks.append(
            DoctorCheck(
                id="platform_gpu",
                name="系统与显卡",
                status="ok",
                reason_code="mock_mode",
                message="当前处于 Mock 零显存模式，已跳过真实显卡检查",
            )
        )
        assets_check = _check_assets_dir(config.assets_dir)
        checks.append(assets_check)
        cap_ok = assets_check.status != "blocked"
        return {
            "ok": cap_ok,
            "engine_mode": "mock",
            "gpu": None,
            "capabilities": {
                "image": {"available": cap_ok, "engine": "mock", "reason_code": assets_check.reason_code},
                "video": {"available": cap_ok, "engine": "mock", "reason_code": assets_check.reason_code},
            },
            "checks": [c.to_dict() for c in checks],
        }

    plat = platform_name or sys.platform
    arch = (machine_arch or platform.machine()).lower()
    if plat != "win32" or arch not in ("amd64", "x86_64"):
        checks.append(
            DoctorCheck(
                id="platform_gpu",
                name="系统与显卡",
                status="blocked",
                reason_code="unsupported_platform",
                message="本地生成需要 Windows x64 系统与 NVIDIA 显卡",
                hint="请在装有 NVIDIA 显卡的 Windows x64 电脑上运行",
                details={"platform": plat, "arch": arch},
            )
        )
        return {
            "ok": False,
            "engine_mode": "real",
            "gpu": None,
            "capabilities": {
                "image": {"available": False, "engine": "comfyui", "reason_code": "unsupported_platform"},
                "video": {"available": False, "engine": "tela", "reason_code": "unsupported_platform"},
            },
            "checks": [c.to_dict() for c in checks],
        }

    try:
        gpu = gpu_query_fn()
    except CoreError as exc:
        checks.append(
            DoctorCheck(
                id="platform_gpu",
                name="系统与显卡",
                status="blocked",
                reason_code=exc.code,
                message=exc.message,
                hint="请确认电脑装有 NVIDIA 显卡并已安装官方驱动",
                details=exc.details,
            )
        )
        return {
            "ok": False,
            "engine_mode": "real",
            "gpu": None,
            "capabilities": {
                "image": {"available": False, "engine": "comfyui", "reason_code": exc.code},
                "video": {"available": False, "engine": "tela", "reason_code": exc.code},
            },
            "checks": [c.to_dict() for c in checks],
        }

    if gpu.total_gb < MIN_VRAM_GB:
        checks.append(
            DoctorCheck(
                id="platform_gpu",
                name="系统与显卡",
                status="blocked",
                reason_code="vram_too_small",
                message=f"显卡 {gpu.name} 总显存 {gpu.total_gb:.1f} GB，低于最低要求 {MIN_VRAM_GB:.0f} GB",
                hint="需要 12 GB 及以上显存的 NVIDIA 显卡（推荐 16 GB）",
                details=gpu.to_dict(),
            )
        )
        return {
            "ok": False,
            "engine_mode": "real",
            "gpu": gpu.to_dict(),
            "capabilities": {
                "image": {"available": False, "engine": "comfyui", "reason_code": "vram_too_small"},
                "video": {"available": False, "engine": "tela", "reason_code": "vram_too_small"},
            },
            "checks": [c.to_dict() for c in checks],
        }

    checks.append(
        DoctorCheck(
            id="platform_gpu",
            name="系统与显卡",
            status="ok",
            reason_code="ok",
            message=f"{gpu.name}（驱动 {gpu.driver_version}，显存剩余 {gpu.free_gb:.2f} / {gpu.total_gb:.2f} GB）",
            details=gpu.to_dict(),
        )
    )

    assets_check = _check_assets_dir(config.assets_dir)
    checks.append(assets_check)

    # Check ComfyUI + its workflow dependencies (image capability)
    comfy = comfy_engine or ComfyUIEngine(config.comfyui_url, gpu_query_fn=gpu_query_fn)
    comfy_probe = comfy.probe()
    image_available = False
    image_reason = comfy_probe.reason_code

    if not comfy_probe.available:
        checks.append(
            DoctorCheck(
                id="comfyui",
                name="ComfyUI 服务",
                status="blocked",
                reason_code=comfy_probe.reason_code,
                message=comfy_probe.message,
                hint="请先启动 ComfyUI，或在设置中确认 ComfyUI 地址",
                details=comfy_probe.details,
            )
        )
    else:
        checks.append(
            DoctorCheck(
                id="comfyui",
                name="ComfyUI 服务",
                status="ok",
                reason_code="ok",
                message=f"ComfyUI {comfy_probe.version} 已连接（{comfy_probe.address}）",
                details=comfy_probe.details,
            )
        )
        comfy_workflows = load_workflows(engine="comfyui", user_dir=config.data_dir / "workflows")
        ready_wf_ids: list[str] = []
        missing_all: list[dict[str, Any]] = []
        for wf in comfy_workflows:
            if wf.reason:
                continue
            missing = comfy.check_workflow_dependencies(wf)
            if not missing:
                ready_wf_ids.append(wf.id)
            else:
                missing_all.extend(missing)

        if ready_wf_ids and not missing_all:
            checks.append(
                DoctorCheck(
                    id="comfyui_workflows",
                    name="ComfyUI 工作流与模型",
                    status="ok",
                    reason_code="ok",
                    message=f"全部 {len(ready_wf_ids)} 个生图工作流节点与模型齐全（{', '.join(ready_wf_ids)}）",
                    details={"ready_workflows": ready_wf_ids},
                )
            )
            image_available = assets_check.status != "blocked"
            image_reason = "ok" if image_available else assets_check.reason_code
        elif ready_wf_ids:
            checks.append(
                DoctorCheck(
                    id="comfyui_workflows",
                    name="ComfyUI 工作流与模型",
                    status="warning",
                    reason_code="partial_models_missing",
                    message=f"可用工作流：{', '.join(ready_wf_ids)}；其余工作流缺少 {len(missing_all)} 项依赖",
                    hint="；".join(item["message"] for item in missing_all[:3]),
                    details={"ready_workflows": ready_wf_ids, "missing": missing_all},
                )
            )
            image_available = assets_check.status != "blocked"
            image_reason = "ok" if image_available else assets_check.reason_code
        else:
            checks.append(
                DoctorCheck(
                    id="comfyui_workflows",
                    name="ComfyUI 工作流与模型",
                    status="blocked",
                    reason_code="model_missing",
                    message="；".join(item["message"] for item in missing_all[:3]) or "缺少生图工作流所需模型",
                    hint="请将缺失模型放入 ComfyUI 对应目录后重新检测",
                    details={"ready_workflows": [], "missing": missing_all},
                )
            )
            image_available = False
            image_reason = "model_missing"

    # Check Tela + FFmpeg + MiniMax-H3 models (video capability, independent from image)
    tela = tela_engine or TelaEngine(
        tela_bin=config.tela_bin,
        models_dir=config.tela_models_dir,
        gpu_query_fn=gpu_query_fn,
    )
    if not tela.tela_bin:
        tela.tela_bin = discover_tela_bin()
    tela_probe = tela.probe()
    video_available = False
    video_reason = tela_probe.reason_code

    if not tela_probe.available:
        hint = (
            "请安装 FFmpeg 并将其加入 PATH（或设置 TELA_FFMPEG）"
            if tela_probe.reason_code == "ffmpeg_missing"
            else "请安装 Tela 并配置 tela.exe 与 MiniMax-H3 模型目录"
        )
        details = dict(tela_probe.details)
        if tela_probe.reason_code == "tela_not_found":
            details["missing"] = [{"name": "tela.exe", "target_dir": "%LOCALAPPDATA%/tela/bin"}]
        elif tela_probe.reason_code == "ffmpeg_missing":
            details["missing"] = [{"name": "ffmpeg.exe", "target_dir": "%LOCALAPPDATA%/tela/bin"}]
        checks.append(
            DoctorCheck(
                id="tela",
                name="Tela 与 MiniMax-H3 视频环境",
                status="blocked",
                reason_code=tela_probe.reason_code,
                message=tela_probe.message,
                hint=hint,
                details=details,
            )
        )
    else:
        tela_doctor_data = tela_probe.details.get("doctor") or {}
        tela_workflows = load_workflows(engine="tela")
        missing_tela: list[dict[str, Any]] = []
        ready_tela_ids: list[str] = []
        for wf in tela_workflows:
            if wf.reason:
                continue
            missing = tela.check_workflow_dependencies(wf, tela_doctor_data)
            if not missing:
                ready_tela_ids.append(wf.id)
            else:
                missing_tela.extend(missing)

        if ready_tela_ids and not missing_tela:
            checks.append(
                DoctorCheck(
                    id="tela",
                    name="Tela 与 MiniMax-H3 视频环境",
                    status="ok",
                    reason_code="ok",
                    message=f"Tela {tela_probe.version}、FFmpeg 与 MiniMax-H3 INT4 模型齐全",
                    details={
                        "version": tela_probe.version,
                        "models_dir": tela_probe.details.get("models_dir", ""),
                        "ready_workflows": ready_tela_ids,
                    },
                )
            )
            video_available = assets_check.status != "blocked"
            video_reason = "ok" if video_available else assets_check.reason_code
        else:
            first_code = (
                "ffmpeg_missing"
                if any(item["type"] == "ffmpeg" for item in missing_tela)
                else "model_missing"
            )
            checks.append(
                DoctorCheck(
                    id="tela",
                    name="Tela 与 MiniMax-H3 视频环境",
                    status="blocked",
                    reason_code=first_code,
                    message="；".join(item["message"] for item in missing_tela[:3]),
                    hint="请补齐缺失文件或检查 TELA_MODELS 目录",
                    details={"version": tela_probe.version, "missing": missing_tela},
                )
            )
            video_available = False
            video_reason = first_code

    return {
        "ok": image_available or video_available,
        "engine_mode": "real",
        "gpu": gpu.to_dict(),
        "capabilities": {
            "image": {"available": image_available, "engine": "comfyui", "reason_code": image_reason},
            "video": {"available": video_available, "engine": "tela", "reason_code": video_reason},
        },
        "checks": [c.to_dict() for c in checks],
    }
