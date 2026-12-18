"""Structured error contract shared by CLI, engines, storage, and future HTTP API."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class CoreError(Exception):
    """Error with a stable machine code, end-user Chinese message, and diagnostic details."""

    code: str
    message: str
    details: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        super().__init__(self.message)

    def to_dict(self) -> dict[str, Any]:
        """Serialize to the unified `{code, message, details}` payload."""
        return {
            "code": self.code,
            "message": self.message,
            "details": self.details,
        }
