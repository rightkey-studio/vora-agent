"""ComfyUI HTTP engine adapter (no system proxy on loopback, targeted cancel, VRAM verify)."""

from __future__ import annotations

import pathlib
import random
import time
import uuid
from typing import Any, Callable

import httpx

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
from win_aigc.errors import CoreError
from win_aigc.gpu import GpuInfo, query_gpu, wait_for_vram_release
from win_aigc.workflows import WorkflowTemplate, compile_comfyui_graph, get_workflow, load_workflows


def _norm_model_name(name: str) -> str:
    return name.replace("\\", "/").strip().lower()


def _extract_choice_list(node_info: dict[str, Any], field_name: str) -> list[str]:
    required = (node_info.get("input") or {}).get("required") or {}
    spec = required.get(field_name)
    if isinstance(spec, list) and spec and isinstance(spec[0], list):
        return [str(item) for item in spec[0]]
    return []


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
        return dict(resp.json())

    def _get_queue_summary(self) -> tuple[list[Any], list[Any]]:
        data = self._get_json("/queue", timeout_s=5.0)
        return list(data.get("queue_running") or []), list(data.get("queue_pending") or [])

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
        return missing

    def options(self) -> EngineOptions:
        workflows = [tpl.to_option_dict() for tpl in load_workflows(engine=self.engine_id)]
        models: dict[str, list[str]] = {}
        loras: list[str] = []
        try:
            node_map = self._fetch_node_info(
                ["UNETLoader", "CLIPLoader", "VAELoader", "LoraLoaderModelOnly"]
            )
            if "UNETLoader" in node_map:
                models["unet"] = _extract_choice_list(node_map["UNETLoader"], "unet_name")
            if "CLIPLoader" in node_map:
                models["clip"] = _extract_choice_list(node_map["CLIPLoader"], "clip_name")
            if "VAELoader" in node_map:
                models["vae"] = _extract_choice_list(node_map["VAELoader"], "vae_name")
            if "LoraLoaderModelOnly" in node_map:
                loras = _extract_choice_list(node_map["LoraLoaderModelOnly"], "lora_name")
        except CoreError:
            pass
        return EngineOptions(
            engine_id=self.engine_id,
            workflows=workflows,
            models=models,
            loras=loras,
        )

    def _resolve_params(self, template: WorkflowTemplate, request: GenerateRequest) -> dict[str, Any]:
        defaults = template.defaults
        limits = template.limits
        prompt = request.prompt.strip()
        if not prompt:
            raise CoreError("invalid_params", "提示词不能为空")

        width = int(request.width if request.width is not None else defaults["width"])
        height = int(request.height if request.height is not None else defaults["height"])
        steps = int(request.steps if request.steps is not None else defaults["steps"])
        cfg = float(request.cfg if request.cfg is not None else defaults["cfg"])
        sampler = str(request.sampler if request.sampler is not None else defaults["sampler"])
        scheduler = str(request.scheduler if request.scheduler is not None else defaults["scheduler"])
        seed = int(request.seed) if request.seed is not None else random.randint(1, 2**31 - 1)

        for key, value in (("width", width), ("height", height)):
            lim = limits.get(key) or {}
            if value < int(lim.get("min", 64)) or value > int(lim.get("max", 4096)):
                raise CoreError(
                    "invalid_params",
                    f"{key} 超出允许范围（{lim.get('min')}–{lim.get('max')}）：{value}",
                    {"field": key, "value": value, "limits": lim},
                )
            mult = int(lim.get("multiple_of", 1))
            if mult > 1 and value % mult != 0:
                raise CoreError(
                    "invalid_params",
                    f"{key} 必须是 {mult} 的整数倍：{value}",
                    {"field": key, "value": value, "multiple_of": mult},
                )

        step_lim = limits.get("steps") or {}
        if steps < int(step_lim.get("min", 1)) or steps > int(step_lim.get("max", 100)):
            raise CoreError(
                "invalid_params",
                f"步数 steps 超出允许范围（{step_lim.get('min')}–{step_lim.get('max')}）：{steps}",
                {"field": "steps", "value": steps},
            )

        max_loras = int(limits.get("max_loras", 4))
        if len(request.loras) > max_loras:
            raise CoreError(
                "invalid_params",
                f"最多同时挂载 {max_loras} 个 LoRA，当前传入 {len(request.loras)} 个",
                {"max_loras": max_loras, "count": len(request.loras)},
            )

        return {
            "prompt": prompt,
            "width": width,
            "height": height,
            "steps": steps,
            "cfg": cfg,
            "sampler": sampler,
            "scheduler": scheduler,
            "seed": seed,
            "loras": [item.to_dict() for item in request.loras],
            "models": {
                str(m["role"]): str(m["filename"]) for m in template.required_models
            },
        }

    def validate(self, request: GenerateRequest) -> ValidationResult:
        if request.kind != "image":
            return ValidationResult(
                ok=False,
                error=CoreError("unsupported_kind", f"ComfyUI 引擎当前仅支持生图，不支持 {request.kind}"),
            )
        try:
            template = get_workflow(request.workflow_id, engine=self.engine_id, kind="image")
            resolved = self._resolve_params(template, request)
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

            if request.loras:
                lora_info = self._fetch_node_info(["LoraLoaderModelOnly"])
                if "LoraLoaderModelOnly" not in lora_info:
                    return ValidationResult(
                        ok=False,
                        workflow_id=template.id,
                        workflow_hash=template.content_hash,
                        min_free_vram_mib=template.min_free_vram_mib,
                        error=CoreError("node_missing", "缺少 ComfyUI 节点 LoraLoaderModelOnly"),
                    )
                available_loras = _extract_choice_list(lora_info["LoraLoaderModelOnly"], "lora_name")
                norm_map = {_norm_model_name(name): name for name in available_loras}
                canonical_loras: list[dict[str, Any]] = []
                for item in request.loras:
                    matched = norm_map.get(_norm_model_name(item.name))
                    if matched is None:
                        return ValidationResult(
                            ok=False,
                            workflow_id=template.id,
                            workflow_hash=template.content_hash,
                            min_free_vram_mib=template.min_free_vram_mib,
                            error=CoreError(
                                "model_missing",
                                f"缺少 LoRA 文件：{item.name}（应放到 ComfyUI 的 models/loras 目录）",
                                {"lora": item.name, "target_dir": "models/loras"},
                            ),
                        )
                    canonical_loras.append({"name": matched, "weight": float(item.weight)})
                resolved["loras"] = canonical_loras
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
            if self._clock_fn() >= deadline:
                raise CoreError(
                    "comfyui_busy_external",
                    "ComfyUI 正在执行其他任务，等待超时后已取消提交，未打断原有任务",
                    {"url": self.base_url},
                )
            self._sleep_fn(1.0)

        template = get_workflow(validation.workflow_id, engine=self.engine_id, kind="image")
        resolved = dict(validation.resolved_params)
        probe = self.probe()
        prefix = f"win_aigc_{uuid.uuid4().hex[:8]}"
        compile_params = dict(resolved)
        compile_params["filename_prefix"] = prefix
        graph = compile_comfyui_graph(
            template,
            compile_params,
            loras=resolved.get("loras") or [],
        )

        extra_data: dict[str, Any] = {"win_aigc_client_id": self._client_id}
        if request.client_tag:
            extra_data["win_aigc_job_tag"] = request.client_tag
        payload = {
            "prompt": graph,
            "client_id": self._client_id,
            "extra_data": extra_data,
        }
        try:
            with self._client(timeout_s=30.0) as client:
                resp = client.post("/prompt", json=payload)
        except httpx.HTTPError as exc:
            raise CoreError(
                "comfyui_unreachable",
                f"提交任务到 ComfyUI 失败（{self.base_url}）：连接中断",
                {"url": self.base_url, "error": str(exc)},
            ) from exc

        body = resp.json() if resp.content else {}
        if resp.status_code != 200 or "prompt_id" not in body:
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
            extra={"output_dir": str(request.output_dir)},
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
                    with dest_path.open("wb") as fh:
                        for chunk in resp.iter_bytes():
                            fh.write(chunk)
        except httpx.HTTPError as exc:
            raise CoreError(
                "output_download_failed",
                "从 ComfyUI 下载成品图片时连接中断",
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
            for entry in messages:
                if isinstance(entry, list) and len(entry) >= 2 and entry[0] == "execution_error":
                    err_data = entry[1] if isinstance(entry[1], dict) else {}
                    exc_msg = str(err_data.get("exception_message") or "").strip()
                    node_type = str(err_data.get("node_type") or "").strip()
                    detail_msg = f"{node_type}: {exc_msg}".strip(": ")
                    break
            lowered = detail_msg.lower()
            if "out of memory" in lowered or "oom" in lowered:
                err = CoreError(
                    "insufficient_vram",
                    "ComfyUI 生成时显存不足，请先释放显存或关闭占用显存的程序后重试",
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
        for node_out in outputs.values():
            images = node_out.get("images") or []
            if images:
                img = images[0]
                out_dir = pathlib.Path(str(ref.extra["output_dir"]))
                ext = pathlib.Path(str(img["filename"])).suffix or ".png"
                tmp_path = out_dir / f".tmp_comfy_{prompt_id}{ext}"
                saved = self._download_output_image(
                    filename=str(img["filename"]),
                    subfolder=str(img.get("subfolder", "")),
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
        running, pending = self._get_queue_summary()
        if any(isinstance(item, list) and len(item) > 1 and str(item[1]) == prompt_id for item in running):
            return PollResult(status="running", progress=55, stage="rendering")
        if any(isinstance(item, list) and len(item) > 1 and str(item[1]) == prompt_id for item in pending):
            return PollResult(status="running", progress=15, stage="queued")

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
                client.post("/queue", json={"delete": [prompt_id]})
                client.post("/interrupt", json={"prompt_id": prompt_id})
        except httpx.HTTPError as exc:
            raise CoreError(
                "comfyui_cancel_failed",
                f"无法通知 ComfyUI 取消任务：{prompt_id}",
                {"prompt_id": prompt_id, "error": str(exc)},
            ) from exc
        finally:
            self._owned_prompts.discard(prompt_id)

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

        before_gpu: GpuInfo | None = None
        try:
            before_gpu = self._gpu_query_fn()
        except CoreError:
            before_gpu = None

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

        if before_gpu is None:
            self._sleep_fn(1.0)
            return ReleaseResult(released=True, reason_code="ok", message="已请求 ComfyUI 释放显存")

        after_gpu = wait_for_vram_release(
            self._gpu_query_fn,
            before_free_mib=before_gpu.free_mib,
            timeout_s=self._release_timeout_s,
            sleep_fn=self._sleep_fn,
            clock_fn=self._clock_fn,
        )
        return ReleaseResult(
            released=True,
            reason_code="ok",
            message=f"ComfyUI 显存已释放，当前剩余 {after_gpu.free_gb:.2f} GB",
            free_mib=after_gpu.free_mib,
            used_mib=after_gpu.used_mib,
        )
