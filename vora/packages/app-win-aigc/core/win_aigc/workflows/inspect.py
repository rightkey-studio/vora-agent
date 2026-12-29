"""Build declarations from exported API prompts and the running ComfyUI's node metadata."""

from __future__ import annotations

import json
import math
import re
import uuid
from fractions import Fraction

from win_aigc.errors import CoreError
from win_aigc.workflows import USER_NODES, parse_template
from win_aigc.workflows.parameters import MAX_SEED, check, numeric, relative_name, safe_key

EXPORT = "请在 ComfyUI 的「工作流」菜单选择「导出（API）」，再选择导出的 JSON 文件"
FOLDERS = {
    "ckpt_name": "checkpoints", "unet_name": "diffusion_models", "model_name": "upscale_models",
    "clip_name": "text_encoders", "clip_name1": "text_encoders", "clip_name2": "text_encoders",
    "vae_name": "vae", "lora_name": "loras",
}
LABELS = {
    "steps": "步数", "seed": "随机种子", "noise_seed": "随机种子", "cfg": "提示词强度",
    "sampler_name": "采样器", "scheduler": "调度器", "denoise": "重绘幅度", "width": "宽度",
    "height": "高度", "blend_factor": "融合强度", "blend_mode": "混合模式", "scale_by": "缩放倍数",
    "upscale_method": "缩放方法", "crop": "裁切", "device": "设备", "weight_dtype": "权重精度",
    "text": "提示词", "megapixels": "百万像素", "resolution_steps": "对齐步长", "type": "类型",
    "strength_model": "模型强度", "strength_clip": "文本编码强度", "blur_radius": "模糊半径",
    "sharpen_radius": "锐化半径", "sigma": "标准差", "alpha": "强度", "colors": "颜色数",
    "dither": "抖动", "shift": "偏移", "value": "取值",
}


def _unique(items):
    result = dict(items)
    check(len(result) == len(items), "工作流里有重复的节点或字段")
    return result


def read_graph(text: str) -> dict:
    """Accept only the node map, never a path, UI document or HTTP request envelope."""
    check(isinstance(text, str) and 0 < len(text) <= 1024 * 1024, EXPORT)
    try:
        graph = json.loads(text.lstrip("\ufeff"), object_pairs_hook=_unique)
    except (ValueError, RecursionError) as exc:
        raise CoreError("invalid_workflow", EXPORT) from exc
    check(type(graph) is dict and graph and "nodes" not in graph and len(graph) <= 512, EXPORT)
    for key, node in graph.items():
        check(re.fullmatch(r"[\w:-]{1,128}", key) and type(node) is dict and type(node.get("inputs")) is dict
              and isinstance(node.get("class_type"), str) and 0 < len(node["class_type"]) <= 160, EXPORT)
        check(not re.search("video|animated|savegif|savewebm", node["class_type"], re.I),
              "暂不支持输出视频的工作流，请选择输出图片的工作流")
    check(any(node["class_type"] == "SaveImage" for node in graph.values()),
          "暂不支持没有保存图片节点的工作流，请在 ComfyUI 添加 SaveImage 后重新导出")
    return graph


def choices(field: list) -> list:
    """Legacy combo nodes wrap their options in an array. New nodes identify COMBO explicitly."""
    if field and isinstance(field[0], list):
        return field[0]
    if len(field) > 1 and field[0] == "COMBO" and isinstance(field[1], dict):
        options = field[1].get("options")
        if isinstance(options, list):
            return options
    return []


def _parameter(name, value, field, title):
    kind = field[0]
    meta = field[1] if len(field) > 1 and type(field[1]) is dict else {}
    group = "hidden" if name in ("device", "weight_dtype", "type") else "more" if meta.get("advanced") else "main"
    label = LABELS.get(name, name) if name != "value" or not title else title
    param = {"label": label[:32], "group": group, "default": value}
    if kind in ("INT", "FLOAT"):
        if name in ("seed", "noise_seed"):
            check(type(value) is int and value >= 0, "随机种子无效")
            return {**param, "type": "seed", "group": "more", "default": value if value <= MAX_SEED else None}
        lo, hi = meta.get("min", -MAX_SEED), meta.get("max", MAX_SEED)
        step = meta.get("step", 1 if kind == "INT" else 0.01)
        check(numeric(value) and numeric(step) and step > 0 and (kind != "INT" or type(value) is int),
              f"{label}的数值无效")
        lo, hi = max(lo, -MAX_SEED), min(hi, MAX_SEED)
        # Custom ComfyUI widgets can export finer decimals than their arrow increment.
        delta, increment = Fraction(str(value)) - Fraction(str(lo)), Fraction(str(step))
        if delta % increment:
            check(kind == "FLOAT", f"{label}的步长不匹配")
            unit = math.lcm(delta.denominator, increment.denominator)
            step = math.gcd(int(delta * unit), int(increment * unit)) / unit
        return {**param, "type": "number", "min": lo, "max": hi, "step": step}
    if kind == "BOOLEAN":
        return {**param, "type": "switch"}
    if kind == "STRING":
        return {**param, "type": "text"}
    options = choices(field)
    check(options, f"暂不支持字段 {name}，请在 ComfyUI 中检查连线")
    return {**param, "type": "choice", "options": [[option, str(option)] for option in options]}


def inspect_graph(graph: dict, name: str, info: dict) -> tuple:
    """Report all missing dependencies before deriving controls. File fields stay adapter-owned."""
    check(isinstance(name, str) and name.strip() and len(name) <= 64, "请填写工作流名称")
    missing, models = {}, []
    for node in graph.values():
        kind = node["class_type"]
        if kind not in info:
            missing[kind] = {"type": "node", "name": kind, "where": "请检查 ComfyUI 的节点清单，更新或安装后重启 ComfyUI"
                             if kind in USER_NODES else "请检查 ComfyUI 的 custom_nodes 目录，当前版本暂不支持此节点"}
        fields = info.get(kind, {}).get("input", {})
        for field, value in node["inputs"].items():
            if field not in FOLDERS:
                continue
            check(relative_name(value), "模型文件名无效，请使用 ComfyUI 清单中的相对名称")
            options = choices(fields.get("required", {}).get(field) or fields.get("optional", {}).get(field) or [])
            match = next((opt for opt in options if isinstance(opt, str) and
                          opt.replace("\\", "/") == value.replace("\\", "/")), None)
            folder = "models/" + FOLDERS[field]
            if match is None:
                missing[(folder, value)] = {"type": "model", "name": value, "where": "放到 ComfyUI 的 " + folder}
            else:
                node["inputs"][field] = match
                models.append({"node_type": kind, "input_field": field, "filename": match, "target_dir": folder})
    if missing:
        return None, list(missing.values())
    flow_id = "imported_" + uuid.uuid4().hex
    inputs, params, prompt = [], [], None
    positive = [node["inputs"]["positive"] for node in graph.values() if "positive" in node["inputs"]]
    normalized = {}
    for node_id, node in graph.items():
        kind, values = node["class_type"], node["inputs"]
        check(kind in USER_NODES, f"暂不支持节点 {kind}，只能导入受支持的本机图片节点")
        desc = info[kind]["input"]
        fields = {**desc.get("required", {}), **desc.get("optional", {})}
        title = node.get("_meta", {}).get("title", "") if isinstance(node.get("_meta"), dict) else ""
        title = title.strip()[:32] if isinstance(title, str) else ""
        normalized[node_id] = {"class_type": kind, "inputs": values}
        if kind == "LoadImage":
            values["image"] = ""
            inputs.append({"key": f"image_{len(inputs) + 1}", "label": title or f"图片{len(inputs) + 1}",
                           "type": "image", "required": True, "bind": [node_id, "image"]})
        if kind == "SaveImage":
            values["filename_prefix"] = "win_aigc"
        for field, value in values.items():
            check(safe_key(field) and field in fields, f"请检查 {kind} 的字段 {field}")
            if field in FOLDERS or (kind == "LoadImage" and field == "image") or field == "filename_prefix":
                continue
            if field == "batch_size":
                check(type(value) is int and 1 <= value <= 8, "请把批量大小设为 1 到 8，再导出工作流")
                previous = next((item for item in params if item["type"] == "count"), None)
                check(previous is None or previous["default"] == value, "请把批量大小设为相同的值，再导出工作流")
                if not previous:
                    params.append({"type": "count", "key": "count", "label": "数量", "default": value,
                                   "min": 1, "max": 8, "short": "{}张"})
                values[field] = 1
                continue
            if isinstance(value, list):
                check(len(value) == 2 and isinstance(value[0], str) and value[0] in graph
                      and type(value[1]) is int and value[1] >= 0, f"{kind} 的连线无效")
                continue
            if kind == "CLIPTextEncode" and field == "text" and [node_id, 0] in positive and not prompt:
                check(isinstance(value, str) and len(value) <= 10000, "提示词无效")
                prompt = {"hint": "想画什么", "required": False, "bind": [node_id, field]}
                continue
            param = _parameter(field, value, fields[field], title)
            key = "sampler" if field == "sampler_name" else field
            if key == "count" or key.startswith("image_"):
                key = "param_" + key
            if any(p["key"] == key for p in params):
                key = f"{key}_{len(params) + 1}"
            params.append({**param, "key": key, "bind": [node_id, field]})
    spec = {"id": flow_id, "name": name.strip(), "about": "我导入的", "engine": "comfyui", "kind": "image",
            "graph_file": flow_id + ".json", "imported": True, "required_models": models,
            "inputs": inputs, "params": params, "prompt": prompt}
    return parse_template(spec, normalized, own=True), []
