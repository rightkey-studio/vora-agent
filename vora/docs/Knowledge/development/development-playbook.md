# DSH 插件开发与验证手册

## 文档与规范验证

系统/产品职责以[系统架构](../architecture/system-architecture.md)为准，工程规则以[协作约定](../standards/conventions.md)为准。纯文档任务核对工作副本与隔离 worktree 的基线，保留并行未提交内容；不将旧 worktree 的完整文件覆盖回更新的工作副本。

检查相对链接与标题锚点、Markdown 围栏、Mermaid 解析和图中职责方向；搜索旧术语、冲突规则与重复定义，区分设计目标、源码实现和实机证据。主动尝试从文档推导错误结论：是否把历史保留当成长期记忆、工具注册当成所有会话验收、独立包当成独立 Agent，或把产品数据默认共享。发现歧义直接修正真源及相关入口。

纯文档修改无需启动 DSH、访问设备或运行音频/浏览器端到端；仅在文档变化影响检查输入时运行对应代码检查。知识库沿用学习审计要求，产品决策和源码直观事实不新建技术知识条目。

## 开始前

以下流程用于实现与运行问题：

1. 确认实际 Host 版本、目标 Profile 是 Web 还是 Desktop，以及 Profile 依赖是否 link 到当前仓库。Desktop 使用应用内的 CLI 和独立 `desktop` Profile；PATH 中旧 Web CLI 的版本不代表 Desktop。命令行管理 Desktop 插件前完整退出应用，不能用复制 Web `node_modules` 或生成配置代替安装。`dsh plugin add` 的本地相对路径按调用命令时的工作目录解析；不在仓库根目录时使用插件目录的绝对路径，出现 `non-existent directory` 后先移除误装的悬空依赖再重装。
   需要在 Host 内强制版本围栏时，不要假设 Cordis Worker 的 `process.argv[1]` 指向 DSH 包；应从显式版本、实际 CLI realpath 或同版本公开契约解析，并用真实 Worker 启动验证。
2. 用 `dsh --profile web --dump-config` 检查最终条目树，确认 bundle 顺序、entry id、禁用状态和 config。
3. 从 [official-sources.md](official-sources.md) 找到同版本契约；README 不足时读取 `.d.ts` 和实现。
4. 写出完整数据流和不可变量，再决定改 Host、Client、session 还是模型工具链。

迁入 Desktop 时，先用隔离的 `DSH_HOME` 与 `DSH_PLUGINS_HOME` 验证新运行时，逐项审计公开接口依赖、`dsh-app://app` 地址、原生子进程及权限。`0.2.0-rc.2` 的官方兼容检查读取 DSH `peerDependencies`，不会把本项目的 `dsh.engines.dsh` 当作拒绝依据；安装检查通过只证明元数据没有冲突。支持范围应在实际验收后声明。共享业务目录的正式切换需要核对数据格式和后台任务，不能从两个 Profile 分开推定共享业务数据也具备并发写入保障。

本仓库锁文件使用 npm `11.19.1` 验证。遇到 workspace 的 override 已声明却仍安装旧依赖，先用 `npm ls` 和真实依赖树确认规则是否跨过 Link；不要直接执行 `npm audit fix --force` 改变功能依赖版本。安装命令和 npm 版本边界见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。

## Vora Agent 开发版

本机迭代从当前源码打出未签名的独立客户端并直接启动，不用等 CI。在仓库根目录执行：

```sh
npm ci --prefix vora            # 第一次，或依赖变了
npm run dev:mac --prefix vora   # 重打并启动；加 -- --full 强制重建 runtime
```

- `.build/independent/mac-arm64/runtime` 的上游提交与 `release.json` 一致时直接复用，只重打 Vora 的 app 层；runtime 缺失或上游提交变了才从上游完整重建，耗时明显更长。每次改完代码都需要退出开发版后重新执行，开发版仍在运行时命令拒绝打包。
- 产物是 `.build/independent/mac-arm64/unsigned-out/mac-arm64/Vora Agent.app`，跳过安装包检查。数据在 `~/.vora-agent-dev-test`（可用 `VORA_DEV_HOME` 改），与正式安装的 `~/.vora-agent` 分开，启动输出追加到该目录的 `launch.log`。删掉这个目录就是全新安装的状态。
- 弹出「启动失败」时看 `launch.log` 里的 `desktop: startup failed`。Host 子进程的输出不进日志，`host-startup` 需要用应用自带的 Electron（`ELECTRON_RUN_AS_NODE=1`）直接调用 `Contents/Resources/runtime/boot.mjs` 的 `start({ home })` 看具体错误。预装插件增删后，旧数据目录的 `home/profiles/vora-desktop/package.json` 仍记着旧的层级，扩展策略以 `Extension rejected`（`reason: 'bundles'`）拒绝启动；它没有用户自装插件时，移走该文件即可按当前 runtime 重新生成，其余数据不受影响。
- 只有签名、公证、首次安装和整包更新的替换需要 CI 出的包来验证，见[发布手册](../../release.md)。

## 用干净的正式版录演示

`vora/scripts/clean-start.mjs` 把本机正式版的数据整体移到 `~/.vora-agent-backups/main`，应用再打开就是全新安装的样子；只支持 macOS，不影响开发版。

- `node vora/scripts/clean-start.mjs clean`：备份自己的数据并清空。没恢复之前再运行，只清掉这次的演示数据，备份不动。
- `node vora/scripts/clean-start.mjs restore`：换回自己的数据，演示数据移到废纸篓。
- `node vora/scripts/clean-start.mjs keep`：以后就用现在这份数据，原来的备份移到废纸篓。
- 不带参数：看现在用的是哪份。

脚本会先退出应用；应用没退干净，或有别的程序（例如网页版 DeepSeek Harness）还在用 `~/.dsh-plugins`，就停下不动数据。macOS 已经给过的权限（麦克风、通知等）和这台电脑上装好的引擎不会重置。

## Desktop 迁移与回退

Web 到 Desktop 的一次性迁移已在 `0.2.0-rc.2` 完成；当时依赖的会话格式兼容补丁、`runtime-overrides` 与 OpenViking 覆盖包已随零补丁运行删除（partners-plan §10.1），旧主会话不迁移，切换时整份备份后从全新的 Eva 开始（`scripts/eva-backup.mjs`，见 [Assistant](../../dsh-plugin/assistant.md)）。现在安装或升级 Desktop 只用官方包：

1. 退出 Web 和 Desktop，核对全部会话没有未完成轮次，完整备份 `$DSH_HOME` 与 `$DSH_PLUGINS_HOME`。两个 Profile 不能同时写同一组业务数据。
2. 应用完整退出时执行 `scripts/desktop/install.mjs <官方应用绝对路径>`，通过内置 CLI 安装当前工作区的自研包，排除 Remote。Profile 的 `dependencies` 只有自研包；出现 `runtime-overrides` 目录或指向它的依赖，说明 Profile 仍是零补丁之前的形态，先用同一 CLI 移除这些依赖、再删除该目录。
3. 用官方 Electron 执行 `scripts/check-desktop-runtime.mjs <应用路径>` 与 `scripts/check-desktop-assistant-resume.mjs <应用路径>`（两次 Host 启动共享临时 Home，验证重启后 Eva 的主任务按原 id 恢复原生会话），再启动正式 Desktop 验证 Eva 主任务、产品记录、插件页与 Client 操作。导航另由完整回归中的 `check-assistant-companion.mjs --desktop` 验证。伙伴聊天可在隔离副本上以 `ELECTRON_RUN_AS_NODE=1 "<应用>/Contents/MacOS/DeepSeek Harness" scripts/preview-partners.mjs` 用官方 Desktop 运行时和模型桩预览。

回退必须先退出两端，保留切换后新增的数据，再恢复成对的 Session / Call 账本快照。旧 Web 不能读写新的 V4 日志。完整备份是恢复点，不应在出现新业务写入后直接覆盖全部产品目录。当前各契约和验收边界见 [KB-109](knowledge-base.md#kb-109desktop-迁移需分别处理-profile公共契约和历史校验)。

## 实现约束

新增或修改模型上下文前读取[上下文模块开发规范](../standards/context-modules.md)：普通文本只改责任插件的声明文件，构建生成设置字段；选择已支持的 slot 后运行 `npm run check:context`。新增数据源或注入位置需要先实现真实发送适配及对应只读预览，不能只添加分类名。

- `cordis.patch.yml` 只插入或覆盖明确 id；不要依赖并发 Loader 的激活顺序。
- Host 直接使用的服务写入 `inject`，晚绑定可选服务使用 `ctx.inject`。
- Client slot registration 通过 `slots.inject`，所有全局副作用必须有 disposer。
- 插件 Client 不得渲染原生 `<select>`，不得手写 Select 的键盘、焦点或浮层定位；每个包用 Radix UI、Base UI 等成熟无障碍 primitive 建立本地包装，并验证受控值、禁用态、键盘导航、Esc/外部关闭、焦点恢复、Portal 定位及 `combobox`/`listbox` 语义。
- 需要第三方前端依赖的插件以 `dsh/client.source.js` 为源码，通过 `npm run build:clients` 生成 DSH Loader 可装载的 `dsh/client.js`；生成文件必须随源码提交，`npm run check` 会拒绝陈旧产物。
- 展示状态、持久状态和模型状态分别建模，不共享一个“附件已存在”的模糊布尔值。
- Session 与附件使用 DSH 持久服务；产品业务数据进入该产品的持久存储，经其业务契约访问。object URL、DOM 和内存 Map 只承担临时状态，不能替代需要跨刷新保存的数据。
- 本机授权存储在读、写两侧都要验证真实私有目录和普通文件；撤销/清空以原子持久提交为成功边界，落盘失败时保持 fail closed，并在创建任何公网资源前先完成恢复写入。
- 模型兼容性以最终 `session.deriveMessages()`/请求为准，不以 UI 是否显示图片推断。

## 验证层次

### 1. 快速静态检查

所有 `npm run check*` 入口通过 `scripts/run-checks.mjs` 选择固定 Web 检查环境。入口优先使用显式 `DSH_RUNTIME_ROOT`，默认读取当前 `DSH_HOME` 下 `profiles/web` 的官方 DSH 链接。它核验 DSH 与 `dsh-llm` 版本，再选择项目要求的 Node；受管理的 Web 安装可自动使用同一发行目录中的 Node。嵌套检查继承相同路径，检查命令清单由 `scripts/check-suites.json` 维护。

自定义安装可显式提供官方包的绝对路径 `DSH_RUNTIME_ROOT` 和固定版本 Node 的绝对路径 `DSH_CHECK_NODE`。错误路径或版本在产品检查前失败。此流程只读取已有安装。Desktop 专项检查仍使用官方应用的 Electron Node mode 与独立 Profile。不要把普通系统 Node 无法解析官方包解释为正在运行的 Desktop 缺少插件；诊断过程见 [KB-121](knowledge-base.md#kb-121检查入口必须绑定固定-node-与官方-runtime)。

会创建伙伴数据或接触 DSH 状态的检查（当前为 `check-partners.mjs`）用 `scripts/isolated-environment.mjs` 的 `createCheckEnvironment` 自建副本：每次运行在系统临时目录（`TMPDIR`）下新建空目录，`DSH_HOME`、`DSH_PLUGINS_HOME` 指向其中的 `dsh/`、`plugins/`，再加载被测模块，结束后删除。所以不设变量的 `npm run check`、Assistant 维护沙箱（变量指向 `~/.dsh-plugins/assistant/maintenance/<任务>/scratch` 下尚不存在的目录）都照常运行。调用方的变量只要解析后就是用户真实的 `~/.dsh` 或 `~/.dsh-plugins`，检查拒绝运行，`npm run check` 随之失败。新增此类检查复用它。

启动 Host、Desktop 等直接使用调用方副本的脚本使用同一文件的 `assertIsolatedEnvironment`：两个变量都必须设置为绝对路径，且不能是真实目录，也不能位于其中。两种判定都按操作系统实际解析的结果比较目录身份，不比较字符串，原因见 [KB-203](knowledge-base.md#kb-203隔离路径判定要按操作系统解析后的目录身份比较)。

```sh
npm run check
node --check packages/<name>/dsh/index.js
node --check packages/<name>/dsh/client.source.js # 存在构建源码时
node --check packages/<name>/dsh/client.js        # DSH 实际装载产物
```

健身饮食界面运行 `npm run check:health`，包含领域回归与真实 Loader 产物的客户端交互检查。日期控件升级须同时验证包内 Select 适配与 Dialog/Popover 焦点顺序，见 [KB-101](knowledge-base.md#kb-101日期选择器的默认组件与焦点需要跨-portal-验证)。实机核验桌面及窄屏切换后“回到今天”及跨月导航不卷动文档根（[KB-102](knowledge-base.md#kb-102嵌入式月历只能滚动自身容器)）、导航中轴、浮层贴合、表单焦点、无目标/未记录/部分营养已知/超出目标的进度展示。

静态测试应覆盖纯函数、不变量与退化路径，但不能替代 DSH Web 跨边界验证。`npm run check` 会校验 Client 构建产物未过期，并扫描所有源码与产物；发现原生 Select 或手写 Select 交互内核即失败。

工作台客户端回归（`check-workbench-client.mjs`）直接执行生成的 ModuleLoader factory，逐个进入「今天」「空间」「回顾」并打开详情面板；只核对导航标签或构建源码会遗漏延迟渲染路径中的未定义变量。见 [KB-112](knowledge-base.md#kb-112延迟渲染页面须通过实际-loader-逐项进入)。

`check-client-build.mjs` 还会执行真正的 ModuleLoader factory，验证多行协议和 tagged template 的字符串值。禁止对编译产物逐行加缩进或删尾部空白；RTC 已出现过语法全过、SDP 却因空白改变而无法启动的故障（KB-057）。

独立语音视觉层运行 `check-dsh-call-visual.mjs` 与 `check-dsh-call-scene-host.mjs`：挑战观察者抛错、快照篡改、关闭视觉不挂断、服务消失、转写来源伪造、历史预算、取消读取，以及真实 HTTP 的跨源、路径穿越、软链接、缓存更新和禁用恢复。页面另验已有通话中进入/退出沉浸体验、禁用/重启插件和 Main 历史绑定；只有隔离测试通过时，不宣称真实语音已验收。见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。

默认聆听与浮层控制运行 `check-dsh-call-autolisten.mjs`、`check-dsh-call-controls.mjs`。前者使用真实 Call 控制器、临时账本及模拟媒体/Provider，挑战多页面竞争、设置与 Main 迟到、启动中关闭、权限失败、重连和刷新，分别断言本地采集、Provider 创建、云端连接和音频上行计数。不得以状态标签替代资源计数。

`npm run preview:voice-ui` 在独立端口启动实际客户端构建和真实像素精灵 的浏览器预览，使用临时账本、模拟音频/Provider 及槽位装载夹具，不读取真实凭据或申请麦克风。验收同一 canvas 在悬浮/沉浸间移动并释放旧渲染器、资源重试时更换 canvas、独立位置、八项动作和九方向跟随、减少动画、键盘、边缘和加载失败恢复。此预览不证明正式 DSH 的插件装载、真实音频或火山服务已验收；实机联调须单独执行。

只升级既有音频桥时使用 `npm run setup:call-local -- --audio-only`，前后核对模型与未修改通话流程的文件哈希；该模式拒绝缺失或损坏模型，不顺带下载或替换。运行 `check-setup-call-local.mjs` 验证限定写入和提交失败回滚，再用 `node scripts/check-dsh-call-playback-meter-native.mjs` 验证正式原生桥的播放电平、静音恢复和清空。有效输入另运行 `node scripts/check-dsh-call-input-native.mjs BuiltInMicrophoneDevice`，可将参数换成目标麦克风 UID，省略参数则从系统默认输入开始；该测试只在本机消费采样，不录音、不上传。启动、默认/精确设备切换、关麦切换恢复、无效设备回滚和重连都须验证新的非零输入、实际单声道格式及退出后释放；关麦后仍有帧不能替代这一验收（KB-065）。

最后从原通话 UI 检查长句、停顿、静音恢复、打断、自然结束和设备恢复，并对比视觉禁用前后供应商会话身份。云端完成后的本地播放阶段必须纳入观察；不能用入队 RMS、云端音频完成回执或未播放的 PCM 证明嘴形同步。系统音量问题须另用设置不变的外部播放器比较听感；VPIO 启停会改变麦克风采集处理，不能由前后麦克风 RMS 或桥内 mixer 电平推断其他应用的响度。

语音判停延迟先区分采集、上行排队和云端收尾：读取 `voice/state` 的 `diagnostics.capture.queuedInputSeconds` 与 `lastUplinkFrameAgeMs`，再用公开合成短句测量句尾、最终转写及首个回复音频时间，不上传私人录音或 Main 历史。运行 `check-dsh-call-input-pacing.mjs`，同时注入连续采集和定时器抖动；仅把有限缓存送完不能证明长期无积压。首句建连缓存、普通抖动和 Host 停滞分别验证，见 KB-105。

精灵渲染运行 `check-dsh-call-scene-assets.mjs`、`check-dsh-call-scene-animation.mjs` 与 `check-dsh-call-scene-interaction.mjs`。资源检查读取实际 PNG，校验尺寸与 SHA-256。动画检查覆盖九方向的 16 帧循环、72 种方向变化、眨眼完整性、连续反向、边界抖动、静音和过期电平。交互检查使用真实 React/Radix，验证静态沉浸、模式资源替换、共享 canvas、位置保存、资源失败重试、迟到回执和卸载。当前帧的 alpha 同时用于鼠标命中与透明穿透；检查透明空隙、小数 CSS 尺寸和坐标原点。浏览器检查实际立绘、悬浮图集与模式切换，原生检查 WKWebView 的画面和窗口外指针跟随。程序检查通过与实际窗口验收分别记录。

通用应用控制运行 npm run check:agent-desktop，验证官方程序、参数解析、禁止能力、会话目录、进程取消和无障碍引导。真实 Web/Desktop 须另验启动无弹窗、用户授权、同 Host 复查、应用观察/输入/语义点击与回读；不申请录屏或自动化权限，不重放授权前动作。

调用 `ctx.remote.session` 时，Client 必须同时注入 `remote` 和 `remote.session`；仅提供普通对象替身会掩盖缺少父服务或子服务声明的真实 Cordis 权限错误。发送能力必须在实际页面走到原生主会话并核对消息，不能只凭 RPC 函数存在或构建通过判定可用。

### 2. 启动与装载

```sh
dsh --profile web --no-open --port 3080
```

Profile 的本地 `link:` 只保证新进程解析到当前源码，不会让已运行的 Host 重新执行 ESM。修改 `dsh/index.js`、Host 工具或消息生产逻辑后必须重启 Host；Client 脚本即使已经刷新，也不能作为 Host 已更新的证据。RC.2 中通过 Super DSH 停用后重新启用插件也不能替代该步骤，须回读新增或变更的 Host 接口（KB-025）。

确认：

- 页面没有 `Failed to load plugins`。
- Loader entry 为 active，没有等待未声明服务。
- 控制台没有重复注册、渲染边界或未处理 Promise 错误。
- 禁用/启用后旧 registration、监听器、样式和对象 URL 都已撤销。

### 3. 浏览器端到端

家庭环境恢复先运行 `node scripts/check-home-environment.mjs`、`node scripts/check-home.mjs` 与 `node scripts/check-home-climate.mjs`。空调另验同名不同房间、默认目标、HA 的运行模式与启停映射、温度单位/范围/相对调整、风速/扫风组合，以及后续回报覆盖前一步参数、瞬时匹配后回退、部分失败停止后续服务、取消及未确认不重发。实机仅控制用户指定房间，保存原参数，逐项回读后恢复；关闭状态会隐藏原运行模式，必要时先开启一次读取再测试，避免反复启停；设备新增须核对集成更新预览中的新增与移除数量。实际验收从本机 HA VM 停止状态在原 Main 发起查询，核对 UTM 真正启动、HA API 授权和设备状态；再执行明确的低影响控制并恢复原值。分别挑战多候选、远端 HA 不可达、401/403、运行中但服务未就绪、取消及卸载，确保没有误启动、凭据输出或迟到控灯。首次安装与扫码授权属于独立人工验收，不能由 `guide` 返回和网页打开宣称完成（KB-069）。

UI 或 Host/Client 改动至少验证：

- 首次加载与硬刷新。
- 插件启用、禁用、再启用。
- 正常输入、空输入、快速连续操作、删除与取消。
- 发送前预览、发送后 transcript、刷新恢复。
- 逻辑会话轮换后，当前会话、归档历史和只读查看互不串位。
- 纯文本模型和视觉模型的能力边界。
- 真实工具调用、工具失败和恢复路径。
- 解析期认证 gate 同时覆盖“认证先于 `DOMContentLoaded` 完成”和“认证晚于页面挂载”两种顺序；最终状态必须与阻断 DOM 一致，不能只断言请求成功。
- WebSocket 来源围栏必须用真实浏览器握手验证；不能假设 opening handshake 一定携带 HTTP Fetch Metadata 请求头。
- 由 SSE/事件流驱动的一次性凭证自动生成必须验证过渡态，尤其是“记录已落库、长连接尚未上线”的时间窗。

使用稳定的 role、可见文本和 `data-slot` 定位；不要把构建哈希类名写进测试。视觉回归同时检查几何值和截图，避免“DOM 存在但被裁切”。设置内的 Portal 菜单必须在外层设置打开时检查截图；option 存在、键盘保存成功甚至命中测试通过，仍可能是菜单被设置层盖住而外部 pointer-events 被 primitive 禁用（KB-059）。

悬浮角色的透明区回归须在同一动画帧对照实际 WebGL alpha 与 `elementFromPoint`，覆盖三个角色、50%/100%/200% 及非整数缩放、内部孔洞、悬浮/沉浸切换和卸载恢复。透明处放置底层按钮，以真实鼠标验证点击穿透、不悬停、不拖动；有图案处验证拖动及轻点动作互斥。尺寸按钮与百分比标识同时核对计算样式中的颜色、高度和截图，不能只断言共享类名（KB-074）。

### 4. Session 与模型证据

队列恢复运行 `node scripts/check-partner-queue.mjs` 和 `node scripts/check-home-readiness.mjs`。验证伙伴协调层的失败后续、连续三轮失败暂停、取消、停止与 Host 重启后保持暂停、排队项编辑（含图片）与删除，以及 HA 实体迟到与写入不重放。Desktop 上的同一行为由 `scripts/check-desktop-runtime.mjs` 在官方 Agent 循环上验证。普通项目会话的队列是官方的，`node scripts/check-queue-recovery.mjs` 在官方驱动上核对默认不应用的可选项目会话队列补丁（D-091、KB-230）：它仍与运行时里的官方文件匹配，补丁版失败后续跑、第三次失败与等待中停止或删除即停、卸载保留排队，官方版不续跑。

对消息链路至少回答四个问题：

1. 原始 transcript 写入了什么事件？
2. `session.surface` 当前保留哪些事件？
3. `session.deriveMessages()` 实际返回哪些 content blocks？
4. 模型请求、工具轨迹和最终 `turn/end` 是否与预期一致？

仅看到最终回答不算证明；错误可能被模型文本兜底掩盖。检查会话日志中的 tool result、模型标识和完成原因。

外部任务桥还应验证稳定输入 ID → inbox claim → 精确 turn → 终态的关联，混入普通文本和其他插件任务，证明不会误取“最后一条回复”。重传测试必须覆盖消息已被领取之后，因为 Inbox 的重复 ID 检查只覆盖仍在排队的项。若新增 Session 事件词汇，必须走真实持久化读取边界验证；内存 `Session.create()` 不执行未知事件兼容围栏（KB-053、KB-054）。

语音媒体分层验证：签名/空房间 Start→Stop 只证明控制 API，不证明麦克风、打断或双向音频。`scripts/check-dsh-call.mjs` 使用安装版本的真实 Session/Inbox 验证桥接边界，并用可控 Promise 挑战晚返回的权限与 Start。真实浏览器测试须另外确认首个远端音频帧、工具运行时继续交谈、同一主会话的工具/skill 轨迹及挂断后设备释放。缺少麦克风授权时保留未验收状态。

Call 结果交付还需运行 `check-dsh-call-delivery.mjs`：分别注入模型快照失败、通知请求不确定、静音、三任务同时完成、连续用户打断和旧 round 回调。必须验证业务答案后产生字幕不增加 next-step，查询不创建新任务，已经触发的通知经过反复打断、缺失回调和持久恢复仍只发一次。发送前磁盘失败不得先通知；发送前静音可以撤回待播，发送后静音不可重新入队。控制接口实验只证明长结果与摘要提示受理；真实验收须另查口播长度、用户要求停止时的行为和人格语气（KB-061、KB-062）。

播报时机还需挑战：ASR started 后长停顿未定稿、定稿后慢回复、云端音频 done 但本地静音尾包仍在播放、准备落盘时重新开口、连续多结果和优先结果。真实浏览器使用合成静音 AudioBuffer 验证队列占用到 onended，不能用音量代替播放完成，也不能用云端 done 代替本地消费。进度验证 running/queued 分开、队列变化不主动播报、主动查询仍可读取；任务时间必须断言等于原生领取和结束事件时间。

主动查询必须与自动通知交叉验证：查询得到终态结果并交付后，再进入超过通知冷却时间的空档，确认该结果不再播且浮球待播数减少；同时保留未查询的结果。另测查询时仍在运行、函数批次未齐、最后由其他工具回执触发整批发送、发送或持久化失败、旧话轮、同源别名及冷加载。不要把 provider.reply 无异常返回或单个工具结果已缓冲当作整批交付成功，也不要在重试时重新用当前任务状态扩大原查询的消费范围。

安静聆听修改还须运行 `check-dsh-call-attention.mjs`，验证工具参数、同批静默优先、重复调用、真实 partial 是替换文本、定稿分段与唤醒问题边界；注入云端切换失败、迟到 FC/音频、原生答案预览与安静竞争及旧回执，确认麦克风 track 保持、旧运行代次不复活、静默结果不自动补播。自然语言控制须另用真实语音模型验证直接命令、委婉表达、引用、翻译、否定和对别人说的话，并检查工具调用、持久状态与运行代次，口头承诺不算生效。文本语义与真实音频输入分层验证，手动按钮另验选中状态及采集保持。提供方控制参数必须核验正确嵌套和实际媒体行为，HTTP 成功不等于热更新生效（KB-065）。

抖音语音意图另用 `node scripts/check-dsh-call-douyin-routing.mjs --live-voice` 验证打开、绝对/相对音量、抖音静音、Eva 静默及纯解释。该检查连接已配置语音服务，使用公开合成短句，不接真实 Main 或执行应用动作。应持续发送实时尾静音直到回合结论；在 ASR 定稿后停止 PCM 曾导致部分样本只有转写而没有工具或回答，按实际采集保留持续帧后六类通过。此层成功仍须由真实 Host 验证前台焦点与音量回读。

间歇性模式问题先对照实际账本和提供方轨迹：ASR 定稿、命令入口或模型 FC、旧代次/反向命令拒绝、实际 applied，不能只看字幕推断模型行为。本地待机无云端工具；正常对话提示须明确当前真实状态，人设和任务快照在唤醒后恢复。用 `node scripts/check-dsh-call-listen-voice.mjs --live-voice` 检查直接命令、复杂语义、否定、解释及应用静音；保留“假静默”历史挑战模型，校验零确认音频、Provider 关闭、持久模式、客户端状态和新会话恢复。`--case <id>` 只重跑未通过的用例，连接失败须保留错误，不算语义通过。成功样本不能替代对历史失败的证据说明。

3.0 媒体还须运行 `check-dsh-call-audio.mjs`。输入 PCM16 与输出 PCM float32 分别验证；音频 delta 缺少回复 ID 时先继承 started 的有序流身份再做围栏。原地更新 ACK 无可靠请求关联，取消等待不得释放仍在途的更新槽。真实同源浏览器需验证接通、静默、唤醒、通知及关麦恢复；空 WebSocket 建立不代表整个链路可用（KB-066）。

唱歌与连续播放需挑战新回复生成时上一段尚未播完、主动打断后的迟到音频，以及渲染线程阻塞后 Worklet 积压。Call 原生音频须区分云端 audio.done 与本机 dataPlayedBack；验证取消后旧完成回调不结束新回复。阻塞 Host 时丢弃过期采样，刷新或关闭页面不应停止原生采集；非法帧和真正洪泛仍关闭，并验证 Client 与 Host 记录具体原因。云端曲目覆盖、音频完整下发、浏览器排队和实际听感分别验收，不用模型对中断的自述替代链路证据。

唱歌结束状态另验：cloud done 后仍有静音尾包、多个回复交叠生成、生成中队列暂时见底、主动停止后新回复已播放才收到旧 canceled ACK。只有所有生成结束且实际 onended 排空才显示完成；停止、静默、挂断即时撤销未完成状态。云端实验分别统计原始与转发音频字节、有效 PCM 时长及生成结束，重复同一曲目与音色，不能将一次仅文字长、音频短的结果归因于固定音色限制，也不能用收到歌词证明整首已经合成。

歌词完整但唱歌断音时，先用合成点歌加连续数字静音隔离麦克风因素，核对输出开始之后有无 ASR started、清空和取消。将同音色普通讲话、同曲重复、默认语速及另一音色作为独立对照；原始与转发 PCM 一致而时长已不足时，先归到上游生成边界。Main 只存非空定稿，无法排除空识别触发的清空；历史没有逐事件证据时不强行归因。原生重放按流式节奏送包，整段同步灌入可能触发管道积压保护；以实际 mixer、全部 played 回执和队列归零验证消费，不把提交至完成的冷启动耗时当作 PCM 时长。见 KB-066。

接通却无识别时，先在输入设备面板核对实际设备名称与音量，再用原生诊断脚本和 Host 日志核对音频进程、Worker、采集状态、帧数与峰值，再判断服务端 ASR。持续有帧但全零不是有效声音；系统默认设备与用户期望可能不同。真实页面须验证精确选择设备、有效音量与转写恢复，以及刷新后记住选择、关麦时选择不采集、挂断后无设备占用。不要用合成 PCM 直送云端的成功替代真实麦克风验收。

本地待机改动先核验原生组件与模型哈希；只有组件变化或缺失时运行 `npm run setup:call-local` 更新签名组件，再运行 `check-dsh-call-local.mjs` 与 `check-dsh-call-wake.mjs`。后者使用离线模型、公开合成句和加速静音回放，先检查合成 WAV 非空且有有效采样，并覆盖中英文名称、旧表对照、真实 Worker 热更新与失败恢复。`check-dsh-call-wake-config.mjs` 覆盖配置回退及启动期间命中竞争；真实页面另外验证启动、设备选择、刷新、无页面待机、手动恢复、完全关闭。核验待机云端连接为零、背景转写未增加及退出后原生进程消失；记录墙钟持续时间，不能把加速回放写成真实长时运行。

3.0 参数和控制边界还须运行 `check-duplex-config.mjs`：检查组合校验、密钥不进入摘要/浏览器、JSON 与 UTF-8 分片、上下文预算、正常打断权限、迟到回执及播放回收。已删除的手动调试操作必须在调用 Provider 前拒绝；问候、任务播报和上下文同步仍需覆盖正常业务路径。Hub 保存前的验证接口只读合并拟保存字段，不能为验证先写磁盘；错误组合必须允许用户修改后恢复。真实设置页另验分组、下拉 Portal、错误后恢复和保存，唱歌、搜索和具体音色效果另行验证（KB-066）。

长通话诊断须将 JSON 解析失败与 packet/音频播放异常分开，保留错误类别、事件类型、播放队列时长和当前回复身份，避免持久化凭证、整包音频或无关历史。回归应增加合法音频快速到达超过播放预算、清空后的恢复、连续 32 次打断及迟到 text.done；同时沿 Provider → Client 重放，避免 stub 掉真正丢弃定稿的边界。历史只有统一报错时，区分已复现路径和本次事件的确定归因（KB-066）。

任务桥验收另覆盖同一 turn 消费多条输入并共享一个结果：通知至多一次不等于播报内容不重复，整批摘要也必须受预算约束。停止长命令须核对实际取消信号和工具退出，不把下一步提示或 Inbox 消息搬移当作取消。工作台写入须验证明确语音任务与被动字幕的身份差异，业务失败或取消不得仅凭 turn/end completed 判为成功；修复前先核验官方 cancel 对整个轮次及待办输入的影响范围（KB-062、KB-067）。

`check-call-task-controls.mjs`（依赖补丁版 `dsh-agent-loop`，伙伴系统第 1 期已移出 `npm run check`，A-123）验证任务列表、指定取消、共享范围确认、重复与迟到目标、原生 AbortSignal 到测试进程退出，以及真实工作台工具的语音写入与越权拒绝。Host 服务的可选依赖须使用可卸载的 Cordis 服务，不能只信任消息自报的插件名；授权绑定当前轮次的持久输入，正常挂断不撤销已受理工作，取消与下一轮则不可沿用。另以公开合成语音检查模型是否选择正确专用工具；参数 schema 看似充分也可能漏掉可选授权位，不能只测试手工构造的完美 Function Call（KB-067）。

音色试听还须运行 `check-voice-preview.mjs`，覆盖参数与来源校验、float32 转 WAV、生成超时、请求替换、响应断开、卸载、迟到音频与缓存上限。真实设置页检查未保存选择可播放、上一个/下一个连续试听、生成中停止、播放中关闭、重新打开后不自动播放；用原生 audio 的播放进度与截图验证，并比较已保存配置和 Call 账本，避免试听误开正式通话或持久化草稿。

## 完成标准

应用控制验收使用当前版本的 agent_desktop_help 与真实 Host 工具；先观察再选择目标，覆盖失效引用、歧义、不支持的语义动作、未知回执及取消。单独终端的权限成功不证明 Desktop Host 已授权。汽水/抖音未暴露的播放或收藏状态保持未知，不根据点击、数量或进程存在推断完成，也不加入视觉或物理输入兜底。测试仅执行用户授权的应用动作。

涉及语音回答原生问题时，运行 `check-dsh-call-questions.mjs`（依赖已删除的提问预览补丁，伙伴系统第 1 期已移出 `npm run check`，A-123），执行同版本 Remote 监听器、PendingQuestion 和原生 QuestionFlow，验证“预填可见 → 展示时间 → 同一卡片结算”，并挑战手动编辑、取消、组件卸载、隐藏页面、挂断、旧请求和重复工具调用。额外注入无新字幕的麦克风能量波动、重复字幕，以及暂停后提交当前手动草稿，避免只验证理想静音环境。修改补丁清单时，可用 DSH_QUESTION_PACKAGE 指向从已核验旧补丁还原的原版包测试候选清单；安装后必须再用默认路径验证真实部署包。不能只 stub 一个 `answer()` 就认为卡片草稿已更新。语音预填补丁安装前后校验全部文件哈希；升级不匹配时停止安装。真人慢速口述、改口和停顿的判断属于独立语音模型验收，隔离 DOM 通过不等于现场浏览器与音频通过（KB-064）。

修改语音结果交付策略时，用真实 Session/Inbox 验证 `dsh_call_result` 的 Agent、上下文、领取轮次、终态与批次原子性；不能用原生 completed 代替业务成功。回归必须混合明确控制、查询、失败和未确认结果，包含共享 turn 的独立摘要与身份，验证静默控制不占通知间隔、不向背景快照泄露结果、主动查询仍可读、冷加载不补播。实时模型的简短承接与执行模型的语义分类是另一个验收边界（KB-062）。

语音工具协议修改还须运行 `check-dsh-call.mjs` 的版本混用回归：旧 Host/新 Client 在 status 阶段停止，不申请麦克风或分配房间；新 Host/旧 Client 在 prepare 阶段拒绝；预检被取消不得晚到后继续准备。检查实际 session.create 的 tools 字段与 Client 一致。部署前确认主会话 turn/end、无活动通话及未完成任务；独立进程的冷读 inspect 可能补内存合成结束事件，应使用同版本持久化 readFrom 的实际事件尾判断，不能把合成 turn/end 当作 Host 空闲证据；重启 Host 后再交付，不能让用户在新旧两套契约混用时继续测试（KB-025）。

答案所有权另运行 `check-call-answer-owner.mjs` 与 `check-dsh-call-delivery.mjs`，注入委托前待播音频、受理前后继续生成、缺失 cancel ACK、混合查询、未知受理、打断后迟到承接和新话题。`DSH_ROUTING_CASES=calculation,meal node scripts/check-context-live-voice.mjs --live-voice --ownership` 用公开合成语音连接真实模型，检查直接计算、模型即兴承接及隔离结果 TTS；不连接真实 Main 或读取饮食记录。加上 `--pure-filler` 可挑战承接是否完全不提任务；该文风约束在真实模型中尚未稳定通过。此检查不代替真实麦克风、任务执行和真人自然度验收。工作台授权另用 `check-call-live-continuity.mjs --live-voice --workbench` 验证两轮创建/受理/结果/追加及精确关联；用 `DSH_ROUTING_CASES=workbench-create,workbench-query,personal-memory` 验证写入、查询和个人记忆的目的地边界。测试只产生虚构回执，不操作真实 Main 或业务记录。

取消回归另将错误类型、额外字段和缺参的真实 Function Call 包送过 VoiceClient → calls/events，确认返回 invalid、不重试网络批次、不挂断；随后更正参数应可继续取消。用超过一页的两个原生 Inbox 队列测试 queued/running/all，注入取消后的 flush 与回执写入失败，再提交新任务并重放旧调用，验证新任务保留。`node scripts/check-call-task-controls.mjs --live-voice` 可显式连接已配置 Seeduplex，发送公开合成语音验证模型选参与隔离原生队列；它不代替真实麦克风和用户 Main 的页面验收（KB-067）。

- 根因得到解释，改动位于正确边界。
- 正常、失败、刷新和禁用恢复路径已验证。
- 无插件装载错误、无未预期模型内容、无持久化丢失。
- 已执行项目技能要求的学习审计，必要时更新知识库与回归测试。

米家自治接入的运行真源是 [包内技能](../../../packages/dsh-home/skills/mihome-manage/SKILL.md)，开发知识库只记录对应版本、失败根因和验证依据。新增适配先运行 check-home-devices 与新增隔离 HA 检查，再经 [独立维护执行器](../../../packages/dsh-assistant/skills/dsh-plugin-maintain/SKILL.md) 验证完整候选。验收同时保留原 Main 的 skill/read/tool 链、请求/回读/恢复记录及真实语音转写到同一 Main 的证据；文字入口不能替代麦克风验收，加热器接入不自行开启。

## 学习审计

每次任务结束前，开发 Agent 主动审视本次的实现、失败尝试、诊断和验收结果，并在同一任务中完成以下判断与更新：

1. 筛选能够跨任务复用的 API 契约、故障根因、失败机制或回归方法，排除仅从代码即可读出的事实和一次性运行状态。
2. 用源码、官方契约和实际验证证据核对候选结论，写清适用版本、成立条件、失败边界与尚未验证部分；猜测继续留在调研，不进入知识库。
3. 按职责更新真源：产品决策进入系统架构，单插件行为进入插件说明，非显然技术经验进入知识库；优先修订现有条目，必要时同步回归方法。
4. 检查正式文档能否脱离本次报告和历史调研独立使用，删除对忽略产物的链接依赖。没有新知识时结束审计，不制造条目。

`output/` 保存本地报告、诊断、截图和原型，`.playwright-cli/` 保存浏览器测试产物，两者均不纳入 Git。学习审计是 Agent 的证据判断与知识提炼，不是自动归档程序，也不把原始报告、会话标识或日志复制进正式文档。调研完成后保存在 `references/research/`；正式文档只维护经验证并采纳的结论。

语音连续追问回归还须区分“已说等待”和“已受理任务”：核对当前输入后的新任务及回执，不能仅看语音转写。规则与任务快照共用更新协议，均等待语音空档；检查 ACK 超时、迟到确认和更新期间到达的结果，不能用取消占位重试掩盖缺失确认。真实模型风格测试用无个人数据的虚构场景，包含首次委托、指定结果和后续追问；离线通过与真人自然度分开报告。

语音问候与退回待机改动须运行 `check-call-social.mjs`（attention 回归包含）及按需的 `check-call-social-live.mjs --live-voice`。后者仅用合成唤醒、简单问题和退出语音，空历史、无 Main；分别检查只唤醒的应声、唤醒后连说问题、语义退出和直接退出。生成完成、原生播放消费完成和真人听感分开验收；完整唤醒缓存改动还须跑长静音后的采集序号边界。

Call 系统窗口的隔离验证运行 `check-call-companion.mjs`、`check-call-desktop.mjs` 与明确模拟端口的 `check-call-native.mjs`。必须对照实际角色截图与新帧身份，保存源码、二进制和 Profile 保护证据；单独的旧帧计数或窗口启动不能证明角色切换。主环境空闲前保留正式窗口、业务数据和已安装 Profile。见 [KB-111](knowledge-base.md#kb-111独立-wkwebview-角色窗口须验证管道读取与真实画布切换)。

工作台浮层与顶栏改动须在隔离预览里实测：真实点击对话框内的下拉选项，并检查候选项中心的实际命中；注入 Desktop 的窗口控件预留宽度，在最小宽度关闭后重新打开对话框，检查顶栏没有越界、根节点没有水平滚动（KB-180）。保留草稿的编辑要测「先输入、外部修改、等订阅刷新、再提交」，断言外部值保留且本次提交没有写入（KB-174）。

工作台主会话的拒绝引导须同时核对「自定义」入口、当前词条名称、归档状态和失败后的零写入。保留含旧名称的会话历史，再改名或归档测试定义，挑战回复是否仍引用历史事实；只匹配入口文字会漏掉错误的词条说明（KB-181）。
