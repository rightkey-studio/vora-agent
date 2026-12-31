"""API exports, closed import sessions, path ownership and trial scheduling."""

import datetime
import io
import json
import os
import threading
import time

import pytest
from PIL import Image

from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.mock import MockEngine
from win_aigc.errors import CoreError
from win_aigc.imports import WorkflowImports
from win_aigc.queue import JobQueue
from win_aigc.store import CoreStore
from win_aigc.workflows import get_workflow, load_workflows
from win_aigc.workflows.inspect import inspect_graph, read_graph


def node(kind, **fields):
    return {"class_type": kind, "inputs": fields}


def graph():
    return {
        "1": node("LoadImage", image="../do-not-open.png"),
        "2": node("ImageScaleBy", image=["1", 0], scale_by=1.5, upscale_method="area"),
        "3": node("ImageQuantize", image=["2", 0], colors=8, dither="none"),
        "4": node("SaveImage", images=["3", 0], filename_prefix="C:/do-not-write"),
    }


CATALOG = {key: {"input": {"required": fields}} for key, fields in {
    "LoadImage": {"image": [["test.jpg"]]},
    "ImageScaleBy": {"image": ["IMAGE"], "scale_by": ["FLOAT", {"min": 0.01, "max": 8, "step": 0.01}],
                     "upscale_method": [["area", "lanczos"]]},
    "ImageQuantize": {"image": ["IMAGE"], "colors": ["INT", {"min": 1, "max": 256}],
                      "dither": ["COMBO", {"options": ["none", "bayer-4"]}]},
    "SaveImage": {"images": ["IMAGE"], "filename_prefix": ["STRING"]},
    "CLIPLoader": {"clip_name": [["folder\\clip.safetensors"]], "device": [["default", "cpu"]]},
    "CLIPTextEncode": {"text": ["STRING"]},
    "KSampler": {"positive": ["CONDITIONING"], "seed": ["INT"]},
    "EmptyLatentImage": {"batch_size": ["INT"]},
    "PrimitiveBoolean": {"value": ["BOOLEAN"]},
    "PrimitiveString": {"value": ["STRING"]},
    "ExternalNode": {},
}.items()}


def test_inspect_controls_skip_connections_and_take_file_ownership():
    raw = graph()
    raw.update({
        "5": node("CLIPLoader", clip_name="folder/clip.safetensors", device="cpu"),
        "6": node("CLIPTextEncode", text="雨夜"),
        "7": node("KSampler", positive=["6", 0], seed=10),
        "8": node("EmptyLatentImage", batch_size=3),
        "9": node("PrimitiveBoolean", value=False),
        "10": node("PrimitiveString", value="自定义"),
    })
    template, missing = inspect_graph(read_graph(json.dumps(raw)), "锐化", CATALOG)
    assert not missing and template.own
    assert template.graph["1"]["inputs"]["image"] == ""
    assert template.graph["4"]["inputs"]["filename_prefix"] == "win_aigc"
    assert template.graph["5"]["inputs"]["clip_name"] == "folder\\clip.safetensors"
    assert template.graph["8"]["inputs"]["batch_size"] == 1
    assert template.spec["prompt"]["bind"] == ["6", "text"]
    controls = template.spec["params"]
    assert [p["type"] for p in controls] == [
        "number", "choice", "number", "choice", "choice", "seed", "count", "switch", "text",
    ]
    assert controls[0]["min"] == 0.01 and controls[0]["max"] == 8 and controls[0]["step"] == 0.01
    assert controls[1]["options"][1] == ["lanczos", "lanczos"]
    assert controls[3]["options"][1] == ["bayer-4", "bayer-4"]
    assert controls[4]["group"] == "hidden"
    assert controls[6]["default"] == 3 and "bind" not in controls[6]


@pytest.mark.parametrize("raw,reason", [
    ({"nodes": [], "links": []}, "导出（API）"),
    ({"1": node("PreviewImage")}, "SaveImage"),
    ({**graph(), "5": node("SaveVideo")}, "视频"),
    ({"1": node("ExternalNode"), **dict(list(graph().items())[1:])}, "暂不支持节点"),
    ({**graph(), "8": node("CLIPLoader", clip_name=r"..\clip")}, "模型文件名"),
    ({**graph(), "8": node("CLIPLoader", clip_name=r"c:\clip")}, "模型文件名"),
    ({**graph(), "8": node("CLIPLoader", clip_name=["3", 0])}, "模型文件名"),
    ({**graph(), "3": node("ImageQuantize", image=["404", 0])}, "连线"),
    ({**graph(), "3": node("ImageQuantize", path="../private")}, "字段"),
])
def test_reject_editor_document_unsupported_outputs_and_untrusted_values(raw, reason):
    with pytest.raises(CoreError, match=reason):
        inspect_graph(read_graph(json.dumps(raw)), "图", CATALOG)


def test_collect_missing_nodes_and_models_together():
    raw = {**graph(), "8": node("NotAvailable"), "9": node("CLIPLoader", clip_name="missing.safetensors")}
    template, missing = inspect_graph(raw, "图", CATALOG)
    assert template is None
    assert [row["name"] for row in missing] == ["NotAvailable", "missing.safetensors"]
    assert "models/text_encoders" in missing[1]["where"]


@pytest.fixture
def service(tmp_path, monkeypatch):
    store = CoreStore(tmp_path / "db", tmp_path / "assets")
    comfy = ComfyUIEngine("http://127.0.0.1:8000")
    monkeypatch.setattr(comfy, "node_catalog", lambda: CATALOG)
    queue = JobQueue(store, {"mock": MockEngine(), "comfyui": comfy}, poll_interval_s=0.01)
    try:
        yield WorkflowImports(queue)
    finally:
        queue.stop()
        store.close()


def upload(service, token):
    source = io.BytesIO()
    Image.new("RGB", (16, 16)).save(source, format="PNG")
    return service.upload(token, source.getvalue())["id"]


def opened(service):
    draft = service.handle("inspect", {"name": "缩放", "json": json.dumps(graph())})
    fields = {"name": "缩放", "inputs": {"image_1": {"label": "风景", "required": True}},
              "params": {item["key"]: {"label": item["label"], "group": item["group"]}
                         for item in draft["flow"]["params"]}}
    return {"id": draft["id"], "fields": fields}


def submit(service, draft):
    asset = upload(service, draft["id"])
    return service.handle("trial", {**draft, "inputs": {"image_1": asset}, "params": {}, "prompt": ""})


def test_save_requires_trial_and_preserves_history_across_edit_delete_undo(service):
    draft = opened(service)
    queue = service.queue
    store = queue.store
    with pytest.raises(CoreError, match="成功试跑"):
        service.handle("save", draft)
    with pytest.raises(CoreError, match="风景"):
        service.handle("trial", {**draft, "inputs": {}, "params": {}, "prompt": ""})
    assert submit(service, draft)["status"] == "queued"
    with pytest.raises(CoreError, match="成功试跑"):
        service.handle("save", draft)
    job = store.get_next_queued_job()
    assert job["id"].startswith("trial_")
    assert service.handle("trial", {**draft, "inputs": job["inputs"], "params": {}, "prompt": ""})["status"] == "queued"
    assert len(store.list_jobs_by_status("queued")) == 1
    assert not store.list_batches()["batches"] and not store.list_jobs()
    queue._attempt_start_job(job)
    token = {"id": draft["id"]}
    status = service.handle("status", token)
    assert status["status"] == "succeeded" and store.get_asset(status["asset_id"])
    assert not store.list_assets(deleted="include")["items"]
    with pytest.raises(CoreError, match="找不到任务"):
        queue.retry_job(job["id"])
    with pytest.raises(CoreError, match="找不到"):
        queue.submit_jobs(request_id="hide", workflow_id="upscale", inputs={"source": status["asset_id"]})
    with pytest.raises(CoreError):
        service.handle("save", {**draft, "graph": graph()})
    with pytest.raises(CoreError):
        service.handle("save", {**draft, "fields": {**draft["fields"], "graph_file": "../a.json"}})
    saved = service.handle("save", draft)["flow"]
    service.handle("close", token)
    assert not store.get_job(job["id"]) and not store.get_asset(status["asset_id"])
    assert not list(store.temp_dir.iterdir())
    with pytest.raises(CoreError):
        upload(service, token["id"])
    assert len(list(service.root.iterdir())) == 2
    original = get_workflow(saved["id"], user_dir=service.root)
    assert original.content_hash == saved["content_hash"]
    assert "do-not" not in json.dumps(original.graph)
    source = store.assets_dir.parent / "source.png"
    Image.new("RGB", (16, 16)).save(source)
    asset = store.ingest_asset(source, kind="image", origin="imported")
    normal = queue.submit_jobs(request_id="normal", workflow_id=saved["id"], inputs={"image_1": asset["id"]})["jobs"][0]
    queue._attempt_start_job(normal)
    existing = {"id": saved["id"], "hash": saved["content_hash"]}
    edits = [service.handle("edit", existing)["id"] for _ in range(2)]
    draft["fields"]["name"] = "新名称"
    updated = service.handle("save", {**draft, "id": edits[0]})["flow"]
    with pytest.raises(CoreError, match="已变化"):
        service.handle("delete", {"id": edits[1]})
    edit = service.handle("edit", {"id": updated["id"], "hash": updated["content_hash"]})
    service.handle("delete", {"id": edit["id"]})
    service.handle("close", {"id": edit["id"]})
    assert not any(t.own for t in load_workflows(user_dir=service.root))
    old = store.list_assets(origin="generated")["items"][0]
    assert old["workflow"]["name"] == "缩放" and old["workflow"]["content_hash"] == original.content_hash
    assert len(store.list_batches()["batches"]) == 1
    service.handle("undo", {"id": edit["id"]})
    assert get_workflow(updated["id"], user_dir=service.root).name == "新名称"
    with pytest.raises(CoreError):
        service.handle("undo", {"id": edit["id"]})


@pytest.mark.parametrize("when", ["before", "queued", "running", "crash"])
def test_trial_cleanup_does_not_leave_media_or_replay_jobs(service, when, monkeypatch):
    queue = service.queue
    if when == "running":
        queue.start()
        active = threading.Event()
        resume = threading.Event()
        engine = queue.engines["mock"]
        original = engine.submit

        def blocked(request):
            active.set()
            assert resume.wait(3)
            return original(request)

        monkeypatch.setattr(engine, "submit", blocked)
    draft = opened(service)
    if when == "before":
        upload(service, draft["id"])
    else:
        submit(service, draft)
    if when == "running":
        assert active.wait(3)
    if when == "crash":
        queue.start()
    else:
        service.handle("close", {"id": draft["id"]})
    if when == "running":
        resume.set()
        deadline = time.monotonic() + 5
        while list(queue.store.temp_dir.iterdir()) and time.monotonic() < deadline:
            time.sleep(0.01)
    assert not list(queue.store.temp_dir.iterdir())
    with queue.store._lock:
        for table in ("assets", "jobs", "job_requests", "workflow_snapshots"):
            assert not list(queue.store._conn.execute(f"SELECT * FROM {table}"))


def test_only_managed_unlinked_files_can_be_edited(service, tmp_path):
    with pytest.raises(CoreError):
        service.handle("edit", {"id": "upscale", "hash": "x"})
    template, _ = inspect_graph(graph(), "测试", CATALOG)
    service._install(template)
    raw = (service.root / (template.id + ".json"))
    outside = tmp_path / "outside.json"
    os.link(raw, outside)
    with pytest.raises(CoreError):
        service.handle("edit", {"id": template.id, "hash": template.content_hash})
    assert outside.read_bytes() == raw.read_bytes()


@pytest.mark.parametrize("folder", ["thumbs", "year", "workflows"])
def test_refuse_redirected_subdirectories(service, tmp_path, folder):
    store = service.queue.store
    outside = tmp_path / "outside"
    outside.mkdir()
    link = {"thumbs": store.thumbs_dir, "year": store.assets_dir / str(datetime.date.today().year),
            "workflows": service.root}[folder]
    if link.exists():
        link.rmdir()
    if os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(outside), str(link))
    else:
        link.symlink_to(outside, target_is_directory=True)
    try:
        if folder == "workflows":
            template, _ = inspect_graph(graph(), "测试", CATALOG)
            with pytest.raises(CoreError, match="工作流目录"):
                service._install(template)
        else:
            data = io.BytesIO()
            Image.new("RGB", (8, 8)).save(data, format="PNG")
            with pytest.raises(CoreError, match="成品路径"):
                store.ingest_image_bytes(data.getvalue())
        assert not list(outside.iterdir())
        assert not list(store.temp_dir.iterdir())
    finally:
        if os.name == "nt":
            link.rmdir()
        else:
            link.unlink()


def test_import_does_not_disguise_unsupported_image_as_png(service):
    data = io.BytesIO()
    Image.new("RGB", (8, 8)).save(data, format="GIF")
    with pytest.raises(CoreError, match="图片格式"):
        service.queue.store.ingest_image_bytes(data.getvalue())
    assert not list(service.queue.store.temp_dir.iterdir())


def test_retry_can_override_an_imported_seed_default_without_changing_other_fields(service, monkeypatch):
    raw = {**graph(), "5": node("KSampler", seed=3)}
    template, _ = inspect_graph(raw, "图", CATALOG)
    service._install(template)
    queue = service.queue
    data = io.BytesIO()
    Image.new("RGB", (8, 8)).save(data, format="PNG")
    asset = queue.store.ingest_image_bytes(data.getvalue())
    job = queue.submit_jobs(workflow_id=template.id, inputs={"image_1": asset["id"]}, request_id="a")["jobs"][0]
    assert job["params"]["seed"] == 3
    monkeypatch.setattr("win_aigc.workflows.parameters.random.randint", lambda lo, hi: 99)
    retry = queue.retry_job(job["id"], new_seed=True)["job"]
    assert retry["params"] == {**job["params"], "seed": 99}
    assert queue.retry_job(job["id"])["job"]["params"] == job["params"]
