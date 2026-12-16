"""Unit tests for declarative workflow loading, canonical hashing, and graph compilation."""

from __future__ import annotations

import json
import pathlib

import pytest

from win_aigc.errors import CoreError
from win_aigc.workflows import (
    WORKFLOWS_DIR,
    canonical_json_hash,
    compile_comfyui_graph,
    get_workflow,
    load_workflows,
)


def test_load_shipped_workflows_have_no_personal_paths_or_styles() -> None:
    workflows = load_workflows()
    ids = {wf.id for wf in workflows}
    assert {"krea2_turbo", "z_image_turbo", "minimax_h3_i2v"}.issubset(ids)
    for path in WORKFLOWS_DIR.glob("*.json"):
        raw = path.read_text(encoding="utf-8")
        assert "C:\\Users\\" not in raw
        assert "H:\\" not in raw
        assert "ideatree" not in raw.lower()


def test_canonical_json_hash_ignores_whitespace_and_key_order() -> None:
    a = json.loads('{\r\n  "b": 2,\r\n  "a": [1, 2]\r\n}')
    b = json.loads('{"a":[1,2],"b":2}')
    assert canonical_json_hash(a) == canonical_json_hash(b)


def test_compile_krea2_graph_with_params_and_loras() -> None:
    tpl = get_workflow("krea2_turbo", engine="comfyui", kind="image")
    graph = compile_comfyui_graph(
        tpl,
        {
            "prompt": "雨夜街头的女孩",
            "width": 768,
            "height": 1344,
            "seed": 12345,
            "steps": 8,
            "cfg": 1.0,
            "sampler": "euler",
            "scheduler": "simple",
            "filename_prefix": "test_prefix",
        },
        loras=[
            {"name": "a.safetensors", "weight": 0.6},
            {"name": "b.safetensors", "weight": 0.4},
        ],
    )
    assert graph["20"]["inputs"]["text"] == "雨夜街头的女孩"
    assert graph["22"]["inputs"]["width"] == 768
    assert graph["23"]["inputs"]["seed"] == 12345
    assert graph["25"]["inputs"]["filename_prefix"] == "test_prefix"
    assert graph["100"]["class_type"] == "LoraLoaderModelOnly"
    assert graph["100"]["inputs"]["model"] == ["1", 0]
    assert graph["100"]["inputs"]["lora_name"] == "a.safetensors"
    assert graph["100"]["inputs"]["strength_model"] == 0.6
    assert graph["101"]["inputs"]["model"] == ["100", 0]
    assert graph["23"]["inputs"]["model"] == ["101", 0]
    # Original template must remain unmutated
    assert tpl.graph is not None
    assert tpl.graph["23"]["inputs"]["model"] == ["1", 0]
    assert "100" not in tpl.graph


def test_unknown_workflow_raises_core_error() -> None:
    with pytest.raises(CoreError) as exc_info:
        get_workflow("does_not_exist", engine="comfyui", kind="image")
    assert exc_info.value.code == "workflow_not_found"
