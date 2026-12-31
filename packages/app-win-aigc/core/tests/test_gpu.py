"""Unit tests for nvidia-smi parsing, async VRAM release polling, and Job Objects."""

from __future__ import annotations

import subprocess
import sys
import time

import pytest

from win_aigc.errors import CoreError
from win_aigc.gpu import (
    GpuInfo,
    ProcessJobGuard,
    parse_nvidia_smi_csv,
    subprocess_creationflags,
    wait_for_vram_release,
)


def test_parse_nvidia_smi_csv_valid() -> None:
    info = parse_nvidia_smi_csv("NVIDIA GeForce RTX 4060 Ti, 581.80, 16380, 2554, 13556\n")
    assert info.name == "NVIDIA GeForce RTX 4060 Ti"
    assert info.driver_version == "581.80"
    assert info.total_mib == 16380
    assert info.used_mib == 2554
    assert info.free_mib == 13556


def test_parse_nvidia_smi_csv_invalid() -> None:
    with pytest.raises(CoreError) as exc_info:
        parse_nvidia_smi_csv("")
    assert exc_info.value.code == "gpu_unavailable"

    with pytest.raises(CoreError) as exc_info2:
        parse_nvidia_smi_csv("bad,line")
    assert exc_info2.value.code == "gpu_probe_failed"


def test_vram_release_can_lose_the_driver_during_polling():
    readings = iter(["RTX 4060 Ti, 581.80, 16380, 2554, 13556", ""])

    def query():
        return parse_nvidia_smi_csv(next(readings))

    assert wait_for_vram_release(query, before_free_mib=12000, sleep_fn=lambda _: None) is None


def test_wait_for_vram_release_waits_until_settled() -> None:
    # Simulates ComfyUI /free: 2740 -> 5588 -> 13556 -> 13556 -> 13557
    readings = iter(
        [
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 13370, 2740),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 10522, 5588),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2554, 13556),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2554, 13556),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2553, 13557),
        ]
    )
    now = [0.0]

    def fake_clock() -> float:
        return now[0]

    def fake_sleep(sec: float) -> None:
        now[0] += sec

    result = wait_for_vram_release(
        lambda: next(readings),
        before_free_mib=2740,
        timeout_s=10.0,
        poll_interval_s=0.25,
        stable_polls=2,
        sleep_fn=fake_sleep,
        clock_fn=fake_clock,
    )
    assert result.free_mib == 13557
    assert now[0] == pytest.approx(1.0)


@pytest.mark.skipif(sys.platform != "win32", reason="Windows Job Object behavior")
def test_process_job_guard_terminates_child_on_terminate_all() -> None:
    guard = ProcessJobGuard()
    proc = subprocess.Popen(
        [sys.executable, "-c", "import time; time.sleep(60)"],
        creationflags=subprocess_creationflags(),
    )
    try:
        guard.attach(proc)
        assert proc.poll() is None
        guard.terminate_all(exit_code=1)
        rc = proc.wait(timeout=5.0)
        assert rc == 1
    finally:
        guard.close()
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5.0)
