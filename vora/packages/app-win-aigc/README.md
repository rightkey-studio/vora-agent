# @vora/app-win-aigc（本地 AI 创作）

Vora Agent 内置 App。在装有 NVIDIA 显卡的 Windows x64 电脑上，用本机已安装的 ComfyUI（文字生图）和 Tela（MiniMax-H3 INT4 图生视频）在本地生成。macOS 显示介绍页，不启动生成核心，也不向 Agent 提供工具。

## 结构

- `core/`：独立的 Python 生成核心（Python 3.12 + `uv.lock`）。负责环境检测、单卡 FIFO 队列、显存调度、崩溃恢复、SQLite、成品存储，以及本机回环 HTTP API（`/v1/*`）。不依赖 Vora Agent，可以单独从命令行运行。
- `index.mjs`：`createWinAigcApp({ pluginsRoot, capabilities })` 返回 `dispatch`（页面操作）、`openMedia`（媒体流）、`capabilities.tools`（Agent 工具）和 `close`。它不引用 Cordis 或 DSH，由 [App 边界检查](../../independent/check-app-boundary.mjs) 把关。
- `core-process.js`、`uv.js`：查找 `uv`，共四级；缺失时按 SHA-256 校验下载。另负责核心子进程的保活与退出回收，以及把媒体请求转发到核心（支持分段读取）。
- `paths.js`：管理数据目录、引擎设置的读写与校验，以及成品目录迁移。
- `rpc.js`、`tools.js`：页面操作和 7 个 Agent 工具。
- `ui/`：页面源码，由独立客户端的 esbuild 插件 [apps/client/win-aigc](../../apps/client/win-aigc/build.mjs) 打包并做源码检查，不随安装包分发。

页面操作经 [Host 适配](../../apps/host/win-aigc/index.mjs) 和 [`win-aigc/*` 操作清单](../client-api/win-aigc.mjs) 进入 `dispatch`。页面里的图片和视频地址是 `vora-ui://app/win-aigc/media/<asset_id>/(file|thumb)[/deleted]`，桌面主进程用 `win-aigc/media/open|read|close` 分块读取。

## 生成核心

首次启动时，核心在数据目录下用 uv 建 Python 环境，所以只在页面或 Agent 工具第一次用到时启动。启动过一次之后，Vora Agent 每次打开都在后台启动核心，接着处理上次排队的任务。关闭 Vora Agent 会结束核心进程。

单独运行：

```sh
uv run --project vora/packages/app-win-aigc/core win-aigc doctor
uv run --project vora/packages/app-win-aigc/core win-aigc image --prompt "雨夜街头的女孩" --count 1
uv run --project vora/packages/app-win-aigc/core win-aigc video --asset <asset_id> --prompt "镜头缓慢推进"
```

没有显卡时设置 `WIN_AIGC_ENGINE=mock`，任何平台都能跑通完整流程。安装包把 `core/` 解包到 `app.asar.unpacked`，uv 直接读取其中的文件。

## 数据目录与设置

数据存放在 `<插件数据根目录>/win-aigc/`。根目录默认是 `%USERPROFILE%\.dsh-plugins`，可以用 `DSH_PLUGINS_HOME` 改到别处。内容包括：

- `win-aigc.sqlite`：任务与成品元数据。
- `runtime\`：Python 虚拟环境 `runtime\venv\`，以及按需校验并缓存的 `runtime\bin\uv.exe`。
- `assets\`：默认成品目录。
- `settings.json`：引擎设置。

引擎设置在页面右上角的环境胶囊或环境检查清单里打开，可以改 ComfyUI 地址、ComfyUI 安装目录、Tela 程序、H3 模型目录和成品目录。修改成品目录时队列必须为空，旧文件会自动迁移。修改其余引擎设置后，核心会重启并重新检测环境。`settings.json` 不存在时，App 会把旧版插件在 `config.json` 里的 `win-aigc` 设置导入一次。

## Agent 工具

只在 Windows（或 mock 模式）上通过 `provideCapabilities('本地 AI 创作', { tools })` 提供：

- `win_aigc_status`：查询环境与显存状态。引擎不可用时附带缺失的检查项。
- `win_aigc_options`：查询可用的工作流、模型和 LoRA。
- `win_aigc_generate_image`：提交文字生图，单次 1–8 张，立即返回任务编号。
- `win_aigc_generate_video`：用一张成品图提交图生视频，单次 1 段，立即返回任务编号。
- `win_aigc_jobs`：查询任务进度和产出的成品编号，最多等待 30 秒。
- `win_aigc_cancel`：取消排队中或运行中的任务。
- `win_aigc_assets`：按类型、时间和提示词关键词查找成品。

## 检查

- `node scripts/check-win-aigc.mjs`：在 mock 核心上运行 uv 探测与下载、设置、核心启停与双开锁、页面操作、桌面媒体路径、Agent 工具，以及 App 的打开和关闭。
- `node scripts/check-win-aigc-client.mjs`：在 jsdom 里运行打包后的页面，覆盖 macOS 介绍页、引擎设置、环境清单、生成、查看器和环境胶囊。
- `cd core && uv run pytest`：生成核心的单元测试。

真实 ComfyUI、Tela 和显卡行为需要在 Windows 实机上验收。

## 第三方许可

见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
