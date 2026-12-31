"""Unit tests for CoreStore, CoreRunner VRAM switching, doctor, and CLI (mock mode)."""

from __future__ import annotations

import json
import pathlib
import shutil
from types import SimpleNamespace
from typing import Any

import pytest
from PIL import Image

from win_aigc.cli import run_cli
from win_aigc.config import CoreConfig
from win_aigc.doctor import run_doctor
from win_aigc.workflows import get_workflow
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
from win_aigc.engines.mock import MockEngine, build_minimal_mp4_bytes
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo
from win_aigc.runner import CoreRunner, prepare_gpu_for
from win_aigc.store import CoreStore


class StubGpuEngine(Engine):
    """Minimal fake GPU engine to test engine-agnostic switching and VRAM guards."""

    uses_gpu = True

    def __init__(self, engine_id: str, kind: JobKind, min_free_mib: int, gpu_state: dict[str, int]) -> None:
        self.engine_id = engine_id
        self.supported_kinds = (kind,)
        self._min_free_mib = min_free_mib
        self._gpu_state = gpu_state
        self.release_calls = 0

    def probe(self) -> EngineProbe:
        return EngineProbe(engine_id=self.engine_id, available=True, version="1.0")

    def options(self) -> EngineOptions:
        return EngineOptions(engine_id=self.engine_id, workflows=[])

    def validate(self, request: GenerateRequest) -> ValidationResult:
        return ValidationResult(
            ok=True,
            workflow_id=f"{self.engine_id}_wf",
            workflow_hash="abc123",
            min_free_vram_mib=self._min_free_mib,
            resolved_params={"prompt": request.prompt, "width": 64, "height": 64},
        )

    def submit(self, request: GenerateRequest) -> EngineJobRef:
        out = request.output_dir / f".tmp_{self.engine_id}.{'png' if request.kind == 'image' else 'mp4'}"
        if request.kind == "image":
            Image.new("RGB", (64, 64), (100, 120, 140)).save(out, format="PNG")
            # Simulate ComfyUI keeping models cached after generation
            self._gpu_state["free_mib"] = 2700
            self._gpu_state["used_mib"] = 13400
        else:
            out.write_bytes(build_minimal_mp4_bytes(4000))
            # Simulate Tela exiting and freeing VRAM
            self._gpu_state["free_mib"] = 13900
            self._gpu_state["used_mib"] = 2200
        return EngineJobRef(
            engine_id=self.engine_id,
            ref_id="ref-1",
            workflow_id=f"{self.engine_id}_wf",
            workflow_hash="abc123",
            engine_version="1.0",
            resolved_params={"prompt": request.prompt, "width": 64, "height": 64},
            extra={"out": str(out)},
        )

    def poll(self, ref: EngineJobRef) -> PollResult:
        return PollResult(status="succeeded", progress=100, stage="done", output_path=pathlib.Path(ref.extra["out"]))

    def cancel(self, ref: EngineJobRef) -> None:
        del ref

    def release(self) -> ReleaseResult:
        self.release_calls += 1
        self._gpu_state["free_mib"] = 13600
        self._gpu_state["used_mib"] = 2500
        return ReleaseResult(released=True, free_mib=13600, used_mib=2500)


def test_store_rejects_corrupt_image_and_mp4(tmp_path: pathlib.Path) -> None:
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    try:
        bad_png = store.temp_dir / "bad.png"
        bad_png.write_bytes(b"not a png")
        with pytest.raises(CoreError) as exc1:
            store.ingest_asset(bad_png, kind="image")
        assert exc1.value.code == "corrupt_output"
        assert not bad_png.exists()

        bad_mp4 = store.temp_dir / "bad.mp4"
        bad_mp4.write_bytes(b"not an mp4 at all")
        with pytest.raises(CoreError) as exc2:
            store.ingest_asset(bad_mp4, kind="video")
        assert exc2.value.code == "corrupt_output"
        assert not bad_mp4.exists()
    finally:
        store.close()


def test_runner_passes_the_recorded_random_seed_to_submit(tmp_path, monkeypatch):
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    try:
        engine = MockEngine()
        seeds = iter([120, 121])
        monkeypatch.setattr("win_aigc.workflows.parameters.random.randint", lambda lo, hi: next(seeds))
        submit = engine.submit

        def check_seed(request):
            ref = submit(request)
            assert ref.resolved_params == store.get_job(request.client_tag)["params"]
            return ref

        monkeypatch.setattr(engine, "submit", check_seed)
        runner = CoreRunner(store, {"mock": engine})
        runner.run_one(GenerateRequest(get_workflow("krea2_turbo"), "天空", store.temp_dir))
    finally:
        store.close()


def test_runner_switches_engines_and_enforces_vram_threshold(tmp_path: pathlib.Path) -> None:
    gpu_state = {"free_mib": 13900, "used_mib": 2200}
    img_eng = StubGpuEngine("comfyui", "image", min_free_mib=10240, gpu_state=gpu_state)
    vid_eng = StubGpuEngine("tela", "video", min_free_mib=11264, gpu_state=gpu_state)

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    try:
        runner = CoreRunner(
            store,
            {"comfyui": img_eng, "tela": vid_eng},
            gpu_query_fn=lambda: GpuInfo("RTX 4060 Ti", "581.80", 16380, gpu_state["used_mib"], gpu_state["free_mib"]),
            poll_interval_s=0.01,
        )
        # 1st image -> ComfyUI holds VRAM (free drops to 2700 MiB)
        r1 = runner.run_one(GenerateRequest(get_workflow("krea2_turbo"), prompt="p1", output_dir=store.temp_dir))
        assert img_eng.release_calls == 0

        # Consecutive same engine + same workflow reuses warm cache without releasing VRAM
        r1b = runner.run_one(GenerateRequest(get_workflow("krea2_turbo"), prompt="p1b", output_dir=store.temp_dir))
        assert img_eng.release_calls == 0
        assert r1b.metrics["warm_cache_reuse"] is True

        # Switch to video -> runner MUST call img_eng.release() automatically!
        r2 = runner.run_one(
            GenerateRequest(get_workflow("minimax_h3_i2v"), prompt="v1", output_dir=store.temp_dir, inputs={"frame": r1.asset_path}),
            inputs={"frame": r1.asset["id"]},
        )
        assert img_eng.release_calls == 1
        assert r2.asset["kind"] == "video"
        assert r2.asset["thumb_path"] is not None

        # Simulate external app hogging GPU so even after release free VRAM stays at 3000 MiB
        def _blocked_release() -> ReleaseResult:
            return ReleaseResult(released=True, free_mib=3000, used_mib=13100)

        img_eng.release = _blocked_release  # type: ignore[method-assign]
        vid_eng.release = _blocked_release  # type: ignore[method-assign]
        gpu_state["free_mib"] = 3000
        gpu_state["used_mib"] = 13100

        with pytest.raises(CoreError) as exc_info:
            runner.run_one(GenerateRequest(get_workflow("krea2_turbo"), prompt="oom", output_dir=store.temp_dir))
        assert exc_info.value.code == "insufficient_vram"
        assert "显存不足" in exc_info.value.message
    finally:
        store.close()


def test_twelve_gb_card_releases_cache_and_attempts_image_to_image(tmp_path):
    workflow = get_workflow("krea2_i2i")
    engine = StubGpuEngine("comfyui", "image", workflow.min_free_vram_mib, {})
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    try:
        gpu, _ = prepare_gpu_for(
            store, {"comfyui": engine}, engine, workflow.id, workflow.min_free_vram_mib,
            gpu_query_fn=lambda: GpuInfo("RTX", "1", 12288, 2048, 10240),
        )
        assert engine.release_calls == 1
        assert gpu.total_mib < workflow.min_free_vram_mib
    finally:
        store.close()


def test_runner_saves_image_and_reports_unknown_readings_without_nvidia_smi(tmp_path):
    def no_gpu():
        raise CoreError("gpu_probe_failed", "无法读取显存")

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    try:
        engine = StubGpuEngine("comfyui", "image", min_free_mib=10240, gpu_state={})
        runner = CoreRunner(store, {"comfyui": engine}, gpu_query_fn=no_gpu)
        result = runner.run_one(GenerateRequest(get_workflow("krea2_turbo"), "树", store.temp_dir))
        assert result.asset_path.is_file()
        for key in ("before_free_mib", "peak_used_mib", "min_free_mib", "after_free_mib"):
            assert result.metrics[key] is None
    finally:
        store.close()


def test_doctor_warns_on_low_space_but_requires_writable_output(tmp_path, monkeypatch):
    cfg = CoreConfig.resolve(data_dir=tmp_path, engine_mode="mock")
    monkeypatch.setattr(shutil, "disk_usage", lambda _: SimpleNamespace(free=512 * 1024**2))
    report = run_doctor(cfg)
    assert report["ok"]
    assert report["checks"][-1]["status"] == "warning"
    assert report["checks"][-1]["details"]["free_gb"] == 0.5
    cfg.assets_dir.rmdir()
    cfg.assets_dir.write_text("occupied")
    report = run_doctor(cfg)
    assert not report["ok"]
    assert report["checks"][-1]["reason_code"] == "assets_dir_unwritable"


def test_doctor_short_circuits_on_non_windows(tmp_path: pathlib.Path) -> None:
    cfg = CoreConfig.resolve(data_dir=tmp_path, engine_mode="real")
    report = run_doctor(cfg, platform_name="darwin", machine_arch="arm64")
    assert not report["ok"]
    assert len(report["checks"]) == 1
    assert report["checks"][0]["reason_code"] == "unsupported_platform"


def test_cli_mock_end_to_end_image_and_video(tmp_path: pathlib.Path, capsys: pytest.CaptureFixture[str]) -> None:
    base_args = ["--data-dir", str(tmp_path), "--engine-mode", "mock", "--json"]

    assert run_cli([*base_args, "doctor"]) == 0
    doc = json.loads(capsys.readouterr().out)
    assert doc["ok"] is True

    assert run_cli([*base_args, "generate", "--workflow", "krea2_turbo", "--prompt", "雨夜街头的女孩", "--params", json.dumps({"count": 2, "seed": 10})]) == 0
    img_out = json.loads(capsys.readouterr().out)
    assert len(img_out["items"]) == 2
    first_asset_id = img_out["items"][0]["asset_id"]
    assert pathlib.Path(img_out["items"][0]["file"]).is_file()

    assert run_cli([*base_args, "generate", "--workflow", "minimax_h3_i2v", "--inputs", json.dumps({"frame": first_asset_id}), "--prompt", "微风吹动头发"]) == 0
    vid_out = json.loads(capsys.readouterr().out)["items"][0]
    assert vid_out["inputs"]["frame"] == first_asset_id
    assert pathlib.Path(vid_out["file"]).is_file()
    assert vid_out["asset"]["thumb_path"] is not None

    # Unknown asset_id fails cleanly with structured JSON error
    assert run_cli([*base_args, "generate", "--workflow", "minimax_h3_i2v", "--inputs", json.dumps({"frame": "ast_missing"}), "--prompt", "test"]) == 1
    err_out = json.loads(capsys.readouterr().out)
    assert err_out["error"]["code"] == "asset_not_found"
