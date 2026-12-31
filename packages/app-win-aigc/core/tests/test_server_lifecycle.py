"""Offline tests for CoreServer subprocess lifecycle: ready JSON, token auth, lock, stdin EOF."""

from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
import time

import httpx


def _spawn_serve(
    data_dir: pathlib.Path,
    *,
    token: str | None = "test-secret-token-123",
    extra_args: list[str] | None = None,
) -> subprocess.Popen[str]:
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    if token is not None:
        env["WIN_AIGC_TOKEN"] = token
    else:
        env.pop("WIN_AIGC_TOKEN", None)
    cmd = [
        sys.executable,
        "-m",
        "win_aigc.cli",
        "--data-dir",
        str(data_dir),
        "--engine-mode",
        "mock",
        "serve",
        *(extra_args or []),
    ]
    return subprocess.Popen(
        cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )


def _read_ready(proc: subprocess.Popen[str], timeout_s: float = 10.0) -> dict[str, object]:
    assert proc.stdout is not None
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        line = proc.stdout.readline()
        if line:
            return dict(json.loads(line))
        if proc.poll() is not None:
            err = proc.stderr.read() if proc.stderr else ""
            raise AssertionError(f"serve exited early ({proc.returncode}): {err}")
        time.sleep(0.05)
    raise TimeoutError("Timed out waiting for serve ready JSON")


def test_serve_ready_auth_exclusive_lock_and_stdin_eof_exit(tmp_path: pathlib.Path) -> None:
    token = "tok_live_verify_abc123"
    proc1 = _spawn_serve(tmp_path, token=token)
    try:
        ready = _read_ready(proc1)
        assert ready["type"] == "ready"
        assert ready["api_version"] == "v1"
        url = str(ready["url"])
        assert url.startswith("http://127.0.0.1:")

        with httpx.Client(base_url=url, trust_env=False, timeout=5.0) as client:
            # Missing token -> 401
            r_no_auth = client.get("/v1/status")
            assert r_no_auth.status_code == 401
            assert r_no_auth.json()["code"] == "unauthorized"

            # Wrong token -> 401
            r_bad_auth = client.get("/v1/status", headers={"Authorization": "Bearer wrong"})
            assert r_bad_auth.status_code == 401
            assert r_bad_auth.json()["code"] == "unauthorized"

            # Valid token -> 200
            r_ok = client.get("/v1/status", headers={"Authorization": f"Bearer {token}"})
            assert r_ok.status_code == 200
            body = r_ok.json()
            assert body["api_version"] == "v1"
            assert body["engine_mode"] == "mock"

        # Second instance against the same data_dir must exit immediately with code 2 (busy).
        proc2 = _spawn_serve(tmp_path, token="other-token")
        out2, err2 = proc2.communicate(timeout=10.0)
        assert proc2.returncode == 2
        busy_msg = json.loads(out2.strip().splitlines()[0])
        assert busy_msg["type"] == "busy"
        assert busy_msg["code"] == "already_running"
        assert "本地生成已在另一个窗口运行" in busy_msg["message"]
        assert "本地生成已在另一个窗口运行" in err2

        # Closing stdin triggers clean shutdown of proc1 with no orphan process.
        assert proc1.stdin is not None
        proc1.stdin.close()
        rc = proc1.wait(timeout=10.0)
        assert rc == 0
    finally:
        if proc1.poll() is None:
            proc1.kill()
            proc1.wait(timeout=5.0)


def test_serve_lock_released_after_hard_kill(tmp_path: pathlib.Path) -> None:
    proc1 = _spawn_serve(tmp_path, token="tok1")
    try:
        ready1 = _read_ready(proc1)
        assert ready1["type"] == "ready"
        # Hard kill simulates OS crash / TerminateProcess.
        proc1.kill()
        proc1.wait(timeout=5.0)

        # Kernel must have released the exclusive file handle so a restart succeeds immediately.
        proc2 = _spawn_serve(tmp_path, token="tok2")
        try:
            ready2 = _read_ready(proc2)
            assert ready2["type"] == "ready"
            assert proc2.stdin is not None
            proc2.stdin.close()
            assert proc2.wait(timeout=10.0) == 0
        finally:
            if proc2.poll() is None:
                proc2.kill()
                proc2.wait(timeout=5.0)
    finally:
        if proc1.poll() is None:
            proc1.kill()
            proc1.wait(timeout=5.0)


def test_serve_requires_token(tmp_path: pathlib.Path) -> None:
    proc = _spawn_serve(tmp_path, token=None)
    _out, err = proc.communicate(timeout=10.0)
    assert proc.returncode == 1
    assert "WIN_AIGC_TOKEN" in err
