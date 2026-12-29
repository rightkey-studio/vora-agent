"""Unit tests for ComfyUIEngine using mocked HTTP transport (no real GPU required)."""

from __future__ import annotations

import io
import json
import pathlib
import re
from typing import Any
from unittest.mock import Mock

import httpx
import pytest
from PIL import Image

from win_aigc.workflows import compile_comfyui_graph, get_workflow, parse_template
from win_aigc.engines.mock import MockEngine
from win_aigc.engines.base import GenerateRequest
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo


def _sample_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (40, 80, 120)).save(buf, format="PNG")
    return buf.getvalue()


class FakeComfyBackend:
    """In-memory ComfyUI HTTP API simulator for deterministic tests."""

    def __init__(self, *, missing_unet: bool = False, external_queue: bool = False) -> None:
        self.missing_unet = missing_unet
        self.external_queue = external_queue
        self.submitted_prompts: list[dict[str, Any]] = []
        self.interrupts: list[dict[str, Any]] = []
        self.queue_deletes: list[dict[str, Any]] = []
        self.free_calls: int = 0
        self.history: dict[str, Any] = {}
        self.png_bytes = _sample_png_bytes()

    def handler(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/system_stats":
            return httpx.Response(
                200,
                json={
                    "system": {"comfyui_version": "0.48.0", "pytorch_version": "2.8.0+cu129"},
                    "devices": [{"name": "RTX 4060 Ti", "vram_total": 16 * 1024**3, "vram_free": 14 * 1024**3}],
                },
            )
        if path == "/queue" and request.method == "GET":
            running = [[1, "ext-prompt-1", {}, {"other": True}, []]] if self.external_queue else []
            return httpx.Response(200, json={"queue_running": running, "queue_pending": []})
        if path == "/queue" and request.method == "POST":
            self.queue_deletes.append(json.loads(request.content))
            return httpx.Response(200)
        if path == "/interrupt" and request.method == "POST":
            self.interrupts.append(json.loads(request.content))
            return httpx.Response(200)
        if path == "/free" and request.method == "POST":
            self.free_calls += 1
            return httpx.Response(200)
        if path.startswith("/object_info/"):
            node = path.split("/object_info/", 1)[1]
            unets = [] if self.missing_unet else ["krea2_turbo_fp8_scaled.safetensors", "z_image_turbo_bf16.safetensors"]
            catalog: dict[str, Any] = {
                "UNETLoader": {"input": {"required": {"unet_name": [unets]}}},
                "CLIPLoader": {"input": {"required": {"clip_name": [["qwen3vl_4b_fp8_scaled.safetensors", "qwen_3_4b.safetensors"]]}}},
                "VAELoader": {"input": {"required": {"vae_name": [["qwen_image_vae.safetensors", "ae.safetensors"]]}}},
                "LoraLoaderModelOnly": {"input": {"required": {"lora_name": [["demo\\sample.safetensors"]]}}},
                "ModelSamplingAuraFlow": {"input": {"required": {}}},
                "CLIPTextEncode": {"input": {"required": {}}},
                "ConditioningZeroOut": {"input": {"required": {}}},
                "EmptyLatentImage": {"input": {"required": {}}},
                "KSampler": {"input": {"required": {}}},
                "VAEDecode": {"input": {"required": {}}},
                "SaveImage": {"input": {"required": {}}},
            }
            if node in catalog:
                return httpx.Response(200, json={node: catalog[node]})
            return httpx.Response(200, json={})
        if path == "/prompt" and request.method == "POST":
            body = json.loads(request.content)
            self.submitted_prompts.append(body)
            pid = f"pid-{len(self.submitted_prompts)}"
            self.history[pid] = {
                "status": {"status_str": "success", "completed": True, "messages": []},
                "outputs": {
                    "25": {"images": [{"filename": "out.png", "subfolder": "", "type": "output"}]}
                },
            }
            return httpx.Response(200, json={"prompt_id": pid})
        if path.startswith("/history/"):
            pid = path.split("/history/", 1)[1]
            if pid in self.history:
                return httpx.Response(200, json={pid: self.history[pid]})
            return httpx.Response(200, json={})
        if path == "/view":
            return httpx.Response(200, content=self.png_bytes, headers={"Content-Type": "image/png"})
        return httpx.Response(404)


def test_comfyui_unreachable_gives_clear_chinese_error() -> None:
    def _fail(_req: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused")

    engine = ComfyUIEngine("http://127.0.0.1:19999", transport=httpx.MockTransport(_fail))
    probe = engine.probe()
    assert not probe.available
    assert probe.reason_code == "comfyui_unreachable"
    assert "无法连接 ComfyUI" in probe.message


def test_comfyui_missing_model_reported_with_filename_and_folder(tmp_path: pathlib.Path) -> None:
    backend = FakeComfyBackend(missing_unet=True)
    engine = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler))
    res = engine.validate(GenerateRequest(get_workflow("krea2_turbo"), prompt="rainy street", output_dir=tmp_path))
    assert not res.ok
    assert isinstance(res.error, CoreError)
    assert res.error.code == "model_missing"
    assert "krea2_turbo_fp8_scaled.safetensors" in res.error.message
    assert "models/diffusion_models" in res.error.message


def test_comfyui_submit_poll_cancel_and_lora_normalization(tmp_path: pathlib.Path) -> None:
    backend = FakeComfyBackend()
    engine = ComfyUIEngine("http://127.0.0.1:8000", transport=httpx.MockTransport(backend.handler))
    req = GenerateRequest(
        get_workflow("krea2_turbo"),
        prompt="雨夜街头的女孩",
        output_dir=tmp_path,
        params={"seed": 99, "loras": [{"name": "demo/sample.safetensors", "weight": 0.7}]},
    )
    ref = engine.submit(req)
    assert ref.ref_id == "pid-1"
    # LoRA name normalized to ComfyUI's reported slash convention
    submitted_graph = backend.submitted_prompts[0]["prompt"]
    assert submitted_graph["100"]["inputs"]["lora_name"] == "demo\\sample.safetensors"

    poll = engine.poll(ref)
    assert poll.status == "succeeded"
    assert poll.output_path is not None and poll.output_path.is_file()

    engine.cancel(ref)
    assert backend.queue_deletes[-1] == {"delete": ["pid-1"]}
    assert backend.interrupts[-1] == {"prompt_id": "pid-1"}


def test_lora_metadata_and_catalog_are_checked_independently(tmp_path):
    backend = FakeComfyBackend()
    metadata = {"ss_base_model_version": "zimage"}

    def handle(request):
        if request.url.path == "/view_metadata/loras":
            assert request.url.params["filename"] == r"demo\sample.safetensors"
            return httpx.Response(200, json=metadata)
        return backend.handler(request)

    engine = ComfyUIEngine(transport=httpx.MockTransport(handle))
    name = engine.lora_names()[0]
    assert engine.lora_info([name])[name]["incompatible"] == ["krea2_turbo"]

    def validate(file, workflow="krea2_turbo"):
        return engine.validate(GenerateRequest(get_workflow(workflow), "山谷", tmp_path,
                                               {"loras": [{"name": file}]}))
    assert validate(name).error.code == "lora_unsupported"
    assert validate(name, "z_image_turbo").ok
    assert validate("sample.safetensors").error.code == "model_missing"
    metadata["base_model"] = "krea/Krea-2-Turbo"
    assert validate(name).ok
    metadata.clear()
    assert validate(name).ok
    assert not engine.lora_info([name])


@pytest.mark.parametrize("filename,folder", [
    ("../file.png", ""), ("out.png", r"..\elsewhere"), ("out.png", r"Z:\images"),
    ("out.png", "folder/../outside"), ("file:alternate.png", ""), ("NUL.png", ""),
])
def test_reject_untrusted_history_paths_before_downloading(tmp_path, filename, folder):
    backend = FakeComfyBackend()
    engine = ComfyUIEngine(transport=httpx.MockTransport(backend.handler))
    ref = engine.submit(GenerateRequest(get_workflow("krea2_turbo"), "云海", tmp_path))
    backend.history[ref.ref_id]["outputs"]["25"]["images"][0].update(filename=filename, subfolder=folder)
    with pytest.raises(CoreError, match="图片路径无效"):
        engine.poll(ref)
    assert not list(tmp_path.iterdir())


def test_comfyui_respects_external_queue_on_release_and_submit(tmp_path: pathlib.Path) -> None:
    backend = FakeComfyBackend(external_queue=True)
    now = [0.0]
    engine = ComfyUIEngine(
        "http://127.0.0.1:8000",
        transport=httpx.MockTransport(backend.handler),
        sleep_fn=lambda s: now.__setitem__(0, now[0] + s),
        clock_fn=lambda: now[0],
        external_queue_wait_s=2.0,
    )
    rel = engine.release()
    assert not rel.released
    assert rel.reason_code == "comfyui_busy_external"
    assert backend.free_calls == 0

    with pytest.raises(CoreError) as exc_info:
        engine.submit(GenerateRequest(get_workflow("krea2_turbo"), prompt="test", output_dir=tmp_path))
    assert exc_info.value.code == "comfyui_busy_external"


def test_comfyui_release_waits_for_nvidia_smi_confirmation() -> None:
    backend = FakeComfyBackend()
    snaps = iter(
        [
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 13370, 2740),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 10000, 6110),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2554, 13556),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2554, 13556),
            GpuInfo("RTX 4060 Ti", "581.80", 16380, 2553, 13557),
        ]
    )
    now = [0.0]
    engine = ComfyUIEngine(
        "http://127.0.0.1:8000",
        transport=httpx.MockTransport(backend.handler),
        gpu_query_fn=lambda: next(snaps),
        sleep_fn=lambda s: now.__setitem__(0, now[0] + s),
        clock_fn=lambda: now[0],
    )
    res = engine.release()
    assert res.released
    assert backend.free_calls == 1
    assert res.free_mib == 13557


def test_comfyui_poll_handles_delayed_history_commit_after_queue_pop(tmp_path: pathlib.Path) -> None:
    backend = FakeComfyBackend()
    history_reads = [0]

    def delayed_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/history/"):
            history_reads[0] += 1
            if history_reads[0] == 1:
                # Simulate queue already popped, history not committed until second read
                return httpx.Response(200, json={})
        return backend.handler(request)

    engine = ComfyUIEngine(
        "http://127.0.0.1:8000",
        transport=httpx.MockTransport(delayed_handler),
        sleep_fn=lambda _s: None,
    )
    ref = engine.submit(GenerateRequest(get_workflow("krea2_turbo"), prompt="race test", output_dir=tmp_path))
    poll = engine.poll(ref)
    assert poll.status == "succeeded"
    assert history_reads[0] == 2


def test_upload_image_uses_owned_tag_without_reusing_embedded_filename(tmp_path):
    backend = FakeComfyBackend()
    uploaded = []
    metadata = {}

    def handler(request):
        if request.url.path == "/upload/image":
            name = re.search(rb'filename="([^"]+)"', request.content)[1].decode()
            uploaded.append(name)
            assert b"false" in request.content
            assert _sample_png_bytes() in request.content
            return httpx.Response(200, json={"name": name, **metadata})
        if request.url.path == "/object_info/LoadImage":
            return httpx.Response(200, json={"LoadImage": {}})
        if request.url.path == "/object_info/LoraLoaderModelOnly":
            return httpx.Response(200, json={"LoraLoaderModelOnly": {"input": {"required": {
                "lora_name": ["COMBO", {"options": ["local.safetensors"]}]}}}})
        return backend.handler(request)

    engine = ComfyUIEngine(transport=httpx.MockTransport(handler))
    assert engine.options().loras == ["local.safetensors"]
    spec = {"id": "copy_image", "name": "保存", "engine": "comfyui", "kind": "image",
            "inputs": [{"key": "photo", "label": "原图", "type": "image", "required": True, "bind": ["1", "image"]}],
            "params": [], "prompt": None}
    graph = {"1": {"class_type": "LoadImage", "inputs": {"image": "outside.png"}},
             "2": {"class_type": "SaveImage", "inputs": {"images": ["1", 0], "filename_prefix": "../unsafe"}}}
    path = tmp_path / "本地私有文件.png"
    path.write_bytes(_sample_png_bytes())
    req = GenerateRequest(parse_template(spec, graph, own=True), "", tmp_path, inputs={"photo": path},
                          client_tag="job_abc")
    engine.submit(req)
    sent = backend.submitted_prompts[0]["prompt"]
    assert sent["1"]["inputs"]["image"] == uploaded[0]
    assert uploaded[0].startswith("win_aigc_job_abc_")
    assert sent["2"]["inputs"]["filename_prefix"] == "win_aigc_job_abc"
    engine.submit(req)
    assert uploaded[1] != uploaded[0]
    metadata["subfolder"] = "other"
    with pytest.raises(CoreError, match="ComfyUI"):
        engine.submit(req)
    assert len(backend.submitted_prompts) == 2
    metadata.clear()
    metadata["type"] = "temp"
    ref = engine.submit(GenerateRequest(req.template, "", tmp_path, inputs={"photo": path}, client_tag="trial_test"))
    preview = backend.submitted_prompts[-1]["prompt"]
    assert preview["1"]["inputs"]["image"] == uploaded[-1] + " [temp]"
    assert preview["2"] == {"class_type": "PreviewImage", "inputs": {"images": ["1", 0]}}
    assert ref.extra["previews"] == ["2"]
    denied = engine.validate(GenerateRequest(get_workflow("krea2_turbo"), "test", tmp_path,
                                             params={"loras": [{"name": "missing.safetensors"}]}))
    assert not denied.ok and denied.error.code == "model_missing"


@pytest.mark.parametrize(("workflow_id", "params", "factor"), [
    ("krea2_i2i", {"denoise": 0.25}, 1),
    ("upscale", {"scale": 2}, 2),
    ("upscale", {"scale": 4}, 4),
])
def test_image_workflows_use_same_inputs_and_choices_in_mock_and_comfyui(tmp_path, workflow_id, params, factor):
    path = tmp_path / "original.png"
    path.write_bytes(_sample_png_bytes())
    template = get_workflow(workflow_id, engine="comfyui")
    prompt = "城市" if template.spec["prompt"] else ""
    request = GenerateRequest(template, prompt, tmp_path, params=params, inputs={"source": path})
    graph = compile_comfyui_graph(template, request.resolved(), prompt=prompt,
                                  inputs={"source": "uploaded.png"}, filename_prefix="owned")
    assert graph["10"]["inputs"]["image"] == "uploaded.png"
    assert set(template.required_nodes) == {node["class_type"] for node in graph.values()}
    if workflow_id == "upscale":
        assert graph["13"]["inputs"]["value"] == factor
        with pytest.raises(CoreError):
            GenerateRequest(template, "", tmp_path, params={"scale": 3}, inputs=request.inputs).resolved()
    else:
        assert graph["23"]["inputs"]["denoise"] == 0.25
        assert graph["22"]["class_type"] == "VAEEncode"
    mock = MockEngine()
    result = mock.poll(mock.submit(request))
    with Image.open(result.output_path) as image:
        assert image.size == (64 * factor, 64 * factor)


def test_progress_is_per_prompt_and_disconnect_keeps_http_completion(monkeypatch, tmp_path):
    backend = FakeComfyBackend()
    engine = ComfyUIEngine(transport=httpx.MockTransport(backend.handler))
    ref = engine.submit(GenerateRequest(get_workflow("krea2_turbo"), "雨夜", tmp_path))
    monkeypatch.setattr(engine, "_get_queue_summary", lambda: ([[1, ref.ref_id]], []))
    socket = Mock()
    connect = Mock(return_value=socket)
    monkeypatch.setattr("win_aigc.engines.progress.connect", connect)
    engine._progress.open(engine.base_url, engine._client_id)
    assert connect.call_args.args[0] == "ws://127.0.0.1:8000/ws?clientId=" + backend.submitted_prompts[0]["client_id"]
    assert connect.call_args.kwargs["proxy"] is None

    def event(kind="progress", prompt=ref.ref_id, value=3, total=8):
        return json.dumps({"type": kind, "data": {"node": "23", "prompt_id": prompt, "value": value, "max": total}})

    socket.recv.side_effect = [b"preview", "{", "null", event(prompt="other"), TimeoutError(),
                               event(), TimeoutError(), event(prompt="other", value=7), TimeoutError(),
                               event("executing"), TimeoutError(), event(total=0), TimeoutError(),
                               event(value=True), TimeoutError(), event(value=8), TimeoutError(),
                               event(value=4), TimeoutError(), ConnectionResetError()]
    assert [engine.poll(ref).progress for _ in range(10)] == [
        None, 37, 37, None, None, None, None, 50, None, None,
    ]
    socket.close.assert_called_once()
    connect.side_effect = TimeoutError()
    engine._progress.open(engine.base_url, engine._client_id)
    assert engine.poll(ref).progress is None
    monkeypatch.setattr(engine, "_get_queue_summary", lambda: ([], []))
    result = engine.poll(ref)
    assert result.status == "succeeded" and result.progress == 100
