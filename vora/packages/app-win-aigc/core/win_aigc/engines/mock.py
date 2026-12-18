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
from win_aigc.workflows import canonical_json_hash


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
            workflows=[
                {
                    "id": "mock_image",
                    "name": "Mock 文生图",
                    "engine": "mock",
                    "kind": "image",
                    "default": True,
                    "defaults": {"width": 768, "height": 1344, "steps": 8, "cfg": 1.0},
                    "vram": {"min_free_mib": 0},
                    "content_hash": canonical_json_hash({"id": "mock_image", "v": 1}),
                },
                {
                    "id": "mock_video",
                    "name": "Mock 图生视频",
                    "engine": "mock",
                    "kind": "video",
                    "default": True,
                    "defaults": {"width": 768, "height": 1344, "frames": 97, "shift": "7/3", "audio": "none"},
                    "vram": {"min_free_mib": 0},
                    "content_hash": canonical_json_hash({"id": "mock_video", "v": 1}),
                },
            ],
            models={"mock": ["mock-model.safetensors"]},
            loras=[],
        )

    def validate(self, request: GenerateRequest) -> ValidationResult:
        if not request.prompt.strip():
            return ValidationResult(ok=False, error=CoreError("invalid_params", "提示词不能为空"))
        if request.kind == "video":
            if request.input_image_path is None or not request.input_image_path.is_file():
                return ValidationResult(
                    ok=False,
                    error=CoreError("asset_not_found", "找不到作为首帧的图片文件"),
                )
            wf_id = request.workflow_id or "mock_video"
            resolved = {
                "prompt": request.prompt.strip(),
                "width": int(request.width or 768),
                "height": int(request.height or 1344),
                "frames": int(request.frames or 97),
                "shift": str(request.shift or "7/3"),
                "audio": str(request.audio or "none"),
                "seed": int(request.seed if request.seed is not None else random.randint(1, 2**31 - 1)),
            }
        else:
            wf_id = request.workflow_id or "mock_image"
            resolved = {
                "prompt": request.prompt.strip(),
                "width": int(request.width or 768),
                "height": int(request.height or 1344),
                "steps": int(request.steps or 8),
                "cfg": float(request.cfg or 1.0),
                "seed": int(request.seed if request.seed is not None else random.randint(1, 2**31 - 1)),
                "loras": [item.to_dict() for item in request.loras],
            }
        return ValidationResult(
            ok=True,
            workflow_id=wf_id,
            workflow_hash=canonical_json_hash({"id": wf_id, "v": 1}),
            min_free_vram_mib=0,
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

        if request.kind == "image":
            out_path = request.output_dir / f".tmp_{ref_id}.png"
            w, h = int(resolved["width"]), int(resolved["height"])
            rng = random.Random(int(resolved["seed"]))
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
                "width": int(resolved["width"]),
                "height": int(resolved["height"]),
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

    def release(self) -> ReleaseResult:
        return ReleaseResult(released=True, reason_code="ok", message="Mock 引擎无需释放显存")
