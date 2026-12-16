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
from win_aigc.engines.base import GenerateRequest, LoraItem
from win_aigc.errors import CoreError
from win_aigc.runner import CoreRunner, build_engines
from win_aigc.server import API_VERSION, CoreServer
from win_aigc.store import CoreStore


def _configure_stdio_utf8() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _parse_lora_arg(raw: str) -> LoraItem:
    if ":" in raw:
        name, raw_weight = raw.rsplit(":", 1)
        try:
            weight = float(raw_weight)
        except ValueError as exc:
            raise CoreError(
                "invalid_params",
                f"LoRA 权重格式错误：{raw}（应为 文件名:权重，例如 style.safetensors:0.8）",
            ) from exc
        return LoraItem(name=name.strip(), weight=weight)
    return LoraItem(name=raw.strip(), weight=1.0)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="win-aigc",
        description="Windows 本地 AIGC 生成核心（ComfyUI 生图 + Tela 图生视频）",
    )
    parser.add_argument("--data-dir", help="核心数据目录（默认跟随 DSH_PLUGINS_HOME）")
    parser.add_argument("--assets-dir", help="成品目录（默认 <data-dir>/assets）")
    parser.add_argument("--comfy-url", help="ComfyUI 服务地址（默认 http://127.0.0.1:8000）")
    parser.add_argument("--tela-bin", help="Tela 可执行文件路径")
    parser.add_argument("--tela-models", help="Tela 模型根目录（TELA_MODELS）")
    parser.add_argument(
        "--engine-mode",
        choices=["real", "mock"],
        help="覆盖引擎模式（默认读取 DSH_WIN_AIGC_ENGINE，否则 real）",
    )
    parser.add_argument("--json", action="store_true", dest="as_json", help="以 JSON 格式输出结果")

    sub = parser.add_subparsers(dest="command", required=True)

    p_doc = sub.add_parser("doctor", help="检测系统、显卡、目录、ComfyUI 与 Tela 环境")
    p_doc.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_opt = sub.add_parser("options", help="查看当前可用的工作流、模型与 LoRA 清单")
    p_opt.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_img = sub.add_parser("image", help="文字生图")
    p_img.add_argument("--prompt", required=True, help="生图提示词")
    p_img.add_argument("--count", type=int, default=1, help="生成张数（1–8，默认 1）")
    p_img.add_argument("--workflow", help="工作流编号（默认 krea2_turbo）")
    p_img.add_argument("--width", type=int, help="图片宽度")
    p_img.add_argument("--height", type=int, help="图片高度")
    p_img.add_argument("--steps", type=int, help="采样步数")
    p_img.add_argument("--cfg", type=float, help="CFG 强度")
    p_img.add_argument("--seed", type=int, help="起始随机种子（多张时依次 +1）")
    p_img.add_argument("--lora", action="append", default=[], help="挂载 LoRA（格式：文件名:权重，可重复）")
    p_img.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

    p_vid = sub.add_parser("video", help="基于成品图生成视频")
    p_vid.add_argument("--asset", required=True, help="首帧成品编号（asset_id）")
    p_vid.add_argument("--prompt", required=True, help="视频动作与音频提示词")
    p_vid.add_argument("--workflow", help="视频工作流编号（默认 minimax_h3_i2v）")
    p_vid.add_argument("--width", type=int, help="视频宽度（默认 768）")
    p_vid.add_argument("--height", type=int, help="视频高度（默认 1344）")
    p_vid.add_argument("--frames", type=int, help="总帧数（97 或 121，默认 97）")
    p_vid.add_argument("--shift", help="视频/音频时间偏移（默认 7/3）")
    p_vid.add_argument("--audio", choices=["generate", "none"], help="音频模式（默认 generate）")
    p_vid.add_argument("--seed", type=int, help="随机种子")
    p_vid.add_argument("--json", action="store_true", dest="as_json", default=argparse.SUPPRESS, help="以 JSON 格式输出")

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

            if args.command == "image":
                count = int(args.count)
                if count < 1 or count > 8:
                    raise CoreError("invalid_params", f"单次生图张数须在 1–8 之间，当前为 {count}")
                loras = tuple(_parse_lora_arg(raw) for raw in args.lora)
                batch_id = f"bat_{uuid.uuid4().hex[:10]}"
                results: list[dict[str, Any]] = []

                for idx in range(count):
                    seed = (int(args.seed) + idx) if args.seed is not None else None
                    req = GenerateRequest(
                        kind="image",
                        prompt=args.prompt,
                        output_dir=store.temp_dir,
                        workflow_id=args.workflow,
                        seed=seed,
                        width=args.width,
                        height=args.height,
                        steps=args.steps,
                        cfg=args.cfg,
                        loras=loras,
                    )

                    def _log_prog(pct: int, stage: str, _i: int = idx) -> None:
                        if not as_json:
                            print(f"  [图 {_i + 1}/{count}] {pct:3d}% {stage}", file=sys.stderr, flush=True)

                    res = runner.run_one(req, batch_id=batch_id, on_progress=_log_prog)
                    results.append(
                        {
                            "job_id": res.job_id,
                            "asset_id": res.asset["id"],
                            "asset": res.asset,
                            "file": str(res.asset_path),
                            "engine": res.engine_id,
                            "workflow_id": res.workflow_id,
                            "metrics": res.metrics,
                        }
                    )

                if as_json:
                    _print_json({"batch_id": batch_id, "items": results})
                else:
                    for item in results:
                        m = item["metrics"]
                        peak = f" 峰值显存={m['peak_used_mib']}MiB" if m.get("peak_used_mib") else ""
                        print(
                            f"生图完成: asset_id={item['asset_id']} ({item['asset']['width']}x{item['asset']['height']}) "
                            f"耗时={m['elapsed_s']}s{peak}\n  文件: {item['file']}"
                        )
                return 0

            if args.command == "video":
                asset = store.get_asset(args.asset)
                if asset is None:
                    raise CoreError(
                        "asset_not_found",
                        f"找不到首帧成品：{args.asset}",
                        {"asset_id": args.asset},
                    )
                if asset["kind"] != "image":
                    raise CoreError(
                        "invalid_params",
                        f"图生视频的首帧必须是图片成品，{args.asset} 的类型为 {asset['kind']}",
                    )
                first_frame = store.resolve_asset_path(asset)
                req = GenerateRequest(
                    kind="video",
                    prompt=args.prompt,
                    output_dir=store.temp_dir,
                    workflow_id=args.workflow,
                    seed=args.seed,
                    width=args.width,
                    height=args.height,
                    frames=args.frames,
                    shift=args.shift,
                    audio=args.audio,
                    input_image_path=first_frame,
                )

                def _log_vprog(pct: int, stage: str) -> None:
                    if not as_json:
                        print(f"  [视频] {pct:3d}% {stage}", file=sys.stderr, flush=True)

                res = runner.run_one(req, input_asset_id=asset["id"], on_progress=_log_vprog)
                payload = {
                    "job_id": res.job_id,
                    "asset_id": res.asset["id"],
                    "input_asset_id": asset["id"],
                    "asset": res.asset,
                    "file": str(res.asset_path),
                    "engine": res.engine_id,
                    "workflow_id": res.workflow_id,
                    "metrics": res.metrics,
                }
                if as_json:
                    _print_json(payload)
                else:
                    m = res.metrics
                    peak = f" 峰值显存={m['peak_used_mib']}MiB" if m.get("peak_used_mib") else ""
                    dur = f" 时长={res.asset['duration_ms'] / 1000:.2f}s" if res.asset.get("duration_ms") else ""
                    print(
                        f"视频完成: asset_id={res.asset['id']} ({res.asset['width']}x{res.asset['height']}{dur}) "
                        f"耗时={m['elapsed_s']}s{peak}\n  文件: {res.asset_path}"
                    )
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
