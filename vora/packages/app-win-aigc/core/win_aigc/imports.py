"""Short-lived workflow import sessions. Clients may edit labels and placement, never bindings or paths."""

from __future__ import annotations

import copy
import json
import os
import pathlib
import re
import threading
import time
import uuid
from dataclasses import dataclass

from win_aigc.engines.comfyui import ComfyUIEngine
from win_aigc.errors import CoreError
from win_aigc.gpu import retry_win_fs
from win_aigc.queue import JobQueue
from win_aigc.workflows import WorkflowTemplate, _read_json, bindings, get_workflow, parse_template
from win_aigc.workflows.inspect import inspect_graph, read_graph
from win_aigc.workflows.parameters import check, safe_key


@dataclass
class Draft:
    template: WorkflowTemplate
    editing: bool
    job_id: str | None = None


def _customize(template, fields):
    check(type(fields) is dict and fields.keys() == {"name", "inputs", "params"}, "工作流设置无效")
    spec = copy.deepcopy(template.spec)
    check(isinstance(fields["name"], str) and 0 < len(fields["name"].strip()) <= 64, "请填写工作流名称")
    spec["name"] = fields["name"].strip()
    for section, option in (("inputs", "required"), ("params", "group")):
        rows = fields[section]
        check(type(rows) is dict and rows.keys() == {item["key"] for item in spec[section]}, "工作流字段已改变")
        for item in spec[section]:
            row = rows[item["key"]]
            check(type(row) is dict and row.keys() == {"label", option}, "工作流字段无效")
            check(isinstance(row["label"], str) and len(row["label"]) <= 64, "字段名称无效")
            item.update(row)
            item["label"] = row["label"].strip()
    return parse_template(spec, template.graph, own=True)


def _write(path: pathlib.Path, data: dict, *, replace: bool = False):
    """Publish complete files only, refusing collisions on both create and undo."""
    raw = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False).encode("utf8")
    check(len(raw) <= 8 * 1024 * 1024, "工作流文件过大")
    temporary = path.parent / (uuid.uuid4().hex + ".tmp")
    stream = temporary.open("xb")
    try:
        with stream:
            stream.write(raw)
        if replace:
            retry_win_fs(lambda: os.replace(temporary, path))
        elif os.name == "nt":
            retry_win_fs(lambda: os.rename(temporary, path))
        else:
            retry_win_fs(lambda: os.link(temporary, path))
    finally:
        retry_win_fs(lambda: temporary.unlink(missing_ok=True))


class WorkflowImports:
    """The queue owns running jobs. A dialog holds the only capability to save its checked graph."""

    def __init__(self, queue: JobQueue):
        self.queue = queue
        self.root = queue.store.db_path.parent / "workflows"
        self.lock = threading.RLock()
        self.drafts: dict[str, Draft] = {}
        self.deleted: dict[str, tuple[WorkflowTemplate, float]] = {}

    def _directory(self):
        self.root.mkdir(exist_ok=True)
        check(not self.root.is_symlink() and not self.root.is_junction()
              and self.root.resolve().parent == self.queue.store.db_path.parent, "工作流目录不可用")

    def _existing(self, identifier, digest):
        check(isinstance(identifier, str) and re.fullmatch(r"imported_[a-f0-9]{32}", identifier),
              "只能编辑通过导入窗口保存的工作流")
        self._directory()
        spec = _read_json(self.root, identifier + ".spec.json", own=True)
        check(spec.get("id") == identifier and spec.get("imported") is True
              and spec.get("graph_file") == identifier + ".json", "工作流文件与编号不匹配")
        graph = _read_json(self.root, identifier + ".json", own=True)
        template = parse_template(spec, graph, own=True)
        check(template.content_hash == digest and get_workflow(identifier, user_dir=self.root).content_hash == digest,
              "工作流已变化，请重新检查")
        return template

    def _install(self, template):
        self._directory()
        graph_file = self.root / (template.id + ".json")
        _write(graph_file, template.graph)
        try:
            _write(self.root / (template.id + ".spec.json"), template.spec)
        except (OSError, CoreError):
            retry_win_fs(graph_file.unlink)
            raise

    def _open(self, template, editing):
        check(len(self.drafts) < 16, "导入窗口过多，请关闭后再试")
        token = "trial_" + uuid.uuid4().hex
        origin = {}
        for section in ("inputs", "params"):
            for item in template.spec[section]:
                if item["type"] == "count":
                    origin[item["key"]] = "生成队列"
                    continue
                parts = []
                for node, field in bindings(item.get("bind")):
                    kind = template.graph[node]["class_type"]
                    parts.append(f"加载图像 #{node}" if section == "inputs" else f"{kind} #{node} · {field}")
                origin[item["key"]] = "、".join(parts)
        prompt = ""
        if template.spec["prompt"]:
            node, field = bindings(template.spec["prompt"]["bind"])[0]
            prompt = template.graph[node]["inputs"][field]
        self.drafts[token] = Draft(template, editing)
        return {"id": token, "flow": template.to_option_dict(), "origin": origin, "prompt": prompt,
                "models": [item["filename"] for item in template.required_models]}

    def upload(self, token, data):
        with self.lock:
            check(token in self.drafts, "请重新打开导入窗口")
            return self.queue.store.ingest_image_bytes(data, origin=token)

    def handle(self, action: str, body: dict) -> dict:
        try:
            if action == "inspect":
                check(body.keys() == {"json", "name"}, "请选择工作流文件")
                graph = read_graph(body["json"])
                engine = self.queue.engines.get("comfyui")
                check(isinstance(engine, ComfyUIEngine), "请先打开 ComfyUI，再导入工作流")
                template, missing = inspect_graph(graph, body["name"], engine.node_catalog())
                if missing:
                    return {"missing": missing}
                with self.lock:
                    return self._open(template, False)
            with self.lock:
                return self._action(action, body)
        except (KeyError, TypeError, ValueError, IndexError, AttributeError, RecursionError) as exc:
            raise CoreError("invalid_workflow", "工作流或节点信息无效，请检查导出文件") from exc
        except OSError as exc:
            raise CoreError("invalid_workflow", "工作流文件不可用，请检查文件和目录权限") from exc

    def _action(self, action, body):
        token = body.get("id")
        check(safe_key(token), "工作流编号无效")
        if action == "edit":
            check(body.keys() == {"id", "hash"}, "请指定工作流版本")
            return self._open(self._existing(token, body["hash"]), True)
        if action == "undo":
            check(body.keys() == {"id"} and token in self.deleted and self.deleted[token][1] > time.monotonic(),
                  "无法撤销这次删除")
            template, _ = self.deleted[token]
            self._install(template)
            del self.deleted[token]
            return {"flow": template.to_option_dict()}
        draft = self.drafts.get(token)
        if action == "close":
            check(body.keys() == {"id"}, "请指定导入窗口")
            if draft:
                self.queue.discard_trial(token, draft.job_id)
                del self.drafts[token]
            return {}
        check(draft is not None, "导入已结束，请重新打开导入窗口")
        template = draft.template
        job = self.queue.store.get_job(draft.job_id) if draft.job_id else None
        if action == "trial":
            check(not draft.editing and body.keys() == {"id", "fields", "params", "inputs", "prompt"}, "试跑设置无效")
            if not job or job["status"] in ("failed", "canceled"):
                configured = _customize(template, body["fields"])
                job = self.queue.submit_trial(token, configured, body["prompt"], body["params"], body["inputs"])
                draft.job_id = job["id"]
        if action in ("status", "trial"):
            check(job and (action == "trial" or body.keys() == {"id"}), "请先试跑一次")
            return {key: job[key] for key in ("status", "asset_id", "progress", "queue_reason", "error_detail",
                                              "started_at", "finished_at")}
        if draft.editing:
            self._existing(template.id, template.content_hash)
        if action == "delete":
            check(draft.editing and body.keys() == {"id"}, "只能删除已导入的工作流")
            spec_path = self.root / (template.id + ".spec.json")
            retry_win_fs(spec_path.unlink)
            try:
                retry_win_fs((self.root / (template.id + ".json")).unlink)
            except OSError:
                _write(spec_path, template.spec)
                raise
            self.deleted = {k: v for k, v in self.deleted.items() if v[1] > time.monotonic()}
            self.deleted[token] = (template, time.monotonic() + 60)
            return {}
        check(action == "save" and body.keys() == {"id", "fields"}, "工作流设置无效")
        result = _customize(template, body["fields"])
        if draft.editing:
            _write(self.root / (template.id + ".spec.json"), result.spec, replace=True)
        else:
            check(job and job["status"] == "succeeded" and job["asset_id"], "请先成功试跑一次")
            self._install(result)
        return {"flow": result.to_option_dict()}
