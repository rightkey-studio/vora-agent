# LiveKit 与 DSH 实时音频方案比较

调研日期：2026-11-03。证据为官方资料和当前工作区源码。本次未部署 LiveKit，未进行延迟、音质或移动设备实测。建议属于调研判断，产品采用决策仍以系统架构文档为准。

## 项目范围

- [livekit/livekit](https://github.com/livekit/livekit)：Go 编写的 WebRTC 媒体服务器，使用 SFU 转发音频、视频和数据。提供房间、参与者、权限及多端 SDK。仓库采用 Apache-2.0。
- [livekit/agents](https://github.com/livekit/agents)：语音 Agent 框架，组织识别、模型、合成、轮次、打断及工具调用。仓库采用 Apache-2.0；模型与附加服务须分别核对许可和使用条件。
- [LiveKit Cloud](https://docs.livekit.io/transport/self-hosting/)：托管服务。开源媒体服务器和 Agents 可自托管；云端推理及增强功能有各自条件。

典型媒体路径：

```text
浏览器麦克风与扬声器
        ↕ WebRTC
LiveKit 媒体服务器（SFU）
        ↕ WebRTC
语音服务程序
        ↕ HTTP / WebSocket / 本地调用
实时语音模型，或语音识别 + 文本模型 + 语音合成
```

浏览器发布与订阅音频轨道。语音服务作为参与者接入房间，并适配模型输入输出。模型服务端连接仍可使用 HTTP 或 WebSocket。[官方框架说明](https://docs.livekit.io/agents/)

## 当前 DSH 源码事实

| 路径 | 当前机制 | 证据 |
| --- | --- | --- |
| 桌面采集播放 | `LocalVoice` 创建 `NativeAudio`，媒体生命周期由 Host 持有；浏览器承担遥控和问题卡交互 | [local-voice.js](../../packages/dsh-call/dsh/local-voice.js)、[Call 文档](../../docs/dsh-plugin/dsh-call.md) |
| 桌面内部连接 | `LocalVoice.connect()` 使用进程内接口，把音频交给控制器 | [local-voice.js](../../packages/dsh-call/dsh/local-voice.js) |
| 豆包线路 | Provider 使用 WebSocket；上行发送 base64 PCM；输入帧为 640 字节，即 16 kHz、单声道、PCM16 的 20 ms 音频 | [duplex-provider.js](../../packages/dsh-call/dsh/duplex-provider.js)、[Call 文档](../../docs/dsh-plugin/dsh-call.md) |
| 本地线路 | Python 子进程执行识别、短对话和合成；输入端复用 Pipecat Silero VAD 与 Smart Turn | [local-runtime.js](../../packages/dsh-call/dsh/local-runtime.js)、[input.py](../../packages/dsh-call/local-voice/service/input.py) |
| 手机线路 | Android 与 Host 媒体进程建立 WebRTC；独立 Node 进程使用 `@roamhq/wrtc`，PCM 通过 IPC 交给 Call | [peer-worker.js](../../packages/dsh-call/mobile/peer-worker.js)、[移动连接契约](../../docs/dsh-plugin/eva-mobile-local.md) |

手机线路已经具备 WebRTC 与 TURN 路径。既有记录包括公网 TURN UDP/TCP 双向音频测试和 Android 模拟器语音流程。实体手机声学效果、蜂窝网络切换和后台行为仍需实机验收。本次未重跑这些历史测试。

本地源码使用 Pipecat 的声音检测和判停组件。完整调度继续由 Call、LocalProvider 和 Python worker 实现。现有实现接入 Pipecat 的 LiveKitTransport 仍需适配。

## 差异

| 维度 | LiveKit | 当前 DSH | 对本项目的影响 |
| --- | --- | --- | --- |
| 浏览器接入 | SDK 提供房间连接、媒体轨道和订阅能力 | 桌面网页遥控 Host；手机已有专用媒体接入 | 远程浏览器语音可复用 LiveKit SDK |
| 媒体拓扑 | 客户端和语音服务连接 SFU | 手机连接 Host；必要时经过 TURN | 需要评估新增媒体转发路径、带宽及部署位置 |
| 网络处理 | 集成 WebRTC 连接、编解码、网络适应和状态同步 | WebRTC 底层已有媒体处理；项目维护协商、媒体进程和授权桥接 | 收益主要是减少连接管理代码；质量提升需同条件实测 |
| AI 接入 | Agents 提供模型插件、轮次及打断管理 | 豆包原生实时会话；本地模型链路与 Call 控制器 | 完整迁移涉及现有事件和交互语义 |
| 业务执行 | 可调用外部工具与服务 | DSH 唯一 Runtime；Assistant 主会话执行业务 | 接入后仍应由 DSH 执行和授权 |
| 多端能力 | Web、Android、iOS 等 SDK；房间支持多参与者 | 项目维护桌面和 Android 交互 | 多端和多人需求越明确，复用价值越高 |
| 运维 | 自托管媒体服务器或使用 Cloud；语音处理程序单独运行 | 现有 Host、远程中转和 TURN | 新增媒体服务管理及客户端迁移成本 |

LiveKit 的网络能力见[Transport 文档](https://docs.livekit.io/transport/)。模型编排和客户端支持见[Agents 仓库](https://github.com/livekit/agents)。自托管需规划域名、证书、公网地址、媒体端口和 TURN；官方提供内置 TURN。[部署说明](https://docs.livekit.io/transport/self-hosting/deployment/)

## 延迟与打断

响应时间包含用户结束判定、识别、模型生成、合成、播放缓存及网络传输。替换媒体传输只能直接影响其中的传输和媒体处理部分。

本地 `LocalProvider` 的 `pendingExternalSpeech` 路径会累积 1.92 秒音频量后开始播放。合成结束时，短输出可提前释放。该阈值表达音频时长，实际等待取决于合成速度。仅更换 LiveKit 无法消除这项策略。[源码](../../packages/dsh-call/dsh/local-provider.js)

当前 DSH 规定：插话停止当前播报，清除待合成与待播放内容；后台任务继续执行；已打断播报不自动恢复。LiveKit Agents 支持误打断后恢复播报。迁移时须显式映射这些行为，并验证迟到音频、任务完成和新一轮发言的竞争关系。[DSH 系统架构](../../docs/Knowledge/architecture/system-architecture.md)、[LiveKit 打断说明](https://docs.livekit.io/agents/logic/turns/)

LiveKit 自适应打断模型用于识别真实插话与简短附和。当前官方说明要求 LiveKit Cloud 项目凭据；自托管 Agent 使用该功能也有额度条件。该增强功能不能直接作为完全离线方案的已具备能力。[自适应打断说明](https://docs.livekit.io/agents/logic/turns/adaptive-interruption-handling/)

## 建议的接入边界

目标明确包含远程浏览器和多端实时通话时，建议把 LiveKit 作为媒体传输组件。保留 Call 的语音线路、打断及任务交付规则，保留 Assistant 和 DSH 的身份、记忆及执行职责。

```text
浏览器 / 手机
      ↕ LiveKit SDK
LiveKit 媒体服务
      ↕ 音频轨道
Host 媒体适配器 → Call → 豆包 / 本地语音
                   ↕
             Assistant 主会话
                   ↕
             DSH 工具与业务插件
```

接入必须完成这些边界：

1. Remote 按设备授权签发有限权限、短有效期的房间凭据，并在撤销时终止媒体连接。
2. Host 媒体适配器完成音频格式转换、缓冲清除、断线清理和真实播放状态回传。
3. Call 继续管理麦克风所有权、唯一播报通道、后台任务关联和结果交付。
4. 验证音频中断不会重复执行任务，旧连接和迟到音频无法影响新通话。
5. 在相同设备、模型和网络条件下，测量首音频延迟、插话停止时间、断线恢复及长通话资源占用。

Pipecat 官方已提供 `LiveKitTransport`，支持自托管及云端 LiveKit。可根据现有进程边界选择适配位置；采用 LiveKit 媒体服务无需同时迁移全部 Agents 编排。[Pipecat 官方说明](https://docs.pipecat.ai/api-reference/server/services/transport/livekit)

当前单机桌面语音继续使用原生音频。引入 LiveKit 的主要价值在远程浏览器、多终端和媒体服务维护。实际延迟、音质和稳定性收益尚无本项目对照测试证据。

## 学习审计

本轮确认的 DSH 媒体边界已有源码和正式文档。新增信息属于第三方能力与接入评估。没有形成已验证的新故障根因或已采纳的产品决策，因此仅保留本调研，不改写正式架构与全局工程经验。
