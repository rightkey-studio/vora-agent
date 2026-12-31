"""LoRA library metadata, optional local previews and background ComfyUI discovery."""

from __future__ import annotations

import hashlib
import io
import json
import logging
import pathlib
import threading
import urllib.parse
from typing import Any

from PIL import Image

from win_aigc.config import CoreConfig
from win_aigc.engines.base import Engine
from win_aigc.engines.comfyui import ComfyUIEngine, trigger_words
from win_aigc.errors import CoreError
from win_aigc.store import CoreStore
from win_aigc.workflows.parameters import check, numeric, relative_name, safe_key


def _text(value: Any, limit: int, multiline: bool = False) -> bool:
    return (isinstance(value, str) and len(value.encode("utf-16-le")) <= 2 * limit
            and all(c.isprintable() or multiline and c in "\r\n\t" for c in value))


def validate_edit(body: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    """Only editable fields may cross the wire. Usage and file details are read-only."""
    names, patch = body.get("names"), body.get("patch")
    check(body.keys() == {"names", "patch"} and isinstance(names, list) and 1 <= len(names) <= 4096
          and all(relative_name(name) for name in names) and len(set(names)) == len(names), "请指定完整且不重复的 LoRA 名称")
    check(isinstance(patch, dict) and patch and patch.keys() <= {
        "alias", "star", "words", "note", "strength", "sample", "add", "drop"
    }, "请指定要修改的 LoRA 信息")
    for field, limit in (("alias", 200), ("words", 200), ("note", 500)):
        if field in patch:
            check(_text(patch[field], limit, field == "note"), f"LoRA 文字无效或超过 {limit} 字")
            patch[field] = patch[field].strip()
    if "star" in patch:
        check(type(patch["star"]) is bool, "收藏状态必须是开或关")
    if "strength" in patch:
        check(numeric(patch["strength"]) and -4 <= patch["strength"] <= 4, "常用强度必须在 -4 至 4 之间")
    if "sample" in patch:
        check(patch["sample"] is None or safe_key(patch["sample"]), "示例图编号无效")
    for field in ("add", "drop"):
        if field in patch:
            tags = patch[field]
            check(isinstance(tags, list) and 1 <= len(tags) <= 64
                  and all(_text(tag, 12) and tag.strip() and tag == tag.strip() for tag in tags), "每个标签须为 1 至 12 字")
    check(set(patch.get("add", [])).isdisjoint(patch.get("drop", [])), "不能同时添加和删除同一标签")
    return names, patch


def _regular_file(path: pathlib.Path) -> bool:
    return path.resolve(strict=True) == path and path.is_file() and not path.is_symlink()


def _sidecars(file: pathlib.Path, info: dict[str, Any]) -> bytes | None:
    """Read bounded sidecars only beside a verified model, and re-encode without EXIF or prompts."""
    stat = file.stat()
    info["size"] = stat.st_size
    info["added_at"] = getattr(stat, "st_birthtime", None)
    for suffix in (".civitai.info", ".json"):
        path = file.with_suffix(suffix)
        try:
            if not _regular_file(path) or path.stat().st_nlink != 1:
                continue
            with path.open("rb") as stream:
                data = stream.read(1024 * 1024 + 1)
            if len(data) > 1024 * 1024:
                continue
            metadata = json.loads(data)
            if isinstance(metadata, dict) and (words := trigger_words(metadata)):
                info.setdefault("words", words)
                break
        except (OSError, ValueError, RuntimeError):
            continue
    for prefix in (".preview", ""):
        for suffix in (".webp", ".png", ".jpg", ".jpeg"):
            path = file.with_suffix(prefix + suffix)
            try:
                if not _regular_file(path):
                    continue
                stat = path.stat()
                if stat.st_nlink != 1 or stat.st_size > 16 * 1024 * 1024:
                    continue
                with Image.open(path, formats=("PNG", "JPEG", "WEBP")) as image:
                    if image.width * image.height > 16_000_000:
                        continue
                    image.thumbnail((320, 320))
                    out = io.BytesIO()
                    image.convert("RGB").save(out, format="WEBP", quality=82)
                    return out.getvalue()
            except (OSError, ValueError, RuntimeError, SyntaxError, Image.DecompressionBombError):
                continue
    return None


class LoraLibrary:
    """One worker per core. Only names advertised by ComfyUI can schedule file reads."""

    def __init__(self, store: CoreStore, config: CoreConfig, engine: Engine | None, local: bool):
        self.store = store
        self.config = config
        self.engine = engine
        self.local = local and urllib.parse.urlsplit(config.comfyui_url).hostname in ("localhost", "127.0.0.1", "::1")
        self._condition = threading.Condition()
        self._names: list[str] | None = None
        self._info: dict[str, dict[str, Any]] = {}
        self._previews: dict[str, bytes] = {}
        self._pending: dict[str, object] = {}
        self._worker: threading.Thread | None = None
        self._closed = False

    def close(self) -> None:
        with self._condition:
            self._closed = True
            self._condition.notify_all()
        if self._worker:
            self._worker.join()

    def _local_file(self, name: str) -> pathlib.Path:
        if self.local and relative_name(name):
            try:
                root = self.config.model_folder("comfyui", "loras")
                file = root.joinpath(*name.replace("\\", "/").split("/"))
                if _regular_file(file):
                    return file
            except (OSError, RuntimeError):
                pass
        raise CoreError("asset_file_missing", "找不到本机的 LoRA 文件，请检查 ComfyUI 模型目录")

    def _live_names(self) -> list[str]:
        if isinstance(self.engine, ComfyUIEngine):
            return list(dict.fromkeys(self.engine.lora_names()))
        return self.engine.options().loras if self.engine and self.engine.simulates_all else []

    def reveal(self, name: str) -> pathlib.Path:
        check(relative_name(name), "请指定完整的 LoRA 名称")
        check(name in self._live_names(), "找不到这个 LoRA，请重新检查")
        return self._local_file(name)

    def update(self, body: dict[str, Any], *, generated_only: bool = False) -> list[dict[str, Any]]:
        names, patch = validate_edit(body)
        available = self._live_names()
        if not set(names).issubset(available):
            raise CoreError("model_missing", "找不到这个 LoRA，请重新检查")
        self.store.update_loras(names, patch, generated_only=generated_only)
        return self.snapshot(available)["lora_info"]

    def snapshot(self, names: list[str] | None = None, *, refresh: bool = False) -> dict[str, Any]:
        """Read current progress without polling the engine. A refresh also retries incomplete metadata."""
        if refresh or names is None and self._names is None:
            names = self._live_names()
        with self._condition:
            if names is not None and not self._closed:
                self._names = list(dict.fromkeys(names))
                if isinstance(self.engine, ComfyUIEngine):
                    keep = set() if refresh else set(self._names)
                    self._info = {k: v for k, v in self._info.items() if k in keep}
                    previews = {v.get("sample") for v in self._info.values()}
                    self._previews = {k: v for k, v in self._previews.items() if k in previews}
                    self._pending = {
                        k: object() if refresh else self._pending.get(k, object())
                        for k in self._names if k not in self._info
                    }
                    if self._pending and not self._worker:
                        self._worker = threading.Thread(target=self._scan, name="lora-metadata", daemon=True)
                        self._worker.start()
                    self._condition.notify_all()
            current, info, pending = self._names or [], self._info.copy(), bool(self._pending)
        return {"loras": current, "lora_info": self.store.lora_rows(current, info), "lora_pending": pending}

    def preview(self, key: str) -> bytes:
        with self._condition:
            if key not in self._previews:
                raise CoreError("thumb_not_found", "找不到 LoRA 预览图，请刷新清单")
            return self._previews[key]

    def _scan(self) -> None:
        assert isinstance(self.engine, ComfyUIEngine)
        while True:
            with self._condition:
                self._condition.wait_for(lambda: self._closed or self._pending)
                if self._closed:
                    return
                name, ticket = next(iter(self._pending.items()))
            info, preview = {}, None
            try:
                info = self.engine.lora_info([name]).get(name, {})
                if self.local and self.config.comfyui_dir:
                    preview = _sidecars(self._local_file(name), info)
            except (OSError, CoreError):
                pass
            except Exception:
                logging.getLogger(__name__).warning("无法读取单个 LoRA 的元数据，继续检查其他文件", exc_info=True)
            with self._condition:
                if self._pending.get(name) is not ticket:
                    continue
                if preview:
                    key = "lora_" + hashlib.sha256(preview).hexdigest()[:32]
                    self._previews[key] = preview
                    info["sample"] = key
                self._info[name] = info
                del self._pending[name]
