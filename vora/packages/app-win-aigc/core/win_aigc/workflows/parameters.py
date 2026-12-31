"""Declaration validation shared by the queue, CLI and engine adapters."""

from __future__ import annotations

import math
import pathlib
import random
import re
from fractions import Fraction
from typing import Any

from win_aigc import h3
from win_aigc.errors import CoreError

MAX_SEED = 2**53 - 1
CONTROLS = {"ratio", "number", "count", "choice", "switch", "text", "seed", "loras"}
KEY = re.compile(r"[A-Za-z0-9_-]{1,128}")


def check(condition: Any, message: str) -> None:
    if not condition:
        raise CoreError("invalid_params", message)


def safe_key(value: Any) -> bool:
    return (isinstance(value, str) and KEY.fullmatch(value) is not None
            and value not in ("__proto__", "prototype", "constructor"))


def relative_name(value: Any) -> bool:
    """Reject Windows device names, drives, UNC, absolute paths, traversal and ADS on all hosts."""
    if not isinstance(value, str) or not value or len(value) > 512:
        return False
    parts = value.replace("\\", "/").split("/")
    return all(part and part == part.strip() and not part.endswith(".")
               and not re.search(r'[\x00-\x1f<>:"|?*]', part)
               and not pathlib.PureWindowsPath(part).is_reserved() for part in parts)


def numeric(value: Any) -> bool:
    return type(value) in (int, float) and abs(value) <= MAX_SEED and math.isfinite(value)


def scalar(value: Any) -> bool:
    return numeric(value) or type(value) is bool or (isinstance(value, str) and len(value) <= 4096 and "\0" not in value)


def same(a: Any, b: Any) -> bool:
    return (type(a) is type(b) or (numeric(a) and numeric(b))) and a == b


def validate_value(control: dict[str, Any], value: Any) -> Any:
    kind, label = control["type"], control["label"]
    if kind in ("number", "count"):
        lo, hi = control["min"], control["max"]
        step = control.get("step", 1)
        check(numeric(value) and lo <= value <= hi, f"{label}必须在 {lo} 至 {hi} 之间")
        if kind == "count":
            check(type(value) is int, f"{label}必须是整数")
        check((Fraction(str(value)) - Fraction(str(lo))) % Fraction(str(step)) == 0, f"{label}步长为 {step}")
    elif kind in ("choice", "ratio"):
        check(any(same(value, option[0]) for option in control["options"]), f"{label}不在可选范围内")
    elif kind == "switch":
        check(type(value) is bool, f"{label}必须为开或关")
    elif kind == "seed":
        check(value is None or value == "" or (type(value) is int and 0 <= value <= MAX_SEED),
              f"{label}必须是 0 至 {MAX_SEED} 的整数，留空则随机")
    elif kind == "text":
        check(isinstance(value, str) and scalar(value), f"{label}必须是不超过 4096 字的文字")
    elif kind == "loras":
        check(isinstance(value, list) and len(value) <= control["max"], f"{label}最多选 {control['max']} 个")
        result = []
        for item in value:
            check(isinstance(item, dict) and not item.keys() - {"name", "weight"}
                  and relative_name(item.get("name")), f"{label}文件名无效")
            weight = item.get("weight", 1)
            check(numeric(weight) and -4 <= weight <= 4, f"{label}权重必须在 -4 至 4 之间")
            result.append({"name": item["name"], "weight": weight})
        return result
    else:
        raise CoreError("invalid_workflow", "更新 Vora 后可用")
    return value


def validate_controls(spec: dict[str, Any]) -> None:
    inputs, params, prompt = spec["inputs"], spec["params"], spec["prompt"]
    check(type(inputs) is list and type(params) is list and len(inputs) <= 64 and len(params) <= 64, "输入或参数列表无效")
    keys = set()
    for item in [*inputs, *params]:
        key = item.get("key")
        check(safe_key(key) and key not in keys, "输入或参数编号无效或重复")
        keys.add(key)
        check(isinstance(item["label"], str) and item["label"].strip(), f"{key} 缺少名称")
    if any(item["type"] != "image" for item in inputs) or any(item["type"] not in CONTROLS for item in params):
        raise CoreError("invalid_workflow", "更新 Vora 后可用")
    check(prompt is None or (isinstance(prompt, dict) and isinstance(prompt["hint"], str)), "提示词声明无效")
    for item in [*inputs, *([prompt] if prompt is not None else [])]:
        check(type(item.get("required", False)) is bool, "必填声明无效")
    unique = set()
    by_key = {item["key"]: item for item in params}
    for item in params:
        kind, label = item["type"], item["label"]
        if kind in ("count", "loras", "ratio"):
            check(kind not in unique, f"{label}只能声明一次")
            unique.add(kind)
        check(item.get("group", "main") in ("main", "more", "hidden"), f"{label}分组无效")
        for field in ("unit", "short", "hint", "help"):
            check(isinstance(item.get(field, ""), str), f"{label}说明无效")
        if kind in ("number", "count"):
            lo, hi = item["min"], item["max"]
            check(numeric(lo) and numeric(hi) and lo <= hi, f"{label}范围无效")
            if kind == "count":
                check(type(lo) is int and type(hi) is int and 1 <= lo <= hi <= 8
                      and item.get("step", 1) == 1 and "bind" not in item, f"{label}须为 1 至 8，不能绑定节点")
            else:
                check(numeric(item["step"]) and item["step"] > 0, f"{label}步长无效")
        elif kind in ("choice", "ratio"):
            options = item["options"]
            check(type(options) is list and 0 < len(options) <= 4096, f"{label}需要选项")
            seen = set()
            for option in options:
                check(type(option) is list and option and scalar(option[0]), f"{label}选项无效")
                identity = (type(option[0]) is bool, option[0])
                check(identity not in seen, f"{label}选项重复")
                seen.add(identity)
                if kind == "ratio":
                    check(len(option) == 3 and isinstance(option[0], str)
                          and all(type(d) is int and 1 <= d <= 8192 for d in option[1:]), f"{label}尺寸无效")
                else:
                    check(len(option) == 2 and isinstance(option[1], str), f"{label}缺少选项名称")
        elif kind == "switch":
            for field in ("values", "words"):
                pair = item.get(field, ["开", "关"])
                check(type(pair) is list and len(pair) == 2 and all(scalar(v) for v in pair)
                      and (field == "values" or all(isinstance(v, str) for v in pair)), f"{label}开关选项无效")
        elif kind == "loras":
            check(type(item["max"]) is int and 1 <= item["max"] <= 16 and "bind" not in item, f"{label}上限无效")
        elif kind == "seed" and item.get("group") == "hidden":
            check(type(item.get("default")) is int, f"隐藏{label}时需要固定的默认值")
        if kind not in ("loras", "seed") or "default" in item or item.get("group") == "hidden":
            validate_value(item, item["default"])

    visiting, checked = set(), set()

    def visit(key: str) -> None:
        if key in checked:
            return
        check(key not in visiting, "参数显示条件形成循环")
        visiting.add(key)
        for parent, choices in by_key[key].get("when", {}).items():
            check(parent in by_key and type(choices) is list and choices, "参数显示条件无效")
            visit(parent)
            for choice in choices:
                validate_value(by_key[parent], choice)
        visiting.remove(key)
        checked.add(key)

    for key in by_key:
        visit(key)


def resolve(spec: dict[str, Any], prompt: str, params: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    """Resolve defaults and conditions before materializing a seed for each output."""
    check(isinstance(prompt, str) and len(prompt) <= 10000 and "\0" not in prompt, "提示词无效")
    if spec["prompt"] is None:
        check(not prompt, "该工作流不接受提示词")
    elif spec["prompt"].get("required"):
        check(prompt.strip(), "提示词不能为空")
    if (spec.get("id") == h3.WORKFLOW and isinstance(params, dict) and "frames" in params
            and any(item["key"] == "seconds" for item in spec["params"])):
        check("seconds" not in params and isinstance(params["frames"], str)
              and params["frames"] in h3.LEGACY_SECONDS, "请按秒设置时长")
        params = params.copy()
        params["seconds"] = h3.LEGACY_SECONDS[params.pop("frames")]
    for data, group, label in ((inputs, "inputs", "图片输入"), (params, "params", "参数")):
        check(isinstance(data, dict), f"{label}必须是对象")
        unknown = data.keys() - {item["key"] for item in spec[group]}
        if unknown:
            raise CoreError("invalid_params", f"不支持的{label}：{next(iter(unknown))}")
    for slot in spec["inputs"]:
        if slot.get("required"):
            check(slot["key"] in inputs, f"请添加{slot['label']}")

    by_key = {item["key"]: item for item in spec["params"]}
    result: dict[str, Any] = {}
    skipped = set()

    def apply(key: str) -> bool:
        if key in skipped:
            return False
        if key in result:
            return True
        item = by_key[key]
        label = item["label"]
        for parent, choices in item.get("when", {}).items():
            if not apply(parent) or not any(same(result[parent], v) for v in choices):
                check(key not in params, f"当前设置下不能提交{label}")
                skipped.add(key)
                return False
        default = item.get("default", [] if item["type"] == "loras" else None)
        value = params.get(key, default)
        if item.get("group") == "hidden":
            check(key not in params or same(value, default), f"{label}不能修改")
            value = default
        result[key] = validate_value(item, value)
        return True

    for key in by_key:
        apply(key)
    return result


def split_batch(spec: dict[str, Any], params: dict[str, Any]) -> list[dict[str, Any]]:
    count = next((params[c["key"]] for c in spec["params"] if c["type"] == "count" and c["key"] in params), 1)
    items = [params.copy() for _ in range(count)]
    for control in spec["params"]:
        key = control["key"]
        if control["type"] == "seed" and key in params:
            seed = params[key]
            if seed is None or seed == "":
                seed = random.randint(1, 2**31 - count)
            check(control.get("group") == "hidden" or seed + count - 1 <= MAX_SEED, f"{control['label']}超出范围")
            for index, item in enumerate(items):
                item[key] = seed if control.get("group") == "hidden" else seed + index
    return items
