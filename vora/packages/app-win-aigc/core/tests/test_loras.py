"""Offline LoRA library edits, ingestion, v3 migration and asynchronous ComfyUI catalog."""

import io
import json
import sqlite3
import threading
import time
from contextlib import closing

import httpx
import pytest
from PIL import Image

from win_aigc.config import CoreConfig
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.errors import CoreError
from win_aigc.server import CoreServer
from win_aigc.store import CoreStore
from win_aigc.workflows import get_workflow

A = r"styles\ink.safetensors"
B = r"other\ink.safetensors"


def _make(store, name, names, weight, *, status="running"):
    job = store.create_job(job_id=name, kind="image", engine="mock", workflow_id="krea2_turbo",
                           template=get_workflow("krea2_turbo"), status=status,
                           params={"loras": [{"name": item, "weight": weight} for item in names]})
    if status == "running":
        file = store.temp_dir / (name + ".png")
        Image.new("RGB", (32, 32)).save(file)
        return store.ingest_asset(file, kind="image", job_id=job["id"], complete_job=True,
                                  origin="trial_session" if name.startswith("trial_") else "generated")


def test_usage_ignores_failed_queued_canceled_and_trial_jobs_and_replays_v3(tmp_path, monkeypatch):
    db, assets = tmp_path / "db", tmp_path / "assets"
    with closing(CoreStore(db, assets)) as store:
        for status in ("queued", "failed", "canceled"):
            _make(store, status, [A], 1, status=status)
        _make(store, "trial_1", [A], 1)
        first = _make(store, "pair", [A, B], 0.25)
        assert [row["sample"] for row in store.lora_rows([A, B], {})] == [None, None]
        solo = _make(store, "solo", [A], -0.3)
        _make(store, "again", [A, A], 0)
        store.update_loras([B], {"sample": first["id"]})
        before = store.lora_rows([A, B], {})
        assert [row["uses"] for row in before] == [3, 1]
        assert [row["strength"] for row in before] == [0, 0.25]
        assert [row["sample"] for row in before] == [solo["id"], first["id"]]
        assert before[0]["used_at"] == store.get_job("again")["finished_at"]
        store._conn.executescript("DROP TABLE lora_library; PRAGMA user_version=3;")

    replay = CoreStore._record_loras

    def interrupt(store):
        replay(store)
        raise sqlite3.OperationalError("disk full")

    with monkeypatch.context() as patch:
        patch.setattr(CoreStore, "_record_loras", interrupt)
        with pytest.raises(CoreError, match="LoRA 记录升级失败"):
            CoreStore(db, assets)
    for path in (db, tmp_path / "db.v3.bak"):
        with closing(sqlite3.connect(path)) as conn:
            assert conn.execute("PRAGMA user_version").fetchone()[0] == 3
            assert not conn.execute("SELECT 1 FROM sqlite_master WHERE name='lora_library'").fetchone()
            assert conn.execute("SELECT * FROM lora_samples").fetchone() == (B, first["id"])
    with closing(CoreStore(db, assets)) as store:
        assert store.lora_rows([A, B], {}) == before
        store.update_loras([A], {"alias": "水墨", "strength": 4})
        assert store.list_assets(lora=A)["items"][0]["params"]["loras"][0]["name"] == A
    with closing(CoreStore(db, assets)) as store:
        a, b = store.lora_rows([A, B], {})
        assert a == {**before[0], "alias": "水墨", "strength": 4} and b == before[1]
    assert len(list(tmp_path.glob("db.v3.bak*"))) == 2


def test_batch_edits_validate_all_names_and_rollback_on_tag_overflow(tmp_path):
    cfg = CoreConfig.resolve(data_dir=tmp_path, engine_mode="mock")
    server = CoreServer(cfg, token="test")
    url = server.start_background()
    try:
        with httpx.Client(base_url=url, headers={"Authorization": "Bearer test"}, trust_env=False) as client:
            first, last = names = client.get("/v1/options").json()["loras"]

            def edit(patch, selected=names):
                return client.post("/v1/loras/update", json={"names": selected, "patch": patch})

            for invalid in ([], [first, first], [None], ["../bad"], [r"D:\bad"], [r"COM1.txt"], "word"):
                assert edit({"star": True}, invalid).status_code == 400
            for bad in ({}, {"uses": 7}, {"star": 1}, {"alias": 7}, {"words": "a\nb"}, {"strength": True},
                        {"strength": -4.1}, {"note": "a" * 501}, {"sample": "ast_missing"}, {"add": [""]},
                        {"drop": [False]}, {"add": ["x"], "drop": ["x"]}, {"alias": "x" * 201}):
                assert edit(bad).status_code == 400
            assert edit({"star": True}, [first, "removed"]).status_code == 422
            assert edit({"add": [str(i) for i in range(64)]}, [last]).is_success
            assert edit({"add": ["new"], "star": True}).status_code == 400
            rows = client.post("/v1/loras/list", json={}).json()["lora_info"]
            assert not any(row["star"] for row in rows) and not rows[0]["tags"]
            rows = edit({"star": True, "add": ["ink", "ink"], "drop": ["1"], "words": "水墨",
                         "alias": "山水", "note": "画山\n画水", "strength": -4}).json()
            assert all(row["star"] and row["strength"] == -4 and row["words"] == "水墨" for row in rows)
            assert rows[0]["tags"] == ["ink"] and len(rows[1]["tags"]) == 64
            picture = io.BytesIO()
            Image.new("RGB", (30, 40)).save(picture, format="PNG")
            imported = client.post("/v1/assets/import", content=picture.getvalue(),
                                   headers={"Content-Type": "image/png"}).json()["asset"]["id"]
            assert edit({"sample": imported}).json()[1]["sample"] == imported
            assert edit({"sample": None}, [last]).json()[1]["sample"] is None
    finally:
        server.stop()


def test_failed_backup_stops_before_schema_changes(tmp_path, monkeypatch):
    db, assets = tmp_path / "db", tmp_path / "assets"
    with closing(CoreStore(db, assets)) as store:
        store._conn.executescript("DROP TABLE lora_library; PRAGMA user_version=3;")
    connect = sqlite3.connect

    def deny_backup(path, *args, **kwargs):
        if path.endswith(".bak"):
            raise sqlite3.OperationalError("read only")
        return connect(path, *args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(sqlite3, "connect", deny_backup)
        with pytest.raises(CoreError, match="无法备份"):
            CoreStore(db, assets)
    with closing(connect(db)) as conn:
        assert conn.execute("PRAGMA user_version").fetchone()[0] == 3
        assert not conn.execute("SELECT 1 FROM sqlite_master WHERE name='lora_library'").fetchone()


def test_large_catalog_returns_before_metadata_then_refreshes_and_serves_only_thumbnails(tmp_path):
    names = [fr"dir\ink{i}.safetensors" for i in range(125)]
    first, second = names[:2]
    root = tmp_path / "models" / "loras" / "dir"
    root.mkdir(parents=True)
    file = root / "ink0.safetensors"
    file.write_bytes(b"model")
    file.with_suffix(".civitai.info").write_text(json.dumps({"trainedWords": ["watercolor", "ink"]}))
    preview = file.with_suffix(".preview.png")
    Image.new("RGB", (640, 480)).save(preview)
    (root / "ink1.safetensors").write_bytes(b"another")
    (root / "ink1.png").write_bytes(b"bad")
    (root / "ink1.json").write_bytes(b"not json")
    (root / "ink3.safetensors").write_bytes(b"third")
    (tmp_path / "outside.json").write_text(json.dumps({"trainedWords": ["private"]}))
    Image.new("RGB", (20, 20)).save(tmp_path / "outside.png")
    (root / "ink3.json").hardlink_to(tmp_path / "outside.json")
    (root / "ink3.preview.png").hardlink_to(tmp_path / "outside.png")
    calls, opened = [], []
    waiting, resume = threading.Event(), threading.Event()

    def handle(request):
        if request.url.path == "/object_info/LoraLoaderModelOnly":
            return httpx.Response(200, json={"LoraLoaderModelOnly": {"input": {"required": {
                "lora_name": [names + [first, "../no", r"C:\private"]]
            }}}})
        if request.url.path == "/view_metadata/loras":
            name = request.url.params["filename"]
            calls.append(name)
            if name == first:
                waiting.set()
                resume.wait(5)
            if name == second:
                return httpx.Response(200, json={"trigger_words": "porcelain"})
            if name == names[2]:
                return httpx.Response(404)
            return httpx.Response(200, json={"base_model": "krea2"})
        return httpx.Response(200, json={})

    cfg = CoreConfig.resolve(data_dir=tmp_path / "data", comfyui_dir=tmp_path)
    engine = ComfyUIEngine(transport=httpx.MockTransport(handle))
    server = CoreServer(cfg, engines={"comfyui": engine}, token="test", reveal_fn=opened.append)
    url = server.start_background()
    try:
        with httpx.Client(base_url=url, headers={"Authorization": "Bearer test"}, trust_env=False) as client:
            options = client.get("/v1/options").json()
            assert options["loras"] == names and options["lora_pending"] and len(options["lora_info"]) == 125
            assert waiting.wait(2) and calls == [first]
            edit = {"names": names, "patch": {"star": True, "add": ["人像"]}}
            assert client.post("/v1/loras/update", json=edit).json()[-1]["star"]
            resume.set()

            def ready():
                deadline = time.monotonic() + 15
                while time.monotonic() < deadline:
                    page = client.post("/v1/loras/list", json={}).json()
                    if not page["lora_pending"]:
                        return page["lora_info"]
                    time.sleep(0.02)
                pytest.fail("metadata scan did not complete")

            rows = ready()
            assert rows[-1]["family"] == "Krea-2" and rows[-1]["incompatible"] == ["z_image_turbo"]
            assert rows[0]["words"] == "watercolor, ink" and rows[0]["size"] == 5
            assert rows[0]["added_at"] == getattr(file.stat(), "st_birthtime", None)
            assert rows[1]["words"] == "porcelain" and rows[1]["sample"] is None
            assert rows[2]["family"] is None and rows[2]["size"] is None and rows[2]["added_at"] is None
            assert rows[3]["sample"] is None and rows[3]["words"] == ""
            assert client.get("/v1/options").json()["lora_info"] == rows and calls == names
            image_id = rows[0]["sample"]
            response = client.get(f"/v1/assets/{image_id}/thumb")
            assert response.headers["content-type"] == "image/webp"
            assert Image.open(io.BytesIO(response.content)).size == (320, 240)
            assert client.get(f"/v1/assets/{image_id}/file").status_code == 404
            assert client.post("/v1/loras/reveal", json={"name": first}).is_success and opened == [file]
            assert client.post("/v1/loras/reveal", json={"name": "../no"}).status_code == 400
            change = {"names": [first], "patch": {"words": "", "alias": "新名字"}}
            assert client.post("/v1/loras/update", json=change).json()[0]["words"] == ""
            preview.unlink()
            assert client.post("/v1/loras/list", json={"refresh": True}).json()["lora_pending"]
            rows = ready()
            assert calls == names * 2 and rows[0]["alias"] == "新名字" and rows[0]["words"] == ""
            assert rows[0]["sample"] is None and client.get(f"/v1/assets/{image_id}/thumb").status_code == 404
            assert file.read_bytes() == b"model"
    finally:
        resume.set()
        server.stop()
    assert not server.loras._worker.is_alive()
