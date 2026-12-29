"""Workflow discovery, immutable snapshots, public declarations and graph compilation."""

from __future__ import annotations

import copy
import hashlib
import json
import pathlib
from dataclasses import dataclass
from typing import Any

from win_aigc.errors import CoreError
from win_aigc.workflows.parameters import check, relative_name, safe_key, validate_controls

WORKFLOWS_DIR = pathlib.Path(__file__).resolve().parent
# Files selected in the user directory can use known local image nodes only.
USER_NODES = {
    "UNETLoader", "CLIPLoader", "DualCLIPLoader", "VAELoader", "CheckpointLoaderSimple",
    "LoraLoader", "LoraLoaderModelOnly", "ModelSamplingAuraFlow", "CLIPTextEncode",
    "ConditioningZeroOut", "EmptyLatentImage", "EmptySD3LatentImage", "KSampler",
    "KSamplerAdvanced", "VAEDecode", "VAEEncode", "VAEDecodeTiled", "VAEEncodeTiled",
    "LoadImage", "SaveImage", "PreviewImage", "ImageScale", "ImageScaleBy", "ImageInvert",
    "ImageBlend", "ImageCrop", "ImageCompositeMasked", "ImageFlip", "ImageRotate",
    "ImagePadForOutpaint", "ImageBatch", "ImageToMask", "MaskToImage", "InvertMask",
    "UpscaleModelLoader", "ImageUpscaleWithModel", "ImageScaleToTotalPixels", "ImageBlur",
    "ImageSharpen", "ImageQuantize", "PrimitiveBoolean", "PrimitiveInt", "PrimitiveFloat",
    "PrimitiveString", "PrimitiveStringMultiline", "FluxGuidance", "CLIPSetLastLayer",
}
MODEL_FIELDS = {"ckpt_name", "unet_name", "clip_name", "clip_name1", "clip_name2",
                "vae_name", "model_name", "lora_name"}


def canonical_json_hash(data: Any) -> str:
    """Ignore whitespace and key order while identifying a spec and its associated graph."""
    raw = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def bindings(target: Any) -> list[list[str]]:
    check(type(target) is list and target, "缺少节点绑定")
    pairs = [target] if isinstance(target[0], str) else target
    check(all(type(pair) is list and len(pair) == 2 and all(isinstance(s, str) for s in pair)
              for pair in pairs), "节点绑定格式无效")
    return pairs


def _validate_graph(spec: dict[str, Any], graph: dict[str, Any], own: bool) -> None:
    check(type(graph) is dict and graph, "缺少 ComfyUI 图")
    used = set()
    images = set()
    save = False
    for node_id, node in graph.items():
        node_type = node["class_type"]
        check(isinstance(node_type, str) and node_type and type(node["inputs"]) is dict, "节点格式无效")
        if own:
            check(node_type in USER_NODES, f"暂不支持节点 {node_type}")
            if node_type == "LoadImage":
                images.add((node_id, "image"))
            for name, value in node["inputs"].items():
                if name in MODEL_FIELDS:
                    check(relative_name(value), "模型文件名无效")
                if name == "batch_size":
                    check(type(value) is int and value == 1, "节点批量大小必须为 1，请用数量参数分批生成")
                if name == "filename_prefix":
                    check(node_type == "SaveImage", "只能由保存图片节点设置文件名前缀")
                if type(value) is list:
                    check(len(value) == 2 and value[0] in graph and type(value[1]) is int, "节点连线无效")
                else:
                    check(type(value) in (str, int, float, bool), "节点输入无效")
        if node_type == "SaveImage":
            save = True
    check(save, "工作流缺少保存图片节点")

    def verify(target: Any, image: bool = False) -> None:
        for node_id, name in bindings(target):
            check(node_id in graph and name in graph[node_id]["inputs"], f"找不到节点或字段 {node_id} · {name}")
            check((node_id, name) not in used, f"重复绑定 {node_id} · {name}")
            check(not isinstance(graph[node_id]["inputs"][name], list), "已连线的字段不能作为参数")
            if image:
                check(name == "image" and graph[node_id]["class_type"] == "LoadImage", "图片需绑定到加载图片节点")
                images.discard((node_id, name))
            else:
                check(name not in MODEL_FIELDS | {"image", "filename_prefix", "batch_size"}, f"不能修改字段 {name}")
            used.add((node_id, name))

    for slot in spec["inputs"]:
        verify(slot["bind"], image=True)
    check(not images, "加载图片节点必须绑定输入图")
    if spec["prompt"] is not None:
        verify(spec["prompt"]["bind"])
    for param in spec["params"]:
        if param["type"] == "ratio":
            for dim in ("width", "height"):
                verify(param["bind"][dim])
        elif param["type"] == "loras":
            chain = spec["lora_chain"]
            check(chain["loader_class"] == "LoraLoaderModelOnly" and chain["model_source"][0] in graph
                  and chain["target_field"] == "model" and chain["target_field"] in graph[chain["target_node"]]["inputs"]
                  and type(chain.get("start_node_id", 100)) is int, "LoRA 绑定无效")
        elif param["type"] != "count":
            verify(param["bind"])


@dataclass(frozen=True)
class WorkflowTemplate:
    """A parsed declaration and graph, with origin controlled by the registry."""

    spec: dict[str, Any]
    graph: dict[str, Any] | None
    content_hash: str
    own: bool = False
    reason: str = ""

    @property
    def id(self) -> str:
        return self.spec["id"]

    @property
    def name(self) -> str:
        return self.spec["name"]

    @property
    def engine(self) -> str:
        return self.spec["engine"]

    @property
    def kind(self) -> str:
        return self.spec["kind"]

    @property
    def is_default(self) -> bool:
        return not self.own and bool(self.spec.get("default"))

    @property
    def min_free_vram_mib(self) -> int:
        return self.spec.get("vram", {}).get("min_free_mib", 0)

    @property
    def required_nodes(self) -> list[str]:
        return list(dict.fromkeys([*self.spec.get("required_nodes", []),
                                   *(n["class_type"] for n in (self.graph or {}).values())]))

    @property
    def required_models(self) -> list[dict[str, Any]]:
        return self.spec.get("required_models", [])

    def to_option_dict(self) -> dict[str, Any]:
        """Share only public control metadata with the UI and tools."""
        def public(item):
            return {k: v for k, v in item.items() if k in (
                "label", "key", "type", "hint", "required", "group", "short", "help", "default",
                "min", "max", "unit", "step", "options", "when", "words", "values")}

        spec = self.spec
        model = spec.get("model")
        vram = spec.get("vram", {})
        return {
            "id": self.id, "name": self.name, "engine": self.engine, "kind": self.kind,
            "own": self.own, "disabled": bool(self.reason), "reason": self.reason,
            "editable": self.own and spec.get("imported") is True,
            "default": self.is_default, "content_hash": self.content_hash,
            "about": spec.get("about", ""), "icon": spec.get("icon", "puzzle"),
            "model": {"id": model["id"], "name": model["name"]} if model else None,
            "vram": {k: v for k, v in vram.items() if k in ("min_free_mib", "measured")},
            "inputs": [public(item) for item in spec["inputs"]],
            "prompt": public(spec["prompt"]) if spec["prompt"] is not None else None,
            "params": [public(item) for item in spec["params"]],
        }

    def snapshot(self) -> dict[str, Any]:
        return {"spec": self.spec, "graph": self.graph, "own": self.own}

    def dimensions(self, params: dict[str, Any]) -> tuple[int, int]:
        for item in self.spec["params"]:
            if item["type"] == "ratio":
                for ratio, width, height in item["options"]:
                    if params.get(item["key"]) == ratio:
                        return width, height
        return 0, 0

    def engine_values(self, params: dict[str, Any]) -> dict[str, Any]:
        values = params.copy()
        for item in self.spec["params"]:
            key = item["key"]
            if key in params and item["type"] == "switch" and "values" in item:
                values[key] = item["values"][0 if params[key] else 1]
        return values


def parse_template(spec: dict[str, Any], graph: dict[str, Any] | None, *, own: bool = False) -> WorkflowTemplate:
    """Validate a file or queued snapshot before any engine receives it."""
    try:
        check(safe_key(spec["id"]) and isinstance(spec["name"], str) and spec["name"].strip(), "工作流编号或名称无效")
        engine = spec["engine"]
        check(engine in ("comfyui", "tela", "mock") and (not own or engine == "comfyui"), "工作流引擎无效")
        check(spec["kind"] in ("image", "video") and (engine == "mock" or spec["kind"] == ("video" if engine == "tela" else "image")), "工作流类型无效")
        if spec.get("model") is not None:
            check(safe_key(spec["model"]["id"]) and isinstance(spec["model"]["name"], str), "模型名称无效")
        for field in ("about", "icon"):
            check(isinstance(spec.get(field, ""), str), "工作流说明无效")
        validate_controls(spec)
        if engine == "comfyui":
            _validate_graph(spec, graph, own)
        if engine == "tela":
            check(graph is None and all(relative_name(spec["tela"][k]) for k in ("checkpoint", "text_encoder")),
                  "视频工作流配置无效")
        check(isinstance(spec.get("required_nodes", []), list) and isinstance(spec.get("required_models", []), list), "依赖声明无效")
        for node in spec.get("required_nodes", []):
            check(isinstance(node, str) and (not own or node in USER_NODES), "节点依赖无效")
        for model in spec.get("required_models", []):
            check(relative_name(model["filename"]) and relative_name(model["target_dir"]), "模型路径无效")
            if engine == "comfyui":
                check(isinstance(model["node_type"], str) and isinstance(model["input_field"], str), "模型节点无效")
        digest = canonical_json_hash({"spec": spec, "graph": graph})
        template = WorkflowTemplate(spec, graph, digest, own)
        measured = spec.get("vram", {}).get("measured", {})
        check(type(measured) is dict and all(type(v) in (int, float, str) for v in measured.values()), "实测数据无效")
        check(type(template.min_free_vram_mib) is int and template.min_free_vram_mib >= 0, "显存设置无效")
        return template
    except CoreError as exc:
        raise CoreError("invalid_workflow", exc.message) from exc
    except (KeyError, TypeError, IndexError, AttributeError, ValueError, RecursionError) as exc:
        raise CoreError("invalid_workflow", "工作流声明不完整或格式有误") from exc


def _read_json(directory: pathlib.Path, name: str, *, own: bool) -> dict[str, Any]:
    check(relative_name(name) and "/" not in name and "\\" not in name and name.endswith(".json"), "工作流文件名无效")
    path = directory / name
    check(not path.is_symlink() and path.resolve().parent == directory.resolve() and path.is_file()
          and (not own or path.stat().st_nlink == 1) and path.stat().st_size <= 8 * 1024 * 1024, "工作流文件不可用")
    value = json.loads(path.read_text(encoding="utf-8-sig"))
    check(isinstance(value, dict), "工作流格式无效")
    return value


def load_workflows(
    directory: pathlib.Path = WORKFLOWS_DIR, *, engine: str | None = None,
    kind: str | None = None, user_dir: pathlib.Path | None = None,
) -> list[WorkflowTemplate]:
    """Isolate invalid files without allowing duplicates to shadow bundled workflows."""
    templates: dict[str, WorkflowTemplate] = {}
    roots = [(directory, False)]
    if user_dir is not None and not user_dir.is_symlink() and not user_dir.is_junction():
        roots.append((user_dir, True))
    for root, own in roots:
        for path in sorted(root.glob("*.spec.json")):
            spec = {}
            try:
                spec = _read_json(root, path.name, own=own)
                graph = _read_json(root, spec["graph_file"], own=own) if "graph_file" in spec else None
                tpl = parse_template(spec, graph, own=own)
                check(tpl.id not in templates, "工作流编号重复")
            except (CoreError, ValueError, OSError, RecursionError, RuntimeError) as exc:
                reason = exc.message if isinstance(exc, CoreError) else "工作流文件无法读取"
                identifier = spec.get("id")
                if not safe_key(identifier) or identifier in templates:
                    identifier = "invalid_" + canonical_json_hash(path.name)[:16]
                while identifier in templates:
                    identifier = "invalid_" + canonical_json_hash(identifier)[:16]
                name = spec.get("name")
                if isinstance(name, str):
                    name = name.encode("utf-8", "replace").decode("utf-8")
                fallback = {"id": identifier, "name": name if isinstance(name, str) else path.name[:-10],
                            "kind": "video" if spec.get("kind") == "video" else "image",
                            "engine": "tela" if not own and spec.get("engine") == "tela" else "comfyui",
                            "inputs": [], "params": [], "prompt": None}
                tpl = WorkflowTemplate(fallback, None, "", own, reason)
            templates[tpl.id] = tpl
    return [t for t in templates.values() if (engine is None or t.engine == engine)
            and (kind is None or t.kind == kind)]


def get_workflow(
    workflow_id: str, *, engine: str | None = None, kind: str | None = None,
    directory: pathlib.Path = WORKFLOWS_DIR, user_dir: pathlib.Path | None = None,
) -> WorkflowTemplate:
    """Resolve one enabled declaration."""
    for tpl in load_workflows(directory, engine=engine, kind=kind, user_dir=user_dir):
        if tpl.id == workflow_id:
            if tpl.reason:
                raise CoreError("invalid_workflow", tpl.reason)
            return tpl
    raise CoreError("workflow_not_found", f"找不到工作流模板：{workflow_id}")


def compile_comfyui_graph(
    template: WorkflowTemplate, params: dict[str, Any], *, prompt: str,
    inputs: dict[str, str], filename_prefix: str,
) -> dict[str, Any]:
    """Apply declared bindings to a fresh graph, reserving file fields for the adapter."""
    graph = copy.deepcopy(template.graph)
    check(graph is not None, "缺少 ComfyUI 图")

    def assign(target, value):
        for node, field in bindings(target):
            graph[node]["inputs"][field] = value

    for node in graph.values():
        if node["class_type"] == "SaveImage":
            node["inputs"]["filename_prefix"] = filename_prefix
    spec = template.spec
    if spec["prompt"] is not None:
        assign(spec["prompt"]["bind"], prompt)
    for slot in spec["inputs"]:
        # An optional, unfilled slot must never read a filename embedded in an imported graph.
        assign(slot["bind"], inputs.get(slot["key"], ""))
    values = template.engine_values(params)
    for item in spec["params"]:
        key = item["key"]
        if key not in values or item["type"] == "count":
            continue
        if item["type"] == "ratio":
            width, height = template.dimensions(params)
            assign(item["bind"]["width"], width)
            assign(item["bind"]["height"], height)
        elif item["type"] == "loras":
            chain = spec["lora_chain"]
            model = chain["model_source"]
            next_id = chain.get("start_node_id", 100)
            for lora in values[key]:
                while str(next_id) in graph:
                    next_id += 1
                graph[str(next_id)] = {
                    "class_type": chain["loader_class"],
                    "inputs": {"model": model, "lora_name": lora["name"], "strength_model": lora["weight"]},
                }
                model = [str(next_id), 0]
                next_id += 1
            graph[chain["target_node"]]["inputs"][chain["target_field"]] = model
        else:
            assign(item["bind"], values[key])
    return graph
