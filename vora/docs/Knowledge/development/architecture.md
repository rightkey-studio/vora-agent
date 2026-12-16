# DSH 插件实现架构与关键契约

本文记录当前 DSH 集成。独立客户端的进程和接口设计见[目标架构](../architecture/independent-client.md)，交付条件见[迁移计划](independent-client-migration.md)。

本文维护版本相关的实现边界，系统职责和数据所有权见[系统与产品架构](../architecture/system-architecture.md)。当前插件通过 DSH 原生 Agent、Session、工具、审批和生命周期扩展能力；伙伴系统重构后，Assistant 持有伙伴时间线，并可把 Codex app-server 等外部 Agent 作为执行引擎，见[伙伴系统规划](../../dsh-plugin/partners-plan.md)。声明式元数据、服务注册、实际会话可见性与实机验收分别判断。

## 1. 包与 Profile

一个可安装插件包至少包含：

```text
packages/<name>/
├── package.json
├── cordis.patch.yml
└── dsh/
    ├── index.js   # Host 半边
    └── client.js  # Web Client 半边（可选）
```

`package.json` 的职责彼此独立：

- `exports` 让 Loader 能解析 Host 与 Client 入口。
- `dsh.bundle.patch` 指向 bundle patch。
- `dsh.client` 声明 Web 客户端、外部模块与预取策略。
- 本项目的 `dsh.meta` 是 Hub 的发现契约，不是 DSH 核心的通用插件配置 API。

Profile 从空树开始依次叠加 `dsh.profile.bundles`、Profile `cordis.patch.yml`、Home `cordis.patch.yml` 和命令行 `--patch`。按 id 的 patch 会替换整份 `config`，不是深度合并；需要保留的字段必须重述。不要修改生成的 `cordis.yml`。

官方 Desktop `0.2.1-rc.3` 包装同一套 Web Client，保留 `dsh.client.platform: web`。它独占 `$DSH_HOME/profiles/desktop` 及应用内签名运行时，Web Profile 的依赖、启停和源码补丁不会自动继承；共享会话历史不能证明插件已加载。桌面页面 origin 为 `dsh-app://app`，HTTP 请求由外壳转发到经过认证的 Host，不能从 `window.location.port` 推导 Host 端口。插件继续通过 Host 服务与客户端契约接入，不改签名应用、不跨 Profile 共享执行依赖。安装与版本证据见[官方资料索引](official-sources.md)。

本项目启停读取官方 `pluginInventory.list()` 的 Loader 投影，并复用插件市场的 `/dsh-market/toggle` 写入口。市场同时维护热挂载、启动重放和用户 patch，仅调用 `entry.update()` 不能保证重启后状态一致。共享配置只保存业务参数，不再承担启停。

## 2. Host 半边

助手、工作台和内容运营初始化存储后才注册接口。Windows 使用用户目录继承的 ACL，保留目录类型和链接检查，不把 Node 返回的权限位当作访问控制列表。自定义 `DSH_PLUGINS_HOME` 应放在当前用户的私有目录。macOS 仍校验所有者和 POSIX 权限。Windows 下 Codex 优先使用 PATH 的原生程序，再查桌面版与 npm 的原生程序，见 [KB-310](knowledge-base.md#kb-310windows-插件初始化与-codex-发现)。

Host 插件使用 `export { name, inject, apply }`。所有直接访问的 Cordis 服务都应在 `inject` 中声明；延迟出现的可选服务使用 `ctx.inject([...], scope => ...)`，并让注册与 disposer 归属该 scope。

重要边界：

- `apply` 只负责注册能力，不应启动脱离 fiber 生命周期的游离工作。
- 事件拦截器必须遵守 waterfall 约定；包装 `next()` 后应保留下游结果，除非有意替换。
- `agent/pre-step` 的 `enter.messages` 是该步骤完整、冻结的输入批次。注入内容要明确是临时请求材料、持久 surface 事件还是两者。Agent 组装时注册的 prepend 监听包在更早注册的监听外面；核对一步实际收到的批次，读 `step/start` 之后写入的 `user/message` 事件或模型请求（KB-226）。
- Host 配置和凭据不能下发浏览器；客户端只保留展示所需的最小状态。
- Hub 的 secret 判断以 schema 字段类型为准，不能只遮蔽名为 `apiKey` 的键；逐字段仅返回是否已配置（KB-055）。
- 任意 Host/Cordis event 不会自动转发到浏览器。公开 Connection RPC 是 unary；没有正式推送契约时，用持久单调 cursor 加激活/聚焦/可见性恢复和低频轮询实现 UI 收敛。
- `webServer.register` 的自注册资源路由不自动继承 Connection RPC 的浏览器认证。只提供包内资源时仍须限定请求来源、真实文件边界与 MIME，不能将其扩展成任意路径或网络代理；Vora 的本机同源资源边界见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。
- Agent scope 的 `tools`、`skills` 和 `systemPrompt` 必须通过 `agent.ctx.inject(...)` 取得并注册；直接访问未注入服务会拒绝 Agent 创建。

异步业务任务应使用稳定消息 ID 投递 `Agent.followup()`，在 RC.2 中通过 `agent/inbox/spliced` 的队列移除与当前 `turn/start` 关联对应轮次，再读取该轮次的终态。`whenIdle()` 等待整个 Agent 的活动收敛，不能说明某条输入成功完成；一个工具返回也不能代表整个 Agent 任务结束。Inbox 只拒绝当前仍排队的重复消息 ID，已领取的 ID 可再次投递，跨重试幂等必须由业务层结合持久 Session 对账维护（KB-054）。

Call 只经 Assistant 的 `assistantVoice` 通过 Vora 工作（[Assistant「语音委托」](../../dsh-plugin/assistant.md#语音委托assistantvoice)）：MOSS-Live 交来的委托是 Vora 的一条输入，与打字同样经伙伴协调层排队或引导进运行中的一轮，所以 Vora 用 DSH 还是 Codex 都可用；这一轮的最后一条回复就是委托结果。委托 ID 是幂等键，同一委托不重复执行。Call 不再读写 DSH Agent 的 Inbox、`followup`、`steer` 或自己的任务账本，产品工具的写入授权也不再经 `callTaskAuthority`：语音输入就是用户本人的输入。

应用播放操作保留 Call 的当前语音状态和 Vora 动作。音量优先级由 VoiceClient 的交流状态和 NativeAudio 的实际队列共同决定：聆听启用系统语音活动动态 ducking，助手播放期间强制压低其他音频，本地待机释放语音处理并保留普通输入采集；不修改用户系统或应用音量。

Call 的远端清理属于根作用域，不能跟随可选 Assistant 注入作用域消失。通话失效立即撤销所有者资格，但资源占位保留到 Stop 和结束状态落盘；会话记录失败仍需清理。任务在异步 intent 写入之后、followup 之前还需同步验证当前主会话身份与重置边界（KB-056）。

Call 由 `shell.overlay` 注册生命周期，以 Portal 挂到 document.body，跨过 overlay 自身的层叠上下文，保持在设置窗口上方（KB-059）。媒体 controller 由 Host LocalVoice 持有，不属于页面或浮球组件；Vora 独立消费实际播放电平快照，页面隐藏时暂停绘制。连接状态以云端会话创建及 Host 启动成功为准，不等待首音频帧。首次连接与待机恢复在控制器成功激活、VoiceClient attention 门开放后统一发送一次短问候；失败、重复与过期恢复不发送。音频验收仍须另查实际输入/输出（KB-060）。语音设置的目录、默认值和校验统一读取 Call schema，Hub 只负责通用表单和持久化。

配置字段可声明 `preview.path` 与 `preview.fields`，由 Hub 的通用播放器将当前草稿提交到插件自身的同源音频接口；Hub 不导入 Call 代码或读取语音凭据。试听生成和资源取消归 Call 根作用域，播放和有限缓存归设置组件。试听不进入 CallController、MainBridge 或持久账本；更换音色只改草稿，保存仍是唯一配置写入入口。

普通问题的答复边界位于 Client：官方 Remote waterfall 创建 `PendingQuestion`，`uiSession.pendingInteractions` 提供每个 Session 当前可操作的 carrier。调用其 `answer` 才会结算等待中的主 Agent；新增 followup 不能回答已经阻塞的提问，也不应另建 Host answerer 与官方 Web 竞争。Call 将当前问题传给语音模型，完整答复先由原生卡片预填并展示，再结算同一个 carrier。用户明确要求提交已填内容时，由独立语音工具读取当前原生草稿并结算同一卡片；不重新排队，也不覆盖手动修正。草稿展示扩展由精确版本/SHA-256 补丁维护，生命周期和手动输入仍归原生 QuestionFlow；审批与计划审阅不进入语音提交。参见 KB-064 和 [Call 原生提问](../../dsh-plugin/dsh-call.md#任务状态播报与原生提问)。

语音与原生问题协议在 Client 适配：模型只输出自然语言 text，Client 统一写入原生 custom 并清空 selected；问题 ID、通话身份与整批完整性仍严格校验。不能要求口语逐字匹配 option label，或把原生 selected/custom 的互斥规则转嫁给语音模型。序号和简称由模型基于原问题理解，标点及补充说明保留为用户文本；手动选项交互继续使用原生规则。

Call 在 status 预检、prepare 入参及返回值中双向核对 CALL_PROTOCOL，不兼容版本不能进入媒体连接。Host 负责向语音模型声明工具，当前 LocalVoice 在 Host 内运行 VoiceClient，浏览器承接原生问题卡片交互；协议调用方与控制器必须版本匹配。源码 link、Client 构建或页面刷新均不能证明 Host 已加载新声明。协议不兼容时升级版本号，并在通话 journal 保留版本供诊断；参见 KB-025。

## 3. Client 半边

静态 Web 插件使用：

```js
window.__ModuleLoader__.load({
  id: '@scope/package',
  factory: (require) => ({
    inject: ['slots'],
    apply(ctx) {},
  }),
})
```

执行 bundle 只登记 factory；模块体、副作用和 CSS 在 factory 被物化时才运行。依赖只能来自 DSH 静态基座或 `dsh.client.external` 声明的精确提供方。把全局监听器、对象 URL、样式和 slot registration 都绑定到 Cordis effect/disposer，确保禁用、HMR 和刷新不会留下旧实例。

factory 包装必须原样保留编译结果；按行缩进或删空白会改变模板字符串，可能破坏 SDK 内嵌的 SDP 等协议。构建检查须执行产物验证字符串语义，不能只检查语法和产物是否过期（KB-057）。

Remote 子服务需要同时注入访问路径上的父服务和命名子服务：访问 `ctx.remote.session.prompt` 时，Client 必须声明 `inject: ['remote', 'remote.session']`，仅保留任一项都会触发 Cordis 访问错误。现行官方 Chat Client 与真实发送错误共同确认这一围栏；见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。

dsh-call 的角色模块通过可选 Cordis Client 服务 `dshCallVisual` v3、`dsh-call.character` 单角色槽位与 `dsh-call.actions` 按钮槽位接入。Call 持有唯一语音控制器，角色模块只订阅快照并转交明确控制；订阅者异常不得中断语音观察路径，视觉卸载只撤销自身订阅与界面。角色槽位上报加载状态，按钮槽位提供 Call 的 `Button` 组件；当前服务还提供绑定同一 VoiceRemote 的 `Dock`（沉浸界面的控制坞，与悬浮胶囊共用菜单），消费者通过 `surface` 把自己的配色和浮层容器交给它；Vora 只移动同一个角色 canvas 容器实现悬浮/沉浸切换。该服务是本项目内部契约，同包复用控件和渲染器；见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。 沉浸界面的聊天面板挂载 Assistant Web Client 提供的 `assistantEvaChat` 组件，Call 不读取会话。

## 4. UI 槽位

槽位有三个角色：owner 声明 slot，occupant 注册组件，renderer 渲染获胜项。插件应使用 `ctx.slots.inject(name, () => ctx.slots.register(...))`，这样无论 owner 先后激活、重新声明或卸载，注册都会随声明生命周期收敛。

single slot 不允许同一 priority 存在两个注册；数值最低的 priority 获胜。覆盖官方组件时应使用与官方不同的 priority，并保存、释放自己的 disposer。禁用插件的正确行为是撤销自己的 shadow，让官方注册自然恢复，而不是尝试删除官方插件。

优先使用稳定的 `data-slot`、slot props 与官方组件契约。构建哈希类名只能用于观察，不应成为插件选择器或逻辑依赖。

Renderer 会在每个 outlet 外增加一个 `display: contents` 的 `[data-slot="<slot-key>"]` 锚点。需要把 additive slot 作为生命周期锚点并 portal 到相邻官方区域时，应从该稳定锚点解析层级；不要假设 registrant 的首个 DOM 节点直接属于 owner 布局容器。

如果目标区域本身是 single slot 且没有 additive 子槽，不能注册第二个同名 occupant 来拼接小功能，否则会 shadow 整个官方 surface。纯新增内容可以由 additive 生命周期 registrant portal 到目标 `[data-slot]` outlet；需要重排官方交互组件时，应读取当前获胜 entry，shadow 为组合容器并且只实例化一次原官方组件，同时透传其 `store`、`inject`、`locale` 与子槽渲染能力。不要复制官方项目树，也不要并列渲染两个共享同一 store 的官方 Browser 实例。组合层只按稳定语义属性标记和重排真实官方节点，并在 effect 清理时恢复 DOM 所有权。

当前 `0.1.5-rc.2` 使用 `main.conversation.presentation` 组合契约承载 Assistant 应用，Client 通过 Cordis `assistantApps` 服务注册应用。应用打开前导航到唯一 Main，宿主始终保留传入的官方 `conversation` 实例；业务表面覆盖中心区域，展开入口把同一实例呈现为小窗。“全屏打开主会话”关闭业务表面，小窗收起只隐藏会话容器。因此 transcript、思考/工具轨迹、composer、草稿和 `userQuestions` 仍由官方实例提供，不复制 Conversation 或依赖内部 DOM 布局。

`assistantApps.watchChanges({ readVersion, refresh, onError })` 是应用客户端的统一提交后刷新调度契约，返回卸载函数；业务插件通过自己的 RPC 查询持久化游标与投影。激活时读取，前台约每秒检查，隐藏时暂停，聚焦和恢复可见立即检查；成功应用数据后才确认游标，失败保持旧内容并重试。它不共享业务状态、不增加逐标签页 SSE，也不把正在生成的工具参数提前当作正式记录。主会话工作动效由原生 Session 列表的 Main `running` 驱动，详细过程继续使用官方实时会话。参见 KB-018。

## 5. Session、transcript 与模型 surface

`0.1.2-alpha.3` 将聊天节点渲染公开为 keyed `conversation.chat.node`，`context` 是其中一个 key，组件可通过 `useChat` 读取当前已加载的节点顺序。它是单节点替换边界，不是按插件来源选择的 chain，也不是跨消息分组接口。覆盖 `context` 会影响所有上下文来源，必须保留其他来源的官方呈现；跨节点折叠还须处理 ChatView 外层行、滚动锚点与历史分页，不能把组件返回 null 等同于列表节点消失。参见 KB-063。

该版本不允许 shadow entry 再声明官方已拥有的 children，且 renderSlot 会校验调用方的 children 授权；仅复制 component/store/inject/locale 不能完整复用 Chat。Call 使用版本及 SHA-256 围栏保护的展示扩展补丁，由官方 Chat entry 声明 `conversation.chat.presentation` chain，并传入原先装配的 props 与 renderChat。适配器在这一层转换展示列表，保留官方回调和单个 Chat 实例；无适配器时原生回退。展示扩展的版本围栏与原生回退见 [KB-063](knowledge-base.md#kb-063上下文单行折叠与跨消息分组是不同的-ui-边界)。

Desktop `0.2.1-rc.3` 的主视图当前会话由 `uiSession.current` 的 key 表达，不从列表运行状态推导导航。Chat 的普通 context 可以保留在 nodes 而不进入 order，唤醒任务使用 turn-trigger，过程控制节点声明 `groupTree: "turn"`；实际列表由 Conversation 的 grouped entries 组织，并由 `ChatView` 交由子插槽 `conversation.chat.flow`（`ChatFlow`）渲染。`ChatPresentation` 将包装后的 `{ useChat, useChatNode, renderSlot, flowSlotRef }` 传入 `conversation.chat.flow`，使 Call 适配同时接入 grouped entries 与完整的 `useChatNode(key, selector, equal)` 契约，并在非语音节点上回落到 `ChatFlow` 原有的 `conversation.chat.node` 槽位，保留原生过程分组和会话数据。详见 KB-063、KB-109。

`Session` 是仅追加事件日志，`session.surface` 是面向模型的有序投影，两者不是同一份历史：

- `surfaceOp: 'append'` 把消息追加到模型 surface。
- `{ op: 'replace', start, end }` 用新事件遮蔽一段旧 surface，但不会删除原始日志。
- `session.deriveMessages()` 只读取当前 surface。
- 面向人的 transcript 应投影原始追加来源事件，因此仍能显示已被模型 surface 替换的历史。
- `sourceEventSeqs` 记录替换事件引用的原始来源，必须引用更早且有效的事件。

Host 的 `sessionController.inspect(sessionId, signal)` 可读取已有或持久 Session 而不激活 Agent。读取聊天投影时按正式来源识别人类消息、模型正文和插件通知，不依据正文中的角色名称判断身份。`assistantMain.resolveExisting()` 会打开 Vora 的引擎会话，只给真要用她 Agent 的调用方；只要模型的调用方用 `modelRoute`；见 [KB-074](knowledge-base.md#kb-074独立语音视觉层须隔离生命周期与历史读取)。

需要“历史可见、模型不可见”的内容时，应显式设计 transcript 载体和 surface 替换，不能只依赖 UI 隐藏。完成后必须直接检查 `deriveMessages()`，证明敏感或不兼容的内容没有进入模型输入。

`0.1.2-alpha.3` 的外部自定义事件存在写入/读取不对称：`Session.append()` 可接受未知事件名，但不会将第三参数中的 `ignorable` 写入信封；`sessionPersistence` 在读取时拒绝未知且未标记的事件。仅用 `Session.create()` 重放通过不足以证明持久历史可恢复。插件需要永久保留的对话记录优先使用官方 `user/message` 的 plugin notice 与明确的 surface 意图；不要伪造需要真实 turn/step 的 `assistant/message`，也不要给已经冻结的事件补标记（KB-053）。

归档只改变 Workspace 可见性，不删除追加日志。rc.8 的公开 Client API 没有 unarchive，且打开归档 Session 会被当前选择投影清空；需要展示历代记录时，应以 `session.history` 分页只读投影日志，不恢复 Agent、不改 active Session。逻辑入口与物理 Session 的对应关系由插件状态维护，历史清单仍从 DSH Session 持久化筛选。

## 6. 图片附件的三个状态

图片容易混淆为同一个对象，实际上至少有三种状态：

1. 浏览器临时草稿：`File`/object URL，只用于发送前预览，刷新即失效。
2. DSH 持久附件：`ctx.attachments.saveImages()` 返回的 `ImageAttachmentRef`，可以写入会话、授权读取并跨刷新显示。
3. 模型图片输入：surface 消息中的 `image` block，由具体模型路由进行能力准入。

官方要求会话事件只持久化 attachment ref，不保存浏览器路径、object URL、提供方 URL或 base64。调用 `saveImages()` 时整批先准入再返回，不应假设失败时存在可用的部分引用。

非 Session 业务记录也可以保存同一 `ImageAttachmentRef`，但授权读取和可迁移性由业务插件负责：导出必须同时读取并打包图片字节，导入重新准入并核验内容寻址 ID。当前 attachment v1 只承诺图片，不应把任意文件临时路径套成 attachment ref。

本项目视觉插件把这三层刻意分离：输入端使用插件自有临时预览，不写官方 draft `imageIds`；发送时保存官方持久附件供历史 UI 使用；图片历史载体立即被纯文本视觉任务从模型 surface 替换，主模型只接收文本和视觉工具证据。

Call 的折叠语音记录直接使用 Web ModuleLoader 提供的官方 `DisclosureRow`；图标切换、间距及键盘交互归原生组件，插件只适配分组内容和展开状态。该 Web primitive 必须作为构建 external 保留，不能复制交互实现来替代（KB-063）。

## 7. 外部执行与硬件入口

控制层面向主会话及其他获授权的 DSH 会话。Home、Agent Desktop 当前在 Host `tools` 服务注册声明式参数与执行回执，注册入口未限定 Assistant 身份；实际可见性、Preset、权限和设备环境仍需逐项核验。相对地，工作台工具绑定 Assistant scope，并在执行时校验身份与轮次。Hub 的配置发现和 Assistant 的应用导航注册均不替代这些业务与权限契约。

Web Client 的浏览器权限与 Host 的执行权限独立。DSH `0.1.2-alpha.3` 的 `dsh-mcp-client` 能通过 stdio 或 Streamable HTTP 将外部工具接入 DSH Agent 的工具作用域；浏览器扩展、电脑自动化服务和家庭设备中枢可作为工具提供方。能力作用于执行器所在机器及其授权范围，安装 Web UI 或桌面外壳本身不增加执行权限。

`@dsh-plugins/dsh-agent-desktop` 固定依赖官方 agent-desktop 0.9.4，直接调用包内原生程序。常规命令封装为单条 JSON batch，上游拥有树、引用解析、语义与物理动作及原始回执。`agent_desktop` 默认语义模式，用户在卡片授权后可使用 physical 模式。`agent_desktop_authorize` 绑定真实会话和应用进程实例，分别管理 input/capture；撤销、会话结束或卸载终止在途执行。`agent_desktop_look` 复用上游无阴影窗口导出，临时路径由 Host 管理；视觉调用通过 DSH `ctx.llm.prepareCall()` 与官方附件服务执行。当前会话模型支持图片时优先选用，其他注册模型按适配器推荐顺序选择；没有已声明图片能力时明确失败。截图身份、窗口几何和视觉目标均由 Host 核验，模型不能传裸坐标、目录、剪贴板、CDP 或 force。详情见 [Agent Desktop](../../../packages/dsh-agent-desktop/README.md)。

运行状态在插件私有根目录按真实 DSH 会话隔离，环境移除上游外部覆盖项；一个 Host 内调用串行化。取消、超时和卸载终止拥有的进程组，等待退出后结束调用。上游回执的 delivery/verification 和业务状态分开；失效引用重新观察，未知结果不自动重发。普通窗口管理可以改变前台，但语义输入不降级为物理操作。实际界面能否表达任务须独立验收。

权限引导由本包 Web Client 的 shell.overlay 与 settings.section 承载。首次工具权限错误公布缺失的无障碍权限；只有用户点击回环 RPC 才打开固定无障碍设置页，再由同一个 Host 检查。启动不弹窗，恢复不重放动作，也不使用上游会同时申请三类权限的 permissions --request。真实 Desktop 的授权归属与工具调用另行验证，不修改签名宿主。接口、安装与边界见[应用控制](../../../packages/dsh-agent-desktop/README.md)。

外部设备向 DSH 提交任务属于输入渠道，不能由 MCP 客户端的工具发现反向推导。新增音箱渠道应适配已有主会话任务与结果机制，分别定义设备身份、重复输入处理和回复去向；接收识别文字与接收实时音频是不同适配边界。当前 Call 的 Host LocalVoice 本机媒体与浏览器遥控契约不是通用音箱协议。

Home Assistant 的 MCP Server 与小米官方 Xiaomi Home 集成提供了家庭设备控制的候选工具链路，但不自动提供小爱音箱麦克风输入，也不证明全部设备可离线控制。已通过本机 Home Assistant 的动作工具完成 Sound Pro 控制挂灯及状态回读，并获得用户实物确认；后续独立 Host 的 HA 鉴权、DSH 主会话模型调用家庭工具也已实测关闭和恢复开启。麦克风到主会话的语音控制入口仍需单独验收。相关契约和验证边界见 KB-069。

`@dsh-plugins/dsh-home` 是独立 Host 插件，通过公开 `tools` 服务注册灯具工具 `home_lights` / `home_set_light` 和空调工具 `home_air_conditioners` / `home_set_air_conditioner`，设置复用 Hub。DSH Call 经现有 `dsh_request` 交给主会话，文字使用同一工具；主会话忙时保持原有排队机制。灯具和空调分别维护默认目标、名称与别名，来自用户配置，模型不能传任意服务名或未开放的设备。工具按实体实时声明的能力校验亮度、色温、颜色、模式和渐变，使用标准灯光服务；全部指定参数匹配才确认完成。空调按实时能力与 HA 系统温度单位校验，使用标准 `climate` 服务，依次执行模式（或开启）、温度、风速、扫风，每步连续两次回读匹配累计目标才继续；部分失败或取消立即停止后续动作，不自动回滚或重发。通过 `hvac_mode` 判定启停，不能用插座通电或压缩机 `idle` 代替；写入锁与取消边界由两类设备共享。已确认状态、已经处于目标状态和执行未确认分别返回；HTTP 发送后的超时、取消和卸载不证明操作已撤回。详见[家庭控制说明](../../../packages/dsh-home/README.md)。

家庭环境由同一 Host 插件管理：`home_setup` 提供诊断、启动及固定安装/授权入口；日常控灯在设备写入前检查 HA，不可达时仅对明确匹配的 macOS UTM HA 虚拟机执行一次启动，再异步、可取消地等待服务。原主会话工具等待完成后继续原请求，语音入口仍沿用已有异步任务桥，不另建会话。已运行 VM、远端服务及授权故障不会触发强制重启，写后未知状态不会重放。首次安装采用[包内 SOP](../../../packages/dsh-home/SETUP.md)，凭据仍由 Hub 的私有设置承载；模型只获得诊断和下一步入口，登录/扫码/系统授权须由用户完成。实机与失败分支证据见 KB-069。

灯光控制读取 HA 标准实体声明的能力，再通过 `light.turn_on` 的亮度、Kelvin 色温和效果参数执行；协议与型号差异由现有设备集成处理。灯具的数值范围和效果列表来自运行时，不按型号写死，也不从派生的 RGB 状态值推断 RGB 控制能力。自然语言的最暖、最冷映射到该灯实际 Kelvin 下界、上界；最低开启亮度与关灯是不同意图。挂灯已通过标准接口写入亮度、色温和预设模式并逐项回读；彩色和渐变仍以测试灯验证为限。

当前家庭交互方案以电脑上的 DSH 为统一语音入口，米家设备控制及小爱能力作为执行工具。支持机型的音箱可接收带静默参数的文字指令，无需新增音箱语音输入渠道；明确设备的控制与状态读取也可通过家庭中枢完成。音箱的蓝牙 Mesh 网关能力不等同于 Xiaomi Home 集成要求的本地中枢接口。电脑常驻还须区分 Host 服务存活与麦克风可用：当前 Call 的采集和通话心跳由 Host 的 LocalVoice 持有，后台唤醒须验证实际设备与 Worker 持续消费，不能仅从 Host 进程常驻推断。

Sound Pro（L17A）的公开 MIoT v1/v2 规格均声明文字播报与带静默参数的文字指令动作，具体映射见 KB-069。已验证的硬件路径使用小米官方 Xiaomi Home 集成完成授权与设备导入，再调用 `notify.send_message` 向音箱的 Execute Text Directive 实体传入文字与静默布尔值。家庭控制 Host 工具使用 HA 标准 `light.turn_on` / `turn_off`，直接传递灯光参数并读取目标实体核验；设备协议和网络路径由集成负责，音箱文字桥接保留为独立能力验证。实体 ID 必须来自实际导入结果。蓝牙音频连接与这条网络控制链路独立。

Home Assistant 部署验收应先结合核心进程状态、应用错误与实际 HTTP 页面验证服务健康，再验证 Xiaomi Home 固定 OAuth 回调地址、账号授权与设备动作。新版本的默认端口可能与固定回调端口不同，首次配置期间的跳转不应被视为永久入口；真实回调须保留路径和查询参数，并保持原配置向导打开直到家庭选择与设备导入完成。虚拟机启动、集成文件安装、账号授权、物理设备执行是独立完成条件；桥接或共享网络模式不能据此证明本地中枢或离线控制可用。

## 8. 米家接入与插件维护

Home 将运行所需 SOP、引用资料与工具打包交付：[mihome-manage](../../../packages/dsh-home/skills/mihome-manage/SKILL.md)。Assistant 主规则只做能力路由；模型按需加载技能，设备目录及进度由工具读取，避免主提示中保存过时设备清单。Hub 提供原子配置合并和版本冲突检查，Home 维护统一目录及分类默认目标，已有四个灯光/空调工具保留兼容。

适配开发与启用分离：原 Main 在候选目录修改 Home；Assistant 独立执行器封存、运行隔离检查、等待 Main 和通话空闲、核对加载版本并恢复失败候选。任务身份跨重启保存，继续原 Main；执行器和其他插件不在自动修改范围。完整阶段与恢复契约见 [dsh-plugin-maintain](../../../packages/dsh-assistant/skills/dsh-plugin-maintain/SKILL.md)，已验证宿主边界见 KB-075。

### 运行中规则与自维护

Assistant 的规则正文支持热更新，但每次必须整体匹配已加载的配置声明。运行实例保留最近一次通过校验的规则，拒绝无效候选并在严格上下文预览中报告；冷启动没有基线时失败。该机制仅保护规则读取，不把任意源码修改变成安全热部署。Main 可在隔离目录开发自身或其他插件，涉及自身依赖的启用由外部执行端负责。现有 Home 执行器仍只接受原有 Home 范围，不扩大跨插件写权限。见 [上下文模块规范](../standards/context-modules.md)及 KB-088。

## 零补丁运行

插件只依赖官方包的公开接口运行，默认配置没有源码补丁与 Desktop `runtime-overrides`（partners-plan §10.1）。聊天、排队、审批、提问与停止由伙伴界面自己实现；伙伴会话的输入队列与失败恢复归伙伴协调层（`packages/dsh-assistant/core/engine/conductor.js`）；伙伴记忆在伙伴目录，不依赖 OpenViking；旧主会话已一次性迁入插件消息库，官方会话格式读不了的旧日志不影响其他会话（KB-229）。插件 RPC 通过 `connection.register(owner, channel, handler)` 用插件自己的 Context 注册，Web 与 Desktop 都不需要改 Connection（KB-228）。

图片准入以提交为边界，DSH 附件服务校验并持久化图片；伙伴发送图片前先经引擎暂存，`dsh-vision` 已移除。详见[图片输入](../../dsh-plugin/image-input.md)。

`scripts/check-desktop-runtime.mjs` 用官方应用的 Electron 运行时在全新临时 Home 引导 Desktop Profile，核对 Profile 没有覆盖目录、官方包都解析到应用内部、全部插件启动，并在官方 Agent 循环上验证 Vora 队列的停止与恢复。

普通项目会话不经协调层，用官方 `dsh-agent-loop` 的 Inbox，与删补丁前相比能力变化如下：

| 能力 | 补丁版 | 零补丁（默认） | 去向 |
| --- | --- | --- | --- |
| 失败后续跑 | 一轮失败后等 1 秒、2 秒自动开始下一条，连续第三次失败停下 | 排队的输入要等用户再发一条才开始（那时先发出旧的） | 可选补丁 |
| 重启或卸载保留排队 | 卸载时 `keepInbox`，未开始的输入保留 | Host 正常退出或卸载时清空，持久记为取消，与用户删除同形 | 可选补丁 |
| 停止与重启后暂停、「继续队列」 | 停止或重启后暂停，暂停中新输入不唤醒，`resumeQueued()` 放行 | 停止保留排队（官方 `keepInbox`），下一条输入发出时先跑它们；没有暂停与继续 | 删除 |
| 排队项带图编辑 | `session.updateQueue` 接受图片与 `expectedContent` | 官方队列编辑只收文字 | 删除 |
| 图片路由准入 | `imageRoute`、适配器停用时暂停 | 与官方模型图片能力校验相同（仓库里没有 `imageInputAdapter` 提供者，行为不变） | 删除 |

前两项公开扩展点替代不了（KB-230）：仓库保留一份默认不应用的补丁 `patches/dsh-agent-loop-queue.json`（Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 两版 SHA-256 围栏），工具 `scripts/patch-dsh-queue.mjs`（文件头写有应用与撤回命令），检查 `scripts/check-queue-recovery.mjs`（`check:upgrade`）；`check-desktop-runtime.mjs` 核对应用内的官方文件仍与补丁匹配。是否应用是用户切换日常 Profile 时的可选项，属于部署，由人决定：应用后每次 DSH 升级都要重新核对 SHA-256，Desktop 自动更新后旧覆盖包与新运行时混用会重现 KB-109 的启动卡死，Desktop 的零补丁断言也要改为只允许这一个覆盖包。后三项的入口在已删除的界面补丁里，单独保留没有入口或没有使用者，随界面补丁删除（只留暂停会让项目会话的队列在停止或重启后卡住）。


## 资讯处理与独立模型调用

资讯热点属于产品层，SQLite 与任务调度随插件 Host 生命周期运行，Client 只经 `/dsh-news` RPC 访问业务层。页面关闭不会停采集；停用取消当前执行并保留任务和响应回执，重启复用已保存响应。模型任务不进入 Main 的收件箱或聊天历史。

`assistantMain.modelRoute()` 只用于取得 Vora 的模型，不打开她的会话；每次请求通过 `ctx.llm.prepareCall()` 固定模型与推理配置。自定义连接使用官方适配器并按连接版本注册独立路由，防止异步阶段间切换连接污染在途调用；密钥仅在 Host 私有配置及适配器闭包中。详情与验收范围见[资讯热点](../../dsh-plugin/news.md)。
