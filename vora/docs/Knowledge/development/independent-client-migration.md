# Vora Agent 独立客户端迁移计划与验收记录

## 执行铁律

**每次上下文压缩后，先重读本节和当前阶段的通过条件，再恢复工作。禁止为精雕细琢反复修改。** 本轮按一个晚上安排，时间预算约八小时。以 2026-12-17 04:24（台北时间）启动计时。到时记录实际结果、未通过项和下一步，保留可恢复的工作状态。

1. 严格按 M0 到 M7 的顺序验收。同一阶段可由多名 Agent 分工。负责人核对全部证据后，才能开始下一阶段。
2. 通过即停止该项工作。只修复阻塞验收、数据安全或实际功能的问题。记录与验收无关的优化建议。
3. 重试须有新证据或不同的解决方法。出现外部阻塞时完成本阶段其他可验证项，报告缺失的环境、权限或决定。禁止降低验收标准。
4. 恢复时核对当前分支、未提交修改、已执行命令及仍在运行的进程。保留用户原有修改。禁止根据旧日志重复启动仍在执行的任务。

2026-12-17 用户授权本轮按 macOS 验收阶段。Windows 继续执行双平台 CI。Windows 的真实账号、授权调用和安装升级验证保留为 Windows 发布前条件。详见[Windows 本机交接](../../../independent/README.md#windows-本机交接)。

## 页面截图验收

每次恢复工作都要复查本节。以现有 Vora Agent 为视觉与交互基准。优先复用自研组件、样式、布局和动效代码。拆除 DSH 依赖时保留可见行为。

1. 每个页面使用隔离数据保存原版截图。记录版本、主题、窗口、缩放与操作状态。
2. 用相同条件截取独立客户端页面。并排核对布局、字号、图标、控件状态和浮层位置。按相同动作核对键盘、焦点和动效。
3. 逐项说明主动设计变更、原因与用户影响。独立列出未迁移的功能和实际缺陷。缺少原版截图或差异记录的页面保持待验收。
4. 验收通过后结束该页面的调整。时间预算和阶段通过条件继续生效。

**当前状态**　2026-12-17 已合并远端主干，M0 至 M4 已通过本轮验收，M5 等待真实账号现场验收。目标架构见[独立客户端架构](../architecture/independent-client.md)。现行发布继续遵循[发布手册](../../release.md)。

**2026-12-18 负责人决策**

1. 本轮只交付 macOS。证书、签名公证和 Windows 暂不处理，相应验收项保留为发布前条件，不阻塞后续阶段。
2. M6 版本不单独发布。M8 在 M6 发行切换前开始，最后一起发布；发布前演练 0.1.8 升级到新版本再回退。
3. 资讯热点封存：保留代码，从预装插件下线，不再作为官方插件支持。M8 只迁移工作台和内容运营。
4. 账号、Hub、偏好设置和插件管理对 `apps/host/plugin-rpc.mjs` 的依赖随 M8 一并移除。

## 交付范围与依赖

交付覆盖 macOS 和 Windows、八个预装插件当前开放的能力、应用设置、桌面更新以及用户实际可用的 DSH 功能。扩展包按兼容矩阵单独验收。恢复语音、开发移动端和通用的第三方 DSH UI 兼容环境单独立项。任何已发布功能的下线都要有明确的产品决策、用户说明和数据处理方式。

```text
M0 baseline --> M1 runtime --> M2 desktop + API --> M3 UI
                                                      |
M7 upgrades <-- M6 release <-- M5 products <------ M4 tasks
```

M4 和 M5 共用 M2、M3 的接口。按本轮执行要求，M4 验收通过后开始 M5，M6 验收通过后开始 M7。M8 在 M6 验收后开始，可以和 M7 并行。旧版安装包和独立客户端使用隔离的数据副本验证。

| 阶段 | 责任范围 | 预算，人日 | 当前证据 |
| --- | --- | ---: | --- |
| M0 | 版本、功能、数据和风险基线 | 计入各阶段 | 通过，见 M0 验收记录 |
| M1 | Host 组合、插件解析、运行时裁剪 | 8–14 | 通过，见 M1 双平台运行记录 |
| M2 | Desktop 12–20，通信与适配 10–16 | 22–36 | 通过，见 M2 验收记录 |
| M3 | 设计系统、应用外壳和页面生命周期 | 12–20 | 通过，见 M3 验收记录 |
| M4 | 伙伴与任务 12–22，宿主用户功能 12–22 | 24–44 | macOS 通过，见 M4 验收记录 |
| M5 | 登录与设置 10–18，业务产品 12–20 | 22–38 | 验证中 |
| M6 | 安装更新 9–16，数据及双平台回归 12–22 | 21–38 | macOS 工程验证完成（待 Windows 实机/签名/更新源切换），见 M6 验收记录 |
| M7 | 选择性更新与持续兼容测试 | 首次建设计入 M1、M6 | macOS 工程验证完成（待 Windows 实机与双平台签名升级演练），见 M7 验收记录 |
| M8 | 业务插件改为 Vora 自带 App | M6 后评估 | macOS 通过，见 M8 验收记录 |

合计约 **109–190 人日**。按熟悉项目、沿用 React 和 Electron 的工程师估算。原有五个非预装扩展全部迁移另计约 12–25 人日。新增 Windows 生成工具的工作量按 M5 设备及运行环境测试范围单列。证书、外部审批等等待时间单独记录。

## 验收记录规则

每个阶段记录提交、运行时锁定摘要、平台与架构、测试环境、操作、预期、实测结果、证据位置和责任人。状态分为待实施、验证中、受阻、通过。失败和未执行项记录原因与恢复条件。跨平台阶段须分别列出 macOS 和 Windows 结果。模拟模型、真实提供方、源码环境和安装包分列。所有必验场景通过后才能标记阶段通过。

原始日志、截图及测试数据库存放在受控测试产物目录。正式文档只登记删去敏感信息的结论和可追溯的构建记录。接口和数据检查同时包含成功、失败、取消和恢复。界面验收使用真实运行的 Vora Client，检查交互结果及持久化状态。

## M0 冻结基线与兼容范围

**工作**

1. 记录当前发行包、上游标签、锁文件、预装清单、插件版本和各平台原生依赖。选定迁移起点与最低支持的旧版本。
2. 盘点首页、导航、设置、右侧面板、快捷键、工具卡片、自动化、文件、终端、MCP、技能、子 Agent、轨迹、预览及第三方扩展。每项登记旧入口、目标入口、依赖、数据和验收场景。
3. 建立空白、访客、已登录、长期伙伴、普通对话、项目任务、Codex、带附件和已压缩会话的脱敏样本。记录每类对象数量、关联与内容校验值。
4. 核对客户端存储分区、应用 ID、URL 协议、系统密钥访问、用户自定义 Profile 和插件目录。定义新版配置映射及冲突处理。

**通过条件**

- 每个已发布入口均有迁移负责人和测试场景。拟下线和未支持的入口单独列出，并获得明确决策。
- 旧版能打开样本并继续指定任务。副本可独立恢复。测试环境无法写入日常用户目录。
- 生产基准与历史测试基准分开记录。本次评估基于产品 `0.1.7`。纳入 `0.1.8` 时复核平台原生文件裁剪、构建目录与 tarball 文件清单。

### M0 验收记录

2026-12-17，迁移负责人 Codex 核验通过。提交和依赖摘要见[发行基线](independent-client-release.md)。最低迁移版本为 0.1.7。生产基准为 0.1.8。

1. [入口清单](independent-client-inventory.md)登记负责人和验收场景。保留已发布入口。通话维持关闭。六个非预装包按安装情况保留。自定义 Profile 和冲突处理见[数据映射](independent-client-data.md)。
2. 在 macOS arm64 使用 Node.js 26 执行 `node vora/scripts/independent-client/baseline.mjs`。脚本从生产提交提取旧模块。macOS 沙箱仅允许样本进程写入独立临时目录。测试结束后删除副本。每次运行输出当次数据的 SHA-256。
3. 空白、访客、模拟登录、媒体、资讯及工作台样本通过复制与重开校验。[伙伴、对话及项目](../../../scripts/independent-client/fixtures.md)保留三条引擎关联。模拟 Codex 在同一项目线程增加两条消息。原始记录校验值保持一致。
4. [原生会话测试](../../../scripts/independent-client/native-session.mjs)通过已安装的 0.1.8 启动 Host。固定响应模型完成一次带文件的请求和一次压缩。新进程从副本继续同一会话。消息从两条增加至四条。原始目录、历史、摘要及附件校验值保持一致。
5. 已核验八个发布包、macOS 安装版及 Windows x64 的文件裁剪规则。M1 验证双平台独立 Host。M2 处理 URL 协议差异。M4 验证 Windows 项目盘符路径。M6 验收真实账户、系统密钥及两平台安装升级。

## M1 独立 Host 与可发行的运行时

**前置**　M0 的版本清单、预设与插件清单已确定。

**工作**

1. 在 Vora 目录维护独立 Profile、锁定文件和构建入口。按[运行时组合](../architecture/independent-client.md#4-独立运行时与安装包)选择服务。保留必要的全局工具禁用项和四套预设。
2. 把源码实验固化为仓库测试。使用固定响应模型、真实 DSH 引擎和临时数据目录。检测引擎服务、活动插件、加载模块和路由。
3. 将预装插件安装到 Profile 能解析的位置。生成 macOS 和 Windows 各自的运行时目录。校验原生文件、协议资源和许可证。禁止从开发仓库或全局包目录补齐依赖。
4. 在持续集成中检查依赖声明、运行时实际加载及产物。加入故意带入官方 UI、缺少必需模块和引擎版本不兼容的失败样本。

**通过条件**

- 两个平台的独立运行时都能离线启动。八个预装包按清单激活。每个声明为可用的服务通过能力调用。通话保持当前暂停开放状态。
- 官方页面、渲染器、模块加载器、目录选择 UI 和静态前端服务的加载记录为零。发行目录中官方 UI 包、页面资源及其构建副本为零。缺失依赖时测试明确失败。
- 九项 RPC 与下文实验一致。新建伙伴发送成功，重启后沿用同一引擎会话。四套预设各自检查工具、权限和默认模型。重复加载同一工具时测试失败。
- 在不带 Vora 修改的上游源码上完成构建，预装包无需 `VORA-PATCH(preinstall)`。产物保留可追溯的依赖摘要和版本信息。

### M1 验收记录

2026-12-17，迁移负责人 Codex。[构建步骤](../../../independent/README.md)使用发行清单的 DSH 上游提交。独立安装清单声明预装插件，DSH 从该清单解析模块。用户目录仅存储可写 Profile 和应用数据。测试使用独立临时目录、模拟账号和固定响应模型。

| 范围 | 实测结果 |
| --- | --- |
| 本机 macOS arm64 | 两次启动各加载 2,184 个文件，八包激活，官方页面及渲染器加载数为零。九项基准 RPC 均通过。额外创建工作台空间并投递任务。重启后沿用同一伙伴、业务会话和引擎会话，回复从一条增加至两条 |
| 四套预设 | 权限为 workspace-write 和 ask。默认模型为 deepseek-official/deepseek-flash。standard、minimal、cordis、ptc 各注册 41、8、40、39 项工具。ptc 仅向模型提供 run_code |
| 产物检查 | 本机构建的 mac-arm64 目录含 518 个包，win-x64 目录含 516 个包。两者均通过依赖声明、主入口、平台文件、协议、许可证和官方 UI 排除检查。精确文件摘要见各自 runtime.json |
| 失败场景 | 故意引入官方 UI 及其副本、缺少模块、错误引擎版本、重复工具、错误插件版本、越界链接等均触发失败 |
| 双平台 CI | [运行记录](https://github.com/rightkey-studio/vora-agent/actions/runs/49899946557)使用已提交代码，分别在 macos-15 arm64 和 windows-2025 x64 构建。两项任务均成功。两个平台各自完成产物检查、失败场景、离线启动和会话恢复 |

源码实验中的 message-quotes 只有浏览器行为。其 Host 入口为空。构建清单移除该注册，M4 由 Vora 实现消息引用。四个传输与协议包的 Node 入口采用上游的 Node 构建配置。上游将其安排在客户端编译阶段。运行时仅包含 Host 所需代码。

## M2 独立桌面进程和客户端 API

**前置**　M1 提供可独立启动的运行时及失败诊断。

**工作**

1. 创建 Vora Electron 主进程、preload 和本地页面入口。实现单实例、窗口、系统菜单、托盘、深层链接、文件拖入、启动失败提示及退出协调。
2. 建立受限通信。实现运行时就绪、认证、版本协商、能力查询、取消、重连、上传、下载、媒体范围请求和终端流。
3. 为任务、伙伴、模型、工作区、设置、审批、插件和业务 RPC 定义类型与错误。把 DSH 特有的事件与版本差异放在适配层。
4. 验证真实任务从应用发起到工具审批、停止和重启恢复的完整路径。覆盖断网、Host 崩溃和协议版本不匹配。

**通过条件**

- macOS、Windows 从安装目录打开 Vora 窗口。标题栏、拖动、缩放、托盘、系统快捷键、文件选择与协议回调均可用。退出后无本次进程残留。
- 未认证请求、非授权窗口和越权项目操作得到拒绝。渲染进程、日志和错误报告不含密钥、认证 Cookie 或启动凭据。
- 发送后立即断开连接，再启动 Host。客户端恢复原任务、消息和草稿。重复请求只执行一次。未知结果在界面明确显示并可查询。
- 模拟客户端覆盖每种调用的成功、取消、超时和非法参数。真实桌面客户端能播放本地媒体、处理大文件并中断传输。停止任务时解除等待中的审批。

### M2 验收记录

2026-12-17，迁移负责人 Codex。依赖基准沿用 M1。新增 [Host 进程](../../../apps/host/README.md)、[窗口](../../../apps/desktop/README.md)、[任务页](../../../apps/client/README.md)、[客户端 API](../../../packages/client-api/README.md)和[适配器](../../../packages/runtime-adapter/README.md)。目录安装使用 Electron 44.7.0。应用校验运行时摘要和协议版本，使用独立的数据目录。测试入口使用临时账号与固定响应模型。

| 范围 | 实测结果 |
| --- | --- |
| 本机 macOS arm64 | 安装目录中 17 项窗口检查通过。验证标题栏、窗口移动、缩放、托盘、菜单快捷键、第二实例协议激活和窗口权限。原生文件面板验证打开与取消。成功选择由固定测试文件验证 |
| 业务操作 | 桌面交互触发发送、审批、停止、异常断开和恢复。相同发送 ID 只执行一次。恢复后读取原任务、草稿和消息。真实终端在隔离工作区输出固定文本并拒绝其他工作区访问 |
| 客户端 API | 47 项操作分别覆盖成功、取消、超时和非法参数。文件授权测试检查范围读取和越权。真实窗口播放音频并中断大文件传输。协议错误、未认证请求、外部窗口与错误摘要均被拒绝 |
| Windows x64 | [Windows x64 原生任务](https://github.com/rightkey-studio/vora-agent/actions/runs/49907698738/job/153811964727)通过。真实终端使用 cmd.exe。项目路径采用平台绝对路径规则 |
| 版本核对 | 两个平台均使用 `e4ed391505`。GitHub 的 macOS 运行器容量不足。本机从提交归档重新组装 macOS arm64 目录，Host、IPC 和原生窗口检查全部通过 |

## M3 统一设计系统和独立应用外壳

**前置**　M2 的客户端 API 和页面入口可运行。

**工作**

1. 更新组件共享规则、包扫描和样式检查。实现 Vora 字体、字号、行高、字宽、语义色、玻璃、壁纸、图标、动效与减少动态效果。
2. 建立 Button、Input、Select、Menu、Tooltip、Dialog、Toast、滚动区域和统一浮层。复用无障碍基础库。迁移输入框、消息和工具卡片共用部分。
3. 建设主导航、页面注册、设置容器、快捷键、全局通知、错误恢复和伴随面板。把页面注册从 Assistant 移交给应用。
4. 迁移旧导航偏好及面板 ID，保留用户的排序与隐藏状态。移除官方 DOM 选择器、插槽和样式回退。为界面检查加入故意违规的测试样本。

**通过条件**

- 客户端构建依赖中没有官方 UI、官方客户端入口或模块加载器。移除 DSH 全局样式后所有页面仍可独立显示。
- 在两种主题、1024×700、1280×800 和大窗口检查中英文、长名称、缩放、滚动与键盘操作。分别测量正文、标题、数字、菜单和弹窗的计算字体与行高。
- 核对菜单展开、关闭、悬停和页面切换的实际动画。减少动态效果设置生效。Esc 优先关闭最上层界面，关闭后焦点回到触发控件。
- 伴随面板打开时，内容解析的输入框、错误提示和主操作仍可触达。窄窗口可切换完整伙伴页并恢复原草稿。多次启停插件没有重复入口或遗留监听。

### M3 验收记录

2026-12-17，迁移负责人 Codex。沿用 M2 引擎和 Electron，使用 Vora 的 npm 锁文件。构建器检查渲染依赖图，安装目录只包含编译结果和字体、授权文件等资源。错误样本覆盖宿主加载器、官方页面、样式回退和手写选择框。69 项测试通过。macOS arm64 安装目录使用固定模型，17 项桌面检查通过。[Windows x64 安装目录验收](https://github.com/rightkey-studio/vora-agent/actions/runs/49912852195/job/153830482516)通过。提交 `7f2b673f9b`。

[页面验收](../../../independent/README.md#独立页面验收)在 macOS 无头 Chromium 上运行真实页面和固定数据。原版使用迁移前的 Vora Web 预览。对照文件存放在本机 `vora/output/m3/index.html`。测量结果在同目录的 `measurements.json`。原版与独立版对照覆盖首页、更多、伙伴、设置、解析、错误提示和伴随面板。伙伴使用 1024×700 浅色，其他使用 1280×800 深色，中文，100% 缩放。

- 1024×700、1280×800、1600×1000，中英文和两种主题共 12 组通过。检查长名称、浮层关闭顺序、焦点恢复和反复注册。另测 760×600、120% 缩放和多行输入滚动。
- 正文、菜单和弹窗的首选字体为 Google Sans Flex，13px，行高 19.5px，字宽 92%。解析标题 20px，行高 27px。数字快捷键使用 IBM Plex Mono，13px，行高 19.5px。
- 菜单打开 200ms，关闭 130ms，悬停移动 180ms，页面切换 240ms。减少动态效果后菜单淡入 120ms、淡出 100ms，悬停取消位移，页面取消进入动画。

**主动设计变更**

1. 伴随面板使用右侧独立列，给解析按钮、输入和错误提示留出可见空间。宽度不超过 880px 时切换完整对话。返回后保留草稿。
2. 任务栏在连接异常时显示状态，提供刷新、草稿状态和发送结果查询。用户可以核对未知结果，避免重复发送。
3. 设置容器增加减少动态效果开关。窗口和弹层共用该偏好。

**尚未迁移的功能**　[页面差异表](../../../apps/client/README.md#视觉基准与差异)列出当前入口。M4 负责伙伴管理、任务和运行时页面。M5 负责账户、插件管理、完整设置和业务页面。各阶段重新验收对应页面。语音沿用交付范围约定。

## M4 伙伴、普通任务与宿主用户功能

**前置**　M2、M3 已提供通信、设计系统和页面容器。

**工作**

1. 迁移伙伴、项目、普通任务、草稿、时间线、输入、队列、引用、附件、历史搜索和记忆管理。维持各对象的原有身份和数据归属。
2. 将审批、用户提问、工具执行、运行轨迹和错误恢复接入 Vora 消息呈现。验证 DSH 与 Codex 的引擎切换、上下文压缩与重新打开。
3. 按 M0 清单交付自动化任务、工作区文件、终端、后台作业、技能、MCP、子 Agent 与其他保留功能。补齐对应的事件回放和端到端测试。

**通过条件**

- 首次发送、连续发送、插话、排队编辑、移除、停止、重试、重启和压缩后继续均保持消息顺序。原始事件回放和用户时间线相符。工具结果的上下文重写不会重复展示。
- 用两个伙伴、一个普通对话和两个项目检查记忆与目录隔离。执行 DSH → Codex → DSH 交接，历史关联、实际模型和待切换状态均正确。缺少 Codex 时给出可操作的恢复入口。
- 验证允许、拒绝、提问、超时、关闭和重复回答。拒绝或取消后检查实际工具副作用。本轮在 macOS 完成真实提供方对话与授权工具调用。Windows 在该平台发布前独立验收。
- 在授权目录查看文件、观察变更、运行并停止终端任务。定时任务在重启后恢复，触发一次只生成一次执行。M0 中保留的入口逐项通过。

### M4 验收记录

2026-12-17，迁移负责人 Codex。macOS arm64 使用独立 Host 和临时项目。Vora 的 DSH 引擎通过 DeepSeek 账号发现 2 个模型，完成真实回复。测试专用工具经一次审批后返回随机值，模型回复包含该值。Codex app-server 通过本机登录发现 9 个模型，完成真实固定文本回复。Vora 积分入口沿用旧版未开放状态。测试使用各服务自身登录态。API Key 只是一种认证选项。

Windows x64 真实提供方验证需要在该设备上已有可用登录或独立测试授权。禁止把本机凭据、用户数据或模型会话上传到运行器。

macOS 已验证两个伙伴、普通任务和两个项目的记忆与目录隔离。固定模型配合本机测试进程覆盖 DSH → Codex → DSH、压缩、重启、插话和队列。使用真实 DSH 审批和提问服务。只有允许一次的调用写入了测试标记。拒绝、取消、超时和重复回答均未追加标记。

真实 MCP stdio 测试覆盖工具发现、调用、断开通知和注销。调度测试在独立进程重启后核对单次投递。原生窗口测试覆盖文件变更、终端中断、浏览器释放和项目移除。测试步骤见[独立运行时](../../../independent/README.md#m4-验证)。

本轮 macOS 通过。桌面自检 22 项通过。主题、语言、尺寸共 12 组验证通过。已核对 22 组原版与独立版截图及新增入口。键盘测试覆盖技能补全和取消保留草稿。模拟消息反馈保存后回执丢失，重新读取已保存评价。工具卡片从隔离数据库恢复后验证结果重写去重、未知工具和敏感值遮盖。详情见[工具记录](../../../apps/client/conversation/README.md#h11-工具详情与敏感值)。

### M4 视觉对照与主动变更

原版和独立版均使用 macOS 深色模式、中文、1280 × 800、100% 缩放。原版来自 0.1.8 桌面运行时和 0.1.5 Web 测试页。独立版使用隔离 Host 和固定模型。不同测试数据会影响项目、技能、模型列表和消息位置。本机对照文件为 `vora/output/m4/index.html`。使用[页面测试](../../../independent/task-visual.mjs)重新采集独立版。

1. [伙伴与任务](../../../apps/client/conversation/README.md)沿用创建、设置、记忆、检索、能力、命令、模型、审批、排队和提问组件。发送状态支持查询。消息评价按需打开。保存冲突时重新读取。
2. [工作区](../../../apps/client/workspace/README.md)将分支选择移至项目工具栏。文件、终端和浏览器共用固定页签。终端使用单独的命令输入框。全屏终端程序的逐键输入仍有限制。
3. 自动化任务（2026-12-27 起由[定时任务](../../../apps/client/schedules/README.md)取代）使用系统时间输入控件。创建时默认仅执行一次。后台作业、任务进度和 MCP 工具新增独立页面。原版对照展示入口位置。原版无同名独立页面。
4. 原版输入框点击语音按钮只显示提示。已按原版修正 M0 的能力描述。主动设计变更与未接入功能在各页说明中分别记录。

## M5 账户、插件管理与产品页面

**前置**　M2、M3 已提供设置、页面注册和组件。跨产品任务验收使用 M4 的真实对话。

**工作**

1. 迁移访客、登录、退出、账户恢复、模型供应商、算力来源、权限、配置、外观、更新日志和插件管理。区分配置保存与实际生效。
2. 迁移工作台、内容运营、资讯和通话设置。保留既有存储、工具、业务校验和 UI 草稿，核对后台调度与停用行为。
3. 建立扩展兼容清单。检查六个非预装包、纯 Host 插件、需要官方界面的旧插件和适配 Vora 的插件。记录版本范围与可用功能。

**通过条件**

- 空白安装可跳过登录。真实账户登录、取消授权、失效和退出后状态正确。分别验证 Vora 账号、API Key、DeepSeek 和 Codex 的配置与模型可用状态。
- 修改设置后关闭、重新打开并检查 Host 生效值。插件安装、配置、停用、恢复和卸载可重复。旧版界面扩展显示兼容性原因。失败时保留原有安装和数据。
- 工作台完成空间与工作项操作。内容运营完成授权、链接解析、预览、下载、取消与投递。资讯完成检索、收藏和调度恢复。对同一对象通过界面和 Agent 操作，核对存储与回执。
- 通话设置保持已发布的可用范围。对每个未迁移扩展明确用户影响、数据保留与恢复方式。任何旧版已支持能力的变化按 M0 记录处理。

### 2026-12-17 macOS 验证记录

**阶段状态为待验收。** 用户要求保留真实账号条件。完成[现场操作](../../../independent/README.md#macos-现场操作)并核对保留功能后，负责人再判定 M5。M6 和 M7 尚未开始。

1. 独立运行时包含 439 个 Host 依赖和八个预装插件。macOS arm64 原生应用通过 25 项检查，包含访客入口、窗口隔离、授权、媒体播放、终端、重启和退出。完整构建通过 10 项检查。
2. 模拟 Vora 服务验证验证码、令牌失效和退出。打包 Host 验证访客、登录、取消、重新加载和退出。供应商测试使用虚构密钥。三次启动验证添加、切换、冲突拒绝和删除。M4 已有 DeepSeek 账号和 Codex 的真实调用记录。M5 新页面仍需真人授权。
3. 外观验证九套壁纸、上传、摘要、恢复和版本冲突。执行设置验证权限、工具并发、Shell、子 Agent、网页和日志。插件测试执行八次隔离启动，覆盖确认摘要、启停、重装、失败回滚和再次启动恢复。原生确认使用模拟返回值。六个可选包见[兼容清单](../../../apps/client/plugins/README.md#兼容范围)。
4. 工作台验证同一对象的页面及工具操作，重启后核对记录。[资讯热点](../../../apps/client/news/README.md)验证检索、收藏、采集回执和任务恢复。[内容运营](../../../apps/host/content/README.md)验证原生解析器启动。扫码、解析结果、下载、取消、预览与重复投递使用隔离样本。
5. 本地报告位于 vora/output/m5/index.html。34 组原版与独立页面使用 macOS、中文、深色、1280 × 800 和 100% 缩放。另有 12 组尺寸、主题和语言检查。原版使用 0.1.8 桌面运行时和隔离数据。解析页使用配套解析器。更新日志原版预览显示默认版本。
6. M4 补充 CI 的 macOS 检查通过。Windows 已通过完整路径验证，项目终端读取和桌面终端中断测试超时。Windows 实机及发布前条件保留。

### M5 现场反馈与复测

用户现场已看到 Vora 和 DeepSeek 登录资料。授权返回时出现旧版 Harness Dev 启动错误。两个账号的头像缺失。新对话和伙伴页无法保留中文输入。此前直接设置输入框值的测试漏掉了输入法组合事件。M5 保持待验收。

1. 桌面副本重现拼音首个字母消失。修复后使用 Electron 键盘事件和 Chromium 输入法合成接口，验证两页连续键入、候选文字、确认、焦点和 Host 草稿。测试已覆盖切换会话和迟到的保存失败。
2. Vora 授权在本机完成。DeepSeek 使用浏览器授权来源。模拟测试覆盖成功、取消、错误和失效。头像由 Host 读取并转换。测试使用本地图片和模拟账号。实际账号的返回、照片、失效和退出仍待本人验证。
3. macOS 自检通过 28 项，包含中断 Host 和渲染进程后的恢复。原生测试使用隔离模型。已确认截图中的错误来自旧版开发进程。其他偶发退出仍需结合退出记录定位。
4. 本地对照报告位于 `vora/output/m5-repair/index.html`。34 组页面使用与原版相同的窗口尺寸、主题和语言。另有 12 组窗口、主题和语言检查。桌面截图额外核对原生标题栏预留区域、输入框及模型设置。正式验收仍需核对登录后的布局和未迁移功能。
5. 关闭模型设置页后，窗口继续跟踪 DeepSeek 授权。测试覆盖取消、授权失效和迟到的资料响应。新增键盘验证覆盖侧栏、伙伴搜索、打开会话、新建对话、文件面板和关闭页面。相关测试共通过 308 项。最新 34 组页面对照位于 `vora/output/m5-keys/index.html`。
6. 最新 macOS 副本通过 27 项本地自检，包含快捷键速查面板和原生菜单命令隔离。本机锁屏时无法验证前台系统快捷键与文件对话框。双平台 CI 保留这两项检查。
7. 2026-12-18 补齐 M5 剩余工程项（提交 `66d13bba5f`、`5012ba3b27`、`548d8f55d8`、`68d2ab1ada`）：允许 `dsh-assistant` 侧栏持久化 `panel:` 官方面板前缀；串行化终端中断与发送并在 `\x03` 后等待提示符恢复（Windows `cmd.exe` + ConPTY 路径待 Windows CI 复核）；恢复 `--vora-border-l1`/`--vora-border-l2` 边框对比度；恢复内置插件目录的失败/预设/全局分组、详情展开与受控启停；代码工作视图接入 `dsh-workspace-changes` 工作区快照与外部命令逐文件 diff（含会话/工作区二次鉴权、密文脱敏与体积上限）。在 macOS arm64 完成集成回归：`check-vora.mjs`、`check-assistant.mjs`、`check-upstream-changes.mjs` 全通过，24 个测试文件共 326/326 项单元测试通过，隔离独立运行时 8/8 项 Host 冒烟测试通过。M5 仍保持待验收，等待真实账号现场验证。

### 主动设计变更

| 页面 | 改动与影响 |
| --- | --- |
| 首页 | 默认显示 Vora 自研示例，支持隐藏。点击只填入草稿。 |
| 对话 | 取消保存中与保存成功的常驻提示。保留失败和冲突提示。空模型列表显示「设置模型」并保留审批选项。 |
| 侧栏 | 快捷键显示当前实际绑定。macOS 桌面使用 ⌘N，网页预览使用 ⌥⌘N。会话搜索范围限于侧栏已有的资料和摘要。 |
| 授权 | Vora 改用本机授权结果页。DeepSeek 使用浏览器完成页。 |
| 产品页面 | 将侧栏折叠按钮移至侧栏顶部，避免遮挡产品工具。 |
| 外观 | 增加减少动态效果。关闭 Vora 主题时隐藏壁纸并保留配置。 |
| 个性化 | 锁定核心助手开关，避免停用后丢失任务入口。预设卡片使用独立实现。 |
| 模型供应商 | 独立表单管理自定义供应商、密钥和默认模型。默认模型在页面最上方选择，包含各引擎列出的模型。自定义地址限 HTTPS。 |
| 插件 | 增加本地目录选择、信任确认和重启提示。内置插件页优先展示执行设置。 |
| 素材详情 | 增加转入工作台，使用作品标识避免重复投递。 |
| 更新日志 | 使用发行清单的版本号过滤记录。 |

### 未完成事项

- 2026-12-18 负责人在 macOS 开发版完成真实账号登录、授权、对话和模型检测。Vora 与 DeepSeek 头像曾全部缺失：本机代理的 fake-IP 模式把域名解析到 `198.18.0.0/15`，头像下载拦截了该网段及内嵌 IPv4 的 IPv6 答复，现已放行该网段，其余私有网段仍拦截。
- 真实账号登录、失效、退出及内容平台授权仍需现场验证。真实分享链接下载和跨页面投递需在同一测试账号复核。不得以模拟结果代替。
- [通用设置](../../../apps/client/general/README.md)的分叉和归档快捷键缺少 Vora 任务接口。五个带旧界面声明的可选包暂时无法安装。
- 工作台、资讯和内容页面需核对真实数据场景。原版组件保留部分中文。Windows 终端中断修复需在 Windows CI 复核。M5 仍需复核这些差异。

## M6 用户数据迁移、安装与发行切换

**前置**　M4、M5 的保留功能通过验收。已准备旧版安装包、迁移样本和恢复工具。

**工作**

1. 停止写入并创建一致性快照，包含数据库、Session、附件、业务媒体、配置、用户插件和可恢复的界面偏好。保留凭据访问权限和系统密钥引用。校验磁盘空间和快照完整性。
2. 在副本上转换 Profile、导航、存储分区与配置。保留未知配置并报告失效引用。核对每个任务与底层会话、伙伴、模型路由的关联。为每步记录可恢复的进度。
3. 使用双平台真实安装包演练全新安装、覆盖升级、插件单独更新、签名校验、更新中断、损坏文件和回退。发布文件包含原生依赖、许可和来源说明。
4. 将发布入口迁至 Vora。逐项核销旧 Desktop、官方 Client、预装解析补丁与旧 CI 的依赖。核对上游差异登记。仓库迁移独立安排。

**通过条件**

- 在无开发仓库、无全局开发依赖的 macOS 与 Windows 环境完成离线启动。安装包与实际运行记录均通过 M1 的官方 UI 排除检查。
- M0 各类样本的对象数量、附件摘要和关联完整。旧会话能继续，新任务可保存。连续执行两次迁移没有重复对象。模拟进程中断、磁盘不足和损坏样本后可安全恢复或停止。
- 回退时关闭新 Host。新数据仍兼容时按已验证路径恢复旧程序。不可逆写入发生后，单独保全新增数据，告知用户受影响范围并取得恢复确认，再恢复匹配的程序和快照。恢复后重新验证关键任务。
- 发布责任人记录支持版本、平台、签名、校验摘要、升级路径、已知限制和恢复结果。所有阻断项关闭后切换用户更新源的发布内容。

### M6 验收记录

2026-12-18，macOS arm64 工程与离线验证完成。**阶段状态为验证中**（M5 真实账号现场验收与 Windows 实机/签名/更新源切换保留为发布前条件）。运行时上游基线沿用 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`），独立运行时校验摘要 `7f0040bd9f1dc528c73d2f8d75ce03bc35142988d6e4f1cc346ae31f53cf0d2b`。

| 范围 | 实测结果 |
| --- | --- |
| 数据迁移引擎（M6-A） | `node --test vora/packages/migration/migration.test.mjs` 14/14 项通过：覆盖 0.1.7 与 0.1.8 样本迁移、两次幂等零重复、损坏 SQLite/JSON 拒绝、模拟 `ENOSPC`（<2.2×）、排他锁与活动 Host/挂起操作拦截、`P/inspiration`+`P/content` 冲突拦截、自定义 Profile 不兼容 UI 扩展标记、中段崩溃恢复、无新写入原子回退与有新写入增量导出确认、引用完整性校验、嵌套目录重叠拒绝、只读目录复制与路径穿越拒绝 |
| 真实运行时迁移冒烟 | `node vora/independent/tests/migration-smoke.mjs` 使用隔离的 macOS arm64 独立运行时通过：完成迁移提交（`committed`）、二次运行幂等（`already-committed`）、真实独立 Host 续聊并保存新任务（`messagesAfterContinue: 2`、`workbenchSpaces: 1`）、有 post-cutover 写入时回退需二次确认并导出 delta 后恢复 22 个文件 |
| 独立打包、离线校验与更新器（M6-B） | `node --test vora/independent/verify-installer.test.mjs vora/apps/desktop/updater.test.mjs vora/apps/desktop/desktop.test.mjs` 25/25 项通过：覆盖品牌常量、macOS/Windows `electron-builder` 配置、`stageAppDirectory` 包含 `packages/migration/*.mjs` 与 `independent/brand.mjs` 且排除 `*.test.mjs` 并零 `ERR_MODULE_NOT_FOUND` 动态导入、ASAR/目录/ZIP/blockmap/channel YAML 校验与官方 UI 泄漏拒绝、未签名 macOS 跳发布页、SHA-512/SHA-256/签名校验、活动任务更新锁、中断与损坏恢复、插件原子热更新与回退 |
| 离线 macOS 应用包校验 | 更正（2026-12-18）：原记录校验的是本机手工组装的目录，没有经过 electron-builder，`package.mjs mac-arm64 --dir` 实际在四处失败：`win.signingHashAlgorithms` 不符合 electron-builder 26 配置格式；推断不出 Electron 版本；`extraResources` 丢弃运行时 `node_modules`；macOS 签名改写 12 个原生二进制和 1 个嵌套 bundle，使 Host 启动时的运行时摘要复算失败，签名后的应用无法启动。现由 [sign-runtime.mjs](../../../independent/sign-runtime.mjs) 先签名运行时副本再记录摘要，electron-builder 跳过 `Resources/runtime`，打包后自检也不再误判迁移清单里的官方 UI 检测正则。复测：`package.mjs mac-arm64 --dir` 打包与安装包自检通过，`codesign --verify --deep --strict` 通过，包内运行时摘要与 `runtime.json` 一致，隔离数据目录启动后 Host 正常就绪并打开主窗口 |
| 桌面接入、发布脚本与上游补丁核销（M6-C） | `vora/apps/desktop/main.mjs` 默认数据路径切换至 `~/.vora-agent`、`~/.dsh-plugins` 与系统 `userData`（保留 `DSH_HOME`/`DSH_PLUGINS_HOME`/`VORA_INDEPENDENT_HOME`/`VORA_DESKTOP_TEST` 隔离覆盖），启动前接入自动迁移、更新器恢复与插件热更新切换；`vora/scripts/{package,pack-plugins,plugin-release,publish-release}.mjs` 及 `.github/workflows/vora-{release,upstream-gate}.yml` 切换至独立打包与校验路径；核销还原 22 条旧版 Desktop/官方 Client/`preinstall` 上游补丁，`node vora/scripts/check-upstream-changes.mjs` 通过（仅保留 `agents-entry`、`hooks-scope`、`upstream-automation` 3 条仓库级登记）；`check-vora.mjs`、`check-assistant.mjs`、`changelog.mjs check`、`plugin-release.mjs check` 全通过 |

**尚未完成（保留为正式发布与更新源切换前条件）**

- Developer ID 签名路径（`--signed`，含 hardened runtime、时间戳与公证）的运行时预签名尚未在签名环境实测。Windows 签名同样可能改写运行时里的 `.node`/`.exe`，需在 Windows 签名演练中确认 Host 摘要复算仍然通过。
- Windows x64 真实安装包（NSIS）的本机全新安装、覆盖升级、离线启动、数据迁移、回退及 SmartScreen/签名验证尚未在 Windows 实机执行。
- macOS Developer ID 签名与公证（`--signed`）及 `codesign --verify --deep --strict` 尚未在签名环境演练（当前为 ad-hoc 未签名构建，`signatureVerified: false`）。
- 生产 `update-feed` 更新源尚未切换；需待 M5 真实账号现场验收、双平台签名安装包演练与全部阻断项关闭后再执行更新源切换。

## M7 选择性升级与长期维护

**工作**

1. 保留上游版本发现。将自动合并改为候选版本评估。记录采纳、延期或跳过的原因。生产构建只读取批准的精确版本。
2. 对比 Host 服务方法、事件、默认配置、预设、权限、插件解析、数据库格式、原生模块和依赖摘要。更新受影响的适配代码及测试。
3. 用候选运行时执行 M1 至 M6 的关键回归。独立测试生产版本、候选版本及最低支持数据格式。历史版本测试单独标明范围。
4. 记录版本批准、升级路径与回退限制。仅在通过验证后更新运行时锁定文件和发行清单。

**通过条件**

- 用一次仅涉及官方 UI 的更新演练跳过。用一次实际候选版本演练完整升级。单独发布 Vora 客户端时 DSH 锁定摘要保持不变。
- 故意移除必要方法、改变关键事件、引入不兼容插件或缺失相邻数据转换器，检查均能拒绝发布。失败后生产版本与用户数据保持原状态。
- 候选版本通过真实模型、审批、工具、任务中断、压缩恢复、模型切换、插件与双平台安装升级验证。持续集成使用与发行一致的运行时组合。

### M7 验收记录

2026-12-18，macOS arm64 工程与实测演练完成。**阶段状态为验证中**（Windows 实机与双平台签名安装包升级演练保留为发布前条件）。批准的生产运行时锁为 `vora/independent/runtime-lock.json`（`dsh-v0.2.2-rc.5` / `9c2670d3bce5275e0d1610272958121af87787bb`，`lockDigest: e65209468a7080006a77b792c313ef9afa5b65df03e90cecfae2cf37ee4ada37`）。

| 范围 | 实测结果 |
| --- | --- |
| 运行时锁定、发现与晋升 | 新增 `vora/independent/runtime-lock.json`、`upstream-decisions.json` 与 `upgrade/{lock,discover,promote}.mjs`；`export.mjs`、`profile/generate.mjs`、`build.mjs`、`verify.mjs` 生产模式强制读取批准的精确锁并核对 `vora/release.json`，候选模式支持隔离导出、编译与校验且不改写生产锁；`eval.test.mjs` 7/7 通过 |
| 9 维度契约比对与对抗门禁 | 新增 `upgrade/{diff-contract,compat-gate}.mjs` 覆盖 Host 服务方法、关键事件、默认配置、预设、权限、插件解析、Session 相邻迁移链与业务库格式、原生模块及依赖摘要；`compat-gate.test.mjs` 8/8 通过，故意移除必要方法、移除/破坏关键事件、引入不兼容插件、缺失相邻数据转换器（`4→5` / `3→4`）均拒绝发布且保持锁定文件与用户数据字节一致 |
| 仅官方 UI 跳过与单独发布不变性 | 仅修改官方 UI 的提交经 `discover.mjs` 分类为 `official-ui-only` 并推荐 `skip`，`promote.mjs --decision skip` 记账后 `runtime-lock.json` 与 `release.json` 字节一致；将 `release.json` 产品版本从 `0.1.8` 升至 `0.1.9` 后 `lock.mjs --check` 通过且 `lockDigest` 保持 `e65209468a7080006a77b792c313ef9afa5b65df03e90cecfae2cf37ee4ada37` 不变 |
| 真实候选 `dsh-v0.3.0-rc.3` 评估与延期 | `compat-gate.mjs --base dsh-v0.2.2-rc.5 --candidate dsh-v0.3.0-rc.3` 阻断（退出码 1），静态捕获 4 项破坏性变更（`connection.authenticatedUrl` 与 `connection.authorizeIndex` 迁出至 `authentication-token`、`cordis-inspect-providers` 导出移除、`agent-preset-registry` 迁入 `base`、预设包更名）；实机隔离编译并启动 `dsh-v0.3.0-rc.3` 额外暴露 `@deepseek-ai/cordis-plugin-include` 移除 `entryListSchema`（已将 `dsh-assistant` 适配为双版本兼容 `parseEntryYaml`/`entryListSchema`）；`promote.mjs --decision adopt` 拒绝未通过门禁的候选且不改写生产文件，已以 `defer` 登记至 `upstream-decisions.json` |
| 生产基线、最低格式与真实模型回归 | 独立编译组装 `dsh-v0.2.2-rc.5` 运行时，`verify-candidate.mjs --mode production --full` 17/17 通过（覆盖 M1–M6 全部 Host、会话、审批、中断、压缩、工作区、自动化、MCP、插件、业务页与迁移）；`--mode min-format --suite m6-min-format` 1/1 通过（`0.1.7` 最低格式迁移与回退）；`provider-test.mjs` 通过本机 DeepSeek 账号完成真实模型发现（2 模型）、一次工具审批与随机标记回传（`approved tools 1`）；隔离副本执行 `promote.mjs --decision adopt` 完整通过并维持 `lock.mjs --check` 绿灯 |
| 持续集成与工作流对齐 | `.github/workflows/vora-upstream-sync.yml` 由自动合并改为候选发现与 9 维度评估（最小权限 `contents: read` + `issues: write`，自动拉取候选 tag 并开/更新评估 Issue）；`vora-independent-host.yml`、`vora-upstream-gate.yml`、`vora-release.yml` 统一接入 `lock.mjs --check`、M7 单测、基线 `compat-gate` 与 `migration-smoke.mjs` |

**尚未完成（保留为正式发布前条件）**

- 通过条件要求的「用一次实际候选版本演练完整升级」尚未完成：唯一的真实候选 `dsh-v0.3.0-rc.3` 被门禁阻断并登记为 `defer`，隔离副本上的 `adopt` 演练针对的是现有基线。需在适配 4 项破坏性变更后，用该候选或后续 tag 完成编译、`verify-candidate.mjs --mode candidate --full` 与 `promote.mjs --decision adopt` 全流程。
- Windows x64 实机上的候选运行时组装、双平台签名安装包覆盖升级与回退演练，以及 Windows 侧真实提供方（Codex / DeepSeek 账号）验证。

## M8 业务插件改为 Vora 自带 App

**前置**　M6 已完成发行切换和用户数据迁移（2026-12-18 负责人决定 M8 先于发行切换开始，见本文开头的负责人决策）。产品决策见[系统架构 §7](../architecture/system-architecture.md#业务功能改为-vora-自带-app2026-12-18-已决定)。

**工作**

1. 将 Assistant 的产品能力接口改为 Vora 接口，统一提供工具、技能和按 Vora 当前模型执行的单次调用。产品功能不再借用 DSH Agent 会话，Vora 切换到 Codex 后照常可用。
2. 先迁移工作台和内容运营。Host 代码从 Cordis 插件改为 Vora Host 直接启动的模块。RPC 改由 Vora Host 路由，同步修订客户端 API。数据库、文件目录、对象 ID 和持久化标识保持不变。
3. App 随 Vora 发布。需要单独更新 App 时，由 Vora 提供更新机制，替代现有的插件热更新。
4. DSH 插件机制只用于引擎扩展和经 Vora 适配的社区扩展。资讯热点按产品决定迁移或下线。Windows 本地生成恢复开发时直接按 App 实现。
5. 构建检查拒绝 App 代码导入 Cordis 和 DSH 服务。只有运行时适配层可以依赖 DSH。

**通过条件**

- 工作台和内容运营的代码不导入 Cordis 和 DSH 服务，检查加入故意违规的失败样本。
- 分别使用 DSH 和 Codex 运行 Vora 时，页面操作和 Agent 工具调用得到相同的存储结果与回执。切换引擎后没有功能显示暂不可用。
- 升级到迁移后的版本和回退到迁移前的版本，原数据库、文件和对象 ID 保持一致。
- 使用 M7 的候选运行时升级 DSH 时，App 代码不需要修改。

### M8 验收记录

2026-12-18，macOS arm64 完成验收（Node `26.9.0`；提交 `bb1863b9e3`、`5e2c4c2db8`、`6db1b5f74a`）。**阶段状态为 macOS 通过**（Windows 实机与双平台签名公证按 2026-12-18 负责人决策暂缓，保留为发布前条件）。运行时上游锁维持 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`，`lockDigest: e65209468a7080006a77b792c313ef9afa5b65df03e90cecfae2cf37ee4ada37`），预装 Cordis 插件缩减为 5 个（`dsh-hub`、`dsh-theme`、`dsh-assistant`、`dsh-call`、`dsh-vora`），本机打包的独立运行时 SHA-256 为 `dc65c9ca2d3c49263d97691d262d64b37fa1fc8e795fe00027b81a46a7245352`。

| 范围 | 实测结果 |
| --- | --- |
| 自带 App 与导入边界门禁 | 工作台（`vora/packages/app-workbench`）与内容运营（`vora/packages/app-content`）迁为 Vora Host 直接启动的自带 App，删除 `vora/apps/host/plugin-rpc.mjs`（全仓代码零引用），账号/Hub/偏好/插件管理改走同进程服务；`check-app-boundary.mjs` 扫描 2 个 App 目录共 71 个文件通过，`check-app-boundary.test.mjs` 5/5 通过（覆盖静态导入、重导出、动态 `import()`、CJS `require`/`createRequire`、`package.json` 依赖与 `ctx.connection`/`ctx.inject` 故意违规样本），已接入 `stageAppDirectory()` 与 `check-vora.mjs` |
| DSH 与 Codex 引擎一致性 | `vora/apps/host/workbench/engine-parity.test.mjs`、`app-workbench/workbench.test.mjs`、`client/workbench/workbench.test.mjs`（9/9）、`app-content/app-content.test.mjs` 与 `host/content/content.test.mjs`（9/9）全通过；在 DSH 与 Codex 引擎及原地切换（`dsh → codex → dsh`）下，页面 RPC、单次模型调用（`completeMainText`）、`organizer_*` Agent 工具、`workbenchCapture` v2 桥接与本地媒体流产生一致的 SQLite 记录、对象 ID 与回执，无「暂不可用」回退；`createHttpsMediaFetch` 替代 `undici` 且放行代理 fake-IP 网段 |
| 0.1.8 与 `0314ceda72` 升级与回退 | 隔离临时目录实测（未触碰 `~/.vora-agent`）：0.1.8 → M8 5 插件清单迁移提交（`committed`，`verification.ok: true`）后，`P/workbench/workbench.sqlite`（`0x44535742`、v5）、`P/content/douyin/dsh-auth-state.json`（`0o600`）、`P/content/parse-downloads.json` 与 `P/news/news.sqlite`（SHA-256 一致）完好保留，M8 自带 App 读出原空间与对象 ID，回退后旧版 `WorkbenchStore` 完整读回；`0314ceda72` 基线经 M8 写入新空间与捕获条目后，旧版 `WorkbenchStore` 可直接重开读取全部原有与新增 ID |
| 上游候选兼容性与门禁 | `compat-gate.mjs --base dsh-v0.2.2-rc.5 --candidate dsh-v0.3.0-rc.3 --json` 确认 `hostServices.missingServices` 与 `hostServices.missingMethods` 均为空，原阻断 `connection.authenticatedUrl` 与 `connection.authorizeIndex` 已消除（仅余 2 项 `defaultConfig` 适配项），App 代码无需随候选运行时修改；`lock.mjs --check`、`check-vora.mjs`、`check-assistant.mjs`、`check-upstream-changes.mjs`（3 条登记）全通过 |
| macOS 真实打包、签名与隔离启动 | `node vora/scripts/package.mjs mac-arm64 --dir` 完整重建通过（5 个插件 tarball）；`Contents/Resources/apps/content/native/` 下 `DSHContentBrowser` 与 `content-parse` 经 `codesign --verify --strict`（`adhoc,runtime`）且 `manifest.json` `binaryHash` 与磁盘一致；`app.asar` 内确认包含 `packages/app-workbench/skills/organizer/SKILL.md`；通过 `ELECTRON_RUN_AS_NODE=1` 在隔离 `VORA_INDEPENDENT_HOME` 启动打包后的 Host，通过 `runtime-check.mjs` 摘要校验并实测 7 项实时 RPC（`workbench/shell/get`、`workbench/spaces/create`、`content/social/status`、`content/parse/records`、`account/session/get`、`preferences/plugins`、`plugins/catalog`）全通过；实机运行时冒烟 `verify-host.mjs`、`service-smoke.mjs`、`content/smoke.mjs` 全通过；单测汇总 `sign-runtime`/`verify-installer`/`desktop`/`updater`/`migration` 44/44、`eval`/`compat-gate`/`verify-candidate` 全通过、M8 App 与适配套件 237/237 通过 |
| M8 后全量回归（2026-12-18 补跑） | 复核发现 4 个脚本仍按旧插件编写：`apps/host/plugins/smoke.mjs` 切换已移出预装的 `dsh-workbench`（旧版在 `active` 阶段报 `access-denied`），`tests/verify-host.mjs` 仍要求 8 个预装插件，`tests/migration-smoke.mjs` 经已删除的 `dsh-organizer` 路由读取工作台，`app-content/native/build-windows.mjs` 导入不存在的 `../dsh/social-browser.js`。修正后，对本机 M8 运行时（`.build/independent/mac-arm64/runtime`）执行 `verify-candidate.mjs --mode production --full`，16/16 通过；`product-visual.mjs` 已同步去掉资讯页，未实跑 |

**资讯热点封存说明**：`vora/packages/dsh-news/` 代码保留在仓库中，已从预装插件与客户端入口移除；已安装用户的 `P/news/news.sqlite` 与 `P/config.json["dsh-news"]` 在迁移与回退中保持原样（静默保留，不阻塞迁移）。`dsh-news` 本身不向 DSH `ctx.schedule` 注册定时任务，但原内建轮询与 `news_*` 助手工具不再激活——若用户曾自建调用 `news_search`/`news_collect`/`news_report` 的自动化任务（`Automation`），升级后该任务将找不到对应工具，需在发布说明中提示用户。

## 隔离实验记录

2026-12-17 使用工作区 Vora 插件和 `dsh-v0.2.2-rc.5` 的 CLI、packages、vendor 源码。通过命名 Profile 启动，复用开发机已安装的依赖。测试模型返回固定文本，真实 DSH 引擎执行对话。测试程序在临时目录准备伙伴及模型路由。全程使用隔离数据。

| 运行条件 | 事件总数 | 伙伴回复数 |
| --- | ---: | ---: |
| 工作区关闭 65 个配置项 | 19 | 1 |
| 同配置重启 | 29 | 2 |
| 使用上游标签导出的源码 | 39 | 3 |
| 自定义 Host 组合替代官方 Web 应用配置 | 49 | 4 |
| 经认证的 HTTP RPC 发送 | 59 | 5 |
| 移除浏览器目录覆盖项，使用原生目录服务 | 69 | 6 |
| 相同最终配置，全新数据目录 | 19 | 1 |

前六轮复用同一底层会话。最后两轮的官方 UI 加载项为零。两轮均验证下列九项接口的 HTTP 200 和业务成功。事件数量只用于识别本次样本，回归检查关注操作、会话身份、顺序与结果。

| 通道 | 已检查的方法 |
| --- | --- |
| `/dsh-assistant` | `partners/list`、`tasks/list`、`tasks/draft`、`partners/send`、`partners/chat` |
| `/dsh-content` | `social/status` |
| `/dsh-news` | `changes/version` |
| `/dsh-organizer` | `shell/get` |
| `/dsh-vora` | `session/get` |

浏览器目录测试覆盖项会注册官方目录 UI。原生目录服务仅核对能力类型，未打开系统选择器。账户检查使用访客状态。实验没有覆盖 Electron、真实模型、外部授权、Windows、发行包物理裁剪或跨版本数据迁移。

### 复现实验的配置范围

以 [web-app 配置](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/bundle/web-app/cordis.patch.yml)为版本对照。实验在 `dsh-base` 之上保留以下 32 个配置项，随后加载该版本的四套预设和[桌面预装清单](../../../../apps/desktop/src/product-brand.ts)中的八个插件。正式清单由 M1 的构建和运行测试共同确定。

| 用途 | 配置 ID |
| --- | --- |
| 本地传输 | `webserver`、`connection`、`file-upload`、`api-remotes` |
| 会话和作业 | `session-controller`、`session-reference`、`session-stats`、`session-turn-outline`、`session-log-download`、`job-controller`、`schedule` |
| 工作区和文件 | `workspace`、`workspace-controller`、`workspace-files`、`workspace-changes`、`workspace-dependencies`、`file-reference-local`、`directory-picker`、`open-in-app`、`terminal-controller` |
| 引擎和扩展 | `agent-preset-registry`、`plugin-inventory`、`settings-controller`、`subagent-model-selection-settings`、`mcp-manager`、`cordis-host-runner`、`cordis-inspect-providers` |
| 消息和交付物 | `message-feedback`、`message-quotes`、`deliverable-file-references`、`office-kit`、`skill-office` |

保留同版 `system-prompt` 与 `session-query-sqlite` 覆盖项，以及预设接管的全局工具禁用项。实验显式设置回环监听和空的额外受信任主机列表。最终两轮将 `directory-picker` 绑定到原生提供方。生产配置使用随机端口，复核按平台和 Profile 名称生效的条件，例如 `workspace-dependencies`。

测试模型采用[伙伴引擎验证](../../../scripts/check-partner-engine.mjs)的固定响应方法。入口认证和 RPC 检查参照[桌面运行时验证](../../../scripts/check-desktop-runtime.mjs)。独立 Host 验证保留登录状态查询与身份校验，移除对官方首页 HTML 和页面注入的成功断言。M1 负责将这套独立验证加入项目测试。
