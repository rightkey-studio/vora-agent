# 本地语音交互开源选型调研

调研日期：2026-10-12。状态：候选评估，尚未采纳为项目实现规范。

## 需求与证据范围

- 音频侧承担聆听、唤醒、语音识别、轮次结束判定、打断、语音合成和播放。
- 全部思考、上下文、记忆和业务执行交给 DSH 主会话。
- 当前设备现场读取为 Apple M5 Pro、48 GB 内存；目标同时覆盖 macOS 与 Windows。
- 本轮阅读上游仓库、文档、模型说明及少量关键实现。未安装模型，未运行麦克风测试，未测量本机性能。
- 项目质量判断依据维护主体、公开实现、文档、部署接口和需求适配。各项目自报指标只用于提出验证假设。

## 框架与部署组件

| 项目 | 来源与能力 | 部署成本 | 对 DSH 的用途 |
| --- | --- | --- | --- |
| [Pipecat](https://github.com/pipecat-ai/pipecat) | Daily 与社区维护；音频处理、ASR/TTS 适配、轮次策略、打断和多种传输；BSD-2-Clause | 中等；Python 与按需服务依赖；可以使用本地传输 | 最值得参考的交互流程框架。接入时以 DSH 适配器接收最终文本和返回可播报文本，保持主会话唯一权威 |
| [LiveKit Agents](https://github.com/livekit/agents) | LiveKit 官方维护；实时媒体、轮次、打断与多端 SDK；框架 Apache-2.0，判停模型另有许可 | 中高；常规产品部署需要媒体服务和 Agent 进程 | 多终端、远程语音场景适合。单机应用需计算新增服务的维护成本 |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | k2-fsa/新一代 Kaldi；离线 KWS、ASR、TTS、VAD；C/C++、Node.js、Python、Swift 等接口；Apache-2.0 | 低至中等；运行库与所选模型 | 跨平台音频模型基础首选。上游明确支持 macOS arm64/x64 和 Windows x64 |
| [MLX Audio](https://github.com/Blaizzy/mlx-audio) | 社区维护的 Apple Silicon 推理库，支持 Qwen3-ASR、Qwen3-TTS、Kokoro 等 | 中等；Mac 专用环境与转换权重 | Mac 加速后端。Windows 使用独立推理后端，并保持上层语音协议一致 |

框架可以在本地启动。ASR/TTS 是否完全离线取决于选定服务和模型。macOS 与 Windows 的设备采集、播放、权限、休眠恢复和音频参考通道须分别适配。

## 模型与专项组件

| 职责 | 项目 | 质量证据与适用点 | 本地要求及限制 |
| --- | --- | --- | --- |
| 唤醒 | [sherpa-onnx KWS](https://k2-fsa.github.io/sherpa/onnx/kws/index.html) | 支持关键词检测；已有中英模型及项目接入基础 | CPU 常驻；须实测中文关键词、口音、远场及误唤醒 |
| 语音活动检测 | [Silero VAD](https://github.com/snakers4/silero-vad) | 成熟的语音/静音检测，MIT，支持 ONNX | CPU 可用；检测结果提供轮次输入信号 |
| 语义/韵律判停 | [Smart Turn](https://github.com/pipecat-ai/smart-turn) | 当前 README 为 v3.2，支持中文等 23 种语言；直接分析声音；数据、训练代码与权重开放，BSD-2-Clause | 官方给出 INT8 约 8 MB、FP32 约 32 MB；CPU 推理可用。16 kHz 单声道，最多利用最近约 8 秒音频 |
| 中文实时 ASR | [FunASR / Paraformer-zh-streaming](https://github.com/modelscope/FunASR) | 官方提供 220M 流式模型及逐块输入、会话缓存接口 | Python 或匹配的部署实现；通过 sherpa-onnx 接入时须核对具体模型兼容性 |
| 中文句段 ASR | [SenseVoice](https://github.com/FunAudioLLM/SenseVoice) | 234M，支持中、英、日、韩、粤语及音频标签 | 可使用 CPU/ONNX；主模型按音频片段识别，连续采集和渐进展示需要应用组织 |
| 高质量 ASR | [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) | Qwen 官方 0.6B/1.7B；多语言与中文方言；有公开论文和评测 | 官方音频流式接口当前依赖 vLLM；sherpa 的 Qwen3 示例属于非流式识别；MLX 的文本逐步输出也须单独核实音频增量输入契约 |
| 多语言 ASR | [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | 成熟 C/C++ 实现，MIT；macOS、Windows，Metal、CPU、CUDA 等后端 | 从小到大型模型可选；连续识别示例涉及音频窗口，需实测长停顿、重复文字及安静环境的错误输出 |
| 高质量 TTS | [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) | Qwen 官方 0.6B/1.7B；中文、声音克隆与风格控制；Apache-2.0 | Mac 可用 MLX Audio 的流式音频实现；Windows 需核验所选 PyTorch/CUDA 或其他后端的首段输出与取消行为 |
| 高质量流式 TTS | [CosyVoice 3](https://github.com/QwenAudio/CosyVoice) | 官方 0.5B 系列；中文及多种方言，支持文本输入和音频输出流式处理 | 官方部署涉及 Python、模型及原生依赖，加速示例采用 NVIDIA 服务组件；Mac 与 Windows 部署成本较高 |
| 轻量 TTS | [Kokoro](https://github.com/hexgrad/kokoro) | 82M，支持普通话，代码和权重采用 Apache 许可 | 可经 sherpa-onnx 在两端部署；适合 CPU 档。中文韵律、数字读法与目标音色需要听测 |

Smart Turn 的推理耗时来自上游硬件数据；本机结果未知。轮次结束总延迟还包含静音等待、调度和 ASR 定稿。

LiveKit 最新文档提供支持中文的音频 TurnDetector，以及本机 CPU 的 v1-mini。旧文本模型已标记弃用。SDK、模型许可和推理部署需分别核对。[官方说明](https://docs.livekit.io/agents/logic/turns/turn-detector/)

MLX Audio 明确提供 Qwen3-TTS 的 stream=True 音频分块输出。其 Qwen3-ASR 文档展示的是对已有音频流式输出文本。两项接口应分别评估。[TTS 接口](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/qwen3_tts/README.md)、[ASR 接口](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/stt/models/qwen3_asr/README.md)

## 建议的职责与组合

建议保留 DSH Call 的产品生命周期和主会话入口。模型通过独立适配器接入。框架候选中，优先参考或复用 Pipecat 的轮次、打断和播放处理。

```text
麦克风 --> 回声消除 --> 唤醒/聆听门控 --> VAD --> 流式 ASR
                          |                         |
                          +--> 当前轮声音 --> Smart Turn
                                                    |
                                              最终用户文本
                                                    |
                                               DSH 主会话
                                                    |
                                              可播报文本流
                                                    |
扬声器 <-- 播放队列 <-- 流式 TTS <-- 文本分段与读法处理
   |
   +--> 实际播放参考 --> 回声消除

播报期间的新发言 --> 暂停/确认打断 --> 清理本轮播放与合成
```

同一组合提供按硬件选择的模型后端：

- 共同基础：sherpa-onnx KWS、Silero VAD、Smart Turn、中文流式 ASR。
- 普通 CPU 设备：Paraformer/Zipformer 的匹配流式模型，加 Kokoro。
- 当前 M5 Pro：共同基础保留；高质量 TTS 优先评估 Qwen3-TTS 经 MLX Audio 推理。
- Windows NVIDIA 设备：同一上层接口接入本地加速 TTS；安装包、驱动和模型后端单独验收。
- Qwen3-ASR 与 SenseVoice 作为识别质量对照，是否用于最终定稿由本地测量决定，避免默认双模型常驻。

此组合属于调研建议。语音模型的计算仅服务识别、轮次判定和合成。业务思考、人格、长期上下文与工具执行继续由 DSH 持有。

## 交互契约

1. 待机聆听持续运行唤醒检测，并保留有限首句音频。唤醒事件只激活一次。
2. 激活后运行连续交流。静音由 VAD 识别，轮次结束由判停模型与时限共同决定。
3. 判停结果必须匹配当前输入。推理期间继续发言时，丢弃过期判定。
4. DSH 接收最终文本，并返回稳定的可播报文本。工具日志、推理过程和临时文字不得直接送入 TTS。
5. 播报期间继续采集。回声消除使用实际播放参考，防止助理播报触发自身识别。
6. 确认打断后停止播放、清空排队声音、取消本轮合成，并拒绝迟到音频。
7. DSH 是否取消当前生成或业务任务，由主会话契约决定。语音停止无法撤回已经完成的操作。
8. 播放器报告实际消费完成后，系统才进入空闲或待机。模型生成完成仅表示合成阶段结束。
9. 聆听、暂时静音、关闭麦克风、忙碌和播报分别呈现明确状态。安静时间达到策略条件后返回唤醒待机。

## 部署与验收

容量判断：48 GB 内存允许评估所列小型 ASR、判停及 0.6B/1.7B TTS。实际进程内存包含权重、缓存、音频缓冲及运行库，需测量峰值和常驻值。

首次回复耗时拆分为：轮次确认 + ASR 剩余处理 + DSH 首个可播报文本 + TTS 首段音频 + 播放缓冲。ASR 与判停可部分并行，统计时应采用实际关键路径。

| 检查 | 具体场景 | 记录指标 |
| --- | --- | --- |
| 中文识别 | 人名、设备名、中英混说、数字、口音、距离变化 | 字错率、实体错误、最终文字延迟 |
| 判停 | “帮我把……卧室的灯关掉”、思考停顿、连续补充 | 过早结束率、额外等待、漏交付 |
| 唤醒 | 自然呼叫、长时间待机、唤醒后紧接指令 | 漏唤醒、每小时误唤醒、首句截断 |
| 播报打断 | 用户开口、咳嗽、应和、扬声器大音量 | 停声 P50/P95、误打断、迟到声音 |
| 合成质量 | 长句、金额、日期、多音字、英文缩写 | 首段耗时、实时率、断续、漏读与重复 |
| 恢复 | 蓝牙切换、睡眠唤醒、关麦恢复、模型进程故障 | 恢复时间、旧轮声音泄漏、输入健康 |
| 资源 | 待机、连续交流、长回复、后台其他负载 | CPU/GPU、内存、耗电、音频积压 |

建议把确认用户开口至实际停声的 P95 小于 200 ms 设为验证目标。该数值属于产品目标，本轮没有性能测量证据。中文判停需与固定静音时限在同一批录音上评估。

## 当前仓库边界

本轮读取的 [DSH Call 文档](../../docs/dsh-plugin/dsh-call.md) 已描述 sherpa-onnx 离线唤醒、macOS 原生音频与 WebRTC AEC3。Windows 原生采集与播放仍需独立核查和实现。该文档存在用户进行中的修改，本轮保留原状。

学习审计：没有新增实机根因或经过回归验证的工程经验。候选资料仅保存在本调研文件，正式架构与知识库保持原状。
