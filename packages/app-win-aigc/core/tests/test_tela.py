"""Unit tests for TelaEngine using mocked tela doctor JSON and fake subprocesses."""

from __future__ import annotations

import json
import pathlib
import subprocess
import sys
import time
from typing import Any

import pytest
from PIL import Image

from win_aigc import h3
from win_aigc.store import CoreStore
from win_aigc.workflows import get_workflow
from win_aigc.engines.base import GenerateRequest
from win_aigc.engines.mock import build_minimal_mp4_bytes
from win_aigc.engines.tela import TelaEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo


def test_duration_range_and_frame_alignment(tmp_path):
    template = get_workflow(h3.WORKFLOW)
    first = _make_first_frame(tmp_path)

    def resolve(params):
        return GenerateRequest(template, "rain", tmp_path, params, {"frame": first}).resolved()

    assert resolve({})["seconds"] == resolve({"frames": "97"})["seconds"] == 4
    assert resolve({"frames": "121"})["seconds"] == 5
    for params in ({"seconds": 0}, {"seconds": 28}, {"seconds": 1.5}, {"seconds": True},
                   {"seconds": "5"}, {"seconds": 4, "frames": "121"}):
        with pytest.raises(CoreError):
            resolve(params)
    times = h3.timings([])["seconds"]
    assert len(times) == 27
    for seconds, entry in times.items():
        frames = h3.frame_count(resolve({"seconds": seconds}))
        assert (frames - 5) % 17 == 0 and abs(frames - seconds * 24) <= 8
        assert entry["duration"] == round(frames / 24, 2)
    assert h3.frame_count(resolve({"seconds": 27})) == 651


def test_history_times_use_successful_tela_jobs_across_pages(tmp_path):
    store = CoreStore(tmp_path / "db", tmp_path / "works")
    try:
        def record(params, elapsed, *, status="succeeded", engine="tela"):
            job = store.create_job(kind="video", engine=engine, workflow_id=h3.WORKFLOW, params=params)
            store.update_job(job["id"], status=status, started_at=100, finished_at=100 + elapsed)

        record({"frames": "97", "audio": True}, 127)
        record({"seconds": 4, "audio": True}, 100)
        record({"seconds": 4, "audio": True}, 110)
        record({"seconds": 4, "audio": True}, 9999)
        record({"seconds": 4, "audio": False}, 90)
        record({"seconds": 8, "audio": True}, 195)
        record({"seconds": 4}, 0)
        record({"seconds": 4}, 1, engine="mock")
        for _ in range(21):
            record({"seconds": 4}, 1, status="failed")
        table = store.video_timings()
        assert table["local"]
        times = table["seconds"]
        assert times[4]["sound"] == 110 and times[4]["silent"] == 90
        assert times[5]["sound"] == 141
        assert times[27]["sound"] == round(195 * 651 / 192)
    finally:
        store.close()


def _healthy_tela_doctor(
    *,
    ffmpeg: bool = True,
    missing_checkpoint: bool = False,
) -> dict[str, Any]:
    checkpoints = (
        []
        if missing_checkpoint
        else [{"name": "minimax-h3-fl2va-int4.safetensors", "family": "h3", "format": "INT4"}]
    )
    return {
        "ok": ffmpeg and not missing_checkpoint,
        "version": "0.5.21",
        "gpu": {"ok": True, "name": "RTX 4060 Ti", "vram_total_mb": 16379, "vram_free_mb": 14000},
        "media": {"ffmpeg": ffmpeg, "ffprobe": ffmpeg, "version": "ffmpeg 9.1"},
        "models": {
            "dir": "/models",
            "checkpoints": checkpoints,
            "text_encoders": ["qwen3vl_32b_minimax_h3_int4.safetensors"],
            "vaes": [
                "minimax_h3_audio_vae_fp32.safetensors",
                "minimax_h3_video_vae_int8_convrot.safetensors",
            ],
            "loras": ["pika_h3_flex_fl2va_v1_bf16.safetensors"],
        },
    }


def _make_first_frame(tmp_path: pathlib.Path) -> pathlib.Path:
    img = tmp_path / "first.png"
    Image.new("RGB", (64, 64), (10, 20, 30)).save(img, format="PNG")
    return img


def test_tela_probe_missing_binary_and_missing_ffmpeg() -> None:
    eng_missing = TelaEngine(tela_bin=None)
    p0 = eng_missing.probe()
    assert not p0.available
    assert p0.reason_code == "tela_not_found"

    eng_no_ff = TelaEngine(
        tela_bin="tela.exe",
        doctor_runner=lambda _c, _e: subprocess.CompletedProcess(
            args=[], returncode=1, stdout=json.dumps(_healthy_tela_doctor(ffmpeg=False)), stderr=""
        ),
    )
    p1 = eng_no_ff.probe()
    assert not p1.available
    assert p1.reason_code == "ffmpeg_missing"
    assert "FFmpeg" in p1.message


def test_tela_gpu_warning_preserves_model_checks_and_submission(tmp_path):
    data = _healthy_tela_doctor()
    data.update(ok=False, gpu={"ok": False})
    engine = TelaEngine(
        tela_bin="tela.exe",
        doctor_runner=lambda _c, _e: subprocess.CompletedProcess(
            args=[], returncode=1, stdout=json.dumps(data), stderr=""
        ),
    )
    probe = engine.probe()
    assert probe.available and probe.reason_code == "gpu_unsupported"
    request = GenerateRequest(get_workflow("minimax_h3_i2v"), "云", tmp_path, inputs={"frame": _make_first_frame(tmp_path)})
    assert engine.validate(request).ok
    data["models"]["checkpoints"].clear()
    assert engine.validate(request).error.code == "model_missing"


def test_tela_validate_missing_model_and_invalid_frames(tmp_path: pathlib.Path) -> None:
    first = _make_first_frame(tmp_path)
    eng = TelaEngine(
        tela_bin="tela.exe",
        doctor_runner=lambda _c, _e: subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps(_healthy_tela_doctor(missing_checkpoint=True)), stderr=""
        ),
    )
    v1 = eng.validate(
        GenerateRequest(get_workflow("minimax_h3_i2v"), prompt="gentle rain", output_dir=tmp_path, inputs={"frame": first})
    )
    assert not v1.ok
    assert isinstance(v1.error, CoreError)
    assert v1.error.code == "model_missing"
    assert "minimax-h3-fl2va-int4.safetensors" in v1.error.message

    v2 = eng.validate(
        GenerateRequest(get_workflow("minimax_h3_i2v"), prompt="gentle rain", output_dir=tmp_path, inputs={"frame": first}, params={"frames": "50"})
    )
    assert not v2.ok
    assert v2.error.code == "invalid_params"


def test_tela_submit_poll_parses_stages_and_produces_mp4(tmp_path: pathlib.Path) -> None:
    first = _make_first_frame(tmp_path)
    mp4_hex = build_minimal_mp4_bytes(4200).hex()

    def fake_popen(cmd: list[str], **kwargs: Any) -> subprocess.Popen[str]:
        assert cmd[cmd.index("--audio") + 1] == "none"
        assert cmd[cmd.index("--frames") + 1] == "192"
        assert cmd[cmd.index("--metadata") + 1] == "none"
        assert cmd[cmd.index("--size") + 1] == "1344x768"
        out_idx = cmd.index("-o") + 1
        out_path = cmd[out_idx]
        script = (
            "import pathlib, time\n"
            "print('dit_load budget_mib=13317', flush=True)\n"
            "print('text_encoder prefix=miss', flush=True)\n"
            "print('dit_stream resident=46/50', flush=True)\n"
            "print('video_vae loaded', flush=True)\n"
            "print('[tela:perf] total=195.1s peak_vram=15.24GiB', flush=True)\n"
            f"pathlib.Path({out_path!r}).write_bytes(bytes.fromhex({mp4_hex!r}))\n"
            "print('clip i=1/1 out=done', flush=True)\n"
        )
        return subprocess.Popen([sys.executable, "-c", script], **kwargs)

    eng = TelaEngine(
        tela_bin="tela.exe",
        video_timings=lambda: h3.timings([({"seconds": 8, "audio": False}, 292)]),
        doctor_runner=lambda _c, _e: subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps(_healthy_tela_doctor()), stderr=""
        ),
        popen_fn=fake_popen,
        gpu_query_fn=lambda: GpuInfo("RTX 4060 Ti", "581.80", 16380, 2100, 14000),
    )
    ref = eng.submit(
        GenerateRequest(
            get_workflow("minimax_h3_i2v"),
            prompt="camera slowly pans",
            output_dir=tmp_path,
            inputs={"frame": first},
            params={"seconds": 8, "shift": "7/3", "audio": False, "ratio": "16:9", "seed": 7},
        )
    )
    assert eng._active_jobs[ref.ref_id].estimated_s == 292
    for _ in range(50):
        res = eng.poll(ref)
        if res.status != "running":
            break
        time.sleep(0.05)

    assert res.status == "succeeded"
    assert res.output_path is not None and res.output_path.is_file()
    assert res.media_info["tela_perf"]["peak_vram_gib"] == 15.24


def test_tela_cancel_stops_running_process(tmp_path: pathlib.Path) -> None:
    first = _make_first_frame(tmp_path)

    def fake_popen(_cmd: list[str], **kwargs: Any) -> subprocess.Popen[str]:
        return subprocess.Popen(
            [sys.executable, "-c", "import time; print('dit_stream resident=46/50', flush=True); time.sleep(30)"],
            **kwargs,
        )

    eng = TelaEngine(
        tela_bin="tela.exe",
        doctor_runner=lambda _c, _e: subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps(_healthy_tela_doctor()), stderr=""
        ),
        popen_fn=fake_popen,
    )
    ref = eng.submit(
        GenerateRequest(get_workflow("minimax_h3_i2v"), prompt="test", output_dir=tmp_path, inputs={"frame": first})
    )
    time.sleep(0.1)
    assert eng.poll(ref).status == "running"
    eng.cancel(ref)
    assert ref.ref_id not in eng._active_jobs
