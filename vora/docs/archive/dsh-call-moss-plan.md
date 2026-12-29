# DSH Call 云端线路改用 MOSS-Live 的重构方案

状态：已决定的方案（2026-11-11）。第 1 期协议探针已对真实服务跑过一轮，结论见第 6 节；第 2、3 期（核心与 MOSS 对话、委托口）已合入主干，委托口尚未真机验证；实际做法与本文的出入见 [交接文档](dsh-call-moss-handoff.md)第 5 节。本文记录目标、已拍板的决策、目标结构、删除范围、分期与验收。当前已实现的语音行为仍以 [DSH Call](dsh-call.md) 为准；本文的能力在对应期次验收前不视为已实现。

## 1. 目标

1. 云端语音线路只有 MOSS-Live，豆包实时语音的代码、配置、提示词规则和检查全部删除。
2. 语音线路有唯一的共同接口，控制器里不出现线路名；以后再加线路是加一个模块。
3. 语音委托走 MOSS 的原生委托协议，经一个窄的委托口交给 Eva 的伙伴协调层；Call 不再读写 DSH Agent 的内部队列。
4. 原生采集与播放、回声消除、离线唤醒、角色与悬浮窗保留，不因换线重写。

不在本次范围：摄像头与屏幕画面输入、MOSS 的前台工具（除第 4.3 节列出的控制类工具）、Eva Android 的新验收、本地线路的模型与听感优化。

## 2. 已拍板的决策

| # | 决策 | 取代的旧做法 |
| --- | --- | --- |
| M1 | 云端线路由豆包实时语音整体换成 MOSS-Live，不保留豆包作为可选线路、兼容开关或故障退路 | `voiceRoute: doubao` 为默认线路 |
| M2 | 借换线重写 Call 的云端核心（控制器、线路接口、委托口），不做「把豆包 Provider 换成 MOSS Provider」的等位替换 | 在现有 `CallController` 上再加一条线路分支 |
| M3 | 本地线路保留，迁到同一线路接口。MOSS 只有云端、处于 Beta、正式价格未公布，本地线路是唯一的离线退路；故障仍不自动换线 | 本地线路使用自己的一套方法名 |
| M4 | 委托口这次一起重写：接伙伴协调层，删除 `MainBridge`。Eva 使用 Codex 引擎时语音委托同样可用，解决[伙伴总规划](../features/partners-plan.md)第 11 节的对应待定事项 | 通过回放 Agent 的 inbox 事件重建队列，自行选择 `steer` 或 `followup` |
| M5 | 按键线路（AI Passport）迁到 MOSS，用麦克风开关实现按住说话；手机端只保证接口不断，本次不做新的实机验收 | `ButtonProvider` 继承豆包 Provider |
| M6 | 不依赖官方包 `@mossai/mosslive`。它捆绑了 Pi 执行器，而 Call 只需要委托协议的几个报文，在 MOSS 线路模块内自行实现 | — |
| M7 | 重构在独立分支完成，旧实现在最后一期删除后再合并；主干不出现双云端线路的过渡期 | — |

**音色**（2026-11-11 用户决定）：先用 MOSS 的默认音色接入，克隆音色不作为本方案的门槛，也不在本次范围内。音色切换的标识写法尚未确认（第 6 节第 1 项），确认前设置页不提供音色选择。

## 3. 现状与根因

以下是 2026-11-11 的源码事实，用于说明为什么是重写而不是替换。

- **豆包渗透到配置与规则层**：`package.json` 的 49 个设置字段中约 30 个只对豆包有意义（94 个音色选项、热词表、正则纠错表、审核、AIGC 元数据、方言、对话位置、历史续接等）；`prompts/rules.json` 的 12 条规则有 11 条注入豆包的 `voice.instructions`。
- **线路没有共同接口**：三个 Provider 的方法名各不相同，`call.js` 按线路写死分支，例如输出采样率 `local ? 48000 : 24000` 和「请配置豆包语音 API Key」。
- **按键线路继承豆包**：`button-provider.js` 是 `extends DuplexProvider`，只把豆包当识别和指定文本合成用。
- **委托是为豆包手工搭的**：豆包没有原生委托，于是 `duplex-provider.js` 用函数调用加提示词让它「先承接再转交」，并在程序里封住同一输入的自主音频与字幕、跟踪被打断和外部触发的回复；`bridge.js` 维护自己的任务账本并直接操作 `agent.inbox`、`steer`、`followup`、`cancel`；`delivery.js` 判断对话空隙后调度结果播报与原生提问。
- **展示层与核心互相引用**：`passport/` 与 `mobile/` 直接读取 `controller.providers`、`controller.deliveries`、`controller.bridge`、`controller.store`。

根因是一条：云端线路缺少「委托」这个一等概念，所有补偿逻辑散落在 Provider、桥接和播报调度三处。MOSS-Live 原生提供委托的创建、进度、结果与取消，以及按真实播放进度的打断，因此这三处的补偿逻辑是被删除，而不是被迁移。

## 4. 目标结构

```
packages/dsh-call/
  core/          通话状态机、编排、线路接口、委托口、通话快照
  routes/moss/   连接、协议编解码、人设组装、委托映射
  routes/local/  现有本地线路，实现同一线路接口
  media/         原生采集、播放、回声消除、离线唤醒
  dsh/           DSH 适配：RPC 端点、设置校验、工具注册、Client
  visual/ companion/ mobile/ passport/   只读取通话快照并发出明确控制
```

依赖方向只有一个：`dsh/` 和外围目录依赖 `core/`，`core/` 依赖线路接口与委托口，线路模块和 `media/` 不反向依赖 `core/` 之外的目录。外围目录不再读取控制器的内部 Map。

```mermaid
flowchart LR
  subgraph Call
    media[media 原生音频与唤醒] --> core[core 状态机与编排]
    core --> route[线路接口]
    route --> moss[routes/moss]
    route --> local[routes/local]
    core --> port[委托口]
    core --> snapshot[通话快照]
  end
  snapshot --> view[visual / companion / mobile / passport]
  moss --> cloud[MOSS-Live]
  port --> partners[Assistant 伙伴协调层]
  partners --> eva[Eva 主任务]
```

### 4.1 线路接口

每条线路实现同一组方法并发出同一组事件，采样率由线路声明，核心不按线路名判断。

| 方向 | 成员 | 说明 |
| --- | --- | --- |
| 声明 | `inputRate`、`outputRate` | MOSS 为 16000 与 48000；本地线路输出同为 48000，播放层只保留 48k 一条路径 |
| 调用 | `start({ persona, voice, context })`、`stop()` | 建立与结束一次对话 |
| 调用 | `audio(pcm)`、`microphone(on)` | 上行音频与麦克风开关 |
| 调用 | `played(chunk)`、`playbackDone(run)`、`playbackStopped(run, ms)` | 按真实播放进度回执，数据来自原生播放层 |
| 调用 | `progress(id, text, { spoken })`、`settle(id, { result \| error })` | 委托的进度与终态 |
| 事件 | `input`、`output` | 用户与 Eva 的转写，含修订与完成 |
| 事件 | `audio`、`audio-stop` | 下行音频与停止播放 |
| 事件 | `delegation`、`delegation-cancelled` | 模型发起与取消委托 |
| 事件 | `failure` | 线路不可继续；核心据此回到待机，不换线 |

### 4.2 委托口

Call 与 Assistant 之间只有这一个执行入口：

`delegate({ id, objective, context, signal, onProgress }) → Promise<result>`

- `id` 使用线路给出的委托标识，作为幂等键；同一 `id` 重复到达不重复执行。
- 一次委托就是交给 Eva 的一条语音用户输入。用户对进行中的任务追加补充时，MOSS 会发一条新的委托（目标形如「补充要求：……」，上下文带上此前的用户原话），两条委托之间没有关联字段。因此委托口没有「关联任务」的概念：Eva 正在执行时，新委托作为引导输入交给伙伴协调层，空闲时作为新一轮输入；排队和合并由伙伴协调层负责。
- `signal` 在取消工具被调用、线路断开或通话结束时触发，对应伙伴协调层的中断。实测中用户口头取消时 MOSS 没有发 `session.delegation.cancelled`，而是又发了一条目标为「停止任务：……」的委托，所以不能靠协议事件得到取消，见第 4.3 节的取消工具。
- `result` 取 Eva 本轮的最终回复；MOSS 会自己改写成口语再说。结果上限 2000 字符，超出时委托口取结论段，不另起摘要模型。
- 每条委托都必须得到终态。被后续补充并入的委托，在 Eva 给出合并后的结论时以不播报的方式收尾，结论只随最新一条委托播报一次。

委托口还承接 `MainBridge` 现有的另外三项职责，它们不属于「队列」，不能随删除丢失：

| 现有职责 | 去向 |
| --- | --- |
| 把通话字幕写进主会话历史 | 经伙伴协调层写入 Eva 的消息库，来源标记为语音 |
| `callTaskAuthority`：产品工具判断本轮输入是否来自语音用户（工作台、健身饮食在用） | 语音输入作为带来源标记的用户输入进入伙伴协调层，由 Assistant 提供判断；两处调用方改查 Assistant |
| 按键录音的幂等提交（`submitUtterance`） | 同一委托口，幂等键由授权、语音会话与发言编号组成 |

`callMaintenance`（Assistant 维护期间占用语音）保留原契约。`result-tool`（Main 用工具登记语音任务结论）和 `ledger-migration` 删除：结果改为直接来自伙伴轮次，旧账本不再存在。

### 4.3 MOSS 线路

以下协议内容来自官方包 `@mossai/mosslive` 0.1.0 的公开字段表与 MOSS 平台文档。

- **连接**：`wss://api.mosi.cn/v1/realtime?model=moss-live-1.0`，Bearer Key 鉴权；Key 只在 Host 持有，不进入 Client。连接后发 `attach_session`，声明 `delegation: { type: 'client' }`。
- **人设**：`session.update` 的 `persona` 包含名字、别名和不超过 8000 字的提示词，由 Assistant 提供的身份与用户资料组装，取代豆包的 `instructions`。
- **音频**：上行 16k PCM 二进制帧，下行 48k PCM；`mic_state` 开关麦克风。
- **播放回执**：`playback.chunk.completed`、`playback.completed`、`playback.stopped`（含 `played_audio_ms`），MOSS 据此在被打断后从断点接续。
- **转写**：`input.transcript.updated / done / revised`、`output.transcript.updated / done`。
- **委托**：`session.delegation.created` 带目标、用途、时限和近期对话；用 `session.commentary.append`（可播报）或 `session.thinking.append`（不播报）回传进度与终态；字段表里有 `session.delegation.cancelled` 与 `session.delegation.cancel` 两个方向的取消，线路模块照常处理，但实测用户口头取消时服务端没有发前者（第 6 节第 4 项）。单条进度默认 600 字节，最终结果上限 2000 字符。
- **音色**：先用默认音色。`package.json` 里写死的音色选项随豆包字段一起删除；`change_voice` 接受什么标识尚未确认（第 6 节第 1 项），确认后音色列表改为运行时读取。
- **工具**：只注册交互控制工具，业务能力一律走委托。控制工具有两个：进入聆听待机，以及取消进行中的任务。取消做成工具，是为了让「停下」成为确定的程序动作，而不是一条需要 Eva 自己理解的「停止任务」委托。
- **主动开口**：协议没有「注入一段文字并让模型说出来」的入口。`conversation.item.create` 只接受工具结果，`response.create` 只接受工具调用标识，不带委托的 `session.instructions.append` 会被确认但不触发播报。因此 Eva 的提问与进度只能随进行中的委托用 `session.commentary.append` 说出；与语音委托无关的后台结果（例如文字聊天里发起的任务）不经语音播报。

### 4.4 上下文模块

人设与规则按[上下文模块开发规范](../Knowledge/standards/context-modules.md)登记：`prompts/rules.json` 新增 MOSS 人设的注入位置，提供发送适配器与 `context/preview` 预览；`voice.instructions` 下只为豆包存在的规则（转交路由、承接语、结果播报、抖音与音乐应用路由、连续性等）删除，仍然成立的身份与语气规则迁到新位置。设置字段由构建生成，不手改。

## 5. 删除、重写与保留

| 处理 | 范围 |
| --- | --- |
| 删除 | `duplex-provider.js`、`duplex-config.js`、`bridge.js`、`delivery.js`、`result-tool.js`、`ledger-migration.js`、`voice-prompt.js` 中的豆包组装、`voice-preview.js`（音色试听，开放音色选择时再按 MOSS 重做）；约 30 个豆包设置字段与 94 个静态音色选项；豆包专属规则；只验证豆包行为的检查脚本（如 `check-duplex-config.mjs`） |
| 重写 | `call.js`（拆为状态机与编排）、`button-provider.js`（MOSS 按住说话）、`usage.js`（按 MOSS 的计量口径）、设置页与设置校验、`passport/` 与 `mobile/` 对核心的访问方式 |
| 保留并搬迁 | `native-audio.js`、回声消除、全部 `wake-*`、`local-runtime.js` 与本地模型运行时、`visual/`、`companion/`、角色素材 |

删除与重写合计约 17 万字符，占 `dsh/` 手写代码约四成。验证产品不变量的检查（单一答案负责人、打断不恢复旧播报、聆听待机、原生提问）保留其断言，改接本仓库内的 MOSS 模拟服务。

**配置迁移**：升级时一次性把 `voiceRoute: doubao` 改写为 `moss` 并移除全部豆包字段。豆包的 Key 对 MOSS 无效，不复用；未填 MOSS Key 时设置页直接提示配置，通话入口给出同一条说明。不保留读取旧字段的兼容代码。`CALL_PROTOCOL` 同步升版。

## 6. 协议核验结果

2026-11-11 用 `scripts/probe-moss-live.mjs` 对真实服务跑了一轮。探针用系统合成的中文语音充当用户，按真实播放时长回执，记录服务端事件与播报。以下是单轮观察，模型行为类的结论（是否委托、怎么改写）不保证每次相同；听感未在这一轮评估。

| # | 事项 | 结果 | 对方案的影响 |
| --- | --- | --- | --- |
| 1 | 克隆音色能否用于实时对话 | **未得出结论**。List Voices 返回了音色列表；用其中第一个音色的 `id` 调 `change_voice` 被拒绝（`tts_voice_reference_invalid`），会话继续用默认音色。尚不清楚是标识写法不对，还是该音色不能用于实时对话 | 不阻塞接入：按第 2 节先用默认音色；确认 `change_voice` 接受的标识后再开放音色选择 |
| 2 | 委托往返与播报时机 | 成立。模型先自己说一句承接语，约 2.5 秒后发 `session.delegation.created`，目标是它改写过的完整任务描述。`session.thinking.append` 不播报；`session.commentary.append` 的进度和终态都会被改写成口语说出，终态送达后约 0.4 秒开始播报 | 核心不需要承接语、封口和播报调度；`delivery.js` 整体删除成立 |
| 3 | 播报中被打断 | 成立。插话约 0.7 秒后收到 `response.audio.stop` 与 `response.interrupted`（原因 `barge-in`，带已说出的文字）。之后用户说「接着说」，模型从断点后的内容继续，没有重头再说 | 核心只需如实回执播放进度，不保存或恢复被打断的播报 |
| 4 | 进行中追加补充、口头取消 | 两者都表现为一条**新的委托**，目标分别是「补充要求：……」和「停止任务：……」，没有关联字段，也没有 `session.delegation.cancelled` | 委托口按第 4.2 节处理；取消改用控制工具，模型是否稳定调用该工具须在第 3 期验证 |
| 5 | 没有委托时让模型开口 | 不支持。见第 4.3 节「主动开口」 | 原生提问只在语音委托的任务内可用 |
| 6 | 用量字段 | 全部下行事件都不含用量、计费或时长字段 | 用量统计只按上下行音频时长记录 |
| 7 | 结果长度上限 | 2000 字符被接受；4000 字符被拒绝（`content_too_long`），连接保持。2001 字符那一次模型没有发起委托，未测到 | 上限按 2000 处理 |
| 8 | 空闲与恢复 | 关麦且不发任何数据 120 秒，连接保持。断开后带 `session_id` 重连，得到同一个会话，并能答出断开前让它记住的内容。更长的空闲和空闲是否计费未测 | 维持「待机只跑本地唤醒、进入对话才连接」；再次进入对话时带上次的 `session_id` 续接短期记忆 |

这一轮还得到几项设计时要用的事实：

- 用户停止说话到开始播报的间隔在 0.4 到 1.7 秒之间，多数约 1 秒。
- 八次应当委托的请求里有一次模型选择自己回答（「帮我把上周的工作周报完整读一遍」，它回答手头没有周报）。是否委托由模型判断，人设提示词必须把「什么交给后台」写明确，第 3 期按真实请求清单验收路由。
- 语音识别把「待办」识别成「代办」，但委托目标里已被模型改正；写入 Eva 时间线的用户字幕以识别原文为准。
- 服务端还会发字段表以外的事件：`input.speech.started`、`input.speech.stopped`、`response.ended`。线路模块对未知事件一律忽略，不当作错误。
- `session.update` 除 `persona` 外还接受 `instructions`（上限 16000 字符）和 `tools`。

## 7. 分期与验收

每期的脚本检查针对仓库内的 MOSS 模拟服务自动验收；听感、延迟和真人对话由人按清单跑。同一问题最多返工两次。

| 期 | 范围 | 验收要点 |
| --- | --- | --- |
| 1 协议探针 | 用真实 Key 核验第 6 节各项，结论写入知识库；确定音色决策 | 各项都有明确结论并已回写本文。**进度**：已完成；音色切换的标识写法留待开放音色选择时确认 |
| 2 核心与 MOSS 对话 | 线路接口、状态机与编排、MOSS 线路、原生播放回执、人设、打断、聆听待机 | 能连续对话；插话后从断点接续；断线回到待机且不换线；核心代码中没有线路名 |
| 3 委托口 | 接伙伴协调层：委托、进度、结果、取消、原生提问、字幕入库、任务写入权限 | 复杂请求由 Eva 给出结论并播报一次；取消真的停下执行；Eva 在 DSH 与 Codex 引擎下都可用；工作台与健身饮食的写入权限判断不回退 |
| 4 外围迁移 | 本地线路实现线路接口；按键线路、手机服务、用量、设置页迁移 | 本地线路行为与迁移前一致；按键两次发言在同一连接完成；外围目录不再读取控制器内部状态 |
| 5 删除与文档 | 删除第 5 节的全部旧实现；配置迁移；更新[系统架构](../Knowledge/architecture/system-architecture.md)、[DSH Call](dsh-call.md)、[能力边界](dsh-call-capabilities.md)、[本地语音方案](dsh-call-local-plan.md)、[Eva Android 方案](eva-mobile-plan.md)、[AI Passport](ai-passport-remote.md)、[伙伴总规划](../features/partners-plan.md)和上下文模块规范中涉及豆包的内容 | 仓库源码与正式文档中不再出现豆包线路；`npm run build:clients`、`npm run check:context`、`npm run check` 通过；旧配置升级后可直接进入设置 MOSS Key 的流程 |

每期结束按项目规范做对抗式审查与学习审计。

## 8. 风险

- **没有云端退路**：MOSS-Live 处于 Beta，正式价格与服务等级未公布。弃用豆包后，云端不可用时只剩本地线路；这是 M1 与 M3 一起接受的结果。
- **只有云端推理**：未见开源权重，无法自部署。
- **委托结果的口语化交给模型**：已说出的内容无法撤回，播报自然度与是否复述过多只能由真人听感验收。
- **改动跨插件**：任务写入权限的判断从 Call 移到 Assistant，涉及 `dsh-workbench` 与 `dsh-health` 各一处调用方，第 3 期须一起改并回归。
