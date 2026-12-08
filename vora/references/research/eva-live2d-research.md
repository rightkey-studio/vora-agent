# AIRI / Live2D 历史调研

本记录描述已经移除的旧实现。当前播放器使用精灵图，实施依据见 [EVA 文档](../../docs/dsh-plugin/dsh-call-visual.md)。

> 历史调研：记录当时的探索与证据，不作为当前开发规范；当前实现以 [插件说明](../../docs/dsh-plugin/README.md) 为准。

本报告依据 2026-09-12 对 AIRI 公开站点和上游源码的核验。源码版本：`3fcae726c566d9937672e81b9829e0b41c6252ed`。

## AIRI 实际使用的模型与运行时

线上模型目录默认选择 `preset-live2d-1`，即 **Hiyori（Pro）**：棕色头发、黄色开衫的人物，并非 Haru。角色卡名称与模型身份分开管理。目录还提供 Hiyori（Free）和两个 VRM 形象。Pro ZIP 包含原始编辑器工程及约 4.93 MB 的运行时文件；EVA 播放只需要运行时部分。

[AIRI 的 Live2D 包](https://github.com/moeru-ai/airi/tree/3fcae726c566d9937672e81b9829e0b41c6252ed/packages/stage-ui-live2d) 使用 `pixi-live2d-display` 0.4.x 与 PixiJS 6.5.x。它的 [patch](https://github.com/moeru-ai/airi/blob/3fcae726c566d9937672e81b9829e0b41c6252ed/patches/pixi-live2d-display.patch) 修正 ZIP 模型入口选择和文件路径编码，没有另造一套动画引擎。站点加载 Cubism SDK for Web 5-r.3 Core；EVA 使用对应的固定版本与本地 Core 文件。

AIRI 舞台分别管理表情、眼球、眨眼、呼吸、口型和可选的程序化动作。EVA 不需要移植整套 Vue/Pinia 与 Agent 系统。可复用的边界是：渲染器接受视线目标、当前说话状态、播放电平和明确的动作指令。

## 模型文件与可表达的动作

EVA 的固定角色目录现包括 Hiyori、Haru 和 Niziiro Mao。后两者来自 [Live2D 官方 CubismWebSamples 5-r.3](https://github.com/Live2D/CubismWebSamples/tree/f4e914fdfc67198f642707678eefeda18a1ca15c/Samples/Resources)，固定提交 `f4e914fdfc67198f642707678eefeda18a1ca15c`；只纳入描述文件引用的运行资源，不下载声音或编辑器工程。原始文件的 Git blob 和 SHA-256 均已校验。EVA 清单提供动作、表情和参数的控制映射；Haru 另增加六支原创舞蹈曲线，并在模型描述中登记 `Dance` 组，来源与修改记录保留在资源清单中。

| 角色 | 外观 | 原始动作 / 表情 | 口型与点击映射 |
| --- | --- | --- | --- |
| Hiyori | 棕发、黄色开衫 | 10 动作；EVA 补充 5 表情 | `ParamMouthOpenY`；`Tap` / `Tap@Body` |
| Haru | 深灰发与职业制服 | 6 原动作、8 原生表情；EVA 补充自然表情及 6 支舞蹈 | `ParamMouthOpenY`；`TapBody` |
| Niziiro Mao | 橙蓝渐变发、尖帽魔法师服 | 8 动作、8 原生表情 | `ParamA/I/U/E/O`；`TapBody` |

随包的真实 Cubism Core 能加载三者并驱动嘴部网格形变。Haru 包含 84 个 drawable，模型画布为 2400×4500；Mao 包含 262 个 drawable，模型画布为 5800×8400。两者的头部参数为 ±30 度、眼球为 ±1、身体角度为 ±10 度，嘴部开合参数为 0–1。尺寸归一化继续遵循 AIRI 的“模型画布尺寸与用户缩放分离”方式；EVA 使用自身的全身构图，不复制 AIRI 的半身初始偏移。

模型菜单的 `id` 与 SDK 原生表情名分别管理：Haru 使用 `F01`–`F08`，Mao 使用 `exp_01`–`exp_08`。原生描述已包含表情时，仍需合并 EVA 新增的自然表情，不能仅在列表为空时补充。Mao 的原生动作和表情会写入多个元音形变；最终模型更新前须将完整 `mouthParameters` 归零，再将播放电平写到 `ParamA`，才能在静音和中断时可靠闭嘴。这仍是单一能量开合，不是音素识别。

[官方 Mao 说明](https://www.live2d.com/en/learn/sample/niziiro-mao/)列出的 Blend Shapes 由随包 Core 实际驱动；但 `pixi-live2d-display` 0.4.0 的 Cubism WebGL shader 只接受贴图与模型基础颜色，不读取逐 drawable 的 `multiplyColors` / `screenColors`。因此魔法动作可以驱动网格与透明度，原始 Multiply/Screen 动态变色不会完整呈现。此限制来自实际安装包的 `dist/cubism4.es.js`，不能以 Core 成功加载代替渲染能力验证。[官方样例条款](https://www.live2d.com/eula/live2d-sample-model-terms_en.html)将这三者列为 Live2D 原创角色；完整授权与署名见 THIRD_PARTY_NOTICES.md（旧实现文档已移除）。

| 文件 | 作用 |
| --- | --- |
| `.model3.json` | 相对资源地址、动作组、嘴部/眼部参数组、点击区域 |
| `.moc3` + PNG 贴图 | 已编译的形变、角色原画和绘制网格 |
| `.motion3.json` | 按时间变化的参数与部件透明度曲线 |
| `.exp3.json` | 表情参数值、混合方式和淡入淡出时间 |
| `.physics3.json` | 头发、缎带等随主体变化的物理摆动 |
| `.pose3.json` | 替换身体部件的可见性和切换 |
| `.cdi3.json` | 参数与部件的可读名称 |
| `.cmo3` / `.can3` | 修改绑定或制作复杂动作时使用的编辑器工程，不是播放输入 |

Hiyori Pro 自带 10 个动作，分布在 `Idle`、`Flick`、`FlickDown`、`FlickUp`、`Tap`、`Tap@Body` 和 `Flick@Body`。原始压缩包没有表情文件；EVA 使用已核验存在的参数新增 5 个小型表情预设。额外手势可在 Cubism Editor 制作，导出为 `.motion3.json`，登记到模型描述和 `eva-model.json`。只在 JSON 中增加参数名，不能生成原模型没有绑定的原画形变。

已经通过随包的实际 Cubism Core 加载 `.moc3`，核验以下范围：

| 参数 | 范围 | 默认值 |
| --- | --- | --- |
| `ParamMouthOpenY` | 0–1 | 0 |
| `ParamMouthForm` | -2–1 | **1** |
| `ParamEyeBallX/Y` | -1–1 | 0 |
| `ParamEyeLOpen/ROpen` | 0–1.2 | 1 |
| `ParamEyeLSmile/RSmile` | 0–1 | 0 |
| `ParamAngleX/Y/Z` | -30–30 | 0 |
| `ParamBodyAngleX/Y/Z` | -10–10 | 0 |
| `ParamBrowLY/RY/LX/RX/LAngle/RAngle/LForm/RForm` | -1–1 | 0 |
| `ParamBreath` | 0–1 | 0 |
| `ParamCheek` | -1–1 | 0 |

## 动画规划与视觉拟真

基础姿态由动作层管理；视线、表情和嘴部须有明确的参数写入顺序。头发等次级动作交给 Cubism 物理模拟，避免多个独立循环反复覆盖同一参数。

AIRI 的 [模型适配算法](https://github.com/moeru-ai/airi/blob/3fcae726c566d9937672e81b9829e0b41c6252ed/packages/stage-ui-live2d/src/composables/live2d/fit-model.ts) 先计算 `min(2 × 视口高 / 模型高, 2 × 视口宽 / 模型宽)`，再乘用户保存的缩放。桌面默认把模型中心放在视口底部，意图呈现上半身，因此全身截图可能反映用户保存的位置与缩放。EVA 采用全身构图：X、Y 相对偏移默认 0，所有视口水平基准均为 50%；模型画布高度为舞台的 1.03 倍。Hiyori 可见网格约占模型画布高度的 90.5%，中性姿态下约为 93% 屏高。

以下是动作设计原则，不能理解为所有建议都已接入自动调度：

- **待机：** 小幅呼吸、偶发的预制动作、变化的眨眼间隔和克制的眼神移动。持续大幅摇摆或频繁随机换动作会降低自然度。
- **视线：** 将鼠标位置归一化到舞台；眼球响应较快，头部较慢，身体转动最小。鼠标离开后平滑回到休息目标。尊重关闭跟随和系统“减少动态效果”设置。
- **聆听：** 保持注意力并闭嘴，可偶发点头或轻微歪头。用户的麦克风音量不能驱动伴侣张嘴。
- **说话：** 依据播放能量开合嘴部，保留语句停顿；打断、静音或结束通话时立即闭嘴。过期播放样本应产生零目标并快速收口，不能继续利用旧电平运动。
- **表情：** 约 350 ms 淡入，允许眨眼与当前眼睛开合叠加，嘴部开合保持独立。不能通过表情强迫角色持续张嘴。
- **明确手势：** 高优先级单次动作完成后回到待机；避免每帧或每次文本增量都重新启动动作。

[Live2D 官方口型文档](https://docs.live2d.com/en/cubism-sdk-manual/lipsync/) 描述了直接用音量驱动和预制动作等方案。关键是把最终嘴部参数写入放在模型形变更新之前。使用 Pixi 的 Cubism 实现时，应接入其模型更新生命周期，避免再起竞争的渲染定时器。

## Haru 编舞与转场依据

当前清单包含左右律动、轻快摇摆、挥臂律动、反拍甩肩、侧身展臂和双臂开合，时长依次为 10、8、12、8、10、12 秒。前三支沿用首版标识并扩展为多段编排，后三支新增；所有变化来自 Haru 已有参数，不修改原画、编译网格、物理或原生动作。Haru 没有腿脚独立绑定，视觉变化应通过真实躯干、双臂和手腕网格核验，不能用移动整张画布代替。

安装版 `pixi-live2d-display@0.4.0` 启动新动作会清除旧队列，但保留当前参数值；新动作按 `sourceValue + (value - sourceValue) × fadeWeight` 逐帧递进。因此清队列不等于参数立即跳变，声明的 `FadeInTime` 也不等于固定时长的交叉淡化。真实 Core、Haru 与 SDK MotionManager/Pose 的首版自然结束和中途换舞测试中，首帧头、身体与手臂参数差均为零；A/B 可见性由 Pose 约 0.5 秒渐变。另用真实 SDK Motion 和数值模型以 60 fps 作 -30°→+30° 压力样例，0.45 秒淡入在约 233 ms 已完成 95%，最大单帧变化约 7.455°；该样例验证插值速度，不是新编舞的网格或页面验收。

六支强化编排使用共同参数起止姿态，起始保留 0.2 秒、收尾保留 0.7 秒，淡入淡出均为 0.6 秒，首尾位置与速度闭合。每支的左右 A/B 臂选择分别固定，由按解剖侧纠正后的 Pose 处理动作之间的部件切换。完整周期轮播先靠共同落点控制转场，再沿用原 SDK 淡入，无需增加竞争的参数混合框架。中途强切可能跨越更大姿态差，仍需以实际帧检查速度与重影；共同端点不构成任意时刻强切的固定时长保证。

Haru 的原始 `.cdi3.json` 与逐部件真实 WebGL 验证表明：`LA` 是角色左侧下垂臂（屏右），`RB` 是角色左侧上举臂；`RA` 是角色右侧下垂臂（屏左），`LB` 是角色右侧上举臂。A/B 的同字母 ID 因此跨解剖侧，不能从 ID 拼写推导互斥关系。上游 Pose 按同字母分组，原生动作只使用整组 A/A 或 B/B，掩盖了这一限制；新增单高单低动作会在一侧同时显示两臂。修复同时纠正 Pose 为 `LA/RB`、`RA/LB`，并按真实左右关系生成原创曲线。原画、moc、物理与原生动作不改，Pose 的修改来源和上游哈希单独记录。验证须检查实际手臂归属、四种高低组合及原生动作切入，参数范围、有限网格和帧率均不能证明肢体完整。

六支强化编排已通过每支三圈、60 fps、合计 10,800 帧真实 Core 检查及 24 帧 WebGL 抽帧；实际 DSH 页面验证了六支选项、新增动作持续循环和整组轮播。当前证据见[六支舞蹈验收](../../output/eva-immersive/haru-expanded-dance-acceptance-2026-09-12.md)，与首版三支的记录分别保留。

## 口型拟真方案与语音边界

| 方案 | 优点 | 限制与代价 |
| --- | --- | --- |
| 播放 RMS / 音量包络 | 延迟较低、开销小，适合 Hiyori 的嘴部开合，无需改变 EVA 推理 | 音量不代表音素；需要平滑和静音阈值 |
| 从音频估计元音权重 | 不改 TTS 即可增加 A/E/I/O/U 类嘴形变化 | 增加 CPU/worklet 复杂度；质量依赖校准与模型已绑定的嘴形 |
| TTS 提供带时间的 viseme | TTS 与模型都支持时，同步潜力最好 | 需要新增供应商接口契约，超出单纯视觉包装的范围 |
| 按文本随机开嘴 | 容易演示 | 不跟随实际播放，不适合作为正式伴侣的口型依据 |

AIRI 的 [口型驱动代码](https://github.com/moeru-ai/airi/blob/3fcae726c566d9937672e81b9829e0b41c6252ed/packages/model-driver-lipsync/src/live2d/index.ts) 使用 wLipSync 元音估计、音量缩放、0.7 的张嘴上限、40 ms 采样间隔与 120 ms 平滑。但其 Live2D 输出最终仍将最强元音收敛成单个嘴部开合值。因此，单独引入元音分类器，并不能让这个模型获得完整的 viseme 动画。

[官方 MotionSync Web 插件](https://docs.live2d.com/en/cubism-sdk-manual/cubism-sdk-motionsync-plugin-for-web/) 是后续可选方案。它使用 CRI Lipsync，以及独立的 MotionSync Core/Framework。官方文档说明其中的 CRI 组件可依 Live2D 条款免版税使用，但 Cubism SDK 和模型许可仍独立适用。首版固定模型视觉层没有必要引入它。

EVA 的实现原则是观察已有播放链，只发布少量视觉样本。视觉插件不创建第二个麦克风、播放队列、供应商连接、TTS 请求或语音会话。打开场景也不创建 Main；仅用户主动发送文字且助理尚无 Main 时，通过官方 `main/resolve` 解析主会话并提交同一次消息，因此首次文字聊天不依赖先拨打语音。服务器收到音频和云端 `audio.done` 都不能可靠代表用户此刻听到的声音；静音或队列被打断时，即使旧音频仍在到达，也必须闭嘴。

已有 `remoteLevel` 在 `NativeAudio.play()` 将音频块入队时计算。实机排查发现：长句末尾的静音块可能在队列中的语音播放完之前就把它设为零。改变此字段或回调还会影响已有语音行为，因此视觉层使用独立观测。

原生混音器输出 tap 申请约 100 ms 缓冲，本次实测实际约 300 ms，发布线性 RMS 的频率最多为 10 Hz。缓冲末端的 hostTime 换算为 Host 的 Unix 毫秒 `playbackLevelAt`；`playbackLevel` 范围为 0–1，`playbackMeterSupported` 声明支持情况。取缓冲末端可避免缓冲时长提前耗尽有效期；原生层仍按首样本时间丢弃跨控制重置点的窗口。

独立 `meterEpoch` 随已有 start、clear、mute 命令传递，不复用或改变原语音播放代次。清队列和静音控制使观测缓存失效，迟到的旧 epoch 样本被拒绝，取消静音后须等待新电平。Host 在静音、关闭、队列无 source 或采样时间与本机当前时间相差超过 500 ms 时返回零。视觉桥接首次看到新的 `playbackLevelAt`，才记录客户端本地 `playbackReceivedAt`；重复轮询同一个样本不续期。渲染器基于本地接收时间执行 600 ms 过期判断，不比较跨设备墙钟，也绝不回退到入队 RMS。这些字段合并到原有状态响应，不改 `onOutput`、`remoteLevel`、PCM、队列调度或 VoiceClient 状态迁移。

该方案观察的是混音器正在渲染的 PCM，不是物理 DAC 测量。tap、已有约 250 ms 状态轮询、平滑与设备输出延迟仍限制同步精度。它使口型依据更接近播放过程，但不能据此宣称已达到逐音素同步或证明实际可听输出；两者仍须单独实机验证。[接线契约](../../docs/dsh-plugin/dsh-call-visual.md) 给出了快照字段与纯视觉接入样例。

## 运行时选择与资源来源

`pixi-live2d-display` 0.4.0 + PixiJS 6.5.10 是已核验最接近 AIRI 的组合，适配成本也较小。应固定版本；升级到 PixiJS 8 需要配套兼容渲染器，不能仅更新依赖。直接接 Cubism Web Framework 能获得更多控制，但会增加渲染、贴图、遮罩、生命周期与动作管理工作，对首个模型的外观没有直接收益。

AIRI 还包含可选的 [MAGIC 程序化动作驱动](https://github.com/moeru-ai/airi/tree/3fcae726c566d9937672e81b9829e0b41c6252ed/packages/motion-driver-magic)。它用固定频率采集的姿态拟合 VAR 或自回归隐马尔可夫模型，再生成有关联的动作。Live2D 适配层执行输出过滤、调度及停止后的姿态释放，并默认排除生成的嘴部开合，让语音拥有该参数。获得高质量动作训练素材后，可用于丰富不重复的待机；它不能替代精细绑定和预制手势，也不是首版匹配 AIRI 视觉所必需的部分。

Hiyori Pro 与参考站点视觉最接近。[Live2D 官方样例](https://www.live2d.com/en/learn/sample/) 还包括 Haru、Mao 等能力不同的模型。必须逐个核对模型许可与作者署名，GitHub 素材集合的许可证不会自动覆盖其角色。市场上免费下载的模型也可能禁止再分发、修改、应用内嵌或特定用途，不能当成无限制素材。

插件随包提供 Hiyori、Haru、Mao 三角色目录、原始运行时文件、本地 Core、授权声明及逐文件哈希，运行时不依赖 AIRI 公共 CDN。角色与 Core 仍受 Live2D 各自许可约束，项目代码的 MIT 不覆盖它们。详见 第三方声明（旧实现文档已移除），尤其是公开发行可导入任意用户模型应用时适用的独立条件。

已有 EVA 的原生桥升级使用 `npm run setup:call-local -- --audio-only`，只更新旁路电平所在的桥与构建校验记录；已有唤醒模型必须先通过校验并保持原样，不下载或覆盖其他模型，也不替换豆包实时语音流程。

## 验证目标

应验证模型加载、缺失/损坏资源恢复、视线边界、明确动作、表情复位、头发物理响应、静音和打断闭嘴、重复开关场景、插件启停以及 WebGL context 丢失后的恢复。比较真实帧和参数变化，不能只确认组件存在。还需测量持续 CPU/GPU 开销，并在场景隐藏时停止动画。

语音回归标准是：视觉插件关闭、启用、场景打开和关闭时，录音、播放、状态迁移与会话身份保持原有行为。资产及状态自动化检查、原生播放链验证和 Chrome 界面 E2E 属于不同证据；具体通过范围以当次实际执行记录为准。

旁路电平桥已按用户授权完成独立更新，完整 `npm run check` 通过。[安装校验](../../output/eva-immersive/installed-audio-verification.json) 确认源码、桥二进制和模型匹配，其他 708 个组件文件保持不变，4 个唤醒模型文件内容及修改时间保持不变。生产原生桥以合成 PCM 验证有声→静音→有声、mute、unmute 和 clear：采集到 29 个电平样本，峰值约 0.1414207，静音和清队列后归零，输入采集持续运行。

[真实豆包通话验证](../../output/eva-immersive/live-mouth-validation.json) 中，长句期间嘴部值在约 0.048–0.403 间变化；静音后收口为 0，取消静音后恢复，打断收到 `response.canceled` 后，重新打开角色仍持续为 0。供应商会话及配置未变，输入采集帧数从 840 增至 5690、丢帧为 0，音频桥报告 AEC 已启用。

以上证据支持能量驱动口型和控制响应，不等于逐音素同步、AEC 效果或主观听感评估。自然结束、设备恢复与插件禁用/启用不在这份口型证据的覆盖范围，完整验收进展以 验收记录（旧实现文档已移除） 为准。
