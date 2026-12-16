"""Declarative workflow registry, canonical JSON hashing, and ComfyUI graph compilation."""

from __future__ import annotations

import copy
import hashlib
import json
import pathlib
from dataclasses import dataclass
from typing import Any

from win_aigc.errors import CoreError

WORKFLOWS_DIR = pathlib.Path(__file__).resolve().parent


def canonical_json_hash(data: Any) -> str:
    """Compute SHA-256 over parsed JSON so CRLF/LF line endings never alter hashes."""
    encoded = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode(
        "utf-8"
    )
    return hashlib.sha256(encoded).hexdigest()


@dataclass(frozen=True)
class WorkflowTemplate:
    """Loaded workflow specification plus optional ComfyUI API graph template."""

    id: str
    name: str
    engine: str
    kind: str
    is_default: bool
    spec: dict[str, Any]
    graph: dict[str, Any] | None
    content_hash: str

    @property
    def min_free_vram_mib(self) -> int:
        vram = self.spec.get("vram") or {}
        return int(vram.get("min_free_mib", 0))

    @property
    def defaults(self) -> dict[str, Any]:
        return dict(self.spec.get("defaults") or {})

    @property
    def limits(self) -> dict[str, Any]:
        return dict(self.spec.get("limits") or {})

    @property
    def required_nodes(self) -> list[str]:
        return list(self.spec.get("required_nodes") or [])

    @property
    def required_models(self) -> list[dict[str, Any]]:
        return list(self.spec.get("required_models") or [])

    def to_option_dict(self) -> dict[str, Any]:
        """Serialize public metadata for CLI options and future HTTP /v1/options."""
        return {
            "id": self.id,
            "name": self.name,
            "engine": self.engine,
            "kind": self.kind,
            "default": self.is_default,
            "defaults": self.defaults,
            "limits": self.limits,
            "vram": dict(self.spec.get("vram") or {}),
            "content_hash": self.content_hash,
        }


def load_workflows(
    directory: pathlib.Path = WORKFLOWS_DIR,
    *,
    engine: str | None = None,
    kind: str | None = None,
) -> list[WorkflowTemplate]:
    """Load all *.spec.json workflow definitions from the workflows directory."""
    templates: list[WorkflowTemplate] = []
    for spec_path in sorted(directory.glob("*.spec.json")):
        spec = json.loads(spec_path.read_text(encoding="utf-8"))
        wf_engine = str(spec["engine"])
        wf_kind = str(spec["kind"])
        if engine is not None and wf_engine != engine:
            continue
        if kind is not None and wf_kind != kind:
            continue

        graph: dict[str, Any] | None = None
        graph_file = spec.get("graph_file")
        if graph_file:
            graph_path = directory / str(graph_file)
            graph = json.loads(graph_path.read_text(encoding="utf-8"))

        digest = canonical_json_hash({"spec": spec, "graph": graph})
        templates.append(
            WorkflowTemplate(
                id=str(spec["id"]),
                name=str(spec["name"]),
                engine=wf_engine,
                kind=wf_kind,
                is_default=bool(spec.get("default", False)),
                spec=spec,
                graph=graph,
                content_hash=digest,
            )
        )
    return templates


def get_workflow(
    workflow_id: str | None,
    *,
    engine: str | None = None,
    kind: str | None = None,
    directory: pathlib.Path = WORKFLOWS_DIR,
) -> WorkflowTemplate:
    """Resolve a workflow by explicit id or pick the default for an engine/kind."""
    templates = load_workflows(directory, engine=engine, kind=kind)
    if not templates:
        raise CoreError(
            "workflow_not_found",
            "未找到可用的工作流模板",
            {"workflow_id": workflow_id, "engine": engine, "kind": kind},
        )
    if not workflow_id:
        for tpl in templates:
            if tpl.is_default:
                return tpl
        return templates[0]
    for tpl in templates:
        if tpl.id == workflow_id:
            return tpl
    raise CoreError(
        "workflow_not_found",
        f"找不到工作流模板：{workflow_id}",
        {"workflow_id": workflow_id, "available": [t.id for t in templates]},
    )


def compile_comfyui_graph(
    template: WorkflowTemplate,
    params: dict[str, Any],
    *,
    loras: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Instantiate a ComfyUI API graph from a template, bound params, and optional LoRAs."""
    if template.graph is None:
        raise CoreError(
            "invalid_workflow",
            f"工作流 {template.id} 缺少 ComfyUI 图谱定义",
            {"workflow_id": template.id},
        )
    graph = copy.deepcopy(template.graph)
    bindings: dict[str, list[str]] = template.spec.get("bindings") or {}

    for param_key, target in bindings.items():
        if param_key not in params or params[param_key] is None:
            continue
        node_id, field_name = str(target[0]), str(target[1])
        if node_id not in graph:
            raise CoreError(
                "invalid_workflow",
                f"工作流 {template.id} 的参数绑定指向不存在的节点 {node_id}",
                {"workflow_id": template.id, "param": param_key, "node_id": node_id},
            )
        graph[node_id]["inputs"][field_name] = params[param_key]

    active_loras = loras or []
    if active_loras:
        chain = template.spec.get("lora_chain")
        if not chain:
            raise CoreError(
                "lora_unsupported",
                f"工作流 {template.id} 不支持挂载 LoRA",
                {"workflow_id": template.id},
            )
        loader_class = str(chain["loader_class"])
        model_ref: list[Any] = list(chain["model_source"])
        next_id = int(chain.get("start_node_id", 100))
        for item in active_loras:
            node_key = str(next_id)
            while node_key in graph:
                next_id += 1
                node_key = str(next_id)
            graph[node_key] = {
                "class_type": loader_class,
                "inputs": {
                    "model": model_ref,
                    "lora_name": str(item["name"]),
                    "strength_model": float(item["weight"]),
                },
            }
            model_ref = [node_key, 0]
            next_id += 1
        target_node = str(chain["target_node"])
        target_field = str(chain["target_field"])
        graph[target_node]["inputs"][target_field] = model_ref

    return graph
