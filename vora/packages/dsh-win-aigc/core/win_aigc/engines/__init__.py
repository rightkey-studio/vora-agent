"""Engine interface and concrete adapters (ComfyUI, Tela, Mock)."""

from win_aigc.engines.base import (
    Engine,
    EngineJobRef,
    EngineOptions,
    EngineProbe,
    GenerateRequest,
    LoraItem,
    PollResult,
    ReleaseResult,
    ValidationResult,
)
from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.engines.mock import MockEngine
from win_aigc.engines.tela import TelaEngine

__all__ = [
    "ComfyUIEngine",
    "Engine",
    "EngineJobRef",
    "EngineOptions",
    "EngineProbe",
    "GenerateRequest",
    "LoraItem",
    "MockEngine",
    "PollResult",
    "ReleaseResult",
    "TelaEngine",
    "ValidationResult",
]
