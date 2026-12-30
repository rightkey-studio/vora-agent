"""Offline tests for FIFO queue, pause/resume, cancel, VRAM/external waits, ambiguous submit, and crash recovery."""

from __future__ import annotations

import io
import json
import pathlib
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import httpx
import pytest
from PIL import Image

from win_aigc.config import CoreConfig
from win_aigc.doctor import run_doctor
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
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.tela import TelaEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo
from win_aigc.queue import JobQueue
from win_aigc.server import CoreServer
from win_aigc.store import CoreStore


def _png_bytes(color: tuple[int, int, int] = (40, 80, 120)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color).save(buf, format="PNG")
    return buf.getvalue()


class StatefulFakeComfy:
    """Thread-safe ComfyUI HTTP simulator supporting running jobs, external tasks, and lost submit replies."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.external_queue: list[list[Any]] = []
        self.running: dict[str, dict[str, Any]] = {}
        self.history: dict[str, dict[str, Any]] = {}
        self.submit_count = 0
        self.free_calls = 0
        self.interrupts: list[str] = []
        self.drop_next_submit_response = False
        self.complete_on_submit = False
        self.png_bytes = _png_bytes()

    def finish_prompt(self, prompt_id: str, *, corrupt: bool = False) -> None:
        with self.lock:
            entry = self.running.pop(prompt_id, None)
            extra = entry["extra"] if entry else {}
            self.history[prompt_id] = {
                "prompt": [1, prompt_id, {}, extra, []],
                "status": {"status_str": "success", "completed": True, "messages": []},
                "outputs": {
                    "25": {
                        "images": [
                            {
                                "filename": "corrupt.png" if corrupt else f"{prompt_id}.png",
                                "subfolder": "",
                                "type": "output",
                            }
                        ]
                    }
                },
            }

    def drop_prompt(self, prompt_id: str) -> None:
        with self.lock:
            self.running.pop(prompt_id, None)
            self.history.pop(prompt_id, None)

    def handler(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/system_stats":
            return httpx.Response(200, json={"system": {"comfyui_version": "0.48.0"}})
        if path == "/queue" and request.method == "GET":
            with self.lock:
                q_run = list(self.external_queue)
                for pid, entry in self.running.items():
                    q_run.append([1, pid, {}, entry["extra"], []])
            return httpx.Response(200, json={"queue_running": q_run, "queue_pending": []})
        if path == "/queue" and request.method == "POST":
            return httpx.Response(200)
        if path == "/interrupt" and request.method == "POST":
            body = json.loads(request.content)
            pid = str(body.get("prompt_id") or "")
            with self.lock:
                self.interrupts.append(pid)
                entry = self.running.pop(pid, None)
                if entry is not None:
                    self.history[pid] = {
                        "prompt": [1, pid, {}, entry["extra"], []],
                        "status": {
                            "status_str": "error",
                            "completed": False,
                            "messages": [["execution_interrupted", {}]],
                        },
                        "outputs": {},
                    }
            return httpx.Response(200)
        if path == "/free" and request.method == "POST":
            with self.lock:
                self.free_calls += 1
            return httpx.Response(200)
        if path.startswith("/object_info/"):
            node = path.split("/object_info/", 1)[1]
            catalog: dict[str, Any] = {
                "UNETLoader": {"input": {"required": {"unet_name": [["krea2_turbo_fp8_scaled.safetensors"]]}}},
                "CLIPLoader": {"input": {"required": {"clip_name": [["qwen3vl_4b_fp8_scaled.safetensors"]]}}},
                "VAELoader": {"input": {"required": {"vae_name": [["qwen_image_vae.safetensors"]]}}},
                "LoraLoaderModelOnly": {"input": {"required": {"lora_name": [[r"styles\ink.safetensors"]]}}},
                "ModelSamplingAuraFlow": {"input": {"required": {}}},
                "CLIPTextEncode": {"input": {"required": {}}},
                "ConditioningZeroOut": {"input": {"required": {}}},
                "EmptyLatentImage": {"input": {"required": {}}},
                "KSampler": {"input": {"required": {}}},
                "VAEDecode": {"input": {"required": {}}},
                "SaveImage": {"input": {"required": {}}},
            }
            return httpx.Response(200, json={node: catalog[node]} if node in catalog else {})
        if path == "/prompt" and request.method == "POST":
            body = json.loads(request.content)
            with self.lock:
                self.submit_count += 1
                pid = f"comfy-pid-{self.submit_count}"
                extra = dict(body.get("extra_data") or {})
                if self.complete_on_submit:
                    self.history[pid] = {
                        "prompt": [1, pid, {}, extra, []],
                        "status": {"status_str": "success", "completed": True, "messages": []},
                        "outputs": {
                            "25": {"images": [{"filename": f"{pid}.png", "subfolder": "", "type": "output"}]}
                        },
                    }
                else:
                    self.running[pid] = {"extra": extra}
                should_drop = self.drop_next_submit_response
                self.drop_next_submit_response = False
            if should_drop:
                raise httpx.ReadTimeout("simulated timeout after server accepted prompt")
            return httpx.Response(200, json={"prompt_id": pid})
        if path == "/history":
            with self.lock:
                return httpx.Response(200, json=dict(self.history))
        if path.startswith("/history/"):
            pid = path.split("/history/", 1)[1]
            with self.lock:
                rec = self.history.get(pid)
            return httpx.Response(200, json={pid: rec} if rec else {})
        if path == "/view":
            fname = request.url.params.get("filename", "")
            content = b"not-a-valid-png" if fname == "corrupt.png" else self.png_bytes
            return httpx.Response(200, content=content, headers={"Content-Type": "image/png"})
        return httpx.Response(404)


def _gpu(free_mib: int = 14000, total_mib: int = 16380) -> GpuInfo:
    return GpuInfo("RTX 4060 Ti", "581.80", total_mib, total_mib - free_mib, free_mib)


def _wait_until(predicate: Any, timeout_s: float = 5.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.03)
    raise AssertionError("Condition did not become true before timeout")


def test_managed_start_queues_before_probe_and_survives_core_restart(tmp_path, monkeypatch):
    backend = StatefulFakeComfy()
    backend.complete_on_submit = True
    url = "http://127.0.0.1:8188"
    monkeypatch.setenv("WIN_AIGC_HOST_ID", "owner")
    monkeypatch.setenv("WIN_AIGC_COMFY_URL", url)
    marker = tmp_path / "comfy-start.json"

    def opening(**state):
        marker.write_text(json.dumps({"host": "owner", "url": url, **state}), encoding="utf-8")

    opening(until=int(time.time() * 1000) + 60000)
    engine = ComfyUIEngine(url, transport=httpx.MockTransport(lambda req: pytest.fail(str(req))))
    db = tmp_path / "win-aigc.sqlite"
    store = CoreStore(db, tmp_path / "assets")
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=_gpu)
    request = dict(request_id="waiting", workflow_id="krea2_turbo", prompt="test")
    with pytest.raises(CoreError):
        queue.submit_jobs(**request, params={"unknown": True})
    job = queue.submit_jobs(**request, params={"loras": [{"name": "styles/ink.safetensors"}]})["jobs"][0]
    assert queue.submit_jobs(**request)["deduplicated"]
    assert queue._attempt_start_job(job) > 0
    assert store.get_job(job["id"])["queue_reason"] == "正在打开 ComfyUI"
    store.close()
    store = CoreStore(db, tmp_path / "assets")
    engine = ComfyUIEngine(url, transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu)
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=_gpu, poll_interval_s=0.01)
    try:
        opening(error="驱动出错")
        queue._attempt_start_job(store.get_next_queued_job())
        assert store.get_job(job["id"])["error_detail"] == "驱动出错"
        opening(until=0)
        with pytest.raises(CoreError, match="超时"):
            queue.retry_job(job["id"])
        opening(until=int(time.time() * 1000) + 60000)
        retry = queue.retry_job(job["id"])["job"]
        assert queue._attempt_start_job(retry) > 0
        opening(error="")
        queue._attempt_start_job(retry)
        assert store.get_job(retry["id"])["status"] == "succeeded"
        assert store.lora_rows([r"styles\ink.safetensors"], {})[0]["uses"] == 1
        assert store.list_assets(lora=r"styles\ink.safetensors")["items"][0]["id"] == store.get_job(retry["id"])["asset_id"]
        assert backend.submit_count == 1
        opening(error="旧记录")
        monkeypatch.setenv("WIN_AIGC_HOST_ID", "new")
        assert queue.retry_job(job["id"])["job"]["status"] == "queued"
    finally:
        store.close()


def test_crash_recovery_reattach_running_ingest_completed_and_mark_lost(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    db_path = tmp_path / "win-aigc.sqlite"
    assets_dir = tmp_path / "assets"

    # --- Case 1: Core crashes while ComfyUI job is STILL running -> restart reattaches & ingests ---
    store1 = CoreStore(db_path, assets_dir)
    eng1 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q1 = JobQueue(store1, {"comfyui": eng1}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q1.start()
    sub = q1.submit_jobs(request_id="req-rec-1", workflow_id="krea2_turbo", prompt="crash running test")
    job1_id = sub["jobs"][0]["id"]
    _wait_until(lambda: (store1.get_job(job1_id) or {}).get("engine_ref") == "comfy-pid-1")
    # Simulate core restart (stop leaves ComfyUI running and DB status='running')
    q1.stop()
    store1.close()

    # Leave a stale temp file behind to verify startup cleanup too
    stale_tmp = assets_dir / ".tmp" / "leftover_partial.png"
    stale_tmp.write_bytes(b"half-written")

    store2 = CoreStore(db_path, assets_dir)
    assert not stale_tmp.exists()
    eng2 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q2 = JobQueue(store2, {"comfyui": eng2}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q2.start()
    try:
        assert q2.active_job_id == job1_id
        assert backend.submit_count == 1  # Never re-submitted!
        backend.finish_prompt("comfy-pid-1")
        _wait_until(lambda: (store2.get_job(job1_id) or {}).get("status") == "succeeded")
        j1_final = store2.get_job(job1_id)
        assert j1_final is not None and j1_final["asset_id"] is not None
        assert backend.submit_count == 1
    finally:
        q2.stop()
        store2.close()

    # --- Case 2: Job finishes in ComfyUI WHILE core is dead -> restart ingests immediately ---
    store3 = CoreStore(db_path, assets_dir)
    eng3 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q3 = JobQueue(store3, {"comfyui": eng3}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q3.start()
    job2_id = q3.submit_jobs(request_id="req-rec-2", workflow_id="krea2_turbo", prompt="finished offline")["jobs"][0]["id"]
    _wait_until(lambda: (store3.get_job(job2_id) or {}).get("engine_ref") == "comfy-pid-2")
    q3.stop()
    store3.close()

    # Complete while core is completely down
    backend.finish_prompt("comfy-pid-2")

    store4 = CoreStore(db_path, assets_dir)
    eng4 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q4 = JobQueue(store4, {"comfyui": eng4}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q4.start()
    try:
        j2_final = store4.get_job(job2_id)
        assert j2_final is not None and j2_final["status"] == "succeeded"
        assert j2_final["asset_id"] is not None
        assert backend.submit_count == 2  # Still never re-submitted!
    finally:
        q4.stop()
        store4.close()

    # --- Case 3: Job disappears from engine while core is dead -> marked failed ("生成中断"), no auto-rerun; retry creates new job ---
    store5 = CoreStore(db_path, assets_dir)
    eng5 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q5 = JobQueue(store5, {"comfyui": eng5}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q5.start()
    job3_id = q5.submit_jobs(request_id="req-rec-3", workflow_id="krea2_turbo", prompt="lost job")["jobs"][0]["id"]
    _wait_until(lambda: (store5.get_job(job3_id) or {}).get("engine_ref") == "comfy-pid-3")
    q5.stop()
    store5.close()

    backend.drop_prompt("comfy-pid-3")

    store6 = CoreStore(db_path, assets_dir)
    eng6 = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    q6 = JobQueue(store6, {"comfyui": eng6}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    q6.start()
    try:
        j3_final = store6.get_job(job3_id)
        assert j3_final is not None
        assert j3_final["status"] == "failed"
        assert j3_final["error_code"] == "job_interrupted"
        assert "生成中断" in (j3_final["error_detail"] or "")
        assert backend.submit_count == 3  # Did NOT auto-rerun!

        # Manual retry creates a NEW job while original remains failed
        backend.complete_on_submit = True
        retried = q6.retry_job(job3_id)
        new_job_id = retried["job"]["id"]
        assert new_job_id != job3_id
        _wait_until(lambda: (store6.get_job(new_job_id) or {}).get("status") == "succeeded")
        assert (store6.get_job(job3_id) or {}).get("status") == "failed"
    finally:
        q6.stop()
        store6.close()


def test_ambiguous_submit_recovered_by_tag_without_duplicate(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    backend.drop_next_submit_response = True
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    eng = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    queue = JobQueue(store, {"comfyui": eng}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    queue.start()
    try:
        job_id = queue.submit_jobs(request_id="req-ambig", workflow_id="krea2_turbo", prompt="ambiguous")["jobs"][0]["id"]
        _wait_until(lambda: (store.get_job(job_id) or {}).get("engine_ref") == "comfy-pid-1")
        assert backend.submit_count == 1
        backend.finish_prompt("comfy-pid-1")
        _wait_until(lambda: (store.get_job(job_id) or {}).get("status") == "succeeded")
        assert backend.submit_count == 1
    finally:
        queue.stop()
        store.close()


def test_corrupt_output_rejected_and_leaves_no_bad_asset(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    eng = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    queue = JobQueue(store, {"comfyui": eng}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    queue.start()
    try:
        job_id = queue.submit_jobs(request_id="req-corrupt", workflow_id="krea2_turbo", prompt="corrupt")["jobs"][0]["id"]
        _wait_until(lambda: (store.get_job(job_id) or {}).get("engine_ref") == "comfy-pid-1")
        backend.finish_prompt("comfy-pid-1", corrupt=True)
        _wait_until(lambda: (store.get_job(job_id) or {}).get("status") == "failed")
        job = store.get_job(job_id)
        assert job is not None and job["error_code"] == "corrupt_output"
        assert store.list_assets()["items"] == []
        # No stray files in assets/YYYY/MM
        saved_pngs = list(store.assets_dir.rglob("*.png"))
        assert saved_pngs == []
    finally:
        queue.stop()
        store.close()


def test_pause_resume_cancel_and_reject_release_while_running(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    cfg = CoreConfig.resolve(data_dir=tmp_path / "data", engine_mode="real")
    store = CoreStore(cfg.db_path, cfg.assets_dir)
    eng = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    server = CoreServer(
        cfg,
        token="tok-ctl",
        store=store,
        engines={"comfyui": eng},
        gpu_query_fn=_gpu,
        poll_interval_s=0.03,
    )
    url = server.start_background()
    headers = {"Authorization": "Bearer tok-ctl"}

    try:
        with httpx.Client(base_url=url, headers=headers, trust_env=False, timeout=10.0) as client:
            # Submit 3 jobs: j1 starts running, j2 & j3 stay queued
            r_sub = client.post(
                "/v1/jobs",
                json={"request_id": "req-ctl-1", "workflow_id": "krea2_turbo", "prompt": "control test", "params": {"count": 3}},
            )
            assert r_sub.status_code == 201
            j1, j2, j3 = [j["id"] for j in r_sub.json()["jobs"]]
            _wait_until(lambda: client.get(f"/v1/jobs/{j1}").json()["job"]["engine_ref"] == "comfy-pid-1")

            # Pause queue: j1 keeps running, j2/j3 will NOT start after j1 ends
            assert client.post("/v1/queue/pause").json() == {"paused": True}

            # Release VRAM while j1 is running MUST be rejected with 409 engine_busy
            r_rel_busy = client.post("/v1/engines/comfyui/release")
            assert r_rel_busy.status_code == 409
            assert r_rel_busy.json()["code"] == "engine_busy"
            assert backend.free_calls == 0

            # Cancel queued job j2 immediately -> canceled, never submitted
            r_can2 = client.post(f"/v1/jobs/{j2}/cancel")
            assert r_can2.status_code == 200
            assert r_can2.json()["job"]["status"] == "canceled"

            # Cancel running job j1 -> interrupts ComfyUI and marks canceled
            r_can1 = client.post(f"/v1/jobs/{j1}/cancel")
            assert r_can1.status_code == 200
            assert r_can1.json()["job"]["status"] == "canceled"
            assert "comfy-pid-1" in backend.interrupts

            # Queue is still paused -> j3 must stay queued
            time.sleep(0.15)
            assert client.get(f"/v1/jobs/{j3}").json()["job"]["status"] == "queued"

            # Now that nothing is running, release VRAM succeeds
            r_rel_ok = client.post("/v1/engines/comfyui/release")
            assert r_rel_ok.status_code == 200
            assert r_rel_ok.json()["released"] is True
            assert backend.free_calls == 1

            # Resume queue -> j3 runs and finishes
            backend.complete_on_submit = True
            assert client.post("/v1/queue/resume").json() == {"paused": False}
            _wait_until(lambda: client.get(f"/v1/jobs/{j3}").json()["job"]["status"] == "succeeded")
            assert backend.submit_count == 2  # j1 + j3 only (j2 never submitted)
    finally:
        server.stop()
        store.close()


def test_cancel_during_preparation_does_not_send_a_prompt(tmp_path, monkeypatch):
    backend = StatefulFakeComfy()
    entered, resume = threading.Event(), threading.Event()
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    engine = ComfyUIEngine(transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu)
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=_gpu)
    submit = engine.submit

    def preparing(request):
        entered.set()
        assert resume.wait(4)
        return submit(request)

    monkeypatch.setattr(engine, "submit", preparing)
    queue.start()
    try:
        job = queue.submit_jobs(request_id="prepare", workflow_id="krea2_turbo", prompt="云")["jobs"][0]
        assert entered.wait(3)
        with ThreadPoolExecutor(max_workers=1) as pool:
            result = pool.submit(queue.cancel_job, job["id"])
            _wait_until(lambda: job["id"] in queue._cancel_requested)
            resume.set()
            assert result.result(timeout=4)["status"] == "canceled"
        assert backend.submit_count == 0 and not backend.interrupts
    finally:
        resume.set()
        queue.stop()
        store.close()


def test_cancel_is_serial_with_poll_and_retries_a_refused_interrupt(tmp_path):
    backend = StatefulFakeComfy()
    polling = threading.Event()
    resume = threading.Event()
    calls = []

    def handle(request):
        if request.url.path == "/queue" and request.method == "GET" and backend.running:
            polling.set()
            assert resume.wait(4)
        if request.url.path == "/interrupt":
            calls.append((threading.current_thread(), resume.is_set()))
            if len(calls) == 1:
                return httpx.Response(503)
        return backend.handler(request)

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    engine = ComfyUIEngine(transport=httpx.MockTransport(handle), gpu_query_fn=_gpu)
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=_gpu, poll_interval_s=0.01)
    queue.start()
    try:
        job = queue.submit_jobs(request_id="cancel", workflow_id="krea2_turbo", prompt="云")["jobs"][0]
        assert polling.wait(3)
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = [pool.submit(queue.cancel_job, job["id"]) for _ in range(2)]
            _wait_until(lambda: job["id"] in queue._cancel_requested)
            resume.set()
            assert all(f.result(timeout=4)["status"] == "canceled" for f in responses)
        assert calls == [(queue._worker, True), (queue._worker, True)]
        assert backend.interrupts == ["comfy-pid-1"]
    finally:
        resume.set()
        queue.stop()
        store.close()


def test_release_uses_committed_completion_before_worker_teardown(tmp_path, monkeypatch):
    backend = StatefulFakeComfy()
    backend.complete_on_submit = True
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    engine = ComfyUIEngine(transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, sleep_fn=lambda _: None)
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=_gpu)
    committed, resume = threading.Event(), threading.Event()
    clear = queue._clear_active

    def before_clear():
        committed.set()
        assert resume.wait(4)
        clear()

    monkeypatch.setattr(queue, "_clear_active", before_clear)
    queue.start()
    try:
        job = queue.submit_jobs(request_id="release", workflow_id="krea2_turbo", prompt="云")["jobs"][0]
        assert committed.wait(3)
        assert store.get_job(job["id"])["status"] == "succeeded"
        assert queue.queue_summary()["active_job_id"] is None
        assert queue.release_engine("comfyui")["released"]
    finally:
        resume.set()
        queue.stop()
        store.close()


def test_external_comfyui_queue_waits_without_interrupt_or_free(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    backend.complete_on_submit = True
    backend.external_queue = [[1, "user-manual-prompt", {}, {"client_id": "browser-ui"}, []]]

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    eng = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    queue = JobQueue(
        store,
        {"comfyui": eng},
        gpu_query_fn=_gpu,
        poll_interval_s=0.03,
        external_retry_interval_s=0.05,
    )
    queue.start()
    try:
        job_id = queue.submit_jobs(request_id="req-ext", workflow_id="krea2_turbo", prompt="wait external")["jobs"][0]["id"]
        _wait_until(lambda: bool((store.get_job(job_id) or {}).get("queue_reason")))
        job = store.get_job(job_id)
        assert job is not None
        assert job["status"] == "queued"
        assert "其他任务" in (job["queue_reason"] or "")
        assert backend.submit_count == 0
        assert backend.free_calls == 0
        assert backend.interrupts == []

        # External user task finishes -> our job automatically starts and succeeds
        with backend.lock:
            backend.external_queue.clear()
        _wait_until(lambda: (store.get_job(job_id) or {}).get("status") == "succeeded")
        assert backend.submit_count == 1
        assert backend.interrupts == []
    finally:
        queue.stop()
        store.close()


@pytest.mark.parametrize("total_gb", [6, 8, 12, 16, None])
def test_doctor_and_queue_accept_ready_workflows_regardless_of_card(tmp_path, total_gb):
    def query():
        if total_gb is None:
            raise CoreError("gpu_unavailable", "未检测到可用的 NVIDIA 显卡")
        return _gpu((total_gb - 1) * 1024, total_gb * 1024)

    backend = StatefulFakeComfy()
    backend.complete_on_submit = True
    engine = ComfyUIEngine(
        transport=httpx.MockTransport(backend.handler), gpu_query_fn=query, release_timeout_s=0,
    )
    report = run_doctor(
        CoreConfig.resolve(data_dir=tmp_path, engine_mode="real"),
        platform_name="win32", machine_arch="amd64", gpu_query_fn=query,
        comfy_engine=engine, tela_engine=TelaEngine(tela_bin=str(tmp_path / "absent.exe")),
    )
    assert report["ok"] and report["capabilities"]["image"]["available"]
    assert not report["capabilities"]["video"]["available"]
    assert (report["gpu"] is None) == (total_gb is None)
    check = report["checks"][0]
    if total_gb is None or total_gb < 12:
        assert check["status"] == "warning" and check["hint"]
    else:
        assert check["status"] == "ok"

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=query, poll_interval_s=0.03)
    queue.start()
    try:
        job = queue.submit_jobs(request_id="advice", workflow_id="krea2_turbo", prompt="天空")["jobs"][0]
        _wait_until(lambda: store.get_job(job["id"])["status"] == "succeeded")
        assert backend.submit_count == 1
        assert backend.free_calls == int(total_gb in (6, 8))
    finally:
        queue.stop()
        store.close()


def test_actual_oom_ends_job_instead_of_returning_to_wait_queue(tmp_path):
    backend = StatefulFakeComfy()
    def query():
        return _gpu(7000, 8192)

    engine = ComfyUIEngine(
        transport=httpx.MockTransport(backend.handler), gpu_query_fn=query, release_timeout_s=0,
    )
    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    queue = JobQueue(store, {"comfyui": engine}, gpu_query_fn=query, poll_interval_s=0.03)
    queue.start()
    try:
        job = queue.submit_jobs(request_id="oom", workflow_id="krea2_turbo", prompt="天空")["jobs"][0]
        _wait_until(lambda: bool(backend.running))
        with backend.lock:
            pid, _ = backend.running.popitem()
            backend.history[pid] = {"status": {
                "status_str": "error",
                "messages": [["execution_error", {"exception_type": "torch.cuda.OutOfMemoryError"}]],
            }}
        _wait_until(lambda: store.get_job(job["id"])["status"] == "failed")
        failed = store.get_job(job["id"])
        assert failed["error_code"] == "insufficient_vram"
        assert "尺寸" in failed["error_detail"] and "画布" in failed["error_detail"]
        assert backend.submit_count == 1
    finally:
        queue.stop()
        store.close()


def test_insufficient_vram_keeps_job_queued_with_reason_and_resumes_when_freed(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    backend.complete_on_submit = True
    vram_free = [3072]  # 3.0 GiB free, below krea2_turbo's 10.0 GiB threshold

    store = CoreStore(tmp_path / "db.sqlite", tmp_path / "assets")
    eng = ComfyUIEngine(
        "http://127.0.0.1:8000",
        transport=httpx.MockTransport(backend.handler),
        gpu_query_fn=lambda: _gpu(vram_free[0]),
        sleep_fn=lambda _s: None,
        external_queue_wait_s=0.0,
        release_timeout_s=0.05,
    )
    queue = JobQueue(
        store,
        {"comfyui": eng},
        gpu_query_fn=lambda: _gpu(vram_free[0]),
        poll_interval_s=0.03,
        vram_retry_interval_s=0.05,
    )
    queue.start()
    try:
        job_id = queue.submit_jobs(request_id="req-vram", workflow_id="krea2_turbo", prompt="vram wait")["jobs"][0]["id"]
        _wait_until(lambda: "显存不足" in ((store.get_job(job_id) or {}).get("queue_reason") or ""))
        job = store.get_job(job_id)
        assert job is not None
        assert job["status"] == "queued"
        assert "10.0 GB" in (job["queue_reason"] or "")
        assert "3.0 GB" in (job["queue_reason"] or "")

        # External app exits -> free VRAM rises to 13.5 GiB -> job runs automatically
        vram_free[0] = 13824
        _wait_until(lambda: (store.get_job(job_id) or {}).get("status") == "succeeded")
        done = store.get_job(job_id)
        assert done is not None and done["queue_reason"] is None
    finally:
        queue.stop()
        store.close()


def test_crash_recovery_null_engine_ref_and_tela_interrupted(tmp_path: pathlib.Path) -> None:
    backend = StatefulFakeComfy()
    db_path = tmp_path / "db.sqlite"
    assets_dir = tmp_path / "assets"

    # Seed 3 crashed `running` jobs in SQLite before startup:
    # 1) ComfyUI running job with engine_ref=NULL that DID reach ComfyUI history (tagged with job_id)
    # 2) ComfyUI running job with engine_ref=NULL that NEVER reached ComfyUI
    # 3) Tela running job whose subprocess died when the previous core crashed
    store = CoreStore(db_path, assets_dir)
    j_found = store.create_job(
        request_id="req-null-found",
        kind="image",
        engine="comfyui",
        workflow_id="krea2_turbo",
        params={"prompt": "found by tag", "width": 64, "height": 64},
        status="running",
    )
    j_missing = store.create_job(
        request_id="req-null-missing",
        kind="image",
        engine="comfyui",
        workflow_id="krea2_turbo",
        params={"prompt": "never arrived", "width": 64, "height": 64},
        status="running",
    )
    j_tela = store.create_job(
        request_id="req-tela-dead",
        kind="video",
        engine="tela",
        workflow_id="minimax_h3_i2v",
        params={"prompt": "dead tela", "width": 768, "height": 1344},
        status="running",
    )
    store.update_job(j_tela["id"], engine_ref="tela_dead123456")

    # Place j_found in ComfyUI's history with its win_aigc_job_tag
    backend.history["comfy-tag-99"] = {
        "prompt": [1, "comfy-tag-99", {}, {"win_aigc_job_tag": j_found["id"]}, []],
        "status": {"status_str": "success", "completed": True, "messages": []},
        "outputs": {"25": {"images": [{"filename": "comfy-tag-99.png", "subfolder": "", "type": "output"}]}},
    }

    comfy = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler), gpu_query_fn=_gpu, external_queue_wait_s=0.0)
    tela = TelaEngine(tela_bin="tela.exe", gpu_query_fn=_gpu)
    queue = JobQueue(store, {"comfyui": comfy, "tela": tela}, gpu_query_fn=_gpu, poll_interval_s=0.03)
    queue.start()
    try:
        r_found = store.get_job(j_found["id"])
        assert r_found is not None
        assert r_found["status"] == "succeeded"
        assert r_found["engine_ref"] == "comfy-tag-99"
        assert r_found["asset_id"] is not None

        r_missing = store.get_job(j_missing["id"])
        assert r_missing is not None
        assert r_missing["status"] == "failed"
        assert r_missing["error_code"] == "job_interrupted"
        assert "生成中断" in (r_missing["error_detail"] or "")

        r_tela = store.get_job(j_tela["id"])
        assert r_tela is not None
        assert r_tela["status"] == "failed"
        assert r_tela["error_code"] == "job_interrupted"
        assert "生成中断" in (r_tela["error_detail"] or "")
        assert backend.submit_count == 0  # Zero re-submissions!
    finally:
        queue.stop()
        store.close()
