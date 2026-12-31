# @vora/app-win-aigc（本地 AI 创作）

Vora Agent 内置 App。在 Windows x64 电脑上，用本机已安装的 ComfyUI（文生图、图生图和高清放大）和 Tela（MiniMax-H3 INT4 图生视频）在本地生成。macOS 显示介绍页，不启动生成核心，也不向 Agent 提供工具。

## 结构

- `core/`：独立的 Python 生成核心（Python 3.12 + `uv.lock`）。负责环境检测、单卡 FIFO 队列、显存调度、崩溃恢复、SQLite、成品存储，以及本机回环 HTTP API（`/v1/*`）。不依赖 Vora Agent，可以单独从命令行运行。
- `index.mjs`：`createWinAigcApp({ dataHome, capabilities })` 返回 `dispatch`（页面操作）、`openMedia`（媒体流）、`capabilities.tools`（Agent 工具）和 `close`。它不引用 Cordis 或 DSH，由 [App 边界检查](../../independent/check-app-boundary.mjs) 把关。
- `core-process.js`、`uv.js`：查找 `uv`，共四级；缺失时按 SHA-256 校验下载。另负责核心子进程的保活与退出回收，以及把媒体请求转发到核心（支持分段读取）。
- `paths.js`：管理数据目录、引擎设置的读写与校验，以及成品目录迁移。
- `rpc.js`、`tools.js`：页面操作、6 个生成工具和 Windows x64 上的 3 个安装工具。
- [apps/client/win-aigc](../../apps/client/win-aigc/) 直接参加客户端 JSX 构建和源码检查。弹出菜单、比例、图片位、提示、媒体预览和查看器与画布共用，右侧对话由宿主的伙伴标签页提供。

页面操作经 [Host 适配](../../apps/host/win-aigc/index.mjs) 和 [`win-aigc/*` 操作清单](../client-api/win-aigc.mjs) 进入 `dispatch`。页面里的图片和视频地址是 `vora-ui://app/win-aigc/media/<asset_id>/(file|thumb)[/deleted]`，桌面主进程用 `win-aigc/media/open|read|close` 分块读取。

## Windows 环境安装

[安装服务](environment.js)与 Python 核心独立运行。页面操作以 `environment/` 开头。所有窗口共享 `environment.json` 的选择、自动打开选项和单件任务，只有一个宿主进程能写。其他宿主可读安装记录和已写入的分片大小，接管写锁后先重读记录。核心配置通过 `settings/update` 合并局部字段，安装运行中和受管 ComfyUI 启动中不能从页面改写设置。启动日志在 `engines.log`。

- `get` 读记录、安装状态、当前盘的空余字节 `free`、安装峰值需求 `peak` 和预计剩余 `remaining`。`refresh` 探测已配置的目录、本机 ComfyUI 地址和 Tela 安装位置。`use {id,path}` 只接受发现列表中的一项。其他位置由用户在设置中指定。
- `plan {ids?,directory?,autoStart?}` 保存选择。当前清单排除已识别的组件。`start {revision}` 开始下载前重新探测，待装内容或位置变化时需要重新确认。`pause`、`resume`、`cancel` 控制同一队列。下载中退出后自动续传，手动暂停会保留。磁盘不足时可先改安装目录再继续，已完成的项保留原位。用户版引擎沿用配置的模型目录。
- `update {id}` 先在新目录验证程序能启动，再切换设置。已启用新版但旧文件被占用时，重试仅清理旧文件和下载分片。`remove {id}` 按受管清单移除文件，保留新增文件和用户原有模型。`folder {id?}` 打开组件所在位置。`launch` 只启动受管 ComfyUI，优先用 8188，已占用时另选回环端口。退出时只有自己启动并能确认队列为空的进程才会关闭。

[清单](catalog.js)固定下载源、版本、字节数和 SHA-256。程序大小来自发布包与压缩目录，模型来自固定版本的文件元数据，均为十进制字节。磁盘预算计入暂存包和解压空间，实际占用还取决于文件系统、运行缓存和临时文件。Real-ESRGAN 权重仅支持手动放置。

ComfyUI 可以从多个目录加载模型。环境页先按文件大小检查磁盘上的模型。已配置的目录可以包含 `models` 子目录，也可以直接包含各类权重。对于当前连接的本机 ComfyUI，环境页还按类别查询 `/models/{category}`，所需文件名齐全就排除该模型的下载。仅由服务识别时，`path` 为空，页面不提供文件夹或删除操作。节点和工作流能否运行由生成核心检查。

Tela 程序路径留空时，环境页依次查找 `PATH` 和 `%LOCALAPPDATA%\tela\bin\tela.exe`。H3 模型目录留空时，环境页和生成核心都会查找 `TELA_MODELS`。安装服务仅从该变量读取本机普通目录，补装仍以确认页的位置为准。已有 MiniMax-H3 主模型还可按已验证的另一种文件大小和 safetensors 头部摘要识别。此检查不验证现有文件的全部权重，下载文件仍须通过清单中的完整 SHA-256 校验。

第一次在「生成」页勾选程序和模型。可以只选一种生成能力，或取消模型只装程序。在确认页核对来源、许可、位置和总大小后点「同意并安装」。任一类工作流通过核心检查后，点「开始生成」进入创作，余下的安装在后台继续。多个页面从同一安装服务读取选择和进度。取消会清理未完成的下载，保留已装好的内容。

顶部「环境」显示下载和异常状态，点开可以操作生成队列或释放显存。在「管理环境」中点某一项安装，确认框只列本次选中的程序和模型。外部安装的引擎可查看版本，只有 Vora 管理的组件提供更新或删除操作。展开程序可查看缺少的文件、设置路径、选择已发现的程序。自行安装的 ComfyUI 需要手动打开。向它安装模型之前，填写包含 `models` 的安装目录。已有程序的模型位置由其设置决定，换安装盘不会移动原文件。

默认伙伴可用、已接好对话模型并开启本应用时，「让 Vora 带我装」会打开它的对话并发送安装请求。已打开对话时，可以直接在对话里提出请求。伙伴可发起确认，只有本机用户在卡片或页面上明确同意后才会启动。卡片提交一次性标识和当前安装版本，页面先装会同步结束卡片等待。拒绝、停止对话或退出会使待确认的卡片失效。对话记录只按批次显示进度和最近一件装好的用途，不能用历史记录再次安装。安装途中可以让伙伴暂停，确认继续或换到可用的盘。

## 生成核心

`settings/get` 返回 `supported`。不支持的平台只读设置并显示说明。支持的平台先载入历史和工作流，在后台检查环境，第一次进入生成时显示四步引导。页面切到后台即停止轮询。

受管 ComfyUI 默认随应用打开，可以在环境页关闭。打开期间，宿主在数据目录原子写入 `comfy-start.json`，以本次宿主的随机标识和截止时间限定等待。核心先验证声明、图片输入和参数，将请求写入原有 SQLite 队列。切换端口重启核心后仍按队列顺序处理，实际提交前再核对依赖与 LoRA。启动失败或等待超时会让对应任务失败，排除问题后可以重试。该信号不会授权执行程序，也不改变队列的暂停设置。

建议使用至少有 12 GB 显存的 NVIDIA 显卡。显存偏小、读不到显卡或 Tela 报告显卡不兼容时，环境检查以 `warning` 和 `hint` 提示，仍会核对引擎、模型和成品目录。读不到显存时 `gpu` 为 `null`。成品目录空间偏紧只提醒，无法写入时不能生成。

工作流的 `vram.min_free_mib` 是估计值。复用同一工作流的热缓存时不重复卸载。需要释放缓存时先让行外部任务，再复查显存。总显存达到估计值但暂时不够用时，队列在 `queue_reason` 显示等待原因，显存释放后继续。总量低于估计值或没有读数时直接尝试，实际生成遇到显存不足时以 `insufficient_vram` 失败。

首次启动时，核心在数据目录下用 uv 建 Python 环境，所以只在页面或 Agent 工具第一次用到时启动。启动过一次之后，Vora Agent 每次打开都在后台启动核心，接着处理上次排队的任务。关闭 Vora Agent 会结束核心进程。

单独运行：

```sh
uv run --project vora/packages/app-win-aigc/core win-aigc doctor
uv run --project vora/packages/app-win-aigc/core win-aigc options --json
uv run --project vora/packages/app-win-aigc/core win-aigc generate --workflow krea2_turbo --prompt "雨夜街头的女孩" --params '{"count":2,"ratio":"9:16"}' --json
uv run --project vora/packages/app-win-aigc/core win-aigc generate --workflow krea2_i2i --inputs '{"source":"ast_1234"}' --prompt "换成雪天" --params '{"denoise":0.6}' --json
uv run --project vora/packages/app-win-aigc/core win-aigc generate --workflow upscale --inputs '{"source":"ast_1234"}' --params '{"scale":2}' --json
uv run --project vora/packages/app-win-aigc/core win-aigc generate --workflow minimax_h3_i2v --inputs '{"frame":"ast_1234"}' --prompt "镜头缓慢推进" --params '{"seconds":8}' --json
```

离线测试可设置 `WIN_AIGC_ENGINE=mock`。模拟引擎使用相同的声明、校验和数据库，生成占位 PNG 和供测试的 MP4 容器。安装包把 `core/` 解包到 `app.asar.unpacked`，uv 直接读取其中的文件。

## 用原图生成

`inputs.source` 填已有作品或导入图片的编号。核心把图片以任务编号、图片位序号和随机后缀命名，通过 `POST /upload/image` 上传到 ComfyUI 的输入目录，不允许覆盖。图生图会按原比例缩放到约 100 万像素，宽高对齐 32 像素，再进行 VAE 编码和采样。高清放大需要本机 `models/upscale_models/RealESRGAN_x4plus.pth`，见[来源和许可](THIRD_PARTY_NOTICES.md)。先用模型生成 4 倍图，选择 2 倍时再用 Lanczos 缩到原图宽高的 2 倍。

ComfyUI 通过 `/ws?clientId=…` 发送节点进度，核心按 `prompt_id` 匹配当前任务。百分比表示当前节点完成的步数或分块比例。切换节点、没有步数或断线时，`progress` 为 `null`。任务状态和结果始终按 `/queue` 和 `/history/{id}` 确认。下一次提交重新连接。

声明里的实测值来自 RTX 4060 Ti 16 GB 和 ComfyUI 0.48.0，原图为 768×1344。每次先卸载模型，从提交图到历史记录出现结果计时。显存用 `nvidia-smi` 采样，`min_free_mib` 取运行峰值相对基线的增量，有多档时取其中最大值。更大的原图可能需要更多显存。

| 工作流 | 输出尺寸 | 用时 | 基线 / 峰值（MiB） |
| --- | --- | --- | --- |
| 图生图，8 步 | 768×1344 | 29.52 秒 | 2289 / 15640 |
| 高清放大，2 倍 | 1536×2688 | 9.14 秒 | 2288 / 6385 |
| 高清放大，4 倍 | 3072×5376 | 9.95 秒 | 2284 / 6385 |

MiniMax-H3 INT4 图生视频的 `params.seconds` 接受 1–27 整秒，默认 4 秒。[Tela 单次 Spark 模式](https://github.com/sfumato-ai/tela/blob/v0.6.3/skills/tela/tasks/minimax-h3/long-video.md) 在显存足够时可达 651 帧。核心按 24 帧/秒选取最接近目标的 `17k + 5` 帧，成片误差最多 8 帧。旧版 `frames` 字符串 `"97"`、`"121"` 在新提交和重新编辑时分别转成 4、5 秒，不能与 `seconds` 同传。按原任务重试沿用旧快照的帧数。新视频关闭 Tela 的生成参数元数据，避免把本机路径写进成品。

生成耗时从任务开始运行算到成功入库。核心取本机最近 32 条成功的 Tela 图生视频，按对齐后的帧数取中位数，同一帧数优先采用声音设置一致的记录。相邻两档之间线性插值，超出样本范围按最近一档的每帧用时折算。无可用记录时采用 RTX 4060 Ti 16 GB、768×1344 有声实测值（107 帧用时 196.56 秒，124 帧用时 230.39 秒）。分辨率、显存和其他程序的负载会影响实际用时。

## LoRA 与本机状态

在「生成」点 LoRA，可按名称、相对路径、模型、标签、触发词和备注搜索。默认先列最近用过的，明确不适用的折叠在末尾。勾选和收藏不会重排已打开的列表。选中后，滑杆调节 0 到 2，数值框可填 −4 到 4。只有点击「加触发词」才会改动提示词。

从「管理 LoRA」或顶栏「LoRA」进入整理页，可按标签、适用模型和文件夹筛选，批量收藏和增删标签。点开一项可编辑显示名、触发词、常用强度、备注和示例图，查看使用记录与文件位置。「用它生成」优先使用当前工作流，否则切到支持它的工作流。排序方式在两处共用，列表或宫格偏好分别记住。「作品」筛选只列当前清单里用过的 LoRA。

图片工作流以 ComfyUI 的 `LoraLoaderModelOnly.lora_name` 清单为准。提交、历史、整理信息和作品筛选使用同一个完整相对名，例如 `{"name":"styles\\ink.safetensors","weight":0.8}`。修改显示名不改文件和工作流。切换模型目录后，同一相对名仍对应原记录。仅当两边都明确写了模型系列且不匹配时才会拒绝生成。

`options/get` 先返回文件名 `loras` 和已有的 `lora_info`。当 `lora_pending` 为真时，用 `loras/list {}` 读取进度，任务完成或作品删除、恢复后也用它更新。元数据按当前核心进程缓存，`loras/list {refresh:true}` 重新读取清单、元数据和本机文件。提交时独立复核实际选中的文件。队列轮询不扫描 LoRA。

`loras/update {names,patch}` 一次修改至多 4096 个清单中的文件，返回全部条目。可改显示名 `alias`、收藏 `star`、触发词 `words`、备注 `note`、常用强度 `strength`（−4 至 4）、示例图 `sample`，用 `add`、`drop` 数组增删标签。名称和触发词最多 200 字，备注 500 字，每个标签 12 字，每个文件 64 个标签。任一条无效则整批不保存。

示例图优先使用自选的未删除图片，`sample` 传作品编号或 `assets/import` 返回的图片编号，传 `null` 清除自选。原有 `loras/sample {name,asset_id}` 只接受生成的图片。没有可见的自选图时，依次使用同名预览和第一次单独使用它生成的图片。删除作品隐藏对应示例，恢复后可继续使用。每个生成成功的图片任务计一次，记住完成时间和强度，试跑不计。

本机 ComfyUI 目录已配置且文件可核实时，`loras/reveal {name}` 在文件管理器中定位文件，清单补充字节数和文件创建时间（Unix 秒）。同目录的同名 PNG、JPEG、WebP 预览优先读带 `.preview` 的版本，通过媒体通道只提供重新编码的缩略图。触发词优先读用户填写值，其次是模型元数据和同名 `.civitai.info`、`.json` 中明确声明的触发词。不根据文件名、训练标签或修改时间推断缺失信息。

在 RTX 4060 Ti 16 GB、ComfyUI 0.48.0 上，两次文生图各使用一个强度为 0.8 的 LoRA。每次先释放模型，从核心受理到成品入库计时，按 `nvidia-smi` 采样整卡显存。

| 工作流与 LoRA | 输出尺寸 | 用时 | 基线 / 峰值（MiB） |
| --- | --- | --- | --- |
| Krea-2 Turbo，softwatercolor | 768×1344 | 48.73 秒 | 2294 / 15741 |
| Z-Image Turbo，pixel_art_style_z_image_turbo | 768×1344 | 26.30 秒 | 2209 / 15598 |

`models/folder` 仅接受引擎和预设目录类别。ComfyUI 安装目录下有 `models` 时从该目录查找，否则把设置值当作共享模型根目录。H3 模型用设置里的目录或 `TELA_MODELS`。

## 在客户端导入工作流

先打开 ComfyUI，用「工作流 → 导出（API）」导出 JSON，再在生成页的工作流菜单底部选「导入工作流」。可以选择文件或把文件拖入窗口。只接受 1 MB 以内、最多 512 个节点、含 `SaveImage` 的本地图片图。普通编辑器文件、视频输出和未列入 [USER_NODES](core/win_aigc/workflows/__init__.py) 的节点不可运行。缺模型或节点时查看清单，手动补齐后点「重新检查」。模拟模式没有真实节点清单，不能从窗口新增导入。

导入器按本机 `/object_info` 生成控件。连线不作为参数。加载图片节点变成图片位，默认必填，可改成选填。选填位留空时传 1 × 1 的透明 PNG，不会打开原文件里指定的图片。正向采样直接连接的首个文本编码节点用于提示词，其他文字作为文字控件。模型文件固定使用当前清单中的名称。设备、精度和模型类型默认不显示。批量大小改由队列处理，单个节点固定为 1。可以改名称和显示位置，右侧调整的试跑值只用于本次预览，保存的默认值来自导出的图。

试跑前在右侧添加必填图片。一次试跑只出一张，使用正式任务的单卡队列、引擎切换和外部任务让行。预览图、临时上传及试跑记录不进入作品、回收站或生成记录。关闭窗口会撤销排队中的试跑，运行中则请求停止，等工作线程退出该任务后再清理。核心重启时清掉中断的试跑。ComfyUI 一侧使用 `temp` 和 `PreviewImage`，临时缓存和引擎历史由 ComfyUI 自己管理，Vora 不直接删除其文件。

试跑成功后才能保存到「我的」。核心为每个导入生成独立编号，在 `<数据目录>/win-aigc/workflows/` 写入同名图和声明。只有从窗口导入的条目可在菜单里编辑、删除和撤销。编辑仅能改显示名称、必填状态和参数位置，不改图、节点绑定或取值范围，无需重新试跑。旧作品与重试仍使用提交时的声明。

## 添加工作流

在 [core/win_aigc/workflows](core/win_aigc/workflows/) 放入一份 ComfyUI 导出（API）的 JSON 和一份同目录的 `*.spec.json` 声明。参考 [Krea-2 Turbo](core/win_aigc/workflows/krea2_turbo.spec.json)。本机测试可以将两份文件放进 `<数据目录>/win-aigc/workflows/`，重开页面后查看 `options/get`。自带和用户目录分开读取。用户文件不能覆盖自带编号、引用其他目录、指定输出文件名或调用任意节点。可用的本地图片节点见 [USER_NODES](core/win_aigc/workflows/__init__.py)。

- 顶层写唯一的 `id`、名称 `name`、简介 `about`、图标 `icon`、模型 `model: {id,name}`（通用工作流填 `null`）、`engine: "comfyui"`、`kind: "image"` 和图的文件名 `graph_file`。按图补全 `required_nodes`、`required_models` 和显存要求 `vram.min_free_mib`。Tela 的参数由适配器转成命令行参数，无需图。
- `inputs` 是图片位数组。每项写 `key`、`label`、`type: "image"`、`required` 和指向 LoadImage 的 `bind`。没有图片就填 `[]`。`prompt` 写 `hint`、`required`、`bind`。不需要提示词就填 `null`。
- `params` 是控件数组。每项写 `key`、`label`、`type`、`default`，可写 `short`（用 `{}` 插入值）、`help`、`unit` 和 `group`。默认显示在输入框，`more` 放入更多参数，`hidden` 固定使用默认值。`when: {"enabled":[true]}` 表示开启该开关后才接受这个值。多项条件必须全部成立。不满足时省略该键，节点保留图中的值。
- 同一声明的输入和参数不能重名。`bind: ["23","cfg"]` 写节点编号和输入字段，多处绑定写 `[["23","cfg"],["26","cfg"]]`。字段必须存在且尚未连线。工作流加载失败只停用该项，原因见 `disabled` 和 `reason`。出现不认识的控件会提示「更新 Vora 后可用」。

| 控件 | 写法 |
| --- | --- |
| `ratio` | `options: [["9:16",768,1344],["1:1",1024,1024]]`，`bind: {"width":["22","width"],"height":["22","height"]}`，提交比例名 |
| `number` | `min`、`max`、`step`，步长从最小值起算 |
| `choice` | `options: [[2,"2 倍"],[4,"4 倍"]]`，提交每对的第一项，保留原类型 |
| `switch` | 表单和记录用布尔值，`words` 设开、关文案，`values: ["generate","none"]` 只在发给引擎时转换 |
| `text` | 单行文字，可写 `hint` |
| `seed` | 省略时沿用声明默认值，无默认值或主动清空时随机。记录实际种子，多张按起始种子递增。隐藏时需声明固定整数 |
| `count` | `min`、`max` 限制在 1 到 8。队列每张拆一项，不绑节点，图的 `batch_size` 保持 1 |
| `loras` | `max` 指定上限，默认空数组，提交 `[{name,weight}]`。由 `lora_chain` 指定模型连线 |

### 调用与历史

`batches/list` 首屏另带 `video_timings`。`local` 表示是否使用本机记录，`seconds` 按目标秒数列出预计成片秒数 `duration` 和有声、无声的生成耗时 `sound`、`silent`（秒）。拖动滑杆直接查表，队列刷新时同步更新。

`jobs/submit` 和 `POST /v1/jobs` 接受 `{request_id,workflow_id,prompt,params,inputs,source}`，类型来自声明。输入写成 `{"frame":"ast_1234"}`，来源用 `{"by":"me"}` 或 `{"by":"vora"}`。原来的顶层尺寸、参数、类型及单图字段均已移除。旧命令行的 `image` 和 `video` 统一改用上面的 `generate`。

`batches/list` 对应 `GET /v1/batches`，传 `limit` 和 `cursor`，返回 `{batches:[{batch_id,jobs}],next_cursor}`。整批倒序，批内按提交顺序排列。每项任务的 `asset` 只带成品编号、尺寸、时长、缩略图标记和删除时间，无成品时为 `null`。运行中 `progress: null` 表示进度未知。`assets/list` 对应 `GET /v1/assets`，在分页前应用 `kind`、`workflow_id`、`lora`（文件名或 `none`）、`ratio`、`source`（`me` 或 `vora`）、`origin`（`generated` 或 `imported`）、`since`、`until`、`q` 和 `deleted` 筛选。时间为 Unix 秒。

数据库 v4 在同一事务内保存批次、具名图片、已解析参数和按 `workflow_hash` 去重的声明及图。任务和生成的成品带当时的公开声明 `workflow`。重试单张使用历史快照，再次编辑按当前声明核对参数。升级前先在同目录备份为 `.v<旧版本>.bak`，已有备份不覆盖。v1/v2 根据已保存的工作流编号、参数和尺寸补建历史声明，原有自定义尺寸和采样器只加入对应的历史版本。升级到 v4 时保留 `lora_samples`，从历史声明中找出 LoRA 参数，按成功任务补算 `lora_library` 用量和首张单独生成的图片。

## 数据目录与设置

数据存放在 `<数据目录>/win-aigc/`。数据目录默认是 `%USERPROFILE%\.vora-agent\data`，可以用 `VORA_DATA_HOME` 改到别处。内容包括：

- `win-aigc.sqlite`：任务与成品元数据。
- `runtime\`：Python 虚拟环境 `runtime\venv\`，以及按需校验并缓存的 `runtime\bin\uv.exe`。
- `assets\`：默认成品目录。
- `settings.json`：引擎设置。

本机的 `assets/folder` 只打开当前配置的作品目录，不接收路径。在环境页展开程序可改 ComfyUI 地址、ComfyUI 安装目录、Tela 程序和 H3 模型目录。在「位置」更改作品目录时队列必须为空，旧文件会自动迁移。修改其余引擎设置后，核心会重启并重新检测环境。`settings.json` 不存在时，App 会把旧版插件在 `config.json` 里的 `win-aigc` 设置导入一次。

## Agent 工具

只在 Windows（或 mock 模式）上通过 `provideCapabilities('本地 AI 创作', { tools })` 提供：

- `win_aigc_status`：查询环境与显存状态。引擎不可用时附带缺失的检查项。
- `win_aigc_environment`：查看安装清单、勾选、盘符、空间和进度，不返回文件路径或下载地址。安装类工具只在 Windows x64 提供。
- `win_aigc_install`：沿用页面勾选，或只传清单中的 `ids`。已有进行中的安装时返回进度。
- `win_aigc_install_control`：`pause` 暂停安装，`resume` 请求继续，`move` 只接受检测到的盘符，如 `E`。运行时先暂停再换盘，未完成的批次换盘后继续。
- `win_aigc_options`：查工作流、模型和 LoRA。工作流含图片位、提示词要求、参数声明及停用原因，不含本机绝对路径、节点或绑定。
- `win_aigc_generate`：按声明提交图片或视频。只需指定 `workflow_id` 和声明要求的 `prompt`、`params`、`inputs`，可传 `request_id`。立即返回 `{batch_id,deduplicated,jobs}`，记录标「Vora 提交」。
- `win_aigc_jobs`：查任务的输入、实际参数、进度和成品编号，最多等待 30 秒。
- `win_aigc_cancel`：取消排队中或运行中的任务。
- `win_aigc_assets`：从新到旧查找作品，可按类型、时间、关键词、工作流、LoRA、比例、提交人和生成或导入筛选。

伙伴先查 `win_aigc_options`，按当前声明填值。例如「把最近那张放大 2 倍」，用 `win_aigc_assets` 查 `{"kind":"image","limit":1}`，取第一项的 `id`，向 `win_aigc_generate` 提交 `{"workflow_id":"upscale","inputs":{"source":"ast_1234"},"params":{"scale":2}}`。用户接着说「改成 4 倍」时，用 `win_aigc_jobs` 查上次任务，保留原图、提示词和其他参数，只把 `scale` 改为 `4`。修改后省略或更换请求编号，只有同一请求重试才复用。

## 检查

- `node scripts/check-win-aigc.mjs`：用本地小文件检查安装清单与所有工作流、断点续传、换位置、退出恢复、取消、路径防护和更新回退，再用 mock 核心检查设置、核心启停、页面操作、媒体路径和 Agent 工具。
- `node scripts/check-win-aigc-client.mjs`：在 jsdom 里运行客户端 JSX，覆盖离线版权与风险提示、显卡告警下的安装确认、说明页、引擎设置、准备清单、按声明生成的控件和图片位、提交和队列、历史回填、查看器、作品翻页与筛选、回收站、轮询与本机状态。
- `cd core && uv run pytest`：生成核心的单元测试。

真实 ComfyUI、Tela 和显卡行为需要在 Windows 实机上验收。

## 第三方许可

Windows 顶栏「环境」左侧的「重要提示」列出风险与免责声明、版权说明、模型和程序的来源与许可。首次准备、安装中或环境服务不可用时都能离线阅读，点链接才会请求系统浏览器打开外部页面。查看提示不代表同意安装，也不改变安装进度。

[公开许可资料](licenses.js)是客户端入口，安装清单和提示共用同一份摘要。新增组件时对照[第三方许可](THIRD_PARTY_NOTICES.md)核实当前版本的授权与限制。公开资料只收录项目页和许可页，文件下载地址及安装逻辑保留在安装服务。
