# Eva Android 本地语音与角色连接

更新：2026-10-13。本文记录当前源码契约。公网媒体转发、真机音频质量和正式发行分别记录验收范围。

官方中转入口为 `https://eva.bananai.work`。公网 HTTPS、签名配对、WSS 指令、重连及撤销已通过协议测试。公网 TURN 的 UDP 和 TCP 两条路径已验证 relay/relay 双向音频。协议测试使用独立 Host 身份。Android 公网真实服务验收见文末，分别记录所用媒体路径和设备范围。

## 职责与数据流

```text
Android 原生麦克风 → WebRTC → Node 媒体进程 → Call MobileAudio → 原有语音 Provider
                                                |
                                       Host VoiceClient 工具事件
                                                |
                                    MainBridge → DSH Main 原生队列
                                                |
Android 字幕与任务状态 ← 签名 WSS 回执 ← Call 状态和任务收据

Eva 已选角色 → 清单与 SHA-256 → WebRTC 数据通道 → Android 私有缓存
                                                    |
                                     原有 Eva 渲染器 / WebView
                                                    ↑
                                     Android 实际播放采样电平
```

Remote 通过 Cordis `callMobile` 窄服务访问 Call。Remote 生成授权上下文并提供持续有效性检查。Call 持有通话和 Provider。Assistant 的 `resolveExisting()` 提供现有 Main。手机不能传入 Provider 工具事件、Call ownerToken、任意 RPC 路径或其他 Session。

手机点击开始对话后，Android 请求麦克风权限、音频焦点和前台服务。Call 从桌面离线聆听状态交接音频所有权。正在进行的通话由共享 `CallController` 保护。任务继续经过现有 `MainBridge`、持久任务身份、DSH 原生队列与审批约束。

## 签名操作

所有操作使用 `eva-command+jws`。Host 验证授权版本、连接世代、递增序号、请求身份及期限。响应使用 `eva-reply+jws`，绑定相同请求与连接世代。

| 操作 | 输入 | 结果与约束 |
| --- | --- | --- |
| `companion/connect` | WebRTC offer SDP | answer、Main 绑定和当前角色清单；替换本设备旧媒体连接 |
| `companion/state` | 空对象 | 当前语音状态、字幕及有界任务状态 |
| `companion/renew` | 新 offer SDP、当前 `mainGeneration` | 更新服务签发的 TURN 凭据并重新协商，保留当前 Call |
| `voice/start` | 新 offer SDP、当前 `mainGeneration` | 建立原生上行音频并使用已有 Call Provider |
| `voice/interrupt` | 当前 `mainGeneration` | 复用 Call 打断及播放清理 |
| `voice/stop` | 当前 `mainGeneration` | 结束本设备通话；已提交任务继续留在 Main |

`mainGeneration` 包含 Assistant generation 与 Main resetSeq。执行服务在异步边界再次检查授权。Main 改变后，旧连接不能继续提交操作。续租与业务发送共用串行调度，心跳独立发送和处理。连接丢失不会自动重放修改操作，也不会自动打开麦克风。

手机状态仅包含通话阶段、注意力、音量、连接状态、字幕及最近两项任务。字幕最多 2000 个 UTF-16 单元，每项任务请求最多 120、结果最多 600。完整结果保留在 Call 和 Main。桌面麦克风校准及设备设置不进入移动回执。开启通话响应仅附带阶段与错误，保证连同 SDP 的签名消息符合中转容量限制。

Android 使用 `select` 在接收回执和调度计时之间选择。计时不会取消已经消费消息的接收操作，避免手机丢失已到达的签名回执。

## 音频与角色

Host 的独立 Node 媒体进程使用 `@roamhq/wrtc` 0.10.0。Electron Host 只通过私有 IPC 传递 SDP、PCM 和受限资源块。插件不会在 Electron 内加载这个原生模块。媒体进程退出后，Call 清理本设备通话，DSH 主会话继续运行。

普通 Node Host 复用当前 Node 可执行文件。Electron Host 默认查找 PATH 中的 `node`，也可用 Host 环境变量 `DSH_CALL_MEDIA_NODE` 指定独立 Node 的绝对路径。该变量必须来自应用启动环境，官方加载器拒绝在 `.dsh/.env` 设置它。本机官方附带 Node 的 macOS 签名限制会拒绝第三方原生模块，需验证所选独立 Node 实际能加载 `wrtc.node`。手机不能设置这个路径。缺少可执行文件时拒绝媒体连接。协商最多八秒；IPC 有界。Host 不再提供音频帧超过 1.5 秒时，媒体进程退出。

Android 使用 `io.github.webrtc-sdk:android` 150.7871.01。Android 和 Remote 分别通过已签名的 `media` 请求取得所属授权的 ICE 配置。服务未配置 TURN 时使用直接连接；配置 TURN 后支持 UDP 和 TCP 转发。客户端在凭据寿命中点更新配置并进行 ICE restart，保留当前 Call。手机传入的消息不能指定 Host 使用任意 TURN 服务。

私有服务使用 coturn，并签发默认十分钟的短期凭据。撤销后拒绝签发新凭据，现有 DSH 媒体随授权失效关闭。已签发的 TURN 凭据在剩余寿命内仍可能分配转发资源，其有效性不授予 DSH 访问权限。公网端口、防火墙与跨运营商连接在部署后验收。

Host 将 WebRTC 音频转换成 Call 所需的 16 kHz、单声道、16-bit、20 ms PCM。输出复用 Provider 的 24 kHz float32 PCM，转换为 WebRTC 音频。播放队列保持有界。Android 通过实际播放采样回调取得电平。静音、断线及电平过期时嘴型归零。

Eva 导出当前内置角色及配置。清单列出文件大小与 SHA-256。数据通道只读取这份清单中的文件，每次最多 32 KiB。手机校验路径、大小、总容量和文件哈希。当前同步 `sprites/eva` 下的动作、方向和过渡图集。APK 随包提供这些图集，只有大小与已签名清单的 SHA-256 完全一致时才复用；不同版本通过数据通道下载。资源同步后使用插件原有渲染器；可执行脚本随 APK 构建，角色下载只接受数据文件。

角色 WebView 使用应用内部 HTTPS origin。请求由原生代码映射到应用资源和已校验缓存。WebView 关闭文件访问、内容访问和外部导航。页面没有原生凭据或命令桥。CSP 允许渲染器生成的本地 blob 图片。APK 使用同源 Canvas 2D 精灵播放器的移动构建。CSP 仅允许同源脚本。

## 清理与验收

Host 每个媒体周期检查授权。Remote 断线、授权过期、撤销或插件卸载会关闭数据通道与音频。Android 清理麦克风、播放、音频焦点、前台服务和角色缓存。重新连接后恢复角色，用户点击开始对话后重新开启麦克风。

`scripts/check-call-mobile.mjs` 检查 PCM 格式、播放上限、媒体进程退出与授权失效、操作白名单、原生 Inbox 去重、Main 改变和清理。私有中转的 `test/socket-integration.mjs` 检查签名命令、重放及伪造 Host 回执。

Android 的 `VoiceFlowTest` 使用真实 TLS/WSS、WebRTC、WebView、Call 和独立 DSH Main。测试 Provider 生成确定的转写、工具事件和音频，便于检查链路。该用例的隔离 Main 没有配置真实模型，测试任务进入原生队列后产生模型错误，手机收到对应任务状态。该用例验证任务投递、失败回传、断线恢复及撤销清理。

## 真实服务验收

2026-10-13，`LiveVoiceFlowTest` 在 Android 36 模拟器完成真实 Call 和 Main 模型联调。隔离 Main 使用现有账号及 `deepseek-account / deepseek-flash`，推理强度为 `off`。本次核对了用户 Main 的实际模型选择，二者一致。用户 Main 的数据和配置保持原状。

```text
合成中文语音 → 模拟器虚拟麦克风 → Android 原生采集 → WebRTC
                                                        |
Call 真实识别 → dsh_request → DSH Main 计算、写入、读回文件
                                                        |
手机实际播放 ← Call 真实合成 ← dsh_call_result 结果回执
```

测试要求主会话计算 `137 × 29`、创建文件并读取文件。DSH 记录确认执行了 `bash`、`write`、`read` 和 `dsh_call_result`。手机收到完成状态和 `3973`，实际播放结果音频，并在服务输出结束及播放安静后停止通话。

真实用例需要预览脚本的 `--live` 和仪器测试参数 `live=true`。普通回归保留确定的输入。`ReceiveFrameTest` 延迟消息接收的恢复调度，验证签名回执不会因计时而丢失。操作步骤见 [Android README](../../apps/eva-android/README.md)。

测试使用模拟器官方音频注入接口输入合成语音。物理手机的麦克风、扬声器、回声、后台策略及自然对话质量需要分别验收。中转服务运行在本机；现有 Call 服务和主会话模型仍需要连接其提供方。


## 公网真实服务验收

2026-10-13，Android 36 模拟器通过 `eva.bananai.work` 完成 `LiveVoiceFlowTest`，耗时 147.884 秒。本次使用用户实际 Desktop Profile、现有 Assistant Main、现有 Call 服务及 Main 模型。主会话保留了本轮测试请求与文件。

1. DSH 正式配对入口签发一次性链接。安卓二维码库完成编码、解码，并通过公网 HTTPS/WSS 完成配对。
2. 临时强制公网 TURN TCP，检查手机和 Host 的实际候选均为 relay。角色使用签名清单校验随包资源。
3. 模拟器虚拟麦克风输入合成中文语音。Android 原生音频经 WebRTC 到达真实 Call 识别服务。
4. 现有 Main 新建 `手机公网验证2号点.txt`，写入 `137 x 29 = 3973`，随后读取并核对。
5. 安卓收到完成状态和结果文字，实际播放 Call 返回的结果音频；检查输出结束及播放安静后停止通话。
6. 强制关闭 Host WSS 后，安卓自动恢复连接并取得新的连接世代。电脑撤销设备后，安卓进入撤销状态，重新连接被拒绝。

测试控制接口只监听本机回环地址，使用独立随机认证令牌。ADB 仅转发测试控制端口；产品认证、信令和媒体均经过公网服务。测试 APK 的控制接口不进入可安装应用包。验收结束后已撤销测试授权，关闭专用进程，并恢复正常直连与 TURN UDP/TCP 策略。

本次未连接物理手机。摄像头光学扫描、实体麦克风与扬声器、声学回声、蜂窝网络切换和后台策略仍需实机验收。本次安卓完整语音流程使用 TURN TCP；公网 TURN UDP 的证据来自独立协议及双向音频测试。

## 安卓界面验收

历史记录（采用旧角色的版本）：2026-10-14，Android 36 模拟器通过新版界面的四项本机回归。验收包含未配对时随包 Haru 的有效画布、配对后电脑角色渲染、播放采样驱动嘴型、真实隔离 Main 接收任务、停止与重新开始、断线重连及撤销后清理。语音 Provider 使用确定的测试输入。手机界面与官网统一为暖白、绿色按钮及真实 Live2D。

验收增加了渲染画布尺寸检查。仅有渲染帧数曾掩盖 WebView 零高度问题。创建 WebView 时明确设置 `MATCH_PARENT` 后，尺寸检查与模拟器截图均确认角色可见。详细界面行为见 [Android README](../../apps/eva-android/README.md#手机界面)。本次 UI 验收没有重复调用公网真实模型；公网真实语音链路的记录见上一节。
