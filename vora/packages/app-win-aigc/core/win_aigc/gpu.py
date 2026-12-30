"""NVIDIA GPU VRAM probing, release confirmation, Windows Job Objects, and FS retries."""

from __future__ import annotations

import ctypes
import errno
import os
import subprocess
import sys
import time
from dataclasses import dataclass
from typing import Callable, TypeVar

from win_aigc.errors import CoreError

T = TypeVar("T")

WIN_CREATE_NO_WINDOW = 0x08000000
_RETRYABLE_ERRNOS = {errno.EPERM, errno.EACCES, errno.EBUSY}


def subprocess_creationflags() -> int:
    """Return Windows creationflags that suppress transient console windows."""
    if sys.platform == "win32":
        return WIN_CREATE_NO_WINDOW
    return 0


def retry_win_fs(
    fn: Callable[[], T],
    *,
    attempts: int = 6,
    base_delay_s: float = 0.05,
) -> T:
    """Retry brief Windows file-lock errors (AV/indexer contention) on rename/remove."""
    last_exc: OSError | None = None
    for idx in range(attempts):
        try:
            return fn()
        except OSError as exc:
            last_exc = exc
            retryable = isinstance(exc, PermissionError) or exc.errno in _RETRYABLE_ERRNOS
            if sys.platform != "win32" or not retryable or idx == attempts - 1:
                raise
            time.sleep(base_delay_s * (idx + 1))
    assert last_exc is not None
    raise last_exc


@dataclass(frozen=True)
class GpuInfo:
    """Snapshot of a single NVIDIA GPU reported by nvidia-smi."""

    name: str
    driver_version: str
    total_mib: int
    used_mib: int
    free_mib: int

    @property
    def total_gb(self) -> float:
        return round(self.total_mib / 1024.0, 2)

    @property
    def used_gb(self) -> float:
        return round(self.used_mib / 1024.0, 2)

    @property
    def free_gb(self) -> float:
        return round(self.free_mib / 1024.0, 2)

    def to_dict(self) -> dict[str, object]:
        return {
            "name": self.name,
            "driver_version": self.driver_version,
            "total_mib": self.total_mib,
            "used_mib": self.used_mib,
            "free_mib": self.free_mib,
            "total_gb": self.total_gb,
            "used_gb": self.used_gb,
            "free_gb": self.free_gb,
        }


def parse_nvidia_smi_csv(raw: str) -> GpuInfo:
    """Parse one CSV line from nvidia-smi --query-gpu=name,driver_version,memory.*."""
    lines = [line.strip() for line in raw.splitlines() if line.strip()]
    if not lines:
        raise CoreError(
            "gpu_unavailable",
            "未检测到可用的 NVIDIA 显卡",
            {"raw": raw},
        )
    parts = [part.strip() for part in lines[0].split(",")]
    if len(parts) < 5:
        raise CoreError(
            "gpu_probe_failed",
            "无法解析显卡显存信息",
            {"raw": lines[0]},
        )
    try:
        total_mib = int(float(parts[2]))
        used_mib = int(float(parts[3]))
        free_mib = int(float(parts[4]))
    except (ValueError, OverflowError) as exc:
        raise CoreError(
            "gpu_probe_failed",
            "无法解析显卡显存数值",
            {"raw": lines[0], "error": str(exc)},
        ) from exc
    return GpuInfo(
        name=parts[0],
        driver_version=parts[1],
        total_mib=total_mib,
        used_mib=used_mib,
        free_mib=free_mib,
    )


def query_gpu(nvidia_smi: str = "nvidia-smi", timeout_s: float = 5.0) -> GpuInfo:
    """Read current NVIDIA GPU status and VRAM via nvidia-smi."""
    cmd = [
        nvidia_smi,
        "--query-gpu=name,driver_version,memory.total,memory.used,memory.free",
        "--format=csv,noheader,nounits",
    ]
    try:
        completed = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_s,
            creationflags=subprocess_creationflags(),
            check=False,
        )
    except FileNotFoundError as exc:
        raise CoreError(
            "gpu_unavailable",
            "未找到 nvidia-smi，请确认已安装 NVIDIA 显卡及官方驱动",
            {"executable": nvidia_smi},
        ) from exc
    except OSError as exc:
        raise CoreError("gpu_probe_failed", "无法启动 nvidia-smi，请检查驱动和运行权限") from exc
    except subprocess.TimeoutExpired as exc:
        raise CoreError(
            "gpu_probe_failed",
            "查询显卡显存超时，请检查显卡驱动状态",
            {"timeout_s": timeout_s},
        ) from exc

    if completed.returncode != 0:
        raise CoreError(
            "gpu_unavailable",
            "无法读取 NVIDIA 显卡状态，请检查驱动是否正常",
            {"returncode": completed.returncode, "stderr": completed.stderr.strip()},
        )
    return parse_nvidia_smi_csv(completed.stdout)


def gpu_snapshot(query_fn: Callable[[], GpuInfo]) -> GpuInfo | None:
    """An unavailable NVIDIA reading does not imply zero free VRAM."""
    try:
        return query_fn()
    except CoreError as exc:
        if exc.code not in ("gpu_unavailable", "gpu_probe_failed"):
            raise
        return None


def wait_for_vram_release(
    query_fn: Callable[[], GpuInfo],
    *,
    before_free_mib: int,
    target_free_mib: int | None = None,
    timeout_s: float = 12.0,
    poll_interval_s: float = 0.25,
    stable_polls: int = 2,
    sleep_fn: Callable[[float], None] = time.sleep,
    clock_fn: Callable[[], float] = time.monotonic,
) -> GpuInfo | None:
    """Poll nvidia-smi until VRAM release completes and readings stabilize.

    ComfyUI's /free endpoint sets an asynchronous flag and returns HTTP 200
    before VRAM drops. Polling avoids starting the next engine while models are
    still unloading.
    """
    deadline = clock_fn() + timeout_s
    last = gpu_snapshot(query_fn)
    if last is None:
        return None
    stable_count = 0
    saw_increase = last.free_mib > before_free_mib + 128
    min_wait_until = clock_fn() + min(1.5, timeout_s)

    while clock_fn() < deadline:
        sleep_fn(poll_interval_s)
        current = gpu_snapshot(query_fn)
        if current is None:
            return None
        if current.free_mib > before_free_mib + 128:
            saw_increase = True
        if abs(current.free_mib - last.free_mib) <= 64:
            stable_count += 1
        else:
            stable_count = 0
        last = current

        target_met = target_free_mib is None or current.free_mib >= target_free_mib
        if saw_increase and target_met and stable_count >= stable_polls:
            return current
        if (
            not saw_increase
            and clock_fn() >= min_wait_until
            and target_met
            and stable_count >= stable_polls
        ):
            return current

    return last


class ProcessJobGuard:
    """Bind spawned child processes to a Windows Job Object with KILL_ON_JOB_CLOSE.

    When the core process terminates normally or crashes unexpectedly on Windows,
    the kernel closes the job handle and immediately terminates every assigned
    child process (e.g. tela.exe) so GPU VRAM is never stranded.
    """

    def __init__(self) -> None:
        self._job_handle: int | None = None
        self._procs: list[subprocess.Popen[object]] = []
        if sys.platform == "win32":
            self._job_handle = _create_kill_on_close_job()

    def attach(self, proc: subprocess.Popen[object]) -> None:
        """Register a running child process with this guard."""
        self._procs.append(proc)
        if self._job_handle is not None and sys.platform == "win32":
            handle = getattr(proc, "_handle", None)
            if handle is not None:
                _assign_process_to_job(self._job_handle, int(handle))

    def terminate_all(self, exit_code: int = 1) -> None:
        """Immediately terminate all guarded child processes."""
        if self._job_handle is not None and sys.platform == "win32":
            _terminate_job(self._job_handle, exit_code)
            return
        for proc in self._procs:
            if proc.poll() is None:
                try:
                    proc.terminate()
                except OSError:
                    pass

    def close(self) -> None:
        """Release the underlying Windows job handle."""
        if self._job_handle is not None and sys.platform == "win32":
            _close_handle(self._job_handle)
            self._job_handle = None
        self._procs.clear()


if sys.platform == "win32":
    import ctypes.wintypes as _wt

    _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000
    _JOB_OBJECT_EXTENDED_LIMIT_INFO = 9

    class _IO_COUNTERS(ctypes.Structure):
        _fields_ = [
            ("ReadOperationCount", ctypes.c_uint64),
            ("WriteOperationCount", ctypes.c_uint64),
            ("OtherOperationCount", ctypes.c_uint64),
            ("ReadTransferCount", ctypes.c_uint64),
            ("WriteTransferCount", ctypes.c_uint64),
            ("OtherTransferCount", ctypes.c_uint64),
        ]

    class _JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
        _fields_ = [
            ("PerProcessUserTimeLimit", ctypes.c_int64),
            ("PerJobUserTimeLimit", ctypes.c_int64),
            ("LimitFlags", _wt.DWORD),
            ("MinimumWorkingSetSize", ctypes.c_size_t),
            ("MaximumWorkingSetSize", ctypes.c_size_t),
            ("ActiveProcessLimit", _wt.DWORD),
            ("Affinity", ctypes.c_size_t),
            ("PriorityClass", _wt.DWORD),
            ("SchedulingClass", _wt.DWORD),
        ]

    class _JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
        _fields_ = [
            ("BasicLimitInformation", _JOBOBJECT_BASIC_LIMIT_INFORMATION),
            ("IoInfo", _IO_COUNTERS),
            ("ProcessMemoryLimit", ctypes.c_size_t),
            ("JobMemoryLimit", ctypes.c_size_t),
            ("PeakProcessMemoryUsed", ctypes.c_size_t),
            ("PeakJobMemoryUsed", ctypes.c_size_t),
        ]

    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, _wt.LPCWSTR]
    _kernel32.CreateJobObjectW.restype = _wt.HANDLE
    _kernel32.SetInformationJobObject.argtypes = [
        _wt.HANDLE,
        ctypes.c_int,
        ctypes.c_void_p,
        _wt.DWORD,
    ]
    _kernel32.SetInformationJobObject.restype = _wt.BOOL
    _kernel32.AssignProcessToJobObject.argtypes = [_wt.HANDLE, _wt.HANDLE]
    _kernel32.AssignProcessToJobObject.restype = _wt.BOOL
    _kernel32.TerminateJobObject.argtypes = [_wt.HANDLE, _wt.UINT]
    _kernel32.TerminateJobObject.restype = _wt.BOOL
    _kernel32.CloseHandle.argtypes = [_wt.HANDLE]
    _kernel32.CloseHandle.restype = _wt.BOOL

    def _create_kill_on_close_job() -> int:
        handle = _kernel32.CreateJobObjectW(None, None)
        if not handle:
            raise OSError(ctypes.get_last_error(), "CreateJobObjectW failed")
        info = _JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        ok = _kernel32.SetInformationJobObject(
            handle,
            _JOB_OBJECT_EXTENDED_LIMIT_INFO,
            ctypes.byref(info),
            ctypes.sizeof(info),
        )
        if not ok:
            err = ctypes.get_last_error()
            _kernel32.CloseHandle(handle)
            raise OSError(err, "SetInformationJobObject failed")
        return int(handle)

    def _assign_process_to_job(job_handle: int, proc_handle: int) -> None:
        ok = _kernel32.AssignProcessToJobObject(job_handle, proc_handle)
        if not ok:
            raise OSError(ctypes.get_last_error(), "AssignProcessToJobObject failed")

    def _terminate_job(job_handle: int, exit_code: int) -> None:
        _kernel32.TerminateJobObject(job_handle, exit_code)

    def _close_handle(handle: int) -> None:
        _kernel32.CloseHandle(handle)
else:
    def _create_kill_on_close_job() -> int | None:
        return None

    def _assign_process_to_job(job_handle: int, proc_handle: int) -> None:
        del job_handle, proc_handle

    def _terminate_job(job_handle: int, exit_code: int) -> None:
        del job_handle, exit_code

    def _close_handle(handle: int) -> None:
        del handle


def ensure_utf8_env(base_env: dict[str, str] | None = None) -> dict[str, str]:
    """Return an environment dictionary with PYTHONUTF8=1 enforced."""
    env = dict(os.environ if base_env is None else base_env)
    env["PYTHONUTF8"] = "1"
    return env
