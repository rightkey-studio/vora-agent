# 本地语音前台模型与克隆 TTS 调研

日期：2026-10-12。研究对象：本会话此前读取的 M5 Pro、48 GB Mac。此次未安装或运行模型，未开展本机听测。公开测量均保留设备、实现与指标范围。

后续决策：用户已选定 VoxCPM2 作为目标 TTS。本文保留当时的比较与候选意见；当前已采纳的职责与完整方案见[本地语音方案](../../docs/dsh-plugin/dsh-call-local-plan.md)。小模型与 Mac 推理后端的具体规格仍待验证。

## 当前需求与建议边界

- 用户插话结束当前播报。取消该播报的待合成文字、合成工作、待播放音频，并拒绝迟到音频。
- DSH 任务继续执行。用户明确要求取消任务时，另走任务取消接口。
- DSH 执行期间，语音前台继续接收发言，并提供短句闲聊、任务状态和任务转交。
- DSH 保持长期记忆、主会话、业务工具和任务执行的所有权。
- 小模型属于本次讨论的设计候选。正式架构尚未采纳这个变化。

```text
麦克风 / AEC / 唤醒
          |
      VAD / ASR / 判停
          |
      语音前台控制器
          |-- 固定控制 / 状态事件 --> 缓存回应音频
          |-- 简短闲聊 ----------> 本地小模型
          |-- 任务 / 深度问题 ----> DSH 主会话
          |                          |
          |<--------- 任务状态 / 结果
          |
     播报调度 / 文本分段
          |
     一套克隆 TTS --> 原生播放器
```

### 中断与并发

播报标识和 DSH 任务标识必须分开。插话使当前播报标识失效。当前播报后续到达的文字和音频都不得重新进入播放。已完成的 DSH 结果保留在任务记录中。

DSH 在用户闲聊期间完成任务时，控制器等待当前用户发言和前台回应结束，再安排结果播报。用户继续补充任务时，控制器把补充关联到原任务。系统须明确区分任务仍有效、需求已更新、结果待播报和结果已播报。

本地 `packages/dsh-call/dsh/native-audio.js` 的 `clear()` 已清理播放记录并发送原生清理指令。该方法可作为播放器终止入口。Pipecat 与本地 TTS 的逐块取消仍需适配。取消异步等待不能保证立即停止正在运行的模型计算。

### 小模型与资源

建议将 Qwen3-0.6B 非思考模式列为低成本前台候选。官方支持 `enable_thinking=False`，并发布约 639 MB 的 Q8_0 GGUF。该数字是文件大小。短上下文部署可先按 1–2 GB 运行预算评估；这属于容量估算，缺少本机测量。[模型说明](https://huggingface.co/Qwen/Qwen3-0.6B)；[官方权重](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/tree/main)。

CPU 推理可减少 GPU 计算争用，仍消耗统一内存、CPU 和内存带宽。M5 Pro 的具体响应速度尚未验证。小模型只负责有限闲聊与转交建议。确定性控制和任务状态由控制器处理。复杂问题、事实查询、含糊任务进入 DSH 或请求澄清。

无长期记忆仍需要短期上下文：最近几句发言、指代对象、当前任务、已播放内容。控制器保存这些临时状态。提交 DSH 时附带必要的前台上下文。

“已收到”“正在处理”等固定回应可以用最终选定的克隆音色提前合成。缓存音频可减少实时推理延迟。回应内容必须由真实状态触发。“正在查询”需要查询已经开始。“处理完成”需要成功结果。

## VoxCPM 的完整职责

VoxCPM2 本身完成参考声音条件提取和文字到音频的合成。选定它后，无需同时加载 Qwen3-TTS。原生播放器负责把音频送到扬声器。[官方使用示例](https://github.com/OpenBMB/VoxCPM#-quick-start)。

声音资产分三类：原始 WAV 与逐字稿、模型专用参考条件、模型专用微调权重。原始录音可以分别提供给两种模型。参考条件和微调权重没有跨模型通用格式。用户可用内部 voice_id 管理声音；适配器根据当前模型加载对应资产。

## 中文与克隆质量证据

OpenBMB 公布的 Seed-TTS-eval 比较如下。CER 越低越好，SIM 越高越好。SIM 是算法分数，不能解释为听众判断的百分比。

| 指标 | Qwen3-TTS 1.7B | VoxCPM2 2B |
|---|---:|---:|
| 普通中文 CER | 1.22% | 0.97% |
| 普通中文 SIM | 77.0 | 79.5 |
| 高难中文 CER | 6.76% | 8.13% |

这是模型发布方的测量，无法证明 Mac 量化版本或指定参考音色的结果。音质还包括韵律、情绪、数字读法和句间一致性。[官方比较表](https://github.com/OpenBMB/VoxCPM#-performance)。

VoxCPM2 论文还报告了中英文克隆的听众评分。Qwen 自然度 4.80±0.02、相似度 4.69±0.03；VoxCPM2 自然度 4.78±0.02、相似度 4.74±0.03。差距较小。该测量没有单独给出当前 Mac 的中文量化版本结论。[论文表 12](https://arxiv.org/html/2606.06928v1)。

## Apple Silicon 公开测量

本文统一采用 RTF = 合成耗时 / 音频时长。低于 1 代表平均合成速度超过播放速度。首块延迟、整句耗时和持续速度分别评估。

| 来源与条件 | 作者报告 | 可支持的判断 |
|---|---|---|
| open-realtime-translate；M5 Pro；Qwen Base 1.7B 8bit；Python MLX | TTS RTF 0.33–0.62；TTS 内存约 3.5 GB；一组翻译流程 TTS 阶段约 2.09 秒 | 存在相同芯片系列的可实时合成报告。2.09 秒是整段生成耗时 |
| mlx-audio-swift issue 224；M4 Pro 48 GB；德语克隆；约十秒参考录音；预热 | 1.7B bf16 6.2 codec tokens/s；0.6B 8bit 8.4；实时需要 12.5 | 该固定版本实现无法持续实时播放。不能外推至当前 Python MLX、其他量化与 M5 Pro |
| VoxWeft；VoxCPM2 4bit；M5 16 GB；预热 | 首音频约 169 ms；RTF 0.94 | 该社区移植具备低首块延迟报告，持续速度余量较小 |
| VoxWeft；基础 M2 16 GB | 首音频约 303 ms；RTF 1.47 | 低首块延迟和持续实时合成需要分别满足 |

来源：[M5 Pro 项目测量](https://github.com/JacobLinCool/open-realtime-translate#performance)；[Qwen Swift 原始问题](https://github.com/Blaizzy/mlx-audio-swift/issues/224)；[VoxWeft 测量](https://github.com/HenryZ838978/VoxWeft#numbers)。这些均为社区作者报告，本轮未复现。

### 测量方法核验

- open-realtime-translate 的 `bench_comprehensive.py` 围绕完整 `synthesize()` 计时。适配器收集所有块后返回数组。因此不能用 2.09 秒推断流式首块延迟。
- 该项目的冷启动 1.9 秒是引擎构造计时；warm 3.8 秒是一轮预热推理耗时。两者没有构成冷、热首音频对照。
- 该项目的 0.98 音色余弦相似度使用 Qwen 自己的声音编码器。它不能直接与 Seed-TTS-eval 的 SIM 比较。
- VoxWeft 宣布提供复现脚本。本轮读取了 README 与硬件、TTS 调查文档，未成功获取其全部测量脚本。169 ms 的请求集合、百分位和克隆模式尚未充分核验。
- VoxWeft 使用定制流式 VAE。此前所查上游 MLX Audio VoxCPM2 的整段输出行为，不适用于所有 VoxCPM2 后端。
- 厂商 GPU 延迟、CustomVoice 预置声音速度和克隆 Base 模式速度均需独立记录。

源码：[Qwen 测量脚本](https://github.com/JacobLinCool/open-realtime-translate/blob/main/scripts/bench_comprehensive.py)；[合成适配器](https://github.com/JacobLinCool/open-realtime-translate/blob/main/ort/pipeline/backends/qwen3_tts.py)；[音色验证方法](https://github.com/JacobLinCool/open-realtime-translate/blob/main/scripts/verify_qwen3_tts.py)；[VoxWeft 首音频调查](https://github.com/HenryZ838978/VoxWeft/blob/main/docs/TTS-FINDINGS.md)。

## 部署成本与选型意见

| 维度 | Qwen3-TTS Base | VoxCPM2 |
|---|---|---|
| Mac 候选 | Python MLX Audio，1.7B 8bit | 上游 MLX Audio；低首块延迟需核查定制流式实现 |
| 下载体积 | 8bit 约 3.10 GB；6bit 约 2.72 GB | MLX 8bit 约 3.23 GB；4bit 约 2.30 GB |
| 播放格式 | 24 kHz，可接近现有原生输出规格 | 48 kHz，需要调整输出规格或重采样 |
| 接入工作 | Pipecat 适配、参考条件复用、分块取消 | 相同接入工作，加上流式后端的维护与验证 |
| 核心证据不足 | 本机中文克隆首块延迟、并发下持续速度 | 同机对照、定制流式后端克隆质量和维护稳定性 |

文件体积来源：[Qwen 8bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit/tree/main)；[Qwen 6bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-6bit/tree/main)；[VoxCPM2 MLX](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/voxcpm2/README.md)。文件大小不等于运行内存。

按照现有集成方式、部署成本和公开证据，Qwen3-TTS Base 1.7B 8bit + Python MLX Audio 仍适合作为工程主候选。选择 8bit 便于对应本次找到的 M5 Pro 报告。此前 6bit 建议缺少同机效果与延迟依据。VoxCPM2 是有力的质量候选，其低首块延迟证据仍需连同定制后端验证。

当前证据不能确认任一模型在本机全面领先。完整验收应使用同一批中文文本与同一参考录音，分别测量冷启动、预热首个可播块、整句耗时、RTF、峰值内存、播放断流、取消后的计算尾延迟，并加入 ASR 和小模型并发。听测应覆盖数字、人名、中英混读、情绪和长结果分段。此次研究不执行这些测量。

## 学习审计

本轮新增内容属于外部研究与候选设计。没有新增已验证的本机 API 契约或业务故障根因。研究保留在本目录，正式架构与业务实现保持当前状态。
