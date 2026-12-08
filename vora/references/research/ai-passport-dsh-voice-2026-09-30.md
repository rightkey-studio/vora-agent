# AI Passport 接入 DSH 的开发与能力边界调研

调研日期：2026-09-30（Asia/Shanghai）。范围：公开上游源码、文档及本机 DSH 工作区只读核查；没有开发固件、连接语音云服务、启动隧道或烧录设备。

当前开发方向已收敛为按住录音、松开提交、展示文字消息的独立终端，见[极简语音消息终端方案](ai-passport-push-to-talk-v1-2026-09-30.md)。本文保留硬件、工具链、烧录和实时语音路线的调研依据；实际首版范围与建议以新方案为准。

## 结论

**可行：AI Passport 可以作为通过 Wi-Fi 连接 DSH Host 的随身语音终端。** 设备承担录音、播放、按键与状态显示，DSH Call 继续承担语音模型接入，Assistant Main 继续承担记忆与业务执行。

这项判断是源码与接口层面的可行性分析，不是已完成的设备联网或音频实测。第一版建议实现按键开启会话、流式收发、轮流说话、按键打断、掉线恢复。边播边听并随时语音打断，需要额外验证回声消除。

需要区分两个 FoloToy 官方仓库：

| 路线 | 上游现状 | SDK | 对本次目标的意义 |
| --- | --- | --- | --- |
| `FoloToy/ai-passport` | 最小硬件测试基线，Wi-Fi demo 只扫描 | ESP-IDF **5.5.3** | 适合从头做真正精简的 PCM 终端，需要补联网、认证和设备协议 |
| `FoloToy/folo-ai-passport-xiaozhi` | 已有该板卡适配、配网、WebSocket/Opus、对话状态与 OTA | ESP-IDF **至少 6.0.1，推荐 6.1**；不支持 5.x | 适合复用联网与音频流水线；DSH 侧需要兼容小智协议，固件仍须裁剪与调整 |

基础库不能直接当成一个已经联网的 AI 助手；小智固件也不能只填 DSH 网页地址就自动接入。小智默认服务、OTA 地址、协议、鉴权与 DSH 当前入口不同。

来源：[基础库说明](https://github.com/FoloToy/ai-passport/blob/main/docs/README.zh_CN.md)、[官方小智分支说明](https://github.com/FoloToy/folo-ai-passport-xiaozhi)、[小智板卡配置](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/boards/folotoy/ai-passport/config.json)。

## 硬件能做什么

| 能力 | 已公开的硬件或源码事实 | 实际边界 |
| --- | --- | --- |
| 运算与存储 | ESP32-C3，8 MB Flash，无 PSRAM | 适合轻量客户端；不适合把现有 DSH Agent、桌面 ONNX 唤醒模型或大语言模型搬到设备上 |
| 音频 | 内置麦克风、扬声器，ES8311，I2S0 TX/RX | 可以采集与播放 PCM；全双工 I2S 不等于已经实现声学回声消除 |
| Wi-Fi | 2.4 GHz 802.11 b/g/n | 可自主访问可达的 DSH 网关；外出需要可用 Wi-Fi 或 2.4 GHz 手机热点；公开规格没有蜂窝联网能力 |
| 蓝牙 | Bluetooth LE | 可用于配网或自定义控制；不能按蓝牙经典耳机或 A2DP/HFP 设备使用 |
| 显示与输入 | ST7789P3，240×320；上、下、确定三键 | 适合状态、短字幕、电量与音量；没有公开触摸输入契约 |
| 电池 | 520 mAh，CW2017 电量计，USB-C 5 V 充电 | 连续 Wi-Fi 语音续航、温升及电量准确度需要真机测量，不能从容量直接承诺使用时长 |
| USB | ESP32-C3 原生 USB Serial/JTAG | 当前用途是串口日志与固件烧录；当前固件没有 U 盘拖拽安装或 USB 声卡接口 |
| NFC | 被动 NTAG213，支持 NDEF | 不能据此推断 MCU 能读取 NFC，也不能自动作为设备认证凭据 |
| 持久化与升级 | 基础库有 NVS；可自定义分区 | 基础库默认无 OTA 槽；小智路线已有双 OTA 槽与资源分区，二者不能混用烧录地址 |

来源：[产品规格](https://github.com/FoloToy/ai-passport/blob/main/docs/hardware-design/specifications.zh_CN.md)、[硬件指南](https://github.com/FoloToy/ai-passport/blob/main/docs/hardware-design/AI_HARDWARE_DEVELOPMENT_GUIDE.zh_CN.md)、[音频 API](https://github.com/FoloToy/ai-passport/blob/main/components/bsp/include/bsp_audio.h)。

仓库公开内容以固件、BSP、工程文档与应用案例为主，许可证为 MIT。本次文件清单未发现完整原理图、PCB/Gerber、BOM 或外壳 CAD 生产资料，因此不把它描述为已完整公开硬件制造资料的项目。

## 开发前需要准备

### 设备与网络

- 确认实物型号、硬件版本及当前固件，核对它是否符合公开的 ESP32-C3/ES8311 板卡映射。
- 一条支持数据传输的 USB-C 线，设备开机并有稳定电源。正常 USB Serial/JTAG 烧录不需要另买通用串口下载器。
- 一组可用的 2.4 GHz Wi-Fi；设备必须能访问网关。设备中的 `127.0.0.1` 指向设备本身，不能用来访问 Mac 上的 DSH。
- DSH Host 开机并持续运行，已有 Assistant Main 与 DSH Call 配置可用。云端语音仍使用 Host 现有凭据与计费方式。
- 跨公网时需要稳定的 WSS 入口、有效证书与每设备独立的可撤销凭据；可评估复用 `dsh-remote` 的稳定域名/隧道入口，但必须新增设备媒体通道。

### Mac 开发环境

基础库路线需要 Git、Xcode Command Line Tools、Python、CMake、Ninja，以及 ESP-IDF 5.5.3 的 ESP32-C3 工具链。ccache 可加速重复编译；其它 USB 工具依照实际 SDK 安装流程准备。小智路线应独立使用 IDF 6.x，不覆盖基础库的 5.5.3 环境。

基础库要求 AI 开发前检查并准备五个项目技能：`passport-develop`、`passport-setup`、`passport-build`、`passport-device-test`、`passport-debug`；维护源已随仓库提供。本次是调研，没有安装全局技能或工具链。

本机只读探测结果：

- macOS arm64；Git、Clang、系统 Python、Homebrew 可见。
- 当前 PATH 中没有 `idf.py`、CMake、Ninja、esptool，`IDF_PATH` 未激活；`~/esp/` 与 `~/.espressif/` 常见路径中未发现环境。此结果不是整台磁盘的穷尽搜索。
- `/dev/cu.*` 中未发现疑似 ESP USB 串口；没有打开串口或操作实物。

基础库源码已下载到 `~/github/ai-passport`，保持干净 `main`。开始应用开发时从 `main` 创建 `feature/*` 分支。BSP 可复用，应用状态/任务放在 `main`；按上游要求重新设计应用界面。

来源：[环境准备](https://github.com/FoloToy/ai-passport/blob/main/docs/development/engineering/environment-setup.zh_CN.md)、[基础库 AGENTS](https://github.com/FoloToy/ai-passport/blob/main/AGENTS.md)。

## 开发完成后怎样装到设备

安装形态是**烧录固件到 Flash**。普通 C/C++、Python、JS 源码或桌面安装包不能直接拷贝到当前设备运行；基础库默认同时只有一份应用固件。

### 基础库：编译成完整固件，再经 USB 烧录

以下为准备环境后采用的操作示例，本轮没有执行；实际端口必须现场发现。

```sh
# 在基础库 checkout 中，先激活实际安装的 ESP-IDF 5.5.3
source /path/to/esp-idf-v5.5.3/export.sh
idf.py --version

# 静态/主机检查与隔离固件构建；不会刷机
./tools/validate.sh --static
./tools/validate.sh --firmware

# 得到经过布局校验的 build/FoloToy-AI-Passport-full.bin
# 在确认安装该产物后，用实际端口替换 PORT
python -m esptool --chip esp32c3 -p PORT -b 460800 \
  write-flash 0x0 build/FoloToy-AI-Passport-full.bin

# 烧录后用串口监视器观察启动日志；崩溃解码使用同次构建的 ELF
```

注意：ESP-IDF monitor 的崩溃符号解析必须使用与所烧固件匹配的 ELF；`validate.sh` 已在 `build/firmware/<full-bin-sha256>/` 保存归档，不应拿另一轮增量构建的 ELF 解码崩溃。隔离验证不会准备普通根目录构建的全部 monitor 状态；应显式选择匹配的 ELF，或仅用通用串口监视器读取原始日志。

完整镜像从 `0x0` 写入，包括 bootloader、分区表和应用。**不能把应用单镜像 `FoloToy-AI-Passport.bin` 写到 `0x0`**；基础库默认 app 起点是 `0x10000`，自定义分区后以实际构建数据为准。

合并镜像的空隙填充可能重置 NVS 设置、Wi-Fi 凭据或记录。需要保留数据时，先采用原应用支持的导出方式，再根据兼容分区布局选择分段 `idf.py flash`。不把全片擦除当成常规步骤，也不假定能自动回到原厂固件。官方资料不要求先备份原固件，但需要恢复原厂体验时仍须提前找到对应版本的可信完整固件。

官方站点导航提供[网页刷机工具](https://ai-passport.folotoy.cn/tools/web-flasher/)。本轮确认了导航入口，但工具页抓取超时，未核实其自定义本地文件选择、浏览器兼容性或连接步骤；因此交付刷机流程以仓库明确提供的 esptool 路径为依据。

来源：[固件布局与数据政策](https://github.com/FoloToy/ai-passport/blob/main/docs/development/engineering/firmware-layout.zh_CN.md)、[构建与验证](https://github.com/FoloToy/ai-passport/blob/main/docs/development/engineering/build-and-test.zh_CN.md)、[esptool 命令](https://docs.espressif.com/projects/esptool/en/latest/esp32c3/esptool/basic-commands.html)。

### 小智路线

在它自己的 IDF 6.x 环境中执行：

```sh
python scripts/build.py folotoy/ai-passport --name ai-passport --language zh-CN
```

产物为 `build/merged-binary.bin`，完整刷新同样从 `0x0` 写入。其分区是 NVS、otadata、PHY、两个 OTA app 和资源分区，不能沿用基础库的 app 偏移。已有 OTA 实现不意味着 DSH 已能发布升级；需要专门的设备配置/升级服务、版本兼容策略及认证。

## DSH 当前有哪些可复用能力，缺少什么

以下是本机工作区源码事实，不代表已经部署的 Host 状态：

| 当前能力 | 代码证据 | 接入影响 |
| --- | --- | --- |
| 云端语音、通话生命周期与 MainBridge | `packages/dsh-call/dsh/call.js`、`duplex-provider.js` | 可复用人格、Main 主会话、业务工具准入和结果交付 |
| 本地网页控制 | `index.js:127` 的 `authority: 'loopback'`，`voice-remote.js` | `VoiceRemote` 是遥控本机 Host 音频，不是远程麦克风协议 |
| 音频 WebSocket | `audio-relay.js:4` 的 `/api/dsh-call/audio` | 只接受 loopback、规定的本机 Host 与同源 Origin；设备不能直接访问 |
| 上行 PCM | `audio-relay.js:39`、`duplex-provider.js:236` | 每帧 640 字节，16 kHz、单声道 PCM16 LE；20 ms 实时节拍 |
| 下行音频 | `duplex-config.js:5`、`native-audio.js:345` | 当前输出是 24 kHz float32 LE，包装在 Provider 事件中；不能原样送设备 I2S |
| 远程 Web 网关 | `dsh-remote/dsh/remote-channel.js:10`、`remote-policy.js` | WebSocket 与 RPC 是固定允许列表，未开放 Call 媒体与控制；只把域名指向现有网页入口不能完成接入 |
| 唯一通话 | `call.js:31` | 当前只允许一通活动 Call；本机自动待机也可能占有通话，需要明确本机与设备间的媒体所有权切换 |
| 工具与字幕处理 | `voice-client.js` 的 `packet()`、`call.js` 的 `events()` | 只转发 PCM 会漏掉工具调用、字幕归档、活动状态、心跳和任务播报；这些逻辑必须由 Host 适配器继续处理 |
| 原生问题卡片 | `local-voice.js:19`、`voice-client.js:207` | 现有语音回答依赖活跃的原生卡片桥；没有浏览器卡片时应提示转到 DSH 页面，不能假定硬件端能提交问题或审批 |

这些文件可在本机 [Call 入口](../../packages/dsh-call/dsh/index.js)、音频围栏（当时的 `packages/dsh-call/dsh/audio-relay.js`，已删除）、Remote 通道（当时的 `packages/dsh-remote/dsh/remote-channel.js`，已删除） 核查。

## 推荐架构与两条实施路线

```mermaid
flowchart LR
    Device["AI Passport：麦克风、扬声器、按键"] <-->|"2.4 GHz Wi-Fi / WSS"| Gateway["拟新增：设备认证与音频入口"]
    Gateway <-->|"媒体适配与通话所有权"| Call["现有 DSH Call"]
    Call <-->|"实时音频"| Voice["现有语音模型"]
    Call <-->|"MainBridge / 原生 Inbox"| Main["Assistant Main"]
    Main --> Plugins["现有业务插件与长期记忆策略"]
```

网关是拟开发能力；当前没有这个设备入口。DSH 保持唯一 Runtime，设备只保存 Wi-Fi、网关地址、设备凭据与本地偏好，不创建另一套 Agent、业务账本或长期记忆。云端语音 Key 和 Call ownerToken 保留在 Host。

**路线 A：基础库上的极简 PCM 客户端，适合作为默认第一版。** 固件实现 Wi-Fi STA/NVS、WSS、16 kHz PCM16 录音与播放、小缓冲、按键和状态机。Host 增加设备认证及 Media 适配接口，复用 VoiceClient/CallController/MainBridge。认证/入口可以由 Remote 承担，音频生命周期归 Call；跨插件连接通过显式服务契约，不能直接 import 另一个插件源码。包的最终拆分在实现时决定。

**路线 B：复用官方小智固件。** 保留配网、Opus、音频任务与 UI 骨架，调整入口配置并裁掉不需要的能力。Host 增加小智协议适配层：`hello`、`listen`、`abort`、STT/TTS 状态和 Opus 双向编解码；不能仅在 Remote 允许列表里加一个路径。

小智源码从 NVS 的 `websocket` namespace 读取 `url`、`token`、`version`，支持 `Authorization: Bearer ...`；`ota.cc` 会把配置服务返回的 `websocket` 对象写入 NVS。默认 `CONFIG_OTA_URL` 指向官方服务。要让设备可靠访问自己的 DSH，必须控制配置来源，避免启动配置或自动更新把目标服务改回默认地址。网关须验证设备凭据，MAC 地址和 Client-Id 只作为标识。

小智通常传 60 ms Opus 帧，DSH 接受 20 ms PCM：Host 解码后拆成三帧按实际 PCM 时钟发送，不能每 60 ms 无节制突发。下行由 Host 将 24 kHz float32 转为 16 kHz PCM，再按选择的路线发送 PCM 或编码 Opus；小智 `hello` 回应明确协商 16 kHz 输出。

来源：[小智 WebSocket 协议](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/docs/websocket.md)、[实际连接代码](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/protocols/websocket_protocol.cc)、[配置获取代码](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/ota.cc)。

## 影响体验的关键边界

### 统一采样率与流式内存

该板卡收发共用 I2S 的 MCLK/BCLK/WS，不能把“录音 16 kHz、播放 24 kHz”当成当前 BSP 的独立双时钟配置。第一版建议设备收发均为 16 kHz、PCM16；重采样和 float32 转 PCM16 放在 Host。官方小智板卡配置也明确使用输入/输出均 16 kHz，以减少无 PSRAM 条件下的临时分配。

未压缩 PCM16 单声道 16 kHz 的单向载荷为 **32,000 B/s（256 kbit/s）**；双向约 512 kbit/s，不含网络封装。Wi-Fi 的标称速率不是主要限制，持续稳定的节拍、内存与功耗才是。设备 100–300 ms 播放缓冲只需约 3.2–9.6 KB；这些是设计起点，不是已测量的最佳参数。

不要把 Mac 上的 120 秒播放缓冲复制到 C3；16 kHz PCM16 的 120 秒已约 3.84 MB。Host 负责有上限的待播缓冲与节拍，下发长度受设备可用容量控制。设备回报已消费的播放序号与实际清空状态；上游生成结束不等于设备已经播完。打断要让 Host 与设备同时撤销旧回复，正常回复不可靠随意丢帧限流。

WSS/TLS、Wi-Fi、LVGL、I2S DMA、任务栈、JSON 和可选 Opus 需共享内部 RAM。只更新短状态/字幕，配网结束后释放不用的 BLE；验证剩余堆、最大连续块、栈水位与长时启停。控制消息及 WebSocket 分片接收也须有界，不能缓存完整长音频或庞大 DSH 状态快照。

来源：[网络音频与内存经验](https://github.com/FoloToy/ai-passport/blob/main/docs/reference/phoenixzhc/network-audio-streaming-and-memory.zh_CN.md)、[官方小智音频配置](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/boards/folotoy/ai-passport/config.h)、[ESP-IDF I2S 文档](https://docs.espressif.com/projects/esp-idf/en/v5.5.3/esp32c3/api-reference/peripherals/i2s.html)。

### 回声消除、唤醒与连续对话

基础库没有 AEC，也没有现成离线唤醒。小智的 AI Passport 变体显式关闭 `USE_ESP_WAKE_WORD`；其 AFE/AEC 配置要求其它受支持芯片及 PSRAM，当前 C3 走 LiteAudioEngine/raw mono PCM。不能把小智通用 README 的自动唤醒和全双工能力视为该板卡的交付保证。

现有 DSH NativeAudio 的 AEC3 使用 Mac 实际音频渲染参考，不能直接消除远端设备的扬声器回声。Host 侧 AEC 需要设备播放参考、实际消费时刻/序号和延迟估计，Wi-Fi 抖动使其不同于本机双回调路径；另一个方向是在设备上评估轻量 AEC，但必须测 CPU/RAM 与真人打断效果。

第一版用按键开启会话，播放时暂停麦克风上行并正确通知 Provider 输入 mute/unmute，回到聆听时恢复；用实体按键立即停止播放并打断模型。这能提供流式轮流对话，但不宣称已经支持自然抢话。后续再独立验收：持续双向音频、说话时打断、远场、扬声器自触发及可选唤醒。

来源：[小智音频架构](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/audio/README.md)、[AEC 配置条件](https://github.com/FoloToy/folo-ai-passport-xiaozhi/blob/main/main/Kconfig.projbuild)。

## 第一版建议交互及验收顺序

屏幕显示连接状态、聆听/处理/播放、短字幕、电量与音量。OK 开始会话；播放中 OK 打断并回聆听；长按结束。上下键调音量，设置页提供重新配网与撤销设备配对。待机默认不上传背景录音；是否继续向本地 Host 流送用于后续唤醒，必须另行定义。

1. **环境与板卡基线**：确认 IDF 版本及依赖，生成并校验完整固件；确认屏幕、按键、麦克风、扬声器和 USB 日志。初次联网前先证明录音/回放的格式正确。
2. **设备到网关**：验证 2.4 GHz 配网、重启保存、WSS 证书、错误凭据拒绝、吊销、心跳和断网恢复。先在本机用协议模拟器验证 Host，再连接实物；模拟器不能替代真机。
3. **音频传输**：测试 20 ms 上行节拍、超时与过期帧丢弃、长回复缓冲、网络抖动、断开后旧帧清理、实际播放完成。度量句尾→最终 ASR、句尾→首帧回复与实际可听播放的时间。
4. **复用 DSH**：实际语音提交一个无副作用的任务，核对它进入既有 Main Inbox；保留真实工具回执、结果播报与任务记录。检查重复包不会重复执行，挂断后任务继续，问题卡片/审批仍走现有边界。
5. **所有权与长时稳定**：本机待机与设备接入互斥、明确切换，不自动抢占正在对话的 Call；测试 Host 重启、主会话重置、长时间启停、内存回收、电池及弱信号。
6. **增强体验**：公网与热点、可选 OTA、Opus 优化、唤醒、AEC/自然抢话各自验收，不能把基础会话成功当作全部增强能力通过。

## 本轮完成与未验证

- 已核对基础库、官方小智固件、板卡音频/配网/升级源码及 DSH 当前权限和媒体路径；已整理开发准备、安装方式与实施边界。
- 基础库快照：`0b9e4c81ee4421c0bac39ca3561d65a8285acd4a`，本机干净 `main`。
- 小智快照：`72da544d1b51678f5d88967adc299b3aec956946`，临时只读调研副本，不作为活动开发目录。
- DSH 基础提交：`eff0ddc2bbfc4db0fc72ab0ad20172e79976ec84`；工作区有原有未提交修改，报告依据当前文件，不等同于该提交或生产 Host。本轮只新增本报告，没有改业务代码。
- 学习审计：本轮形成的是项目调研与设计建议，没有新增实机验证的通用根因或操作经验，不另写正式架构、知识库或全局记忆。

```text
Build: NOT RUN
Host tests: NOT RUN
Device tests: NOT RUN
Unverified: 实物版本与当前固件、实际 USB 连接、Wi-Fi/TLS 与公网可达性、
            实时音频质量/延迟、内存与续航、回声消除、原生问题/审批接入、OTA。
```

建议默认采用路线 A：先交付一个可刷的精简固件和 Host 媒体入口，完成局域网流式轮流对话；若优先希望复用已有配网/Opus/OTA，再采用路线 B，并保留同一 DSH Call/Main 边界。
