# Talk to 峰哥：实时语音链路深读与 DSH 比较

核验日期：2026-11-03。文章发表于 2026-06-25。浏览器已读取完整正文；源码固定为 `YeJe-cpu/talk-to-fengge` 提交 `61f55d42097ea72031e26a6b076568fa574376cf`。源码日期可能晚于文章，本文分别说明作者自述、源码事实和建议。

来源：[原文](https://x.com/leaf_sanren/status/2070109085920624864)、[固定版本仓库](https://github.com/YeJe-cpu/talk-to-fengge/tree/61f55d42097ea72031e26a6b076568fa574376cf)。本次没有运行对方项目、连接付费模型或修改 DSH 业务代码。

## 作者解决的痛点

| 痛点 | 文章描述的措施 | 证据边界 |
| --- | --- | --- |
| 原生语音方案的音色选择受限 | 拆分识别、语言模型与合成，替换合成模型 | 属于作者当时的选型理由，产品能力随版本变化 |
| CPU 克隆合成等待很长 | 使用 Cartesia；之后为中文音色改用云 GPU 上的 VoxCPM | 时间与音色评价属于作者个人测试 |
| 每轮记忆检索增加等待 | 启动时加载约 800 字记忆快照 | 当前源码可以核实预加载和截断机制 |
| 环境噪声被识别成文字 | 专用识别模型配合语音活动筛选 | 当前实现包含自定义 EnergyVAD |
| 对话响应慢 | 对各环节计时，比较模型首字等待 | 文章称工程链路不足一秒，实际体感约二至三秒 |
| 音色相似，表达方式仍缺少角色特点 | 从语料提取表达模式和问答示例 | 当前 persona 包含句式、反应方式与示例 |
| 云 GPU 环境及连接不稳定 | 安装恢复脚本与连接处理 | 仓库包含安装缓存脚本；完整运维效果未复测 |

## 实际处理路径

```text
浏览器麦克风
    ↓ LiveKit WebRTC
EnergyVAD + Cartesia 识别
    ↓
云端文本模型：逐块生成
    ↓ 完整句子到达
VoxCPM HTTP 流式合成（云 GPU）
    ↓ PCM → LiveKit WebRTC
浏览器扬声器

启动：人格 + 有界记忆快照 → 模型上下文
对话事件：异步写入 OpenViking
```

`agent.py` 使用 LiveKit AgentSession，开启打断并关闭预生成。代码注释把预生成关闭归因于自定义模型适配的取消协议不足；本次仅核实配置，没有复现该问题。

`runpod_setup.sh` 安装 CUDA、PyTorch、`nano_vllm_voxcpm==2.0.2`，缓存 FlashAttention wheel 并下载 VoxCPM2 权重。实际运行环境以使用者部署为准。

## 对 DSH 最有价值的差异：文本流衔接合成

对方 `worker/agent.py` 的 LLM 适配器逐块输出 `ChatChunk`。`worker/voxcpm_tts.py` 接收文本流，遇到中文句末标点即提交该句。收到音频块后继续向 LiveKit 输出。模型可以继续生成后文；TTS 按句处理。

DSH 的 `worker.py` 调用 `stream_generate` 后，把片段累积到 `text`。循环结束才发送 `result`。`LocalProvider.decision()` 解析完整 JSON，确定工具或回复，再调用 `say()`。TTS 的音频输出已经流式化，模型到 TTS 的文字交付仍等待完整结果。

```text
当前本地路径：完整转写 → 完整 JSON → 校验路由 → 合成音频 → 缓冲 → 播放
可借鉴路径：完整转写 → 确定路由 → 逐句交付文字 → 合成音频 → 有界缓冲 → 播放
```

源码证据：

- [对方 LLM 事件适配](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/worker/agent.py#L103)
- [对方按句合成](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/worker/voxcpm_tts.py#L174)
- [本地生成与合成](../../packages/dsh-call/local-voice/service/worker.py)
- [本地路由与播放缓冲](../../packages/dsh-call/dsh/local-provider.js)

改造须维持答案负责人约束。先确定闲聊或委托，并锁定本次响应身份。闲聊的完整可播报句子才进入 TTS。业务请求继续经过主会话；承接须等待受理，结论须等待有效结果。打断要取消文字交付、合成与播放，并拒绝迟到输出。

本地小模型与 TTS 共享 Apple Silicon 计算资源。增加重叠生成可能引入资源竞争。需要验证模型调度、句子之间音色和语气的连续性，以及播放欠载。

## 播放缓存的实际约束

当前 `LocalProvider` 会在新播报开始时累积 `48000 × 4 × 1.92` 字节音频。短回复在合成结束后可以提前释放。1.92 秒表示音频长度，实际等待时间受合成速度影响。

既有隔离测试发现：640 ms 和 960 ms 缓冲出现软件欠载；1920 ms 缓冲在特定双模型、顺序使用 GPU 的 100 次测试中没有欠载。该测试范围有限，不能直接推定当前多进程和任意桌面负载的表现。降低缓冲必须同时验证持续供给。[已有测试边界](../../docs/dsh-plugin/dsh-call-local-plan.md#142-资源与输出控制)

建议测量首块音频、连续合成速度、块间最大间隔、实际播放起点和欠载次数。可根据已验证的持续供给能力设置有界启动缓冲；不能从对方使用云 GPU 的结果直接移植本地阈值。

## 记忆快照：可借鉴预加载，需保留事实质量

对方 `memory_recall.py` 直接扫描本地 Markdown，提取条目，按类型排序，去除相同文本，最后截到 800 字。它没有在此执行模型语义摘要；默认没有时间过滤。启动时完成注入，运行期间由异步任务写入记忆。

该设计减少每轮网络检索等待。固定快照同时限制本次可回忆的范围。字符截断可能损失条件、否定和更新信息。直接依赖第三方数据库的磁盘布局也增加版本耦合。[源码](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/worker/memory_recall.py#L179)

DSH 当前 `composeLocalContext()` 继承 Assistant 人格，加入任务快照与有界主会话原文；本地近期历史最多保留 12 条消息。源码没有让本地闲聊逐轮搜索 OpenViking。正式文档已规定由 DSH 提供有来源的历史摘要，完整流程仍待验收。[当前上下文](../../packages/dsh-call/dsh/local-context.js)、[摘要目标](../../docs/dsh-plugin/dsh-call-local-plan.md#811-短期记忆与历史摘要)

适用改进是由 Assistant 提供有预算、有来源、可更新的上下文。用户更正须及时生效；快照缺失的历史交给主会话查询。该方案继续使用现有记忆归属和接口。

## 输入识别和判停

对方 EnergyVAD 根据样本幅度占比、窗口和持续时间判断声音。Agent 配置的最短发声为 0.4 秒，静音结束阈值为 0.5 秒。它没有在这个实现中理解句子语义。[声音检测](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/worker/energy_vad.py)

我们已有 Silero、Smart Turn、流式 Paraformer、最终 SenseVoice，以及否定词、数字和更正内容的识别分歧检查。`Boundary` 还验证输入区间归属，拒绝迟到判停结果。这些能力服务于持续交流和真实业务执行。[输入处理](../../packages/dsh-call/local-voice/service/input.py)、[输入边界](../../packages/dsh-call/local-voice/service/boundary.py)、[最终识别](../../packages/dsh-call/local-voice/service/transcription.py)

可借鉴对方逐环节定位问题的方式。更换 ASR 的价值需要同一组真人录音对照，覆盖噪声、轻声、短应答、中英混说、否定、数字和自我修正。单独更换服务商无法证明这些问题全部解决。

## 人格与声音

对方 persona 将声音身份与语言表达分别配置。表达包括常用句长、判断方式、反问方式、情绪反应与对话示例。这为 EVA 提供了可借鉴的制作方法：建立少量代表性语音场景，分别评价措辞、节奏、音色和事实准确性。

角色的措辞规则须继承 Assistant 人格。真实用户信息仍需来源。对方示例中的强确定性和虚构第一人称经历不适合直接用于 EVA 的事实回答。[人格源码](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/worker/persona.py)

## 延迟数字的适用范围

文章的“工程不足一秒”与“体感二至三秒”属于作者自述。本次没有验证这些结果。

`tests/test_e2e_v3_28s.py` 实际测量部分 LLM 首字时间，再加固定 VAD、STT 和 Cartesia TTS 数值。它没有直接测量最终 VoxCPM 链路从真人停止发声到扬声器发声的全部过程。当前 Agent VAD 配置与该脚本的历史常数也存在差异。[测量脚本](https://github.com/YeJe-cpu/talk-to-fengge/blob/61f55d42097ea72031e26a6b076568fa574376cf/tests/test_e2e_v3_28s.py#L40)

句子级 TTS 还需要等待首个可合成句子。LLM 首字时间无法单独代表首句可播报时间。将重叠阶段简单相加也可能重复计时，应按同一轮时间戳记录实际等待。

建议的验收时间轴：

```text
最后有效发声 → 判停提交 → 最终转写 → 路由确认
                                      ↓
模型首字 → 首个可播报句子 → TTS 首块 → 播放开始 → 物理出声
                                      ↓
                            用户插话 → 实际停声
```

各阶段记录 P50、P95、失败率。冷启动、持续聊天、长回复和桌面负载分别测量。任务路径额外记录受理和结果交付，保留“打断播报后任务继续执行”的回归。

## 接入判断与学习审计

优先评估现有本地链路的逐句文字交付、模型调度、播放缓存和上下文准备。LiveKit 的采用依据仍是远程浏览器、多端和媒体维护需求。当前手机已有 WebRTC；文章没有提供整体替换 DSH 业务编排的收益证据。

本轮发现可从源码直接得到的流式边界和第三方测量限制。播放缓存原因已有正式知识记录。未产生新的运行实测、已采纳架构决策或可复用故障修复，因此仅保存调研，不新增正式知识条目或全局工程经验。
