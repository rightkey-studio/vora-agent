# 本地生成（app-win-aigc）：第一版方案

界面名称 2026-12-28 改为「本地 AI 创作」，下文仍用旧名「本地生成」。

状态：2026-12-16 定稿。第 1 到 4 步先按 DSH 插件 `@dsh-plugins/dsh-win-aigc` 完成，2026-12-18 改为 Vora 内置 App `@vora/app-win-aigc`（见[第 15 节](#15-改为内置-app)）。导航名「本地生成」，不另起产品名。下文第 1 到 13 节是插件阶段的方案和实测记录，其中的插件写法以第 15 节为准。

它是 Windows 电脑上的本地 AIGC 驱动：上面接 Agent 和页面，下面接 ComfyUI、Tela 和显卡。在装有 NVIDIA 显卡的 Windows 电脑上，用本机的 ComfyUI 和 Tela 生图、图生视频。用户可以在页面上操作，也可以让 Agent 操作。第一版给自己和团队内部用，标记 Beta，源码随本仓库公开。

本文里标「待实测」的内容还没有证据，统一列在[第 12 节](#12-待实测)，开发时先验证再依赖。

## 1. 范围

| 第一版做 | 第一版不做 |
| --- | --- |
| 检测环境，接入已经装好的 ComfyUI 和 Tela | 自动下载、安装引擎和模型 |
| 文字生图、图生视频 | 混剪、音频处理、模型训练 |
| 任务队列、单卡排队、切换引擎时释放显存 | 多显卡、多任务并行 |
| 成品库：查看、看参数、再来一次、用图生视频 | 收藏、分类、标签，上传到 Vora 素材库 |
| Agent 工具：查状态、提交、查进度、取消、找成品 | 生图技巧 skill、风格库、灵感树 |
| | 定时产出、从其他电脑调用 |

**整体验收**：在 Windows 上对 Agent 说「画一张雨夜街头的女孩，出 4 张」，成品出现在页面里；选一张说「用这张生成视频」，视频也出现在页面里。中途重启 Vora Agent，任务不丢、不重复生成。

## 2. 边界

dsh-win-aigc 只回答一个问题：**给定一份写好的提示词和参数，怎样在这台电脑上可靠地生成出来。**「提示词该怎么写」不归它管。

| 内容 | 归属 | 和 dsh-win-aigc 的关系 |
| --- | --- | --- |
| 引擎接入、工作流模板、队列、显存、成品 | dsh-win-aigc | 自己持有 |
| 灵感树（IdeaTree） | 以后单独建插件，纯数据处理，Windows 和 Mac 都能用 | 只输出提示词文本，不认识引擎、模型和显存 |
| 生图技巧、风格配方 | 以后单独分发的 skill | Agent 读完 skill，把结果填进提交参数 |
| 剪辑、切片、修图 | 规划中的 AIGC 创作 | 不做 |
| 画布、素材库、积分 | Vora 服务 | 第一版不连接，访客可用 |

必须守住的规则：

1. dsh-win-aigc 的代码、数据库和接口里不出现灵感树、风格配方的概念，也不 import 它们。
2. 其他插件不读 dsh-win-aigc 的数据库和文件。第一版由 Agent 分别调用两边的工具来衔接。
3. 提交任务时可以附带 `source`（来源插件和对方的编号），dsh-win-aigc 只原样保存，不解析。
4. LoRA 对 dsh-win-aigc 只是「文件名加权重」。触发词、适合什么画风，属于技巧。
5. 工作流模板属于引擎接入，只描述怎么跑，不含审美预设。

成品库只回答「生成过什么、文件在哪、用了什么参数」，不做素材整理。本地成品的权威在本机，和 Vora 素材库是两份独立的东西，不自动同步。

## 3. 总体结构

```mermaid
flowchart LR
  User[用户] --> Page[插件页面]
  User --> Agent[Agent 主任务]
  Page -->|RPC| Host[插件 Host<br/>Node]
  Agent -->|工具| Host
  Host -->|本机 HTTP 加令牌| Core[生成核心<br/>Python]
  Core --> DB[(任务与成品<br/>SQLite)]
  Core --> Files[(成品文件)]
  Core --> Comfy[ComfyUI]
  Core --> Tela[Tela]
```

| 部分 | 职责 | 不做 |
| --- | --- | --- |
| 生成核心 | 环境检测、队列、显存调度、引擎适配、成品入库，是任务和成品唯一的真源 | 不认识 Vora Agent、DSH 和 Agent 会话 |
| 插件 Host | 启停核心、校验参数、转发请求和媒体、注册 Agent 工具 | 不保存任务状态 |
| 插件页面 | 展示和操作 | 不直接访问核心，不接触令牌 |

核心能脱离插件用命令行运行。这既是开源用户单独使用的入口，也是排查问题的办法：命令行能跑通而页面不行，问题就在插件一侧。

## 4. 目录

```text
packages/dsh-win-aigc/
  package.json            dsh.meta、设置项、Beta 标记
  cordis.patch.yml
  README.md
  dsh/                    Host 与页面
    index.js              注册 RPC、媒体路由和 Agent 工具
    core-process.js       启停核心
    rpc.js  tools.js  paths.js
    client.source.js      页面源码，构建成 client.js
    ui/
  core/                   Python 核心，不 import 任何 DSH 内容
    pyproject.toml  uv.lock
    win_aigc/
      cli.py  server.py   命令行与本机 HTTP
      doctor.py           环境检测
      queue.py  gpu.py    队列与显存
      store.py            SQLite 与成品文件
      engines/            base.py  comfyui.py  tela.py  mock.py
      workflows/          工作流模板与参数说明
    tests/
```

运行数据不放在仓库和插件目录里，插件更新或重装不会碰到它（改为 App 后目录不变）：

```text
%USERPROFILE%\.vora-agent\data\win-aigc\     跟随 VORA_DATA_HOME
  win-aigc.sqlite
  runtime\                            核心的 Python 虚拟环境与按需缓存的 uv.exe
  logs\
  assets\                             默认成品目录，可在设置里改到其他硬盘
    2026\12\<asset_id>.png
    thumbs\
    trash\
```

数据库只存相对成品目录的路径。修改成品目录时要求队列为空，并把旧文件一起移过去；移动失败就保留原设置，避免成品分散在两处。

## 5. 生成核心

### 5.1 进程

- 用 Python 3.12，依赖由 `uv.lock` 锁定。`uv` 不进仓库和插件包：Host 按 `PATH` → ComfyUI Desktop 自带 `uv.exe`（`%LOCALAPPDATA%\Programs\ComfyUI\resources\uv\win\uv.exe`）→ `%USERPROFILE%\.local\bin\uv.exe` / `runtime\bin\uv.exe` 顺序探测，均缺失时按固定版本与 SHA256 校验（支持环境变量和 Windows 系统代理）自动下载到 `runtime\bin\uv.exe`，并通过 `UV_PROJECT_ENVIRONMENT` 把虚拟环境放到 `runtime\`，不写进插件目录。
- Windows 下插件加载时由 Host 后台异步拉起核心，保证重启 Vora Agent 后立即恢复上次未完成或排队中的任务（拉起失败不阻塞插件加载）；macOS 非 `mock` 模式不启动核心进程。
- Host 启动核心时传入数据目录，用环境变量传一次性令牌。核心监听 `127.0.0.1` 的随机端口，在标准输出打印一行 JSON 报告端口和接口版本。每个请求都要带令牌。
- 核心的标准输入由 Host 一直持有，关闭即退出，所以 Vora Agent 崩溃也不会留下核心进程。做法与内容解析的 `packages/dsh-content/dsh/parse-service.js` 相同。
- 数据目录有独占锁。第二个核心启动时直接报「本地生成已在另一个窗口运行」，不等待，也不抢。
- 重启 Vora Agent 会停止核心，但不会停止用户自己启动的 ComfyUI。

### 5.2 引擎接口

每个引擎实现同一组方法，队列不写任何针对某个引擎的判断：

| 方法 | 作用 |
| --- | --- |
| `probe()` | 是否可用、版本、地址，不可用时给出原因代码 |
| `options()` | 当前能用的工作流、模型、LoRA 和参数范围，从引擎实时读取 |
| `validate(request)` | 提交前检查参数、模型和节点是否齐全 |
| `submit(request)` | 交给引擎，返回引擎侧编号 |
| `poll(ref)` | 进度、完成的文件或失败原因 |
| `cancel(ref)` | 只取消这一个任务 |
| `release()` | 释放显存，并确认真的释放了 |

`mock` 引擎返回固定的图和视频，用来在 Mac 上开发界面，也用于自动测试。它代替旧项目里分散的预演判断。

**ComfyUI**

- 通过 HTTP 接口使用：`/prompt` 提交、`/history` 查结果、`/queue` 看队列、`/free` 释放显存、`/object_info` 读节点与模型清单。
- 每个工作流是一份 API 格式的 JSON，加一份参数说明：哪个参数写进哪个节点、依赖哪些节点和模型。换工作流不改代码。
- 用户自己也可能在用同一个 ComfyUI。`/queue` 里有别人的任务时，我们等待，不中断，也不调用 `/free`。

**Tela**

- 第一版只支持 MiniMax-H3 INT4 图生视频，默认 `768×1344`、4 秒、`--shift 7/3`。时长与画布共用选择器，拖动时更新[生成耗时预估](../../packages/app-win-aigc/README.md)。
- 以命令行子进程（`tela render --preview off`）逐任务调用，并绑定 Windows Job Object（`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`）：任务结束、取消或核心异常退出时均由系统回收进程树，显存随进程退出立即归零。非 TTY 管道下按阶段日志（模型加载、提示词编码、DiT 采样、VAE 解码、封装）上报进度；不使用 `tela serve`（启动即加载单一模型且无显存释放接口）。

### 5.3 任务

一张图或一段视频就是一个任务。一次要 4 张，就建 4 个任务，共用一个 `batch_id`，每个任务单独显示进度、失败和重试。

```mermaid
stateDiagram-v2
  [*] --> queued: 提交
  queued --> running: 轮到它且显存够
  running --> succeeded: 文件已入库
  running --> failed: 引擎报错或结果丢失
  queued --> canceled: 用户取消
  running --> canceled: 引擎确认停止
```

- **防重复**：提交必须带 `request_id`。同一个编号重复提交，返回原来的任务，不再生成一次。
- **先记录再执行**：任务先写入数据库，再交给引擎；拿到引擎侧编号后立即保存。
- **重启恢复**：排队的继续排队。运行中的用引擎侧编号查询：还在跑就继续等，已完成就入库，查不到就标为失败，原因写「生成中断」。不自动重跑，由用户点「重试」；重试会新建一个任务，原任务保持失败。
- **提交结果不明**：请求发出但没收到编号时，先到引擎的队列和历史里按我们附带的标记查找，找不到才算失败。
- **入库顺序**：先写临时文件，校验能打开，再改名到正式位置，最后在同一个事务里写成品和任务状态。启动时清理残留的临时文件。

### 5.4 单卡调度

同一时间只跑一个任务。开始一个任务前依次检查：

1. 用户是否开了「暂停生成」。开了就不启动新任务，正在跑的照常完成。
2. 上一个任务如果用的是另一个引擎，先让它释放显存，并用 `nvidia-smi` 确认。
3. 剩余显存是否够这个工作流。需要多少写在工作流参数说明里，数值来自实测。
4. 不够就继续排队，页面写明「显存不足，需要约 X GB，当前剩余 Y GB」，定期重新检查。

我们只能管住自己发起的任务，不结束用户的其他程序。同一引擎的连续任务不释放显存，避免反复加载模型。队列严格先进先出，第一版不为减少切换而调整顺序。

### 5.5 Windows 约束

核心和插件都遵循项目的 [macOS 与 Windows 兼容规则](../Knowledge/standards/conventions.md#macos-与-windows-兼容)，Python 代码同样适用。本插件另有三条：

- 临时文件和 `trash\` 都放在成品目录内，保证改名不跨盘符。
- 启动 Python 时设 `PYTHONUTF8=1`，否则中文提示词和日志可能乱码。
- 工作流的哈希按解析后的 JSON 计算，不按文件字节。

### 5.6 数据

| 表 | 主要字段 |
| --- | --- |
| `jobs` | `id`、`request_id`（唯一）、`batch_id`、`kind`（`image`、`video`）、`engine`、`workflow_id`、`params`、`input_asset_id`、`source`、`status`、`progress`、`engine_ref`、`error_code`、`error_detail`、各阶段时间 |
| `assets` | `id`、`job_id`（导入的为空）、`kind`、`origin`（`generated`、`imported`）、`path`、`sha256`、`width`、`height`、`duration_ms`、`thumb_path`、`created_at`、`deleted_at` |

- `params` 保存任务真正执行时的完整参数：提示词、种子、尺寸、步数、模型和 LoRA 的文件名与权重、工作流内容的哈希、引擎版本。随机种子在提交时就定下来。
- 「再来一次」用原参数换新种子；「用同样参数」保留种子。模型已被删除时，提交前说明缺哪个文件。
- 图生视频的首帧必须是成品库里的图。用户拖进来的图先导入成 `imported` 成品，再引用它。
- 删除是移到 `trash\`，可以撤回；清空回收站才真正删除，需要确认。被视频引用的图删除后，视频仍可播放和查看参数。
- 数据库带版本号，升级前先备份数据库文件。

## 6. 接口

### 6.1 核心的 HTTP 接口

| 请求 | 作用 |
| --- | --- |
| `GET /v1/status` | 接口版本、引擎状态、显存、是否暂停 |
| `POST /v1/doctor` | 完整检测一次 |
| `GET /v1/options` | 工作流、模型、LoRA 和参数范围 |
| `POST /v1/jobs` | 提交，可一次多个 |
| `GET /v1/jobs`、`GET /v1/jobs/{id}` | 查询，支持「某个时间之后的变化」 |
| `POST /v1/jobs/{id}/cancel`、`/retry` | 取消、重试 |
| `POST /v1/queue/pause`、`/resume` | 暂停、继续 |
| `POST /v1/engines/{id}/release` | 立即释放显存，有任务在跑时拒绝 |
| `GET /v1/assets`、`GET /v1/assets/{id}` | 成品列表与详情，游标分页 |
| `POST /v1/assets/import` | 导入图片 |
| `POST /v1/assets/{id}/delete`、`/restore` | 移到回收站、恢复 |
| `POST /v1/assets/{id}/reveal` | 仅本机模式：在文件管理器中选中成品；远程模式返回不支持 |
| `GET /v1/assets/{id}/file`、`/thumb` | 读文件和缩略图，支持分段读取 |

接口只收发编号，从不收发本机绝对路径。以后做远程时直接沿用，不用改契约。

错误统一为 `code`、`message`、`details`：`message` 是能直接给用户看的中文，引擎的英文原文只写进日志和 `details`。

### 6.2 Agent 工具

由「本地 AI 创作」App 向已启用这项能力的伙伴提供工具。调用示例见 [Agent 工具](../../packages/app-win-aigc/README.md#agent-工具)。

| 工具 | 作用 |
| --- | --- |
| `win_aigc_status` | 能不能生成；不能时缺什么 |
| `win_aigc_options` | 查工作流的图片位、提示词要求、参数声明、模型和 LoRA |
| `win_aigc_generate` | 按所选工作流的声明提交图片或视频 |
| `win_aigc_jobs` | 查进度，可等待最多 30 秒 |
| `win_aigc_cancel` | 取消指定任务 |
| `win_aigc_assets` | 按时间、类型、关键词、工作流、LoRA、比例和来源找作品 |

- 生成工具提交后立即返回任务编号，不占着对话等视频跑完。
- 本地生成不花积分，用户在对话里提出要求即可提交，不再弹确认。
- 不给 Agent 释放显存、删除成品、改设置的工具，这些由用户在页面上操作。

### 6.3 页面与 Host

插件阶段：页面走官方 Connection RPC，通道 `/dsh-win-aigc`，`authority: 'loopback'`。缩略图和视频由 Host 的 `/dsh-win-aigc/media/` 路由转发，只接受本机同源的 GET 请求，支持分段读取。核心的令牌和端口不传给页面。改为 App 后的通信见第 15 节。

## 7. 页面

对标即梦、Midjourney 网页版：成品铺满页面，底部一个输入区。只有一个主视图，不分「生成」和「成品」两页。

```text
┌ 本地生成      全部 图片 视频        [就绪 · 剩余 12.4 GB]  搜索 ┐
│                                                              │
│   [生成中 42%]  [排队]  [图]  [图]                             │
│   [图]  [视频]  [图]  [图]                                     │
│                                                              │
│        ┌ 提示词输入区 ────────────────────────────┐            │
│        │ 图片 / 视频   工作流   尺寸   数量    生成 │            │
│        └──────────────────────────────────────────┘            │
└──────────────────────────────────────────────────────────────┘
```

- **生成**：提交那一刻，任务就以真实比例的占位卡出现在最前面，进度、排队原因和失败都显示在卡片上。
- **视频**：切到「视频」后要选首帧，可以从成品里选、拖进来或粘贴。成品图的菜单里直接有「生成视频」。
- **查看**：单击图或视频打开查看器，右侧是参数和操作：再来一次、生成视频、打开文件位置、删除。LoRA、步数、种子等收进「更多参数」。
- **环境状态**：右上角一个胶囊，点开是引擎状态、显存、「暂停生成」和「释放显存」。
- **第一次打开**：环境没准备好时，页面主体就是检查清单，每一项写明状态、缺什么、怎么补，并有「重新检测」。全部通过后进入正常页面。
- **在 Mac 上**：页面写明「需要 Windows 和 NVIDIA 显卡」，不出现检测和引擎设置。

视觉按 [DESIGN.md](../../DESIGN.md)，使用 `--vora-*` 令牌。旧项目的 React 组件可以搬交互逻辑，样式、数据请求和图标都要换。

## 8. 环境检测

`doctor` 返回一张清单，页面、命令行和 Agent 用的是同一份结果：

| 检查 | 不通过时 |
| --- | --- |
| Windows x64、NVIDIA 显卡、驱动、显存 | 说明最低要求，后面的不再检查 |
| 成品目录可写、剩余空间 | 换目录 |
| ComfyUI 能连上、版本 | 填地址；填过安装目录时可以点「启动」 |
| 工作流需要的节点、模型、LoRA | 列出缺少的文件名和应放的文件夹 |
| Tela 程序、版本、MiniMax-H3 模型、FFmpeg | 填程序和模型位置，或安装 FFmpeg |

每项状态是 `ok`、`warning`、`blocked`，附固定的原因代码。图片和视频分别判断，只装了 ComfyUI 也能正常生图。

谁启动谁停止：由本插件启动的引擎可以由它停止；用户自己启动的引擎，只连接，不关闭。

设置项放在 `dsh.meta.configSchema`：ComfyUI 地址、ComfyUI 安装目录（可空）、Tela 程序位置、H3 模型位置、成品目录。

## 9. 打包、Beta 与公开

- **一个插件包，两个平台通用。** 包里只有 JS、Python 源码和工作流模板。Python 虚拟环境、ComfyUI、Tela 和模型都不进包，所以不需要分 Windows 包和 Mac 包。
- 交付档是扩展，不加入首发预装名单，因此 Vora Agent 的安装包不变大，没有显卡的用户不受影响。代价是它不走现有的插件热更新，内部使用时从仓库更新。
- 以后如果预装，`core/` 也要像 `native/` 一样从 `app.asar` 解包，否则 Python 读不到。
- **Beta**：`dsh.meta` 新增 `stage: "beta"`，Hub 在插件名后显示「Beta」。Hub 目前没有这个字段，要一起加，并在 `check-hub.mjs` 里限定可用的值。页面内不再重复提示。
- **仓库是公开的，推送就等于发布。** 从旧项目搬代码前，去掉本机路径、账号、令牌、个人图片、提示词库和数据库。工作流模板里也常带本机路径和私人文件名，要逐个检查。
- 仓库不放任何模型和 LoRA 文件，只写名称和官方下载地址。Tela、MiniMax-H3 和所用节点的许可待核实，结果写进 `THIRD_PARTY_NOTICES.md`。

## 10. 从旧项目搬什么

旧项目是 Windows 上的 `comfyui-for-image`。迁移时重新整理进新结构，不整个复制。

| 旧内容 | 处理 |
| --- | --- |
| ComfyUI 的提交与释放显存代码 | 搬进 `engines/comfyui.py`，按新接口改写 |
| Tela 实验脚本 | 搬进 `engines/tela.py` |
| SQLite 与资产入库 | 参考后重写，表结构按第 5.6 节 |
| 零显存预演 | 换成 `mock` 引擎 |
| 图库、批量队列界面 | 搬交互，重做样式和数据请求 |
| 独立网页的外壳、路由、登录和主题 | 不搬 |
| 灵感树、词库 | 不搬，留给以后的独立插件 |
| 5 套风格配方、两个 skill | 不搬；其中的工作流可以去掉风格后做模板 |
| 定时任务 | 不搬 |
| 旧成品 | 第一版不导入，旧项目保留可看 |

## 11. 开发顺序

每一步都能单独验收，前一步没通过就不开始下一步。

### 第 1 步：核心用命令行跑通

只写 `core/`，不碰插件。目标命令：

```text
win-aigc doctor
win-aigc image --prompt "雨夜街头的女孩" --count 1
win-aigc video --asset <asset_id> --prompt "..."
```

验收：

- 连续执行「图 → 视频 → 图」三次，没有显存溢出，中间不需要人工关引擎。
- 记录每一步的显存峰值、释放后的剩余显存和耗时，写进工作流参数说明。
- 关掉 ComfyUI、删掉一个模型、占满显存，各得到一条看得懂的原因。
- 第 12 节的待实测项全部有结论。

### 第 2 步：队列与恢复

加上 HTTP 接口、SQLite 队列和成品入库。

验收：

- 生成过程中强制结束核心再启动，任务能接上或标为「生成中断」，没有重复生成，也没有坏文件进库。
- 同一个 `request_id` 提交两次只有一个任务。
- 在 ComfyUI 网页里手动排一个任务，我们的任务会等待，也不会打断它。

### 第 3 步：接进 Vora Agent

建插件包，Host 管理核心，注册 Agent 工具，Hub 显示 Beta。

验收：只靠对话完成整体验收里的流程；退出 Vora Agent 后没有残留的核心进程；停用再启用插件后工具正常。

### 第 4 步：页面

在 Mac 或 Windows 上用 `mock` 引擎开发，最后在 Windows 上用真实引擎验收。

验收：第一次使用的人只看页面就能完成「检测环境 → 出图 → 生成视频 → 找到文件」；深色和浅色都看过；失败、排队和空状态都有说明。

### 第 5 步：团队内测

在第二台 Windows 电脑上，按 README 从零接入一次。把卡住的地方改进流程，而不是加说明。

## 12. 待实测

实测环境（2026-12-17）：Windows x64、NVIDIA GeForce RTX 4060 Ti 16 GB（总显存 16380 MiB，驱动 581.80，桌面空载已用约 2.1–3.3 GiB）、ComfyUI 0.48.0、sfumato tela 0.5.21（abi v5）、uv 0.8.13。

| 问题 | 影响 | 实测结论 |
| --- | --- | --- |
| Tela 的调用方式：命令行、常驻服务，还是都有 | 进度、取消和释放显存的做法 | **两者都有（`tela render` / `tela serve`），采用命令行 `tela render --preview off`**。`tela serve` 启动即加载固定模型且无 `/free` 或 `/unload` 接口；`tela render` 退出后显存 0 秒归零（实测退回 2138 MiB 已用 / 13972 MiB 剩余），取消时终止进程树即可。非 TTY 管道下输出阶段日志（无逐 step 百分比），按阶段上报进度。 |
| Tela 输出的视频格式能否直接在页面里播放，是否自带音频 | 不能直接播放就得转码 | **可直接播放，无需转码，默认自带音频**。实测输出 MP4 为 `H.264 (avc1, High, yuv420p, 24 fps)` + `AAC-LC (32 kHz, stereo)`，且 `moov` 位于 `mdat` 之前（已 faststart），可直接 `<video>` 分段播放；支持 `--audio none` 关闭音频。 |
| Tela 自身是否依赖 FFmpeg | 是的话列进环境检测，但不作为我们的功能 | **强依赖**。移除 `PATH` 中的 FFmpeg 且未设 `TELA_FFMPEG` 时，`tela doctor --json` 报告 `media.ffmpeg/ffprobe=false` 且总状态 `ok=false`，`tela render -o *.mp4` 在加载模型前即以退出码 1 报错。已列入 `doctor` 的 Tela 环境检查。 |
| ComfyUI 调用 `/free` 后实际剩余显存，是否需要等待 | 切换引擎的判断条件 | **必须等待并用 `nvidia-smi` 确认**。`POST /free`（`unload_models=true, free_memory=true`）仅置队列标志并在 <1 ms 返回 HTTP 200；实测 t+0.08 s 时仍占用 9.4–10.5 GiB，至 t+0.53–0.78 s 才释放回基线（约 2.1–2.5 GiB 已用 / 13.5–13.9 GiB 剩余）。另 `/system_stats` 的 `vram_free` 比 `nvidia-smi` 高约 1.2–1.6 GiB，以 `nvidia-smi` 为准。 |
| 当前 ComfyUI 版本能否只中断指定任务 | 不能时，只在确认运行中的是我们的任务后才中断 | **支持定向中断**。ComfyUI 0.48.0 的 `POST /interrupt` 支持 JSON `{"prompt_id": "<id>"}`，核对 `queue_running` 匹配后才中断；实测传入非运行 ID 不会打断当前任务，传入当前 ID 准确中断（`/history` 记为 `execution_interrupted`）。排队中任务用 `POST /queue` 的 `{"delete": ["<id>"]}` 定向删除。 |
| 每个工作流的显存需求 | 排队判断 | RTX 4060 Ti 16 GB 实测（768×1344，含连续 3 轮「图→视频→图」验收）：Krea-2 Turbo FP8（8 步）峰值总显存 15586–15614 MiB（冷启 32.5–33.1 s、热缓存 29.4–30.7 s，完工滞留约 14.0 GiB，`/free` 后剩余 14035–14185 MiB）；Z-Image Turbo BF16（8 步）峰值 15287 MiB（冷启 27.9 s，释放后剩余 13946 MiB）；Tela MiniMax-H3 INT4 I2V（97 帧、`--shift 7/3`、`vram-budget=auto`）峰值 15521–15815 MiB（自动流式卸载 4/50 块，耗时 198.1–201.3 s，退出即余 14039–14125 MiB）。启动前建议剩余显存门槛：ComfyUI 工作流 10.0 GiB（同引擎同工作流连续复用热缓存时不重复释放），Tela H3 I2V 11.0 GiB。 |
| Windows 开发版装上扩展插件的步骤 | 技能地图已在 Windows 开发版实测可用，但装法没有写进文档；开发版启动脚本只链接预装名单 | **经运行中开发版的「插件 › 添加插件」以 `link:<绝对路径>` 安装并立即启用**。CLI 命令 `dsh plugin --profile desktop` 会被拒绝（desktop profile 由 Electron 应用独占管理）；通过界面传入 `link:<仓库绝对路径>\vora\packages\dsh-win-aigc` 会写入 `development/home/profiles/desktop/package.json`（`dependencies` + `dsh.profile.bundles`）并在该 profile 下建立指向源码的 junction，跨 `pnpm start:desktop` 重启持久保留，无需改动预装名单或上游文件。 |
| 只开了系统代理、没设环境变量时，`uv` 能否下载依赖 | 不能时由 Host 把代理传给它 | **可以**。在清除 `HTTP_PROXY`/`HTTPS_PROXY` 环境变量、仅开启 Windows 系统代理（`127.0.0.1:10808`）下实测 `uv 0.8.13`，其自动读取系统代理并走 CONNECT 隧道拉取 PyPI 元数据，Host 无需手工注入注册表代理。 |
| Windows 上结束核心时子进程是否一起退出 | 避免残留的 Tela 进程占着显存 | **默认不会，使用 Win32 Job Object 后立即一起退出**。实测直接强杀父进程（`TerminateProcess`）会遗留子进程；将子进程加入带 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 标志的 Job Object 后，父进程被强杀或调用 `TerminateJobObject` 时 `tela.exe` 在 <0.5 s 内退出，显存即刻归零。 |
| Agent 工具的结果能否带图片 | 决定 Agent 能不能自己看图挑选，第一版默认由用户挑 | **当前不能**。DSH 底层 `ToolOutputDefinition.render()` 虽支持返回含 `ImageBlock` 的 `ContentBlock[]`，但 Vora Agent 的 `assistantMain.provideCapabilities` 在 DSH 引擎（`dsh/partner-engine.js`）与 Codex 引擎（`core/engine/partner-mcp.js`）两侧均固定将工具返回值序列化为单个 `text` 块。第一版保持由用户在页面看图挑选并用 `asset_id` 指示 Agent 生成视频；后续如需支持，须扩展 `ProductTool` 输出契约。 |

视频封面直接用首帧图的缩略图，不为此引入 FFmpeg。

## 13. 开发与调试

核心（第 1、2 步）只需要仓库、`uv` 和本机引擎，不需要构建 Vora Agent：

```sh
uv run --project vora/packages/app-win-aigc/core win-aigc doctor
```

第 3 步开始按[开发手册](../Knowledge/development/development-playbook.md#vora-agent-开发版)从源码运行 Vora Agent。改 Host 要重启应用，改页面要重新构建再刷新。

- `WIN_AIGC_ENGINE=mock` 强制使用假引擎，Mac 上也能打开完整页面。这个变量只用于开发，不出现在设置里。
- `core/tests/` 只用 `mock` 引擎和假的 ComfyUI 服务，不需要显卡。真实引擎的检查单独做成命令，在 Windows 上手动跑。
- `scripts/check-win-aigc.mjs` 覆盖核心启停、参数校验、媒体路径、设置和工具，`scripts/check-win-aigc-client.mjs` 覆盖页面；两者都在 `scripts/check-suites.json` 的 `check` 里。

## 14. 以后的扩展

**远程使用**：另一台电脑（包括 Mac）的 Vora Agent，选择这台 Windows 作为执行环境，发送同一套接口请求。成品和队列仍只在 Windows 上，不做双向同步。Windows 端默认不对外开放，需要在本机逐台授权，可随时撤销。第一版只为它保留两件事：接口只用编号，提交带 `request_id`。不提前写设备、授权和中转的代码。

**灵感树插件**：输出提示词列表，由 Agent 或用户点「去生成」提交。如果要做按钮直达，由本地生成提供一个窄服务，只接受提示词、参数和 `source`；本地生成不可用时灵感树照常可用。

**自动安装**：等接入流程和版本稳定后，再做固定版本、可续传、带校验的安装器。

## 15. 改为内置 App

2026-12-18，独立客户端按 M8 把业务功能做成内置 App：App 不引用 Cordis 和 DSH，由 [App 边界检查](../../independent/check-app-boundary.mjs) 把关。本地生成随之改写，Python 核心不变，只换 Node 一侧的接法。

| 部分 | 插件阶段 | App |
| --- | --- | --- |
| 包 | `packages/dsh-win-aigc`，`dsh/index.js` 注册 RPC、媒体路由和工具 | `packages/app-win-aigc`，`createWinAigcApp({ pluginsRoot, capabilities })` 返回 `dispatch`、`openMedia`、工具和 `close` |
| 页面通信 | Connection RPC `/dsh-win-aigc` | `window.vora.request('win-aigc/<操作>')`，操作清单在 [client-api](../../packages/client-api/win-aigc.mjs)，Host 适配在 [apps/host/win-aigc](../../apps/host/win-aigc/index.mjs) |
| 媒体 | Host 回环端口 `/dsh-win-aigc/media/` | `vora-ui://app/win-aigc/media/<编号>/(file\|thumb)[/deleted]`，桌面主进程经 `win-aigc/media/open\|read\|close` 分块读取，与内容运营共用 [apps/host/media.mjs](../../apps/host/media.mjs) |
| 页面构建 | `dsh/client.source.js` 编译成 `client.js` | [页面 JSX](../../apps/client/win-aigc/) 直接参加独立客户端构建和源码检查；导航放在「更多」，所有平台都注册 |
| 设置 | Hub 的插件设置，存在 `config.json` | 页面内的「引擎设置」弹窗，存在 `win-aigc/settings.json`；首次打开导入一次旧插件设置 |
| macOS | 页面只显示一句不支持 | 介绍页：运行要求、已有功能和即将推出（一键安装、模型下载、远程控制）；不启动核心，不提供 Agent 工具 |
| 核心启动 | 插件加载时在后台拉起 | 核心在本机跑过一次后，开机后台拉起并恢复队列；第一次由页面或 Agent 工具按需拉起，避免没装引擎的 Windows 用户在启动时下载 uv 和 Python |
| 打包 | 扩展，不进安装包 | 进安装包，`core/` 解包到 `app.asar.unpacked`，`ui/` 和 `core/tests` 不分发 |
| 开发变量 | `DSH_WIN_AIGC_ENGINE` | `WIN_AIGC_ENGINE` |

第 9 节「扩展、不预装」和「Hub 显示 Beta」不再适用：本地生成随安装包分发，macOS 上用介绍页代替。旧的 Windows 开发版启动脚本 `scripts/start-dev-desktop.ps1` 只服务于 DSH 桌面版，已删除。

验证：`check-win-aigc.mjs` 用真实 Python 核心加 mock 引擎跑通设置、App 打开与关闭、桌面媒体路径；`check-win-aigc-client.mjs` 在 jsdom 里跑打包后的页面，覆盖 macOS 介绍页和引擎设置。真实 ComfyUI、Tela 和显卡尚未在 App 形态下于 Windows 实机验收。
