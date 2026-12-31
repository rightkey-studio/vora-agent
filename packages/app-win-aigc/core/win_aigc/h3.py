"""MiniMax-H3 single-pass video lengths and local rendering times."""

from __future__ import annotations

import math
from statistics import median
from typing import Any

WORKFLOW = "minimax_h3_i2v"
FPS = 24
SECONDS = range(1, 651 // FPS + 1)
LEGACY_SECONDS = {"97": 4, "121": 5}
# 768×1344 with audio on a 4060 Ti, indexed by encoded frame count.
REFERENCE = {107: 196.56, 124: 230.39}


def frames_for(seconds: int) -> int:
    """Choose the nearest 5 + 17k frame count at 24 fps."""
    return 5 + 17 * ((seconds * FPS - 5 + 8) // 17)


def frame_count(params: dict[str, Any]) -> int:
    """Historical explicit frame counts were rounded up by Tela."""
    if "seconds" in params:
        return frames_for(int(params["seconds"]))
    requested = int(params["frames"])
    return requested + (5 - requested) % 17


def timings(rows: list[tuple[dict[str, Any], float]]) -> dict[str, Any]:
    """Estimate each slider position from successful runs, excluding queue time."""
    samples: dict[bool, dict[int, list[float]]] = {True: {}, False: {}}
    for params, elapsed in rows:
        if not math.isfinite(elapsed) or elapsed <= 0:
            continue
        if "seconds" in params:
            seconds = params["seconds"]
            if type(seconds) not in (float, int) or seconds not in SECONDS:
                continue
        elif str(params.get("frames")) not in LEGACY_SECONDS:
            continue
        audio = params.get("audio", True)
        if type(audio) is bool:
            samples[audio].setdefault(frame_count(params), []).append(elapsed)

    def estimates(audio: bool) -> dict[int, float]:
        other, same = samples[not audio], samples[audio]
        return {frames: median(times) for frames, times in (other | same).items()} or REFERENCE

    sound, silent = estimates(True), estimates(False)
    table = {}
    for seconds in SECONDS:
        frames = frames_for(seconds)
        table[seconds] = {"duration": round(frames / FPS, 2),
                          "sound": estimate(frames, sound), "silent": estimate(frames, silent)}
    return {"local": any(samples.values()), "seconds": table}


def estimate(frames: int, samples: dict[int, float]) -> int:
    """Interpolate between medians and scale the nearest measurement outside their range."""
    lower = max((n for n in samples if n <= frames), default=0)
    upper = min((n for n in samples if n >= frames), default=0)
    if lower and upper and lower != upper:
        seconds = samples[lower] + (samples[upper] - samples[lower]) * (frames - lower) / (upper - lower)
    else:
        nearest = lower or upper
        seconds = samples[nearest] * frames / nearest
    return max(1, round(seconds))
