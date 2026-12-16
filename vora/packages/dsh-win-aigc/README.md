# @dsh-plugins/dsh-win-aigc（本地生成 · Beta）

在装有 NVIDIA 显卡的 Windows x64 电脑上，通过本机已安装的 ComfyUI（文字生图）和 Tela（MiniMax-H3 INT4 图生视频）执行本地生成。

## 结构

- `core/`：独立 Python 生成核心（Python 3.12 + `uv.lock`），负责环境检测、单卡 FIFO 队列、显存调度、崩溃恢复、SQLite 与成品存储及本机回环 HTTP API（`/v1/*`）。不依赖 DSH 或 Vora Agent，可单独命令行运行。
- `dsh/`：Vora Agent 插件 Host，负责 `uv` 四级探测与缺失按需校验下载、核心子进程保活与优雅回收、回环 RPC（`/dsh-win-aigc`）、同源分段媒体转发（`/dsh-win-aigc/media/`）以及主任务 7 个 Agent 工具。

## 单独运行生成核心

```sh
uv run --project vora/packages/dsh-win-aigc/core win-aigc doctor
uv run --project vora/packages/dsh-win-aigc/core win-aigc image --prompt "雨夜街头的女孩" --count 1
uv run --project vora/packages/dsh-win-aigc/core win-aigc video --asset <asset_id> --prompt "镜头缓慢推进"
```

离线调试（macOS 或无显卡环境）可设置环境变量 `DSH_WIN_AIGC_ENGINE=mock`。

## 数据目录与配置

运行数据存放在 `%USERPROFILE%\.dsh-plugins\win-aigc\`（跟随 `DSH_PLUGINS_HOME`），不写入插件源码目录：

- `win-aigc.sqlite`：任务与成品元数据。
- `runtime\`：Python 虚拟环境（`runtime\venv\`）及按需校验缓存的 `runtime\bin\uv.exe`。
- `assets\`：默认成品目录（可在 Hub 设置中修改；修改时要求队列为空并自动迁移旧文件）。

可在 Vora 设置页的「插件 › 本地生成（Beta）」中配置：ComfyUI 地址、ComfyUI 安装目录、Tela 程序位置、H3 模型位置与成品目录。

## Agent 工具

通过 `assistantMain.provideCapabilities('本地生成', { tools })` 向 Vora 主任务提供 7 个工具：

- `win_aigc_status`：查询环境与显存状态，引擎不可用时附带缺失检查项。
- `win_aigc_options`：查询当前可用工作流、模型与 LoRA 清单。
- `win_aigc_generate_image`：提交文字生图（单次 1–8 张），立即返回任务编号。
- `win_aigc_generate_video`：基于成品图提交图生视频（单次 1 段），立即返回任务编号。
- `win_aigc_jobs`：查询任务进度与产出成品编号，支持最多等待 30 秒。
- `win_aigc_cancel`：取消指定排队中或运行中的任务。
- `win_aigc_assets`：按类型、时间和提示词关键词查找成品库。

## 第三方许可

见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
