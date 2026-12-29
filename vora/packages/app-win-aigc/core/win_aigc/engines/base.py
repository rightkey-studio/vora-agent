"""Uniform Engine protocol implemented by ComfyUI, Tela, and Mock adapters."""

from __future__ import annotations

import pathlib
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Callable, Literal

from win_aigc.errors import CoreError
from win_aigc.workflows import WorkflowTemplate, load_workflows
from win_aigc.workflows.parameters import check, resolve, split_batch

JobKind = Literal["image", "video"]
PollStatus = Literal["running", "succeeded", "failed", "canceled"]


@dataclass(frozen=True)
class GenerateRequest:
    """One request with validated workflow metadata and app-resolved input paths."""

    template: WorkflowTemplate
    prompt: str
    output_dir: pathlib.Path
    params: dict[str, Any] = field(default_factory=dict)
    inputs: dict[str, pathlib.Path] = field(default_factory=dict)
    client_tag: str | None = None
    interrupted: Callable[[], bool] | None = None

    def check_pending(self) -> None:
        """Abort preparation only while the engine has not received a job yet."""
        if self.interrupted and self.interrupted():
            raise CoreError("submit_interrupted", "任务提交前已停止")

    @property
    def kind(self) -> JobKind:
        return self.template.kind

    def resolved(self) -> dict[str, Any]:
        values = resolve(self.template.spec, self.prompt, self.params, self.inputs)
        for slot in self.template.spec["inputs"]:
            path = self.inputs.get(slot["key"])
            if path is not None:
                check(path.is_file(), f"找不到{slot['label']}文件")
        if any(item["type"] == "seed" and values.get(item["key"]) in ("", None)
               for item in self.template.spec["params"]):
            return split_batch(self.template.spec, values)[0]
        return values


@dataclass(frozen=True)
class EngineProbe:
    """Result of engine availability probe."""

    engine_id: str
    available: bool
    version: str = ""
    address: str = ""
    reason_code: str = "ok"
    message: str = ""
    details: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "engine_id": self.engine_id,
            "available": self.available,
            "version": self.version,
            "address": self.address,
            "reason_code": self.reason_code,
            "message": self.message,
            "details": self.details,
        }


@dataclass(frozen=True)
class EngineOptions:
    """Live workflows, models, and LoRAs queried from an engine."""

    engine_id: str
    workflows: list[dict[str, Any]]
    models: dict[str, list[str]] = field(default_factory=dict)
    loras: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "engine_id": self.engine_id,
            "workflows": self.workflows,
            "models": self.models,
            "loras": self.loras,
        }


@dataclass(frozen=True)
class ValidationResult:
    """Pre-submission validation result including resolved execution parameters."""

    ok: bool
    workflow_id: str = ""
    workflow_hash: str = ""
    min_free_vram_mib: int = 0
    resolved_params: dict[str, Any] = field(default_factory=dict)
    error: Any = None


@dataclass(frozen=True)
class EngineJobRef:
    """Opaque engine-side reference returned by submit()."""

    engine_id: str
    ref_id: str
    workflow_id: str
    workflow_hash: str
    engine_version: str
    resolved_params: dict[str, Any] = field(default_factory=dict)
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PollResult:
    """Point-in-time status of an active or completed engine job."""

    status: PollStatus
    progress: int | None
    stage: str = ""
    output_path: pathlib.Path | None = None
    media_info: dict[str, Any] = field(default_factory=dict)
    error: Any = None


@dataclass(frozen=True)
class ReleaseResult:
    """Outcome of releasing GPU VRAM held by an engine."""

    released: bool
    reason_code: str = "ok"
    message: str = ""
    free_mib: int | None = None
    used_mib: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "released": self.released,
            "reason_code": self.reason_code,
            "message": self.message,
            "free_mib": self.free_mib,
            "used_mib": self.used_mib,
        }


class Engine(ABC):
    """Common engine contract. Queue and runner logic must never branch on engine type."""

    engine_id: str
    supported_kinds: tuple[JobKind, ...]
    uses_gpu: bool = True
    user_dir: pathlib.Path | None = None
    simulates_all: bool = False

    def workflows(self) -> list[WorkflowTemplate]:
        return load_workflows(engine=None if self.simulates_all else self.engine_id,
                              user_dir=self.user_dir)

    @abstractmethod
    def probe(self) -> EngineProbe:
        """Return availability, version, address, and structured reason if unavailable."""

    @abstractmethod
    def options(self) -> EngineOptions:
        """Read currently available workflows, models, LoRAs, and parameter bounds."""

    @abstractmethod
    def validate(self, request: GenerateRequest) -> ValidationResult:
        """Validate parameters, required nodes, and models before submission."""

    @abstractmethod
    def submit(self, request: GenerateRequest) -> EngineJobRef:
        """Submit a validated request and return the engine-side job reference."""

    @abstractmethod
    def poll(self, ref: EngineJobRef) -> PollResult:
        """Poll job progress, completed output file path, or failure reason."""

    @abstractmethod
    def cancel(self, ref: EngineJobRef) -> None:
        """Cancel only the specified job without interrupting other tasks."""

    @abstractmethod
    def release(self) -> ReleaseResult:
        """Release GPU VRAM held by this engine and confirm release."""

    def has_external_work(self) -> bool:
        """Return True when the engine is busy with work not owned by this core."""
        return False

    def reattach(
        self,
        ref_id: str,
        *,
        output_dir: pathlib.Path,
        workflow_id: str,
        params: dict[str, Any],
    ) -> EngineJobRef:
        """Rebuild an EngineJobRef from persisted job state after a core restart."""
        return EngineJobRef(
            engine_id=self.engine_id,
            ref_id=ref_id,
            workflow_id=workflow_id,
            workflow_hash="",
            engine_version="",
            resolved_params=dict(params),
            extra={"output_dir": str(output_dir)},
        )

    def find_submitted(
        self,
        client_tag: str,
        *,
        output_dir: pathlib.Path,
        workflow_id: str,
        params: dict[str, Any],
    ) -> EngineJobRef | None:
        """Locate an already-submitted job by its client_tag when submit response was lost."""
        del client_tag, output_dir, workflow_id, params
        return None

    def shutdown(self) -> None:
        """Clean up core-owned local child processes on exit without disturbing external engines."""
        return None
