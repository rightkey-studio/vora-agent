"""Offline tests for all /v1/* HTTP routes, Range streaming, import, trash/restore, and path redaction."""

from __future__ import annotations

import io
import pathlib
import re
import sqlite3
import time
from contextlib import closing
from typing import Any

import httpx
from PIL import Image

from win_aigc.config import CoreConfig
from win_aigc.server import CoreServer, _redact_path_strings
from win_aigc.store import SCHEMA_VERSION, CoreStore

_WIN_DRIVE_RE = re.compile(r"(?<![A-Za-z0-9_])[A-Za-z]:\\")


def _png_bytes(color: tuple[int, int, int] = (30, 90, 150), size: tuple[int, int] = (96, 64)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def _wait_jobs_done(client: httpx.Client, job_ids: list[str], timeout_s: float = 8.0) -> list[dict[str, Any]]:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        jobs = [client.get(f"/v1/jobs/{jid}").json()["job"] for jid in job_ids]
        if all(j["status"] in ("succeeded", "failed", "canceled") for j in jobs):
            return jobs
        time.sleep(0.05)
    raise TimeoutError(f"Jobs did not finish: {job_ids}")


def _assert_no_local_paths(text: str, forbidden_roots: list[pathlib.Path]) -> None:
    for root in forbidden_roots:
        assert str(root) not in text
        assert root.as_posix() not in text
    assert _WIN_DRIVE_RE.search(text) is None, f"Windows drive path leaked in HTTP response: {text[:400]}"


def test_redact_path_strings_keeps_urls_and_relative_dirs() -> None:
    assert _redact_path_strings("http://127.0.0.1:8000") == "http://127.0.0.1:8000"
    assert _redact_path_strings("https://example.com/a/b") == "https://example.com/a/b"
    assert _redact_path_strings("models/diffusion_models") == "models/diffusion_models"
    redacted = _redact_path_strings(r"失败：C:\Users\alice\secret\file.png 与 H:/tela_models/x")
    assert "Users" not in redacted
    assert "tela_models" not in redacted
    assert "<local-path>" in redacted


def test_http_api_full_contract_range_import_trash_and_no_path_leak(tmp_path: pathlib.Path) -> None:
    token = "tok_http_full_test"
    cfg = CoreConfig.resolve(data_dir=tmp_path / "data", engine_mode="mock")
    server = CoreServer(cfg, token=token, poll_interval_s=0.02)
    url = server.start_background()
    headers = {"Authorization": f"Bearer {token}"}
    forbidden = [tmp_path, cfg.data_dir, cfg.assets_dir]

    try:
        with httpx.Client(base_url=url, headers=headers, trust_env=False, timeout=10.0) as client:
            # 1. Status, Doctor, Options
            r_status = client.get("/v1/status")
            assert r_status.status_code == 200
            _assert_no_local_paths(r_status.text, forbidden)
            assert r_status.json()["api_version"] == "v1"
            assert r_status.json()["paused"] is False

            r_doc = client.post("/v1/doctor")
            assert r_doc.status_code == 200
            _assert_no_local_paths(r_doc.text, forbidden)
            assert r_doc.json()["ok"] is True

            r_opt = client.get("/v1/options")
            assert r_opt.status_code == 200
            _assert_no_local_paths(r_opt.text, forbidden)
            assert any(w["id"] == "krea2_turbo" for w in r_opt.json()["workflows"])

            # 2. Submit batch of 3 images + verify request_id idempotency
            payload = {
                "request_id": "req-batch-001",
                "workflow_id": "krea2_turbo",
                "prompt": "雨夜街头的霓虹女孩",
                "params": {"count": 3, "seed": 100},
                "source": {"plugin": "ideatree", "node_id": "n-42"},
            }
            r_sub1 = client.post("/v1/jobs", json=payload)
            assert r_sub1.status_code == 201
            _assert_no_local_paths(r_sub1.text, forbidden)
            sub1 = r_sub1.json()
            assert sub1["deduplicated"] is False
            assert len(sub1["jobs"]) == 3
            assert [j["params"]["seed"] for j in sub1["jobs"]] == [100, 101, 102]
            assert sub1["jobs"][0]["source"] == {"plugin": "ideatree", "node_id": "n-42"}

            # Duplicate request_id must return exact same 3 jobs, no new rows
            r_sub2 = client.post("/v1/jobs", json=payload)
            assert r_sub2.status_code == 200
            sub2 = r_sub2.json()
            assert sub2["deduplicated"] is True
            assert sub2["batch_id"] == sub1["batch_id"]
            assert [j["id"] for j in sub2["jobs"]] == [j["id"] for j in sub1["jobs"]]

            job_ids = [j["id"] for j in sub1["jobs"]]
            finished = _wait_jobs_done(client, job_ids)
            assert all(j["status"] == "succeeded" and j["asset_id"] for j in finished)

            # Incremental GET /v1/jobs?since=...
            all_jobs_resp = client.get("/v1/jobs").json()
            assert len(all_jobs_resp["jobs"]) == 3
            mid_ts = min(j["updated_at"] for j in finished)
            since_jobs = client.get("/v1/jobs", params={"since": mid_ts}).json()["jobs"]
            assert len(since_jobs) == 2

            # 3. Submit video referencing the first generated image
            img_asset_id = finished[0]["asset_id"]
            r_vid = client.post(
                "/v1/jobs",
                json={
                    "request_id": "req-vid-001",
                    "workflow_id": "minimax_h3_i2v",
                    "prompt": "镜头缓慢推进，雨滴滑落",
                    "inputs": {"frame": img_asset_id},
                    "params": {"frames": "97"},
                },
            )
            assert r_vid.status_code == 201
            vid_job_id = r_vid.json()["jobs"][0]["id"]
            vid_done = _wait_jobs_done(client, [vid_job_id])[0]
            assert vid_done["status"] == "succeeded"
            assert vid_done["params"]["seconds"] == 4
            timings = client.get("/v1/batches").json()["video_timings"]
            assert not timings["local"]
            assert timings["seconds"]["4"] == {"duration": 3.75, "sound": 165, "silent": 165}
            vid_asset_id = vid_done["asset_id"]
            assert vid_asset_id is not None

            # 4. Import image via raw binary AND multipart/form-data; reject JSON path import
            r_bad_json = client.post("/v1/assets/import", json={"path": r"C:\secret\a.png"})
            assert r_bad_json.status_code == 400
            assert r_bad_json.json()["code"] == "invalid_params"
            _assert_no_local_paths(r_bad_json.text, forbidden)

            r_bad_bytes = client.post(
                "/v1/assets/import",
                content=b"not-a-valid-image",
                headers={"Content-Type": "image/png"},
            )
            assert r_bad_bytes.status_code == 400
            assert r_bad_bytes.json()["code"] == "corrupt_output"

            raw_png = _png_bytes((200, 50, 50))
            r_imp1 = client.post(
                "/v1/assets/import",
                content=raw_png,
                headers={"Content-Type": "image/png"},
            )
            assert r_imp1.status_code == 201
            _assert_no_local_paths(r_imp1.text, forbidden)
            imp1 = r_imp1.json()["asset"]
            assert imp1["origin"] == "imported"
            assert imp1["width"] == 96 and imp1["height"] == 64
            assert "path" not in imp1

            r_imp2 = client.post(
                "/v1/assets/import",
                files={"file": ("sample.png", _png_bytes((10, 200, 80)), "image/png")},
            )
            assert r_imp2.status_code == 201
            assert r_imp2.json()["asset"]["origin"] == "imported"

            sample = {"name": r"styles\portrait.safetensors", "asset_id": img_asset_id}
            for invalid in ({"asset_id": imp1["id"]}, {"asset_id": vid_asset_id},
                            {"name": r"..\outside.safetensors"}, {"name": r"C:\bad.safetensors"},
                            {"asset_id": "ast_missing"}, {"file": "file"}):
                assert client.post("/v1/loras/sample", json=sample | invalid).status_code == 400
            assert client.post("/v1/loras/sample", json=sample | {"name": "unknown.safetensors"}).status_code == 422
            assert client.post("/v1/loras/sample", json=sample).status_code == 200
            assert client.get("/v1/options").json()["lora_info"][-1]["sample"] == img_asset_id
            with closing(sqlite3.connect(cfg.db_path)) as db:
                assert db.execute("SELECT name, asset_id FROM lora_samples").fetchone() == (sample["name"], img_asset_id)
            assert client.post(f"/v1/assets/{img_asset_id}/delete").status_code == 200
            assert client.post("/v1/loras/sample", json=sample).status_code == 400
            assert client.get("/v1/options").json()["lora_info"][-1]["sample"] is None
            assert client.post(f"/v1/assets/{img_asset_id}/restore").status_code == 200
            assert client.get("/v1/options").json()["lora_info"][-1]["sample"] == img_asset_id

            # 5. Cursor pagination & filtering on GET /v1/assets (total = 6 active assets)
            collected_ids: list[str] = []
            cursor: str | None = None
            while True:
                params: dict[str, Any] = {"limit": 2}
                if cursor:
                    params["cursor"] = cursor
                page = client.get("/v1/assets", params=params)
                assert page.status_code == 200
                _assert_no_local_paths(page.text, forbidden)
                body = page.json()
                collected_ids.extend(item["id"] for item in body["items"])
                cursor = body["next_cursor"]
                if cursor is None:
                    break
            assert len(collected_ids) == 6
            assert len(set(collected_ids)) == 6

            # Filter by kind & Chinese prompt query
            vid_list = client.get("/v1/assets", params={"kind": "video"}).json()["items"]
            assert [v["id"] for v in vid_list] == [vid_asset_id]
            q_list = client.get("/v1/assets", params={"q": "霓虹女孩"}).json()["items"]
            assert len(q_list) == 3

            # Asset detail includes job metadata and zero paths
            r_detail = client.get(f"/v1/assets/{vid_asset_id}")
            assert r_detail.status_code == 200
            _assert_no_local_paths(r_detail.text, forbidden)
            detail = r_detail.json()
            assert detail["asset"]["id"] == vid_asset_id
            assert detail["job"]["inputs"]["frame"] == img_asset_id

            # 6. Range streaming (200, 206 start-end, 206 open-end, 206 suffix, 416, HEAD, thumb)
            r_full = client.get(f"/v1/assets/{vid_asset_id}/file")
            assert r_full.status_code == 200
            assert r_full.headers["accept-ranges"] == "bytes"
            assert r_full.headers["content-type"] == "video/mp4"
            full_bytes = r_full.content
            total = len(full_bytes)
            assert total > 32

            r_head = client.head(f"/v1/assets/{vid_asset_id}/file")
            assert r_head.status_code == 200
            assert int(r_head.headers["content-length"]) == total
            assert r_head.content == b""

            r_part1 = client.get(f"/v1/assets/{vid_asset_id}/file", headers={"Range": "bytes=0-15"})
            assert r_part1.status_code == 206
            assert r_part1.headers["content-range"] == f"bytes 0-15/{total}"
            assert r_part1.content == full_bytes[:16]

            r_part2 = client.get(f"/v1/assets/{vid_asset_id}/file", headers={"Range": "bytes=16-"})
            assert r_part2.status_code == 206
            assert r_part2.headers["content-range"] == f"bytes 16-{total - 1}/{total}"
            assert r_part2.content == full_bytes[16:]

            r_suffix = client.get(f"/v1/assets/{vid_asset_id}/file", headers={"Range": "bytes=-12"})
            assert r_suffix.status_code == 206
            assert r_suffix.content == full_bytes[-12:]

            r_416 = client.get(
                f"/v1/assets/{vid_asset_id}/file",
                headers={"Range": f"bytes={total + 100}-"},
            )
            assert r_416.status_code == 416
            assert r_416.headers["content-range"] == f"bytes */{total}"

            r_thumb = client.get(f"/v1/assets/{vid_asset_id}/thumb")
            assert r_thumb.status_code == 200
            assert r_thumb.headers["content-type"] == "image/webp"
            assert len(r_thumb.content) > 16

            # 7. Delete image to trash -> video referencing it remains playable & viewable; restore brings it back
            r_del = client.post(f"/v1/assets/{img_asset_id}/delete")
            assert r_del.status_code == 200
            assert r_del.json()["asset"]["deleted_at"] is not None
            # Hidden from default list, visible in deleted=only
            assert client.get(f"/v1/assets/{img_asset_id}").status_code == 404
            trash_items = client.get("/v1/assets", params={"deleted": "only"}).json()["items"]
            assert [t["id"] for t in trash_items] == [img_asset_id]
            # File physically moved into assets/trash/
            assert list((cfg.assets_dir / "trash").rglob(f"{img_asset_id}.*"))

            # Video referencing deleted first-frame image still streams & shows params
            assert client.get(f"/v1/assets/{vid_asset_id}/file").status_code == 200
            assert client.get(f"/v1/assets/{vid_asset_id}/thumb").status_code == 200
            assert client.get(f"/v1/assets/{vid_asset_id}").status_code == 200

            # Restore image from trash
            r_res = client.post(f"/v1/assets/{img_asset_id}/restore")
            assert r_res.status_code == 200
            assert r_res.json()["asset"]["deleted_at"] is None
            assert client.get(f"/v1/assets/{img_asset_id}/file").status_code == 200

            # 8. Input validation errors stay structured and path-free
            assert client.post("/v1/jobs", json={"workflow_id": "krea2_turbo", "prompt": "x"}).status_code == 400
            assert (
                client.post(
                    "/v1/jobs",
                    json={"request_id": "bad-count", "workflow_id": "krea2_turbo", "prompt": "x", "params": {"count": 9}},
                ).status_code
                == 400
            )
            assert (
                client.post(
                    "/v1/jobs",
                    json={
                        "request_id": "bad-vcount",
                        "workflow_id": "minimax_h3_i2v",
                        "prompt": "x",
                        "params": {"count": 2},
                        "inputs": {"frame": img_asset_id},
                    },
                ).status_code
                == 400
            )
            r_404 = client.get("/v1/jobs/job_does_not_exist")
            assert r_404.status_code == 404
            assert r_404.json()["code"] == "job_not_found"
            _assert_no_local_paths(r_404.text, forbidden)

            # 9. Unauthorized POST with body does not poison subsequent requests on same keep-alive client
            r_unauth_post = client.post(
                "/v1/jobs",
                headers={"Authorization": "Bearer wrong-tok"},
                json={"request_id": "req-unauth", "workflow_id": "krea2_turbo", "prompt": "x"},
            )
            assert r_unauth_post.status_code == 401
            r_after_unauth = client.get("/v1/status")
            assert r_after_unauth.status_code == 200

            # 10. Concurrent duplicate request_id submissions create exactly one batch
            import concurrent.futures

            def _submit_same(_i: int) -> tuple[int, dict[str, Any]]:
                resp = client.post(
                    "/v1/jobs",
                    json={"request_id": "req-race-same", "workflow_id": "krea2_turbo", "prompt": "race", "params": {"count": 2}},
                )
                return resp.status_code, resp.json()

            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
                race_results = list(pool.map(_submit_same, range(6)))
            batch_ids = {body["batch_id"] for _st, body in race_results}
            assert len(batch_ids) == 1
            assert sum(1 for st, body in race_results if st == 201 and not body["deduplicated"]) == 1
            assert sum(1 for st, body in race_results if st == 200 and body["deduplicated"]) == 5
    finally:
        server.stop()


def test_store_schema_v1_backup_and_upgrade_to_v3(tmp_path: pathlib.Path) -> None:
    db_path = tmp_path / "win-aigc.sqlite"
    assets_dir = tmp_path / "assets"

    # Build a v1 schema database directly.
    conn = sqlite3.connect(str(db_path))
    conn.executescript(
        """
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE jobs (
            id TEXT PRIMARY KEY,
            request_id TEXT NOT NULL UNIQUE,
            batch_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            engine TEXT NOT NULL,
            workflow_id TEXT NOT NULL,
            params TEXT NOT NULL,
            input_asset_id TEXT,
            source TEXT,
            status TEXT NOT NULL,
            progress INTEGER NOT NULL DEFAULT 0,
            engine_ref TEXT,
            error_code TEXT,
            error_detail TEXT,
            created_at REAL NOT NULL,
            started_at REAL,
            finished_at REAL,
            updated_at REAL NOT NULL
        );
        CREATE TABLE assets (
            id TEXT PRIMARY KEY,
            job_id TEXT,
            kind TEXT NOT NULL,
            origin TEXT NOT NULL,
            path TEXT NOT NULL,
            sha256 TEXT NOT NULL,
            width INTEGER NOT NULL DEFAULT 0,
            height INTEGER NOT NULL DEFAULT 0,
            duration_ms INTEGER,
            thumb_path TEXT,
            created_at REAL NOT NULL,
            deleted_at REAL
        );
        PRAGMA user_version = 1;
        """
    )
    conn.commit()
    conn.close()

    store = CoreStore(db_path, assets_dir)
    try:
        backup = tmp_path / "win-aigc.sqlite.v1.bak"
        assert backup.is_file()
        cur = store._conn.execute("PRAGMA user_version").fetchone()
        assert int(cur[0]) == SCHEMA_VERSION
        cols = {str(r[1]) for r in store._conn.execute("PRAGMA table_info(jobs)").fetchall()}
        assert "asset_id" in cols
        assert "queue_reason" in cols
    finally:
        store.close()


def test_asset_reveal_local_and_remote_mode(tmp_path: pathlib.Path) -> None:
    token = "tok_reveal_test"
    revealed: list[pathlib.Path] = []
    cfg = CoreConfig.resolve(data_dir=tmp_path / "data", engine_mode="mock")
    server = CoreServer(
        cfg,
        token=token,
        poll_interval_s=0.02,
        local_mode=True,
        reveal_fn=lambda p: revealed.append(p),
    )
    url = server.start_background()
    headers = {"Authorization": f"Bearer {token}"}
    forbidden = [tmp_path, cfg.data_dir, cfg.assets_dir]

    try:
        with httpx.Client(base_url=url, headers=headers, trust_env=False, timeout=10.0) as client:
            r_imp = client.post(
                "/v1/assets/import",
                content=_png_bytes((40, 80, 120)),
                headers={"Content-Type": "image/png"},
            )
            assert r_imp.status_code == 201
            asset_id = r_imp.json()["asset"]["id"]

            # GET is rejected with 405
            assert client.get(f"/v1/assets/{asset_id}/reveal").status_code == 405

            # Local POST succeeds, invokes reveal_fn with real path, and never leaks path in response
            r_rev = client.post(f"/v1/assets/{asset_id}/reveal")
            assert r_rev.status_code == 200
            _assert_no_local_paths(r_rev.text, forbidden)
            assert r_rev.json() == {"ok": True, "asset_id": asset_id}
            assert len(revealed) == 1
            assert revealed[0].is_file()
            assert asset_id in revealed[0].name
            assert client.post("/v1/assets/folder", json={"path": str(tmp_path)}).status_code == 400
            assert len(revealed) == 1
            assert client.post("/v1/assets/folder").status_code == 200
            assert revealed[1].is_dir() and revealed[1] in revealed[0].parents

            # Unknown asset returns 404
            r_missing = client.post("/v1/assets/ast_does_not_exist/reveal")
            assert r_missing.status_code == 404
            assert r_missing.json()["code"] == "asset_not_found"
            _assert_no_local_paths(r_missing.text, forbidden)

            # Deleted asset cannot be revealed
            assert client.post(f"/v1/assets/{asset_id}/delete").status_code == 200
            assert client.post(f"/v1/assets/{asset_id}/reveal").status_code == 404
            assert client.post(f"/v1/assets/{asset_id}/restore").status_code == 200

            # Missing underlying file returns 404 asset_file_missing
            revealed[0].unlink()
            r_gone = client.post(f"/v1/assets/{asset_id}/reveal")
            assert r_gone.status_code == 404
            assert r_gone.json()["code"] == "asset_file_missing"
            _assert_no_local_paths(r_gone.text, forbidden)
    finally:
        server.stop()

    # Remote mode must reject reveal with 501 unsupported_operation without touching file manager
    remote_calls: list[pathlib.Path] = []
    remote_cfg = CoreConfig.resolve(data_dir=tmp_path / "data_remote", engine_mode="mock")
    remote_server = CoreServer(
        remote_cfg,
        token=token,
        poll_interval_s=0.02,
        local_mode=False,
        reveal_fn=lambda p: remote_calls.append(p),
    )
    remote_url = remote_server.start_background()
    try:
        with httpx.Client(base_url=remote_url, headers=headers, trust_env=False, timeout=10.0) as client:
            r_imp = client.post(
                "/v1/assets/import",
                content=_png_bytes((90, 20, 60)),
                headers={"Content-Type": "image/png"},
            )
            asset_id = r_imp.json()["asset"]["id"]
            r_rev = client.post(f"/v1/assets/{asset_id}/reveal")
            assert r_rev.status_code == 501
            assert r_rev.json()["code"] == "unsupported_operation"
            _assert_no_local_paths(r_rev.text, [tmp_path, remote_cfg.data_dir, remote_cfg.assets_dir])
            assert client.post("/v1/assets/folder").status_code == 501
            assert remote_calls == []
    finally:
        remote_server.stop()


def test_model_folders_only_open_local_configured_categories(tmp_path):
    comfy = tmp_path / "comfy"
    loras = comfy / "models" / "loras"
    vae = tmp_path / "tela" / "vae"
    loras.mkdir(parents=True)
    vae.mkdir(parents=True)
    cfg = CoreConfig.resolve(data_dir=tmp_path / "data", engine_mode="mock",
                             comfyui_dir=comfy, tela_models_dir=vae.parent)
    calls = []
    for local in (False, True):
        server = CoreServer(cfg, token="folders", local_mode=local, reveal_fn=calls.append)
        url = server.start_background()
        try:
            with httpx.Client(base_url=url, headers={"Authorization": "Bearer folders"}, trust_env=False) as client:
                def reveal(category, engine="comfyui", **extra):
                    return client.post("/v1/models/folder", json={"category": category, "engine": engine, **extra})
                if not local:
                    assert reveal("loras").status_code == 501
                    assert calls == []
                    continue
                for category in ("..", "models/loras", "file://evil", r"\\server\loras", ["loras"]):
                    assert reveal(category).status_code == 400
                assert reveal("loras", path=str(tmp_path)).status_code == 400
                assert reveal("vae").status_code == 404
                assert reveal("loras").status_code == reveal("vae", "tela").status_code == 200
                assert calls == [loras, vae]
        finally:
            server.stop()
