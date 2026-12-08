# 中文 ASR、VAD、判停与语音资源大小核查

日期：2026-10-12。目标设备沿用已确认的 M5 Pro、48 GB Mac。本轮只读取公开模型清单、源码、包元数据及本机既有模型文件大小。没有安装依赖、下载模型、执行推理或录制声音。

## 技术推荐

- ASR：`csukuangfj/sherpa-onnx-streaming-paraformer-bilingual-zh-en` 的 INT8 encoder/decoder，sherpa-onnx 1.13.8，CPU。
- VAD：Pipecat 1.12.0 随包 Silero ONNX，CPU。
- 判停：Smart Turn v3.2 CPU INT8，Pipecat LocalSmartTurnAnalyzerV3。
- 输入处理：Pipecat 音频工作进程；小脑和 VoxCPM2 保持各自 MLX 工作进程。

该选择兼顾中文、中英内容、原生流式支持、下载成本与计算分配。ASR 无本机 CER 或延迟测试，不能描述为中文识别榜单最优。Qwen3-ASR 的多语言能力值得参考，但本方案已经有小脑与 TTS 使用 GPU，输入端选择 CPU 常驻。

## ASR 证据

[sherpa 官方模型文档](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/online-paraformer/paraformer-models.html)列出中英支持及普通话、河南话、天津话、四川话等口音。文档包含 INT8 RTF 0.15 的示例，但没有充分标明可与本机对应的测量设备与条件。本文不将它作为 M5 Pro 实测。

[模型仓库](https://huggingface.co/csukuangfj/sherpa-onnx-streaming-paraformer-bilingual-zh-en/tree/main)列明 Apache-2.0。本轮通过 Hugging Face 文件 API 核实：

| 文件 | 字节数 |
|---|---:|
| encoder.int8.onnx | 165462184 |
| decoder.int8.onnx | 71664561 |
| tokens.txt | 75756 |
| 合计 | 237202501 |

上游还包含 FP32 权重和样本，约 1.1 GB 的整个仓库大小不能作为所选 INT8 下载量。

[sherpa-onnx 1.13.8 实现](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/online-recognizer-paraformer-impl.h)中的 `chunk_size_=61` 对应约 0.61 秒特征块，常规前进 60 帧。代码包含 `is_final` 和短末块补齐路径。约 600 ms 字幕节奏、32 ms VAD 帧和 20 ms 采集帧属于不同指标。

FunASR 的 [Python 示例](https://github.com/modelscope/FunASR/blob/main/examples/industrial_data_pretraining/paraformer_streaming/demo.py)公开 600/480 ms chunk 配置。该能力不能直接移植成当前 sherpa 固定 ONNX 组合的可调参数。本方案保留所选实现的分块方式。

## VAD 与语义判停证据

[Pipecat 1.12.0 的 Silero 文件](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/src/pipecat/audio/vad/data/silero_vad.onnx)为 2327524 字节，Git blob 为 `cb605195e6975825c5fb941ad97e2e27f636d25a`。以包版本和文件身份固定，避免猜测未标明的 Silero 上游语义版本。

[Smart Turn 项目](https://github.com/pipecat-ai/smart-turn)声明 v3.2 支持中文等 23 种语言，输入为 16 kHz 单声道，处理最近最多 8 秒。它与 VAD 配合，静音后评估是否结束发言。官方提到部分 CPU 可达约 10 ms；这不代表 M5 Pro 的延迟。

[Smart Turn 权重清单](https://huggingface.co/pipecat-ai/smart-turn-v3/tree/main)中，`smart-turn-v3.2-cpu.onnx` 为 8679182 字节。[Pipecat 1.12.0 适配器](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/src/pipecat/audio/turn/smart_turn/local_smart_turn_v3.py)默认载入该文件，使用 NumPy 特征处理和 ONNX Runtime，完成概率阈值为 0.5。

[Pipecat 1.12.0 依赖](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/pyproject.toml)包含 ONNX Runtime 基础依赖。`local-smart-turn` extra 另含 torch、torchaudio、coremltools；所选 ONNX 路径无需引入这些额外包。Silero 和 Smart Turn 已在 wheel 中时，模型清单不再重复下载。

## 大型模型与运行包核算

[小脑文件 API](https://huggingface.co/api/models/mlx-community/Qwen3-4B-Instruct-2507-4bit/tree/main?recursive=true)：去除 README 和 Git 配置后，必要运行文件共 2278969697 字节。

[VoxCPM2 文件 API](https://huggingface.co/api/models/openbmb/VoxCPM2/tree/main?recursive=true)：主权重 4580080592 字节，加配置和分词器等为 4583771286 字节；原始 AudioVAE 为 376951122 字节。

[VoxWeft 转换脚本](https://github.com/HenryZ838978/VoxWeft/blob/097fb20faee43cec01d300832f21abf3014f84a6/scripts/convert_vae.py)合并 decoder 权重并保留 encoder 数据，输出 float32 safetensors。实际转换产物未生成，按 0.38–0.45 GB 预算。用户资源包包含转换产物，原始 pth 和转换用 PyTorch 属于构建环境。

本机现有唤醒文件来自 `local-assets.js` 声明的模型，按文件大小合计 5449043 字节。SenseVoice 唤醒校准的权重、tokens 和旧版 Silero 合计 240193589 字节。它们保留现有用途，完整新安装合计增加 245642632 字节；既有有效文件可复用。

部分 PyPI 大响应返回 `IncompleteRead`。本轮成功核实的包大小示例包括：MLX Metal 0.30.0 的 macOS 14 arm64 wheel 约 36.82 MB、llvmlite 0.46.0 的 CPython 3.11 arm64 wheel 约 37.23 MB、transformers 5.10.0 wheel 约 10.92 MB。它们只用于容量估算，不能拼接成已经验证的依赖版本组合。

[mlx-lm 0.32.0 元数据](https://pypi.org/pypi/mlx-lm/0.32.0/json)要求 Darwin 上 mlx >= 0.32.2、transformers >= 5.7.0。发布时必须统一解析依赖，不能沿用 MLX 0.30 的最低示例作为兼容结论。完整 Python、递归依赖、桥接服务和原生代码暂按 0.4–0.8 GB 下载预算。

计算口径：已核实主资源 7110950190 字节，加既有唤醒资源 245642632 字节，再加转换 VAE 0.38–0.45 GB、运行环境 0.4–0.8 GB，得到约 8.14–8.61 GB。向导可预告 8–9 GB，最终按发行清单显示精确大小。压缩、签名和默认参考音色会影响正式制品。

## 状态与学习审计

输入模型已形成单一技术推荐，正式参数、时序、完整资源分类和验收目标已写入[本地语音方案第 11、12 节](../../docs/dsh-plugin/dsh-call-local-plan.md#11-中文输入模型与轮次规则)。这些属于设计要求，尚无本机识别、判停或延迟验收。

本轮新增第三方实现和文件大小证据保存在调研文件，未产生新的 DSH API 根因或实机故障方法，不新增知识库条目。
