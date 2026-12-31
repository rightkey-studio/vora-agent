# M0 入口、能力与迁移责任

[迁移计划](independent-client-migration.md)以本表编号关联测试记录。[架构设计](../architecture/independent-client.md)规定目标模块。责任列指负责实现和验收的模块。目标入口描述功能位置，实际路由由该模块定义。测试列列出应执行的场景，实测结果另记。

## 核对范围

[发行配置](../../../release.json)指定产品和桌面版本 `0.1.8`、上游 `dsh-v0.2.2-rc.5`。[发行工作流](../../../../.github/workflows/vora-release.yml)覆盖 macOS arm64 和 Windows x64。历史基准为 `0.1.7`。此清单依据[迁移起点](independent-client-release.md)的源码。发行包检查见发行基线。平台入口可见性由 M6 实机验证。

[桌面预装清单](../../../../apps/desktop/src/product-brand.ts)、当时的打包脚本 `scripts/pack-plugins.mjs` 和插件发布脚本 `scripts/plugin-release.mjs`（2026-12-18 随插件热更新删除）确定 P01–P08。下表包名均带 `@dsh-plugins/` 前缀。[14 个包](../../../packages/)的源码清单版本为 `0.1.0`，要求 DSH `>=0.2.1-rc.3`。打包脚本将预装副本版本写为发行版本。非预装包的发行状态单独核对。

| 状态 | 处理要求 |
| --- | --- |
| 保留 | 迁移现有操作和数据。由责任模块完成对应场景。 |
| 条件保留 | 按旧版平台、权限、Profile 和插件配置恢复能力。分别验证启用和禁用。 |
| 维持关闭 | 当前占位或停用的功能维持原状态。保护旧配置。 |
| 按安装情况保留 | 独立核对扩展分发、用户安装和客户端兼容性。保留原数据和回退路径。 |

## 桌面与应用

D01–D05 均保留。桌面责任模块为 `vora/apps/desktop`，应用责任模块为 `vora/apps/client`。M2 验证系统接口，M3 验证用户操作，M6 在各平台安装包复测。

| 编号 | 旧入口 → 目标入口 | 责任 | 依赖和数据 | 测试场景 |
| --- | --- | --- | --- | --- |
| D01 | 安装、启动、再次启动 → Vora Desktop 启动器 | 桌面、Host | 应用 ID、用户目录、Profile、插件目录 | 全新安装后启动。重复启动聚焦已有窗口。旧目录副本只由一个 Host 写入。 |
| D02 | 菜单、标题栏、窗口控制、Windows 托盘 → 原生窗口与菜单 | 桌面 | Electron、系统窗口状态、后台运行偏好 | 拖动标题栏，切换最大化，关闭后唤回，退出后检查子进程。 |
| D03 | 浏览器登录回调、外链 → 系统协议处理与外链确认 | 桌面、dsh-vora | `vora-agent://`、待处理授权、系统浏览器 | 冷启动和运行中完成登录。重复或过期回调无法替换用户身份。 |
| D04 | 检查更新、下载、重启、更新日志 → 设置中的更新页面 | 桌面、dsh-hub | update-feed、plugins.json、vora-updates、当前版本 | Windows 安装后重启。未签名 macOS 打开发行页。插件更新失败后仍可使用旧版本。 |
| D05 | 首页、新对话、更多、自定义导航 → Vora 首页与侧栏 | 应用、dsh-assistant | 页面注册、导航顺序、折叠状态、工作目录 | 重排、隐藏、恢复入口。切换伙伴、项目和对话后返回。重启核对顺序和选中项。 |

桌面沿用 `studio.rightkey.vora-agent` 和 `~/.vora-agent`。测试使用隔离目录副本。D01 和 D03 同时核对与官方应用并存时的目录及协议归属。

## 预装插件

每行的包负责原有 Host 功能、数据和业务场景。M3 由 Vora UI 接管字体、图标、动画和组件。M4 验收伙伴和任务。M5 验收设置、登录及业务页面。M6 复测插件独立更新。

| 编号 | 责任包及原插件 ID | 旧入口 → 目标入口 | 依赖和数据 | 测试场景 | 状态 |
| --- | --- | --- | --- | --- | --- |
| P01 | [dsh-hub](../../../packages/dsh-hub/) · hub | 设置中的通用、个性化、模型供应商、插件、更新日志 → 应用设置和插件管理 | pluginSettings、pluginInventory、版本、启用状态、配置 | 切换 Vora 插件和 DSH 内置列表。修改配置后重启。校验失败时保留原值。 | 保留 |
| P02 | [dsh-theme](../../../packages/dsh-theme/) · theme | 外观、主题开关、字体、壁纸 → Vora UI 外观设置 | 主题偏好、字体和本地图片引用 | 迁移原主题开关的两种取值。用 Vora 样式表达各自偏好。更换和清除壁纸后重启。检查字体、焦点和减少动态效果。 | 保留 |
| P03a | [dsh-assistant](../../../packages/dsh-assistant/) · assistant | 首页输入框、项目、目录、分支、对话列表 → 工作区与任务入口 | assistantMain、工作区、Git、任务与会话关联 | 添加目录，选择分支，从首页输入固定示例发起任务。移除项目后核对原会话可恢复。 | 保留 |
| P03b | dsh-assistant · assistant | 伙伴列表、创建与编辑、个性化 → 伙伴详情 | partner-rpc、伙伴身份、头像、人设、记忆、工具、技能、模型、权限和工作模式 | 编辑后重启并继续长期伙伴对话。验证不同伙伴的记忆和权限相互隔离。 | 保留 |
| P03c | dsh-assistant · assistant | 独立聊天、应用内小窗和全屏、历史 → 任务页与伴随对话 | assistantApps、chat-store、session-events、DSH 和 Codex 适配、附件和队列 | 切换页面和窗口，排队、停止、审批、追问、压缩并恢复任务。分别核对两种引擎的历史与附件。 | 保留 |
| P04 | [dsh-call](../../../packages/dsh-call/) · dsh-call | 语音通话设置 → 保持停用 | 空的 apply、原通话配置 | 安装和升级后检查通话入口状态。单独验证输入框的语音提示。 | 维持关闭 |
| P05 | [dsh-vora](../../../packages/dsh-vora/) · vora | 启动登录、跳过、账户、退出、模型接入 → 登录页与账户设置 | voraAccount、授权会话、协议同意状态、DeepSeek、API Key、本地 Codex | 验证访客、邮箱登录、浏览器回调、重新登录和退出。验证切换模型、无效凭据和本地服务缺失提示。 | 保留 |
| P06 | [dsh-content](../../../packages/dsh-content/) · dsh-content | 素材、扫码、喜欢与收藏、解析 → 素材页与解析页 | 平台登录、媒体文件、解析结果、workbenchCapture | 扫码后读取抖音素材。验证抖音、小红书、哔哩哔哩、TikTok 链接解析、下载、失败重试和转入工作台。 | 保留 |
| P07 | [dsh-news](../../../packages/dsh-news/) · dsh-news | 精选、全部 AI 动态、热点榜、AI 日报、主题、收藏、运行管理 → 资讯页面 | 公开采集、摘要、主题、收藏、调度和管理配置 | 按主题筛选并收藏。返回列表恢复位置。验证日报生成失败和管理操作的权限限制。 | 保留 |
| P08 | [dsh-workbench](../../../packages/dsh-workbench/) · dsh-workbench | 今天、空间、回顾 → 工作台 | dsh-organizer、SQLite、目标、项目、任务、周期、今日建议及工具写入 | 建立目标与项目，添加周期任务，工具完成任务后刷新回顾。重启核对关联和日期。 | 保留 |

P01 的通知占位、P06 的对标入口均维持关闭。验收时核对用户看到的可用状态。P03 的[原版输入框](../../../packages/dsh-assistant/dsh/ui/chat.js)仅显示语音接入提示。验证点击后仍可输入文字，系统没有请求麦克风权限。assistantVoice 负责通话任务委派和记录。原版 [HeroTask](../../../packages/dsh-assistant/dsh/client.source.js) 使用 DraftComposer。P03a 的[首页示例](../../../packages/dsh-vora/dsh/hero-start.js)由 dsh-vora 提供。点击示例后填入草稿，用户确认后发送。

## DSH 客户端能力

[Web Profile](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/bundle/web-app/cordis.patch.yml)中的 55 个客户端注册项按用户操作归组。各项均条件保留。注册项说明源码提供的能力。实际开放情况取决于桌面覆盖配置、插件、平台和权限。对每项记录旧版可见性，未能确认的项目保持待核验。

M3 的显示和交互由 `apps/client` 与 `packages/ui` 负责。M4 的 Host 调用由 `packages/runtime-adapter` 负责。M5 的设置由 P01 接入。表中责任列指定各自的功能模块。原 `ui-*` 仅用于追踪来源。目标界面由 Vora 实现。

| 编号 | 旧入口 → 目标入口 | 责任模块 | 原注册项 | 依赖和数据 | 测试场景 |
| --- | --- | --- | --- | --- | --- |
| H01 | 主题、品牌、页面容器 → Vora 外观和布局 | M3 应用外壳 | ui-theme、ui-brand-official、ui-layout、ui-renderer | P02、显示偏好、窗口大小 | 调整窗口与主题。检查图标、字体、动画、溢出和空状态。 |
| H02 | 左右侧栏 → 导航与伴随面板 | M3 导航 | ui-sidebar、ui-sidebar-right | 页面选择、宽度、展开状态 | 折叠、调整宽度、切换页面，再次打开时恢复上下文。 |
| H03 | 快捷键、右键菜单 → 命令和上下文菜单 | M3 命令 | ui-shortcuts、ui-context-menu | 系统键位、焦点和选择范围 | 验证新对话、复制、粘贴、取消，检查输入法组合期间的按键处理。 |
| H04 | 设置、通用、账户和通知 → 应用设置 | M5 设置 | ui-settings、ui-settings-general、ui-settings-account、ui-account-notifications | P01、P05、账户事件、偏好 | 验证登录变化、消息提示、通用偏好保存和重启读取。 |
| H05 | 模型设置、选择器、预设、权限 → 任务配置 | M4 任务配置、M5 模型 | ui-settings-models、ui-model-selection、ui-agent-preset、ui-permission | 模型凭据引用、预设、当前授权 | 切换模型和权限，新建任务并恢复已有任务。缺失提供方时提示处理方法。 |
| H06 | 会话列表、聊天与历史 → 任务页 | M4 对话 | ui-session、ui-conversation、ui-chat | 会话事件、流式输出、压缩记录 | 发送消息，中途断开并重连，核对消息顺序、Markdown、停止和历史恢复。 |
| H07 | 工作区、文件树、文件操作 → 项目文件面板 | M4 工作区、M2 桌面文件 | ui-workspace、ui-sidebar-files、ui-file-actions、ui-open-in-app | 工作区根目录、路径、系统应用 | 切换目录、刷新文件树、在外部应用打开。验证移动文件和无权限路径。 |
| H08 | 附件、拖放、引用、交付物 → 输入框与结果区 | M4 附件 | ui-attachment、ui-file-drag、ui-reference、ui-deliverables | 附件 ID、文件引用、输出文件 | 拖入文件，取消再发送。重启后打开引用、下载交付物并处理文件缺失。 |
| H09 | 文档预览、浏览器 → 预览面板 | M4 预览、M2 桌面 | ui-sidebar-documentpreview、ui-sidebar-browser | 文档路径、浏览器会话、平台支持 | 打开文档和网页，切换任务，关闭面板后检查资源释放。 |
| H10 | 右侧终端、Shell 设置 → 终端与执行设置 | M4 终端、M5 设置 | ui-sidebar-terminal、ui-settings-shell | 终端会话、工作目录、Shell 偏好 | 启动命令，调整尺寸，切换页面后接收输出。终止后检查进程释放。 |
| H11 | 工具卡片、Cordis、轨迹、会话日志 → 任务详情 | M4 事件展示 | ui-tool、ui-cordis、ui-trajectory、ui-settings-session-log、ui-secret-mask | 原始事件、工具结果、日志和脱敏规则 | 恢复成功、失败、未知工具记录。展开详情并核对敏感值遮盖。 |
| H12 | 审批和用户问题 → 待处理操作 | M4 交互 | ui-approval、ui-user-questions | 请求 ID、授权范围和响应状态 | 分别同意、拒绝、回答和取消。重连后重复响应无法执行两次。 |
| H13 | 输入触发、命令、技能 → 输入框选择器 | M4 命令与技能 | ui-input-trigger、ui-commands、ui-skill | 可用命令、技能目录、任务上下文 | 键盘选择命令和技能，取消后保留草稿，验证技能禁用状态。 |
| H14 | 插件面板、清单、插件设置、MCP → 插件与工具管理 | M5 插件管理、M4 工具 | ui-plugin-manager、ui-settings-plugin-inventory、ui-settings-plugins | 插件清单、Profile、MCP 服务和工具注册 | 安装、配置、启停和移除测试插件。验证 MCP 工具发现、调用及断开提示。 |
| H15 | 子 Agent、团队、循环和搜索设置 → 任务参与者与执行设置 | M4 协作、M5 设置 | ui-agent-team、ui-subagent、ui-settings-subagent、ui-settings-agent-loop、ui-settings-web-search | 父子会话、成员、执行限制和搜索配置 | 修改设置，委派任务，检查状态、取消传播及子任务结果。 |
| H16 | 计划、目标、工作流 → 任务进度 | M4 任务进度 | ui-plan、ui-goal、ui-workflow-run | 目标、步骤、工作流执行记录 | 启动流程，核对步骤变化，恢复中断流程并显示失败位置。 |
| H17 | 后台作业、自动化任务 → 自动化页面 | M4 调度 | ui-jobs、ui-schedule | 调度规则、时区、作业状态和关联任务 | 新建、修改、暂停、恢复及删除计划。重启后核对执行次数和作业状态。 |
| H18 | 消息反馈 → 消息操作 | M4 消息反馈 | ui-message-feedback | 消息标识和提交状态 | 使用测试服务验证反馈成功、失败重试和重复提交保护。 |

## 非预装扩展与独立决策

E01–E06 均按安装情况保留。各包负责兼容性验收。使用独立 Profile 核对已有安装、权限和迁移前后的数据。涉及客户端注册时由 `packages/plugin-sdk` 负责接入。工作量估算需计入新增的 E06。

| 编号 | 责任包及原插件 ID | 旧入口 → 目标入口 | 依赖和数据 | 状态与说明 |
| --- | --- | --- | --- | --- |
| E01 | [dsh-health](../../../packages/dsh-health/) · dsh-health | 健身饮食 → 暂封存 | 训练和饮食记录 | 2026-12-19 暂时封存，保留源码与数据目录。 |
| E02 | [dsh-home](../../../packages/dsh-home/) · home | Home Assistant 工具 → 暂封存 | 服务地址、授权、实体状态 | 2026-12-19 暂时封存，保留源码与数据目录。 |
| E03 | [app-skills](../../../packages/app-skills/) · dsh-skill-map | 技能关系与管理 → 「开发者工具」的技能视图 | 本机各技能文件夹，只读扫描，保存时写回原文件 | 2026-12-30 由「技能地图」改成开发者工具的一部分，去掉安装、卸载、更新和关系图。`skills.test.mjs` 覆盖扫描、问题、读写边界和只读伙伴工具 |
| E04 | [dsh-remote](../../../packages/dsh-remote/) · dsh-remote | 连接手机 → 暂封存 | 移动端 Web 服务、配对凭据 | 2026-12-19 暂时封存，保留源码与数据目录。 |
| E05 | ~~dsh-agent-desktop~~ | macOS 桌面控制 → 已移除 | — | 2026-12-19 已从仓库移除。 |
| E06 | [app-win-aigc](../../../packages/app-win-aigc/) · win-aigc | Host 工具和资源设置 → 内置 App「本地生成」与页面内引擎设置 | Windows、NVIDIA、uv、Python、ComfyUI、Tela、Agent 工具、assetsDir、队列与媒体读取 | 2026-12-18 改为内置 App。`check-win-aigc` 覆盖七项工具注册、旧插件设置导入、资源迁移失败回退和桌面媒体读取，`check-win-aigc-client` 覆盖页面。真实引擎待 Windows 实机验收。 |

本次拟下线的已发布入口为零。第三方 DSH 专用 UI 的通用兼容环境按计划独立立项。本机桌面 Profile 清单仅含两项 DSH 基础包和八个预装包。自定义依赖为零。M5 对其他用户的 Profile 执行兼容检查。逐个登记功能、配置、替代入口及兼容测试。出现无法迁移的已发布能力时，保留旧版恢复路径，登记产品决定、用户说明与数据处理方式。
