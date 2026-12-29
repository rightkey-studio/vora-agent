"""Zero-VRAM deterministic mock engine for non-GPU development and unit tests."""

from __future__ import annotations

import pathlib
import random
import struct
import uuid
from typing import Any

from PIL import Image, ImageDraw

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
from win_aigc.gpu import retry_win_fs


def _box(box_type: bytes, payload: bytes) -> bytes:
    return struct.pack(">I4s", 8 + len(payload), box_type) + payload


def build_minimal_mp4_bytes(duration_ms: int = 4000) -> bytes:
    """Build a structurally valid minimal ISO BMFF MP4 file (ftyp + moov/mvhd + mdat)."""
    ftyp = _box(b"ftyp", b"isom" + struct.pack(">I", 512) + b"isomiso2avc1mp41")
    timescale = 1000
    mvhd_payload = (
        struct.pack(">I", 0)  # version=0, flags=0
        + struct.pack(">IIII", 0, 0, timescale, max(1, duration_ms))
        + struct.pack(">IHH", 0x00010000, 0x0100, 0)  # rate=1.0, volume=1.0, reserved
        + b"\x00" * 8
        + struct.pack(">9I", 0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000)
        + b"\x00" * 24
        + struct.pack(">I", 2)  # next_track_ID
    )
    moov = _box(b"moov", _box(b"mvhd", mvhd_payload))
    mdat = _box(b"mdat", b"\x00" * 32)
    return ftyp + moov + mdat


class MockEngine(Engine):
    """Deterministic zero-VRAM engine returning valid PNG images and minimal MP4 videos."""

    engine_id = "mock"
    supported_kinds: tuple[JobKind, ...] = ("image", "video")
    uses_gpu = False
    simulates_all = True

    def __init__(self) -> None:
        self._jobs: dict[str, dict[str, Any]] = {}

    def probe(self) -> EngineProbe:
        return EngineProbe(
            engine_id=self.engine_id,
            available=True,
            version="mock-1.0",
            address="in-process",
            reason_code="ok",
            message="Mock 引擎已就绪（零显存模式）",
        )

    def options(self) -> EngineOptions:
        return EngineOptions(
            engine_id=self.engine_id,
            workflows=[tpl.to_option_dict() for tpl in self.workflows()],
            models={"mock": ["mock-model.safetensors"]},
            loras=["demo.safetensors", "styles\\portrait.safetensors"],
        )

    def validate(self, request: GenerateRequest) -> ValidationResult:
        try:
            resolved = request.resolved()
            for field in request.template.spec["params"]:
                if field["type"] == "loras":
                    for item in resolved.get(field["key"], []):
                        if item["name"] not in self.options().loras:
                            raise CoreError("model_missing", "找不到这个 LoRA，请重新检查")
        except CoreError as exc:
            return ValidationResult(ok=False, error=exc)
        return ValidationResult(
            ok=True,
            workflow_id=request.template.id,
            workflow_hash=request.template.content_hash,
            resolved_params=resolved,
        )

    def submit(self, request: GenerateRequest) -> EngineJobRef:
        validation = self.validate(request)
        if not validation.ok:
            assert isinstance(validation.error, CoreError)
            raise validation.error

        ref_id = f"mock_{uuid.uuid4().hex[:12]}"
        request.output_dir.mkdir(parents=True, exist_ok=True)
        resolved = dict(validation.resolved_params)

        w, h = request.template.dimensions(resolved)
        if not w and request.inputs:
            with Image.open(next(iter(request.inputs.values()))) as source:
                factor = int(resolved.get("scale", 1))
                w, h = source.width * factor, source.height * factor
        if not w:
            w, h = 768, 1344
        if w * h > 40_000_000:
            raise CoreError("invalid_params", "模拟生成的图片尺寸过大")
        if request.kind == "image":
            out_path = request.output_dir / f".tmp_{ref_id}.png"
            rng = random.Random(resolved.get("seed", 0))
            bg = (rng.randint(24, 96), rng.randint(24, 96), rng.randint(40, 120))
            img = Image.new("RGB", (w, h), color=bg)
            draw = ImageDraw.Draw(img)
            draw.rectangle([w // 8, h // 8, w * 7 // 8, h * 7 // 8], outline=(220, 220, 235), width=4)
            img.save(out_path, format="PNG")
            media_info: dict[str, Any] = {"width": w, "height": h}
        else:
            out_path = request.output_dir / f".tmp_{ref_id}.mp4"
            frames = int(resolved["frames"])
            duration_ms = int(round(frames * 1000 / 24.0))
            out_path.write_bytes(build_minimal_mp4_bytes(duration_ms=duration_ms))
            media_info = {
                "width": w,
                "height": h,
                "duration_ms": duration_ms,
            }

        self._jobs[ref_id] = {
            "status": "succeeded",
            "output_path": out_path,
            "media_info": media_info,
        }
        return EngineJobRef(
            engine_id=self.engine_id,
            ref_id=ref_id,
            workflow_id=validation.workflow_id,
            workflow_hash=validation.workflow_hash,
            engine_version="mock-1.0",
            resolved_params=resolved,
        )

    def poll(self, ref: EngineJobRef) -> PollResult:
        state = self._jobs.get(ref.ref_id)
        if state is None:
            return PollResult(
                status="failed",
                progress=0,
                stage="lost",
                error=CoreError("job_interrupted", "Mock 任务不存在"),
            )
        if state["status"] == "canceled":
            return PollResult(status="canceled", progress=0, stage="canceled")
        return PollResult(
            status="succeeded",
            progress=100,
            stage="done",
            output_path=state["output_path"],
            media_info=state["media_info"],
        )

    def cancel(self, ref: EngineJobRef) -> None:
        if ref.ref_id in self._jobs:
            self._jobs[ref.ref_id]["status"] = "canceled"
            retry_win_fs(lambda: self._jobs[ref.ref_id]["output_path"].unlink(missing_ok=True))

    def release(self) -> ReleaseResult:
        return ReleaseResult(released=True, reason_code="ok", message="Mock 引擎无需释放显存")
