# Pipecat 与 DSH Call 的 Mac 本地语音研究

日期：2026-10-12。状态：调研建议，尚未作为实现决策。范围：中文交流、现有克隆音色、Mac 本机运行；DSH 主会话独占思考、上下文、记忆和工具执行。

## 1. 建议组合与职责

建议保留现有 Call 产品和原生音频，使用 Pipecat 组织激活后的语音流程。

| 环节 | 建议组件 | 选择依据 | 接入工作 |
| --- | --- | --- | --- |
| 麦克风、扬声器、回声消除 | 现有 Swift 音频桥与 WebRTC AEC3 | 已有实际播放参考、设备恢复、缓冲及播放完成回执 | 保留；增加可恢复的暂停 |
| 待机、唤醒、聆听门限 | 现有 sherpa-onnx KWS、音量门限、校准 | 已有中英文关键词模型和首句缓存 | 保留；连接新的语音引擎状态 |
| 语音活动检测 | Pipecat Silero VAD | ONNX 本机 CPU 推理 | 直接使用模型与处理器；调节设备相关阈值 |
| 轮次结束判定 | Pipecat Smart Turn v3.2 | 本机声音判停，支持中文 | 直接使用；与 ASR 定稿共同确认结束 |
| 实时识别 | sherpa-onnx 流式 Paraformer 中英 INT8 | 有真实连续音频输入接口，CPU 部署，已有 sherpa 使用经验 | 编写 Pipecat STT 适配器 |
| 思考与回答 | 既有 DSH 主会话 | 满足唯一 Runtime 与数据归属要求 | 接通输入、文本流、取消归属及播放回执 |
| 文本分段 | Pipecat TTS 分句与文本变换接口 | 可累积文本流，支持指定语言 | 增加中文读法、结构化内容和长句规则 |
| 克隆音色合成 | Qwen3-TTS 1.7B Base 6bit，经 MLX Audio | Apple Silicon 推理、参考声音克隆、分块音频输出 | 编写 TTS 适配器、声音资产管理与取消控制 |
| 打断与恢复 | Pipecat 取消传播 + Call 产品策略 | 框架可广播取消和清除内部队列 | 自行实现暂停、确认、恢复和外部队列清理 |

这组选择以持续交流和克隆声音为目标。识别和判停主要使用 CPU，合成使用 Apple Silicon GPU。模型选择属于工程判断；本轮没有取得本机质量排名或速度实测。

```text
现有 Mac 原生音频桥
  麦克风 --> AEC3 --> 16 kHz 单声道 PCM16
                         |
                 待机：现有 KWS + 首句缓存
                         |
                      唤醒后
                         v
  Pipecat 输入适配 --> Silero VAD --> 流式 ASR
                         |               |
                         +--> Smart Turn + ASR 定稿
                                         |
                                 当前轮最终文本
                                         |
                              Call 的 DSH 会话适配
                                         |
                        DSH 主会话：思考、上下文、工具
                                         |
                                  可播报文本流
                                         v
  Swift 扬声器 <-- 播放适配 <-- MLX TTS <-- 中文分段/读法
       |             |
       |             +--> 播放完成/取消回执 --> Call
       +--> 实际播放参考 --> AEC3

播报时持续收音 --> 暂停候选 --> 确认打断 / 恢复播报
```

## 2. 源码依据与核验边界

- Pipecat 阅读基线：`19fca83d2e2336b7c82145fe66b7b1cc76e44ac9`，提交日期 2026-10-11。[固定源码][P0]
- 该基线为主分支快照。其 CHANGELOG 顶部记录 1.12.0，日期 2026-09-25；源码也含 1.13.0 弃用标记。本文没有把主分支接口全部认定为 1.12.0 已发布接口。
- 本项目阅读基线：HEAD `c0a265293cefb9201a6dd8a7f89e0552a7432376` 加调研时工作目录。工作目录已有其他改动；本文描述实际读取的文件。
- DSH 接口核对了 Desktop Profile 的 `dsh-agent-loop` 与 `dsh-api-session-controller` 运行时覆盖包。包版本均对应 `0.2.0-rc.2`；其中流式事件形状也与官方固定标签源码吻合。[DSH 官方源码][D1]
- 前序同日设备读取结果为 Apple M5 Pro、48 GB。本文使用该设备条件提出容量判断。
- 本轮进行了源码、模型说明与依赖审查。没有安装语音运行环境、下载候选权重、启动服务或进行麦克风听测。Pipecat 源码仓库自身附带的小型 ONNX 文件随源码读取。

正式开发时，应锁定实际采用的 Pipecat、MLX Audio、sherpa 版本与模型校验值。当前主分支的接口能力须通过所选发行版本再次确认。

## 3. 现有实现可以复用到什么程度

| 现有文件 | 已核实能力 | 复用边界 |
| --- | --- | --- |
| [audio.swift](../../packages/dsh-call/native/audio.swift) | AVAudioEngine 采集、播放、设备变更；实际混音输出反馈 AEC；`dataPlayedBack` 回执；播放代次 | 保留设备所有权和实际播放回执。当前 `clear()` 清空播放；需要增加独立暂停/恢复 |
| [echo-cancellation.cc](../../packages/dsh-call/native/echo-cancellation.cc) | AEC3，16 kHz、10 ms 分帧，输入与参考声音独立处理 | 算法与代码复用。新的 TTS 继续经过同一播放器，才能提供匹配的参考声音 |
| [native-audio.js](../../packages/dsh-call/dsh/native-audio.js) | PCM 校验、20 ms 输入帧、首句缓存、节奏控制、播放积压限制、设备状态 | 输入路径基本复用；输出需接入新的声音格式和取消标识 |
| [wake-worker.js](../../packages/dsh-call/dsh/wake-worker.js)、[local-assets.js](../../packages/dsh-call/dsh/local-assets.js) | sherpa KWS 模型、关键词、资产校验 | 保留现有唤醒模型和管理方式 |
| [local-voice.js](../../packages/dsh-call/dsh/local-voice.js)、[voice-client.js](../../packages/dsh-call/dsh/voice-client.js) | 本地语音生命周期、界面状态、所有权、播放完成与中断状态 | 保留产品框架；云端事件映射需要适配 |
| [bridge.js](../../packages/dsh-call/dsh/bridge.js) | 已有主会话绑定、重置检查、幂等任务、inbox 入队、取消归属、结果核验 | 复用身份与安全边界。普通对话输入和增量回答需要新的路径 |
| [delivery.js](../../packages/dsh-call/dsh/delivery.js) | 异步任务结果、播放占用、安静窗口、结果送达记录 | 保留业务语义。其 1500 ms 安静窗口用于通知调度，普通对话首句需要独立调度 |
| [speech-text.js](../../packages/dsh-call/dsh/speech-text.js) | 任务结果第一段、120 字限制、简单格式清理 | 可保留任务通知用途。通用回答需要连续文本分段 |
| [duplex-provider.js](../../packages/dsh-call/dsh/duplex-provider.js)、[duplex-config.js](../../packages/dsh-call/dsh/duplex-config.js) | 豆包实时连接、云端对话指令、工具调用、上下文同步、云端音色 | 本地路径需要新的 Provider 实现。该路径的对话指令、上下文与工具配置交回 DSH |

现有 `wake-transcriber-worker.js` 已使用 SenseVoice 和 Silero。该代码服务唤醒测试，采用 `OfflineRecognizer`，还有测试时长和片段数量限制。可复用资产校验与 PCM 处理经验；正式对话的流式 ASR 仍需实现。

AEC 的效果依赖扬声器参考、延迟和真实设备。复用源码并不能证明所有耳机、外放、蓝牙组合都已通过验收。新链路需要继续使用实际播放参考，避免第二套采集或播放绕过现有 AEC。

## 4. Pipecat 能直接提供的能力

### 独立轮次处理

`VADProcessor` 和 `UserTurnProcessor` 可以独立加入处理流水线。后者提供用户开始、结束、空闲与超时事件。由此可以保留 DSH 的唯一上下文所有权，Pipecat 只保存当前声音片段、当前转写及待播报缓冲。[处理器源码][P1]

建议直接使用这些独立处理器。官方通用示例中的 `LLMContextAggregatorPair` 同时包含对话历史组织和模型触发行为；本方案无需维护这份历史。业务工具、人格提示词和长期记忆全部继续由 DSH 提供。

### VAD 与 Smart Turn

VAD 负责区分人声活动与静音。Smart Turn 从声音判断轮次是否结束。两者负责不同的判断。

当前 Pipecat 默认 VAD 开始与停止等待均为 0.2 秒。Smart Turn 在停顿后执行判断，并继续等待转写定稿或适配器提供的等待预算。0.2 秒不能当作整轮回答延迟。[VAD 参数][P2]、[结束策略][P3]

Smart Turn v3.2 的中文支持来自官方模型说明。它使用声音特征完成轮次判断，不需要给另一个通用聊天模型发送历史。当前源码直接加载随包提供的 CPU ONNX 模型。[模型说明][S1]、[加载源码][P4]

ASR 的片段结束和对话轮次结束需要分别处理。ASR 适配器持续提交片段结果；轮次处理器在 Smart Turn 完成且最新声音已有最终转写后，提交完整用户文本。识别缓冲必须及时补齐尾部音频，不能让 ASR 等待轮次结束、轮次结束又等待 ASR。

### 取消传播、分句和观测

`InterruptionFrame` 可以越过普通帧队列，通知处理器取消任务并清理内部缓冲。TTS 基类提供文本分句、文本变换和输出音频事件。框架也提供处理耗时指标和对应测试。[打断文档][P5]、[TTS 基类][P6]

这些能力需要接入外部资源的取消实现。Python 协程取消无法自动清除 Swift 播放队列，也无法保证已经运行的原生模型计算立即退出。

## 5. 必须自行实现的接口与策略

| 工作项 | 具体职责 | 工作量判断 |
| --- | --- | --- |
| 原生音频与 Pipecat 的输入/输出适配 | PCM 格式、帧序号、背压、状态事件、播放回执、外部 clear | 中等 |
| sherpa 流式 ASR 服务 | 连续输入、识别缓存、临时/最终文本、尾部补齐、轮次重置 | 中等 |
| DSH 主会话语音适配 | 普通用户输入、对应 turn/attempt 文本流、去重、重试与取消边界 | 高 |
| MLX 克隆 TTS 服务 | 参考音频、参考文字、分块输出、预热、取消、模型故障恢复 | 中等至高 |
| 中文打断与恢复策略 | 快速暂停、确认新发言、短应和处理、恢复播放 | 高 |
| 中文播报规则 | 日期、单位、数字、缩写、Markdown、代码、长句分段 | 中等 |
| 本地运行环境管理 | Python 环境、版本与模型校验、启动就绪、退出和恢复 | 中等 |

Pipecat 当前内置 `FunASRSTTService` 继承 `SegmentedSTTService`，默认运行 SenseVoiceSmall。源码按完整片段调用模型，不能直接作为本方案的 Paraformer 连续音频服务。[服务源码][P7]

本次 Pipecat 服务目录检查没有发现 sherpa 流式 Paraformer 或 MLX Qwen3-TTS 的现成适配。`qwen` 服务目录提供的是 LLM 接口。选定模型和框架之间仍需要适配器。

## 6. DSH 主会话接入的关键问题

### 输入只提交一次

1. 轮次结束后，把用户文本作为主会话输入写入官方 inbox。
2. 以通话、输入轮次和主会话代次建立幂等关系。
3. 通过 inbox 的实际消费记录建立 DSH turn 归属。
4. ASR 临时结果仅更新界面，禁止逐次写入正式主会话输入。
5. 主会话重置或更换身份时，现有绑定立即失效。

现有 `taskMessage()` 将输入包装为语音提交的任务，并要求 `dsh_call_result`。全量自然对话需要普通用户消息路径。任务账本仍用于需要追踪的业务任务；每句聊天的生命周期由 DSH turn 承担。

### 输出已有订阅入口

安装包中的 `agent/assistant-stream` 提供 `start/chunk/end`。起始事件带 `turn/step/attemptId`，后续带 revision 与序号，结束事件包含提交或放弃结果。`sessionController.follow(..., assistantStream: true)` 也支持转发这些事件。[官方流式结构][D1]

同 Host 的 Call 可监听这一正式事件。无需从界面读取文字，也无需重新调用模型生成相同回答。当前 `bridge.js` 主要投影最终 `assistant/message`，尚未连接该文本流。

### 可见文本仍需播报契约

增量流可能包含推理、工具参数和工具执行前的说明。DSH 适配器必须读取结构化内容类型，并标记可以朗读的助手正文。单靠文本中有没有 Markdown，无法确定它是否适合播报。

存在工具调用时，“当前可见文字”与“最终回答”可能处于不同步骤。若选定 DSH/模型接口没有明确的正文资格信号，该部分必须等到对应步骤确认后播报。把所有增量立即朗读，会把可回滚内容变成用户已经听到的声音。

模型重试时使用 attempt 身份丢弃旧的未播放内容。已经播放的内容需要记录；不能将重试后的整段再次从头朗读。正文选择、重试策略和声音回执属于 DSH 适配器的完整设计范围。

### 播放取消与任务取消分别执行

用户插话时立刻处理声音暂停。确认新发言后取消本轮合成，并撤销待播放数据。只有明确归属于当前语音请求的 DSH 生成，才能按主会话规则取消。

主会话可能同时处理界面输入、长期任务或工具。应保留现有 `cancelTask` 的归属核验。停止声音无法撤销已经执行的设备操作。

DSH 保留完整对话与工具事实。Call 保存已播放的句段和未完成句段，必要时向 DSH 提供结构化的打断/送达信息。禁止用 Pipecat 的上下文裁剪行为覆盖 DSH 历史。

## 7. 打断体验需要补齐的部分

```text
正在播报
   |
检测到可信人声 --> 暂停播放器，保留队列和位置
   |
   +--> 确认新发言/明确停止 --> 取消合成 --> 清理队列 --> 接收新一轮
   |
   +--> 判定为误触/短暂噪声 --> 恢复原播放位置
```

1. 暂停候选阶段继续收音、识别和保存首部声音。TTS 只允许有限预生成，达到缓冲上限后停止追加。
2. 确认打断时才广播破坏性的 `InterruptionFrame`，并向原生播放器发出清理命令。
3. “停一下”等明确停止短语可以快速确认。普通新发言结合持续人声和有效中文转写确认。
4. “嗯”“对”等短应和需要根据当前交互状态处理。确定性规则能覆盖一部分场景；自然语言中的意图仍存在歧义。
5. 候选判断必须有时限。超时、空转写和识别故障必须有明确恢复或报错行为，避免无限暂停。
6. 新轮次开始后，所有合成结果与播放回执都检查输出代次，拒绝旧轮次迟到数据。

默认 `MinWordsUserTurnStartStrategy` 使用 `len(frame.text.split())`。连续中文常被计为一个词，不能直接使用英文示例中的 `min_words=3`。[策略源码][P8]

`WakePhraseUserTurnStartStrategy` 对最终转写执行文字匹配。现有 KWS 可以在待机阶段直接检测声音，继续保留现有方案。[唤醒策略源码][P9]

Pipecat 默认中断会取消并清空队列。现有 Swift `clear()` 也会停止播放器并丢弃待播报状态。可恢复暂停涉及暂停位置、设备变化、恢复前代次核验和缓冲上限，需要单独实现。[输出清理源码][P10]

框架默认空用户轮次恢复还可能请求模型重新回答。本方案采用独立轮次处理器，并由 Call 决定空转写处理；如果使用上下文聚合器，则须显式关闭不需要的自动恢复。[打断文档][P5]

## 8. TTS、克隆音色与声音格式

建议模型为 `mlx-community/Qwen3-TTS-12Hz-1.7B-Base-6bit`。所查权重目录约 2.72 GB，包含声音 tokenizer。目录大小仅代表磁盘文件量。[模型目录][M1]

MLX Audio 的 Base 路径接受参考音频和参考文字，并支持分块音频输出。其 `generate(text: str, stream=True)` 每次仍接受一段文本。上层需要把 DSH 文本流组织成适当句段，再逐段请求合成。[模型实现][M2]

克隆声音作为合成条件直接送入 TTS。当前云端 `voiceType` 只是服务音色标识。本地模型需要可读取的参考音频、参考文字和模型兼容的声音资产。

Pipecat 音频帧按 PCM16 组织；现有原生播放器接收 24 kHz 单声道 Float32。输出适配器需明确转换并校验采样率，避免声音速度、音量和数据长度错误。

原生播放回执确认一个音频块实际播放完成。Qwen 分块音频接口不能自动提供每个汉字的可靠播放时间。可以记录完整句段已播放和句段内音频进度；精确到字的已听文本需要额外时间映射证据。

MLX 推理应串行执行。适配器需要在块间检查取消，并关闭旧生成器。取消 asyncio 包装任务无法保证底层计算立即结束；迟到结果先由代次拒绝。长期无响应时由进程监管执行恢复。

## 9. Mac 部署与成本

建议由 Call 管理一个 Python 音频引擎进程。该进程运行 Pipecat、CPU ASR、VAD 和 Smart Turn。MLX TTS 使用独立子进程，隔离持续合成与模型异常；两个进程共用锁定的 Python 环境。全部进程随 Call 生命周期启动、退出和恢复。

本地 IPC 采用父进程持有的管道或 Unix socket，并携带版本、请求身份及输出代次。现有 Call 与本地音频之间的连接可继续保留。Python 进程无需另行打开麦克风或扬声器。

| 成本项目 | 可核验内容 | 判断 |
| --- | --- | --- |
| Pipecat | Python >=3.11；BSD-2-Clause；基础依赖包含 ONNX Runtime | 需要管理 Python 环境，部署复杂度中等 |
| VAD / 判停 | 源码附带 Silero 约 2.2 MiB、Smart Turn 约 8.3 MiB 文件 | 模型体积很小，可使用 CPU |
| 流式 ASR | Paraformer INT8 encoder/decoder 文档分别约 158M、68M | 权重约数百 MB；速度和准确率待本机测量 |
| 克隆 TTS | 推荐权重目录约 2.72 GB，另有 Python/MLX 依赖 | 主要模型下载和 GPU 开销来自这里 |
| 待机 | 保留 KWS；ASR 和判停在激活后处理声音 | 可停止空闲推理；TTS 权重保持加载以减少首句等待 |
| 长时间不用 | 退出语音模式时释放模型进程 | 再次开启包含模型加载等待 |
| 外部服务 | 语音处理可全部在本机完成 | DSH 所选模型是否联网由主会话配置决定 |

Pipecat 的基础依赖已经支持所查 ONNX Smart Turn v3.2。`local-smart-turn` extra 仍包含 CoreML、PyTorch、torchaudio 等依赖；本方案无需为这一 ONNX 路径引入整套 extra。[依赖清单][P11]

MLX Audio 当前基础依赖包含 MLX、Transformers、音频库等，完整磁盘与内存占用高于权重文件量。使用本地 IPC 无需部署媒体服务器、容器或云端 Pipecat 服务。[MLX 依赖][M3]

48 GB 设备具备评估这组模型的容量条件。实际常驻内存、峰值、温度、耗电和与其他应用争用的程度仍需测量。TTS 选择 1.7B 6bit 是质量与资源的候选平衡点；当前没有本机对照证据证明它优于所有其他模型。

## 10. 必须验证的效果指标

这些是后续实现的验收项目，本轮没有执行性能验收。

| 场景 | 需要观察的结果 |
| --- | --- |
| 唤醒后立刻说指令 | 首句开头完整；唤醒词不会污染业务文本；仅提交一次 |
| “帮我把……卧室的灯关掉” | 中间思考停顿不导致过早提交 |
| 长句、中英混说、设备名 | 临时转写稳定；最终文本完整；记录中文字符错误率和关键实体错误 |
| 播报中开口 | 记录开口到停声 P50/P95；区分暂停耗时和确认耗时 |
| 咳嗽、键盘声、短应和 | 记录误暂停、误打断及恢复成功率 |
| 扬声器外放、蓝牙延迟 | 助手声音不会持续触发自身转写；AEC 参考持续有效 |
| 连续两次打断 | 旧文本、旧声音和旧完成回执均不污染新轮次 |
| DSH 工具执行、排队、重试 | 不重复提交；不朗读推理或工具参数；不取消无关任务 |
| DSH 正文流结束前出错 | 已播内容可追踪；待播内容停止；重试策略明确 |
| 模型异常、设备切换、休眠恢复 | 没有永久暂停；不会播放休眠前积压内容 |
| 十分钟连续交流 | 记录 TTS 首块耗时、生成实时率、峰值内存和播放断续 |

首句延迟需沿关键路径测量：停顿后等待判停与 ASR 定稿，接着等待 DSH 首段可播报正文，再等待 TTS 首块和原生播放。判停与 ASR 可以部分并行。MLX 的音频块间隔参数不能直接等同于首块计算耗时。

本轮学习审计：结论来自源码与公开资料。没有新增实机根因或已验证运行方法，调研仅保存在本目录，未修改正式架构或知识库。

## 来源

[P0]: https://github.com/pipecat-ai/pipecat/tree/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9
[P1]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/turns/user_turn_processor.py
[P2]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/audio/vad/vad_analyzer.py
[P3]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/turns/user_stop/turn_analyzer_user_turn_stop_strategy.py
[P4]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/audio/turn/smart_turn/local_smart_turn_v3.py
[P5]: https://docs.pipecat.ai/pipecat/fundamentals/interruptions
[P6]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/services/tts_service.py
[P7]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/services/funasr/stt.py
[P8]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/turns/user_start/min_words_user_turn_start_strategy.py
[P9]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/turns/user_start/wake_phrase_user_turn_start_strategy.py
[P10]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/transports/base_output.py
[P11]: https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/pyproject.toml
[S1]: https://github.com/pipecat-ai/smart-turn
[S2]: https://k2-fsa.github.io/sherpa/onnx/pretrained_models/online-paraformer/paraformer-models.html
[D1]: https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/core/agent-loop/src/assistant-stream.ts
[M1]: https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-6bit/tree/main
[M2]: https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/qwen3_tts/qwen3_tts.py
[M3]: https://github.com/Blaizzy/mlx-audio/blob/main/pyproject.toml

ASR 体积、连续输入与语言能力参见 [sherpa 官方模型说明][S2]。Qwen 原始模型由 [QwenLM/Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) 提供；MLX 实现与转换权重由社区维护。
