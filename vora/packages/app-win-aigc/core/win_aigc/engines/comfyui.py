"""ComfyUI HTTP engine adapter (no system proxy on loopback, targeted cancel, VRAM verify)."""

from __future__ import annotations

import io
import json
import logging
import pathlib
import time
import uuid
from typing import Any, Callable

import httpx
from PIL import Image

from win_aigc.engines.base import (
    Engine,
    EngineJobRef,
    EngineOptions,
    EngineProbe,
    GenerateRequest,
    JobKind,
    PollResult,
    ReleaseResult,
    ValidationResult,
)
from win_aigc.engines.progress import ComfyProgress
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, gpu_snapshot, query_gpu, retry_win_fs, wait_for_vram_release
from win_aigc.workflows import MODEL_FIELDS, WorkflowTemplate, compile_comfyui_graph
from win_aigc.workflows.inspect import choices
from win_aigc.workflows.parameters import relative_name

# Exact identifiers emitted by trainers. Names, folders and tags are not evidence of compatibility.
_MODEL_FAMILIES = {"krea2_turbo": "Krea-2", "z_image_turbo": "Z-Image"}
_METADATA_FAMILIES = {
    "krea/krea-2-turbo": "Krea-2", "krea2": "Krea-2", "krea-2/lora": "Krea-2", "krea2/lora": "Krea-2",
    "zimage": "Z-Image", "tongyi-mai/z-image-turbo": "Z-Image",
    "moss_image": "MOSS-Image", "moss-image/lora": "MOSS-Image", "moss/lora": "MOSS-Image",
    "openmoss-team/moss-image-sft": "MOSS-Image", "openmoss/moss-image-sft": "MOSS-Image",
    "qwen/qwen-image-2.1": "Qwen-Image", "qwen_image_2": "Qwen-Image",
}


def trigger_words(metadata: dict[str, Any]) -> str:
    """Accept explicit activation words only, never captions, tag frequencies or file names."""
    for key in ("modelspec.trigger_phrase", "trigger_words", "trainedWords", "activation text"):
        value = metadata.get(key)
        if isinstance(value, list) and all(isinstance(word, str) for word in value):
            value = ", ".join(word.strip() for word in value if word.strip())
        if (isinstance(value, str) and value.isprintable() and value.strip()
                and len(value.encode("utf-16-le", "surrogatepass")) <= 400):
            return value.strip()
    return ""


def _norm_model_name(name: str) -> str:
    return name.replace("\\", "/").strip().lower()


def _extract_choice_list(node_info: dict[str, Any], field_name: str) -> list[str]:
    required = (node_info.get("input") or {}).get("required") or {}
    spec = required.get(field_name) or (node_info.get("input", {}).get("optional") or {}).get(field_name)
    return [str(item) for item in choices(spec)] if isinstance(spec, list) else []


def _format_comfyui_prompt_error(body: dict[str, Any], status_code: int) -> CoreError:
    node_errors = body.get("node_errors") or {}
    missing_items: list[str] = []
    other_items: list[str] = []
    for node_id, nerr in node_errors.items():
        class_type = str(nerr.get("class_type") or f"node:{node_id}")
        for err in nerr.get("errors") or []:
            msg = str(err.get("message") or "")
            det = str(err.get("details") or "")
            if "Value not in list" in msg:
                missing_items.append(f"{class_type}: {det or msg}")
            else:
                other_items.append(f"{class_type}: {msg} {det}".strip())
    if missing_items:
        return CoreError(
            "model_missing",
            "ComfyUI 缺少工作流所需的模型或参数选项：" + "；".join(missing_items[:3]),
            {"status_code": status_code, "body": body},
        )
    if other_items:
        return CoreError(
            "comfyui_validation_failed",
            "ComfyUI 参数校验未通过：" + "；".join(other_items[:3]),
            {"status_code": status_code, "body": body},
        )
    err_msg = str((body.get("error") or {}).get("message") or f"HTTP {status_code}")
    return CoreError(
        "comfyui_submit_failed",
        f"ComfyUI 拒绝了生成任务：{err_msg}",
        {"status_code": status_code, "body": body},
    )


class ComfyUIEngine(Engine):
    """ComfyUI image generation engine over loopback HTTP."""

    engine_id = "comfyui"
    supported_kinds: tuple[JobKind, ...] = ("image",)
    uses_gpu = True

    def __init__(
        self,
        base_url: str = "http://127.0.0.1:8000",
        *,
        transport: httpx.BaseTransport | None = None,
        gpu_query_fn: Callable[[], GpuInfo] = query_gpu,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
        external_queue_wait_s: float = 120.0,
        release_timeout_s: float = 12.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self._transport = transport
        self._gpu_query_fn = gpu_query_fn
        self._sleep_fn = sleep_fn
        self._clock_fn = clock_fn
        self._external_queue_wait_s = external_queue_wait_s
        self._release_timeout_s = release_timeout_s
        self._client_id = f"win-aigc-{uuid.uuid4().hex[:12]}"
        self._owned_prompts: set[str] = set()
        self._progress = ComfyProgress()

    def _client(self, timeout_s: float = 15.0) -> httpx.Client:
        # trust_env=False guarantees loopback requests never traverse a system proxy.
        return httpx.Client(
            base_url=self.base_url,
            timeout=httpx.Timeout(timeout_s),
            trust_env=False,
            transport=self._transport,
        )

    def _get_json(self, path: str, timeout_s: float = 10.0) -> dict[str, Any]:
        try:
            with self._client(timeout_s) as client:
                resp = client.get(path)
        except httpx.HTTPError as exc:
            raise CoreError(
                "comfyui_unreachable",
                f"无法连接 ComfyUI（{self.base_url}），请先启动 ComfyUI 或检查地址设置",
                {"url": self.base_url, "path": path, "error": str(exc)},
            ) from exc
        if resp.status_code != 200:
            raise CoreError(
                "comfyui_http_error",
                f"ComfyUI 接口返回异常（HTTP {resp.status_code}）",
                {"url": self.base_url, "path": path, "status_code": resp.status_code},
            )
        try:
            payload = resp.json()
            if not isinstance(payload, dict):
                raise ValueError("expected a JSON object")
        except (ValueError, RecursionError) as exc:
            raise CoreError("comfyui_http_error", "ComfyUI 返回了无效的响应，请检查连接") from exc
        return payload

    def _get_queue_summary(self) -> tuple[list[Any], list[Any]]:
        data = self._get_json("/queue", timeout_s=5.0)
        running = data.get("queue_running")
        pending = data.get("queue_pending")
        if not isinstance(running, list) or not isinstance(pending, list):
            raise CoreError("comfyui_http_error", "ComfyUI 队列状态无效，请检查连接")
        return running, pending

    def has_external_tasks(self) -> bool:
        """Return True when ComfyUI has running or pending tasks not submitted by us."""
        running, pending = self._get_queue_summary()
        for item in running + pending:
            if not isinstance(item, list) or len(item) < 2:
                return True
            prompt_id = str(item[1])
            extra = item[3] if len(item) > 3 and isinstance(item[3], dict) else {}
            if prompt_id not in self._owned_prompts and extra.get("win_aigc_client_id") != self._client_id:
                return True
        return False

    def has_external_work(self) -> bool:
        """Return True when ComfyUI has running or pending tasks not submitted by us."""
        return self.has_external_tasks()

    def reattach(
        self,
        ref_id: str,
        *,
        output_dir: pathlib.Path,
        workflow_id: str,
        params: dict[str, Any],
    ) -> EngineJobRef:
        self._owned_prompts.add(ref_id)
        return super().reattach(
            ref_id,
            output_dir=output_dir,
            workflow_id=workflow_id,
            params=params,
        )

    def find_submitted(
        self,
        client_tag: str,
        *,
        output_dir: pathlib.Path,
        workflow_id: str,
        params: dict[str, Any],
    ) -> EngineJobRef | None:
        """Search ComfyUI /queue and /history for a prompt tagged with client_tag."""
        if not client_tag:
            return None
        try:
            running, pending = self._get_queue_summary()
            for item in running + pending:
                if not isinstance(item, list) or len(item) < 2:
                    continue
                extra = item[3] if len(item) > 3 and isinstance(item[3], dict) else {}
                if extra.get("win_aigc_job_tag") == client_tag:
                    prompt_id = str(item[1])
                    return self.reattach(
                        prompt_id,
                        output_dir=output_dir,
                        workflow_id=workflow_id,
                        params=params,
                    )

            history = self._get_json("/history?max_items=50", timeout_s=10.0)
            for prompt_id, rec in history.items():
                if not isinstance(rec, dict):
                    continue
                prompt_meta = rec.get("prompt")
                if isinstance(prompt_meta, list) and len(prompt_meta) > 3 and isinstance(prompt_meta[3], dict):
                    if prompt_meta[3].get("win_aigc_job_tag") == client_tag:
                        return self.reattach(
                            str(prompt_id),
                            output_dir=output_dir,
                            workflow_id=workflow_id,
                            params=params,
                        )
        except CoreError:
            return None
        return None

    def probe(self) -> EngineProbe:
        try:
            stats = self._get_json("/system_stats", timeout_s=3.0)
        except CoreError as exc:
            return EngineProbe(
                engine_id=self.engine_id,
                available=False,
                address=self.base_url,
                reason_code=exc.code,
                message=exc.message,
                details=exc.details,
            )

        sys_info = stats.get("system") or {}
        version = str(sys_info.get("comfyui_version") or "unknown")
        running, pending = [], []
        try:
            running, pending = self._get_queue_summary()
        except CoreError:
            pass
        return EngineProbe(
            engine_id=self.engine_id,
            available=True,
            version=version,
            address=self.base_url,
            reason_code="ok",
            message=f"ComfyUI {version} 已连接",
            details={
                "queue_running": len(running),
                "queue_pending": len(pending),
                "pytorch_version": sys_info.get("pytorch_version", ""),
            },
        )

    def node_catalog(self) -> dict[str, dict[str, Any]]:
        """Read the complete catalog without putting any untrusted node names in a URL."""
        return self._get_json("/object_info")

    def _fetch_node_info(self, node_types: list[str]) -> dict[str, dict[str, Any]]:
        result: dict[str, dict[str, Any]] = {}
        try:
            with self._client(timeout_s=15.0) as client:
                for node_type in node_types:
                    resp = client.get(f"/object_info/{node_type}")
                    if resp.status_code == 200:
                        payload = resp.json()
                        if isinstance(payload, dict) and node_type in payload:
                            result[node_type] = payload[node_type]
        except httpx.HTTPError as exc:
            raise CoreError(
                "comfyui_unreachable",
                f"无法读取 ComfyUI 节点清单（{self.base_url}），请检查 ComfyUI 是否正在运行",
                {"url": self.base_url, "error": str(exc)},
            ) from exc
        return result

    def check_workflow_dependencies(self, template: WorkflowTemplate) -> list[dict[str, Any]]:
        """Check whether every required node and model for a workflow exists in ComfyUI."""
        needed_nodes = list(dict.fromkeys(template.required_nodes))
        node_map = self._fetch_node_info(needed_nodes)
        missing: list[dict[str, Any]] = []

        for node_type in needed_nodes:
            if node_type not in node_map:
                missing.append(
                    {
                        "type": "node",
                        "workflow_id": template.id,
                        "name": node_type,
                        "message": f"缺少 ComfyUI 节点 {node_type}",
                    }
                )

        for model_req in template.required_models:
            node_type = str(model_req["node_type"])
            field_name = str(model_req["input_field"])
            filename = str(model_req["filename"])
            target_dir = str(model_req["target_dir"])
            if node_type not in node_map:
                continue
            choices = _extract_choice_list(node_map[node_type], field_name)
            norm_choices = {_norm_model_name(c) for c in choices}
            if _norm_model_name(filename) not in norm_choices:
                missing.append(
                    {
                        "type": "model",
                        "workflow_id": template.id,
                        "role": str(model_req.get("role", "")),
                        "name": filename,
                        "target_dir": target_dir,
                        "message": f"缺少模型文件 {filename}（应放到 ComfyUI 的 {target_dir} 目录）",
                    }
                )
        if template.own:
            for node in template.graph.values():
                node_type = node["class_type"]
                if node_type not in node_map:
                    continue
                for field, value in node["inputs"].items():
                    if field in MODEL_FIELDS and value not in _extract_choice_list(node_map[node_type], field):
                        if not any(item["name"] == value for item in missing):
                            missing.append({"type": "model", "name": value, "workflow_id": template.id,
                                            "message": f"缺少模型文件 {value}"})
        return missing

    def lora_names(self) -> list[str]:
        """Return safe relative names using the spelling and separators of the loader."""
        node = self._fetch_node_info(["LoraLoaderModelOnly"]).get("LoraLoaderModelOnly")
        if node is None:
            raise CoreError("node_missing", "缺少 ComfyUI 节点 LoraLoaderModelOnly")
        return [name for name in _extract_choice_list(node, "lora_name") if relative_name(name)]

    def lora_info(self, names: list[str]) -> dict[str, dict[str, Any]]:
        """Use explicit, consistent metadata only. Optional reads never delay queue polling."""
        result = {}
        if not names:
            return result
        with self._client(timeout_s=1) as client:
            for name in names:
                if not relative_name(name) or not name.lower().endswith(".safetensors"):
                    continue
                try:
                    with client.stream("GET", "/view_metadata/loras", params={"filename": name}) as response:
                        if response.status_code != 200:
                            continue
                        data = bytearray()
                        for chunk in response.iter_bytes(chunk_size=65536):
                            data.extend(chunk)
                            if len(data) > 2 * 1024 * 1024:
                                raise ValueError("LoRA metadata too large")
                        metadata = json.loads(data)
                except (ValueError, RecursionError, httpx.HTTPError):
                    continue
                if not isinstance(metadata, dict):
                    continue
                families = {_METADATA_FAMILIES[value.lower()] for key in (
                    "base_model", "ss_base_model_version", "modelspec.architecture"
                ) if isinstance(value := metadata.get(key), str) and value.lower() in _METADATA_FAMILIES}
                if len(families) == 1:
                    family = families.pop()
                    result[name] = {"family": family, "incompatible": [
                        key for key, known in _MODEL_FAMILIES.items() if family != known
                    ]}
                words = trigger_words(metadata)
                if words:
                    result.setdefault(name, {})["words"] = words
        return result

    def options(self) -> EngineOptions:
        workflows = [tpl.to_option_dict() for tpl in self.workflows()]
        models: dict[str, list[str]] = {}
        loras: list[str] = []
        try:
            node_map = self._fetch_node_info(["UNETLoader", "CLIPLoader", "VAELoader"])
            if "UNETLoader" in node_map:
                models["unet"] = _extract_choice_list(node_map["UNETLoader"], "unet_name")
            if "CLIPLoader" in node_map:
                models["clip"] = _extract_choice_list(node_map["CLIPLoader"], "clip_name")
            if "VAELoader" in node_map:
                models["vae"] = _extract_choice_list(node_map["VAELoader"], "vae_name")
            loras = self.lora_names()
        except CoreError:
            pass
        return EngineOptions(
            engine_id=self.engine_id,
            workflows=workflows,
            models=models,
            loras=loras,
        )

    def validate(self, request: GenerateRequest) -> ValidationResult:
        if request.kind != "image":
            return ValidationResult(
                ok=False,
                error=CoreError("unsupported_kind", f"ComfyUI 引擎当前仅支持生图，不支持 {request.kind}"),
            )
        try:
            template = request.template
            resolved = request.resolved()
        except CoreError as exc:
            return ValidationResult(ok=False, error=exc)

        probe = self.probe()
        if not probe.available:
            return ValidationResult(
                ok=False,
                workflow_id=template.id,
                workflow_hash=template.content_hash,
                min_free_vram_mib=template.min_free_vram_mib,
                error=CoreError(probe.reason_code, probe.message, probe.details),
            )

        try:
            missing = self.check_workflow_dependencies(template)
            if missing:
                first = missing[0]
                code = "model_missing" if first["type"] == "model" else "node_missing"
                summary = "；".join(item["message"] for item in missing[:3])
                return ValidationResult(
                    ok=False,
                    workflow_id=template.id,
                    workflow_hash=template.content_hash,
                    min_free_vram_mib=template.min_free_vram_mib,
                    error=CoreError(code, summary, {"missing": missing}),
                )

            lora_key = next((item["key"] for item in template.spec["params"] if item["type"] == "loras"), None)
            if lora_key and resolved.get(lora_key):
                canonical_loras: list[dict[str, Any]] = []
                names = {name.replace("\\", "/"): name for name in self.lora_names()}
                for item in resolved[lora_key]:
                    matched = names.get(item["name"].replace("\\", "/"))
                    if matched is None:
                        matched = item["name"]
                        return ValidationResult(
                            ok=False,
                            workflow_id=template.id,
                            workflow_hash=template.content_hash,
                            min_free_vram_mib=template.min_free_vram_mib,
                            error=CoreError(
                                "model_missing",
                                f"缺少 LoRA 文件：{matched}（应放到 ComfyUI 的 models/loras 目录）",
                                {"lora": matched, "target_dir": "models/loras"},
                            ),
                        )
                    canonical_loras.append({"name": matched, "weight": float(item["weight"])})
                model_id = (template.spec.get("model") or {}).get("id")
                for name, info in self.lora_info([item["name"] for item in canonical_loras]).items():
                    if model_id in info.get("incompatible", []):
                        raise CoreError("lora_unsupported", f"LoRA {name} 只能配 {info['family']}")
                resolved[lora_key] = canonical_loras
        except CoreError as exc:
            return ValidationResult(ok=False, error=exc)

        return ValidationResult(
            ok=True,
            workflow_id=template.id,
            workflow_hash=template.content_hash,
            min_free_vram_mib=template.min_free_vram_mib,
            resolved_params=resolved,
        )

    def submit(self, request: GenerateRequest) -> EngineJobRef:
        validation = self.validate(request)
        if not validation.ok:
            assert isinstance(validation.error, CoreError)
            raise validation.error

        # Respect external tasks queued directly in ComfyUI by the user.
        deadline = self._clock_fn() + self._external_queue_wait_s
        while self.has_external_tasks():
            request.check_pending()
            if self._clock_fn() >= deadline:
                raise CoreError(
                    "comfyui_busy_external",
                    "ComfyUI 正在执行其他任务，等待超时后已取消提交，未打断原有任务",
                    {"url": self.base_url},
                )
            self._sleep_fn(1.0)

        template = request.template
        resolved = validation.resolved_params
        probe = self.probe()
        prefix = f"win_aigc_{request.client_tag or uuid.uuid4().hex}"
        trial = bool(request.client_tag and request.client_tag.startswith("trial_"))
        destination = "temp" if trial else "input"
        uploaded = {}
        for idx, slot in enumerate(template.spec["inputs"]):
            request.check_pending()
            key = slot["key"]
            path = request.inputs.get(key)
            name = f"{prefix}_{idx}_{uuid.uuid4().hex[:8]}{path.suffix if path else '.png'}"
            try:
                with self._client(timeout_s=60) as client, (path.open("rb") if path else io.BytesIO()) as image:
                    if not path:
                        # LoadImage always needs a file, including for an unfilled optional slot.
                        Image.new("RGBA", (1, 1)).save(image, format="PNG")
                        image.seek(0)
                    data = {"overwrite": "false", **({"type": "temp"} if trial else {})}
                    response = client.post("/upload/image", files={"image": (name, image)}, data=data)
                    response.raise_for_status()
                    body = response.json()
                    if (body.get("name") != name or body.get("subfolder", "") != ""
                            or body.get("type", "input") != destination):
                        raise CoreError("invalid_params", "ComfyUI 未确认接收输入图片")
                    uploaded[key] = name + (" [temp]" if trial else "")
            except (OSError, httpx.HTTPError, ValueError, AttributeError) as exc:
                raise CoreError("comfyui_submit_failed", "上传输入图片到 ComfyUI 失败") from exc
        graph = compile_comfyui_graph(template, resolved, prompt=request.prompt,
                                      inputs=uploaded, filename_prefix=prefix)
        previews = []
        if trial:
            for node_id, node in graph.items():
                if node["class_type"] == "SaveImage":
                    node["class_type"] = "PreviewImage"
                    node["inputs"].pop("filename_prefix")
                    previews.append(node_id)

        extra_data: dict[str, Any] = {"win_aigc_client_id": self._client_id}
        if request.client_tag:
            extra_data["win_aigc_job_tag"] = request.client_tag
        payload = {
            "prompt": graph,
            "client_id": self._client_id,
            "extra_data": extra_data,
        }
        request.check_pending()
        if self._transport is None:
            self._progress.open(self.base_url, self._client_id)
        try:
            with self._client(timeout_s=30.0) as client:
                resp = client.post("/prompt", json=payload)
            body = resp.json() if resp.content else {}
        except (httpx.HTTPError, ValueError) as exc:
            self._progress.close()
            raise CoreError(
                "comfyui_unreachable",
                f"提交任务到 ComfyUI 失败（{self.base_url}）：连接或响应异常",
                {"url": self.base_url, "error": str(exc)},
            ) from exc

        if resp.status_code != 200 or not isinstance(body, dict) or not body.get("prompt_id"):
            self._progress.close()
            raise _format_comfyui_prompt_error(body if isinstance(body, dict) else {}, resp.status_code)

        prompt_id = str(body["prompt_id"])
        self._owned_prompts.add(prompt_id)
        return EngineJobRef(
            engine_id=self.engine_id,
            ref_id=prompt_id,
            workflow_id=template.id,
            workflow_hash=template.content_hash,
            engine_version=probe.version,
            resolved_params=resolved,
            extra={"output_dir": str(request.output_dir), "previews": previews},
        )

    def _download_output_image(
        self,
        *,
        filename: str,
        subfolder: str,
        file_type: str,
        dest_path: pathlib.Path,
    ) -> pathlib.Path:
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        params = {"filename": filename, "subfolder": subfolder, "type": file_type}
        try:
            with self._client(timeout_s=60.0) as client:
                with client.stream("GET", "/view", params=params) as resp:
                    if resp.status_code != 200:
                        raise CoreError(
                            "output_download_failed",
                            f"从 ComfyUI 读取成品图片失败（HTTP {resp.status_code}）",
                            {"filename": filename, "status_code": resp.status_code},
                        )
                    with dest_path.open("xb") as fh:
                        for chunk in resp.iter_bytes():
                            fh.write(chunk)
        except (OSError, httpx.HTTPError) as exc:
            if not isinstance(exc, FileExistsError):
                try:
                    retry_win_fs(lambda: dest_path.unlink(missing_ok=True))
                except OSError:
                    logging.getLogger(__name__).warning("下载未完成的临时文件将在下次启动时清理")
            raise CoreError(
                "output_download_failed",
                "从 ComfyUI 读取成品图片失败，请检查连接和文件夹权限",
                {"filename": filename, "error": str(exc)},
            ) from exc
        return dest_path

    def _parse_history_record(self, prompt_id: str, rec: dict[str, Any], ref: EngineJobRef) -> PollResult:
        self._owned_prompts.discard(prompt_id)
        status_obj = rec.get("status") or {}
        messages = status_obj.get("messages") or []
        for entry in messages:
            if isinstance(entry, list) and entry and entry[0] == "execution_interrupted":
                return PollResult(status="canceled", progress=0, stage="canceled")

        if status_obj.get("status_str") == "error":
            detail_msg = ""
            exception_type = ""
            for entry in messages:
                if isinstance(entry, list) and len(entry) >= 2 and entry[0] == "execution_error":
                    err_data = entry[1] if isinstance(entry[1], dict) else {}
                    exception_type = str(err_data.get("exception_type") or "")
                    exc_msg = str(err_data.get("exception_message") or "").strip()
                    node_type = str(err_data.get("node_type") or "").strip()
                    detail_msg = f"{node_type}: {exc_msg}".strip(": ")
                    break
            lowered = detail_msg.lower()
            if "out of memory" in lowered or "oom" in lowered or exception_type.endswith("OutOfMemoryError"):
                err = CoreError(
                    "insufficient_vram",
                    "ComfyUI 生成时显存不足，请减小尺寸或改用画布",
                    {"prompt_id": prompt_id, "detail": detail_msg},
                )
            else:
                err = CoreError(
                    "generation_failed",
                    "ComfyUI 节点执行失败，请检查模型文件与显存状态",
                    {"prompt_id": prompt_id, "detail": detail_msg, "status": status_obj},
                )
            return PollResult(status="failed", progress=0, stage="failed", error=err)

        outputs = rec.get("outputs") or {}
        previews = ref.extra.get("previews")
        for node_id, node_out in outputs.items():
            if previews and node_id not in previews:
                continue
            images = node_out.get("images") or []
            if images:
                target = "temp" if previews else "output"
                img = next((i for i in images if i.get("type", "output") == target), None)
                if img is None:
                    continue
                out_dir = pathlib.Path(str(ref.extra["output_dir"]))
                filename, subfolder = img.get("filename"), img.get("subfolder", "")
                if (not relative_name(filename) or "/" in filename or "\\" in filename
                        or (subfolder != "" and not relative_name(subfolder))):
                    raise CoreError("output_missing", "ComfyUI 返回的图片路径无效")
                ext = pathlib.Path(filename).suffix or ".png"
                if ext.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
                    raise CoreError("output_missing", "ComfyUI 未返回支持的图片文件")
                tmp_path = out_dir / f".tmp_comfy_{uuid.uuid4().hex}{ext}"
                saved = self._download_output_image(
                    filename=filename,
                    subfolder=subfolder,
                    file_type=str(img.get("type", "output")),
                    dest_path=tmp_path,
                )
                return PollResult(
                    status="succeeded",
                    progress=100,
                    stage="done",
                    output_path=saved,
                    media_info={"comfyui_output": img},
                )

        return PollResult(
            status="failed",
            progress=0,
            stage="failed",
            error=CoreError(
                "output_missing",
                "ComfyUI 已完成执行，但未返回图片输出",
                {"prompt_id": prompt_id},
            ),
        )

    def poll(self, ref: EngineJobRef) -> PollResult:
        # Check /queue before /history so a completion transitioning from queue_running -> history
        # between the two HTTP requests can never be misclassified as missing/interrupted.
        prompt_id = ref.ref_id
        try:
            running, pending = self._get_queue_summary()
        except CoreError:
            self._progress.close()
            raise
        if any(isinstance(item, list) and len(item) > 1 and str(item[1]) == prompt_id for item in running):
            return PollResult(status="running", progress=self._progress.read(prompt_id), stage="rendering")
        if any(isinstance(item, list) and len(item) > 1 and str(item[1]) == prompt_id for item in pending):
            return PollResult(status="running", progress=None, stage="queued")

        self._progress.close()
        history = self._get_json(f"/history/{prompt_id}", timeout_s=10.0)
        if prompt_id in history:
            return self._parse_history_record(prompt_id, history[prompt_id], ref)

        # Brief second check in case ComfyUI popped queue_running just before committing history.
        self._sleep_fn(0.2)
        history = self._get_json(f"/history/{prompt_id}", timeout_s=10.0)
        if prompt_id in history:
            return self._parse_history_record(prompt_id, history[prompt_id], ref)

        self._owned_prompts.discard(prompt_id)
        return PollResult(
            status="failed",
            progress=0,
            stage="lost",
            error=CoreError(
                "job_interrupted",
                "生成中断：ComfyUI 中已查不到该任务记录",
                {"prompt_id": prompt_id},
            ),
        )

    def cancel(self, ref: EngineJobRef) -> None:
        prompt_id = ref.ref_id
        try:
            with self._client(timeout_s=10.0) as client:
                client.post("/queue", json={"delete": [prompt_id]}).raise_for_status()
                client.post("/interrupt", json={"prompt_id": prompt_id}).raise_for_status()
        except httpx.HTTPError as exc:
            raise CoreError(
                "comfyui_cancel_failed",
                f"无法通知 ComfyUI 取消任务：{prompt_id}",
                {"prompt_id": prompt_id, "error": str(exc)},
            ) from exc
        finally:
            self._progress.close()
            self._owned_prompts.discard(prompt_id)

    def shutdown(self) -> None:
        self._progress.close()

    def release(self) -> ReleaseResult:
        try:
            if self.has_external_tasks():
                return ReleaseResult(
                    released=False,
                    reason_code="comfyui_busy_external",
                    message="ComfyUI 当前有其他任务在运行或排队，已跳过显存释放",
                )
        except CoreError as exc:
            return ReleaseResult(
                released=False,
                reason_code=exc.code,
                message=exc.message,
            )

        before_gpu = gpu_snapshot(self._gpu_query_fn)
        try:
            with self._client(timeout_s=15.0) as client:
                resp = client.post("/free", json={"unload_models": True, "free_memory": True})
        except httpx.HTTPError as exc:
            return ReleaseResult(
                released=False,
                reason_code="comfyui_unreachable",
                message=f"无法连接 ComfyUI 释放显存：{self.base_url}",
            )

        if resp.status_code != 200:
            return ReleaseResult(
                released=False,
                reason_code="comfyui_free_failed",
                message=f"ComfyUI 释放显存返回 HTTP {resp.status_code}",
            )

        after_gpu = None
        if before_gpu is not None:
            after_gpu = wait_for_vram_release(
                self._gpu_query_fn,
                before_free_mib=before_gpu.free_mib,
                timeout_s=self._release_timeout_s,
                sleep_fn=self._sleep_fn,
                clock_fn=self._clock_fn,
            )
        if after_gpu is None:
            self._sleep_fn(1.0)
            return ReleaseResult(released=True, reason_code="ok", message="已请求 ComfyUI 释放显存")
        return ReleaseResult(
            released=True,
            reason_code="ok",
            message=f"ComfyUI 显存已释放，当前剩余 {after_gpu.free_gb:.2f} GB",
            free_mib=after_gpu.free_mib,
            used_mib=after_gpu.used_mib,
        )
