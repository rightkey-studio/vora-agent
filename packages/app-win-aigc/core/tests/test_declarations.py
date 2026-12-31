"""Submission checks, snapshot persistence, v2 recovery and indexed history queries."""

import json
import pathlib
import sqlite3
import time

import httpx
import pytest
from PIL import Image

from win_aigc.config import CoreConfig
from win_aigc.engines.mock import MockEngine
from win_aigc.errors import CoreError
from win_aigc.queue import JobQueue
from win_aigc.server import CoreServer
from win_aigc.store import SCHEMA_VERSION, CoreStore
from win_aigc.workflows import compile_comfyui_graph, get_workflow, load_workflows
from win_aigc.workflows.parameters import resolve


def _custom_workflow(root: pathlib.Path):
    root.mkdir(exist_ok=True)
    graph = {
        "1": {"class_type": "LoadImage", "inputs": {"image": "local-path.png"}},
        "2": {"class_type": "LoadImage", "inputs": {"image": "another.png"}},
        "3": {"class_type": "ImageBlend", "inputs": {"image1": ["1", 0], "image2": ["2", 0],
              "blend_factor": 0.1, "blend_mode": "normal"}},
        "4": {"class_type": "SaveImage", "inputs": {"images": ["3", 0], "filename_prefix": "../../bad"}},
        "5": {"class_type": "PrimitiveBoolean", "inputs": {"value": True}},
        "6": {"class_type": "PrimitiveFloat", "inputs": {"value": 0.1}},
        "7": {"class_type": "PrimitiveString", "inputs": {"value": "locked"}},
    }
    spec = {
        "id": "custom", "name": "混合", "engine": "comfyui", "kind": "image",
        "graph_file": "custom.json", "inputs": [
            {"key": "front", "type": "image", "label": "人物", "required": True, "bind": ["1", "image"]},
            {"key": "back", "type": "image", "label": "背景", "required": True, "bind": ["2", "image"]},
        ], "prompt": None, "params": [
            {"key": "strength", "label": "强度", "type": "number", "min": 0, "max": 1, "step": 0.05,
             "default": 0.1, "bind": [["3", "blend_factor"], ["6", "value"]], "when": {"enabled": [True]}},
            {"key": "enabled", "type": "switch", "default": True, "label": "开启", "bind": ["5", "value"]},
            {"key": "mode", "type": "choice", "options": [["normal", "标准"], ["screen", "滤色"]],
             "default": "normal", "label": "模式", "bind": ["3", "blend_mode"]},
            {"key": "fixed", "type": "text", "label": "固定", "default": "locked", "group": "hidden",
             "bind": ["7", "value"]},
        ],
    }
    (root / "custom.json").write_text(json.dumps(graph))
    (root / "custom.spec.json").write_text(json.dumps(spec))
    return spec, graph


@pytest.mark.parametrize("params,label", [
    ({"count": True}, "数量"), ({"count": 1.5}, "数量"), ({"count": 9}, "数量"),
    ({"seed": False}, "随机种子"), ({"seed": -1}, "随机种子"), ({"seed": 2**53}, "随机种子"),
    ({"steps": 3}, "步数"), ({"steps": 4.5}, "步数"), ({"steps": "8"}, "步数"),
    ({"sampler": "invented"}, "采样器"), ({"ratio": [768, 1344]}, "比例"),
    ({"cfg": float("nan")}, "提示词强度"), ({"cfg": float("inf")}, "提示词强度"),
    ({"loras": [{"name": "x", "weight": True}]}, "LoRA"),
    ({"loras": [{"name": r"sub\..\evil"}]}, "LoRA"), ({"loras": [{"name": "x"}] * 5}, "LoRA"),
    ({"filename_prefix": "evil"}, "filename_prefix"), ({"__proto__": 0}, "__proto__"),
])
def test_declaration_rejects_wrong_type_range_and_unknown_key(params, label):
    with pytest.raises(CoreError, match=label):
        resolve(get_workflow("krea2_turbo").spec, "x", params, {})


def test_conditional_controls_bind_many_fields_and_keep_hidden_default(tmp_path):
    spec, graph = _custom_workflow(tmp_path)
    template = get_workflow("custom", user_dir=tmp_path)
    assert template.own
    images = {"front": "first.png", "back": "second.png"}
    values = resolve(spec, "", {"strength": 0.35, "mode": "screen"}, images)
    compiled = compile_comfyui_graph(template, values, prompt="", inputs=images, filename_prefix="safe")
    assert compiled["1"]["inputs"]["image"] == "first.png"
    assert compiled["2"]["inputs"]["image"] == "second.png"
    assert compiled["3"]["inputs"]["blend_factor"] == compiled["6"]["inputs"]["value"] == 0.35
    assert compiled["3"]["inputs"]["blend_mode"] == "screen"
    assert compiled["4"]["inputs"]["filename_prefix"] == "safe"
    assert compiled["7"]["inputs"]["value"] == "locked"
    assert template.graph == graph
    assert "strength" not in resolve(spec, "", {"enabled": False}, images)
    for params, label in [({"enabled": False, "strength": 0.2}, "强度"), ({"strength": 0.23}, "强度"),
                          ({"enabled": 1}, "开启"), ({"fixed": "other"}, "固定")]:
        with pytest.raises(CoreError, match=label):
            resolve(spec, "", params, images)
    with pytest.raises(CoreError, match="背景"):
        resolve(spec, "", {}, {"front": "a"})
    with pytest.raises(CoreError, match="提示词"):
        resolve(spec, "多余", {}, images)
    assert "bind" not in json.dumps(template.to_option_dict())


@pytest.mark.parametrize("fault", ["node", "field", "control", "cycle", "file", "path", "external",
                                   "invalid", "model", "image", "preview", "batch"])
def test_isolate_bad_workflow_and_disallow_unsafe_nodes(tmp_path, fault):
    spec, graph = _custom_workflow(tmp_path)
    if fault == "node":
        spec["params"][0]["bind"] = ["404", "blend_factor"]
    elif fault == "field":
        spec["params"][0]["bind"] = ["3", "typo"]
    elif fault == "control":
        spec["params"][0]["type"] = "future_control"
    elif fault == "cycle":
        spec["params"][1]["when"] = {"enabled": [True]}
    elif fault == "file":
        spec["params"][0]["bind"] = ["4", "filename_prefix"]
    elif fault == "path":
        escaped = tmp_path.parent / f"{tmp_path.name}.json"
        escaped.write_text(json.dumps(graph))
        spec["graph_file"] = "../" + escaped.name
    elif fault == "external":
        graph["3"]["class_type"] = "RunShellCommand"
    elif fault == "model":
        graph["8"] = {"class_type": "UNETLoader", "inputs": {"unet_name": "C:\\secret"}}
    elif fault == "image":
        spec["inputs"].pop()
    elif fault == "preview":
        graph["8"] = {"class_type": "PreviewImage", "inputs": {"images": ["3", 0], "filename_prefix": "../a"}}
    elif fault == "batch":
        graph["8"] = {"class_type": "EmptyLatentImage", "inputs": {"batch_size": 3}}
    elif fault == "invalid":
        spec["params"] = [{}]
    (tmp_path / "custom.json").write_text(json.dumps(graph))
    (tmp_path / "custom.spec.json").write_text(json.dumps(spec))
    (tmp_path / "broken.spec.json").write_text("{")
    loaded = {t.id: t for t in load_workflows(user_dir=tmp_path)}
    assert loaded["custom"].to_option_dict()["disabled"]
    if fault == "control":
        assert "更新 Vora 后可用" in loaded["custom"].reason
    assert not loaded["krea2_turbo"].reason
    with pytest.raises(CoreError):
        get_workflow("custom", user_dir=tmp_path)


def test_persist_inputs_snapshot_and_retry_after_spec_replacement(tmp_path):
    spec, _ = _custom_workflow(tmp_path / "workflows")
    db = tmp_path / "app.sqlite"
    store = CoreStore(db, tmp_path / "assets")
    queue = JobQueue(store, {"mock": MockEngine()})
    try:
        images = {}
        for key in ("front", "back"):
            path = tmp_path / f"{key}.png"
            Image.new("RGB", (16, 16)).save(path)
            images[key] = store.ingest_asset(path, kind="image", origin="imported")["id"]
        job = queue.submit_jobs(request_id="first", workflow_id="custom", inputs=images,
                                params={"strength": 0.75})["jobs"][0]
    finally:
        store.close()
    spec["params"][0]["label"] = "已修改"
    (tmp_path / "workflows" / "custom.spec.json").write_text(json.dumps(spec))
    store = CoreStore(db, tmp_path / "assets")
    queue = JobQueue(store, {"mock": MockEngine()})
    try:
        assert get_workflow("custom", user_dir=tmp_path / "workflows").content_hash != job["workflow_hash"]
        (tmp_path / "workflows" / "custom.spec.json").unlink()
        queue._attempt_start_job(store.get_job(job["id"]))
        asset = store.list_assets()["items"][0]
        assert asset["workflow"]["params"][0]["label"] == "强度"
        assert asset["inputs"] == images
        assert asset["params"]["strength"] == 0.75
        retry = queue.retry_job(job["id"])["job"]
        assert retry["workflow_hash"] == job["workflow_hash"]
        assert retry["inputs"] == images and retry["params"] == job["params"]
        store.delete_asset(images["front"])
        queue._attempt_start_job(retry)
        assert store.get_job(retry["id"])["error_code"] == "asset_not_found"
    finally:
        store.close()


def _v2_fixture(db, bad=False):
    conn = sqlite3.connect(db)
    conn.executescript("""
        CREATE TABLE jobs (
            id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, batch_id TEXT NOT NULL,
            kind TEXT NOT NULL, engine TEXT NOT NULL, workflow_id TEXT NOT NULL,
            params TEXT NOT NULL, input_asset_id TEXT, source TEXT, status TEXT NOT NULL,
            progress INTEGER NOT NULL DEFAULT 0, engine_ref TEXT, asset_id TEXT, queue_reason TEXT,
            error_code TEXT, error_detail TEXT, created_at REAL NOT NULL, started_at REAL,
            finished_at REAL, updated_at REAL NOT NULL
        );
        CREATE TABLE assets (
            id TEXT PRIMARY KEY, job_id TEXT, kind TEXT NOT NULL, origin TEXT NOT NULL,
            path TEXT NOT NULL, sha256 TEXT NOT NULL, width INTEGER NOT NULL DEFAULT 0,
            height INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER, thumb_path TEXT,
            created_at REAL NOT NULL, deleted_at REAL
        );
        INSERT INTO assets VALUES ('ast_old','one','image','generated','old.png','old',640,800,NULL,NULL,1,NULL);
        PRAGMA user_version=2;
    """)
    raw = {"prompt": "旧提示词", "width": 640, "height": 800, "steps": 8, "sampler": "heun", "seed": 42}
    conn.executemany("""
        INSERT INTO jobs (id,request_id,batch_id,kind,engine,workflow_id,params,input_asset_id,status,
                          created_at,updated_at,asset_id)
        VALUES (?, ?, ?, ?, 'mock', ?, ?, ?, 'succeeded', 1, 1, ?)
        """, [
        ("one", "x#0", "old", "image", "mock_image", json.dumps(raw), None, "ast_old"),
        ("two", "x#1", "old", "image", "mock_image", json.dumps({**raw, "seed": 43}), None, None),
        ("three", "y", "old_vid", "video", "mock_video", "{" if bad else
         json.dumps({"prompt": "视频", "audio": "none", "frames": 121, "seed": 9}), "ast_old", None),
    ])
    conn.commit()
    conn.close()


@pytest.mark.parametrize("bad", [False, True])
def test_v2_backup_upgrade_and_rollback(tmp_path, bad):
    db = tmp_path / "db"
    _v2_fixture(db, bad)
    assets = tmp_path / "assets"
    assets.mkdir()
    Image.new("RGB", (640, 800)).save(assets / "old.png")
    if bad:
        with pytest.raises(CoreError):
            CoreStore(db, assets)
    else:
        store = CoreStore(db, assets)
        try:
            assert store._conn.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
            assert "input_asset_id" not in {r[1] for r in store._conn.execute("PRAGMA table_info(jobs)")}
            old = store.get_asset("ast_old")
            assert old["params"]["count"] == 2 and old["prompt"] == "旧提示词"
            assert old["params"]["ratio"] == "640×800" and old["params"]["sampler"] == "heun"
            movie = store.get_job("three")
            assert movie["inputs"] == {"frame": "ast_old"}
            assert movie["params"]["audio"] is False and movie["params"]["frames"] == "121"
            queue = JobQueue(store, {"mock": MockEngine()})
            retried = queue.retry_job("one")["jobs"]
            assert len(retried) == 1 and retried[0]["params"]["seed"] == 42
            assert retried[0]["params"]["sampler"] == "heun"
            assert queue.retry_job("three")["job"]["inputs"] == movie["inputs"]
        finally:
            store.close()
    for path in ([db] if bad else []) + [tmp_path / "db.v2.bak"]:
        conn = sqlite3.connect(path)
        assert conn.execute("PRAGMA user_version").fetchone()[0] == 2
        assert conn.execute("SELECT input_asset_id FROM jobs WHERE id='three'").fetchone()[0] == "ast_old"
        assert conn.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] == 3
        conn.close()


def test_v2_interrupted_migration_keeps_old_backup_and_all_versions(tmp_path, monkeypatch):
    db = tmp_path / "db"
    _v2_fixture(db)
    old = tmp_path / "db.v2.bak"
    old.write_bytes(b"previous backup")
    upgrade = CoreStore._upgrade_legacy_jobs

    def interrupted(store, cursor):
        upgrade(store, cursor)
        raise sqlite3.OperationalError("disk full")

    with monkeypatch.context() as m:
        m.setattr(CoreStore, "_upgrade_legacy_jobs", interrupted)
        with pytest.raises(CoreError, match="旧任务升级失败"):
            CoreStore(db, tmp_path / "assets")
    backup, = tmp_path.glob("db.v2.bak.*")
    for path in (db, backup):
        conn = sqlite3.connect(path)
        try:
            assert conn.execute("PRAGMA user_version").fetchone()[0] == 2
            assert conn.execute("SELECT input_asset_id FROM jobs WHERE id='three'").fetchone()[0] == "ast_old"
            assert not conn.execute("SELECT 1 FROM sqlite_master WHERE name='workflow_snapshots'").fetchone()
        finally:
            conn.close()
    store = CoreStore(db, tmp_path / "assets")
    try:
        assert store.get_job("three")["inputs"] == {"frame": "ast_old"}
        assert old.read_bytes() == b"previous backup"
    finally:
        store.close()


def test_mock_filtered_assets_page_whole_batches_and_validate_wire_data(tmp_path):
    cfg = CoreConfig.resolve(data_dir=tmp_path, engine_mode="mock")
    server = CoreServer(cfg, token="local", poll_interval_s=0.02)
    url = server.start_background()
    try:
        with httpx.Client(base_url=url, headers={"Authorization": "Bearer local"}, trust_env=False) as client:
            workflows = client.get("/v1/options").json()["workflows"]
            assert {"krea2_i2i", "upscale", "minimax_h3_i2v", "krea2_turbo"} <= {t["id"] for t in workflows}
            request = {"request_id": "a", "workflow_id": "krea2_turbo", "prompt": "街头",
                       "params": {"count": 2, "ratio": "1:1", "loras": [{"name": "demo.safetensors"}]},
                       "source": {"by": "vora"}}
            for invalid in ({"kind": "image"}, {"params": None}, {"inputs": []}, {"prompt": 4},
                            {"params": {"cfg": True}}, {"inputs": {"frame": "x"}}, {"source": []}):
                assert client.post("/v1/jobs", json={**request, **invalid}).status_code == 400
            jobs = client.post("/v1/jobs", json=request).json()["jobs"]
            assert jobs[0]["params"]["seed"] != jobs[1]["params"]["seed"]
            deadline = time.monotonic() + 6
            while time.monotonic() < deadline:
                if all(server.store.get_job(j["id"])["status"] == "succeeded" for j in jobs):
                    break
                time.sleep(0.02)
            page = client.get("/v1/assets", params={"source": "vora", "lora": "demo.safetensors",
                              "ratio": "1:1", "workflow_id": "krea2_turbo", "limit": 1}).json()
            assert len(page["items"]) == 1 and page["next_cursor"]
            asset = page["items"][0]
            assert asset["params"]["count"] == 2
            assert client.get("/v1/assets?lora=none").json()["items"] == []
            assert client.get("/v1/assets?source=me").json()["items"] == []
            upscale = {"request_id": "b", "workflow_id": "upscale", "inputs": {"source": asset["id"]}}
            assert client.post("/v1/jobs", json=upscale).status_code == 201
            first = client.get("/v1/batches?limit=1").json()
            assert len(first["batches"]) == 1 and first["batches"][0]["jobs"][0]["workflow_id"] == "upscale"
            second = client.get("/v1/batches", params={"cursor": first["next_cursor"], "limit": 1}).json()
            output = second["batches"][0]["jobs"][0]["asset"]
            assert output["width"] and output["height"] and output["deleted_at"] is None and "path" not in output
            assert len(second["batches"][0]["jobs"]) == 2 and second["next_cursor"] is None
    finally:
        server.stop()
