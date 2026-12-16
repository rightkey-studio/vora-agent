"""SQLite metadata store and atomic asset storage for win-aigc core."""

from __future__ import annotations

import base64
import datetime
import hashlib
import json
import os
import pathlib
import shutil
import sqlite3
import struct
import threading
import time
import uuid
from typing import Any

from PIL import Image

from win_aigc.errors import CoreError
from win_aigc.gpu import retry_win_fs

SCHEMA_VERSION = 2
_UNSET: Any = object()

_FORMAT_TO_EXT = {
    "PNG": ".png",
    "JPEG": ".jpg",
    "WEBP": ".webp",
    "BMP": ".bmp",
}

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_requests (
    request_id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    created_at REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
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
    asset_id TEXT,
    queue_reason TEXT,
    error_code TEXT,
    error_detail TEXT,
    created_at REAL NOT NULL,
    started_at REAL,
    finished_at REAL,
    updated_at REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_batch ON jobs(batch_id);
CREATE INDEX IF NOT EXISTS idx_jobs_updated ON jobs(updated_at);

CREATE TABLE IF NOT EXISTS assets (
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

CREATE INDEX IF NOT EXISTS idx_assets_created ON assets(deleted_at, created_at DESC);
"""


def _sha256_file(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inspect_mp4_header(path: pathlib.Path) -> tuple[bool, int | None]:
    """Validate basic ISO BMFF structure (ftyp + moov) and extract mvhd duration_ms if present."""
    size = path.stat().st_size
    if size < 16:
        return False, None
    found_ftyp = False
    found_moov = False
    duration_ms: int | None = None
    with path.open("rb") as fh:
        pos = 0
        while pos + 8 <= size:
            fh.seek(pos)
            header = fh.read(8)
            if len(header) < 8:
                break
            box_size, box_type = struct.unpack(">I4s", header)
            header_len = 8
            if box_size == 1:
                ext = fh.read(8)
                if len(ext) < 8:
                    break
                box_size = struct.unpack(">Q", ext)[0]
                header_len = 16
            elif box_size == 0:
                box_size = size - pos
            if box_size < header_len or pos + box_size > size:
                break
            if box_type == b"ftyp":
                found_ftyp = True
            elif box_type == b"moov":
                found_moov = True
                moov_bytes = fh.read(min(box_size - header_len, 2 * 1024 * 1024))
                duration_ms = _extract_mvhd_duration_ms(moov_bytes)
            pos += box_size
    return (found_ftyp and found_moov), duration_ms


def _extract_mvhd_duration_ms(moov_bytes: bytes) -> int | None:
    pos = 0
    total = len(moov_bytes)
    while pos + 8 <= total:
        box_size, box_type = struct.unpack(">I4s", moov_bytes[pos : pos + 8])
        if box_size < 8 or pos + box_size > total:
            break
        if box_type == b"mvhd":
            payload = moov_bytes[pos + 8 : pos + box_size]
            if len(payload) >= 20:
                version = payload[0]
                if version == 0:
                    timescale, duration = struct.unpack(">II", payload[12:20])
                elif version == 1 and len(payload) >= 32:
                    timescale, duration = struct.unpack(">IQ", payload[20:32])
                else:
                    return None
                if timescale > 0:
                    return int(round(duration * 1000.0 / timescale))
            return None
        pos += box_size
    return None


def _generate_thumbnail(image_path: pathlib.Path, thumb_path: pathlib.Path, max_edge: int = 512) -> None:
    thumb_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_thumb = thumb_path.with_suffix(".tmp.webp")
    with Image.open(image_path) as im:
        rgb = im.convert("RGB")
        rgb.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
        rgb.save(tmp_thumb, format="WEBP", quality=84)
    retry_win_fs(lambda: os.replace(tmp_thumb, thumb_path))


def _encode_cursor(created_at: float, asset_id: str) -> str:
    raw = json.dumps({"t": created_at, "id": asset_id}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_cursor(cursor: str) -> tuple[float, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii"))
        obj = json.loads(raw.decode("utf-8"))
        created_at = float(obj["t"])
        asset_id = str(obj["id"])
        if not asset_id:
            raise ValueError("empty id")
        return created_at, asset_id
    except Exception as exc:
        raise CoreError("invalid_cursor", "分页游标格式无效", {"cursor": cursor}) from exc


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class CoreStore:
    """Thread-safe SQLite database and atomic asset file repository."""

    def __init__(self, db_path: pathlib.Path, assets_dir: pathlib.Path) -> None:
        self.db_path = db_path.resolve()
        self.assets_dir = assets_dir.resolve()
        self.temp_dir = self.assets_dir / ".tmp"
        self.thumbs_dir = self.assets_dir / "thumbs"
        self.trash_dir = self.assets_dir / "trash"

        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.assets_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir.mkdir(parents=True, exist_ok=True)
        self.thumbs_dir.mkdir(parents=True, exist_ok=True)
        self.trash_dir.mkdir(parents=True, exist_ok=True)

        self._lock = threading.RLock()
        self._last_ts = 0.0
        self._conn = sqlite3.connect(
            str(self.db_path),
            timeout=30.0,
            check_same_thread=False,
        )
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA busy_timeout=30000")
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._init_schema()
        self.cleanup_temp_files()

    def _next_ts(self) -> float:
        now = time.time()
        if now <= self._last_ts:
            now = self._last_ts + 0.000001
        self._last_ts = now
        return now

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            row = cur.execute("PRAGMA user_version").fetchone()
            current_version = int(row[0]) if row else 0
            if current_version > SCHEMA_VERSION:
                raise CoreError(
                    "db_version_unsupported",
                    f"数据库版本（v{current_version}）高于当前核心支持的版本（v{SCHEMA_VERSION}）",
                    {"current_version": current_version, "supported_version": SCHEMA_VERSION},
                )
            if 0 < current_version < SCHEMA_VERSION and self.db_path.is_file():
                backup_path = self.db_path.with_name(f"{self.db_path.name}.v{current_version}.bak")
                bconn = sqlite3.connect(str(backup_path))
                try:
                    self._conn.backup(bconn)
                finally:
                    bconn.close()

            cur.executescript(_SCHEMA_SQL)
            # Upgrade existing v1 `jobs` tables that predate `asset_id` / `queue_reason`.
            cols = {str(r[1]) for r in cur.execute("PRAGMA table_info(jobs)").fetchall()}
            if "asset_id" not in cols:
                cur.execute("ALTER TABLE jobs ADD COLUMN asset_id TEXT")
            if "queue_reason" not in cols:
                cur.execute("ALTER TABLE jobs ADD COLUMN queue_reason TEXT")
            cur.execute("CREATE INDEX IF NOT EXISTS idx_jobs_updated ON jobs(updated_at)")
            cur.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
            self._conn.commit()

    def cleanup_temp_files(self) -> int:
        """Remove stale temporary files inside the assets temp directory."""
        removed = 0
        if not self.temp_dir.is_dir():
            return 0
        for child in self.temp_dir.iterdir():
            try:
                if child.is_file() or child.is_symlink():
                    retry_win_fs(child.unlink)
                    removed += 1
            except OSError:
                pass
        return removed

    def get_meta(self, key: str, default: str | None = None) -> str | None:
        with self._lock:
            row = self._conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
            return str(row["value"]) if row else default

    def set_meta(self, key: str, value: str) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO meta (key, value) VALUES (?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, value),
            )
            self._conn.commit()

    def delete_meta(self, key: str) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM meta WHERE key = ?", (key,))
            self._conn.commit()

    @staticmethod
    def _row_to_job(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "request_id": row["request_id"],
            "batch_id": row["batch_id"],
            "kind": row["kind"],
            "engine": row["engine"],
            "workflow_id": row["workflow_id"],
            "params": json.loads(row["params"]),
            "input_asset_id": row["input_asset_id"],
            "source": json.loads(row["source"]) if row["source"] else None,
            "status": row["status"],
            "progress": row["progress"],
            "engine_ref": row["engine_ref"],
            "asset_id": row["asset_id"],
            "queue_reason": row["queue_reason"],
            "error_code": row["error_code"],
            "error_detail": row["error_detail"],
            "created_at": row["created_at"],
            "started_at": row["started_at"],
            "finished_at": row["finished_at"],
            "updated_at": row["updated_at"],
        }

    def create_job(
        self,
        *,
        job_id: str | None = None,
        request_id: str | None = None,
        batch_id: str | None = None,
        kind: str,
        engine: str,
        workflow_id: str,
        params: dict[str, Any],
        input_asset_id: str | None = None,
        source: dict[str, Any] | None = None,
        status: str = "queued",
    ) -> dict[str, Any]:
        with self._lock:
            now = self._next_ts()
            jid = job_id or f"job_{uuid.uuid4().hex[:12]}"
            req_id = request_id or f"req_{uuid.uuid4().hex[:12]}"
            bid = batch_id or f"bat_{uuid.uuid4().hex[:10]}"
            with self._conn:
                self._conn.execute(
                    """
                    INSERT INTO jobs (
                        id, request_id, batch_id, kind, engine, workflow_id, params,
                        input_asset_id, source, status, progress, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
                    """,
                    (
                        jid,
                        req_id,
                        bid,
                        kind,
                        engine,
                        workflow_id,
                        json.dumps(params, ensure_ascii=False),
                        input_asset_id,
                        json.dumps(source, ensure_ascii=False) if source is not None else None,
                        status,
                        now,
                        now,
                    ),
                )
            job = self.get_job(jid)
            assert job is not None
            return job

    def find_jobs_by_request_id(self, request_id: str) -> tuple[str, list[dict[str, Any]]] | None:
        """Look up an already-recorded submission by its idempotency request_id."""
        with self._lock:
            req_row = self._conn.execute(
                "SELECT batch_id FROM job_requests WHERE request_id = ?",
                (request_id,),
            ).fetchone()
            if req_row is not None:
                batch_id = str(req_row["batch_id"])
                rows = self._conn.execute(
                    "SELECT * FROM jobs WHERE batch_id = ? ORDER BY created_at ASC, rowid ASC",
                    (batch_id,),
                ).fetchall()
                return batch_id, [self._row_to_job(r) for r in rows]

            job_row = self._conn.execute(
                "SELECT * FROM jobs WHERE request_id = ?",
                (request_id,),
            ).fetchone()
            if job_row is not None:
                job = self._row_to_job(job_row)
                return str(job["batch_id"]), [job]
            return None

    def create_job_batch(
        self,
        *,
        request_id: str,
        batch_id: str | None = None,
        items: list[dict[str, Any]],
    ) -> tuple[str, list[dict[str, Any]], bool]:
        """Atomically enqueue 1..N jobs under one idempotent request_id.

        Returns `(batch_id, jobs, deduplicated)`. If `request_id` was previously
        accepted, returns the original batch without inserting duplicates.
        """
        with self._lock:
            existing = self.find_jobs_by_request_id(request_id)
            if existing is not None:
                return existing[0], existing[1], True

            bid = batch_id or f"bat_{uuid.uuid4().hex[:10]}"
            created_ids: list[str] = []
            with self._conn:
                req_ts = self._next_ts()
                self._conn.execute(
                    "INSERT INTO job_requests (request_id, batch_id, created_at) VALUES (?, ?, ?)",
                    (request_id, bid, req_ts),
                )
                for idx, item in enumerate(items):
                    now = self._next_ts()
                    jid = str(item.get("job_id") or f"job_{uuid.uuid4().hex[:12]}")
                    item_req_id = request_id if len(items) == 1 else f"{request_id}#{idx}"
                    self._conn.execute(
                        """
                        INSERT INTO jobs (
                            id, request_id, batch_id, kind, engine, workflow_id, params,
                            input_asset_id, source, status, progress, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?)
                        """,
                        (
                            jid,
                            item_req_id,
                            bid,
                            str(item["kind"]),
                            str(item["engine"]),
                            str(item["workflow_id"]),
                            json.dumps(item["params"], ensure_ascii=False),
                            item.get("input_asset_id"),
                            json.dumps(item["source"], ensure_ascii=False)
                            if item.get("source") is not None
                            else None,
                            now,
                            now,
                        ),
                    )
                    created_ids.append(jid)
            jobs = [j for jid in created_ids if (j := self.get_job(jid)) is not None]
            return bid, jobs, False

    def update_job(
        self,
        job_id: str,
        *,
        status: str | None = None,
        progress: int | None = None,
        engine_ref: Any = _UNSET,
        asset_id: Any = _UNSET,
        queue_reason: Any = _UNSET,
        params: dict[str, Any] | None = None,
        error_code: Any = _UNSET,
        error_detail: Any = _UNSET,
        started_at: Any = _UNSET,
        finished_at: Any = _UNSET,
    ) -> None:
        with self._lock:
            fields: list[str] = ["updated_at = ?"]
            values: list[Any] = [self._next_ts()]
            if status is not None:
                fields.append("status = ?")
                values.append(status)
            if progress is not None:
                fields.append("progress = ?")
                values.append(int(progress))
            if engine_ref is not _UNSET:
                fields.append("engine_ref = ?")
                values.append(engine_ref)
            if asset_id is not _UNSET:
                fields.append("asset_id = ?")
                values.append(asset_id)
            if queue_reason is not _UNSET:
                fields.append("queue_reason = ?")
                values.append(queue_reason)
            if params is not None:
                fields.append("params = ?")
                values.append(json.dumps(params, ensure_ascii=False))
            if error_code is not _UNSET:
                fields.append("error_code = ?")
                values.append(error_code)
            if error_detail is not _UNSET:
                fields.append("error_detail = ?")
                values.append(error_detail)
            if started_at is not _UNSET:
                fields.append("started_at = ?")
                values.append(started_at)
            if finished_at is not _UNSET:
                fields.append("finished_at = ?")
                values.append(finished_at)
            values.append(job_id)
            self._conn.execute(f"UPDATE jobs SET {', '.join(fields)} WHERE id = ?", values)
            self._conn.commit()

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if not row:
                return None
            return self._row_to_job(row)

    def get_next_queued_job(self) -> dict[str, Any] | None:
        """Return the oldest queued job in strict FIFO order."""
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC, rowid ASC LIMIT 1"
            ).fetchone()
            return self._row_to_job(row) if row else None

    def list_jobs_by_status(self, status: str) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM jobs WHERE status = ? ORDER BY created_at ASC, rowid ASC",
                (status,),
            ).fetchall()
            return [self._row_to_job(r) for r in rows]

    def list_jobs(
        self,
        *,
        since: float | None = None,
        statuses: list[str] | None = None,
        batch_id: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        with self._lock:
            clauses: list[str] = []
            args: list[Any] = []
            if since is not None:
                clauses.append("updated_at > ?")
                args.append(float(since))
            if statuses:
                placeholders = ", ".join("?" for _ in statuses)
                clauses.append(f"status IN ({placeholders})")
                args.extend(statuses)
            if batch_id:
                clauses.append("batch_id = ?")
                args.append(batch_id)
            where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            clamped = max(1, min(500, int(limit)))
            args.append(clamped)
            rows = self._conn.execute(
                f"SELECT * FROM jobs {where} ORDER BY created_at DESC, rowid DESC LIMIT ?",
                args,
            ).fetchall()
            return [self._row_to_job(r) for r in rows]

    def count_jobs_by_status(self) -> dict[str, int]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT status, COUNT(*) AS cnt FROM jobs GROUP BY status"
            ).fetchall()
            return {str(r["status"]): int(r["cnt"]) for r in rows}

    def ingest_asset(
        self,
        source_path: pathlib.Path,
        *,
        kind: str,
        origin: str = "generated",
        job_id: str | None = None,
        move_source: bool = True,
        fallback_width: int = 0,
        fallback_height: int = 0,
        fallback_duration_ms: int | None = None,
        thumb_source_path: pathlib.Path | None = None,
        complete_job: bool = False,
    ) -> dict[str, Any]:
        """Validate a media file, move it into assets/YYYY/MM/, and commit DB row atomically."""
        src = source_path.resolve()
        if not src.is_file():
            raise CoreError("output_missing", f"待入库文件不存在：{src.name}", {"path": str(src)})

        ext = src.suffix.lower()
        if not ext:
            ext = ".png" if kind == "image" else ".mp4"

        asset_id = f"ast_{uuid.uuid4().hex[:12]}"
        # Stage inside assets/.tmp so final os.replace never crosses drive letters on Windows.
        staged_path = self.temp_dir / f"{asset_id}{ext}"
        if move_source and src.parent == self.temp_dir:
            staged_path = src
        else:
            shutil.copy2(src, staged_path)
            if move_source:
                try:
                    retry_win_fs(src.unlink)
                except OSError:
                    pass

        width = fallback_width
        height = fallback_height
        duration_ms = fallback_duration_ms
        thumb_rel: str | None = None

        try:
            if kind == "image":
                with Image.open(staged_path) as im:
                    im.verify()
                with Image.open(staged_path) as im:
                    width, height = im.size
                thumb_file = self.thumbs_dir / f"{asset_id}.webp"
                _generate_thumbnail(staged_path, thumb_file)
                thumb_rel = thumb_file.relative_to(self.assets_dir).as_posix()
            elif kind == "video":
                valid_mp4, parsed_ms = inspect_mp4_header(staged_path)
                if not valid_mp4:
                    raise CoreError(
                        "corrupt_output",
                        "生成的视频文件校验失败，已拦截入库",
                        {"file": staged_path.name},
                    )
                if duration_ms is None:
                    duration_ms = parsed_ms
                if thumb_source_path is not None and thumb_source_path.is_file():
                    thumb_file = self.thumbs_dir / f"{asset_id}.webp"
                    _generate_thumbnail(thumb_source_path, thumb_file)
                    thumb_rel = thumb_file.relative_to(self.assets_dir).as_posix()
            else:
                raise CoreError("invalid_params", f"不支持的成品类型：{kind}")

            sha256 = _sha256_file(staged_path)
            with self._lock:
                now = self._next_ts()
                dt = datetime.datetime.fromtimestamp(now)
                rel_dir = pathlib.Path(f"{dt.year:04d}") / f"{dt.month:02d}"
                target_dir = self.assets_dir / rel_dir
                target_dir.mkdir(parents=True, exist_ok=True)
                final_path = target_dir / f"{asset_id}{ext}"
                retry_win_fs(lambda: os.replace(staged_path, final_path))
                rel_path = final_path.relative_to(self.assets_dir).as_posix()

                with self._conn:
                    self._conn.execute(
                        """
                        INSERT INTO assets (
                            id, job_id, kind, origin, path, sha256, width, height,
                            duration_ms, thumb_path, created_at, deleted_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
                        """,
                        (
                            asset_id,
                            job_id,
                            kind,
                            origin,
                            rel_path,
                            sha256,
                            int(width),
                            int(height),
                            duration_ms,
                            thumb_rel,
                            now,
                        ),
                    )
                    if complete_job and job_id is not None:
                        self._conn.execute(
                            """
                            UPDATE jobs
                            SET status = 'succeeded',
                                progress = 100,
                                asset_id = ?,
                                queue_reason = NULL,
                                error_code = NULL,
                                error_detail = NULL,
                                finished_at = ?,
                                updated_at = ?
                            WHERE id = ?
                            """,
                            (asset_id, now, now, job_id),
                        )
        except CoreError:
            if staged_path.exists():
                try:
                    retry_win_fs(staged_path.unlink)
                except OSError:
                    pass
            raise
        except Exception as exc:
            if staged_path.exists():
                try:
                    retry_win_fs(staged_path.unlink)
                except OSError:
                    pass
            raise CoreError(
                "corrupt_output",
                "成品文件损坏或无法打开，已拦截入库",
                {"error": str(exc)},
            ) from exc

        asset = self.get_asset(asset_id)
        assert asset is not None
        return asset

    def ingest_image_bytes(
        self,
        data: bytes,
        *,
        origin: str = "imported",
    ) -> dict[str, Any]:
        """Validate uploaded image bytes and store them as an imported asset."""
        if not data:
            raise CoreError("invalid_params", "上传的图片内容为空")
        probe_path = self.temp_dir / f".upload_{uuid.uuid4().hex[:12]}.bin"
        probe_path.write_bytes(data)
        try:
            with Image.open(probe_path) as im:
                fmt = (im.format or "").upper()
                im.verify()
        except Exception as exc:
            try:
                retry_win_fs(probe_path.unlink)
            except OSError:
                pass
            raise CoreError(
                "corrupt_output",
                "上传的文件不是有效的图片格式（支持 PNG / JPEG / WebP）",
                {"error": str(exc)},
            ) from exc

        ext = _FORMAT_TO_EXT.get(fmt, ".png")
        staged = self.temp_dir / f".import_{uuid.uuid4().hex[:12]}{ext}"
        retry_win_fs(lambda: os.replace(probe_path, staged))
        return self.ingest_asset(staged, kind="image", origin=origin, move_source=True)

    @staticmethod
    def _row_to_asset(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "job_id": row["job_id"],
            "kind": row["kind"],
            "origin": row["origin"],
            "path": row["path"],
            "sha256": row["sha256"],
            "width": row["width"],
            "height": row["height"],
            "duration_ms": row["duration_ms"],
            "thumb_path": row["thumb_path"],
            "created_at": row["created_at"],
            "deleted_at": row["deleted_at"],
        }

    def get_asset(self, asset_id: str, *, include_deleted: bool = False) -> dict[str, Any] | None:
        with self._lock:
            query = "SELECT * FROM assets WHERE id = ?"
            if not include_deleted:
                query += " AND deleted_at IS NULL"
            row = self._conn.execute(query, (asset_id,)).fetchone()
            if not row:
                return None
            return self._row_to_asset(row)

    def list_assets(
        self,
        *,
        kind: str | None = None,
        query: str | None = None,
        created_after: float | None = None,
        created_before: float | None = None,
        deleted: str = "exclude",
        cursor: str | None = None,
        limit: int = 40,
    ) -> dict[str, Any]:
        """List assets with stable keyset cursor pagination and optional filters."""
        with self._lock:
            clauses: list[str] = []
            args: list[Any] = []
            if deleted == "exclude":
                clauses.append("a.deleted_at IS NULL")
            elif deleted == "only":
                clauses.append("a.deleted_at IS NOT NULL")
            elif deleted != "include":
                raise CoreError("invalid_params", f"无效的 deleted 筛选值：{deleted}")

            if kind is not None:
                if kind not in ("image", "video"):
                    raise CoreError("invalid_params", f"无效的成品类型：{kind}")
                clauses.append("a.kind = ?")
                args.append(kind)
            if created_after is not None:
                clauses.append("a.created_at >= ?")
                args.append(float(created_after))
            if created_before is not None:
                clauses.append("a.created_at <= ?")
                args.append(float(created_before))
            if query is not None and query.strip():
                escaped = f"%{_escape_like(query.strip())}%"
                clauses.append("(j.params LIKE ? ESCAPE '\\' OR j.workflow_id LIKE ? ESCAPE '\\')")
                args.extend([escaped, escaped])
            if cursor:
                c_ts, c_id = _decode_cursor(cursor)
                clauses.append("(a.created_at < ? OR (a.created_at = ? AND a.id < ?))")
                args.extend([c_ts, c_ts, c_id])

            where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            clamped = max(1, min(200, int(limit)))
            args.append(clamped + 1)
            rows = self._conn.execute(
                f"""
                SELECT a.*, j.params AS job_params, j.workflow_id AS job_workflow_id,
                       j.engine AS job_engine, j.input_asset_id AS job_input_asset_id,
                       j.source AS job_source
                FROM assets a
                LEFT JOIN jobs j ON a.job_id = j.id
                {where}
                ORDER BY a.created_at DESC, a.id DESC
                LIMIT ?
                """,
                args,
            ).fetchall()

            has_more = len(rows) > clamped
            page_rows = rows[:clamped]
            items: list[dict[str, Any]] = []
            for row in page_rows:
                asset = self._row_to_asset(row)
                if row["job_params"]:
                    jparams = json.loads(row["job_params"])
                    asset["prompt"] = str(jparams.get("prompt", ""))
                    asset["workflow_id"] = row["job_workflow_id"]
                    asset["engine"] = row["job_engine"]
                    asset["input_asset_id"] = row["job_input_asset_id"]
                    asset["source"] = json.loads(row["job_source"]) if row["job_source"] else None
                else:
                    asset["prompt"] = ""
                    asset["workflow_id"] = None
                    asset["engine"] = None
                    asset["input_asset_id"] = None
                    asset["source"] = None
                items.append(asset)

            next_cursor = (
                _encode_cursor(float(page_rows[-1]["created_at"]), str(page_rows[-1]["id"]))
                if has_more and page_rows
                else None
            )
            return {"items": items, "next_cursor": next_cursor}

    def _safe_under(self, base_dir: pathlib.Path, rel_posix: str) -> pathlib.Path:
        full = (base_dir / pathlib.Path(rel_posix)).resolve()
        try:
            full.relative_to(base_dir)
        except ValueError as exc:
            raise CoreError("invalid_asset_path", "成品路径超出成品目录范围") from exc
        return full

    def resolve_asset_path(self, asset: dict[str, Any]) -> pathlib.Path:
        """Resolve an asset's relative path inside assets_dir, rejecting path escape."""
        base = self.trash_dir if asset.get("deleted_at") is not None else self.assets_dir
        full = self._safe_under(base, str(asset["path"]))
        if not full.is_file():
            raise CoreError(
                "asset_file_missing",
                f"成品文件已不存在：{asset['id']}",
                {"asset_id": asset["id"]},
            )
        return full

    def resolve_asset_thumb_path(self, asset: dict[str, Any]) -> pathlib.Path | None:
        """Resolve an asset's thumbnail path inside assets_dir if available."""
        thumb_rel = asset.get("thumb_path")
        if not thumb_rel:
            return None
        base = self.trash_dir if asset.get("deleted_at") is not None else self.assets_dir
        full = self._safe_under(base, str(thumb_rel))
        if not full.is_file():
            return None
        return full

    def delete_asset(self, asset_id: str) -> dict[str, Any]:
        """Soft-delete an asset by moving its file and thumbnail into assets/trash/."""
        with self._lock:
            asset = self.get_asset(asset_id, include_deleted=True)
            if asset is None:
                raise CoreError("asset_not_found", f"找不到成品：{asset_id}", {"asset_id": asset_id})
            if asset["deleted_at"] is not None:
                return asset

            src = self._safe_under(self.assets_dir, str(asset["path"]))
            dst = self._safe_under(self.trash_dir, str(asset["path"]))
            if src.is_file():
                dst.parent.mkdir(parents=True, exist_ok=True)
                retry_win_fs(lambda: os.replace(src, dst))

            thumb_rel = asset.get("thumb_path")
            if thumb_rel:
                tsrc = self._safe_under(self.assets_dir, str(thumb_rel))
                tdst = self._safe_under(self.trash_dir, str(thumb_rel))
                if tsrc.is_file():
                    tdst.parent.mkdir(parents=True, exist_ok=True)
                    retry_win_fs(lambda: os.replace(tsrc, tdst))

            now = self._next_ts()
            with self._conn:
                self._conn.execute(
                    "UPDATE assets SET deleted_at = ? WHERE id = ?",
                    (now, asset_id),
                )
            updated = self.get_asset(asset_id, include_deleted=True)
            assert updated is not None
            return updated

    def restore_asset(self, asset_id: str) -> dict[str, Any]:
        """Restore a soft-deleted asset from assets/trash/ back to its original path."""
        with self._lock:
            asset = self.get_asset(asset_id, include_deleted=True)
            if asset is None:
                raise CoreError("asset_not_found", f"找不到成品：{asset_id}", {"asset_id": asset_id})
            if asset["deleted_at"] is None:
                return asset

            src = self._safe_under(self.trash_dir, str(asset["path"]))
            dst = self._safe_under(self.assets_dir, str(asset["path"]))
            if not src.is_file():
                raise CoreError(
                    "asset_file_missing",
                    f"回收站中已找不到成品文件，无法恢复：{asset_id}",
                    {"asset_id": asset_id},
                )
            dst.parent.mkdir(parents=True, exist_ok=True)
            retry_win_fs(lambda: os.replace(src, dst))

            thumb_rel = asset.get("thumb_path")
            if thumb_rel:
                tsrc = self._safe_under(self.trash_dir, str(thumb_rel))
                tdst = self._safe_under(self.assets_dir, str(thumb_rel))
                if tsrc.is_file():
                    tdst.parent.mkdir(parents=True, exist_ok=True)
                    retry_win_fs(lambda: os.replace(tsrc, tdst))

            with self._conn:
                self._conn.execute(
                    "UPDATE assets SET deleted_at = NULL WHERE id = ?",
                    (asset_id,),
                )
            updated = self.get_asset(asset_id, include_deleted=False)
            assert updated is not None
            return updated
