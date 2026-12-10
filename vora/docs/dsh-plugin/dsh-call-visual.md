# DSH Call 角色与系统窗口

系统定位见[系统架构](../Knowledge/architecture/system-architecture.md)。Vora 属于交互层。语音资源、通话生命周期和主会话入口由 `dsh-call` 持有。

> **当前状态**：沉浸界面的聊天是 Assistant 提供的 Vora 伙伴聊天（`assistantEvaChat`），Call 不再读写会话；界面结构与控件见 [DSH Call](dsh-call.md) 的沉浸界面一节。

`characterEnabled` 控制角色显示。`presentationMode` 支持 `auto`、`app` 与 `system`。`auto` 在 macOS Desktop 使用系统悬浮，Web 使用应用内浮层。关闭角色后保留简洁语音浮层。角色设置与语音凭据独立保存。

## 精灵图素材制作

项目技能 [eva-sprite-production](../../.agents/skills/eva-sprite-production/SKILL.md) 保存已确认造型、提示词和最终图集。[制作规范](../../.agents/skills/eva-sprite-production/references/production-guide.md) 记录透明通道、公共锚点、下巴和肩颈修复等问题。[动作契约](../../.agents/skills/eva-sprite-production/references/sprite-contract.md) 与[跟随契约](../../.agents/skills/eva-sprite-production/references/follow-contract.md) 维护素材边界。

2026-11-03，用户确认八项动作和修订后的动态跟随素材。悬浮模式使用同一套像素精灵图。用户随后指定沉浸模式只显示已确认的原版高清全身立绘。应用内沉浸及移动端沉浸入口使用静态立绘；应用内悬浮与系统伴随窗口保留动画。原 Live2D 模型、Core、Pixi 依赖和舞蹈调度已移除。

## 服务边界

```mermaid
flowchart LR
  Mixer[原生音频混音器] -->|只读播放电平| Voice
  Voice[dsh-call VoiceRemote] --> Bridge[dshCallVisual v3]
  Bridge --> UI[Vora 场景]
  UI -->|转发已有语音控制| Bridge
  UI -->|只读快照| Renderer[Canvas 2D 精灵播放器]
  Assets[包内 PNG 图集] --> Renderer
  Assistant[Assistant Web Client] -->|assistantEvaChat 组件| UI
```

`dsh-call` 提供 `dshCallVisual` v3：`getSnapshot` / `subscribe` 返回不可变快照；`start`、`stop`、`mic`、`mute`、`setAttention`、`control` 和 `openMain` 转发到原客户端。Client 同时提供绑定原 VoiceRemote 的 `Dock` 组件（沉浸界面的控制坞，`dsh/capsule.js` 的 `CallDock`），它和悬浮胶囊共用一套菜单；场景通过 `surface` 属性把自己的配色和浮层容器交给它。订阅异常被隔离；桥接释放只移除订阅，不停止通话。

角色模块通过 Cordis 可选注入绑定具备 `Dock` 能力的 v3 服务，在 `dsh-call.character` 单角色槽位挂载悬浮容器，在 `dsh-call.actions` 使用 Call 提供的 `Button` 属性显示沉浸入口，在 `shell.overlay` 持有常驻场景与 Radix Dialog。缺少兼容服务时不接入角色及入口。双击悬浮人物与入口按钮进入同一个沉浸场景；双击沿用浏览器原生时序，只有连续两次有效人物轻点才响应，拖动、取消或全屏内双击不触发。进入、退出或卸载插件只影响视觉层。场景打开时焦点落在场景本身，不点亮任何控件。

主机侧 `/dsh-call` 提供 `visual/get-view` 与 `visual/set-view`，不读取任何会话。聊天面板默认不挂载；展开时挂载 Assistant 经 `assistantEvaChat` 提供的组件，收起即卸载，Assistant 不在时面板只说明缺什么。消息的读取、渲染、发送和它们的失败处理都是 Assistant 的事。


## 资源与生命周期

`assets/sprites/eva/manifest.json` 与 `assets/sprites/eva-painted/manifest.json` 是两个皮肤的清单（版本 2，见 [DSH Call](dsh-call.md) 的皮肤一段），分别是像素版和插画版。悬浮胶囊与沉浸控制坞的菜单里都能切换，选择通过同一个角色设置文件保存。两套形象共用已确认的高清静态立绘。

像素版：`illustration.png` 保留用户指定原图的原始字节，尺寸 1024×1536，具有渐变透明通道。另有 17 张独立动作 PNG：8 项动作、8 张附加方向图和 1 张过渡姿势图。中心方向复用待机图。每张为 1024×1536，按 4×4 行优先排列。单帧为 256×384，公共锚点为 `[128,368]`，透明通道仅含 0 和 255。

插画版包含相同的八项动作、九方向循环和十六个过渡姿势。图集为 1024×1664，单帧 256×416，锚点 `[128,400]`。播放器依据清单尺寸切片；插画版启用平滑缩放，保留渐变透明度。两套动画完成本地皮肤选区调色，原图保留。配色与校验规则见[配色规范](../../.agents/skills/eva-sprite-production/references/color-consistency.md)。调色结果的美术确认由用户另行完成。

`/dsh-call-visual/assets/` 只提供包内资源。服务检查本机连接、Host、同源、GET/HEAD、文件类型和大小。服务拒绝路径穿越、符号链接和目录读取。SHA-256 ETag 用于缓存重新验证。`assets/asset-manifest.json` 保存逐文件哈希与来源，许可说明见 `THIRD_PARTY_NOTICES.md`。

加载前校验清单版本、动作集合、方向坐标、16 个中间姿势、时序与相对路径。图片解码后校验尺寸。每个舞台拥有自己的图片、Blob 地址、取消信号和观察器。取消、失败、重试与卸载均释放资源。迟到加载结果无法重新创建已销毁的舞台。资源失败显示重试入口，系统窗口保留简洁语音控件。

应用内悬浮与沉浸场景移动同一个 canvas。切换场景时释放旧渲染器，按模式创建静态立绘或精灵播放器；保留语音状态与位置设置。系统窗口运行时负责桌面悬浮；进入沉浸场景暂时隐藏窗口，退出后按手动隐藏状态恢复。普通桌面主界面打开时继续显示窗口。静态立绘只在加载、尺寸、位置或可见性变化时重绘，不创建动画帧循环，也不读取播放电平。非激活 WKWebView 可将可见窗口报告为 `document.hidden`，因此悬浮模式继续渲染。

静态立绘使用 Canvas 2D 平滑缩放；像素精灵使用最近邻缩放。两者设备像素比例上限为 2。播放器只在帧或布局变化时重画。悬浮命中区域从 256×384 的当前帧读取，扫描线合并保留透明空隙。Canvas 2D 数据从左上角开始。CSS 轮廓使用实际小数尺寸换算。空白允许鼠标穿透；人物有效像素接受拖动与轻点。切入沉浸场景和销毁时清除浮层轮廓。静态立绘的缩小副本仅用于拖动命中，显示始终读取原图。

`dsh/client.source.js`、`visual/renderer.source.js` 和 `companion/client.source.js` 经 `scripts/build-clients.mjs` 构建。应用内、移动端和原生窗口共用按呈现模式选择渲染器的入口。没有独立的声音采集或播放模块进入渲染器。

## 动作与鼠标跟随

悬浮精灵支持待机、说话、微笑、生气、沮丧、开心、应答和疑问。动作保存在 `view.action`，持续循环。`stage.action(id)` 临时播放一轮，随后恢复保存的动作。有效轻点触发应答。助理有声输出临时切换为说话动作。沉浸模式不提供动作菜单、动画开关或视线跟随设置。

鼠标跟随应用于待机。九方向各有完整 16 帧循环。其他动作使用已确认的正面图集。方向判定有进入和退出阈值，避免边界抖动。指针离开应用或关闭跟随后回到中心。原生窗口使用屏幕指针桥接，鼠标位于透明区域或窗口外时仍可改变朝向。

方向动画共享 3400 ms 时钟，眨眼使用第 5–8 帧。转向保留时钟，按 220 ms 经过相邻方向和中间姿势。眨眼开始后完整播放再转向。连续反向时保留当前中间姿势，并最终转向最新目标。持续转向推迟临近眨眼，避免闭眼帧和转向帧互相打断。

悬浮设置 `view.motion` 为 false 或系统要求减少动态效果时，角色显示当前动作的第一帧，并暂停自动转向。动作切换仍可使用。

## 播放电平

说话动作由独立的播放电平与通话阶段驱动。旧 `remoteLevel` 在 `NativeAudio.play()` 接收并入队音频时计算，长句可以在声音播放完成前就收到末尾静音块，不能用作口型时钟。新增观测只读取原生 `AVAudioEngine.mainMixerNode` 输出，不修改原 `onOutput`、`remoteLevel`、PCM、播放队列、`scheduleBuffer` 或 VoiceClient 状态迁移。

| 快照字段 | 含义 |
| --- | --- |
| `playbackLevel` | 混音输出 PCM 的线性 RMS，范围 0–1；不是分贝或系统扬声器音量 |
| `playbackLevelAt` | 采样缓冲末端的 hostTime 换算成 Host 的 Unix 毫秒，用于 Host 有效期校验及识别样本 |
| `playbackMeterSupported` | 原生组件声明了支持的观测协议；旧组件未声明时为 false |
| `playbackReceivedAt` | 视觉桥接首次看到新 Host 样本时记录的客户端本地时间；重复轮询同一样本不续期 |

原生 tap 申请约 100 ms 缓冲，实际时长由系统决定，本次原生输出验证中约为 300 ms；观测发布最多 10 Hz，音频线程不等待遥测锁。时间戳取缓冲末端，避免整个缓冲时长提前耗尽有效期；原生层另外要求缓冲首样本不早于控制重置点，丢弃跨控制边界的窗口。`NativeAudio.playbackSnapshot()` 在关闭、静音、无待播放 source 或样本与 Host 当前时间相差超过 500 ms 时返回零电平。

观测使用独立 `meterEpoch`，随已有 `start`、`clear`、`mute` 命令传递；它不复用或改变原语音播放的代次。静音、取消静音与清队列会清除独立电平缓存，旧 epoch 的迟到记录被拒绝，恢复后须等待新采样。`local-voice` 在原有状态查询结果中合并前三个字段，再经既有约 250 ms 的轮询送到视觉桥接，不通过语音状态机新增更新。

Host 校验样本后，视觉桥接仅在 `playbackLevelAt` 变化时刷新本地 `playbackReceivedAt`。渲染器以该客户端本地时间执行 600 ms 过期判断，不比较 Host 与客户端的墙钟。它还要求有效对话中的助理输出阶段，并拒绝不支持或缺时间的电平，不回退到入队 RMS。静音、待机、断线、打断或电平过期时结束自动说话，恢复当前选择的动作。观测仍包含 tap、轮询和设备输出延迟，不代表物理 DAC 时刻或逐音素同步。

视觉层直接读取 `dshCallVisual.getSnapshot`，保留桥接管理的两个时间字段。每帧读取快照时，不延长旧样本的有效期。关闭视觉层只取消角色加载并调用 `stage.dispose()`。

已有环境更新原生旁路电平桥可使用 `npm run setup:call-local -- --audio-only`。该模式校验并复用现有唤醒模型。精灵播放器接入不要求更改语音线路。

## 界面与布局

左上角回主会话，右上角退出。人物脚下是表达语音阶段的台座光，其下是字幕，底部是控制坞；人物大小、复位、深色场景和形象都在控制坞的更多菜单里。

悬浮角色使用透明全身布局。拖动悬浮人物移动整个助手。沉浸场景拖动人物改变场景位置；方向键微调，Shift 增大步长。位置有界，缩放范围为 50%–180%。重置恢复居中与 100%。指针取消、失焦、隐藏、重试和卸载均释放捕获。浏览器原生双击只在连续两次有效人物轻点后进入沉浸场景。

舞台 padding 定义构图区，画布覆盖整个视口；底部留白随窗口高度增长，容纳台座、两行字幕和控制坞。展开聊天时调整构图中轴，画布尺寸不变，人物、台座、字幕和控制坞一起让位。宽度不超过 820px 时聊天覆盖舞台。菜单和提示浮在场景内部（沉浸界面的焦点边界内）。

## 原生窗口与安装

系统窗口支持右键及 Control-click 打开页面里的菜单（与胶囊的「更多」是同一个），其中「隐藏助手」保留语音状态。Main 的 `dsh_call_show_assistant` 工具可恢复显示，并在执行前后校验当前主会话。沉浸界面仍打开时返回 `waiting_for_immersive_exit`。手动隐藏状态保存在 Host 内存。

Swift `NSPanel` 和 `WKWebView` 使用独立子进程，窗口透明、无边框、非激活，配置 `canJoinAllSpaces` 与 `fullScreenAuxiliary`。角色轮廓来自当前精灵帧的 alpha 数据，和控件矩形一起交给原生窗口判断鼠标命中；空白区域使用 `ignoresMouseEvents`，拖动期间保持捕获。由于透明窗口穿透时 WebKit 不会稳定收到连续鼠标移动，原生命中循环同时把屏幕坐标转换为 DOM 坐标，通过 `DSHCompanion.pointer` 驱动悬停状态和角色朝向；控件点击继续按矩形放行。窗口位置保存显示器身份；显示器配置变化时约束到可见区域。菜单栏提供显示、隐藏、打开沉浸界面和关闭语音。

页面单独构建并包含自身 React、控件与渲染依赖。WKWebView 使用非持久化数据容器，角色设置由 Host 文件管理。Host 使用实际 loopback 地址提供包内页面资源；语音控制通过独立标准输入/输出管道传递 `companion/1` 消息。允许的语音操作仅有开始、停止、麦克风、静音和聆听模式；原生窗口不调用 `voice/attach` 或 `voice/events`。快照包含进程代次和单调序号，控制包含代次、当前通话身份与单调指令标识。重复控制复用原回执，旧通话控制被拒绝；回执丢失后只读取新状态，用户核对后继续操作。

`companion/ensure` 启动或重试窗口；`companion/state` 返回状态并续期沉浸界面租约；`companion/ack-ui` 以一次性标识和令牌完成领取、打开确认。角色双击或菜单请求通过正式 Desktop 的 `dsh://open` 恢复 DSH 页面，由唯一领取的页面打开沉浸界面；15 秒内未确认则取消。沉浸租约在页面关闭或五秒未续期后恢复窗口。隔离预览使用测试回调，保留正式 Deep Link 原状。

插件随包提供 `companion/native/binaries/darwin-arm64` 与 `darwin-x64` 的原生程序及清单。Host 首次启用、组件缺失、损坏或源码版本改变时，从对应架构的包内资源准备完整版本目录，校验后原子切换用户数据目录的 `companion/current` 指针。正常使用无需安装命令或 Swift 工具链。损坏的 current 不覆盖已有已验证回退版本；发布失败保留当前指针。

`npm run build:clients` 同时核验两种架构的原生产物，产物缺失或源码改变时在 macOS 编译并临时签名，校验架构、源码和二进制 SHA-256；当前机器架构另执行真实 hello 握手及退出检查。`--check` 只校验已有产物。开发者可用 `npm run setup:call-companion -- --directory <隔离目录>` 显式准备测试目录，仍需指定隔离 `DSH_HOME`、`DSH_PLUGINS_HOME`。恢复工具见 `scripts/recover-call-companion.mjs`，回退前核对源码与目标程序清单。

Host 状态包含 `preparing`、`starting`、`running`、`fallback` 和 `blocked`；`systemSupported` 表示平台与版本支持，`systemAvailable` 仅在窗口就绪后为真。组件准备失败保留原因，停止后台重复尝试。界面显示“桌面悬浮暂时不可用，助手已显示在应用内”，技术原因收在“查看详情”；“恢复桌面悬浮”执行组件准备和窗口启动，显示进行中状态，并合并同时提交的恢复请求。角色偏好同步失败提供独立的“重新同步”入口。

Host 退出、插件卸载或管道 EOF 释放窗口。60 秒内三次子进程异常退出停止自动重启，DSH 页面恢复应用内浮层；恢复操作清除阻断状态后重新校验、准备并启动窗口。WebKit 页面终止、资源失败、协议不匹配和二进制校验失败保留具体原因。`check-call-companion-delivery.mjs` 覆盖全新目录、损坏恢复、包内资源无效时保留现有程序、并发准备、切换呈现方式、失败停止重复尝试和界面反馈；`check-call-desktop.mjs` 在真实官方 Desktop Host 的独立目录中验证自动准备、WKWebView 就绪和损坏后的恢复，同时核对音频与问题卡片所有权。原生窗口在主队列按可读事件读取 Host 管道，不使用常驻后台阻塞循环；`check-call-companion-memory.mjs` 用包内真实程序逐条读取快照，要求原生内存不随消息数增长（根因见 [KB-120](../Knowledge/development/knowledge-base.md)）。

## 设置与验收

角色动作、缩放、主题、应用内位置和系统位置保存在 `dsh-call/presentation.json`。首次初始化可迁移已有浏览器设置。文件写入后读取校验，再清理旧键。并发初始化保留第一个完成的目标。读取已初始化的设置时，未知角色标识规范化为默认像素 Vora；有效的 `eva` 与 `eva-painted` 标识分别保留，并原子写入新设置。转换保留位置、大小、主题和跟随开关，删除已停用的表情与舞蹈字段。重新读取不重复改写。

1. 资源检查核对真实 PNG 的尺寸、哈希和清单约束。
2. 动画检查覆盖九方向循环、72 种转向、连续反向、完整眨眼和语音状态限制。
3. 交互检查覆盖静态立绘、共享 canvas、模式资源替换、拖动、取消、重试和资源释放。
4. 浏览器检查静态立绘、深浅主题、缩放与悬浮动画恢复。
5. 原生检查核对 WKWebView 渲染、窗口重启、资源失败恢复和语音所有权。

```text
素材检查 → 播放器检查 → 界面检查 → 浏览器验收 → 原生验收
```

模拟音频检查证明视觉切换保留原通话对象。真实通话、听感、物理输出延迟和实体显示器行为需要各自的实机证据。素材确认、代码检查与实际窗口验收分别记录。

2026-11-03 接入验证：完整项目检查通过。浏览器验证八项动作和鼠标跟随。实际 WKWebView 验证八项动作、模拟说话和资源失败恢复。官方 Desktop 0.2.1-rc.3 独立 Host 验证启动和组件恢复。正式桌面重启后，保存设置已转换为 Vora，保留原有位置、大小和主题。Android 应用构建及应用模块检查通过；第三方配网模块的全量检查仍有既有权限错误。本次未执行真实通话和 Android 实机安装。

双形象隔离预览：运行 `npm run preview:voice-ui`，打开 `/characters`。页面使用包内真实播放器和图集，提供形象、八项动作、动画暂停、鼠标跟随及深浅背景控制。该页面保存在浏览器的选择仅影响预览；正式悬浮窗口选择由 Host 保存。
