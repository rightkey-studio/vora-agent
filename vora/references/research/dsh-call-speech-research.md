# DSH Call 语音服务选型核验

> 历史调研：记录当时的探索与证据，不作为当前开发规范；当前实现以 [插件说明](../../docs/dsh-plugin/README.md) 为准。

核验日期：2026-09-09。用户已选择直接迁移实时语音 3.0；现有可用语音 key 已通过真实会话、转写和合成验证，无需重新提供 key。当前实现见 [DSH Call](../../docs/dsh-plugin/dsh-call.md)。以下旧链路信息用于解释版本来源，不能当作迁移后的有效配置。

## 迁移前链路与版本来源

ASR 把语音识别成文字，LLM 生成回答，TTS 把回答合成为语音。产品版本、API 协议版本和资源计费规格必须分别判断。

| 层级 | 本地有效参数 | 对应产品 |
| --- | --- | --- |
| ASR | `ApiResourceId=volc.bigasr.sauc.duration`，`StreamMode=0` | 流式语音识别大模型 1.0 |
| 对话 LLM | `ModelName=doubao-seed-character-260628` | Seed Character；目录另有 Seed 2.0 文本模型 |
| TTS | `ResourceId=volc.service_type.10029`，`zh_female_linjianvhai_moon_bigtts` | 语音合成大模型 1.0、邻家女孩 |
| 判停 | `SilenceTime=1000`，`AIVAD=true` | RTC 智能语义判停，与 ASR 版本分别配置 |

以上由迁移前的最终有效配置脱敏核验。对话模型选择不升级 ASR；音色选择另行决定 TTS 资源。账号已经开通 2.0，也不能证明请求选用了它。[RTC 参数契约](https://docs.volcengine.com/docs/6348/2123348?lang=zh)

原 EVA 导入脚本直接复制 EVA 的 ASR/TTS 配置，音色目录也沿用其有效配置。EVA 的 `docs/voice-configuration.md` 已记录同一 ASR 资源及 TTS 1.0 产品族。Git 仅有初始项目快照，未发现“比较准确率或成本后选择 ASR 1.0”的决策记录。能确认的是沿用旧配置，不能把历史默认解释成性能最优。

## ASR 可调配置

[当前双向流式 API](https://docs.volcengine.com/docs/6561/2630027?lang=zh) 明确推荐豆包流式语音识别模型 2.0，仍支持 1.0。2.0 小时版为 `volc.seedasr.sauc.duration`，并发版为 `volc.seedasr.sauc.concurrent`；这是计费/容量规格差异，不是准确率等级。

| 维度 | 可用配置 | 对本项目的意义 |
| --- | --- | --- |
| 返回模式 | RTC StreamMode=0/1/2：双向流式、流式输入非流式输出、双向流式优化版 | 2.0 仅允许 1 或 2，推荐 2，不能只换资源 ID |
| 二遍识别 | StreamMode=2 配合 enable_nonstream=true | 先出字，再用完整分句复识别；最终结果可能修正中间字幕 |
| 热词 | context 直传或控制台词表 | 适合 Eva、产品名和英文术语 |
| 历史上下文 | RTC 直传 context_history_length；透传形式 ContextHistoryLength，0–20 轮 | 当前未开启；让 ASR 也获得相关历史 |
| 原生参数 | VolcanoASRParameters JSON 透传 | 支持语境词典、替换词、标点、数字规范化、语义顺滑、说话人分离等；不能覆盖 RTC 管理的字段 |
| 指定语种 | 单向接口 audio.language，包括 en-US 等 25 个语种 | 双向接口未列出该参数，不能照搬到当前实时链路 |

模式及透传约束见 [StartVoiceChat](https://docs.volcengine.com/docs/6348/2123348?lang=zh)，语种见[单向流式 API](https://docs.volcengine.com/docs/6561/2628951?lang=zh)。单向接口 language 为空仍支持中英文和部分方言，不能把未设置英语直接当作失败根因。录音文件识别适用于离线转写，不能代替通话中的实时识别。

原生 ASR 的分句定稿阈值和 RTC 的回答轮次判停不是同一个开关。升级时须同时验证二遍修订、长停顿与回答起点，避免重新引入抢话。

### Eva 识别方案

迁移前没有 Eva 热词或 ASR 历史上下文，这是已确认的可优化项；尚无同一段真实录音对照，不能量化模型、口音、收音和断句各自的影响。

建议候选：ASR 2.0 + StreamMode=2 + 二遍识别 + 精简的 Eva 热词与短上下文。保留中英混合场景，分别评估单独呼唤、夹在中文句中的英文和完整英文句子。

[官方热词最佳实践](https://docs.volcengine.com/docs/6561/2604976?lang=zh) 说明热词是概率引导，非流式/二遍通常效果更好；词过多会增加误识别。优先提供正确名称及语境，不把近音词一律强替为 Eva。唤醒还需判断话语是否面向助手。

容量不能跨接口照搬：RTC 直传 context 文档写 200 tokens，原生双向链路写热词与上下文合计 100 tokens；非流式/二遍另有容量。实验先用远低于上限的必要信息。

## TTS 可选升级

RTC 支持 `seed-tts-2.0`，必须与 2.0 音色成对选择，例如 `zh_female_vv_uranus_bigtts`。迁移前目录均为 1.0，单改底层资源会被目录覆盖，或造成资源与音色不匹配。

[双向流式 TTS API](https://docs.volcengine.com/docs/6561/1329505?lang=zh) 支持边输入文本边输出音频、语速、音量、音调和部分音色的情感控制。2.0 提供 context_texts 语音指令及 section_id 多轮关联，可调整语气和表达。功能依赖音色，不保证每种音色支持全部语言或情感。

路径中的 v3 不表示 TTS 模型 3.0。升级可改善播报，但不会修复输入转写或判停。需评估自然度、中英混读、首段音频延迟和字幕协议。

## 豆包 App 与全双工 3.0

字节 Seed 在 [2026-04-09 的发布文章](https://seed.bytedance.com/zh/blog/introducing-seed-full-duplex-speech-llm-attentive-listening-robust-interference-suppression-enabling-more-natural-interaction) 中说明 Seeduplex 已在豆包 App 全量上线，支持边听边说、联合声音与语义动态判停、抑制非交互人声。文章中的提升指标属于官方评测，不是 DSH 实测。

火山已公开 **豆包实时语音模型 3.0（Seeduplex）** 的[全双工 API](https://docs.volcengine.com/docs/6561/2549778?lang=zh) 与[接入说明](https://docs.volcengine.com/docs/6561/2549732?lang=zh)，文档于 2026-09-04 更新：

- 使用独立 WebSocket Realtime 事件协议；请求模型标识为 `1.2.6.1`，不应由内部编号推断产品是 1.0。
- 支持提示词、上下文和 Function Calling，结果按 call_id 配对。现有 DSH 任务和问题卡片需适配新事件。
- 输入音频需按实时节奏发送。有输入静音和取消当前响应事件，但不等于已保证“持续听、直到唤醒才答”；硬性安静准入需独立验证。
- API 已公开不代表 RTC 兼容；当前已用真实 3.0 会话独立验证账号服务权限。

当前 RTC StartVoiceChat 的 S2S 文档仅列 O2.0/SC2.0；启用后 ASRConfig/TTSConfig 及现有 ExternalPromptsForLLM/ExternalTextToLLM 路径失效。它支持纯 S2S 或配合方舟 LLM 的混合编排，不能泛称“S2S 不支持工具”，也不能假定它支持上述独立全双工协议。

接入同系列全双工模型是接近豆包通话体验的合理路线；仅升级 ASR/TTS 不会自动得到相同节奏。公开资料没有保证第三方 API 与豆包 App 的模型快照、参数、音频工程或产品功能完全一致。

“最新发布”也不等于“当前可接入”：Seed 在 [2026-08-05 发布 SeedRealtime 音视频全双工模型](https://seed.bytedance.com/en/blog/seedrealtime-audio-visual-full-duplex-llm-released-toward-omni-modal-natural-interaction)，比 Seeduplex 的发布更晚。本次找到明确火山公网接口、模型参数与鉴权说明的是 Seeduplex 3.0；未找到对应 SeedRealtime 的独立公开 API 契约，不能将两者当作同一接口或承诺获得豆包全部最新能力。

## 3.0 鉴权与配置收敛

迁移前实际使用三组凭证：

| 用途 | 当前配置 | 直接接入 3.0 后 |
| --- | --- | --- |
| RTC 入房 | RTC App ID + App Key，用于签发短期房间 Token | 不走 RTC 时移除这组通话配置 |
| RTC 云端控制 | 云账号 Access Key + Secret Key，签名 Start/StopVoiceChat | 不再用于通话数据链路 |
| ASR / TTS | 共用语音 App ID + Access Token，分别放在两份 JSON | 收敛为新版语音 API Key |
| 通话对话模型 | 当前通过 RTC ModelName 选公共资源，没有额外传入方舟 APIKey | 由同一 3.0 服务处理 |

上述“共用”已直接比较有效配置中的值，只输出相等与否，不输出原值。RTC 的公共 ModelName 与自定义 EndPointId + APIKey 是两条接入路径，不能把可选字段误算为已配置的独立密钥。[RTC 鉴权及 LLM 配置](https://docs.volcengine.com/docs/6348/2123348?lang=zh)

3.0 的 [请求头契约](https://docs.volcengine.com/docs/6561/2549778?lang=zh) 要求 `X-Api-Key`，无需再传 RTC App ID、App Key、AK/SK 或单独 ASR/TTS Token。[新版语音 API Key 说明](https://docs.volcengine.com/docs/6561/1816214?lang=zh) 明确该凭证可用于语音接口，无需 appid。这里指豆包语音平台 API Key，不是方舟文本模型 API Key，也不是云账号 Access Key。

官方仍兼容 [旧版实时语音鉴权](https://docs.volcengine.com/docs/6561/2534847?lang=zh)：语音 App ID、Access Token、`volc.speech.dialog` 资源及协议规定的固定 App Key；旧版控制台将逐步下线，应优先采用新版单 key。兼容旧鉴权不代表该应用已开通 3.0 服务。

现有云 AK/SK 已成功调用 [ListAPIKeys](https://docs.volcengine.com/docs/6561/1801323?lang=zh)，确认能读取默认项目的可用新版语音凭证，因此无需让用户重新传递密钥。只读查询未创建或修改凭证、未开通服务、未变更通话配置。可用 key 与 3.0 服务权限是两层条件，后者现已通过实际 session.create、音频识别和合成验证。

“一个 key”限于通话侧：现有 DSH 主会话承担代码、工具、技能和长期任务，仍使用自己的模型配置。迁移语音入口不要求迁移该执行模型，也不能承诺语音 API Key 能调用所有方舟或其他厂商模型。内置联网搜索另需搜索 API key；本项目可继续通过主会话联网，不启用这条额外依赖。

## 3.0 迁移范围与实现判断

建议目标链路：浏览器麦克风 → DSH Host 音频代理 → 3.0 WebSocket → 浏览器播放；工具调用仍交给现有 MainBridge。语音 key 只留在 Host，前端通过现有通话所有权与短期授权连接。Host 的同源校验、连接关闭和插件卸载清理须覆盖新音频连接。

这属于中等规模的语音接入改造，不能仅替换模型名称。当前使用 RTC 房间、SDK 音轨及二进制字幕/工具包，3.0 使用独立 WebSocket JSON 事件。当前 RTC 文档的 S2S model 仍只列 O2.0/SC2.0，未列 3.0；没有依据直接把 `1.2.6.1` 填入旧参数。

| 部分 | 改动及验收 |
| --- | --- |
| 音频采集和播放 | 将 RTC SDK 媒体层替换为浏览器音频采集、重采样及流式播放；输入单声道 16 kHz int16，建议每 20 ms 发包，输出 24 kHz float32 little endian。验证回声消除、后台标签页节奏、积压和打断清空播放队列 |
| Host 提供方与生命周期 | 新会话建立、动态更新、鉴权、错误分类和重连；关麦须通知 input_audio_mute.commit，恢复须 unmute，关闭须等待 session.closed。超过 10 分钟无交互可能释放连接，不能假设永久在线 |
| 字幕与工具适配 | 适配 transcription/response 事件和工具 JSON Schema；按 call_id 关联。一个事件可能含多个工具，回传须逐项配对并聚合；保留静默优先、去重及任务只受理一次 |
| 后台结果与问题卡片 | 3.0 没有文档化的现有 ExternalTextToLLM/TopUserPrompts 路径。指定文本播报、上下文更新和工具回传分别适配；可让主会话提供简短口播文本，不能把“注入上下文”当作必然触发回答 |
| 静默聆听与唤醒 | 复用界面和业务准入规则，重做提供方控制；文档未列出 AutoActive 等持续听而不自动回答的硬开关。input_audio_mute 停输入、response.cancel 取消当前响应，均不能直接证明持续静默；须验证转写、无音频输出、无新任务及唤醒后的连续对话，不能承诺静默时云端推理归零 |
| 英文与专名 | 3.0 提供 extension.asr.extra.enable_asr_twopass，默认 false；热词词表须同时开启二遍才生效。用实际 Eva、中英混读、否定及引用样本验证，不能由产品代数直接推断转写准确率 |

事件、音频规格、工具并发与生命周期依据 [3.0 接入必读](https://docs.volcengine.com/docs/6561/2549732?lang=zh) 和 [接口文档](https://docs.volcengine.com/docs/6561/2549778?lang=zh)。主会话、持久记录、任务投递、问题卡片及悬浮球可以复用；完成隔离原型验收再替换当前默认通话。

## 已选择的路线与后续验收

用户选择直接迁移实时语音 3.0，保留主会话、任务账本、提问卡片与浮球交互，替换旧 RTC 媒体和控制层。输入启用二遍识别及少量 Eva 等热词；静默由专用语义工具、原地 session.update 和两端输出/业务围栏共同实现。云端仍可能推理，不能承诺静默零费用。

协议实测补充：输出 PCM 为 float32；ASR delta 是替换文本；部分音频分片缺少回复 ID，需从开始事件继承身份。后台通知由主会话产生口语摘要，再用指定文本合成接口播放。完整回归与部署边界见 [DSH Call](../../docs/dsh-plugin/dsh-call.md) 和 KB-065/066。

后续准确率评估应使用同批真人语音，对比英文词错率、Eva 命中、唤醒误触发/漏检、首段回复时间及抢话次数。反例包括引用唤醒词、与他人闲聊、否定命令、长停顿及执行任务期间静默/唤醒。合成音频可验证协议，不能代替用户口音和设备收音评估。
