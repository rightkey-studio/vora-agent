# Eva Android

原生 Kotlin / Compose 应用。当前源码包含扫码配对、设备密钥、加密记录、WSS、原生 WebRTC 音频、Eva 角色渲染、主会话委托、断线重连及双向撤销。完整任务边界见[开发计划](../../docs/dsh-plugin/eva-mobile-delivery-plan.md)。

## 公网安装包

公网入口为 `https://eva.bananai.work`。在仓库根目录构建：

```sh
apps/eva-android/gradlew -p apps/eva-android \
  -PevaOrigin=https://eva.bananai.work \
  assembleDebug assembleDebugAndroidTest lintDebug
```

构建公网包时不设置 `evaDevelopmentCa`。应用只信任系统证书，拒绝明文流量，并只接受编译时指定的配对 origin。标准角色资源随 APK 提供，复用前核对 DSH 签发清单中的大小与 SHA-256。

`app/build/outputs/apk/debug/app-debug.apk` 是可安装的 debug 签名测试包，支持 Android 8 及以上。它使用应用内扫码。正式 release 分发需要发行签名密钥及对应 App Links 配置。

电脑的 Remote 服务地址填写公网入口。点击“连接手机”显示一次性二维码。安卓打开扫码页面，授权摄像头，扫描电脑二维码；角色连接后点击开始对话并授权麦克风。

## 手机界面

首页使用暖白背景、绿色语音按钮和EVA 像素精灵。连接状态位于顶栏。文字与任务、连接与设置分别使用底部面板。界面根据实际语音阶段和播放采样显示聆听、思考及播报状态。

未配对时显示随包 EVA 精灵。配对完成后同步电脑当前选择的角色。解除或撤销配对时清除下载缓存，并恢复随包角色。麦克风仍需用户点击开始；重连成功不会自动启动麦克风。权限拒绝会显示恢复操作。

`CharacterView` 明确使用 `MATCH_PARENT` 原生尺寸。网页角色使用视口尺寸和半身裁剪。渲染随 Activity 生命周期暂停及恢复。`PresentationTest` 验证离线渲染、有效画布尺寸和连接状态；`VoiceFlowTest` 同时检查连接角色的画布尺寸。

## 本地三端联调

无需公网域名或云服务器。开发电脑同时运行官方 DSH Desktop 隔离配置和 HTTPS 中转测试服务。Android 模拟器通过端口反向连接访问电脑上的 localhost。

```text
正式 Desktop 隔离配置 :19391
          |
      Remote 出站 WSS
          |
本机中转 HTTPS/WSS :18943
          |
    adb 端口反向连接
          |
    Android 36 模拟器
```

依赖：官方 Desktop DSH `0.2.0-rc.2`、Node `26.9.0`、JDK 21、Android SDK 36、Gradle Wrapper 8.14.3，以及独立私有 `eva-connect` 项目。私有服务源码不随公开插件分发。Electron Host 的媒体进程需要独立 Node；默认使用 PATH 中的 `node`，可设置 `DSH_CALL_MEDIA_NODE` 为独立 Node 的绝对路径。

1. 在项目 `output/eva-mobile/tls/` 生成开发证书。SAN 必须包含 `localhost`。私钥仅允许当前用户读取。
2. 启动 `scripts/preview-eva-mobile.mjs`。此脚本使用独立 DSH Main 和确定的测试语音 Provider。只检查配对时可使用 `scripts/preview-remote-desktop.mjs` 并限定测试类为 `PairingFlowTest`。设置 `EVA_ORIGIN=https://localhost:18943`，并用 `NODE_EXTRA_CA_CERTS` 指向开发证书。通过官方应用的 `ELECTRON_RUN_AS_NODE=1` 入口运行脚本，参数为官方 `.app` 的绝对路径。
3. 在私有项目运行 `scripts/android-fixture.mjs`。设置 `HOST_SOURCE_ROOT` 为公开项目绝对路径。该服务只监听回环地址，使用临时数据库，进程退出后丢弃数据。
4. 启动专用测试模拟器。使用 `adb -s <serial> reverse tcp:18943 tcp:18943` 建立本地连接。
5. 构建并安装应用和仪器测试包。
6. 运行 `app.dsh.eva.test/androidx.test.runner.AndroidJUnitRunner`。`PairingFlowTest` 验证配对。`VoiceFlowTest` 验证真实角色帧数、原生音频采样、Call 主会话投递、打断、停止后重新开始、断线恢复及媒体撤销。

构建命令在仓库根目录运行：

```sh
apps/eva-android/gradlew -p apps/eva-android \
  -PevaOrigin=https://localhost:18943 \
  -PevaDevelopmentCa=/absolute/path/to/cert.pem \
  assembleDebug assembleDebugAndroidTest lintDebug
```

`evaDevelopmentCa` 只生成 debug 资源，并仅对 localhost 生效。release 包使用系统可信证书。`evaOrigin` 决定应用接受的唯一配对 origin。首次连接后固定服务公钥。服务密钥改变会停止连接。

测试完成后关闭专用模拟器、中转进程和隔离 DSH 进程。预览脚本释放隔离 Home 及临时会话凭据。测试服务的 `/_test/*` 故障注入接口仅存在于开发脚本，不出现在产品服务入口。

## 验收与限制

2026-10-13：官方 Desktop 二维码弹窗、Android 36 模拟器 Keystore / 加密记录、真实 TLS 配对、WSS 强制断线自动恢复、电脑撤销后拒绝重连、重新配对及手机解除配对同步已通过。私有服务另在真实 PostgreSQL 上验证多实例路由与跨连接撤销。

Android 仪器测试通过二维码解码库处理 DSH 签发的链接。摄像头光学扫描、手机实机和电池后台策略需要单独验收。localhost 联调包与公网包分别使用各自的 `evaOrigin` 构建。debug 包使用应用内扫码；HTTPS App Links 只在 release Manifest 中声明。构建及 `lintDebug` 已通过，检查仅提示依赖版本更新。

2026-10-13：Android 36 模拟器已完成角色文件校验和实际渲染、原生麦克风上行、播放采样驱动嘴型、任务进入真实 DSH Main、打断播报、停止后重新开始、通话断线清理、重新连接及撤销后媒体清理。普通回归使用确定的测试 Provider，覆盖隔离 Main 缺少模型时的错误回传。真实服务用例另已通过识别、主会话计算与文件执行、结果回传和实际播放。

媒体使用服务签发的 ICE 配置，支持直接连接和 TURN UDP/TCP 转发。语音和角色资源通过 WebRTC 传输，凭据续期会重新协商并保留当前 Call。WSS 负责认证、签名协商和状态。应用显示“已连接电脑”只表示当前认证链路有效。角色加载和语音接通分别显示自身结果。断线后自动恢复角色，重新开启麦克风需要点击开始对话。详细安全与接口契约见 [本地语音与角色连接](../../docs/dsh-plugin/eva-mobile-local.md)。

## 真实 Call 与 Main 联调

此用例访问现有 Call 服务和主会话模型提供方。中转服务继续运行在本机。真实测试默认跳过，运行时必须显式传入 `live=true`。

1. 按上面的步骤准备开发证书、本机中转、应用和仪器测试包。
2. 启动预览脚本时，在官方 `.app` 路径后添加 `--live`。脚本读取现有 Call 配置及 Desktop 默认模型，创建独立 Main。凭据副本仅允许当前用户读取，退出时删除。`EVA_SOURCE_HOME` 默认指向 `~/.dsh`；`EVA_SOURCE_PLUGINS` 默认指向 `~/.dsh-plugins`。验收前核对目标 Main 的实际模型选择与预览配置一致。
3. 启动专用模拟器时启用音频，并添加 `-grpc 18944 -grpc-use-token`。等待系统启动完成并解锁，再建立端口反向连接。
4. 使用 `say` 生成中文测试语音，再转换成 16 kHz、单声道、PCM16 文件。检查音频长度。测试要求主会话创建 `手机验证.txt`，写入 `137 × 29` 的计算结果，再读取文件并报告结果。
5. 运行下面的仪器测试，并同时运行麦克风注入脚本。
6. 检查手机任务完成状态、实际文件内容、主会话工具记录及完整结果播放。测试结束后关闭专用进程。

```sh
adb -s <serial> shell am instrument -w \
  -e live true -e class app.dsh.eva.LiveVoiceFlowTest \
  app.dsh.eva.test/androidx.test.runner.AndroidJUnitRunner
```

在另一个终端运行：

```sh
node scripts/inject-emulator-speech.mjs \
  /absolute/path/to/emulator-discovery.ini \
  /absolute/path/to/speech.pcm \
  output/eva-mobile/voice-test.json
```

模拟器启动日志中的 `Advertising in` 给出 discovery 文件位置。脚本从文件读取回环地址和认证令牌，并等待 Call 接收麦克风音频。令牌不得打印或写入报告。同一模拟器只运行一个注入脚本。脚本使用 Android 官方 [EmulatorController 音频接口](https://android.googlesource.com/platform/tools/base/+/refs/heads/mirror-goog-studio-main/emulator/proto/emulator_controller.proto)。

2026-10-13：`LiveVoiceFlowTest` 与 `ReceiveFrameTest` 共两个用例通过。主会话使用 `deepseek-account / deepseek-flash`，推理强度为 `off`。实际创建和读回的内容为 `137 × 29 = 3973`。手机收到完成状态并播放结果。随后 `ReceiveFrameTest`、`VoiceFlowTest` 和 `PairingFlowTest` 共四个普通回归用例通过。

物理手机的收音、扬声器、声学回声和后台策略仍需实机验证。模拟器用例通过虚拟麦克风输入合成语音。

## 发布依赖

私有服务已经提供配额、服务密钥轮换、备份恢复、coturn 和 Caddy 部署配置。正式 HTTPS origin 已配置为 `https://eva.bananai.work`。正式发行仍需要应用签名密钥和 App Links 的 `assetlinks.json`，以及真实手机行为验收。完整审批和通知仍属于单独的产品接口工作。

本地 TURN 仪器测试：在私有中转脚本设置 `EVA_TEST_TURN_FILE`，配置实际 coturn 地址、临时共享密钥、六十秒测试凭据及 `relayOnly: true`。仪器测试指定 `-e turn true -e class app.dsh.eva.VoiceFlowTest`。测试检查两端候选类型均为 relay、服务身份轮换、通话期间续期、断线和撤销。正式服务默认凭据为十分钟。开发配置和共享密钥不得随 APK 发布。

2026-10-13：TURN 模式完整用例通过，耗时 224.698 秒。随后配对与消息接收三个回归用例通过。独立 coturn 的 UDP、TCP 双向音频与数据、续期和过期拒绝均通过；私有中转的真实 PostgreSQL 回归共二十九项通过。本条记录本地 TURN 验收；公网和实体手机分别记录结果。


## 公网真实服务验证

2026-10-13：公网 `LiveVoiceFlowTest` 通过，耗时 147.884 秒。测试使用实际 Desktop Profile 和既有 Main，完成二维码解码配对、角色连接、强制 TURN TCP 双端 relay、真实语音识别、Main 新建及读回计算文件、手机结果播放、强制断线自动恢复及撤销后拒绝连接。完整范围见[公网真实服务验收](../../docs/dsh-plugin/eva-mobile-local.md#公网真实服务验收)。

公开 origin 的测试参数为 `live=true`、`public=true`。`bridgeToken` 指定仅供本机测试控制的随机认证令牌，测试 APK 通过 ADB 回环端口 18946 取得邀请及观测结果。该通道不传输产品配对请求、WSS 信令或媒体，且不降低可安装应用的 TLS 策略。实际控制宿主需绑定当前用户的 Desktop Profile，并实现本地测试操作 `invite`、`media`、`disconnect`、`revoke`；不得部署至公网中转。

可安装公网包为 debug 签名。模拟器使用合成语音，实体手机的摄像头、收音、播放和后台行为仍需单独验证。

历史记录（采用旧角色的版本）：2026-10-14，0.1.1 界面回归的四项本机用例通过，耗时 59.918 秒。覆盖离线 Haru、连接角色有效画布、语音及隔离 Main、停止重启、断线恢复、设备撤销。模拟器窗口另检查首页和底部面板。新增 WebView 尺寸回归见 KB-135。语音 Provider 使用确定的测试输入；实体手机边界保持上述记录。

最终公网 APK 的两项 `PresentationTest` 通过，耗时 7.488 秒。官网下载文件为 71,149,671 字节，完整下载 SHA-256 与本地一致。

## AI Passport 无线配网

2026-10-15：应用新增“给板子配网”。板子显示临时蓝牙名称和十二位配网密码。手机选择该设备并输入密码，随后选择 2.4 GHz Wi-Fi。应用使用 Espressif Security 2；Wi-Fi 密码只通过本次加密蓝牙会话传送。应用同时传送编译时固定的服务 origin。

板子联网后显示八位配对码。用户在电脑 DSH Remote 的“连接 AI Passport”输入配对码。电脑和板子显示相同的校验码。用户核对后，在板子按 OK 完成授权。APK 负责无线配网；已有手机配对和 WebRTC 通话继续使用原链路。

`PassportSetupTest` 验证配网页面重复打开、退出、重新创建，以及暂停和恢复。Android 36 模拟器共三项页面回归通过。debug 构建、release 压缩构建和 `lintDebug` 通过。蓝牙扫描、Security 2 握手、错误密码和实际 Wi-Fi 连接仍需手机与板子联合验收。

依赖来源和本地修改见 [provisioning 模块](provisioning/README.md)。完整组件职责、故障恢复和发布步骤见 [Passport 接入](../../docs/dsh-plugin/ai-passport-remote.md)。此更新尚未发布至官网下载地址。
