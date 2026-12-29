"""Command-line entrypoint for win-aigc core (Step 1 standalone verification & ops)."""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import signal
import sys
import threading
import uuid
from typing import Any, Sequence

from win_aigc.config import CoreConfig
from win_aigc.doctor import run_doctor
from win_aigc.engines.base import GenerateRequest
from win_aigc.errors import CoreError
from win_aigc.runner import CoreRunner, build_engines
from win_aigc.server import API_VERSION, CoreServer
from win_aigc.store import CoreStore
from win_aigc.workflows import get_workflow
from win_aigc.workflows.parameters import resolve, split_batch


def _configure_stdio_utf8() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="win-aigc",
        description="Windows 本地 AIGC 生成核心（ComfyUI 生图 + Tela 图生视频）",
    )
    parser.add_argument("--data-dir", help="核心数据目录（默认跟随 VORA_DATA_HOME）")
    parser.add_argument("--assets-dir", help="成品目录（默认 <data-dir>/assets）")
    parser.add_argument("--comfy-url", help="ComfyUI 服务地址（默认 http://127.0.0.1:8000）")
    parser.add_argument("--tela-bin", help="Tela 可执行文件路径")
    parser.add_argument("--tela-models", help="Tela 模型根目录（TELA_MODELS）")
    parser.add_argument(
        "--engine-mode",
        choices=["real", "mock"],
        help="覆盖引擎模式（默认读取 WIN_AIGC_ENGINE，否则 real）",
    )
    parser.add_argument("--json", action="store_true", dest="as_json", help="以 JSON 格式输出结果")

    sub = parser.add_subparsers(dest="command", required=True)

    p_doc = sub.add_parser("doctor", help="检测系统、显卡、目录、ComfyUI 与 Tela 环境")
    p_doc.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_opt = sub.add_parser("options", help="查看当前可用的工作流、模型与 LoRA 清单")
    p_opt.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    generate = sub.add_parser("generate", help="按工作流声明生成")
    generate.add_argument("--workflow", required=True, help="工作流编号")
    generate.add_argument("--prompt", default="", help="提示词")
    generate.add_argument("--inputs", default="{}", help="输入名到成品编号的 JSON 对象")
    generate.add_argument("--params", default="{}", help="工作流参数 JSON 对象")
    generate.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS)

    p_imp = sub.add_parser("import", help="导入本地图片为成品，供图生视频引用")
    p_imp.add_argument("path", help="本地图片路径")
    p_imp.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_rel = sub.add_parser("release", help="主动释放引擎占用的显存")
    p_rel.add_argument("--engine", default="all", help="引擎编号（comfyui / tela / all）")
    p_rel.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_srv = sub.add_parser("serve", help="启动常驻本机 HTTP 服务与持久队列")
    p_srv.add_argument("--host", default="127.0.0.1", help="监听地址（默认 127.0.0.1）")
    p_srv.add_argument("--port", type=int, default=0, help="监听端口（默认 0 自动分配空闲端口）")
    p_srv.add_argument("--token", help="访问令牌（默认读取环境变量 WIN_AIGC_TOKEN）")
    p_srv.add_argument(
        "--watch-stdin",
        action=argparse.BooleanOptionalAction,
        default=None,
        help="标准输入关闭时自动退出（管道启动时默认开启）",
    )

    return parser


def _print_json(payload: Any) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def _print_doctor_human(report: dict[str, Any]) -> None:
    status_tag = {"ok": "[OK]   ", "warning": "[WARN] ", "blocked": "[FAIL] "}
    for item in report["checks"]:
        tag = status_tag.get(item["status"], "[INFO] ")
        print(f"{tag}{item['name']}: {item['message']} ({item['reason_code']})")
        if item.get("hint"):
            print(f"       建议: {item['hint']}")
    caps = report["capabilities"]
    img_s = "可用" if caps["image"]["available"] else f"不可用 ({caps['image']['reason_code']})"
    vid_s = "可用" if caps["video"]["available"] else f"不可用 ({caps['video']['reason_code']})"
    print(f"\n能力汇总：生图={img_s} | 图生视频={vid_s}")


def _run_serve(config: CoreConfig, args: argparse.Namespace) -> int:
    token = (args.token or os.environ.get("WIN_AIGC_TOKEN", "")).strip()
    if not token:
        print("错误 [invalid_params]: 请通过环境变量 WIN_AIGC_TOKEN 或 --token 提供访问令牌", file=sys.stderr, flush=True)
        return 1

    server = CoreServer(
        config,
        token=token,
        host=str(args.host),
        port=int(args.port),
    )
    try:
        url = server.start()
    except CoreError as exc:
        if exc.code == "already_running":
            print(
                json.dumps(
                    {"type": "busy", "code": exc.code, "message": exc.message},
                    ensure_ascii=False,
                ),
                flush=True,
            )
            print(exc.message, file=sys.stderr, flush=True)
            return 2
        print(f"错误 [{exc.code}]: {exc.message}", file=sys.stderr, flush=True)
        return 1

    def _on_signal(_signum: int, _frame: Any) -> None:
        server.request_shutdown()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _on_signal)
        except (ValueError, OSError):
            pass

    watch_stdin = args.watch_stdin
    if watch_stdin is None:
        try:
            watch_stdin = not sys.stdin.isatty()
        except Exception:
            watch_stdin = False

    if watch_stdin:
        def _watch_stdin_eof() -> None:
            try:
                buf = sys.stdin.buffer
                while True:
                    chunk = buf.read(1)
                    if not chunk:
                        break
            except Exception:
                pass
            finally:
                server.request_shutdown()

        threading.Thread(target=_watch_stdin_eof, name="win-aigc-stdin", daemon=True).start()

    ready_payload = {
        "type": "ready",
        "url": url,
        "port": server.port,
        "api_version": API_VERSION,
    }
    print(json.dumps(ready_payload, ensure_ascii=False), flush=True)

    try:
        server.serve_forever(poll_interval=0.1)
    except KeyboardInterrupt:
        pass
    finally:
        server.stop()
    return 0


def run_cli(argv: Sequence[str] | None = None) -> int:
    """Execute the CLI and return a process exit code."""
    _configure_stdio_utf8()
    parser = _build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)
    as_json = bool(args.as_json)

    config = CoreConfig.resolve(
        data_dir=args.data_dir,
        assets_dir=args.assets_dir,
        comfyui_url=args.comfy_url,
        tela_bin=args.tela_bin,
        tela_models_dir=args.tela_models,
        engine_mode=args.engine_mode,
    )

    if args.command == "serve":
        return _run_serve(config, args)

    try:
        if args.command == "doctor":
            report = run_doctor(config)
            if as_json:
                _print_json(report)
            else:
                _print_doctor_human(report)
            return 0 if report["ok"] else 1

        if args.command == "options":
            engines = build_engines(config)
            payload = {eid: eng.options().to_dict() for eid, eng in engines.items()}
            if as_json:
                _print_json(payload)
            else:
                for eid, opt in payload.items():
                    wf_names = ", ".join(w["id"] for w in opt["workflows"])
                    print(f"[{eid}] 工作流: {wf_names} | LoRA 数量: {len(opt['loras'])}")
            return 0

        store = CoreStore(config.db_path, config.assets_dir)
        try:
            engines = build_engines(config)
            runner = CoreRunner(store, engines)

            if args.command == "release":
                if args.engine == "all":
                    results = {eid: res.to_dict() for eid, res in runner.release_all().items()}
                else:
                    results = {args.engine: runner.release_engine(args.engine).to_dict()}
                if as_json:
                    _print_json(results)
                else:
                    for eid, res in results.items():
                        print(f"[{eid}] {res['message']} ({res['reason_code']})")
                return 0

            if args.command == "import":
                src = pathlib.Path(args.path).expanduser().resolve()
                asset = store.ingest_asset(src, kind="image", origin="imported", move_source=False)
                out = {
                    "asset": asset,
                    "file": str(store.resolve_asset_path(asset)),
                }
                if as_json:
                    _print_json(out)
                else:
                    print(f"已导入图片：{asset['id']} ({asset['width']}x{asset['height']}) -> {out['file']}")
                return 0

            if args.command == "generate":
                template = get_workflow(args.workflow, user_dir=config.data_dir / "workflows",
                                        mock=config.engine_mode == "mock")
                try:
                    params, inputs = json.loads(args.params), json.loads(args.inputs)
                except ValueError as exc:
                    raise CoreError("invalid_params", "请用 JSON 对象填写参数和输入图") from exc
                resolved = resolve(template.spec, args.prompt, params, inputs)
                paths = store.input_paths(template, inputs)
                batch_id = f"bat_{uuid.uuid4().hex[:10]}"
                results = []

                def on_progress(progress: int | None, stage: str) -> None:
                    if not as_json:
                        prefix = f"{progress}% " if progress is not None else ""
                        print(prefix + stage, file=sys.stderr, flush=True)

                for item in split_batch(template.spec, resolved):
                    req = GenerateRequest(template, args.prompt, store.temp_dir, item, paths)
                    result = runner.run_one(req, inputs=inputs, batch_id=batch_id, on_progress=on_progress)
                    results.append({
                        "job_id": result.job_id, "asset_id": result.asset["id"],
                        "asset": result.asset, "file": str(result.asset_path), "engine": result.engine_id,
                        "workflow_id": result.workflow_id, "metrics": result.metrics, "inputs": inputs, "params": item,
                    })
                if as_json:
                    _print_json({"batch_id": batch_id, "items": results})
                else:
                    for output in results:
                        print(f"生成完成：{output['asset_id']} 耗时 {output['metrics']['elapsed_s']} 秒 {output['file']}")
                return 0
        finally:
            store.close()
    except CoreError as exc:
        if as_json:
            _print_json({"error": exc.to_dict()})
        else:
            print(f"错误 [{exc.code}]: {exc.message}", file=sys.stderr)
        return 1

    return 0


def main() -> None:
    raise SystemExit(run_cli())


if __name__ == "__main__":
    main()
