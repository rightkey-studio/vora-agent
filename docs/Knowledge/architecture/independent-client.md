# Vora Agent 独立客户端架构

**设计状态**　2026-12-17 已确定产品边界。当前发行版仍运行 DSH 官方客户端。下文规定目标实现，完成情况由[迁移计划与验收记录](../development/independent-client-migration.md)维护。职责和数据归属以[系统架构 §7](system-architecture.md#7-重构顺序与迁移状态)为准。

## 1. 进程和依赖方向

```text
Vora Desktop (Electron main)
  |-- Vora Client (renderer) -- Vora UI + product pages
  |          |
  |       preload / typed client API
  |          |
  +-- authenticated transport
             |
      Vora Host (local child process)
        |-- product RPC + domain services
        |-- Assistant: tasks, partners, engine selection
        |     |-- Codex adapter --> local app-server
        |     +-- DSH adapter
        +-- dsh Profile: Cordis, presets, tools, sessions, approvals
```

Vora Host 是由 DSH Profile 组装的本地进程。业务插件与引擎适配代码运行在该进程中。Desktop 负责启动、认证、退出和更新。渲染进程只获得受限的业务操作。一个用户数据目录在任一时刻只允许一个 Host 写入。

| 计划位置，相对 vora/ | 责任 | 允许的依赖 |
| --- | --- | --- |
| `apps/desktop/` | Electron 主进程、preload、系统窗口、托盘、协议回调、文件拖放、更新及进程管理 | 平台接口、受限通信和运行时清单 |
| `apps/client/` | React 根组件、导航、页面生命周期、设置、通知、快捷键、全局错误和伴随面板 | Vora UI、客户端 API、已声明的产品界面 |
| `apps/host/` | Profile 组装、启动就绪、认证入口、能力清单和关闭协调 | 上游支持的 Profile 启动接口、Host 服务与插件 |
| `packages/client-api/` | 请求、返回值、错误、事件、取消、版本协商和传输实现 | 通信协议和浏览器安全类型 |
| `packages/runtime-adapter/` | 转换 DSH 会话、工具事件、预设、模型、权限、配置和工作区接口 | 锁定的 DSH Host 接口 |
| `packages/ui/`、`design-tokens/`、`icons/` | 字体、图标、组件、动效与交互规则 | React、无障碍基础组件、Vora 设计资源 |
| `packages/plugin-sdk/` | 页面、设置、命令、工具结果展示与清理接口 | 版本化客户端 API 和界面接口 |
| `packages/dsh-*/` | 各业务对象、存储、校验、Agent 工具、独立的界面入口 | 声明的 Host 服务、业务 API 和 Vora 界面接口 |
| `runtime/` | 版本锁定、Profile、预设清单、平台依赖和发行文件清单 | 经验证的同版上游构建产物 |

这些路径是实施约定。创建目录时一同调整工作区发现、插件扫描、依赖检查和构建脚本。脚本通过插件清单识别可安装产品。现有 `packages/dsh-*/` 保留包名和持久化标识。

## 2. 从现有代码迁移

| 现有实现 | 目标处理 |
| --- | --- |
| [Desktop 主进程](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/src/main.ts) 与 [Host 子进程](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop-host/src/index.ts) | 在 Vora 目录实现窗口、认证转发、退出检查、更新锁和异常恢复。保留应用 ID、目录、URL 协议、更新地址及必要的系统授权 |
| [客户端构建](../../../scripts/build-clients.mjs) | 官方页面按 Vora 构建入口产出。移除对 `window.__ModuleLoader__`、宿主 React 和官方 UI primitives 的依赖。保留新闻 CSS 处理、原生组件及上下文生成 |
| [Assistant 客户端](../../../packages/dsh-assistant/dsh/client.source.js) | 把 `assistantApps` 的页面注册、导航排序、面板切换、快捷键和伴随面板交给应用外壳。保留伙伴选择、任务、草稿和聊天状态 |
| [Assistant 业务接口](../../../packages/dsh-assistant/dsh/partner-rpc.js) 与 [事件转换](../../../packages/dsh-assistant/dsh/session-events.js) | 保留伙伴、任务和设置操作。集中处理 Session 事件版本差异、工具结果、附件及上下文重写。保留 Codex 切换与历史关联 |
| [账户](../../../packages/dsh-vora/dsh/client.source.js) 与 [Hub](../../../packages/dsh-hub/dsh/client.source.js) | 从页面注入和设置插槽迁移到 Vora 登录、账户、模型来源、配置与插件管理服务 |
| [主题](../../../packages/dsh-theme/dsh/client.source.js) | 复用字体文件、色阶、壁纸和材质。将默认外观移入应用。清除依赖官方 DOM 的布局选择器和字体覆盖 |
| [任务](../../../packages/dsh-workbench/dsh/client.source.js) | 保留 SQLite、空间、任务、周期和 `workbenchCapture`。迁移页面注册、变更订阅与伴随对话 |
| [内容运营](../../../packages/dsh-content/dsh/index.js) | 保留本地库、解析服务和平台连接。接入媒体范围请求、下载、授权窗口、取消及退出清理 |
| [资讯](../../../packages/dsh-news/client/entry.tsx) | 保留路由、管理页、领域数据与后台调度。替换 bridge、Portal、主题来源和路由存储 |
| [通话](../../../packages/dsh-call/dsh/index.js) | 保留暂停开放状态及既有设置。独立记录通话、语音资源和伴随窗口的恢复条件 |
| Home、Health、Skill Map、Remote、Agent Desktop | 分别核对纯 Host 工具、页面注册、移动连接、权限与原生控制。扩展安装清单标注支持的平台和版本 |

### 客户端设计系统

Vora 应用根节点和所有浮层共享同一份主题、字号、字重、字宽、行高、字体回退、数字字体、圆角与动效参数。组件负责菜单定位、焦点恢复、键盘导航、关闭顺序和减少动态效果。界面规则见 [DESIGN.md](../../../DESIGN.md)。

官方产品通过版本化界面接口使用共同的按钮、Select、菜单、提示、弹窗、消息和输入框。应用提供唯一的 React 实例和浮层容器。业务插件继续独立安装，禁止跨插件导入私有实现。旧插件的组件规则适用到对应入口迁移完成。启用共享界面包时须同步修订项目约束、构建检查和组件测试。

客户端构建检查应拒绝官方 UI 包、官方页面插槽、宿主 DOM 选择器、`--dsw-*` 和 `--dsh-*` 样式回退。测试同时检查计算样式、动画时间与交互结果。设置里的自定义字体和减少动态效果偏好由 Vora 统一应用。

### 页面和插件生命周期

1. 应用读取插件清单，分别判断 Host 能力与界面兼容性。页面按稳定 ID 注册。导航顺序、可见性和当前页面分开保存。
2. 页面通过应用提供的 API 订阅业务数据。切换页面保留草稿、选择、滚动位置和待确认操作。后台任务由 Host 管理。
3. 关闭页面释放页面订阅。停用插件前核对活动任务，明确提示影响。插件卸载时撤销页面、命令、快捷键、监听和资源。
4. 第三方纯 Host 插件按权限和版本加载。需要官方 UI 的扩展显示具体缺失项。只有声明可独立运行的 Host 能力可以继续启用。第三方界面须显式适配 Vora 客户端接口。

## 3. Host 启动、通信和故障处理

```text
Desktop --> verify runtime + profile --> start dsh Profile
   |                                        |
   |<-- ready / capabilities / API versions-+
   +--> authenticate --> Vora Client --> product RPC
   +--> inspect active work --> lock updates --> shutdown
```

1. Desktop 校验运行时摘要、平台、架构和数据格式。设置独立的 `DSH_HOME`、`DSH_PLUGINS_HOME`，再通过受支持的 Profile 启动方式启动 Host。运行时仅监听本机随机端口。
2. Host 检查必要服务、预设与插件状态。就绪通知携带运行实例标识、支持的 API 版本、能力和可诊断的失败项。缺失核心服务时停止进入工作区。可选能力失败时保留其他产品，并说明恢复操作。
3. Desktop 主进程使用 DSH Connection 认证入口。移除官方静态服务后，由 Vora Host 调用 `authorizeIndex` 完成入口认证。启动凭据和 Cookie 留在主进程。preload 限定调用方法、来源窗口、参数和返回类型。禁止将任意网络地址、文件系统和原始 IPC 直接授予页面。
4. 业务请求沿用现有 RPC。DSH Controller 的类型化远程调用、事件长轮询、附件、终端与媒体流分别提供适配。每项写入校验身份、对象和权限。模型密钥和账户令牌由 Host 保存。日志与验收材料删除敏感字段。
5. 连接中断时，客户端保留草稿与最后可信记录。重新认证后核对实例和操作状态。按游标补读事件，发现缺口时重取快照。发送结果未知时先查询原操作，禁止自动重复发送、扣费或执行工具。
6. 退出与更新前检查运行中的任务、待审批请求、上传和调度。停止接收新写入，等待保存和资源释放。超时保留诊断与恢复入口。关闭窗口、退出应用和终止任务分别处理。

### 客户端 API 的最小覆盖范围

| 对象 | 操作与验收语义 |
| --- | --- |
| 任务、项目、伙伴 | 列表、创建草稿、打开、重命名、删除、关联目录。按种类和文件夹恢复草稿，首次发送后进入任务列表 |
| 消息、附件和工具 | 发送、订阅、分页、引用、队列、停止、压缩、错误恢复。请求记录 `clientId`，相同请求只产生一次业务结果 |
| 审批与提问 | 记录任务、请求 ID 和等待状态。只允许有效请求应答一次。取消、超时和引擎退出结束等待。权限判定归执行端 |
| 模型、身份和配置 | 分开管理 Vora 账户、DeepSeek、API Key、Codex 和当前任务的实际模型。提交后回读生效值。区分立即生效和重启生效 |
| 工作区与自动化 | 文件访问、变更、终端、任务调度、后台作业、通知和运行轨迹。所有操作限定到授权对象 |
| 产品与扩展 | 产品注册、配置、安装、启停、变更订阅和工具结果。界面与 Agent 调用相同业务校验与审计 |

协议须定义操作 ID、所属对象、成功结果、错误代码、是否可重试、取消行为和事件顺序。跨进程输入在接收端校验。对未知事件保留诊断并按协议判断是否允许忽略。关键事件无法解释时停止依赖该事件的操作。

## 4. 独立运行时与安装包

1. 锁定上游标签、提交和构建摘要。按 [DSH Profile 组合规则](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/architecture.md#profiles-and-bundles) 加载 `dsh-base`、Vora Host 配置、同版本预设、预装包和用户扩展。区分运行环境选择和最终交付文件。
2. 保留对话、预设、Session、模型、权限、工作区、文件、终端、调度、插件清单、设置、MCP 与通信所需的服务。保留 `standard`、`minimal`、`ptc`、`cordis` 预设。按预设接管范围关闭全局工具，检查工具重复和遗漏。
3. 桌面端直接使用原生目录服务。连接和文件上传可以使用 DSH 的 Host 实现。禁止加载官方应用布局、页面模块加载器、客户端 HMR 和官方静态页面服务。Vora 客户端自行提供界面资源。
4. 按 Profile 解析路径安装预装包。检查插件包的动态导入、同级依赖、平台原生文件、语言资源、许可证和安装后的可执行权限。避免依赖现有上游 `preinstall` 补丁。解析经验见[开发知识库](../development/knowledge-base.md)的 KB-277。
5. 构建系统根据可达依赖和运行探针生成发行清单。检查 ASAR、解包目录、额外资源及动态加载记录。完整 CLI 的安装清单会引入官方 UI。发行验收必须在脱离开发仓库的机器上完成。

## 5. 数据所有权和版本演进

沿用[系统架构 §6](system-architecture.md#6-所有权与当前接入范围)。DSH 读写其原始 Session。Assistant 保存伙伴、任务、路由及底层会话关联。各产品维护自己的数据库和文件。Vora Client 管理展示偏好及可恢复的本地草稿。应用使用稳定 ID 关联对象，避免把 DSH 原始事件结构传播到产品组件。

| 版本记录 | 兼容规则 |
| --- | --- |
| 产品版本与最低安装包版本 | 延续 [release.json](../../../release.json) 的产品、外壳和更新要求。原生依赖、启动方式或运行时变化随完整安装包发布 |
| 客户端 API、Host API、插件要求 | 清单声明版本范围和必需能力。新旧组合不兼容时保留已安装版本并说明原因 |
| 运行时锁定文件 | 记录上游标签、提交、依赖摘要、预设和 Profile 摘要、适配器版本、平台与原生依赖。构建和生产测试读取同一份记录 |
| 数据格式 | 分别记录 DSH Session 格式、Assistant 和各业务库的可读写版本、迁移程序及恢复限制 |

Vora 按需求选择 DSH 发行标签。核心包按已验证的同版组合更新。官方客户端独有变更可跳过。安全修复优先评估。引擎新增能力、性能和模型更新按需求进入候选测试。保持上游源码原样。仓库拆分与运行时升级分别决策。

运行时升级须审查 [引擎服务检查](../../../packages/dsh-assistant/dsh/partner-engine.js)、Agent 生命周期、工具与审批事件、会话读取、模型配置、预设、原生模块和插件解析行为。升级可以跳过发行标签。数据格式转换须具备完整的[相邻版本迁移路径](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/session-format-status.md)。缺失转换器时停止升级并保留旧版本。具体发布与恢复条件见[迁移计划](../development/independent-client-migration.md)。
