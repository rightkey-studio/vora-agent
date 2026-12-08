# Pipecat 能力、DSH 增量接口与 VoxCPM 补充核验

日期：2026-10-12。状态：调研与解释。未修改业务代码，未安装模型或进行实机性能测试。

## Pipecat 的模块覆盖

| 能力 | 已核实模块 | 使用边界 |
| --- | --- | --- |
| 唤醒 | `WakePhraseUserTurnStartStrategy` | 在最终 ASR 文字中匹配唤醒短语，提供激活与超时。旧 `WakeCheckFilter` 已弃用 |
| 独立声音关键词检测 | 所查核心服务中未发现与现有 sherpa KWS 等价的内置模型 | 可以接入外部 KWS；当前低功耗待机与中文校准继续由已有代码承担 |
| 录音缓存 | `AudioBufferProcessor` | 累积用户/助手声音，可输出混合轨、独立轨和轮次录音 |
| 识别缓存 | `SegmentedSTTService`、STT 重连缓冲 | 提供片段和短暂断线缓冲；适用范围随服务实现变化 |
| 文本与播放缓存 | TTS 文本聚合器、音频上下文、输出队列 | 内部缓冲和取消清理可复用。跨进程原生播放器仍需适配 |
| AEC | WebRTC 客户端/媒体后端 | 官方推荐的 WebRTC 路径具备回声消除等媒体处理能力 |
| 本地设备 | `LocalAudioTransport` | 使用 PyAudio 采集和播放；所查源码未包含独立 AEC3 参考通道处理 |
| 聆听门限 | `VADParams`、用户开始/空闲策略 | 提供人声置信度、音量和持续时间参数。现有 dBFS 唤醒门限与这些参数不能直接互换 |

Pipecat 能复用大量内部缓冲。现有唤醒前环形缓存还负责在唤醒时回取首句；其起止点、帧序号、重连上限和过期音频处理需要明确接入。`AudioBufferProcessor` 的录音缓冲不能单凭名称认定为这一产品能力的完整替代。

AEC 的部署位置取决于音频入口。浏览器通过 WebRTC 捕获与播放时，可以使用客户端媒体处理。本项目由 Swift 持有设备，保留现有 AEC3 可以继续使用已接通的实际播放参考。

来源：[Pipecat 固定源码](https://github.com/pipecat-ai/pipecat/tree/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9)、[音频缓存](https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/processors/audio/audio_buffer_processor.py)、[本地设备](https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/transports/local/audio.py)、[官方媒体传输说明](https://docs.pipecat.ai/pipecat/learn/transports)。

## DSH 增量接口的定位与发布状态

`agent/assistant-stream` 是官方 Agent 公开事件。`dsh-agent-loop` 发出事件，`dsh-api-session-controller` 向客户端转发。它解决模型回复逐步显示、运行状态观察及重连恢复问题。

```text
模型逐步输出
    |
dsh-agent-loop --> agent/assistant-stream --> 同 Host 插件
    |                       |
    |              session-controller --> 官方聊天界面
    |
持久 assistant/message 或 assistant/attempt
```

流包含开始、增量和结束。内容类型区分正文、模型提供的推理片段与工具调用等。实时帧用于展示；最终持久事件负责回放与事实恢复。

本机读取到的 Desktop 覆盖包版本为 `0.2.0-rc.2`。官方对应发行页明确标记 `Pre-release`。RC 表示候选发布版。该接口已公开、已进入发行包、已有官方使用方；当前证据不能将所在版本称为稳定正式版。所查公开契约没有单独的 Beta API 标记。

官方发行列表还显示 `0.2.1-alpha.2` 预发布版。它不改变本机所核验的 `0.2.0-rc.2` 基线。本轮没有执行升级。

来源：[官方 Agent 文档](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/core/agent/README.md)、[Session Controller](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/api/session-controller/README.md)、[发行列表](https://github.com/deepseek-ai/deepseek-harness/releases)。

### 官方使用案例

1. 官方 Web 会话：`ClientAssistantStream` 合并实时片段与最终持久结果，并处理重新连接时的未结束回答。
2. 官方 Headless：监听 `agent/assistant-stream`，实时输出模型提供的推理片段，并根据持久日志取得最终结果。
3. 官方扩展指南：指导界面监听实时助手事件，同时监听 `session/event` 获取持久结果、边界和工具活动。

来源：[Web 会话契约](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/api/session-controller/README.md)、[Headless 实现](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/bundle/headless/src/index.ts)、[扩展指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cookbook/extension-cookbook.md)。

### 官方语音功能与社区案例

官方固定标签已有 experimental voice-input：用户录制声音，停止后由 SenseVoice 转写，将文字插入输入框。识别本身不创建主会话消息，用户正常提交后才进入对话。本轮查到的文档没有承诺唤醒、持续通话、克隆 TTS 与自然打断的完整产品计划。

可参考的社区项目：

- [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice)：README 展示本地 SenseVoice、逐句播报与打断；TTS 使用 Edge 服务。
- [zfu691531-hash/dsh-realtime-voice](https://github.com/zfu691531-hash/dsh-realtime-voice)：README 描述 ASR/TTS 负责听说、Harness 负责推理和工具，并处理迟到结果及工具期间取消。

这两个项目属于社区实现。上面记录的是维护者说明，本轮未运行或验证其与当前 DSH 版本的兼容性，也未确认其所有路径使用同一个增量事件。

官方来源：[固定版本语音输入说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/docs/subsystems/voice-input.md)。

## 打断中的生成与队列

模型生成回答文字、TTS 合成声音、播放器消费声音是独立步骤。它们可以同时进行。

```text
LLM 后续文字 --> 待合成文字 --> TTS 声音块 --> 待播放声音 --> 扬声器
```

确认打断后，默认的可打断处理包括：取消 Pipecat 管理的当前模型响应处理，丢弃当前回答的未合成文字，取消当前合成处理，清理框架中尚未播放的声音。允许保留的不可打断内容有独立配置。具体后端是否立即停止计算取决于服务适配。

本项目的 DSH 模型生成处于外部主会话。Pipecat 的取消事件必须由适配器明确映射，才会影响 DSH。Swift 队列也必须收到清理命令。主会话历史、声音文件、模型权重和已经执行的工具操作不属于这些待播放队列。

例如，助手正在读第一句，第二句已经合成，第三句正在合成，第四句仍在模型输出。打断时停止第一句的剩余播放，丢弃第二句，取消第三句的合成；第四句是否继续由 DSH 的取消策略决定。

“暂停后继续”需要保存当前播放位置及未播内容。“确认打断后结束本次播报”可以使用框架既有的取消与清理机制。两种产品行为应由用户决定。

来源：[Pipecat 打断说明](https://docs.pipecat.ai/pipecat/fundamentals/interruptions)。

## 中文打断条件的准确范围

普通 VAD 以声音活动触发打断，中文可以使用。Smart Turn 也支持中文。前一份报告提到的适配问题专指 `MinWordsUserTurnStartStrategy`：它用 `text.split()` 按空格计数。

例如 `please stop speaking` 被计为三个词，`请先停一下` 通常被计为一个词。直接配置 `min_words=3` 会导致中文长句也达不到条件。

若产品选择检测到可信人声即结束播报，可以使用 VAD 策略。若产品要忽略短应和、过滤咳嗽、支持明确停止短语，再结合持续时间和中文文本规则。简单按汉字数量计算仍无法完整判断用户是否想打断。

来源：[最少词数策略](https://github.com/pipecat-ai/pipecat/blob/19fca83d2e2336b7c82145fe66b7b1cc76e44ac9/src/pipecat/turns/user_start/min_words_user_turn_start_strategy.py)。

## 克隆音色文件的可移植性

| 文件或对象 | 可移植范围 |
| --- | --- |
| 参考录音 WAV/FLAC 与准确文字 | 可供支持参考声音克隆的不同模型重新提取特征；各模型有采样率、时长和语言要求 |
| speaker embedding、声音 token、参考条件缓存 | 依赖生成它的模型、编码器与实现版本 |
| 专用微调权重或 LoRA | 依赖对应基础模型和结构 |
| 云服务 voice_id | 服务内部标识；迁移取决于该服务的导出能力 |

把特征保存成 `.pt`、`.npz` 或 `.safetensors` 只确定文件容器，无法保证不同 TTS 解释这些数值的方式一致。

Qwen 官方提供 `create_voice_clone_prompt`，允许多次生成复用参考条件。PyTorch 返回对象与 MLX 内部缓存的直接互通仍需按实现确认。建议长期保留原始参考录音和文字，并按模型维护可重建的缓存。

来源：[Qwen 官方克隆和参考条件复用示例](https://github.com/QwenLM/Qwen3-TTS#voice-clone)。

## VoxCPM 的适用性

VoxCPM 是带声音克隆能力的完整 TTS。当前官方主推 VoxCPM2：2B、中文及其他语言、48 kHz 输出，代码和权重采用 Apache-2.0。可以在同一个 Pipecat TTS 位置替换候选模型。

| 运行路径 | 核验结果 | 对本项目的影响 |
| --- | --- | --- |
| 官方 PyTorch | `core.py` 支持选择 MPS，并提供 `generate_streaming`，克隆参数通过同一路径传入 | Mac 可评估本机克隆和分块音频；本机速度未知 |
| 社区 MLX Audio VoxCPM2 | 提供声音克隆；所查 `generate()` 在生成全部特征后统一解码，最后一次返回完整音频 | 当前实现不能直接提供 Qwen MLX 路径相同的分块播报行为 |
| 官方 README 推荐的 C++ 社区后端 | 支持 Metal、GGUF、克隆与流式选项；M4 Pro 示例报告 RTF 约 1.76 | 该样例耗时高于声音时长。不能据此推断本机 M5 Pro 或其他后端速度 |

MLX README 列出 8bit 权重约 3.23 GB，4bit 约 2.30 GB。权重大小不等于运行内存。模型质量、量化影响与首段延迟仍需同一参考录音和文字的实测。

如果采用 VoxCPM，使用它自己的克隆条件和推理模型即可。也可以将其生成的声音文件送给 Qwen 重新提取参考条件，但声音可能发生再次建模的偏差。长期声音资产优先保留原始参考录音。

来源：[官方项目](https://github.com/OpenBMB/VoxCPM)、[官方设备与流式接口](https://github.com/OpenBMB/VoxCPM/blob/main/src/voxcpm/core.py)、[MLX 文档](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/voxcpm2/README.md)、[MLX 完整段落输出实现](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/voxcpm2/voxcpm2.py#L609-L656)。

学习审计：本轮补充版本、公开契约和模型实现边界。结果仅作为调研材料保存，未改变正式架构、知识库或运行配置。
