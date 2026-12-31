"""Loopback HTTP API server, token authentication, exclusive data-dir lock, and Range streaming."""

from __future__ import annotations

import ctypes
import email.parser
import email.policy
import hmac
import http.server
import io
import json
import os
import pathlib
import re
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
from typing import Any, Callable

from win_aigc.config import CoreConfig
from win_aigc.doctor import run_doctor
from win_aigc.engines.base import Engine, EngineProbe
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.tela import TelaEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, query_gpu
from win_aigc.imports import WorkflowImports
from win_aigc.loras import LoraLibrary
from win_aigc.queue import JobQueue
from win_aigc.runner import build_engines
from win_aigc.store import CoreStore
from win_aigc.workflows.parameters import check, safe_key

API_VERSION = "v1"
MAX_JSON_BYTES = 2 * 1024 * 1024
MAX_IMPORT_BYTES = 50 * 1024 * 1024
STREAM_CHUNK_BYTES = 64 * 1024

_MEDIA_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".bmp": "image/bmp",
    ".mp4": "video/mp4",
}

_WIN_ABS_PATH_RE = re.compile(r"(?<![A-Za-z0-9_])[A-Za-z]:(?:\\|/(?!/))[^\s\"'<>|;；,，）)\]]*")
_UNC_PATH_RE = re.compile(r"\\\\[^\s\"'<>|;；,，）)\]]+")
_POSIX_ABS_PATH_RE = re.compile(
    r"(?<![A-Za-z0-9_.:/-])/(?:Users|home|tmp|var|private|opt|etc|mnt|Volumes)/[^\s\"'<>|;；,，）)\]]+"
)
_REDACTED_DETAIL_KEYS = frozenset(
    {
        "path",
        "models_dir",
        "dir",
        "tela_bin",
        "executable",
        "command",
        "input_image_path",
        "file",
        "doctor",
    }
)

_ERROR_STATUS_MAP = {
    "unauthorized": 401,
    "invalid_params": 400,
    "invalid_cursor": 400,
    "unsupported_kind": 400,
    "corrupt_output": 400,
    "lora_unsupported": 400,
    "invalid_workflow": 400,
    "invalid_asset_path": 400,
    "not_found": 404,
    "job_not_found": 404,
    "asset_not_found": 404,
    "engine_not_found": 404,
    "workflow_not_found": 404,
    "thumb_not_found": 404,
    "asset_file_missing": 404,
    "output_missing": 404,
    "method_not_allowed": 405,
    "engine_busy": 409,
    "job_not_cancelable": 409,
    "already_running": 409,
    "comfyui_busy_external": 409,
    "engine_busy_external": 409,
    "payload_too_large": 413,
    "range_not_satisfiable": 416,
    "model_missing": 422,
    "node_missing": 422,
    "ffmpeg_missing": 422,
    "comfyui_unreachable": 503,
    "tela_not_found": 503,
    "gpu_unavailable": 503,
    "gpu_probe_failed": 503,
    "insufficient_vram": 503,
    "vram_too_small": 503,
    "unsupported_platform": 503,
    "unsupported_operation": 501,
    "reveal_failed": 500,
}

_RANGE_RE = re.compile(r"^bytes=(?:(\d+)-(\d*)|-(\d+))$")
_JOB_ID_RE = re.compile(r"^/v1/jobs/([^/]+)$")
_JOB_ACTION_RE = re.compile(r"^/v1/jobs/([^/]+)/(cancel|retry)$")
_ENGINE_RELEASE_RE = re.compile(r"^/v1/engines/([^/]+)/release$")
_ASSET_ID_RE = re.compile(r"^/v1/assets/([^/]+)$")
_ASSET_ACTION_RE = re.compile(r"^/v1/assets/([^/]+)/(delete|restore|reveal|file|thumb)$")


def _default_reveal_in_file_manager(file_path: pathlib.Path) -> None:
    """Open the assets folder or select an asset file in the local OS file manager (Windows Explorer / Finder / xdg-open)."""
    resolved = file_path.resolve()
    try:
        if sys.platform == "win32":
            subprocess.Popen(["explorer.exe", *([] if resolved.is_dir() else ["/select,"]), str(resolved)])
        elif sys.platform == "darwin":
            subprocess.Popen(["open", *([] if resolved.is_dir() else ["-R"]), str(resolved)])
        else:
            subprocess.Popen(["xdg-open", str(resolved if resolved.is_dir() else resolved.parent)])
    except OSError as exc:
        raise CoreError("reveal_failed", "无法打开文件管理器显示成品位置") from exc


def _redact_path_strings(value: str) -> str:
    """Replace any host absolute filesystem paths while keeping HTTP URLs and relative folders."""
    out = _WIN_ABS_PATH_RE.sub("<local-path>", value)
    out = _UNC_PATH_RE.sub("<local-path>", out)
    out = _POSIX_ABS_PATH_RE.sub("<local-path>", out)
    return out


def _strip_paths(obj: Any, *, details: bool = True) -> Any:
    if isinstance(obj, str):
        return _redact_path_strings(obj)
    if isinstance(obj, list):
        return [_strip_paths(item, details=details) for item in obj]
    if isinstance(obj, dict):
        cleaned: dict[str, Any] = {}
        for key, val in obj.items():
            if details and key in _REDACTED_DETAIL_KEYS:
                continue
            cleaned[key] = _strip_paths(val, details=details)
        return cleaned
    return obj


def _serialize_error(err: CoreError) -> dict[str, Any]:
    return {
        "code": err.code,
        "message": _redact_path_strings(err.message),
        "details": _strip_paths(err.details),
    }


def _serialize_probe(probe: EngineProbe) -> dict[str, Any]:
    addr = probe.address
    if addr and not (
        addr.startswith("http://") or addr.startswith("https://") or addr == "in-process"
    ):
        addr = "local"
    return {
        "engine_id": probe.engine_id,
        "available": probe.available,
        "version": probe.version,
        "address": addr,
        "reason_code": probe.reason_code,
        "message": _redact_path_strings(probe.message),
        "details": _strip_paths(probe.details),
    }


def _serialize_doctor(report: dict[str, Any]) -> dict[str, Any]:
    return _strip_paths(report)


def _serialize_job(job: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": job["id"],
        "request_id": job["request_id"],
        "batch_id": job["batch_id"],
        "kind": job["kind"],
        "engine": job["engine"],
        "workflow_id": job["workflow_id"],
        "params": _strip_paths(job["params"], details=False),
        "inputs": job["inputs"],
        "prompt": _redact_path_strings(job["prompt"]),
        "workflow": _strip_paths(job["workflow"], details=False),
        "workflow_hash": job["workflow_hash"],
        "engine_version": job["engine_version"],
        "source": _strip_paths(job["source"]),
        "status": job["status"],
        "progress": job["progress"],
        "engine_ref": job["engine_ref"],
        "asset_id": job["asset_id"],
        "queue_reason": _redact_path_strings(job["queue_reason"])
        if job.get("queue_reason")
        else None,
        "error_code": job["error_code"],
        "error_detail": _redact_path_strings(job["error_detail"])
        if job.get("error_detail")
        else None,
        "created_at": job["created_at"],
        "started_at": job["started_at"],
        "finished_at": job["finished_at"],
        "updated_at": job["updated_at"],
    }


def _serialize_asset(asset: dict[str, Any]) -> dict[str, Any]:
    """Serialize an asset strictly by ID and metadata, never exposing filesystem paths."""
    out: dict[str, Any] = {
        "id": asset["id"],
        "job_id": asset["job_id"],
        "kind": asset["kind"],
        "origin": asset["origin"],
        "sha256": asset["sha256"],
        "width": asset["width"],
        "height": asset["height"],
        "duration_ms": asset["duration_ms"],
        "has_thumb": bool(asset.get("thumb_path")),
        "created_at": asset["created_at"],
        "deleted_at": asset["deleted_at"],
    }
    for opt_key in ("prompt", "workflow_id", "engine", "inputs", "params", "source", "workflow", "workflow_hash", "batch_id", "started_at", "finished_at"):
        if opt_key in asset:
            out[opt_key] = _strip_paths(asset[opt_key], details=False)
    return out


class DataDirLock:
    """Non-blocking exclusive lock on a data directory so only one core runs at a time."""

    def __init__(self, data_dir: pathlib.Path) -> None:
        self.data_dir = data_dir.resolve()
        self.lock_path = self.data_dir / ".win-aigc.lock"
        self._win_handle: int | None = None
        self._posix_fd: int | None = None

    def acquire(self) -> None:
        """Acquire exclusive ownership immediately or fail with `already_running`."""
        self.data_dir.mkdir(parents=True, exist_ok=True)
        if sys.platform == "win32":
            self._acquire_windows()
        else:
            self._acquire_posix()

    def _acquire_windows(self) -> None:
        import ctypes.wintypes as wt

        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateFileW.argtypes = [
            wt.LPCWSTR,
            wt.DWORD,
            wt.DWORD,
            ctypes.c_void_p,
            wt.DWORD,
            wt.DWORD,
            wt.HANDLE,
        ]
        kernel32.CreateFileW.restype = wt.HANDLE
        kernel32.CloseHandle.argtypes = [wt.HANDLE]
        kernel32.CloseHandle.restype = wt.BOOL

        generic_rw = 0x80000000 | 0x40000000
        open_always = 4
        file_attr_normal = 0x80
        invalid_handle = ctypes.c_void_p(-1).value

        # dwShareMode=0 enforces kernel-level exclusive access; the OS releases it automatically on crash.
        handle = kernel32.CreateFileW(
            str(self.lock_path),
            generic_rw,
            0,
            None,
            open_always,
            file_attr_normal,
            None,
        )
        if handle == invalid_handle or handle is None:
            err = ctypes.get_last_error()
            if err in (32, 33):  # ERROR_SHARING_VIOLATION / ERROR_LOCK_VIOLATION
                raise CoreError("already_running", "本地生成已在另一个窗口运行")
            raise CoreError(
                "lock_failed",
                f"无法锁定数据目录（系统错误码 {err}）",
                {"winerror": err},
            )
        self._win_handle = int(handle)

    def _acquire_posix(self) -> None:
        import fcntl

        fd = os.open(str(self.lock_path), os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            os.close(fd)
            raise CoreError("already_running", "本地生成已在另一个窗口运行") from exc
        self._posix_fd = fd

    def release(self) -> None:
        if sys.platform == "win32" and self._win_handle is not None:
            import ctypes.wintypes as wt

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel32.CloseHandle.argtypes = [wt.HANDLE]
            kernel32.CloseHandle.restype = wt.BOOL
            kernel32.CloseHandle(self._win_handle)
            self._win_handle = None
        if self._posix_fd is not None:
            try:
                import fcntl

                fcntl.flock(self._posix_fd, fcntl.LOCK_UN)
            except OSError:
                pass
            try:
                os.close(self._posix_fd)
            except OSError:
                pass
            self._posix_fd = None


def _parse_byte_range(header: str, total_size: int) -> tuple[int, int]:
    """Parse an HTTP `Range: bytes=...` header into inclusive `(start, end)` offsets."""
    if total_size <= 0:
        raise CoreError("range_not_satisfiable", "请求的分段范围超出文件大小")
    match = _RANGE_RE.match(header.strip())
    if not match:
        raise CoreError("range_not_satisfiable", "不支持的 Range 请求格式")

    start_s, end_s, suffix_s = match.groups()
    if suffix_s is not None:
        suffix_len = int(suffix_s)
        if suffix_len <= 0:
            raise CoreError("range_not_satisfiable", "请求的分段长度无效")
        start = max(0, total_size - suffix_len)
        end = total_size - 1
        return start, end

    start = int(start_s)
    end = int(end_s) if end_s else (total_size - 1)
    if start >= total_size or end < start:
        raise CoreError("range_not_satisfiable", "请求的分段范围超出文件大小")
    return start, min(end, total_size - 1)


def _extract_multipart_file_bytes(content_type: str, body: bytes) -> bytes:
    """Extract the uploaded file payload from a multipart/form-data body using stdlib email parser."""
    raw_msg = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1") + body
    msg = email.parser.BytesParser(policy=email.policy.default).parsebytes(raw_msg)
    if not msg.is_multipart():
        raise CoreError("invalid_params", "multipart 上传格式无效")
    for part in msg.iter_parts():
        disposition = part.get_content_disposition()
        if disposition == "form-data":
            name = part.get_param("name", header="content-disposition")
            filename = part.get_filename()
            if name == "file" or filename:
                payload = part.get_payload(decode=True)
                if isinstance(payload, bytes) and payload:
                    return payload
    raise CoreError("invalid_params", "multipart 表单中未找到上传的图片文件")


class _ThreadedLoopbackHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 64


class CoreServer:
    """Persistent win-aigc loopback HTTP service owning lock, store, queue, and HTTP routes."""

    def __init__(
        self,
        config: CoreConfig,
        *,
        token: str,
        host: str = "127.0.0.1",
        port: int = 0,
        store: CoreStore | None = None,
        engines: dict[str, Engine] | None = None,
        queue: JobQueue | None = None,
        gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
        acquire_lock: bool = True,
        poll_interval_s: float = 0.5,
        vram_retry_interval_s: float = 3.0,
        external_retry_interval_s: float = 2.0,
        local_mode: bool = True,
        reveal_fn: Callable[[pathlib.Path], None] | None = None,
    ) -> None:
        if not token or not token.strip():
            raise CoreError("invalid_params", "启动核心服务必须提供非空的访问令牌")
        self.config = config
        self.token = token.strip()
        self.host = host
        self._requested_port = int(port)
        self._gpu_query_fn = gpu_query_fn
        self._acquire_lock = acquire_lock
        self._poll_interval_s = poll_interval_s
        self._vram_retry_interval_s = vram_retry_interval_s
        self._external_retry_interval_s = external_retry_interval_s
        self._local_mode = bool(local_mode)
        self._reveal_fn = reveal_fn or _default_reveal_in_file_manager

        self._lock: DataDirLock | None = None
        self._owns_store = store is None
        self.store: CoreStore | None = store
        self.engines: dict[str, Engine] | None = engines
        self.queue: JobQueue | None = queue
        self.loras: LoraLibrary | None = None
        self._httpd: _ThreadedLoopbackHTTPServer | None = None
        self._stopped = threading.Event()
        self._stop_lock = threading.Lock()

    @property
    def port(self) -> int:
        if self._httpd is None:
            raise RuntimeError("CoreServer is not started")
        return int(self._httpd.server_port)

    @property
    def url(self) -> str:
        return f"http://{self.host}:{self.port}"

    def start(self) -> str:
        """Acquire exclusive lock, initialize store & queue (with recovery), and bind loopback port."""
        if self._acquire_lock:
            lock = DataDirLock(self.config.data_dir)
            lock.acquire()
            self._lock = lock

        try:
            if self.store is None:
                self.store = CoreStore(self.config.db_path, self.config.assets_dir)
            if self.engines is None:
                self.engines = build_engines(
                    self.config,
                    video_timings=self.store.video_timings,
                    gpu_query_fn=self._gpu_query_fn,
                    comfy_external_wait_s=0.0,
                )
            if self.queue is None:
                self.queue = JobQueue(
                    self.store,
                    self.engines,
                    gpu_query_fn=self._gpu_query_fn,
                    poll_interval_s=self._poll_interval_s,
                    vram_retry_interval_s=self._vram_retry_interval_s,
                    external_retry_interval_s=self._external_retry_interval_s,
                )
            self.queue.start()
            self.imports = WorkflowImports(self.queue)
            engine = self.engines.get("comfyui") or self.engines.get("mock")
            self.loras = LoraLibrary(self.store, self.config, engine, self._local_mode)

            handler_cls = self._make_handler_class()
            self._httpd = _ThreadedLoopbackHTTPServer((self.host, self._requested_port), handler_cls)
            self._stopped.clear()
            return self.url
        except Exception:
            self.stop()
            raise

    def serve_forever(self, poll_interval: float = 0.1) -> None:
        """Serve HTTP requests until shutdown is requested."""
        if self._httpd is None:
            raise RuntimeError("CoreServer.start() must be called before serve_forever()")
        self._httpd.serve_forever(poll_interval=poll_interval)

    def start_background(self) -> str:
        """Start the server and run `serve_forever()` in a daemon thread (convenient for tests)."""
        url = self.start()
        thread = threading.Thread(
            target=self.serve_forever,
            kwargs={"poll_interval": 0.05},
            name="win-aigc-http",
            daemon=True,
        )
        thread.start()
        return url

    def request_shutdown(self) -> None:
        """Trigger HTTP server shutdown safely from signal handlers or stdin EOF watcher."""
        httpd = self._httpd
        if httpd is not None:
            threading.Thread(target=httpd.shutdown, daemon=True).start()

    def stop(self) -> None:
        """Shut down HTTP server, queue worker, store, and exclusive data-dir lock."""
        with self._stop_lock:
            if self._stopped.is_set():
                return
            self._stopped.set()

            if self._httpd is not None:
                try:
                    self._httpd.shutdown()
                except Exception:
                    pass
                try:
                    self._httpd.server_close()
                except Exception:
                    pass
                self._httpd = None

            if self.loras is not None:
                self.loras.close()

            if self.queue is not None:
                try:
                    self.queue.stop()
                except Exception:
                    pass

            if self.store is not None and self._owns_store:
                try:
                    self.store.close()
                except Exception:
                    pass
                self.store = None

            if self._lock is not None:
                self._lock.release()
                self._lock = None

    def _build_status(self) -> dict[str, Any]:
        assert self.engines is not None and self.queue is not None
        gpu_dict: dict[str, Any] | None = None
        if self.config.engine_mode != "mock":
            try:
                gpu_dict = self._gpu_query_fn().to_dict()
            except CoreError:
                gpu_dict = None
        engine_probes = {
            eid: _serialize_probe(eng.probe()) for eid, eng in self.engines.items()
        }
        q_summary = self.queue.queue_summary()
        return {
            "api_version": API_VERSION,
            "engine_mode": self.config.engine_mode,
            "paused": q_summary["paused"],
            "gpu": gpu_dict,
            "engines": engine_probes,
            "queue": q_summary,
        }

    def _build_doctor(self) -> dict[str, Any]:
        assert self.engines is not None
        comfy = self.engines.get("comfyui")
        tela = self.engines.get("tela")
        report = run_doctor(
            self.config,
            comfy_engine=comfy if isinstance(comfy, ComfyUIEngine) else None,
            tela_engine=tela if isinstance(tela, TelaEngine) else None,
            gpu_query_fn=self._gpu_query_fn,
        )
        return _serialize_doctor(report)

    def _build_options(self) -> dict[str, Any]:
        assert self.engines is not None and self.loras is not None
        per_engine: dict[str, Any] = {}
        workflows: list[dict[str, Any]] = []
        models: dict[str, list[str]] = {}
        loras: list[str] = []
        for eid, eng in self.engines.items():
            opt = eng.options().to_dict()
            per_engine[eid] = _strip_paths(opt, details=False)
            workflows.extend(opt["workflows"])
            for k, v in opt["models"].items():
                models[f"{eid}.{k}"] = list(v)
            if isinstance(eng, ComfyUIEngine) or eng.simulates_all:
                loras = opt["loras"]
        return {
            "api_version": API_VERSION,
            "engines": per_engine,
            "workflows": _strip_paths(workflows, details=False),
            "models": _strip_paths(models, details=False),
            **self.loras.snapshot(loras),
        }

    def _make_handler_class(self) -> type[http.server.BaseHTTPRequestHandler]:
        core = self

        class RequestHandler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            timeout = 30.0

            def log_message(self, format: str, *args: Any) -> None:
                # Keep stdout strictly reserved for the ready JSON handshake.
                del format, args

            def _check_auth(self) -> bool:
                auth = self.headers.get("Authorization", "")
                prefix = "Bearer "
                if not auth.startswith(prefix):
                    return False
                provided = auth[len(prefix) :].strip()
                return hmac.compare_digest(provided, core.token)

            def _send_json(self, status: int, payload: Any, extra_headers: dict[str, str] | None = None) -> None:
                data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                if not getattr(self, "_body_consumed", False) and (
                    self.headers.get("Content-Length") not in (None, "0")
                    or self.headers.get("Transfer-Encoding")
                ):
                    self.close_connection = True
                    self.send_header("Connection", "close")
                if extra_headers:
                    for key, val in extra_headers.items():
                        self.send_header(key, val)
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(data)

            def _send_error_obj(self, err: CoreError, extra_headers: dict[str, str] | None = None) -> None:
                status = _ERROR_STATUS_MAP.get(err.code, 500)
                self._send_json(status, _serialize_error(err), extra_headers=extra_headers)

            def _read_chunked(self, max_bytes: int) -> bytes:
                buf = bytearray()
                while True:
                    line = self.rfile.readline(65536)
                    if not line:
                        raise CoreError("invalid_params", "分块请求体意外结束")
                    size_str = line.split(b";", 1)[0].strip()
                    try:
                        chunk_size = int(size_str, 16)
                    except ValueError as exc:
                        raise CoreError("invalid_params", "分块请求体长度无效") from exc
                    if chunk_size == 0:
                        while True:
                            trailer = self.rfile.readline(65536)
                            if not trailer or trailer in (b"\r\n", b"\n"):
                                break
                        self._body_consumed = True
                        return bytes(buf)
                    if len(buf) + chunk_size > max_bytes:
                        raise CoreError(
                            "payload_too_large",
                            f"请求体超过允许上限（{max_bytes // (1024 * 1024)} MB）",
                            {"max_bytes": max_bytes},
                        )
                    chunk = self.rfile.read(chunk_size)
                    if len(chunk) != chunk_size:
                        raise CoreError("invalid_params", "分块请求体数据不完整")
                    buf.extend(chunk)
                    self.rfile.read(2)  # CRLF

            def _read_body(self, max_bytes: int) -> bytes:
                te = (self.headers.get("Transfer-Encoding") or "").lower()
                if "chunked" in te:
                    return self._read_chunked(max_bytes)
                raw_len = self.headers.get("Content-Length")
                if raw_len is None:
                    self._body_consumed = True
                    return b""
                try:
                    length = int(raw_len)
                except ValueError as exc:
                    raise CoreError("invalid_params", "Content-Length 请求头无效") from exc
                if length < 0:
                    raise CoreError("invalid_params", "Content-Length 不能为负数")
                if length > max_bytes:
                    raise CoreError(
                        "payload_too_large",
                        f"请求体超过允许上限（{max_bytes // (1024 * 1024)} MB）",
                        {"max_bytes": max_bytes},
                    )
                if length == 0:
                    self._body_consumed = True
                    return b""
                data = self.rfile.read(length)
                self._body_consumed = True
                return data

            def _read_json(self, *, allow_empty: bool = False) -> dict[str, Any]:
                raw = self._read_body(MAX_JSON_BYTES)
                if not raw:
                    if allow_empty:
                        return {}
                    raise CoreError("invalid_params", "请求体不能为空")
                try:
                    parsed = json.loads(raw.decode("utf-8"))
                    # Also reject non-finite numbers and unpaired UTF-16 surrogates before SQLite.
                    json.dumps(parsed, ensure_ascii=False, allow_nan=False).encode("utf-8")
                except Exception as exc:
                    raise CoreError("invalid_params", "请求体不是有效的 JSON") from exc
                if not isinstance(parsed, dict):
                    raise CoreError("invalid_params", "JSON 请求体必须是对象")
                return parsed

            def _serve_file(self, file_path: pathlib.Path | bytes, *, etag: str | None = None) -> None:
                try:
                    total_size = len(file_path) if isinstance(file_path, bytes) else file_path.stat().st_size
                except OSError as exc:
                    raise CoreError("asset_file_missing", "成品文件不存在") from exc

                media_type = "image/webp" if isinstance(file_path, bytes) else _MEDIA_TYPES.get(
                    file_path.suffix.lower(), "application/octet-stream")
                range_hdr = self.headers.get("Range")
                status = 200
                start = 0
                end = total_size - 1

                if range_hdr:
                    try:
                        start, end = _parse_byte_range(range_hdr, total_size)
                    except CoreError as exc:
                        self._send_error_obj(
                            exc,
                            extra_headers={"Content-Range": f"bytes */{total_size}"},
                        )
                        return
                    status = 206

                content_length = (end - start + 1) if total_size > 0 else 0
                self.send_response(status)
                self.send_header("Content-Type", media_type)
                self.send_header("Content-Length", str(content_length))
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Cache-Control", "private, no-cache")
                self.send_header("X-Content-Type-Options", "nosniff")
                if etag:
                    self.send_header("ETag", f'"{etag}"')
                if status == 206:
                    self.send_header("Content-Range", f"bytes {start}-{end}/{total_size}")
                self.end_headers()

                if self.command == "HEAD" or content_length == 0:
                    return

                try:
                    with (io.BytesIO(file_path) if isinstance(file_path, bytes) else file_path.open("rb")) as fh:
                        if start > 0:
                            fh.seek(start)
                        remaining = content_length
                        while remaining > 0:
                            chunk = fh.read(min(STREAM_CHUNK_BYTES, remaining))
                            if not chunk:
                                break
                            self.wfile.write(chunk)
                            remaining -= len(chunk)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    return

            def do_GET(self) -> None:
                self._dispatch("GET")

            def do_HEAD(self) -> None:
                self._dispatch("HEAD")

            def do_POST(self) -> None:
                self._dispatch("POST")

            def _dispatch(self, method: str) -> None:
                self._body_consumed = False
                if not self._check_auth():
                    self._send_error_obj(
                        CoreError("unauthorized", "未授权的访问请求，缺少或无效的访问令牌")
                    )
                    return

                assert core.store is not None and core.queue is not None
                parsed = urllib.parse.urlsplit(self.path)
                path = parsed.path
                query = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)

                try:
                    self._route(method, path, query)
                except CoreError as exc:
                    self._send_error_obj(exc)
                except Exception as exc:
                    self._send_error_obj(
                        CoreError("internal_error", "核心服务内部错误", {"error": str(exc)})
                    )

            def _query_float(self, query: dict[str, list[str]], key: str) -> float | None:
                vals = query.get(key)
                if not vals:
                    return None
                try:
                    return float(vals[0])
                except ValueError as exc:
                    raise CoreError("invalid_params", f"查询参数 {key} 必须是数字") from exc

            def _query_int(self, query: dict[str, list[str]], key: str, default: int) -> int:
                vals = query.get(key)
                if not vals:
                    return default
                try:
                    return int(vals[0])
                except ValueError as exc:
                    raise CoreError("invalid_params", f"查询参数 {key} 必须是整数") from exc

            def _route(self, method: str, path: str, query: dict[str, list[str]]) -> None:
                assert core.store is not None and core.queue is not None

                # --- Status / Doctor / Options ---
                if path == "/v1/status":
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    self._send_json(200, core._build_status())
                    return

                if path == "/v1/doctor":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    self._read_body(MAX_JSON_BYTES)
                    self._send_json(200, core._build_doctor())
                    return

                if path == "/v1/options":
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    self._send_json(200, core._build_options())
                    return

                if path.startswith("/v1/workflows/"):
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    action = path.removeprefix("/v1/workflows/")
                    result = core.imports.handle(action, self._read_json())
                    self._send_json(200, _strip_paths(result, details=False))
                    return

                if path == "/v1/models/folder":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    if not core._local_mode:
                        raise CoreError("unsupported_operation", "远程模式不支持打开模型文件夹")
                    body = self._read_json()
                    if body.keys() != {"engine", "category"}:
                        raise CoreError("invalid_params", "请指定引擎和模型目录类别")
                    core._reveal_fn(core.config.model_folder(body["engine"], body["category"]))
                    self._send_json(200, {"ok": True})
                    return

                if path in ("/v1/loras/list", "/v1/loras/update", "/v1/loras/sample", "/v1/loras/reveal"):
                    assert core.loras is not None
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    body = self._read_json()
                    if path == "/v1/loras/list":
                        check(body.keys() <= {"refresh"} and type(body.get("refresh", False)) is bool, "刷新参数无效")
                        self._send_json(200, core.loras.snapshot(refresh=body.get("refresh", False)))
                    elif path == "/v1/loras/update":
                        self._send_json(200, core.loras.update(body))
                    elif path == "/v1/loras/reveal":
                        if not core._local_mode:
                            raise CoreError("unsupported_operation", "远程模式不支持打开 LoRA 位置")
                        check(body.keys() == {"name"}, "请指定 LoRA 名称")
                        core._reveal_fn(core.loras.reveal(body["name"]))
                        self._send_json(200, {"ok": True})
                    else:
                        check(body.keys() == {"name", "asset_id"} and safe_key(body["asset_id"]), "请指定示例图编号")
                        core.loras.update({"names": [body["name"]], "patch": {"sample": body["asset_id"]}},
                                          generated_only=True)
                        self._send_json(200, {"ok": True})
                    return

                # --- Queue controls ---
                if path == "/v1/queue/pause":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    self._read_body(MAX_JSON_BYTES)
                    core.queue.pause()
                    self._send_json(200, {"paused": True})
                    return

                if path == "/v1/queue/resume":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    self._read_body(MAX_JSON_BYTES)
                    core.queue.resume()
                    self._send_json(200, {"paused": False})
                    return

                # --- Engines ---
                m_eng = _ENGINE_RELEASE_RE.match(path)
                if m_eng:
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    self._read_body(MAX_JSON_BYTES)
                    engine_id = urllib.parse.unquote(m_eng.group(1))
                    result = core.queue.release_engine(engine_id)
                    self._send_json(200, _strip_paths(result))
                    return

                if path == "/v1/batches":
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    page = core.store.list_batches(cursor=query.get("cursor", [None])[0],
                                                   limit=self._query_int(query, "limit", 20))
                    if not query.get("cursor"):
                        page["video_timings"] = core.store.video_timings()
                    for batch in page["batches"]:
                        batch["jobs"] = [{**_serialize_job(job), "asset": job["asset"]} for job in batch["jobs"]]
                    self._send_json(200, page)
                    return

                # --- Jobs ---
                if path == "/v1/jobs":
                    if method == "POST":
                        body = self._read_json(allow_empty=False)
                        extra = body.keys() - {"request_id", "workflow_id", "prompt", "params", "inputs", "source"}
                        if extra:
                            raise CoreError("invalid_params", f"不支持的提交字段：{next(iter(extra))}")
                        if not isinstance(body.get("params", {}), dict) or not isinstance(body.get("inputs", {}), dict):
                            raise CoreError("invalid_params", "参数和输入图必须是对象")
                        result = core.queue.submit_jobs(
                            request_id=body.get("request_id"), workflow_id=body.get("workflow_id"),
                            prompt=body.get("prompt", ""), params=body.get("params", {}),
                            inputs=body.get("inputs", {}), source=body.get("source"),
                        )
                        status_code = 200 if result["deduplicated"] else 201
                        self._send_json(
                            status_code,
                            {
                                "batch_id": result["batch_id"],
                                "deduplicated": result["deduplicated"],
                                "jobs": [_serialize_job(j) for j in result["jobs"]],
                            },
                        )
                        return
                    if method in ("GET", "HEAD"):
                        since = self._query_float(query, "since")
                        limit = self._query_int(query, "limit", 100)
                        raw_status = query.get("status", [None])[0]
                        statuses = (
                            [s.strip() for s in raw_status.split(",") if s.strip()]
                            if raw_status
                            else None
                        )
                        batch_id = query.get("batch_id", [None])[0]
                        jobs = core.store.list_jobs(
                            since=since,
                            statuses=statuses,
                            batch_id=batch_id,
                            limit=limit,
                        )
                        self._send_json(
                            200,
                            {
                                "jobs": [_serialize_job(j) for j in jobs],
                                "server_time": time.time(),
                            },
                        )
                        return
                    raise CoreError("method_not_allowed", "该接口仅支持 GET 和 POST 请求")

                m_job_act = _JOB_ACTION_RE.match(path)
                if m_job_act:
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    job_id = urllib.parse.unquote(m_job_act.group(1))
                    action = m_job_act.group(2)
                    if action == "cancel":
                        self._read_body(MAX_JSON_BYTES)
                        job = core.queue.cancel_job(job_id)
                        self._send_json(200, {"job": _serialize_job(job)})
                        return
                    body = self._read_json(allow_empty=True)
                    if body.keys() - {"request_id", "new_seed"}:
                        raise CoreError("invalid_params", "重试只接受请求编号和重置种子选项")
                    result = core.queue.retry_job(
                        job_id,
                        request_id=body.get("request_id"),
                        new_seed=body.get("new_seed", False),
                    )
                    status_code = 200 if result["deduplicated"] else 201
                    self._send_json(
                        status_code,
                        {
                            "batch_id": result["batch_id"],
                            "deduplicated": result["deduplicated"],
                            "job": _serialize_job(result["job"]),
                            "jobs": [_serialize_job(j) for j in result["jobs"]],
                        },
                    )
                    return

                m_job = _JOB_ID_RE.match(path)
                if m_job:
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    job_id = urllib.parse.unquote(m_job.group(1))
                    job = core.store.get_job(job_id)
                    if job is None:
                        raise CoreError("job_not_found", f"找不到任务：{job_id}", {"job_id": job_id})
                    self._send_json(200, {"job": _serialize_job(job)})
                    return

                # --- Assets ---
                if path == "/v1/assets/folder":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    if self._read_json(allow_empty=True):
                        raise CoreError("invalid_params", "打开作品文件夹不接受参数")
                    if not core._local_mode:
                        raise CoreError("unsupported_operation", "远程模式不支持打开作品文件夹")
                    if not core.config.assets_dir.is_dir():
                        raise CoreError("asset_file_missing", "作品文件夹不存在")
                    core._reveal_fn(core.config.assets_dir)
                    self._send_json(200, {"ok": True})
                    return

                if path == "/v1/assets/import":
                    if method != "POST":
                        raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                    content_type = (self.headers.get("Content-Type") or "").strip()
                    lowered_ct = content_type.lower()
                    if lowered_ct.startswith("application/json"):
                        raise CoreError(
                            "invalid_params",
                            "导入图片请直接上传二进制图片内容，接口不接受本机文件路径",
                        )
                    body = self._read_body(MAX_IMPORT_BYTES)
                    if lowered_ct.startswith("multipart/form-data"):
                        img_bytes = _extract_multipart_file_bytes(content_type, body)
                    else:
                        img_bytes = body
                    trial = query.get("trial", [None])[0]
                    asset = (core.imports.upload(trial, img_bytes) if trial is not None else
                             core.store.ingest_image_bytes(img_bytes, origin="imported"))
                    self._send_json(201, {"asset": _serialize_asset(asset)})
                    return

                if path == "/v1/assets":
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    kind = query.get("kind", [None])[0]
                    q_text = query.get("q", [None])[0]
                    since = self._query_float(query, "since")
                    until = self._query_float(query, "until")
                    deleted = query.get("deleted", ["exclude"])[0]
                    cursor = query.get("cursor", [None])[0]
                    limit = self._query_int(query, "limit", 40)
                    page = core.store.list_assets(
                        kind=kind,
                        query=q_text,
                        workflow_id=query.get("workflow_id", [None])[0],
                        lora=query.get("lora", [None])[0],
                        ratio=query.get("ratio", [None])[0],
                        source=query.get("source", [None])[0],
                        origin=query.get("origin", [None])[0],
                        created_after=since,
                        created_before=until,
                        deleted=deleted,
                        cursor=cursor,
                        limit=limit,
                    )
                    self._send_json(
                        200,
                        {
                            "items": [_serialize_asset(a) for a in page["items"]],
                            "next_cursor": page["next_cursor"],
                        },
                    )
                    return

                m_asset_act = _ASSET_ACTION_RE.match(path)
                if m_asset_act:
                    asset_id = urllib.parse.unquote(m_asset_act.group(1))
                    action = m_asset_act.group(2)
                    if action == "delete":
                        if method != "POST":
                            raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                        self._read_body(MAX_JSON_BYTES)
                        updated = core.store.delete_asset(asset_id)
                        self._send_json(200, {"asset": _serialize_asset(updated)})
                        return
                    if action == "restore":
                        if method != "POST":
                            raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                        self._read_body(MAX_JSON_BYTES)
                        updated = core.store.restore_asset(asset_id)
                        self._send_json(200, {"asset": _serialize_asset(updated)})
                        return
                    if action == "reveal":
                        if method != "POST":
                            raise CoreError("method_not_allowed", "该接口仅支持 POST 请求")
                        self._read_body(MAX_JSON_BYTES)
                        if not core._local_mode:
                            raise CoreError(
                                "unsupported_operation",
                                "远程模式不支持在文件管理器中打开成品位置",
                            )
                        asset = core.store.get_asset(asset_id)
                        if asset is None:
                            raise CoreError(
                                "asset_not_found",
                                f"找不到成品：{asset_id}",
                                {"asset_id": asset_id},
                            )
                        file_path = core.store.resolve_asset_path(asset)
                        if not file_path.is_file():
                            raise CoreError("asset_file_missing", "成品文件不存在")
                        core._reveal_fn(file_path)
                        self._send_json(200, {"ok": True, "asset_id": asset_id})
                        return
                    if action == "file":
                        if method not in ("GET", "HEAD"):
                            raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                        include_del = query.get("include_deleted", ["0"])[0] in ("1", "true")
                        asset = core.store.get_asset(asset_id, include_deleted=include_del)
                        if asset is None:
                            raise CoreError(
                                "asset_not_found",
                                f"找不到成品：{asset_id}",
                                {"asset_id": asset_id},
                            )
                        file_path = core.store.resolve_asset_path(asset)
                        self._serve_file(file_path, etag=str(asset["sha256"]))
                        return
                    if action == "thumb":
                        if method not in ("GET", "HEAD"):
                            raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                        if asset_id.startswith("lora_"):
                            assert core.loras is not None
                            self._serve_file(core.loras.preview(asset_id), etag=asset_id)
                            return
                        include_del = query.get("include_deleted", ["0"])[0] in ("1", "true")
                        asset = core.store.get_asset(asset_id, include_deleted=include_del)
                        if asset is None:
                            raise CoreError(
                                "asset_not_found",
                                f"找不到成品：{asset_id}",
                                {"asset_id": asset_id},
                            )
                        thumb_path = core.store.resolve_asset_thumb_path(asset)
                        if thumb_path is None:
                            raise CoreError(
                                "thumb_not_found",
                                f"成品没有缩略图：{asset_id}",
                                {"asset_id": asset_id},
                            )
                        self._serve_file(thumb_path, etag=f"{asset['sha256']}-thumb")
                        return

                m_asset = _ASSET_ID_RE.match(path)
                if m_asset:
                    if method not in ("GET", "HEAD"):
                        raise CoreError("method_not_allowed", "该接口仅支持 GET 请求")
                    asset_id = urllib.parse.unquote(m_asset.group(1))
                    include_del = query.get("include_deleted", ["0"])[0] in ("1", "true")
                    asset = core.store.get_asset(asset_id, include_deleted=include_del)
                    if asset is None:
                        raise CoreError(
                            "asset_not_found",
                            f"找不到成品：{asset_id}",
                            {"asset_id": asset_id},
                        )
                    job = core.store.get_job(str(asset["job_id"])) if asset.get("job_id") else None
                    self._send_json(
                        200,
                        {
                            "asset": _serialize_asset(asset),
                            "job": _serialize_job(job) if job is not None else None,
                        },
                    )
                    return

                raise CoreError("not_found", f"未找到接口路径：{path}", {"path": path})

        return RequestHandler
