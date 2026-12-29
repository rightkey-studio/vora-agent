"""Optional per-node ComfyUI progress. HTTP polling owns job state and output delivery."""

from __future__ import annotations

import json
from urllib.parse import urlencode

from websockets.exceptions import WebSocketException
from websockets.sync.client import ClientConnection, connect


class ComfyProgress:
    """Observe only the current submission on the single-GPU queue."""

    def __init__(self) -> None:
        self._socket: ClientConnection | None = None
        self._value: int | None = None

    def open(self, base_url: str, client_id: str) -> None:
        self.close()
        url = base_url.replace("http", "ws", 1) + "/ws?" + urlencode({"clientId": client_id})
        try:
            self._socket = connect(url, proxy=None, compression=None, open_timeout=1,
                                   close_timeout=0.3, max_size=4 * 1024 * 1024)
        except (OSError, WebSocketException, ValueError):
            # Progress is optional on older servers and after a refused handshake.
            self._socket = None

    def read(self, prompt_id: str) -> int | None:
        """Drain already received events without delaying /queue or /history."""
        socket = self._socket
        if socket is None:
            return None
        for _ in range(128):
            try:
                frame = socket.recv(timeout=0)
            except TimeoutError:
                break
            except (OSError, WebSocketException):
                self.close()
                return None
            if isinstance(frame, bytes):  # ComfyUI preview
                continue
            try:
                event = json.loads(frame)
            except (ValueError, RecursionError):
                continue
            data = event.get("data") if isinstance(event, dict) else None
            if not isinstance(data, dict) or data.get("prompt_id") != prompt_id:
                continue
            kind = event.get("type")
            if kind == "progress":
                value, total = data.get("value"), data.get("max")
                # Reaching max finishes one node. Only a saved asset completes the job.
                self._value = None
                if type(value) is int and type(total) is int and 0 <= value < total:
                    self._value = 100 * value // total
            elif kind in ("executing", "execution_success", "execution_error", "execution_interrupted"):
                self._value = None
        return self._value

    def close(self) -> None:
        socket, self._socket = self._socket, None
        self._value = None
        if socket is not None:
            socket.close()
