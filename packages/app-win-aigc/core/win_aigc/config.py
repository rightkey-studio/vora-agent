"""Runtime configuration and path resolution for win-aigc core."""

from __future__ import annotations

import os
import pathlib
import shutil
import sys
from dataclasses import dataclass

from win_aigc.errors import CoreError

DEFAULT_COMFYUI_URL = "http://127.0.0.1:8000"
_FOLDERS = {
    "comfyui": {"diffusion_models", "text_encoders", "vae", "checkpoints", "loras", "upscale_models"},
    "tela": {"diffusion_models", "text_encoders", "vae", "loras", "bin"},
}


def default_data_dir() -> pathlib.Path:
    """Resolve the persistent data directory outside the repository and package tree."""
    env_data = os.environ.get("WIN_AIGC_DATA_DIR", "").strip()
    if env_data:
        return pathlib.Path(env_data).expanduser().resolve()
    data_home = os.environ.get("VORA_DATA_HOME", "").strip()
    if data_home:
        return (pathlib.Path(data_home).expanduser() / "win-aigc").resolve()
    return (pathlib.Path.home() / ".vora-agent" / "data" / "win-aigc").resolve()


def discover_tela_bin(configured: str | None = None) -> str | None:
    """Locate the Tela executable from explicit config, env, PATH, or standard install dir."""
    candidates: list[str] = []
    if configured and configured.strip():
        candidates.append(configured.strip())
    env_bin = os.environ.get("WIN_AIGC_TELA_BIN", "").strip()
    if env_bin:
        candidates.append(env_bin)

    for candidate in candidates:
        path = pathlib.Path(candidate).expanduser()
        if path.is_file():
            return str(path.resolve())
        resolved = shutil.which(candidate)
        if resolved:
            return str(pathlib.Path(resolved).resolve())

    on_path = shutil.which("tela.exe" if sys.platform == "win32" else "tela")
    if on_path:
        return str(pathlib.Path(on_path).resolve())

    if sys.platform == "win32":
        local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
        if local_app_data:
            std = pathlib.Path(local_app_data) / "tela" / "bin" / "tela.exe"
            if std.is_file():
                return str(std.resolve())
    return None


@dataclass(frozen=True)
class CoreConfig:
    """Resolved runtime configuration for a single CLI or service invocation."""

    data_dir: pathlib.Path
    assets_dir: pathlib.Path
    db_path: pathlib.Path
    comfyui_url: str
    comfyui_dir: pathlib.Path | None
    tela_bin: str | None
    tela_models_dir: pathlib.Path | None
    engine_mode: str = "real"
    vram_override_free_mib: int | None = None

    def model_folder(self, engine: str, category: str) -> pathlib.Path:
        """Open only existing local folders selected by category under configured roots."""
        if (not isinstance(engine, str) or not isinstance(category, str)
                or category not in _FOLDERS.get(engine, set())):
            raise CoreError("invalid_params", "模型目录类别无效")
        root = self.comfyui_dir if engine == "comfyui" else self.tela_models_dir
        if category == "bin":
            base = os.environ.get("LOCALAPPDATA")
            root = pathlib.Path(base) / "tela" if base else None
        if not root or not root.is_absolute() or str(root).startswith(("\\\\", "//")):
            raise CoreError("invalid_params", "请先在引擎设置中填写本机的 ComfyUI 或 H3 模型目录")
        if engine == "comfyui" and (root / "models").is_dir():
            root = root / "models"
        target = root / category
        if (root.is_symlink() or root.is_junction() or target.is_symlink() or target.is_junction()
                or not target.is_dir() or target.resolve() != target):
            raise CoreError("asset_file_missing", f"找不到本机的 {category} 文件夹，请检查引擎设置")
        return target

    @classmethod
    def resolve(
        cls,
        *,
        data_dir: str | pathlib.Path | None = None,
        assets_dir: str | pathlib.Path | None = None,
        comfyui_url: str | None = None,
        comfyui_dir: str | pathlib.Path | None = None,
        tela_bin: str | None = None,
        tela_models_dir: str | pathlib.Path | None = None,
        engine_mode: str | None = None,
    ) -> CoreConfig:
        """Build a resolved CoreConfig from explicit arguments and environment defaults."""
        resolved_data = (
            pathlib.Path(data_dir).expanduser().resolve()
            if data_dir
            else default_data_dir()
        )
        env_assets = os.environ.get("WIN_AIGC_ASSETS_DIR", "").strip()
        if assets_dir:
            resolved_assets = pathlib.Path(assets_dir).expanduser().resolve()
        elif env_assets:
            resolved_assets = pathlib.Path(env_assets).expanduser().resolve()
        else:
            resolved_assets = (resolved_data / "assets").resolve()

        resolved_comfy_url = (
            (comfyui_url or os.environ.get("WIN_AIGC_COMFY_URL") or DEFAULT_COMFYUI_URL)
            .strip()
            .rstrip("/")
        )
        raw_comfy_dir = comfyui_dir or os.environ.get("WIN_AIGC_COMFY_DIR", "").strip() or None
        resolved_comfy_dir = pathlib.Path(raw_comfy_dir).expanduser().resolve() if raw_comfy_dir else None

        resolved_tela_bin = discover_tela_bin(tela_bin)
        raw_tela_models = (
            tela_models_dir
            or os.environ.get("WIN_AIGC_TELA_MODELS", "").strip()
            or os.environ.get("TELA_MODELS", "").strip()
            or None
        )
        resolved_tela_models = (
            pathlib.Path(raw_tela_models).expanduser().resolve() if raw_tela_models else None
        )

        raw_mode = (engine_mode or os.environ.get("WIN_AIGC_ENGINE") or "real").strip().lower()
        resolved_mode = "mock" if raw_mode == "mock" else "real"

        return cls(
            data_dir=resolved_data,
            assets_dir=resolved_assets,
            db_path=(resolved_data / "win-aigc.sqlite").resolve(),
            comfyui_url=resolved_comfy_url,
            comfyui_dir=resolved_comfy_dir,
            tela_bin=resolved_tela_bin,
            tela_models_dir=resolved_tela_models,
            engine_mode=resolved_mode,
        )
