# 已验证问题与经验

## KB-001：single slot 同优先级冲突导致刷新偶发装载失败

- 适用版本：DSH `0.1.0-rc.8`
- 症状：页面刷新时偶发 `Failed to load plugins`，错误包含 `single slot "conversation.input.attachments" already has a registration at priority 0`。
- 根因：官方附件插件和自定义预览同时在 single slot 的 priority `0` 注册。Loader 并发激活使先后顺序不稳定，但无论谁后注册，同优先级都违反唯一性。
- 失败方案：依赖加载顺序抢占官方组件，或在启用时删除官方插件。这会把竞态变成全局耦合，并破坏禁用恢复。
- 规则：shadow 官方 single slot 时使用不同 priority；当前规则是数值最低者渲染。插件禁用/卸载时只 dispose 自己的 registration，让官方 priority `0` 自然恢复。
- 回归验证：多次硬刷新无 Loader 错误；启用时自定义 rail 获胜；禁用后官方 rail 恢复；不存在两个相同 priority。
- 证据：官方 slot 报错文本、`dsh-cordis-client-runner` priority 契约、官方附件注册实现和本项目浏览器测试。

## KB-002：复用官方草稿附件状态会重新触发模型图片准入

- 适用版本：DSH `0.1.0-rc.8`
- 症状：输入框可以显示官方附件预览，但发送到 `DeepSeek-V4-Pro` 时失败：`model ... does not accept image input`。
- 根因：官方 composer 预览不是独立皮肤；它由 draft `imageIds` 驱动，同一状态会生成模型 surface 的 `image` block，并触发当前模型路由的图片能力校验。
- 失败方案：直接把插件图片塞回官方 draft，再指望 Host 后续拦截。客户端/请求准入可能在视觉工具接管前已经拒绝。
- 规则：需要让纯文本主模型借助视觉工具时，输入预览必须与官方模型附件状态分离。插件可复用官方视觉规格，但不能复用会产生 `imageIds` 的 draft 数据链路。
- 回归验证：仅图片时发送按钮仍按纯文本草稿规则禁用；输入文字发送后 `deriveMessages()` 不含 image block；纯文本模型完成整轮。
- 证据：真实 DeepSeek-V4-Pro 错误、官方附件/模型准入行为、最终 E2E 会话。

## KB-003：显示了缩略图不等于图片进入视觉链路

- 适用版本：DSH `0.1.0-rc.8`
- 症状：粘贴后缩略图可见，但模型没有识图，或者历史与工具轨迹中没有图片证据。
- 根因：object URL 和 Client 内存记录只解决页面展示；它们既不是 Host 可读取的持久引用，也不会自动成为模型输入或工具调用。
- 规则：逐段证明 Client 上传/暂存、Host pending、发送时消费、视觉工具调用和 tool result。不要用“预览已出现”替代链路验证。
- 回归验证：轨迹出现真实视觉 tool call/result；主模型根据结构化证据回答；视觉端失败成为明确 tool error。
- 证据：本项目视觉插件最初链路和修复后的会话轨迹。

## KB-004：历史图片必须使用持久 attachment ref

- 适用版本：DSH `0.1.0-rc.8`
- 症状：发送当下可能看到图片，但历史不显示或刷新后丢失。
- 根因：浏览器 object URL、本地文件路径、提供方 URL 和 base64 都不是 DSH 会话允许的持久附件身份。官方 `MessageImages` 通过会话授权的 `ImageAttachmentRef` 加载内容。
- 规则：Host 先用 `ctx.attachments.saveImages()` 保存已经准入的字节，再把返回 ref 写入 `user/message` 的 `image` block。附件保存失败时必须明确降级，不能持久化临时 URL。
- 回归验证：历史图片 URL 为会话授权的 `blob:`；硬刷新后仍恢复；点击可打开官方灯箱。
- 证据：`dsh-attachment`、`dsh-client-ui-attachment` 官方文档与本项目刷新 E2E。

## KB-005：用 transcript 载体 + surface replace 同时满足历史展示和纯文本模型

- 适用版本：DSH `0.1.0-rc.8`
- 症状：直接写历史图片会让纯文本模型拒绝；完全不写图片又无法在对话历史中展示引用图。
- 根因：把 append-only transcript 和模型 surface 当成了同一层。
- 规则：先 append 一条带持久图片 ref 的用户历史载体事件，再追加纯文本视觉任务，以 `surfaceOp: replace` 覆盖载体范围并用 `sourceEventSeqs` 引用来源。Transcript 继续投影原始图片事件，`session.deriveMessages()` 只得到替换后的文本任务。
- 回归验证：官方历史图片可见且刷新后存在；`deriveMessages()` 只有文本；DeepSeek-V4-Pro 不收到图片；视觉工具和最终回答正常完成。
- 证据：`dsh-session` 官方 surface 契约、本项目 Session 级断言与 Web E2E。

## KB-006：官方尺寸仍可能因 box model 和纯图片布局被裁切

- 适用版本：DSH `0.1.0-rc.8`
- 症状：声明 `64px` 的 composer 缩略图实际变成 `66px` 并被输入框裁切；image-only 历史消息的图片被推到右边界外，且出现没有意义的复制动作。
- 根因：默认 `content-box` 会把 1px border 加到宽高之外；官方 user stack 对纯图片消息只有 max-width，缺少文本气泡时可能塌为零宽。
- 规则：缩略图明确使用 `box-sizing: border-box`；对 image-only 历史载体使用稳定 `data-slot` 恢复官方消息列宽、隐藏空动作，并把它与紧随的真实文字消息收紧成一个视觉组。不要依赖构建哈希类名。
- 回归验证：缩略图真实 bounding box 为 `64×64`，四周间距约 `12px`；历史图片位于消息列内，刷新布局不变，只保留文字消息的有效动作。
- 证据：真实浏览器 bounding box、截图和官方附件尺寸规则。

## KB-007：外部状态必须主动订阅，不能借用输入框重渲染

- 适用版本：DSH `0.1.0-rc.8`
- 症状：粘贴完成或点击删除后，缩略图直到用户继续打字才出现/消失。
- 根因：插件把图片保存在 React 外部 Map，却没有给组件提供可观察订阅；输入框 draft 变化只是偶然触发重渲染。
- 规则：外部 store 必须拥有明确的 subscribe/snapshot 或等价版本通知；每次增删立即发布。组件卸载时取消订阅并释放 object URL。
- 回归验证：不输入任何字符，粘贴完成立即显示，点击删除立即消失，切换会话不串图。
- 证据：本项目预览 store 修复与浏览器交互测试。

## KB-008：blank Session 的标题不会形成稳定主会话 UI

- 适用版本：DSH `0.1.0-rc.8`
- 症状：Host 已把 Session 标题改为 `主会话`，但 Workspace Browser 仍显示“新会话”，Conversation Hero 仍处于临时新建态，Agent 选择也可能显示默认 Preset。
- 根因：rc.8 的 Client 对 `blank=true` 使用固定“新会话”展示，不读取 durable title；`session.rename` 不会改变 blank。Session 只有进入正式 Agent turn 后才 materialize。
- 失败方案：仅反复 rename；或直接伪造 `turn/start` 写入 Session。前者不改变 UI 状态，后者绕过 Agent loop 的 turn/step/inbox 不变量。
- 规则：需要无模型地 materialize Session 时，通过 live Agent 投递精确的私有 plugin followup，并由预先注册的 `agent/pre-step` listener 拒绝该批次。预期日志是 inbox splice、`turn/start`、`turn/end(blocked)`；不得出现 `step/start`、`user/message` 或模型调用。显式 ID 的 `session.create` 可用于恢复同 cwd/Preset 的 cold Session，再从 `ctx.agents` 取得 live Agent。
- 回归验证：首次进入主会话与升级前遗留的物理 Session 恢复只初始化一次；重复 resolve 不重复；中断重试复用同 candidate；真实 Web 显示 `主会话 / Assistant`，输入框可用。当前 `/new` 只替换 surface，不再创建或初始化物理 Session。
- 证据：`dsh-agent-loop` inbox/pre-step 契约、`dsh-host-apiproxy` 显式 ID resume 实现、本项目 Session 日志与 Web 运行验证。

## KB-009：启动时验证 Home 不能保证 prompt-time 隔离

- 适用版本：DSH `0.1.0-rc.8`
- 症状：Host 启动时已验证专属 Home，但验证后若原目录被替换为指向项目的 symlink，只比较规范化路径字符串的 persona guard 仍会接受该 Session。
- 根因：`path.resolve()` 只规范化字符串，不解析文件系统对象；一次性的启动检查与后续 prompt assembly 之间存在目录替换窗口。
- 失败方案：只在插件启动或 Session 创建时调用一次 `realpath`，然后在 Agent 插件中比较路径文本。
- 规则：隔离身份相关的 prompt contribution 必须在每次 assembly 重新核验 Home 是当前用户拥有的真实目录，并比较 Home 与 Session cwd 的实时 `realpath`；任何读取或校验失败都 fail closed。
- 回归验证：正常 Home 能组装人格；启动后把 Home 换成项目 symlink 会在 prompt assembly 被拒绝；普通项目 cwd 同样拒绝。
- 证据：临时 HOME 中的真实 rename+symlink swap 对抗测试与修复后的 Agent section 测试。

## KB-010：变更 RPC 报错不代表服务端状态没有提交

- 适用版本：DSH `0.1.0-rc.8`，以及在一个请求内包含提交与后续清理的插件 RPC。
- 症状：Assistant `/new` 已把新 Main 提升为 active，但旧 Main archive 失败使 RPC 整体报错；Client 只显示错误并继续把旧 Session 当 active，旧会话仍能 claim `/new` 和接收普通输入。
- 根因：客户端把 transport/application failure 错当成事务未提交，忽略了 Host 状态机的提交点早于 retiring 清理。
- 失败方案：仅在成功响应时 adopt Host 状态，错误分支只写 error 字符串。
- 规则：有明确提交点的变更 RPC 失败后，Client 必须重新读取权威状态。若 active 已推进，应刷新列表并打开新 active、撤销旧身份；失败仍可呈现，但不能让 UI 停在已失效实体上。
- 回归验证：注入 archive 失败后，Client 再调用一次 status，adopt 并打开 `new-main`，旧 `old-main` 不再匹配 `/new` source。
- 证据：Assistant Client runtime fake、Host retiring 恢复测试和最终错误分支实现。

## KB-011：Slot registrant 的 DOM 父节点不是 owner 布局容器

- 适用版本：DSH `0.1.0-rc.8`
- 症状：组件已成功注册到 `sidebar.footer.action`，其他 Client 能力也正常，但用首个子节点向上寻找 footer/region 后 portal 的主会话按钮完全不出现，控制台没有 React 错误。
- 根因：Renderer 在 registrant 外增加 `[data-slot="sidebar.footer.action"]` 的 `display: contents` outlet 锚点。首个 DOM 节点的直接父元素是该锚点，不是 Sidebar 的 `footerActions`。
- 失败方案：按视觉布局猜固定 `parentElement` 次数，或改用构建哈希类名定位 Sidebar。
- 规则：从 registrant 节点 `closest('[data-slot="<slot-key>"]')` 取得稳定 outlet 锚点，再沿已验证的 owner 结构解析目标；portal 节点必须随 registrant effect 清理。
- 回归验证：真实 Web 的顺序为「新会话 → 主会话 → 工作区」，展开和折叠均可见；选中底色横向占满，刷新后不重复节点，控制台无错误。
- 证据：rc.8 `SlotOutlet`/`SidebarRoot` 实现、computer-use 展开/折叠截图与硬刷新控制台审计。

## KB-012：归档隐藏与历史读取必须分离

- 适用版本：DSH `0.1.0-rc.8`
- 症状：逻辑主会话轮换后旧 Session 从 Workspace 列表消失，用户也无法再看到旧对话；若尝试打开归档 Session，当前选择会被 archive 投影清空。
- 根因：Workspace archive 是全局可见性集合，公开 Client API 没有 unarchive；但 archive 不删除 Session 的追加日志，`session.history` 仍可读取。
- 失败方案：为查看历史而重新 `sessions.open` 归档 Session，或把对话复制进插件自己的第二份持久化。
- 规则：逻辑入口只保存 active 指针；历代清单从 DSH Session 持久化按所有权筛选，内容通过 `session.history` 只读分页投影。查看历史不恢复 Agent、不修改 active、不复制日志。
- 回归验证：真实主会话记录列出当前与 6 个归档 Session；选择归档记录能恢复旧的用户/Assistant 对话，关闭弹窗后仍停留在当前主会话。
- 证据：rc.8 workspace archive/session history 实现、Host 所有权测试和 computer-use 历史弹窗验证。

## KB-013：Workspace Browser 重排与项目菜单扩展必须复用单个官方实例

- 适用版本：DSH `0.1.0-rc.8`、`0.1.1-rc.2`
- 症状：自绘置顶项目树后，文件夹激活色、会话选中底色、悬停折叠控件、尺寸和间距都与官方工作区树分叉；尝试分别渲染“置顶”和“其余”两个官方 Browser 又触发 React `#185` 更新深度循环。另行绘制项目操作菜单也会丢失官方 portal 定位、悬停关闭和键盘行为。
- 根因：`sidebar.workspaces` 是 single slot，官方项目行和会话行没有公开扩展 seam；`ProjectRowItem` 在组件内把 `Menu` 项固定为 Rename/Delete，也没有项目菜单子 slot。两个 Browser 实例共享官方 store 和 effect，不是安全的只读投影。获胜 entry 的 `children` 也不能复制到 shadow entry，否则 `sidebar.workspaces.directoryFlow` 会被重复声明。
- 失败方案：复制官方构建哈希类名或重写项目/会话/菜单组件；在官方菜单 portal 落地后修改 DOM；渲染两个经过筛选的官方 Browser；在 shadow entry 上重复声明原 `children`。
- 规则：通过 `slots.entries('sidebar.workspaces')` 取得获胜 entry，shadow 为组合容器并透传其 `store`、`inject`、`locale`，但只实例化一次原 Browser。子槽 occupant 通过现有 entry 的 `component`/`inject` 桥接给原 Browser。置顶分区直接标记和重排这一个 Browser 已渲染的真实项目 group，选择器只依赖 `role="tree"` / `role="treeitem"` 等语义结构；标题节点移动必须由 layout effect 观察搜索态变化，并在清理时恢复到原 owner。需要扩展项目菜单时，在稳定的组合组件中各调用一次原 Browser、SessionTree 与 ProjectRow function component，只按语义 props 识别真实项目行和含 Rename/Delete 的官方 `Menu` element；向原 `items` 插入动作并转发原 `onSelect`/`onClose`，不得替换项目行或 `Menu` 实例。
- 回归验证：真实 Web 中主会话行与官方项目行同为 `256 × 34`；置顶项目保持官方文件夹激活色、会话选中效果和折叠/展开行为；项目菜单顺序为 Rename → Pin/Unpin → Delete，置顶与取消置顶会在同一官方树中迁移节点，硬刷新后状态正确；搜索进入/退出、刷新与返回主会话均正常，控制台无 React 错误，导航底色一致。
- 证据：rc.8 与 rc.2 `ui-workspace` live slot entry、rc.2 `ProjectRowItem`/`Menu` 实现、单实例 Browser DOM 契约、Client 菜单桥接测试，以及 Playwright 置顶—取消—硬刷新验证。
- 现状（2026-12-09）：项目置顶已从 Vora Agent 移除，shadow entry 只剩隐藏伙伴引擎会话的 `useSessions` 过滤；单实例规则仍适用于以后对工作区树的任何扩展。

## KB-119：主会话与伙伴会话不能进入官方工作区树

- 适用版本：DSH `0.1.5-rc.2`、Desktop `0.2.1-rc.3`。
- 症状：Assistant 已从 HiEva 打开主会话与伙伴会话，官方 Workspace Browser 仍把它们作为「未分组」下的普通会话显示。在 0.2.1 中只过滤 `SessionTree` 的 `useSessions` 不再生效，主会话重新出现。
- 根因：0.1.5 的 `SessionTree` 自己调用 `useSessions` 计算 Ungrouped；0.2.1 改由 `WorkspaceBrowser` 调用一次 `useSessions((state) => state)`，再把派生的 `list` 交给 `SessionTree`、Ungrouped 分组与搜索。
- 失败方案：继续在 `SessionTree` props 上替换 `useSessions`（0.2.1 中该 prop 已不存在）；在每次选择器调用中新建过滤后的对象（恒等选择器每次得到新值，有重复渲染循环的风险）。
- 规则：在只实例化一次的官方 Browser 的 props 上包装 `useSessions`，从 `ids` 中移除主会话与全部伙伴会话 ID，保留 `byId`；同一份 store 快照按 WeakMap 映射到同一个过滤结果，隐藏集合变化时才重新生成。
- 回归验证：隔离 Desktop 0.2.1 中打开 Eva 与标准模式伙伴后，官方树只剩「默认工作区」；Client 夹具确认 `ids` 不含主会话和伙伴会话，`byId` 保留，两次渲染得到同一过滤对象；项目菜单的 Rename、Delete、Pin 不受影响。
- 证据入口：`packages/dsh-assistant/dsh/client.js` 的 `hideSessionsFromWorkspaceBrowser`、`scripts/check-assistant.mjs`；官方 `@deepseek-ai/dsh-client-ui-workspace` 0.2.1 的 `WorkspaceBrowser` 与 `SessionTree`。

## KB-014：只读历史投影必须按 durable Tool 身份配对，并复用公开 Markdown primitive

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：归档会话中的工具调用全部显示“未完成”，用户与 Assistant 文本退化为纯文本；另行渲染 Assistant 时也丢失消息容器。
- 根因：`tool/result` 的 durable 配对身份位于 `event.data.message.source.callId`，结果 block 中的 `toolCallId` 参与消息一致性校验但官方投影不以它关联事件，`message.toolCallId` 并不存在；同时官方完整 `ChatView`/消息节点组件没有从 Client bundle 的公共模块面导出，归档 Session 也没有可供该 View 消费的 live session scope。
- 规则：只读归档投影以 `tool/call.data.callId` 对 `tool/result.data.message.source.callId` 配对，并从首个 `tool-result` block 的 `isError` 与事件 `error` 判断失败。消息正文复用静态基座公开的 `MarkdownText` primitive；需要产品特定的左右分栏和双侧气泡时只自有布局容器，不导入或复制官方 bundle 内部组件。
- 回归验证：构造完成、失败和无结果三类工具事件分别得到“已完成”“失败”“未完成”；用户与 Assistant Markdown 都经 `MarkdownText`，两类消息都有非透明气泡；历史查看仍不打开归档 Session。
- 证据：rc.2 `dsh-session` Tool event 类型/运行时校验、`ui-conversation` 的 `rootResult`/公共导出面、Web 静态基座 primitives 导出和 Assistant Client 契约测试。

## KB-015：连续聊天时间线与模型上下文重置是两套投影

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：把 `/new` 实现成物理 Session 轮换后，模型上下文虽然清空，当前 ChatView 也随 Session 切换而丢失此前记录；自定义 InputTrigger 又让无参数命令必须再次发送。
- 根因：把用户看到的 append-only transcript、模型读取的 surface 和 Slash 命令输入流程错误地视为同一层。官方 ChatView 从完整事件日志投影历史，`deriveMessages()` 从可替换 surface 派生模型输入；官方 Slash 菜单对没有 `input` descriptor 的 Host 命令会在选中时消费 token 并立即执行。
- 规则：纯上下文重置应注册为 Agent 作用域的无参数官方命令，并在 `agent.runMaintenance()` 取得真实空闲边界后，把当前 `session.surface.nodes` 全范围 replace 为一个内部检查点，再显式持久化 Session。不要删除旧事件、切换物理 Session 或自有输入 claim。命令状态使用官方 `command/run` / `command/done`，展示层只在 keyed `conversation.chat.commandview` 中注册轻量分隔符；失败结果不得渲染为成功边界。空 surface 可直接成功，不制造无意义检查点。
- 回归验证：Slash 菜单选中裸 `/new` 后无需 Enter 即出现持久分隔符；Session ID 不变，旧消息仍可向上查看，刷新后仍存在；`deriveMessages()` 只包含检查点和重置后的消息。连续执行会形成不同 command lifecycle，但 surface 始终只保留最新检查点；运行中和并发维护明确拒绝且不取消现有任务。
- 证据：rc.2 `dsh-client-ui-commands` dispatch 决策表、`dsh-commands` 生命周期契约、`Agent.runMaintenance()` 类型契约、`dsh-session` surface 实现、本项目 Session 级断言与真实 Web 日志/刷新验证。

## KB-016：当前公开 Client 契约没有通用应用路由 slot

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：插件需要展示独立的全尺寸业务界面，但公开 slot 中找不到可与 Conversation 并列注册、由通用路由切换的 page seat；直接注册中心栏会替换完整会话表面。
- 根因：AppFrame 在 `root` 下声明的中心栏是 single `conversation`，官方 ConversationRoot 独占空会话和活动会话两种状态；其内部 `conversation.view` 虽是 list，却由会话主体声明为 session scope，只适合具体 Session 的视图环。`settings.section` 只属于设置外壳，不是应用路由。
- 失败方案：把长期业务界面塞进设置页；假设存在未声明的路由 API；无条件 shadow `conversation`；复制 AppFrame、Conversation 或其子槽树。
- 规则：需要由 Assistant 承载个人应用时，可由 Assistant Client 提供应用注册表，并在公开 `shell.overlay` 中挂载一个受控宿主。覆盖层只遮住中心工作区，官方 Conversation、Session 选择与 composer 保持挂载；关闭覆盖层即恢复原状态。定位覆盖层时必须以父坐标系为基准；若读取已经偏移的 host rect 再直接计算 left，会在 `0` 与侧栏宽度之间振荡。
- 回归验证：工作台与主会话往返不新增 Session、输入草稿不丢；硬刷新后数据库状态恢复；1280×800 和 1440×900 下覆盖层从侧栏右缘开始且无横向溢出；Loader 无 single-slot 冲突，官方 Conversation 始终只有一个实例。
- 证据：rc.2 `dsh-client-ui-layout` README 与 `SlotMap` 类型、`conversation.view` contract、Assistant `assistantApps`/`shell.overlay` 运行原型和真实 Web bounding box。

## KB-017：逐标签页 EventSource 会耗尽同源连接池并伪装成随机插件装载失败

- 适用版本：DSH `0.1.1-rc.2`，Chrome/Edge 通过 HTTP/1.1 访问 DSH Web。
- 症状：新开的同源 DSH 标签页长期停在 `Loading plugins…`；刷新后可能显示 `Failed to load plugins`，并把某个本身可正常提供的 Client entry（例如 Git Graph）报成 bundle script load failure。普通 RPC 也会同时出现 `Failed to fetch` 或长期 pending。
- 根因：Chrome/Edge 对同源 HTTP/1.1 连接设有 6 条上限，且同源标签页共享连接池。每个 DSH 标签页已有核心 `/plugins/events` 长连接；若插件再为每个标签页各建 `EventSource`，多开标签页后会占满连接池，后续文档、Client bundle 和 RPC 请求永久排队。报错中最后失败的 entry 只是连接饥饿的受害者，不一定是根因插件。
- 失败方案：按 Loader 报出的最后一个 entry 卸载插件；反复普通刷新；清缓存。静态脚本可由 Host 以 `200` 正常返回时，这些操作不能解除仍被长连接占满的 origin 池。
- 规则：插件 SSE 必须跨标签页共享；以 Web Locks 选举单一 leader 持有 `EventSource`，再用 `BroadcastChannel` 向 follower 转发，且最后一个订阅释放时关闭连接。无法共享时至少避免在页面启动阶段无条件打开逐标签页长连接。
- 回归验证：同时打开至少 3 个相同 origin 的 DSH 标签页并分别硬刷新；所有页面均完成插件装载，普通 RPC 不排队；浏览器范围内同一插件 URL 只有一个活动 SSE。再关闭 leader 标签页，follower 能接管且请求仍正常。
- 证据：故障 origin 的文档、RPC 和脚本探测同时 pending，Host 侧同 URL `curl` 均为 `200`；同一 Chrome 改用 `localhost` 新 origin 后 686 ms 内完成 103 个请求并挂载全部插件；任务看板 Client 每标签页直接创建 `/api/task-board/events`，Git Graph 的共享 SSE 实现及注释明确记录同源 6 连接约束。

## KB-018：Host 自定义事件不会自动成为浏览器推送通道

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：Host 已产生业务变更事件，但 Client 没有收到；为此另开每标签页 SSE 又会引入连接池风险。
- 根因：公开 Connection RPC 是 unary 请求/响应，任意 Cordis/Host event 不会自动转发给浏览器。
- 规则：没有正式推送契约时，业务插件持久化单调 change cursor，Client 在激活、窗口聚焦、可见性恢复和低频定时器上查询 cursor；只有游标前进才重取集合。不要把进程内 event 当成跨边界 API。
- 回归验证：Assistant Tool 写入后，已打开工作台无整页刷新即可看到变化；隐藏页面不轮询，恢复可见后收敛；多标签页不增加 EventSource。
- 证据：rc.2 Connection RPC 类型与工作台真实 Tool Call/UI 刷新验证。

`0.1.5-rc.2` 补充（2026-09-28）：工作台旧轮询在版本探测成功后、集合读取成功前推进游标；后续读取失败且没有新写入时，页面永久错过该更新。游标必须在全部目标数据成功读取并应用后确认，不能取多个异步响应 cursor 的最大值来代替这一边界。Assistant Client 的 `assistantApps.watchChanges` 统一负责串行轮询、可见性/聚焦恢复、取消与重试；业务插件负责版本查询与数据读取。读取失败保留旧视图，下一次成功探测即使版本未变也重新读取并消除错误；刷新中出现新提交须再次收敛。Health 使用与业务写入同事务持久化的 receipts 行序号，不用某一天的 revision 充当全库版本，因目标和食物库变更也会影响投影。幂等重放、拒绝和回滚不能推进提交游标。

运行中展示另有权威来源：原生 Session 列表的 `byId[mainId].running` 随会话事件更新，跨小窗、主界面与 Call 提交共享；不能用业务写入游标、任意会话状态或自建任务账本猜测主会话是否仍在工作。展开入口保持同一个官方 Conversation 实例，过程文本由原生流提供。需要边看详情边操作小窗时，业务详情不能使用覆盖整个 body 的模态 focus trap：它会隐藏、禁用并遮挡伴随会话。Health 详情使用 Radix 非模态 Dialog，Portal 留在自己的业务表面内，底层日历 inert；交互外部会话不关闭详情，背景点击和关闭按钮仍可退出。`check-app-live-sync.mjs` 覆盖失败不确认、无新写入恢复、刷新中写入、游标回退、隐藏恢复与卸载取消；两端客户端测试使用真实隔离领域库验证外部写入自动刷新，`check-assistant-companion.mjs` 覆盖其他会话不触发、结束复原及草稿不丢失。实机以只读 Health 查询验证 Main 工作状态开始/结束及原生工具结果；详情与小窗可同时保留并取得输入焦点，390px 窄屏无横向溢出。真实业务数据未用于测试写入，云助手的语音提交链路不据此宣称重新端到端验收。

伙伴系统补充（P5 第 2 次开发）：主助理改为 Eva 的主任务后，小窗是她的伙伴聊天，运行状态的权威来源是伙伴协调器的事件（Client 的 `chatStore.watch(evaId)` 与 `get(evaId).running`），Call 等其他入口开启的轮次同样经引擎事件到达；原生 Session 列表的 `running` 不再用于判断主助理。


## KB-019：Agent 作用域能力必须通过 `agent.ctx.inject` 注册

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：在 Agent attach 阶段直接访问 `agent.ctx.skills`、`tools` 或 `systemPrompt` 会报 `cannot get property ... without inject`，并可能 veto 整个 Agent 创建。
- 根因：这些服务是 Cordis 注入能力，不是可无条件读取的普通属性；Agent 还需要独立的 scope 生命周期。
- 规则：使用 `agent.ctx.inject(['tools', 'skills', 'systemPrompt'], scope => ...)` 注册 scoped Tool、Skill 与 prompt，并在 Agent detach 时释放 disposer。涉及个人数据时还需核验 exact Agent、当前 initiator 和直接用户 turn，不能只看 Preset 名称。
- 回归验证：Assistant 主会话能创建并看到工作台工具；普通项目 Agent 不注册；内部标准化任务只能为指定 Capture 提建议，Action Run 只能推进指定 Run。
- 证据：真实 Agent create 失败、修复后的工作台自动识别与 Action Run E2E。

## KB-020：Tool 返回值必须是无 `undefined` 的 lossless JSON

- 适用版本：DSH `0.1.1-rc.2`、`0.1.2-alpha.3`。
- 症状：领域写入已经提交，但 Tool 行显示 `returned invalid output: value is not lossless JSON`；模型认为失败并重试，继而触发版本冲突或重复副作用。
- 根因：Tool 输出对象保留了值为 `undefined` 的键。普通 `JSON.stringify` 会静默丢键，而 DSH Tool contract 要求往返后结构无损。
- 规则：领域边界统一构造 canonical JSON：对象过滤 `undefined`，数组与嵌套对象递归规范化；写入类 Tool 的幂等键与 pending suggestion/run 去重仍必须独立存在，不能把序列化修复当作唯一防线。
- 回归验证：工具结果满足 `deepEqual(value, JSON.parse(JSON.stringify(value)))`；覆盖迁移记录缺少新字段的情况，不能仅测试新建记录。Home 摘要曾对旧灯具/空调补出 `room: undefined`，使全屋查询失败而指定净化器成功；未知房间统一投影为空字符串后，旧配置回归通过。
- 证据：工作台第一次标准化真实故障、canonical 修复、单测与第二次 Web E2E；Home 原 Main 真实聚合查询及 `check-home-devices.mjs` 的旧配置 JSON 往返断言。

## KB-021：Connection RPC 错误 details 必须保留 `issues` 数组

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：领域错误已正确拒绝操作，但 Client 收到 RPC result union 的 `invalid_union` 校验错误，看不到原始业务消息。
- 根因：失败信封的 `error.details` 只带自定义 `domainCode`，缺少 DSH RPC schema 要求的 `issues: []`。
- 规则：所有正常失败、内部失败和 aborted 分支统一返回 `{ code, message, details: { issues: [], ... } }`；内部错误要脱敏，业务错误可额外携带稳定 `domainCode`。
- 回归验证：真实 UI 反向建立 `action:blocks` 循环时直接显示“会形成循环依赖”；RPC 单测覆盖领域、内部和取消失败信封。
- 证据：工作台循环依赖对抗 E2E、rc.2 RPC response validator 与回归测试。

## KB-022：业务图片可以复用 DSH attachment，但导出必须携带字节

- 适用版本：DSH `0.1.1-rc.2`、Node `26.0.0`。
- 症状：工作台不属于 Session 消息，若只保存浏览器文件名/base64/临时路径，重载或迁移后图片不可恢复；若只导出 ref，换库后 ref 可能没有对应内容。
- 规则：Host 用 `ctx.attachments.saveImages()` 准入字节，把返回的内容寻址 `ImageAttachmentRef` 写入 Capture；读取/导出通过 `readImage(ref)`，导出包同时保存 ref 与 base64 字节，导入重新准入并核验 attachment ID 一致。当前 attachment v1 只承诺图片，通用文件不要套用此契约。
- 回归验证：真实 UI 上传 PNG 后显示名称与尺寸，硬刷新仍存在；导入不匹配的内容寻址 ID 被拒绝。
- 证据：DSH attachment service 类型、工作台 1440×900 PNG 持久化 E2E 与导入校验测试。

## KB-023：组合 Profile 的全局 `!important` 可能按 ARIA 语义误伤插件弹窗

- 适用版本：DSH `0.1.1-rc.2`，以及启用了全局移动端样式插件的 Web Profile。
- 症状：插件弹窗在桌面宽度正常，但 390px 视口下按 `100vw` 展开，越过实际只有 334px 的应用工作区，底部按钮被右侧裁切；插件自己的 `width`、`max-width` 和 Grid 列约束看似都已生效。
- 根因：组合 Profile 中的移动端插件以 `[role="dialog"][aria-modal="true"][aria-labelledby]` 匹配所有语义完整的模态框，并用 `width: 100vw !important; max-width: 100vw !important` 覆盖业务插件。应用宿主只覆盖中心工作区，`100vw` 因而大于弹窗真正可用的 containing block。
- 失败方案：降低弹窗自身宽度、增加 Grid `minmax(0, 1fr)` 或移除 `aria-labelledby`。前两者无法胜过 `!important`，后者以破坏可访问名称绕过样式冲突。
- 规则：发现几何值与已解析样式不符时，用 CSSOM 枚举目标元素命中的 `width`/`max-width` 规则、来源、specificity 和 priority。业务弹窗继续保留完整 ARIA，在插件根作用域内以更高 specificity 精确覆盖冲突属性；只有为对抗已证实的外部 `!important` 时才使用同属性 `!important`。移动端回归必须比较弹窗、backdrop、按钮的真实 bounding box 与应用工作区边界，不能只比较视口。
- 回归验证：390px 视口中应用工作区为 `x=56…390`，弹窗为 `x=68…378`、宽 `310px`，backdrop `scrollWidth === clientWidth === 334`，提交按钮右边界 `365px`；1440×900 桌面布局、焦点圈闭和 Escape 焦点恢复保持正常。
- 证据：真实组合 Profile 的 CSSOM matched rule、修复前后 Playwright bounding box 与 390×844 截图；工作台 Client 契约测试固定作用域覆盖。

## KB-024：官方 Conversation companion 必须移动真实 surface，不能移动 slot 锚点或网格列

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：业务应用覆盖中心工作区后，官方 transcript、思考轨迹和 `userQuestions` 卡片不可见；尝试把 `[data-slot="conversation"]` 做成浮窗没有盒子，改为定位其父节点又会让 AppFrame 网格与应用层测量漂移。
- 根因：Renderer 给每个 outlet 生成的 `[data-slot]` 固定为 `display: contents`；`conversation` outlet 的父节点正是 AppFrame 中心网格列。原生提问卡片属于官方 composer，只存在于当前 ConversationRoot，复制会话或另建 Session 不会自然继承这套运行中状态。
- 失败方案：给 `display: contents` outlet 设置尺寸；把中心网格列改成 `position: fixed`；复制 Conversation/Session；只确保主会话存在却继续展示点击入口前的普通项目 Session。
- 规则：打开 Assistant 业务应用时先解析并打开唯一主会话，再激活应用。companion 属性只加到 `conversation` outlet 的当前 `firstElementChild`；覆盖层左边界与 ResizeObserver 继续读取未移动的父网格列。默认收起时移除 companion 属性并给真实 surface 设置 `inert`/`aria-hidden`，避免焦点进入被应用层遮住的会话；展开时恢复交互。浮窗 chrome 应 Portal 到真实 ConversationRoot，不能依赖应用覆盖层跨 stacking context 压过它。X 只收起，返回主会话则关闭应用层并让同一 surface 恢复原位。需要用户确认时直接调用 `ctx.userQuestions.ask()`，让官方 composer 渲染卡片；用户样式的内部任务消息必须另带受限来源元数据，并从直接人类授权判定中排除。
- 回归验证：桌面与 700×800 下只有一个 `conversation` outlet；工作台默认只显示入口，收起时 surface 为 `inert` 且 `aria-hidden=true`。桌面小窗为 `440×680` 且距右下 `20px`，700×800 下为 `676×576` 且左右/底部 `12px`，无横向溢出；全屏图标位于 X 左侧。X 收起后工作台保持打开且焦点回到入口；全屏图标关闭工作台、恢复同一 ConversationRoot 并聚焦官方 composer；浏览器控制台无错误。权限测试证明内部用户样式任务不能调用普通更新工具。
- 证据：rc.2 `SlotOutlet` 的 `ANCHOR_STYLE`、AppFrame grid/overlay、`ui-user-questions` composer provider，Assistant/工作台契约测试，以及真实 Playwright bounding box、焦点和截图。

## KB-025：本地 link 不会热替换已加载的 Host 消息生产器

- 适用版本：DSH `0.1.1-rc.2`、`0.1.2-alpha.3`、`0.1.5-rc.2`，使用本地 `link:` 插件的 Web Profile。
- 症状：Client 新界面已经出现，Host 触发也成功，但新设计的用户消息仍显示为“上下文注入”，或者消息内容仍是旧的内部指令。
- 根因：Profile 的 `link:` 让下次模块解析指向工作区源码，但 Node Host 已缓存并持有启动时加载的 ESM；Client 脚本刷新与 Host 模块重载是两条独立生命周期。源码和 `node_modules` 链接均为新实现，不能证明当前 Host 进程正在执行它。
- 失败方案：只刷新页面、重新打开业务应用，或仅检查工作区源码。它们都不会替换已注册的 Host coordinator、tool definition 和消息工厂。
- RC.2 工作台接口回归：新增日报 Client 已显示，但 RPC 返回 `未知 工作台 endpoint：daily-reports/list`；Super DSH 中停用后重新启用工作台仍返回相同错误。核验主会话已结束、语音待机且无未完成任务后重启 Host，正式列表与日期详情读取恢复。插件生命周期重挂载不等于清除 Node 的 ESM 缓存，Host 源码变更必须按空闲重启流程验证，不能把成功启用当作源码更新证明。
- 语音回归：同一轮测试中语音正确复述用户选项，但新 Client 连续拒绝旧 Host 声明的 selected/custom 参数，要求改用 text；旧进程仍持有原工具定义。仅展示源码测试通过、将重启留给用户收尾，会让其再次测试时进入两套契约混用的状态。
- 工作台回归：新版界面发送 `patch.status`，旧 Host 会在字段校验阶段报“patch 包含未知字段：status”，尚未进入历史数据状态映射。不能改发旧 `stateKey` 绕过报错，否则旧 Host 不会执行关联动作完成事务。当时的 Client 根据详情返回的 `status` 契约禁用不受支持的完成操作并提示重载。
- 语音部署规则：不兼容工具协议用 CALL_PROTOCOL 双向握手，Client 先读 status，Host 在 prepare 再验证；不匹配不得分配房间或申请麦克风。日志/journal 保留协议版本。开发完成后，在确认通话及主会话空闲时完成 Host 重载，再交付刷新重拨步骤；不能让模型靠重试修复不一致的 schema。
- 规则：Host 消息行为以 Session 持久事件为准。改动 Host 后重启 DSH，再检查 `agent/inbox/spliced` 与对应 append-surface `user/message` 的 `content`、`role` 和 `source`；官方 Conversation 仅把 `source.kind === "user"` 的普通 append 消息投影为用户气泡，插件来源会投影为上下文。不要用“模型已被唤醒”推断 transcript 消息类型正确。
- 回归验证：RPC→coordinator 测试固定标准化 followup 为完整原始投递、`role: user`、`source.kind: user`，且不再包含旧的 `ORGANIZER_STANDARDIZE_CAPTURE` 载荷；重启 Host 后，真实 RPC 触发的 `agent/inbox/spliced` 和 append-surface `user/message` 均保留完整原文与 `source.kind: user`，官方 transcript 投影为普通用户气泡而非上下文行。
- 证据：rc.2 `dsh-agent-loop` 的 followup/append 实现、`dsh-client-ui-conversation` input-message projector、修改前后当前主会话的持久 Session 事件。
- 语音证据：alpha.3 的真实主会话转写、持久函数错误回执及未重启的 Host 进程；`check-dsh-call.mjs` 覆盖新旧两方向混用、预检取消以及实际 StartVoiceChat Tools 参数形状。

## KB-026：Zstd Session 修复必须同时保持逻辑事件与物理分帧契约

- 适用版本：DSH `0.1.1-rc.2` 的 `dsh-session-persistence-jsonl` Zstd 后端。
- 症状：恢复冷 Session 时先报 `seq gap in committed region`；把解压后的 JSONL 修正并整体重新压成一个 Zstd 帧后，逻辑事件校验虽然通过，Host 启动又报 `first frame is not exactly one header line`。
- 根因：后端不只要求解码后的事件连续，还把文件建模为可拼接的独立 Zstd 帧：第一帧必须恰好是一条带换行的 Header，后续每帧才是完整的事件 JSONL 批次。`zstdcat | 修改 | zstd` 会把 Header 与事件合并进单帧，破坏 `session.list` 使用的轻量 Header 读取契约。
- 只读审计边界：DSH `0.1.2-alpha.3`、Node 26 下直接使用 `zstdDecompressSync` 读取该日志，实测只得到第一帧 Header，不能据此判断“没有事件”或“轮次未结束”。使用同版 `JsonlSessionPersistence.readRaw`，它扫描并逐帧解码完整日志，再检查最后的 turn/start、turn/end；不需要修复或改写日志。
- 失败方案：只按纯文本 JSONL 验证；把全部内容压成一个帧；发现重复 seq 后给后续事件统一加一。最后一种做法还会破坏 `sourceEventSeqs`、surface replace 范围和命令来源等跨事件引用。
- 规则：人工恢复只作为最后手段，先停 Host 并保留哈希可核对的原始 `0600` 备份。用当前版本 `decodeStorageRecord` 展开物理行，只删除已证明冗余且不承载业务数据的事件；逐项断言 `event.seq === index`。重建时复用同版本持久化编码逻辑，验证顺序必须包含 `readFirstZstdLine`、`readZstdPrefix` 和 `Session.fromRestore`，并确认无 torn tail、权限仍为 `0600` 后才替换原件和启动 Host。
- 回归验证：修复件可由轻量 Header 读取列入 Session，完整前缀恢复 54,924 个连续事件，末尾仍是已完成的 `turn/end`；Host 重启后 Assistant Main 能恢复，既有 transcript 可见，并能继续追加新一轮 inbox、用户消息和模型事件。原始压缩日志保留为只读恢复备份。
- 证据：rc.2 `JsonlSessionPersistence.encodeMaterialization`、`readFirstZstdLine`、`readZstdPrefix`、`Session.fromRestore` 实现，以及修复前后的真实 Host 启动和续写验证。

## KB-027：AI 工作锁必须由领域事实推导，并在 Agent idle 时回收中断任务

- 适用版本：DSH `0.1.1-rc.2`。
- 症状：工作台只使用 `expectedVersion` 时，人类可以在 Assistant 识别 Capture 或执行 Action 的过程中完成一轮编辑，直到提交才看到冲突；若只在 Client 禁用按钮，刷新、旧页面或直接 RPC 仍能写入。进程中断后，单独持久化的 `locked=true` 还可能永久残留。
- 根因：乐观版本检查只保护提交原子性，不表达“谁正在处理什么”；Client busy 只描述本页面请求，也不是跨 Client/AI 的事实。DSH `Agent.followup()` 会在唤醒投递时同步进入 `running`，`agent/status: idle` 表示没有仍在调度或执行的 driver，可作为失败任务的最终回收边界。
- 规则：锁限定到冲突实体并由现有领域状态推导：Capture 的 `identifying` 表示 Assistant 正在识别，Action 的 `queued/running` Run 表示正在执行。Host 在所有人类冲突命令前强制检查并返回稳定 `locked`；Client 只负责提前展示、禁用和提供取消入口。建议生成把 Capture 转为 `ready`，Run 完成/失败/取消天然解锁；Assistant 回到 idle 或消失时，把仍为 `identifying` 的 Capture 转为 `failed`，不要维护第二份锁布尔值或全局冻结工作台。
- 回归验证：识别期间更新、整理、删除同一 Capture 均被拒绝，建议生成后解锁；Action Run 期间更新和删除同一 Action 被拒绝，其他记录仍可写，Run 结束后解锁；Client 列表和详情均展示锁，相关控件禁用，停止执行仍可用。Host 拒绝不依赖 Client 是否刷新。
- 证据：rc.2 `Agent`/`agent/status` 生命周期类型与 `dsh-agent-loop` 唤醒实现，工作台 Domain/Coordinator 回归测试及真实 Web 行为。

## KB-028：插件弹层消费 Escape 时必须阻止事件继续冒泡

- 适用版本：DSH `0.1.1-rc.2`，以及在 Host Dialog、Overlay 内渲染自有弹层的插件。
- 症状：Select 按 Escape 后列表框正确收起，但外层设置 Dialog 或插件 Overlay 也同时关闭。
- 根因：Select 只调用 `preventDefault()` 并不会阻止 React 键盘事件继续冒泡；外层关闭处理器仍会收到同一次 Escape。
- 规则：使用 Radix UI、Base UI 等成熟 primitive 承担 Select 交互；嵌套弹层通过 primitive 的 Escape 回调阻止事件继续冒泡。Escape 只关闭当前层并把焦点还给触发器，Tab 仍由 primitive 的焦点模型处理。
- 回归验证：Hub 设置与工作台内分别展开 Select，按 Escape 后 `listbox` 消失、触发器恢复焦点，外层 Dialog/Overlay 保持挂载；两处插件 DOM 均不存在原生 `<select>`。
- 证据：Hub/工作台 Select 实现、DSH rc.2 真实 Web Playwright 回归。

## KB-029：第三方 Client primitive 必须打包进插件并保持 React 单例

- 适用版本：DSH `0.1.1-rc.2`，当前无 Tailwind、TypeScript 与 shadcn 配置的 Client 工程。
- 症状：直接执行 `shadcn add` 无法落入现有手写 Loader Client；直接在 DSH `client.js` 中保留 `radix-ui` import/require 又没有对应的静态基座 provider。
- 根因：DSH 实际装载的是 `window.__ModuleLoader__.load()` 注册的 CommonJS factory，只能解析静态基座已公开的 external；本仓库原先也没有把第三方浏览器依赖转换为该 factory 的构建层。React 若随插件重复打包，还会破坏 Hook 与 Context 的单例边界。
- 规则：需要第三方 primitive 的插件以 `dsh/client.source.js` 维护源码，用 esbuild 把 Radix 等依赖打进各插件自己的 `dsh/client.js`，同时把 `react`、`react-dom` 及其子路径标记为 external，复用 DSH 静态基座实例。生成文件必须随源码更新，`npm run check` 先重建到内存并拒绝陈旧产物；插件之间仍不得共享或互相 import UI 代码。
- Tooltip 准入边界（2026-09-25）：从 children 或 aria-label 自动生成提示，会把文字按钮、筛选器乃至整张动作卡片的正文重复展示为浮层。工作台按钮默认不启用 Tooltip，只有缺少可见说明的纯图标控件显式开启；aria-label 仅提供无障碍名称，不代表悬停提示意图。回归覆盖筛选器聚焦无提示、卡片与关闭按钮不是 Tooltip 触发器。
- Tooltip 组合边界：Radix Tooltip.Trigger 的 `asChild` 会向子 primitive 注入 `data-state`，直接包 Tabs.Trigger 会覆盖其 active/inactive 样式状态。按钮包装层须保留被包装 primitive 对状态属性的所有权；工作台回归断言已选标签仍为 `data-state=active`，同时按钮无原生 title，避免功能正常而选中样式失效。
- 回归验证：真实 DSH 同时装载 Hub 与工作台；两处 Radix Select 都产生 `combobox/listbox` 语义、Portal 选项、Escape 关闭与触发器焦点恢复，DOM 中不存在原生 `<select>`；工作台的 Radix Dialog/Tabs/Checkbox/Toggle Group 同样正常，控制台零错误。
- 证据：`scripts/build-clients.mjs`、源码/生成物一致性门禁、Hub/工作台契约测试及 DSH Web Playwright 回归。

## KB-030：派生主题 token 必须定义在实际 surface 的继承链上

- 适用版本：DSH `0.1.1-rc.2` Web Client；独立视觉主题的 Portal 场景在 `0.1.5-rc.2` 再验证。
- 症状：玻璃效果在浅色主题正常，切换暗色主题后插件导航项仍呈白色；直接检查插件规则时又能看到 `var(--dsw-*)`。
- 根因：当前 DSH 主题变量挂在主题容器的继承链上，不保证存在于文档 `:root`。若插件在 `:root` 定义 `--plugin-surface: var(--dsw-theme-token, #fff)`，该派生 token 会在错误的声明上下文解析为白色 fallback，再把结果继承给暗色 surface。
- 规则：所有引用 DSH 主题变量的派生 token 都定义在实际插件根、官方 surface 标记节点或两者的共同选择器上，使声明节点真实继承当前主题变量。不要把这类派生 token 预计算在 `:root`；独立插件仍在各自包内维护 token 和降级值。
- 回归验证：契约测试拒绝 Assistant 在 `:root` 声明玻璃 token；真实 Web 分别在浅色和暗色主题打开主会话与工作台，导航项、整页 surface 和弹层均随主题切换，切换应用后属性完成清理，控制台零错误。
- 证据：rc.2 真实 Web 的暗色主题回归、浏览器计算样式与修复前后截图，以及 Assistant Client 契约测试。

独立角色主题同样受 DOM 继承边界约束：Radix 的 Popover 与其内部 Select 都 Portal 到 body 时，只把角色变量写在舞台或第一层浮层会遗漏选项菜单。通过 React Context 将色板和深浅模式传给每一个 Portal 根，再在各自 surface 声明派生 token。`check-dsh-call-scene-interaction.mjs` 验证角色切换、深浅切换、嵌套菜单主题一致及旧背景偏好不覆盖新色板；真实客户端构建的浏览器计算样式确认舞台、Popover 和 Select 三者颜色一致。隔离视觉预览不代表云端语音验收。

## KB-031：组件 reset 必须使用零权重选择器

- 适用版本：DSH `0.1.1-rc.2` Web Client；同样适用于在插件根内维护 CSS reset 的浏览器插件。
- 症状：按钮、Select、Checkbox 和卡片规则已经声明 `border`，但真实页面计算样式仍为 `border-width: 0px`；继续给单个组件加边框颜色也没有效果，悬停反馈因此只剩很淡的背景变化。
- 根因：根作用域 reset `.plugin button { border: 0 }` 的 specificity 为 `(0,1,1)`，高于后续独立组件类 `.component` 的 `(0,1,0)`；源码顺序无法覆盖更高权重，导致组件边框声明系统性失效。
- 规则：元素 reset 使用 `.plugin :where(button) { border: 0 }` 等零权重包装，让组件类负责最终外观；不要用 `!important` 或提高每个组件权重补救。交互颜色集中为插件根上的语义 Token，组件只引用 Token。
- 回归验证：契约测试拒绝重新引入高权重按钮 reset，并固定三种交互 Token 只能声明一次；真实 Web 中投递与保存按钮在浅色和深色主题均解析为 `1px` 中性边框，Tabs、标签、投递操作、筛选项和记录行的 hover 解析为主题对应背景，390×844 根容器无横向溢出，控制台零错误。
- 证据：rc.2 组合 Profile 的浏览器 CSSOM 计算样式、浅色/深色 hover 对比、移动端 bounding box 与工作台 Client 契约测试。

## KB-032：插件更名必须兼容持久事件中的旧来源标识

- 适用版本：DSH `0.1.1-rc.2`，以及把插件来源标识写入 Session transcript 的插件。
- 症状：插件包与 Loader 已完成更名，但更名前派发、尚未处理完的内部任务不再被识别，受限工具因缺少任务上下文而拒绝执行。
- 根因：`user/message` 的 `source.plugin` 及插件自定义来源元数据会随 Session 持久化；读取端若只接受更名后的字符串，既有事件不会被迁移，也不会自动跟随 npm 包名变化。
- 规则：公开包名、Cordis entry、Host/Client 注册标识和新事件来源统一写入新名称；读取持久来源时只对白名单中的当前值与明确旧值做兼容，禁止模糊前缀匹配。工具名、RPC、导出格式和数据路径是独立兼容面，除非有完整迁移与回滚方案，否则不要随展示或包名一起改动。
- 回归验证：新建标准化与 Action Run 消息只写 `@dsh-plugins/dsh-workbench/*`；读取器仍能从 `@dsh-plugins/organizer/*` 事件恢复 Capture ID 与 Run ID；未知来源继续被拒绝。
- 证据：当时的工作台消息工厂与任务上下文读取器；工作台重设计后不再派发任务事件，读取器随旧模型删除，规则对其他插件更名仍成立。

## KB-033：远程通道不会自动转发插件自定义 WebSocket

- 适用版本：DSH `0.1.1-rc.2`，以及参考实现 `dsh-remote-web-ui` commit `6fd62a94eded`。
- 症状：插件的普通 `/api/*` 请求可以通过远程桌面访问，但同一插件的自定义 WebSocket 在远程浏览器中仍连接原路径并被 Host 围栏拒绝，或 `/remote/*` upgrade 直接返回未注册。
- 根因：`dsh-host-webserver` 的 upgrade route 按精确路径注册；参考 Remote 也只重写并注册固定的 `events.mux`、`events.host`、terminal 与 SSH socket，HTTP prefix 代理不会兜底接管未知 upgrade。
- 规则：远程可用的插件控制面优先复用现有 Connection RPC 与 `events.mux`；确需自定义 WebSocket 时，必须在 Remote 的浏览器重写表和 Host upgrade 注册表中同时显式加入精确路径并沿用配对门控。RTC 媒体不要误当成可由 HTTP/WebSocket Remote 通道透明代理的流量。
- 回归验证：契约测试固定浏览器 `wsPaths` 与 Host `REMOTE_UPGRADE_PATHS` 同步，并分别验证已配对、未配对、撤销后和未知 socket 路径；Voice 集成还需验证 HTTPS 远程浏览器直连 RTC Provider，而 DSH Remote 仅承载 bootstrap、状态与控制消息。
- 证据：rc.2 `dsh-host-webserver` 的 `registerUpgrade` 类型契约，参考实现 `remote-channel-rules.ts`、`remote-methods.ts` 与 `remote-api.ts`。

## KB-034：插件更名必须同步 Profile 依赖、bundle 与本地链接

- 适用版本：DSH `0.1.1-rc.2`，使用本地 `link:` 插件的 Web Profile。
- 症状：DSH 在生成最终配置前退出并报 `cannot resolve profile bundle "<旧包名>"`；Profile 的 `node_modules` 中可能仍能看到旧链接名，但链接目标已经不存在。
- 根因：工作区插件目录和 `package.json.name` 已更名，Profile 自己的 `dependencies`、`dsh.profile.bundles` 与 pnpm 链接不会随工作区重命名自动迁移。bundle resolver 先按 manifest 中的旧包名解析，因悬空链接而在 Host 启动前失败。
- 规则：插件更名时使用 `dsh plugin --profile <name> remove <旧包名>` 和 `dsh plugin --profile <name> add ./packages/<新目录>` 更新 Profile 源清单与安装状态，不手改生成的 `cordis.yml`。随后核对旧 dependency/bundle 已消失、新链接目标存在，并用 `dsh --profile <name> --dump-config` 验证完整组合。
- 回归验证：Web Profile 的 dependency 与最后一个 bundle 均为 `@dsh-plugins/dsh-workbench`，旧 `@dsh-plugins/organizer` 条目不存在，新链接指向 `packages/dsh-workbench`；`--dump-config` 成功输出 `dsh-workbench` entry。
- 证据：rc.2 `dsh plugin` 的 manifest reconciliation 实现、官方 Profile 解析说明，以及 organizer → todolist 的真实本地迁移验证。

## KB-035：宿主入口参数不能保证识别 DSH 版本

- 适用版本：DSH `0.1.1-rc.2`，以及采用 Worker 隔离装载 Host 插件的版本。
- 症状：`dsh --version` 与 Profile 依赖都正确，版本敏感插件在真实 Web Host 中仍把运行时识别为 `unknown` 并拒绝启动；直接 Node 测试却能识别。
- 根因：插件实际运行在 Cordis Worker 中，`process.argv[1]` 指向 Worker bootstrap 或没有可向上追溯到 `@deepseek-ai/dsh/package.json` 的路径，不等于用户执行的 DSH CLI 文件。
- 失败方案：只读取 `process.argv[1]`；把构建时依赖版本当作真实 Host 版本；识别失败后静默放行。前两者会误判，后者会让版本围栏失效。
- 规则：版本敏感插件使用运行宿主提供的版本，或解析已经证明属于该宿主的 CLI 路径并核验包名；显式注入也须与实际运行时一致。PATH 中的其他 CLI、构建依赖或任意环境变量不能证明当前 Host 版本。无法证明版本时 fail closed。契约单测之外必须用隔离 Profile 启动真实 Host，确认插件上报与该 Host 一致。
- 回归验证：隔离 Profile link 当前插件并启动 Web Host；控制状态返回 `version: 0.1.1-rc.2`、`supported: true`。伪造未知版本与无法解析版本时均拒绝开启公网入口。
- 证据：dsh-remote 首次真实 Worker 启动的 `unknown` 状态、修复后的隔离 Profile 状态接口，以及版本解析与拒绝路径测试。

- Desktop 补充（`0.2.0-rc.2`，2026-10-01）：打包 Host 从 `dsh-desktop-host/lib/index.js` 启动，上层运行时清单名为 `@deepseek-ai/dsh-desktop-runtime`。在应用自带 Electron Node mode 中调用当前 `detectDshVersion()`，确实返回 undefined；同时调用该运行时的 `getDshRuntimeVersion()` 返回 `0.2.0-rc.2`。旧函数只寻找 `@deepseek-ai/dsh/package.json`，放宽搜索深度不能解决包身份差异；当前 Remote 的支持集合也仅含 `0.1.5-rc.2`。该探针未挂载插件或开启公网入口，桌面 Remote 修复与安全验收仍未完成。

## KB-036：Quick Tunnel 的 URL 事件早于公网边缘就绪

- 适用版本：`cloudflared` npm `0.7.3` 的 Quick Tunnel，以及可能把“已分配 hostname”与“公网已可达”分开的隧道入口。
- 症状：进程已触发随机 `trycloudflare.com` URL，但立即探测根页面得到网络错误或 Cloudflare 530；若插件立刻停止并重启，会持续生成新 hostname，始终赶不上边缘注册。
- 根因：URL 事件只证明本地进程取得公开名称，不证明 DNS/Cloudflare 边缘和回源通道已经完成收敛。进程退出重试与入口就绪重试是两个不同状态机；同一进程连续报告 URL 时，旧 URL 的异步探测还可能晚于新 URL 返回。
- 失败方案：第一次公网探测失败就销毁进程；每次重启后签发新二维码；把暂时 530 视为 DSH 安全姿态失败；让任意一次探测完成都直接改写当前 origin。它们会制造重启风暴、地址抖动、无效二维码，或让旧探测覆盖已验证的新入口。
- 规则：收到 Quick URL 后先完成本机伪 Host 围栏检查；该检查失败立即阻断。公网根、配对状态与网关检查则在同一进程、同一 hostname 上做最长约两分钟的有界退避，全部通过后才进入 `ready` 和允许发码。URL 变化必须递增版本并取消旧等待，只有最新版本可以提交 origin 或停止当前 handle。只有进程退出、URL 超时或就绪预算耗尽后才进入进程级限次重启。
- 回归验证：伪公网探针前两次失败、第三次成功时只创建一个 Tunnel handle 且最终进入 `ready`；旧 URL 探测晚于新 URL 完成时不能覆盖或停止新入口；真实 Quick Tunnel 在 hostname 暂时不可达期间保持同一 origin，公网与裸 API 姿态全部通过后才把 `accessEnabled` 设为 true。
- 证据：dsh-remote 真实 Quick Tunnel 首次验收的 530/地址抖动、修复后的同 hostname 收敛状态流，以及 `EntryManager` 就绪重试单测。

## KB-037：固定 npm 包不等于固定其安装期或运行时下载的二进制

- 适用版本：`cloudflared` npm `0.7.3`；同样适用于安装脚本或运行时另行下载可执行文件的包装包。
- 症状：`package.json` 与 lockfile 都锁定依赖版本，但安装插件时已经访问 GitHub，或首次使用仍从 Releases 的 `latest/download` 获取随时间变化的二进制。
- 根因：包装包的 `postinstall` 会在依赖安装阶段联网，运行时 `CLOUDFLARED_VERSION` 默认值又是 `latest`。npm 版本只锁定 JavaScript 包装逻辑，不锁定它下载的 Cloudflare release；环境变量还可以改写默认 binary path。
- 失败方案：只锁 npm semver；依赖默认 `install(bin)`；下载后只运行 `--version`；假设包管理器总会禁用 lifecycle script。它们分别不能约束安装期副作用、产物版本和内容，也把安全性建立在调用方的可变配置上。
- 规则：若产品要求“用户点击后才联网”，不得依赖带下载型 `postinstall` 的进程包装包；用包内最小进程适配器在点击后下载固定官方 release 到插件私有用户目录。按 OS/arch 选择官方公布的 SHA-256，确认目标为普通文件并核验摘要后才执行；已有文件每次校验，摘要不匹配时删除并重装一次，仍不匹配则 fail closed 并引导 external 模式。下载只允许 HTTPS、有限重定向和固定大小上限，进程参数固定关闭自更新。
- 回归验证：包清单和 lockfile 不含下载型 `cloudflared` npm 包；支持矩阵每项都有 64 位十六进制摘要，未知 OS/arch 明确拒绝；测试固定 release URL、下载上限、`--no-autoupdate` 和进程清理，真实 macOS arm64 二进制摘要与 Cloudflare `2026.8.2` 发布值一致。
- 证据：`cloudflared@0.7.3` 的 `package.json`、`lib/constants.js` 与 `lib/install.js`，Cloudflare `2026.8.2` 官方 Release SHA256 表，以及 dsh-remote 最终下载器、进程适配器与校验测试。

## KB-038：解析期阻断页的延迟挂载必须服从最新认证状态

- 适用版本：DSH `0.1.1-rc.2` Web Client；同样适用于在 `DOMContentLoaded` 前注入异步认证 gate 的页面。
- 症状：远程配对已成功，fragment 已清除，受保护 RPC 和 WebSocket 都可用，根节点也已标记为 `paired`，但“正在验证远程访问”仍覆盖页面并拦截点击。另一个方向的症状是停止入口后授权和 socket 已撤销，已加载页面却无限期保留内存中的工作区 UI。
- 根因：初始 `checking` 状态在 `document.body` 尚不存在时注册了延迟挂载；认证请求先完成并执行 unblock，随后旧的 `DOMContentLoaded` 回调仍按过期状态创建阻断页。删除当时尚不存在的节点不能取消未来回调。停止侧只关闭数据通道也不够：浏览器没有新的门控请求时，既不会收到结构化拒绝，也不会主动清除已经渲染的数据。
- 规则：解析期 gate 的所有延迟 DOM 操作都必须捕获目标状态，并在真正挂载前确认它仍等于当前状态；成功认证除移除已有阻断节点外，还必须让旧状态的延迟任务自然失效。本机专属控制 UI 另按当前 hostname 决定是否注册，远程页面只保留认证与代理补丁。已配对页面应低频检查不刷新空闲期的会话状态，并为网络请求设置有界超时；撤销、入口停止或网络失败都 fail closed，后续授权探测成功才恢复。远程 Client 热卸载必须先置 inactive、取消定时器/请求并切换到不透底的 `off` 阻断面；卸载前发出的 status、配对和拒绝响应全部检查 inactive，不能事后 unblock、改写状态或导航。Fetch/WebSocket/EventSource 与资源属性只在当前值仍等于本插件安装值时恢复，不能覆盖之后注册的包装。阻断样式和 no-referrer 元数据保留到页面离开，避免卸载瞬间露出已渲染数据。
- 回归验证：契约测试固定延迟挂载的状态守卫；空白 Chrome Profile 通过真实 Quick Tunnel 配对时，极快的 status 响应后 `state=paired`、pending 属性与阻断节点均消失。刷新后仍加载完整 DSH；Android Chrome 与 iOS WebKit 小屏同样没有残留阻断层或本机控制入口。可执行 DOM 测试让初次状态成功、下一次探测网络失败并再次进入恢复探测，然后在请求 pending 时调用 `restore()`；页面保持 `off`、定时器被清空、迟到的 `paired=true` 不能 unblock，后装 fetch/image 包装不被覆盖。真实 Safari Quick 配对后控制面为 `onlineCount=1`，停止入口约 20 秒内自动显示不透底的“远程访问不可用”阻断面。
- 证据：dsh-remote 首次公网配对的 DOM 状态、修复前 Playwright 点击被 `#dsh-remote-block` 拦截的日志、停止 Quick 后 Safari 仍显示旧 UI 的 computer-use 截图、修复后的 Chrome/WebKit/Safari Quick Tunnel E2E，以及解析期脚本存活检查与卸载所有权回归。

## KB-039：浏览器 WebSocket 握手不能照搬 Fetch Metadata 要求

- 适用版本：DSH `0.1.1-rc.2` Web Client、Chromium `151` 与移动 WebKit；经 Cloudflare Tunnel 转发的同源 WebSocket。
- 症状：同一远程页面的配对和 HTTP RPC 都成功，已知 WebSocket 却持续以 `403` 握手失败，设备永远显示离线。
- 根因：Chromium 实际发出的 WebSocket opening handshake 包含精确 `Origin`、`Host` 和 `Sec-WebSocket-*`，但没有 `Sec-Fetch-Site`。HTTP 请求的 Fetch Metadata 契约不能直接作为 WebSocket 的必选请求头契约。
- 失败方案：HTTP 与 WebSocket 共用“必须存在 `Sec-Fetch-Site: same-origin`”这一条判定；它会拒绝真实浏览器的合法同源 WebSocket。完全删除来源校验则会扩大跨站握手面。
- 规则：HTTP 公开入口继续要求 `Sec-Fetch-Site: same-origin`。WebSocket upgrade 必须要求精确公开 HTTPS `Origin`、匹配的 `Host` 和可信回环回源 socket；`Sec-Fetch-Site` 缺失时允许，存在时仍只接受 `same-origin`。不要用脚本构造的请求头替代真实浏览器握手证据。
- 回归验证：单测覆盖缺失、同源和跨站 `Sec-Fetch-Site`，以及缺失/错误 `Origin` 和非回环 socket；真实 Chrome 与移动 WebKit 经 Tunnel 配对后已知 WebSocket 成功，控制面 `onlineCount=1`，HTTP 特权方法仍为 `403`。
- 证据：Chrome DevTools Protocol 捕获的真实 opening handshake、修复前连续 `403` 日志，以及修复后的桌面 Chrome/移动 WebKit external-mode E2E。

## KB-040：自动发码不能只依赖瞬时派生状态

- 适用版本：带 SSE 状态面板和一次性令牌的 dsh-remote；同样适用于“打开即生成”的单次凭证 UI。
- 症状：第一台设备成功消费二维码后，面板立即又出现一枚新二维码；服务端单次消费逻辑正确，但状态显示 `tokenActive=true`。
- 根因：设备记录先持久化，WebSocket 稍后才建立。两者之间 `onlineCount=0`、`tokenActive=false`，派生状态短暂回到 `ready`；持续打开的面板把这个过渡态误判成首次空状态并自动补码。
- 失败方案：任何 SSE 快照只要 `state=ready` 就自动签发；给发码请求加互斥只能防重复请求，不能区分首次打开与配对后的合法过渡态。
- 规则：明确区分“用户打开面板”与“面板已打开时收到状态更新”。前者在入口可用且无 active token 时可自动发码；后者只有零设备的真正初始状态才可补码。配对后的第二台设备必须由用户刷新二维码触发。
- 回归验证：面板打开且零设备时自动出现二维码；首台设备消费后等待 WebSocket 上线，`deviceCount=1`、`onlineCount=1`、`tokenActive=false`，面板不生成第二枚；关闭再打开面板仍按产品契约生成下一枚。
- 证据：移动 WebKit 真实配对时捕获的瞬时补码、客户端状态条件修复，以及修复后桌面 Chrome external-mode E2E 控制状态。

## KB-041：授权存储的恢复边界必须与持久提交边界一致

- 适用版本：保存 bearer credential 摘要、设备授权或其他安全状态的本机插件。
- 症状：首次读取损坏文件时虽然已隔离文件，父目录仍保留 `0755`；隔离符号链接时 `chmod` 还可能作用到链接目标。另一个症状是撤销或停止先修改内存、随后落盘失败，当前进程看似已经撤销，但修复权限或重启后旧持久状态又出现。
- 根因：目录权限只在写路径收紧，隔离逻辑没有按 inode 类型处理；授权变更又把“内存可见”误当成“安全提交”，没有把原子持久化当作撤销成功的提交点。
- 规则：读、写入口都先确认父路径是当前用户拥有的真实目录并收紧到 `0700`；授权文件和普通隔离文件使用 `0600`。符号链接只移动或拒绝，禁止用会跟随链接的权限操作触碰目标。新增授权可以在保存失败时回滚到上次持久状态；撤销、清空和停止必须先原子保存候选授权集，再发布内存变化和撤销事件。任何保存失败都立即关闭数据通道和长连接；重试入口必须先恢复持久化，再创建公网资源。
- 回归验证：损坏文件首次加载后目录为 `0700`、隔离普通文件为 `0600`；符号链接目标内容和权限不变。伪只读存储下，配对失败不驱逐旧设备，撤销/停止返回失败且保留上次持久授权集，同时 `accessEnabled=false`；持久化错误首次出现时整批 HTTP/WS transport 被关闭，重复错误快照不重复清理；恢复写权限后可在同一进程重试。真实隔离 HOME 中，授权目录为符号链接时 Quick 启动返回 `storage-error`、入口保持 `off` 且不创建 Tunnel 资源，修复目录后无需重启即可清除错误。
- 证据：dsh-remote `DeviceStore`、`PairingService`、`RemoteRuntime.startEntry()` 与 persistence-error transport 清理测试，以及隔离 HOME 权限故障回归。

## KB-042：授权文件的 I/O 失败不能按内容损坏恢复

- 适用版本：保存设备授权、credential 摘要或其他安全状态的本机插件。
- 症状：启动时暂时无法读取已有授权文件，进程以空内存集 fail closed；权限恢复后，“重试持久化”却把空集写回原文件，永久删除本来仍有效的授权。若统一 catch 后隔离文件，普通读取故障还会被误报为内容损坏。
- 根因：读取失败和解析/类型校验失败共用一个恢复分支，并把“当前内存为空”误当成可提交的新事实。安全状态恢复缺少 read-before-write 不变量。
- 规则：先独立确认路径类型、所有权与权限，再读取字节；只有字节已经读出且 JSON/schema 无效，或目标已证明是符号链接/非普通文件时，才隔离。`read`、`chmod`、所有权和目录 I/O 失败一律 fail closed 并标记 `needsReload`。在成功重新读取并重建内存授权集前，任何保存都必须拒绝；重载后再执行过期/上限裁剪并原子提交。有效旧文件在读取时主动收紧为 `0600`。
- 回归验证：伪存储首次 `load()` 失败且内部保留一台有效设备，恢复后 `recoverPersistence()` 先重载并继续认证该设备，期间没有空集写入；显式调用保存被 `needsReload` 拒绝。真实 `0644` 文件加载后变为 `0600`，损坏内容仍被隔离。
- 证据：dsh-remote `DeviceStore.load()`、`PairingService.recoverPersistence()` 与故障注入回归。

## KB-043：回环代理必须同时约束 request-target 形式与连接准入

- 适用版本：把公网请求门控后转发到本机 HTTP/WebSocket 服务的插件。
- 症状：路径白名单基于 `new URL(req.url, base).pathname` 时，`https://evil.example/approved/path` 或 `//evil.example/approved/path` 会被规范化成看似允许的 pathname；已配对设备还可通过大量长响应或 WebSocket 耗尽本机连接，即使 body 已有大小上限。另一个风险是上游返回 `Cache-Control: public` 或 `Set-Cookie` 时，门控后的工作区响应可能被公网边缘/浏览器共享缓存，或把本机 cookie 语义带到远程 origin。
- 根因：URL 解析器接受多种 HTTP request-target 形式，而反向代理契约实际只允许 origin-form；资源控制又只限制单请求字节，没有在建立回环连接前做并发准入。请求认证只发生在 Host，并不会自动约束 Host 之前的 CDN 缓存；照搬上游响应头等于把本机缓存和 cookie 策略误当成公网安全策略。
- 规则：在解析前要求原始 target 以单个 `/` 开头，拒绝 absolute-form、authority/scheme-relative 与非字符串输入；路径解码白名单仍独立执行。认证和策略通过后、调用 `http.request`/`net.connect` 前，原子检查并预占 HTTP 总量、WebSocket 总量与单设备 WebSocket 上限；超限返回 `429`，所有结束、错误、中断、撤销和停止路径都必须释放计数并销毁上下游。批量关闭要隔离每个 socket/stream 的清理异常，全部尝试后再报告首个错误。公网门控响应必须覆盖上游缓存策略为 `private, no-store` 并移除 `Set-Cookie`/hop-by-hop headers；公开静态壳需要缓存时走不含业务数据的独立路径。
- 回归验证：absolute-form 与 `//host/path` 的 HTTP/WS 均未调用上游；占满 1 个测试额度后下一 HTTP/WS 返回 `429` 且连接创建次数不增加；`closeAll()` 后计数归零并销毁上下游流；注入多个会抛错的 socket/HTTP closer 时，其余清理仍全部执行。伪上游返回 `public, max-age=3600`、`Set-Cookie` 和 `Connection`，远程响应固定为 `private, no-store`、无 cookie/connection 且保留 no-referrer。
- 证据：dsh-remote `RemoteChannel` 的 request-target、admission control、响应头策略与资源清理回归。

## KB-044：批量路由注册必须同时处理部分成功与释放失败

- 适用版本：DSH `0.1.1-rc.2` 的 `webServer.register`/`registerUpgrade`，以及其他返回 disposer 的批量资源注册 API。
- 症状：插件加载到一半时某条路由注册失败，之前成功的路由仍留在 Host；或卸载时一个 disposer 抛错，循环提前结束，后续 HTTP/upgrade 路由继续占用。重新启用后可能出现重复注册、旧 handler 继续响应或公网入口边界与面板状态不一致。
- 根因：用 `routes.map(register)` 构造 disposer 数组不是事务：表达式抛错时数组尚未赋值，已取得的 disposer 丢失；清理循环若不隔离异常，也会把“一项释放失败”放大成“剩余资源不再释放”。
- 规则：批量注册逐项记录 disposer；任何注册失败立即逆序尝试释放全部已取得资源，并保留注册错误为主因。正常卸载也必须逆序尝试全部 disposer，记录首个释放错误但不提前退出。Host/Client 生命周期中的定时器、监听器、路由和 upgrade 应分别有故障注入回归。
- 回归验证：第三条注册故障时前两条 disposer 都被调用，即使它们自身抛错；正常卸载的多个 disposer 中连续两项抛错时其余清理仍执行，最终抛出逆序遇到的首个错误。
- 证据：dsh-remote `registerRemoteRoutes()`、`disposeAll()` 与部分注册/多重释放失败测试。

## KB-045：用户管理的公网入口使配置变化成为主动断连边界

- 适用版本：DSH `0.1.1-rc.2` 的 dsh-remote external/Named Tunnel 模式；同样适用于公网入口生命周期不由插件进程拥有的本机网关。
- 症状：修改、禁用或破坏入口配置后，新 HTTP/upgrade 已 fail closed，控制面也显示入口关闭，但旧 hostname 上已经建立的 WebSocket/流式 HTTP 仍继续工作。Quick 模式可能因子进程退出掩盖问题，Named Tunnel 由用户独立运行时会稳定复现。
- 根因：把“停止入口”等同于停止插件拥有的 Tunnel 进程，并只让认证状态拒绝下一请求；既有代理连接已经越过认证边界，不会重新读取配置，而用户管理的 Tunnel 不会随插件状态退出。
- 规则：所有改变公开 origin、入口模式、启用状态或安全配置可读性的变化，都是整批数据通道撤销边界：先停止插件入口、禁用新认证并主动关闭全部 HTTP/WS，再更新策略和重新探测。持久设备可以保留供重新启用后认证，但当前令牌必须废弃。任一 transport 清理失败时保持配置错误且不启动新入口，并在后续同步继续重试；不能只依赖用户停止外部 Tunnel。
- 回归验证：运行时变更普通参数、配置读取失败及恢复到 external origin 时，每个边界都调用 `closeAll()`；相同读取错误的稳定状态不重复清理。首次 transport 清理抛错时保持 `config-error`、授权关闭且没有新入口，下一次同步清理成功后才进入目标 `disabled`/`ready` 状态。
- 证据：dsh-remote `RemoteRuntime.stopForConfigChange()`、配置热同步故障注入与 external 入口状态回归。

## KB-046：本地插件安装路径按调用命令时的工作目录解析

- 适用版本：DSH `0.1.1-rc.2` 的 `dsh plugin --profile <name> add <path>`。
- 症状：仓库中插件包和 `dsh.bundle` 均存在，但安装输出警告 `Installing a dependency from a non-existent directory`，随后又提示安装名声明 no `dsh.bundle`；重启后Super DSH列表仍没有目标插件。Profile 中会出现由目录 basename 推导出的普通依赖和悬空 `link:`，却没有对应 bundle。
- 根因：本地相对路径按执行 `dsh plugin` 时的 shell 工作目录解析，不按源码仓库根目录解析。若在 `~/.dsh/profiles/web` 执行 `add ./packages/dsh-remote`，实际目标是 Profile 下不存在的 `packages/dsh-remote`；CLI 无法读取真实 `package.json.name` 和 `dsh.bundle`，因此只安装普通依赖 `dsh-remote`。
- 规则：从仓库根目录执行 `add ./packages/<id>`，否则传入插件目录绝对路径。出现该警告后，用 `dsh plugin --profile <name> remove <误装依赖名>` 清理悬空依赖，再以正确路径安装；不要手改生成的 `cordis.yml`。
- 回归验证：Profile dependency 与 bundle 均为真实包名 `@dsh-plugins/dsh-remote`，`node_modules` 链接指向仓库包目录；`dsh --profile web --dump-config` 输出 `dsh-plugins-dsh-remote` entry。
- 证据：在 Web Profile 目录误装 dsh-remote 的真实 CLI 输出、修复前后 Profile manifest/link，以及最终组合配置。

## KB-047：pluginInventory.list() 异步化后漏 await 会静默返回空清单

- 适用版本：DSH `0.1.2-alpha.3`（`0.1.1-rc.2` 中 `list()` 为同步）。
- 症状：升级后 Hub 管理页查不到任何 dsh-plugins 插件，页面显示空态；`GET /dsh-plugins/hub` 返回 `{"plugins":[]}`，Host 日志没有任何报错。
- 根因：`pluginInventory` 是官方 TypertRemoteService，`0.1.2` 把 `list()` 改成 `async`。消费端 `inventory.list().entries` 在 Promise 上读 `entries` 得到 `undefined`，`?? []` 兜底后循环零次，静默产出空数组。同版本还有两个伴随变化：Loader 的 bundle 条目挂在 `include` 组下（条目 id 带 `include:` 前缀），`moduleName` 仍是 npm 包名；`ctx.get('pluginInventory')` 的进程内服务获取仍然可用。
- 失败方案：给 `?? []` 兜底再加日志、或改用非 strict `ctx.get`。前者治标，后者与根因无关——服务可达，错在把 Promise 当快照。
- 规则：消费官方 Remote 服务时必须 `await` 返回值，并对结果结构做显式校验；把"外部契约异步化"列为 DSH 升级审计项。对这类静默空结果，回归测试必须使用 async 假件（返回 Promise 的 `list()`），同步假件测不出该缺陷。
- 回归验证：`check-hub.mjs` 用 async `list()` 假件断言 `discoverPlugins` 返回 `['vision']`（hub 自身按约定排除、非 `@dsh-plugins/` 前缀跳过、无法解析的包名丢弃）；隔离 `DSH_HOME` 探针实例（dsh-base + web app + 全部 5 个自有插件）`GET /dsh-plugins/hub` 返回 4 行且 fiberPhase 均为 `active`。
- 证据：`0.1.2-alpha.3` `dsh-host-plugin-inventory/lib/index.js` 的 `async list()`、修复前后探针实例真实响应，以及 `check-hub.mjs` 回归。

## KB-048：0.1.2 的会话 API 由 sessionController/workspaceController 直接提供

- 适用版本：DSH `0.1.2-alpha.3`（`0.1.1-rc.2` 经由已移除的 `dsh-host-apiproxy`）。
- 症状：assistant 声明注入 `apiProxy` 服务后 fiber 永不激活（所需服务不存在），插件无法加载，只能靠 Profile patch 整体禁用。迁移后真实 Host 又报 `items.find is not a function`，客户端把它作为 RPC 失败消息 toast 出来。
- 根因：`dsh-host-apiproxy` 在 `0.1.2` 被移除；会话与工作区 API 改由 `sessionController`、`workspaceController` 等 TypertRemoteService 在进程内直接提供。旧 RPC 信封 `{rpcId, payload}` / `{result:{ok,value|error}}` 不复存在：直接调用、失败抛 `RemoteError`。注意 `sessionController.list()` 返回 `{ items: [...] }` 包装对象而不是数组——按数组假建模的测试替身会在真实 Host 上失败。
- 规则：Host 侧消费这类控制器时把服务名加入 `inject` 并直接 `await` 方法调用；错误处理改为捕获抛出的 `RemoteError`。`list()` 的行结构把 Agent preset 放进 `projections.values.agentPreset`（不再有顶层 `agentPreset` 字段），cold 行可能缺 `projections`，读取方必须容忍缺席。契约测试替身必须镜像官方 Remote 的 wire 形状（含包装对象），否则测不出形状漂移。
- 回归验证：assistant 协调器契约测试改用抛错式、`{items}` 包装假件后全部通过；探针实例中 assistant entry 在 `0.1.2-alpha.3` 下 fiberPhase `active`，`apply` 完成且 RPC 通道注册成功。
- 证据：`0.1.2-alpha.3` `dsh-api-session-controller`/`dsh-api-workspace-controller` 实现（`SessionController.list` 返回 `{items}`）、assistant 迁移 diff 与探针运行状态。

## KB-049：dshmarket 1.38.x 的启动期重组合会把 dsh-remote 终结于卸载态

- 适用版本：DSH `0.1.2-alpha.3` + dshmarket `1.38.1`；dshmarket 排在 bundle 列表前部。
- 症状：官方插件清单里 `dsh-plugins-dsh-remote` 为 `null` fiber 阶段（无存活根 fiber），插件的 `/api/dsh-remote/*` 路由全部缺失（请求落到 DSH `/api` 桥返回 `unauthorized`），但 entry 在组合配置中存在且启用，Host 日志无任何报错。同组合下其余 `@dsh-plugins/*` 插件正常。
- 根因：dshmarket 在启动后约 1 秒内触发（至少）两轮全量 loader 重组合。dsh-remote 的路由注册经 `ctx.effect` 挂在 fiber 上，在市场引发的重载序列里被两次挂载两次卸载后终结于卸载态；没有第三次重挂载。对比实验：同一隔离 HOME 下移除 dshmarket 后单次挂载、长期稳定；恢复 dshmarket 立即复现。bundle 顺序、patch 行、market 自身的 patch 写入均非必要条件。
- 失败方案：向 patch 追加 `disabled: false` 强制启用——重组合仍由市场驱动，entry 保持卸载态；按 Loader 报错排查——官方对这类 entry 静默，日志无输出。
- 规则：诊断"entry 在组合中存在但无 fiber"时，先用免认证的自有路由探测（落到 `/api` 桥的 `unauthorized` 兜底即路由未注册），再用插桩确认 apply/注册/清理的完整时序；与市场这类会驱动 loader 重组合的管理型插件组合时，必须在它的最新版本上复验插件装载。该交互属市场侧问题，跟随其更新验证（1.40.0 起需复验）。
- 回归验证：复制真实 Profile（重建 `@dsh-plugins/*` 链接）+ 隔离 DSH_HOME 复现 null；移除 dshmarket 后单次挂载稳定 active；`check-dsh-remote.mjs` 全绿。
- 证据：插桩 dsh-remote apply 得到的双挂载双卸载时序、`webserver: duplicate exact route` 注册错误与移除 dshmarket 的对照实验，以及 `dsh-host-webserver` 的 exact route 唯一性检查。

## KB-050：普通发送不会经过 `submitting` 阶段，phase 无法作为「已发送」信号

- 适用版本：DSH `0.1.2-alpha.3`（`dsh-client-ui-conversation` SubmitMachine）。
- 症状：vision 插件缩略图 rail 的清空条件是「shell phase 从 `submitting` 回到 `plain` 且 draft 为空」，但普通文本+粘贴图发送后缩略图永远残留，`正在提交视觉任务…` 提示也从不出现。
- 根因：普通消息（非 `/` 前缀、非 claim）走 `onEnter → beginDetached`，该路径把 phase 直接保持/置回 `plain`，随后以 `default-sink` + `commit-draft` 两个 effect 乐观清空草稿；`adjudicating`/`submitting` 只存在于斜杠命令裁决与 claim 提交事务。因此「`submitting → plain`」转换在普通发送里根本不发生，依赖它的订阅永远等不到。
- 失败方案：捕获发送手势后只排一个 Promise 微任务，并在该微任务里读取一次 draft。它把 DOM/React 事件时序误当成提交契约；更关键的是，普通发送的 draft 清空是乐观提交，Host 拒绝后还会由 `failedDetached` 恢复，因此「draft 变空」本身不能区分成功与失败。回车监听若只接受 `HTMLTextAreaElement` 也匹配不到 DSH 的 `contenteditable` 编辑器。
- 规则：`InputState.phase` 只表达命令提交平面（claim/adjudication），不代表普通发送在途；插件不得从 draft 清空推断发送成功。Vision 应在发送手势处冻结本批路径，并以自己 Host pending registry 的逐路径消费为提交边界：`agent/pre-step` 消费后只清对应缩略图，未消费或查询失败则保留。键盘提交按 composer 内的 `contenteditable`/textarea 语义识别，不能绑定某个旧编辑器标签。
- 回归验证：读 `dsh-client-ui-conversation/lib/client.js` 的 `onEnter`/`beginDetached`/`settleDetachedFailure`：`beginDetached` 显式 `this.phase = "plain"`，`commit-draft` 先于 sink settlement，失败随后恢复草稿。静态检查覆盖点击与 `contenteditable` 回车入口，Host 单测覆盖 pending 路径在 stage/take 前后的真假；真实 DSH Web 还需验证成功清空、失败保留两条路径。
- 证据：`dsh-client-ui-conversation/lib/client.js` SubmitMachine（`beginDetached`/`detachedEffects`/`commitDraft`/`settleDetachedFailure`）、`lib/types/client/contract/input.d.ts` 的 `InputState.phase` 注释、失败的真实 Web 发送与 Vision pending registry。


## KB-051：遗留 allowBuilds Git 键会在插件安装前阻断 pnpm

- 适用版本：pnpm `11.4.0`、DSH `0.1.2-alpha.3`，验证包为 Synapse `0.4.1`。
- 症状：执行 npm 插件安装立即报 `ERR_PNPM_INVALID_VERSION_UNION`，错误指向 `dsh-synapse@git+https://github.com/liangmianya/dsh-synapse.git`，尚未进入插件加载。
- 根因：Web Profile 的 `pnpm-workspace.yaml` 残留不符合当前 pnpm 版本键语法的 Git 构建授权；即使当前依赖已不是 Git 安装，pnpm 仍先解析该配置。
- 规则：先区分包管理器配置错误和 DSH 运行时错误。切回 npm 发布包时移除该包不再需要的 Git 构建授权，保留其他包配置；不要以放开全部构建脚本或升级 DSH 绕过错误。
- 回归验证：清理 Synapse 旧授权后，原命令成功安装 `0.4.1`；组合配置含 `synapse`，重启目标 Host 后 `/synapse/` 返回 200，浏览器能打开地图、读取历史会话、缩放并返回原生对话。
- 证据：实际安装前后 pnpm 输出、Synapse 中文安装指南、Web Profile 组合配置与 Chrome 实测。npm 包无需 Git prepare 授权；当前安装未证明所有历史错误均由此引起。


## KB-052：扩展页自有开关与 Loader、市场状态冲突

- 适用版本：DSH `0.1.2-alpha.3`、dshmarket `1.38.1`。
- 症状：扩展页显示启用，官方列表和市场却显示停用；扩展页开关不能卸载或恢复插件。
- 根因：Hub 读写 `plugins.<id>.enabled`，官方 inventory 读取 `!entry.disabled`；市场另外维护启动重放集合和 Profile patch。部分插件还读取自有开关，造成市场启用也可能被二次阻断。
- 规则：读取 Loader 投影；复用市场 `/dsh-market/toggle`（包名 `name`、布尔值 `enabled`）操作热生命周期和持久化。不得只更新 `entry.update()` 或继续保留自有运行开关。检查 `ok`、`patchWrite`、`bundleSwitch`、`restart`；市场返回 `refresh` 时刷新客户端才能完成 UI 生命周期。市场不可用时明确报错。
- 回归验证：自动测试覆盖自有旧开关与 Loader 相反、启用/禁用请求契约、缺失市场、网络错误、热挂载失败、持久化失败与重启提示。真实 Web 重启后已核对扩展页、插件市场与官方列表：Remote 停用，其他三个插件启用。真实点击启停及重启持久化回归尚待获准执行，不把只读核验视为生命周期验证。
- 证据：同版 `dsh-host-plugin-inventory/lib/index.js`、`dshmarket/lib/routes.js` 的 toggle 路由、`lib/themes.js` 的 `setEntryDisabled`，以及 Hub 回归测试和官方列表的浏览器只读核验。

## KB-053：外部 Session 事件能追加不代表能够持久恢复

- 适用版本：DSH `0.1.2-alpha.3`。
- 症状：插件自定义事件可以进入内存 Session，`Session.create()` 重建也不报错，但持久化读取可能拒绝整个会话。
- 根因：未知事件兼容围栏位于 `sessionPersistence` 的 `assertEventsSupported()`，要求未知事件具有信封级 `ignorable: true`。本版 `Session.append()` 的公开第三参数只采纳 `surfaceOp` 和 `sourceEventSeqs`；传入 `ignorable` 不会出现在冻结事件信封中。内存 Session 重建不是该检查的执行边界。
- 规则：永久会话记录优先使用受支持的官方事件，例如带 plugin notice 来源的 `user/message`；不要伪造 `assistant/message` 的 turn/step，也不要修改已冻结事件或持久日志补标记。需要外部事件词汇时，先验证官方写入端和持久读取端都支持目标机制。
- 回归验证：本机无模型探针确认 notice 经重建仍在 `deriveMessages()` 中；自定义事件即使传第三参数 `{ ignorable: true }`，返回信封仍没有该字段；直接调用同版持久化实际校验方法拒绝该事件，官方 notice 通过。未对用户真实会话写入异常事件。
- 证据：已安装 `dsh-session/lib/index.js` 的 `Session.append()`、`known-event-types` 契约和 `dsh-session-persistence/lib/index.js` 的 `assertEventsSupported()`；DSH Call 第一阶段调研的内存与校验边界探针。

## KB-054：异步任务完成与幂等不能依赖 Agent idle 或 Inbox 单点检查

- 适用版本：DSH `0.1.2-alpha.3`。
- 症状：外部请求等待 `whenIdle()` 可能一直等到其他排队任务完成；重复投递已经领取的消息 ID 也不会被 Inbox 阻止。
- 根因：`whenIdle()` 跟踪整个 Agent 活动，不标识某一条输入的结算；Inbox 的重复身份检查只约束当前队列。普通 followup 逐条拥有 turn，`agent/inbox/claimed` 已提供输入消息和所属 turn。
- 规则：业务层先分配稳定 inputMessageId，监听 claim 将其映射到 turn，再匹配同会话同 turn 的结果和 `turn/end`；另行处理未执行即取消和 blocked。先安装监听器再投递；跨重试从持久 inbox/消息事件对账，不拿最近回复、一个 tool/result 或整个 Agent idle 当成任务成功。
- 回归验证：同版 Inbox 内存探针依次排入两条 next-turn 消息，首次 claim 只领取第一条并报告准确 ID/turn；随后重投第一条 ID 会再次入队，证明必须有桥接层持久去重。语音与其他插件混合负载的真实 Agent 回归仍属于 DSH Call 实施验收项。
- 证据：已安装 `dsh-agent/lib/types/runtime-types.d.ts` 的 followup、whenIdle、claim 事件说明，`inbox.js` 的 append/claim 身份检查，以及本地内存探针。

### KB-054 补充：持久 claim 与被拒绝的步骤

- `agent/inbox/spliced` 在开放 turn 内的非 `canceled` 删除表达领取；`canceled` 删除表达取消。pre-step 拒绝时没有 `user/message`，但领取和 `turn/end: blocked` 仍可从正式事件恢复。
- `scripts/check-dsh-call.mjs` 使用同版真实 Session/Inbox，混入另一个普通任务后仍只返回原任务终态；覆盖领取后重传、blocked、运行中转写暂存、取消后 notice 归档及 `/new` 排除旧 notice。它验证持久事件投影，不代替真实 LLM/音频验收。

## KB-055：多凭据插件必须按 secret 类型遮蔽配置

- 适用版本：本仓库 Hub，DSH `0.1.2-alpha.3`。
- 症状：新增 RTC App Key、AK/SK 和含服务凭据的 ASR/TTS JSON 后，原 Hub 只跳过名为 `apiKey` 的字段，其他 secret 会进入公开配置对象。
- 根因：读侧按字段名判断敏感性，写侧却按 `type: secret` 处理；新增不同名字的凭据时两侧契约不一致。
- 规则：所有 secret 类型和历史 `apiKey` 均不返回值或默认值，只返回逐字段已配置布尔值。空 secret 保留原值；JSON 凭据可使用有界 `maxLength`，不能把凭据改成普通 textarea 来绕过长度限制。
- 回归验证：`check-hub.mjs` 用不同字段名的哨兵凭据验证整个公开插件描述不含任何原值；验证 secret 默认值不返回、空值不覆盖、长 JSON 配置按边界接受/拒绝。真实密钥未用于测试断言或写入仓库。
- 证据：Hub `describePlugin`、`publicConfigValue`、`applyConfigPatch` 与上述回归测试。

## KB-056：异步边界后的准入与资源清理必须各自收敛

- 适用版本：本仓库 DSH Call，DSH `0.1.2-alpha.3`。
- 症状：挂断状态尚未落盘时第二通电话被接受；结束 notice 写入失败时跳过云端 Stop；持久化任务 intent 期间 `/new` 后，旧请求仍进入新上下文；挂断期间卸载 Client 过早返回。
- 根因：撤销通话所有权时同时清空资源占位；把记录成功作为清理前提；只在异步写入之前检查身份；重复 stop 仅检查 canceled 而不等待原清理 Promise。
- 规则：立即撤销写入资格，但保留占位直至远端清理及结束状态落盘。清理工作归 Call 根作用域，Assistant 缺失或结束记录失败不能取消该责任。最后一个 await 后、followup 前同步复核当前 Agent、generation、resetSeq 和通话状态；未知投递只对账、不自动重放。重复关闭与卸载共享同一个完成 Promise。
- 回归验证：可控 Promise 暂停挂断与 intent 写入，插入第二次 prepare 或真实 `/new` 事件；修复前分别出现 `Missing expected rejection`。模拟 notice 失败仍执行 Stop；无 Assistant 的恢复和服务卸载仍完成清理；延迟麦克风授权下，dispose 不得在 track 回收前完成。
- 证据：`check-dsh-call.mjs` 的真实 Session/Inbox 及生命周期回归，CallController、MainBridge 和 VoiceClient。

## KB-057：给打包后的 JavaScript 逐行缩进会破坏协议字符串

- 适用版本：本仓库 Client 构建器、火山 RTC Web SDK `4.68.5`。
- 症状：浏览器已经在使用麦克风，Call 却一直显示“等待麦克风授权”；控制台反复报告 `setLocalDescription` 的 `Failed to parse SessionDescription`，指出带前导空格的 `o=` 行。
- 根因：构建器给 esbuild 产物的每一行加六个空格。SDK 的多行模板字符串也被改变，SDP 行从 `o=…` 变为 `      o=…`，浏览器拒绝该协议。逐行移除尾部空白同样可能改变模板字符串值。语法检查和构建产物一致性检查都不能发现这种语义损坏。
- 规则：将 esbuild 产物原样放入 ModuleLoader factory，禁止用文本行格式化 JavaScript。需要调整格式时只使用能理解语法的工具。构建回归必须执行实际包装产物，比较多行协议、尾部空白和 tagged template 的运行时值。
- 回归验证：`check-client-build.mjs` 经实际编译和 factory 执行后逐字节比较 SDP 的 CRLF、多行空白与 String.raw。修复后同一浏览器、SDK 和配置成功完成采集、入房、VoiceChat 启动并收到远端音频；原 SDP 错误不再出现。
- 证据：真实浏览器错误、SDK `writeSessionBoilerplate` 的构建前后文本、构建语义测试及 DSH Call 实际通话。

## KB-058：火山文本提问的条件必填字段与历史角色约束

- 适用版本：火山 RTC `2025-06-01` API，2026-09-05 核验。
- 症状：`ExternalTextToLLM` 只传 Message 返回 `InvalidParameter`；同一测试补上 `InterruptMode: 2` 后受理并产生真实 RTC FC。
- 契约：`ExternalTextToSpeech` 和 `ExternalTextToLLM` 的 InterruptMode 均条件必填；文本提问末尾需标点。`UserPrompts` 的 user/assistant 必须成对，不能直接映射含连续 notice、tool 或未回答末句的 DSH surface。
- 规则：控制请求显式设置优先级。初始历史按保留说话人的参考快照封装为一组成对输入，读取当前 surface，排除 reasoning；不把旧历史作为新的执行请求。
- 回归验证：实际补参请求经 FC 进入主 Agent，执行两次 date 并在等待期间继续闲聊；`check-dsh-call.mjs` 覆盖连续 user notice、末尾未回答输入与 reasoning 排除后的成对负载。
- 证据：[UpdateVoiceChat 官方说明](https://docs.volcengine.com/docs/6348/2123350?lang=zh)、真实失败/成功请求，以及 Call 的控制请求回归。

## KB-059：跨设置显示的 Portal 必须同时满足挂载位置与层级

- 适用版本：DSH `0.1.2-alpha.3` Web。
- 症状：浮球在普通页面正常，打开设置后被遮罩模糊，即使浮球自身使用很大的 z-index。
- 根因：官方 overlayLayer 自身为 z-index 20 的层叠上下文；后代的层级只在该上下文内比较。
- 规则：需要跨设置显示的通话控件仍通过 slot 取得生命周期，但将实际 UI Portal 到 document.body。不要修改官方层级或移动已有 DOM；控制器保持在插件根作用域。原生浏览器权限提示和 top layer 仍有独立规则。
- 设置下拉菜单的另一根因：Hub 的 Radix Select 已 Portal 到 body，但 Content 未设 z-index，Popper 定位包装也取到 auto；官方设置遮罩为 1000，菜单因此在视觉上完全被盖住。Content 显式设为 1001 后，Radix 包装继承该层级，继续由 primitive 负责定位与交互。
- 验收陷阱：菜单被盖住时，94 个 option 仍存在，键盘选择和保存可以成功；Radix 打开菜单时还将外部区域设为 pointer-events:none，命中测试可穿过视觉遮挡而返回菜单。因此 DOM 数量、计算 visibility、命中测试和保存成功均不能替代展开菜单的截图。
- 回归验证：Chrome 中设置打开后浮球清晰且命中测试返回浮球，能够拨号和操作；切换工作台后通话不重建；挂断恢复空闲球。
- 下拉回归：真实设置页截图确认完整目录与搜索结果均清晰可见，鼠标选择小何后保存并刷新保留；搜索无匹配保持已选值且不启用保存；方向键/Enter 选择、Escape 关闭后设置保留且焦点回到触发器；测试后恢复原音色。
- 证据：安装版 dsh-client-ui-settings-general 的设置样式、实际 DOM 祖先与 pointer-events 计算样式、修复前后截图和 UI 操作。

## KB-060：空开场白的接通状态不能等待远端首音频帧

- 适用版本：火山 RTC SDK `4.68.5`、VoiceChat `2025-06-01`。
- 症状：沿用 EVA 的空欢迎语后，安静通话可能永远停在连接中；等待首帧的固定超时会误挂断，开关麦按钮也一直禁用。
- 3.0 自然问候边界（Seeduplex `1.2.6.1`）：官方 `speech_text_buffer.commit` 仅朗读指定文本，改系统规则不能让它即兴改写。只保留命中尾部 400 ms 时，隔离真实模型未识别出完整呼唤；保留命中的完整短句后，同一模型生成了简短自然应声。问候由用户实际唤醒语音触发，连接成功不再合成固定文本；连说问题直接回答，手动接通等待开口。`check-call-social-live.mjs --live-voice` 验证生成与音频返回，`check-dsh-call-local.mjs` 验证更早背景不进入首句队列；接通状态仍不得等待首次发声。
- 纯唤醒误提交诊断（2026-10-12，当前 Desktop / Seeduplex `1.2.6.1`）：实际 V4 会话与 Call 账本记录了正确的唤醒转写，以及同轮工具参数中凭空增加的解释目标。`duplex-provider.js` 会把最终转写与模型生成的执行目标一起提交；现有参数、输入身份、运行代次及重复提交检查无法保证目标有用户依据。任务受理后会触发 `task-waiting`，并可能朗读 `thinkingPhrase`。诊断须分别核对转写原文、工具目标、任务受理和承接语；Main 回答对原因的猜测不能代替这些记录。
- 该故障已证明纯唤醒可以进入业务执行链，尚未修复。历史中未找到错误目标，也缺少当次完整 Provider 输入，无法确定模型生成错误目标的内部原因。后续回归须注入“纯唤醒转写 + 无关业务工具调用”，断言零任务受理、零任务等待状态、零任务承接语；同时保留“唤醒后连说请求”的正常提交。自然问候成功的样本不足以覆盖错误工具调用。
- 退回待机的回应必须有独立播放身份：旧实现先切 attention 再确认会被硬静默门截断。先停止上行和业务输出，仅放行这次确认音频，等 NativeAudio 的 played 消费回调及空队列后再关闭 Provider；output_audio.done 只证明合成结束。静音、用户打断、挂断和播报失败必须绕过等待，超时回到本地待机。`check-call-social.mjs` 经正式 Controller、LocalVoice、Provider 和 NativeAudio 队列接口挑战这些顺序，传输与播放回调使用隔离测试替身，不能替代真人听感。
- 根因：StartVoiceChat 已成功，但空开场白没有需要合成的声音；控制连接成功与首次实际发声是不同边界。
- 规则：RTC 入房/发布和 Host StartVoiceChat 均成功后允许聆听及媒体控制；首帧、ASR/TTS 字幕、实际音量分别作为媒体验收信号。不能用固定静音时长判定连接失败。
- 回归验证：无远端首帧的受控 SDK 仍进入 active；真实空欢迎语通话收到 ASR，并在测试文本后产生助理语音。远端音量驱动浮球能量从 0.13 变为 0.24，说话期间切换开心表情，关麦后保持独立输出。
- 证据：EVA DefaultSettings、实际 StartVoiceChat、Chrome 回调显示与 `check-dsh-call.mjs` 的静默连接和媒体事件围栏测试。

## KB-061：精确 turn 的最后回答可能已被通话转写改变主题

- 适用版本：DSH `0.1.2-alpha.3`，Call `0.1.0`；2026-09-06 诊断，2026-09-07 完成代码修复及自动回归。
- 症状：业务工具确实执行、原答案也在主会话，但保存和播报的结果变成闲聊或“收到复述”。
- 根因：运行中字幕经 inject 进入 next-step；同版 Agent 只有在步骤已结算且 next-step 为空时才结束 turn。持续字幕让业务答案后继续产生闲聊回答，结果投影却取同 turn 的最后回答；外部 TTS 字幕再次回流又影响下一任务。真实日志已证明这一过程，而非 taskId/turn 串配。
- 规则：被动转写先持久暂存，在 Agent 空闲的 maintenance 中归档；新请求通过自足的 followup 执行。Call `dsh-call/11` 区分显式关联补充与被动字幕：前者在原请求运行时通过 `steer` 进入下一步，否则 followup；`inject` 不保证唤醒，不能用于主动补充。排队旧输入必须先移除再唤醒新输入，避免旧条件抢先执行；新旧输入都保留精确身份，旧答案被抑制但执行证据保留。标记“参考资料”不能阻止模型回应 next-step 消息。终态结算按原生输入身份、turn、最终业务文本及事件序号保存；后续消息不能重写结果。不能改取第一条回答来掩盖多步任务。
- 回归验证：`check-dsh-call.mjs` 使用真实 Session/Inbox，业务答案后接收闲聊和 TTS 字幕，next-step 保持为空，结果及事件序号仍指向业务答案，空闲后转写正常归档。`check-call-continuity.mjs` 另用真实 Session/Inbox 验证显式补充、排队替换、幂等与迟到结果，断言只有最新答案可交付。该回归不代替真实连续口述及播放测试。
- 证据入口：同版 Inbox/Agent loop、脱敏持久日志、MainBridge 和上述回归；实现边界见 [Call §5.6](../../archive/dsh-call.md#56-交付状态与验证边界)。

## KB-062：任务完成、通知消费和用户听完不能共用重试条件

- 适用版本：当前 DSH `0.1.2-alpha.3`、Call `dsh-call/9`、Seeduplex 3.0；旧 RTC 结论限 VoiceChat `2025-06-01`。
- 症状：天气与技能查询都已完成，用户明确说“讲过了”“不用再说”“不要再念了”后，同批结果仍反复播报；查询回执又让语音模型展开完整技能清单。
- 已验证根因：旧通知将 beginAsking / interrupted / 新 round 转成 interrupted，再把该状态作为候选重新播报；用户每次打断都再次打开提醒责任。业务状态始终 completed，重复的是通知。直接截取结果开头转 TTS 缺少语义总结；查询工具的系统提示也没有约束默认长度及停止意图。
- 规则：自动提醒采用至多一次触发。调用提供方之前持久消费，响应成功、超时不确定、打断或缺少播放回调均不得自动重放。只有尚未调用提供方、因静音或用户开口撤回时才回到 pending。用户听完不是提醒完成的条件；明确追问才再次讲解。
- 3.0 的另一种重复来源：多个语音输入被同一 turn 消费时，会共享最终答案和 resultEventSeq。真实记录与离线重放证实，原请求及两条停止追问可把同一段 47 字结果拼成 143 字；每个 task 都只提醒一次，仍然出现三遍重复。`dsh-call/8` 按 sessionId/resultEventSeq 合并同源结果，并在通知前持久消费该结果的所有已结算任务；迟到别名查到已有消费记录后抑制通知。整批自动口播限制 120 字，超限改为各类执行状态计数并提示查看 Main，不截断业务结论。验收分别覆盖通知次数、同源去重、冷加载及整批长度，不以正文相同合并不同业务结果。
- 模型协作：旧 RTC 通过 ExternalTextToLLM 将结果交给语音模型总结，该接口需 InterruptMode 和末尾标点（KB-058）。当前 3.0 无该接口，由主会话基于完整执行结果生成第一段简短口语摘要后合成，详细清单保留在主会话（KB-066）。自动通知不调用工具；“知道了”“讲过了”“不要再说”属于停止意图，不触发查询与补播。提示词长度目标不是确定性的音频长度上限。
- 分流边界：真实转写证实，一般做法、补充调料、复述已算出的价格被模型改写为新的“查询”，根因是工具描述的“资料查询”和系统规则的“需要核实的信息”过宽；任务标题已被改写，不能据此反推用户授权。应先对照原始 ASR，再同时约束工具说明和系统提示：明确查询或外部能力依赖才委托，一般知识、计算和追问直接对话。隔离真实 3.0 模型用七句公开合成语音验证：五句闲聊/计算/复述不调用工具，明确查询与设备操作各调用一次 dsh_request。工具回执为隔离桩，未执行真实设备操作；该结果验证分流，不代表所有措辞零误判。
- 话术产生边界：3.0 的受理确认由实时模型生成，但自然语言工具回执会诱导模型复述“交给主会话”；结果通知则由 `speech_text_buffer.commit` 直接合成，实时模型提示词无法删掉 Host 拼接的序号、时间与队列前后缀。受理回执应只返回状态事实，确认语交给模型；结果风格必须同时进入执行模型的首段摘要提示词，Host 只合成摘要，不拼任务播报模板。隔离真实语音模型通过公开合成语音验证：受理“好的，帮你打开台灯”，任务查询经 dsh_task_status 返回后分别生成“台灯已经打开了”“台灯没打开，设备离线了”，不采集麦克风、不触发真实设备。措辞和长度仍是模型生成目标，不是字符串级保证；回归须检查真正传给 `say` 的文本，而不只断言提示词里写了“简短”。
- 明确指令的交付策略：成功控灯等可直接观察效果的操作不需要完成口播，否则会占用查询结果的串行播报间隔。原生 completed 只表示轮次结束，不能直接把所有操作任务静默。执行模型通过 `dsh_call_result` 登记逐项 action/answer、success/failure/uncertain 和摘要；Host 验证当前 Main、上下文、领取轮次及任务未取消，原生正常结束后才让 action/success 静默。缺报告、失败、未确认、内容交付或用户明确要求报告时保留播报。分类和措辞交给模型，消费策略由程序执行，不用设备名或命令关键词推断。
- 同轮隔离：逐项结果不能继续共享原生最终答案的消费身份，否则静默控灯可能连带吞掉天气；也不能合成整轮首段，避免把控灯结果夹入查询口播。已登记结果以任务身份去重并使用独立摘要，未登记记录仍按原生事件身份去重。policy 静默结果正文不进入后台语音快照，明确查询仍能取回完整结果；不占用通知时段或触发自动进度。
- 策略回归：真实 Session/Inbox + CallStore 验证批次全量校验、当前 Agent/领取轮次、终态后及延迟落盘登记拒绝、原生失败覆盖过早成功、缺报告保留及冷加载；CallDelivery 验证三次控灯后天气在首个空档交付、同轮失败/未确认/主动要求确认各自播报、背景不泄露静默正文、查询静默结果仍可用，队列变化不主动发声。模型是否正确理解意图仍需真实模型与通话验收，不能由这些确定性回归代替。
- 独立事实同步：TopUserPrompts 成对更新和函数回执独立于自动通知，静音不阻断事实同步，快照失败独立退避重试。autoNotificationHandled 表示通知已处理，不代表用户听过；不能据此自行补播。
- 主动查询后的重复来源：真实 3.0 通话中，任务查询已返回终态正文，Eva 回答后约 35 秒，后台仍按原 pending 记录再次合成同一结果。持久回执 ack=true 只代表函数交付，原实现未同步消费结果，属于两条交付路径的账本缺口。不能仅靠提示词让模型记住已播报，也不能查询一次就清空全部待播。
- 查询交付契约：回执记录生成时固化实际返回的终态 resultIdentity；提供方只有将完整函数批次发出才返回 submitted 及该批 call IDs，buffered/ignored 不代表交付。收到 submitted 后，函数回执和这些结果的提醒消费在同一事务落盘；正文、业务状态和未查询结果保留。批次中最后完成的函数可能是任务受理或其他控制回执，因此消费须位于所有函数回执共用的交付边界。查询中尚未完成的任务、后来的新结果、被分页省略的任务不消费；同源别名及迟到别名去重。交付后落盘失败时阻止后台争抢，重试读取原批次回执而不重复发送。
- 查询回归：`check-dsh-call-delivery.mjs` 执行真实 DuplexProvider 聚合及 CallStore 冷加载，覆盖主动查询后再到聊天空档、运行中完成、限定目标与有界列表、同源别名、缓冲超过回执清理窗口、旧话轮、发送失败、落盘失败恢复，以及后台预约与查询交付竞争。提醒责任交给主动回答并不证明用户听完，仍遵守打断不自动重播的规则。
- 查询云端验收：隔离 3.0 会话使用公开合成问题“计算一加一的任务结果是什么”，真实识别后调用 dsh_task_status，收到本机隔离账本结果并生成“计算一加一的结果是二”的音频；待播数归零，推进调度时钟后无后台补播，冷加载仍为已消费。不读取生产上下文、不采集麦克风，此实验不等同于真人长通话听感验收。
- 插话根因：3.0 Client 在 input started 时上报 listening，旧调度把该值当作空闲；云端 output_audio.done 又早于浏览器实际播完，而 remoteSpeaking 根据单个音频包的 RMS 判断，低音量或静音尾包可误报空闲。800 毫秒间隙及 urgent 越过远端发言的规则放大了问题。最近通话记录出现新任务确认后约两秒插入旧结果，隔离回归复现了未定稿输入和静音尾包的错误准入；字幕时间不等于精确声学时间。
- 待播与卡死需分开：已完成但 speech=pending 可能是用户继续说话或挂断前才完成，不能只凭账本判断调度卡死。先比对原始话轮、音频生成与本地队列结束；指定播报等待首帧也占用槽位。受控回归覆盖生成慢、长播放尾音、1.5 秒边界、通知落盘时重新开口及连续结果不额外等 20 秒。
- 调度契约：`dsh-call/9` 同时观察 Host 收到的有效话轮事件及 Client 的真实播放队列；活动信号走已认证音频 WebSocket，避免排在慢工具 RPC 后。输入未结束、待回答、生成中或队列未清空时都不播，完整空档至少 1.5 秒，独立结果逐项介绍，每项播完后重新等待空档，不叠加 20 秒固定间隔；urgent 仅影响顺序。待播结果正文不提前注入背景快照，主动查询仍可读取。落盘后的新发言可撤回尚未发送的通知，已发送的不重放。
- 时间与进度口径：耗时取原生 Inbox 领取到 turn/end 的事件时间，不能用定时 reconcile 的观察时间或把提交后的排队时间算作执行。旧记录缺领取时间时明确说包含等待。时间事实保留供查询，不自动加入口播。队列状态区分 running、queued、prepared，保留供主动查询；不自动播进度或在结果后追加队列说明。
- 新回归：真实 Session/Inbox 验证时间来源；事件重放覆盖长停顿未定稿、慢回复、云端先结束、本地尾音、连续接话、优先任务、落盘竞争、静默、队列变化及限频。真实 Chrome 使用全零合成音频验证 AudioBufferSourceNode 队列在 cloud done 后仍忙碌，onended 后释放，打断与下一段恢复正常；不采集麦克风。完整测试通过不等于真人长通话的最终听感验收。
- 回归验证：`check-dsh-call-delivery.mjs` 覆盖三任务合并、20 次连续打断、静音切换、旧 round、网络未知结果、持久恢复、发送前状态变化及磁盘失败。同一批业务结果不变、自动通知调用次数至多为一；摘要请求保留报告后段而非只读短前缀。
- 证据：真实 Session 中用户停止要求后的重复结果字幕、CallDelivery 状态转换，以及上述回归。无用户入房的 Start → 三份有界长结果 ExternalTextToLLM → Stop 控制实验成功，测试房间已关闭；新话术及声学效果仍需真实通话验证。

## KB-063：上下文单行折叠与跨消息分组是不同的 UI 边界

- 适用版本：DSH `0.1.2-alpha.3` Web；以下 Desktop 补充适用于 `0.2.0-rc.2`。
- 症状：通话转写显示为大量“上下文注入”行，单次语音回复的字幕片段也各占一行。
- 根因与契约：官方 ContextInjectionRow 已默认折叠，每条 notice 的 summary 仍占一行；更改 summary 或 form 不会把多个消息合并。input-message 投影按 source.kind 区分用户与上下文，公开 keyed `conversation.chat.node` 的 context 渲染器负责所有来源，并非只负责某个插件。
- 规则：语音记录的阅读样式与模型输入身份分开设计，不为获取气泡样式伪造用户或模型来源。单节点定制可使用公开 slot；连续消息分组还需明确列表成员、稳定锚点、分页边界及其他来源的回退。只新增一个事件投影不表示官方 input-message 投影会被替换；不要未经验证就宣称替换一个 renderer 已完成分组。
- 失败方案：直接 shadow 官方 Chat 并复制 children 会被 SlotCore 以 already declared 拒绝；不复制 children 则没有合法的 renderSlot 授权。仅获得官方 component 不等于获得完整装配能力，不能通过重注册或手动调用子组件绕过授权。
- 实现边界：本仓库为该精确版本维护 SHA-256 校验补丁，新增 `conversation.chat.presentation` chain。官方 owner 传入已授权的 chatProps/renderChat，适配器只改变展示投影，继续使用单个官方 Chat。缺少适配器时回退原版；升级时重新核验补丁，不能覆盖未知内容。
- 原生展示契约：Web ModuleLoader 提供 `@deepseek-ai/dsh-client-ui-primitives` 的 `DisclosureRow`，它不一定是可供 Node 解析的独立包。插件构建将其保留为 external，由运行时提供；直接复用其图标/箭头切换、行布局和 Enter/Space 行为，不复制 hover CSS。适配层只保留展开状态和业务内容。隔离测试执行安装版 DisclosureRow 实现，避免假组件掩盖交互差异。
- 持久契约：真实 Zstd 写入和冷读取保留 plugin source 下的 callRecord 元数据，恢复后 deriveMessages 一致。旧记录没有可靠的发言身份时仅折叠；不从截断 summary 恢复全文，也不按相邻角色猜测历史发言。
- 回归验证：`check-dsh-call-chat.mjs` 执行安装版消息投影与打过补丁的 Chat 组件，隔离 DOM 覆盖任务穿插、小数合并、旧 round、前向分页后保持展开、旧锚点、无残余空行、HTML 转义和禁用回退。真实浏览器视觉、滚动几何与连续通话仍是独立验收边界。
- 零补丁后（2026-11-05，P6）：`conversation.chat.presentation` 只存在于已删除的聊天展示补丁；Call 在官方 Chat 里的通话记录折叠（`dsh/chat.js`）与其检查一并删除。Eva 的通话转写由伙伴聊天按插件通知行显示（P5），不再经过官方 Chat。
- Desktop V4 补充（2026-10-02）：普通 `context` 仍在 Chat nodes 中，却不在可见 `order`；唤醒 Main 的 Call relay 则是 `turn-trigger`。ChatView 实际读取 `useConversation` 中的 `views.grouped("chat").entries`，只改 `useChat.order` 不会使转写出现。展示适配须仅补入可见 Call 通知、折叠其别名，并保留官方 process groups、其他来源的隐藏策略与定位；不能复制整个 Chat 或把通知改成人类来源。Call 与 Assistant 两层展示都必须透传 `useChatNode(key, selector, equal)` 的查询函数和比较函数；任一层漏传都会使 RunStatus 把节点对象当作开始时间而显示 NaN，不能只验证 Call 单层。`check-call-chat-desktop.mjs` 执行签名应用中的真实消息 Definition、ChatSnapshotBuilder、ProcessState，再验证分组、选择函数、草稿、更新和停用恢复；实机已验证历史语音卡片可展开、运行中的用时为有效数字；真人麦克风与完整业务执行仍分别验收。
- 证据：`dsh-client-ui-chat` 的 `contract/slots.d.ts`、ContextInjectionRow、messageDefinition、ChatNodeRow；`dsh-client-ui-conversation` 的 ConversationNodeDefinition / EventRegistry 契约。ChatView 保留每个节点的外层 flowItem 和定位属性，renderer 返回 null 不等于删除该列表节点。

## KB-064：回答等待中的问题必须结算原生 Client carrier，预填另属草稿状态

- 适用版本：DSH `0.1.2-alpha.3` Web。
- 症状与根因：主 Agent 等待 `userQuestions` 时，语音答复若经普通 followup 会继续排队；直接调用 `PendingQuestion.answer` 虽能恢复 Agent，却不会先把文字显示到输入框。原生问题由 Remote waterfall 的 Client 回答器创建，输入草稿归 QuestionFlow 的 session store，公开 carrier 原先只提供最终结算方法。
- 语音格式失败的已验证根因：真实函数回执反复出现“单选题只能选一项或填写自定义回答”和“回答 格式错误”。Call 原先将 selected/custom 暴露给模型，又自行拒绝单选同时携带说明及空 custom；这些失败在插件适配层发生，不能归因于 DSH 拒绝口语标点。原生 custom 本身就是无需选项匹配的自由文本。
- 重试对话的证据：语音已经正确将“第一个”复述为具体选项，用户又确认或说出全名，却仍被要求反复重说。随后一轮连续回执要求改用 text，运行中 Host 仍是声明旧工具的进程，属于版本混用（KB-025）。不能将“提交格式失败”解释成“用户没有明确表达”，也不能声称语音完全不理解序号。
- 契约：`uiSession.pendingInteractions` 提供当前 Session 的有效 carrier，使用对象身份加每次通话的问题 requestId 防止旧答复串题。官方 `answer/cancel` 同步标记 settled，再解决/拒绝结果 Promise，因此手动与语音竞争时只有第一方生效。`question:<n>` 是浏览器内递增展示 key，不能用作跨刷新业务 ID。部分带 plan-review intent 的问题会回退为 kind=question，语音排除必须同时检查 intent。
- 实现规则：语音模型判断整批回答完整后，先预填原生卡片并显式展示，再结算同一个 carrier；ASR definite、静音时长和转写事件均不得直接提交。已有手动草稿不覆盖，用户编辑、新的 ASR 文字、隐藏、卸载和挂断取消自动提交但保留输入；原始麦克风能量与重复字幕不是新回答。提问通知与答案提交分别去重，被打断不重新播报。审批留在原生页面。
- 语音协议规则：工具只暴露每题 id/text/skip；Client 将非空 text 统一编码为 `{ id, selected: [], custom: text }`。选项仍提供给模型理解“第一个”等指代，提交不再做文本精确匹配，不增加模拟点击、拼音或标点模糊匹配层。只在用户明确跳过时编码为空答案，保留通话、请求身份、整批完整性和文本边界校验。
- 话术规则：明确序号即可完成选择，复述后“对/就这个”可确认，不重复索取选项全名。参数错误属于系统问题，模型最多自行修正一次，再失败则说明无法提交；不得让用户靠重说修复接口，也不口播 pendingQuestion/null 等内部字段。这些是提示词约束，实际模型执行效果仍须真实语音验收。
- “填入但不提交”的可复现根因：Call 将本地音量超过阈值直接连到预填 AbortController；无任何新 ASR、只有声音能量波动时，原生卡片也会取消倒计时。历史回执共用一句暂停提示，无法据此区分噪声、编辑或卸载；取消原因必须逐项保留。原生 renderer 的 store.actions 与 selector hook 按 store 身份复用，本例不能误诊为每次渲染重建 actions。
- 恢复规则：语音必须有提交当前草稿的独立能力，直接读取挂载的原生 QuestionFlow 草稿并结算同一 carrier；不能要求重新口述或让“提交”进入等待中的主 Agent 队列。提交前仍需整批完整、当前 requestId、可见展示和用户明确意图；手动修正后的当前文本优先于旧语音内容。复用原生答案转换规则，空题不默认跳过。
- 音量与恢复回归：隔离原生卡片测试先证实仅注入音量会阻断提交；修正后，相同声音输入、重复 ASR 和已有背景能量均不阻断，新的文字会暂停。另验证“暂停 → 手动修正 → 语音提交”返回修正内容，重复工具包只结算一次，空草稿、半批答案和旧请求拒绝提交。
- 扩展与失败验证：精确版本哈希补丁在 PendingQuestion 上增加由原生组件挂载期提供的预填接口，不模拟输入事件或复制表单。可见性监听必须随单次预填作业清理；绑在会重复运行的 React effect 上，会在展示重渲染时提前移除监听。隐藏页面回归已暴露并修复此问题。
- 回归证据：`check-dsh-call-questions.mjs` 执行安装版问题监听器、真实 carrier 与原生 QuestionFlow，验证带句号的选项文本、简称、序号原话、模型展开后的选择与附带说明都通过自定义输入展示并原样提交；还覆盖手动编辑/提交、取消、旧 requestId、重复 FC、暂停修正、卸载恢复、隐藏页面和挂断；另测一次性提问、问题优先和函数回执。真人语义完整性、指代理解与实际浏览器视觉仍需单独验收。
- 官方来源：安装版 `dsh-user-questions` types/service、`dsh-client-ui-session` pendingInteractions、`dsh-client-ui-user-questions` 的 PendingQuestion、answerQuestion、QuestionFlow 和 draft-store。
- 零补丁后（2026-11-05，P6）：原生卡片的 `previewAnswer` 只在已删除的提问预览补丁里存在，官方卡片只有 `answer` 与 `submitDraft`。`dsh_answer_question` 在官方卡片上返回「这张提问卡片不支持语音填写」，不预填也不提交；伙伴的提问由伙伴聊天自己的卡片承载，语音作答尚未接入。

## KB-065：本地待机必须拥有独立于云端和页面的生命周期

唤醒样本、识别流恢复与原生待机采集的完整推导见[语音优化复盘](dsh-call-audio-lessons.md)。

- 适用版本：DSH `0.1.2-alpha.3`，Call `dsh-call/10`，macOS，sherpa-onnx-node `1.13.8`。
- 问题与根因：旧云端静默保留识别和会话，仍有成本与上游空闲超时；浏览器持有麦克风和租约又受页面冻结、卸载影响。安静提示不改变资源生命周期，也不保证模型不生成回答。
- 模式漏触发：真实转写已收到“先闭嘴”，但模型仅输出口头承诺或括号旁白，账本没有模式切换。新建和短多轮会话成功不能否定历史故障；退出意图开关的两种设置均能调用工具，不能归因于该开关。完整 ASR 明确命令由 Host 控制，明确继续对话的反向命令可以拒绝误发的聆听 FC；复杂句保留语义工具。两种入口共用代次围栏和同步阻断，不能从助手文本反推真实模式。含“假静默”历史的公开合成语音可复现否定句误调工具；回归须断言实际 Provider 关闭、持久 listening、客户端 cloudConnected=false、零确认音频及唤醒新建 Session。
- 当前规则：Host 持有原生采集/播放和离线关键词 Worker；待机不创建 Provider，命中关键词或手动恢复才建连。dsh_listen 立即阻断上行、播放、新任务和自动答案，正常关闭云端。云端失败回本地待机；完全关闭和 Host 卸载释放原生进程与 Worker。页面只持有问题卡片租约，刷新不结束本机通话；本机所有权不依赖页面租约。
- 状态诊断：2026-10-13 隔离模型实验仅检查持久记录的 `status=active`，误把 `attention=listening` 的本地待机视为正在通话，导致两次中断。`active` 描述生命周期，仍需结合 attention、切换状态与实际 Provider 判断通话。终止保护应明确针对何种资源活动；历史记录最终 attention 不能替代故障时刻的实时采样。实验加入六项状态检查后允许稳定待机，继续阻止正式通话、切换中和未知状态，剩余 185 条生成完成。业务代码与配置未因该实验修改。
- 默认启动竞争：自动请求会等待设置与 Main 就绪；期间手动停止若只清理当前 run，迟到请求仍可能重新创建采集。Host 以手动命令代次撤销旧请求，浏览器以启动代次拒绝迟到自动回执；成功或失败后本页面不由轮询重新启动。旧运行清理尚占用控制器时返回延后状态，避免误判成永久失败。`check-dsh-call-autolisten.mjs` 用真实控制器与模拟媒体/Provider 覆盖重复页面、延迟设置、延迟 Main、采集启动中关闭、权限失败、已有通话接管及刷新；默认本地聆听期间 Provider、云端连接与上行均为零。
- 隔离与上下文：逻辑通话和 Main 任务跨多次唤醒保留，每次切换递增运行代次并更换 Provider 身份，旧事件和 FC 不复活。恢复注入有界 Main 历史与暂未归档的语音记录；待机无背景转写，已受理任务继续但结果不主动唤醒或补播。卡片预览在切换时取消，重开页面必须重新绑定，单调快照拒绝旧轮询覆盖新状态。
- 原生音频格式：启用 AVAudioEngine voice processing 后，输入和输出节点需匹配格式，否则 e.start 返回 `-10875`；但不能直接沿用输入节点暴露的多通道格式。macOS `26.4` 实测内置麦克风配 Sound Pro 输出时，VoiceProcessingIO 暴露 `5 ch / 44100 Hz`，旧采集链路的 249 帧全部为零。保留硬件采样率，为输入 tap 与主混音器 → 输出节点共同协商单声道 Float32 后恢复稳定非零输入，再转换为上行 PCM16；帧数增长不证明采到了声音。
- 原生设备路由：VoiceProcessingIO 的 `CurrentDevice / Global / element 1` 为输入设备，element 0 为输出设备；普通 AUHAL 的输入选择则使用 element 0。两条路径都显式绑定精确 UID 或解析后的系统默认输入，并回读实际设备和采集格式；ready 不得仅回显请求值。失败启动释放引擎与 tap，失败切换重建旧设备并重新验证非零输入。
- 原生格式可用性：DJI USB 输入配蓝牙输出时，VoiceProcessingIO 启动前的 `input.inputFormat` 可为 0 ch / 0 Hz，而 `input.outputFormat` 已提供 4 ch / 48 kHz。旧硬件侧校验使默认、DJI 与内置麦克风都误报格式不可用。按实际采集输出端口协商单声道后，三种路由均启动并收到非零帧；硬件标称采样率须从实际设备单独回读，不能用引擎采集率代替。VoiceProcessingIO 允许硬件侧与客户端格式不同，参见 [Apple AVAudioSinkNode](https://developer.apple.com/documentation/avfaudio/avaudiosinknode)。设备存在和格式非零仍不能代替非零采样、设备身份、关麦恢复及重连检查。
- 其他应用音量（macOS 14+）：`enableAdvancedDucking=false` 不代表关闭压低，`.min` 仍会影响其他声音。待机要释放 VoiceProcessingIO，使用只含输入链的普通 AVAudioEngine 继续采集离线唤醒；对话/播放前再启用回声消除。连续对话用 `true + .max`，实际未静音播放队列用 `false + .max`，本地 `dataPlayedBack`/clear 后回到输入策略。保留中的静音播放队列只降到 `.min`，不能报告完整恢复；待机先 clear，因此没有这一延迟。不写系统或应用音量。回执同时核验 `voiceProcessing`、advanced、等级和实际模式；普通采集的等级为 0。实际响度须用不改变处理链的独立麦克风和独立播放源测量，桥内 mixer 或切换了处理链的输入 RMS 不构成证明。依据：[Apple WWDC23 10235](https://developer.apple.com/videos/play/wwdc2023/10235/)、本机原生回读和固定测试音对照。
- 双采集路径的设备契约：切换到普通采集时必须显式绑定解析后的系统默认输入，不能让 AVAudioEngine 继承 VPIO 的临时聚合设备。VPIO 启动前硬件 scope 可为零，应取 `outputFormat` 并协商单声道；普通 AUHAL 切换设备后 `outputFormat` 仍可能缓存旧的 44.1 kHz，实际 `inputFormat` 已为 48 kHz，须以硬件输入格式建立 tap。普通输入可为多声道，送给 Worker/上行的格式仍为 16 kHz mono PCM16、每帧 640 字节。普通待机不能创建输出链，否则仅输入设备会出现初始化失败。
- VPIO 切换的对象生命周期：`configureProcessing` 用 `guard let engine` 持有旧引擎，再调用销毁/重建，会让旧 VPIO 的实际释放晚于新 AUHAL 启动。USB 输入实测为开始两块采样后彻底停回调，`isRunning` 仍为真；去掉跨越重建的局部强引用后，每秒 50 帧连续恢复。引擎状态位不等于采样活性，模式切换回归须检查切换之后持续的新采样，不能只检查 ready 或旧累计帧数。
- 设备通知与恢复：VPIO 释放会给已运行的新引擎发送延迟配置通知；仅凭通知即恢复会清掉刚开始的播放。过滤已替换引擎，只在当前引擎停止或默认输入实际改变时报告设备变化，缺帧恢复仍保留。原生配置成功后清除旧标记，自动与主动重连共享一次启动；失败须释放重连槽位。真实默认输入、内置输入、播放队列和离线 Worker 消费分别验收。
- 应用播放与语音待机：2026-10-03 已移除专用媒体交接服务。应用操作不改变语音模式；通用待机确认及音频消费边界仍由 check-call-social.mjs 等检查覆盖。
- 唤醒词缺口与诊断：固定“嗨伊娃 / Hi Eva / Hey Eva”的音素词表不会理解人设或自动覆盖“伊万”“你好伊万”“伊万在吗”“Eva”“Hello Eva”。同批系统合成短句对照旧表命中 3/13、新表命中 13/13；这证明支持范围变化，不代表真人准确率。手动词表优先，其次从人设明确姓名声明提取，缺失或不支持时回退默认并提示；英文使用本地发音词典，中文转声母和带调韵母，原始名称需以 @ 标签编码并替换空格。词表 token 必须在进入 native addon 前校验；Worker 接受更新后才发布新名称，失败继续旧表，不重启麦克风或云端。
- 完整招呼的多音字陷阱（同 DSH/Call/sherpa 版本）：当前 pinyin-pro 将“嗨，伊万”的首字默认生成为 `h ēi`，只保留完整短句时丢失名称配置原来附带的英文 Hi 发音路径。真实模型用同一公开合成样本复现完整招呼漏识别、名称配置命中；Hi / 嗨 前缀明确覆盖 `h āi`、`h ēi` 和 `HH AY1` 后恢复命中，显示标签仍保留用户原短句。修复发音，不通过无限降低模型阈值或提高增益掩盖；`check-dsh-call-wake-config.mjs` 检查音素，`check-dsh-call-wake.mjs` 验证中英完整招呼。声学样本成功不能替代真人或所有麦克风场景验收。
- 唤醒声量与测试边界（同 DSH/Call/sherpa 版本）：关键词文件中的 `#0.35` 是逐词声学概率门槛，并非麦克风最低分贝；仅修改 `KeywordSpotter.keywordsThreshold` 无法替换显式逐词门槛。当前将模型门槛固定，声量只暴露 -80–0 dBFS 的最低输入阈值，不改写用于识别与首句上行的原始 PCM。依据 [sherpa 关键词文件契约](https://k2-fsa.github.io/sherpa/onnx/kws/index.html) 和实际解码回归；`check-dsh-call-wake-test.mjs` 验证 0 阈值拒绝、负阈值接受、电平窗口过期和原始缓存不变。测试命中不走正常 onWake，结束时须递增 Worker 代次，否则测试中的迟到命中会在结束后意外开启云端；停止、计时到期、关麦、页面解绑与模式变化均需挑战此边界。
- 文字设置下 KWS 与调试 ASR 的证据不同（同 DSH/Call/sherpa 版本，SenseVoice 2024-07-17 int8）：KWS 是受词表约束的发音匹配，没有可显示的整句中间转写。对照 ASR 必须独立标注，不能把它的字符串误报成 KWS 内部结果；同一公开 Hi Eva 样本已出现 KWS 命中、ASR 转错的反例。SenseVoice 自动语言模式将极短 Hi Eva/嗨伊娃 判为日语；指定中文模式能减少这种误判，但不是输出字符白名单，后续实测仍出现其他语言字符、中文同音字与英文拼写差异，须保留原始文字，不能以准确转写为录入前提。依据 [SenseVoice 模型与语言参数](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html) 及 `check-dsh-call-transcription.mjs`。测试文字只向当前页面所有者公开，离开即清空，迟到 ASR 回执不得重新写入新测试；模型缺失或转写失败不应影响独立运行的唤醒 Worker。
- 校准与资源退出（DSH 0.1.2-alpha.3、Node 26、sherpa-onnx-node 1.13.8、macOS）：真实九样本校准曾在报告结果后以 SIGABRT 退出，崩溃栈位于关键词流创建的 N-API 回调；关闭前排队的模式切换会创建新流，`Worker.terminate()` 与 native 调用重叠可中止整个 Host。当前普通唤醒与校准均放入独立进程，正常关闭先等待 native 调用返回后退出，超时只终止隔离的子进程；独立诊断线程通过消息在 native 调用返回后退出。`check-dsh-call-calibration.mjs --real` 同时检查结果与正常退出码；仅看打印的成功结果会漏掉此故障。校准进程与正常唤醒均须核验退出码，不能在采样通过后省略清理路径。
- 语音录入不能以文字命中为前提（同 DSH/Call 版本）：预填文本再验证三遍 KWS 会拒绝用户本就无法识别的发音；收集三遍 ASR 别名仍会漏掉下一次不同转写。当前 v3 保留每遍编码器发音特征，ASR 仅作参考名称，空转写可保存，运行时不查文本。三遍分别匹配，不去重或合并为一份；旧 v2 没有声学信息，必须重新录入，不能伪造迁移。每组三遍自动保存，原子存储失败回滚，取消保留已保存组；原始 PCM 不落盘。回归 `check-dsh-call-calibration.mjs --real` 使用未参与录入的语速样本、近音负例、六轮恢复聆听与 0 dBFS 过滤，并核验退出码。该模型不是声纹认证，VAD 分段仍要求说完停顿。
- 示例声音匹配的平均分陷阱（Zipformer 中英 3M、DTW）：整句平均余弦距离让“你好小猫 / 你好小明”的共同前缀稀释末尾差异，真实编码器合成负例曾被误接受。逐段对齐证实差异集中在结尾，当前改用四次方局部距离再取四次方根，固定样本已拒绝该负例；不能由此推断普遍准确率。`check-dsh-call-examples.mjs` 固化长共同前缀负例、时长与损坏特征边界，`--real` 另测语速、幅度和噪声。独立幅度归一化测试不证明 VAD 也能检测低声量；10 dB 白噪声下仍有漏检，合成样本与用户实际录入必须分别验收。Fbank 与 Kaldi 原生实现做数值对照，模型固定哈希后才使用硬编码状态形状，升级编码器须重做对照并更新特征版本。
- 本地推理依赖的遥测边界（Node 26、ONNX Runtime 1.30.0、macOS）：新增 ORT 后曾观察到原生遥测上传警告；[官方隐私说明](https://github.com/microsoft/onnxruntime/blob/main/docs/Privacy.md)要求 POSIX 环境在初始化前设置 `ORT_DISABLE_TELEMETRY=1`。Node Worker 内修改 JavaScript 的 `process.env` 不能作为 C 层已读取该变量的证明；当前唤醒和校准使用 fork 的启动环境传入，主进程直接提取时也在动态加载 ORT 前设置。验证应覆盖真实原生进程启动与退出，不能仅查 JS 配置字面量。 macOS 沙箱中出现 `:memory:.ses` 时，须先排查 ORT 遥测：默认存储目录不可写时会回退到 SQLite 内存存储，但遥测会话侧文件仍可能写到工作目录；[上游问题 #32476](https://github.com/microsoft/onnxruntime/issues/32476)记录了同名产物。本项目 ORT 1.30.0 的遗留文件创建时间与直接导入原生 ORT 的调试调用吻合，内容为时间戳和标识符；单独创建 Node SQLite 与工作台内存库未生成该文件。它不是 Assistant 长期记忆或业务数据库。已在隔离临时目录验证设置 `ORT_DISABLE_TELEMETRY=1` 后导入 ORT 不生成该文件。排查先核对原生加载前的进程环境，不为清除产物重新启用遥测。

- 再次唤醒漏识别（sherpa-onnx 1.13.8）：完整 NativeAudio → Worker → LocalVoice → CallController 流程使用同一公开短句，六轮“唤醒 → 对话 → 聆听”中第 1、3、5 轮命中，第 2、4、6 轮漏识别，失败时音频仍被消费。`KeywordSpotter.reset(stream)` 只初始化解码/编码状态，保留特征帧与消费游标；将它用于暂停后的新采样段会继承旧流。恢复聆听、模式变化或采样中断必须创建新 stream；连续采样中候选词结束保留 decoder reset。修正后同样六轮全部命中，`check-dsh-call-wake-cycles.mjs` 固化完整流程，并覆盖手动/Host 返回聆听；100 ms 建连失败后首句重试仍漏识别，第二句命中，测试保留实际重试次数，不能写成每句均成功。依据 [1.13.8 Reset 与 InitOnlineStream 源码](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/keyword-spotter-transducer-impl.h#L316-L324)。仅反复喂词或直接 detector reset 的测试遗漏实际模式切换时序，不能证明完整循环可用。
- 启动命中竞争：模型可能在 `calls/start` 尚未完成时已检测到关键词。旧 onWake 调用只接受 active 的 setAttention 会丢掉唤醒，留下首句缓存直到溢出；记录待处理命中并在 active 后继续切换。诊断须同时展示 Worker 消费帧数、命中词与时间、麦克风有效采样和云端状态；ready 仅证明模型装载，累计 sentFrames 在待机前已有上行时不归零。
- 声学回归陷阱：当前 macOS 的 say 在受限沙盒中可能成功退出但生成零采样 WAV。必须先断言采样率、非空时长和非零能量，再判断漏唤醒；使用许可后的本地公开合成音频。以真实 Worker 验证设置更新、拒绝非法 token 后旧表仍可用、关麦不触发、恢复后继续唤醒和关闭竞争；热更新不应反复重置未改变的解码器。短招呼的冷启动合成回归应提供待机静音前导；直接从第一个音素开始与先喂入一秒静音的命中结果可能不同。不把电平达标写成唤醒词识别成功。
- 唤醒时间戳陷阱：sherpa-onnx 1.13.8 在持续静音后重置 token timestamps，但 start_time 不跟随。不能把两者相加映射到整条采集流。为保留完整唤醒短句，以当前采集序号减去命中词 token 的相对跨度及 400 ms 解码余量；录音匹配使用当前本地语音段的实际采集序号。待机内存环形窗与首句缓存各最多 10 秒，命中后丢弃更早背景，只按实时节奏上传本次唤醒及后续输入，不落盘。`check-dsh-call-wake.mjs` 覆盖加速长静音后的采集序号边界，升级原生模型后须重验。
- 回归：`check-dsh-call-attention.mjs` 检查待机零 Provider、关闭优先、重新建连、断线恢复、迟到回调和挂断竞争；`check-dsh-call-local.mjs` 检查缓存上限、发送节奏、页面解绑后唤醒、租约过期和乱序快照；questions/delivery 保留自动提交取消与结果不补播。`check-dsh-call-wake.mjs` 用系统合成公开短句和加速 30 分钟静音样本检查误命中、继续唤醒及采集序号，不能代替墙钟后台测试或真人识别率。
- 原生硬件回归：`check-dsh-call-input-native.mjs BuiltInMicrophoneDevice` 已真实验证启动、默认与精确选择切换、关麦切换后恢复、无效设备回滚及连续两次重连；每次恢复均要求新收到的非零输入；普通待机保留实际硬件声道，对话使用 VPIO 单声道，向 Worker/上行统一转换，退出后释放采集进程。`check-dsh-call-playback-meter-native.mjs` 的播放、静音恢复与清空回归及完整 `npm run check` 通过。输入测试只在本机消费采样，不录音、不上传；输出测试在关麦时继续收到帧不能替代有效麦克风验收。
- 已证伪的旧方案：3.0 仅用提示词保持安静仍可能生成括号旁白；旧 RTC 的 AutoActive、AIVAD 等参数结论不能套用到 3.0，也不能用于声称无限待机。关键词检测没有引用/否定理解或声纹认证，媒体播放完整唤醒词也可能触发；系统睡眠期间不能监听。
- 来源：安装版 DSH 生命周期、Apple SDK AVAudioIONode 格式约束、真实 macOS 音频测试、[sherpa 1.13.8 KWS 实现](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/keyword-spotter-transducer-impl.h)、[3.0 接入必读](https://docs.volcengine.com/docs/6561/2549732?lang=zh)。

## KB-066：语音产品版本、凭证与实际事件格式必须分别核验

- 回声与轮次污染（DSH `0.1.2-alpha.3`、Call `dsh-call/10`、Seeduplex `1.2.6.1`）：实际 Main 持久记录已出现上一条助理播报作为用户转写，以及同一条用户最终转写同时包含播报回声和用户随后讲话；另有纯回声在退出时作为 `tail:` 中间稿补存。仅看气泡残留会漏掉真实输入污染；`tail:` 不能单独证明云端没有发送最终事件，非空最终转写也不证明函数调用已产生。诊断须关联同一输入的中间/最终事件、播放状态、函数调用和任务账本；文本相似不能作为删除整条混合指令的依据。现场记录本身不证明 AEC 时钟问题或所有漏指令的共同根因；声学处理与输入收尾分别修复，推导及分层验收见[语音优化复盘](dsh-call-audio-lessons.md#优化回声消除)。
- 本机回声处理核验：USB Wireless Mic Rx（48 kHz）与 Bluetooth Sound Pro（44.1 kHz）组合中，Apple VoiceProcessing 开启仍可完整转写固定音箱播报；仅关闭 AGC 未解决。不能把 `isVoiceProcessingEnabled` 当作 AEC 效果证明。当前用真实 mixer 渲染参考驱动 WebRTC AEC3，Apple 保留路由/ducking、旁路声音处理；不在普通播报中关麦或按文本相似度删除混合语句。固定硬件回归显著降低回录，冷启动/clear 后仍有短词残留。2026-09-16 用户确认当前使用下识别准确、不再误识别；这是实机反馈，不能扩展为全环境零回声或已量化的长期误识别率。
- AEC 接入陷阱：AVAudioConverter 输出可能跨输入回调缓冲；给每块输出重新标记输入回调时钟会制造重叠/间隙。更不能在采集时仅查找同一 hostTime 已到达的渲染参考：实际 tap 的顺序与批量交付不同，会漏掉大部分参考。保持两个重采样流连续，将每一帧渲染采样送入 AEC3 的 transfer queue，由其估计剩余延迟；采集帧按实际产出样本数推进时钟，真实源时间中断走设备重建。80/450/800 ms 延迟及重叠人声模拟分别验证消回声和保留插话；只检查输出能量下降会把误删人声当成功。
- 输入终止契约：空 `transcription.completed` 与 `transcription.failed` 都须释放当前输入等待及未定稿气泡；新 `started` 不继承前一中间稿。旧输入的完成、失败与函数调用不得释放新输入的等待；有 `question_id` 的调用必须按原输入归属，不能用 `lastInput` 覆盖。仅等待 completed 会在 failed 后阻塞上下文更新；非空文本校验之前必须先处理终止状态。回归覆盖旧终止迟到、失败后继续、新旧调用隔离与 40 次打断；无 `question_id` 的调用仍依赖上游当前输入语义，不能声称所有跨轮归属已可独立核验。
- 握手拒绝诊断（DSH `0.1.2-alpha.3`、Call `dsh-call/9`）：界面统一显示“连接失败，请检查服务权限和网络”时，须用当前配置捕获 WebSocket `unexpected-response` 的状态与脱敏错误体。实际只握手、不发送音频的验证返回 HTTP `403`、`45000030`、`[resource_id=volc.speech.dialog] requested resource not granted`，证明当前凭证请求该资源被拒绝；不能由此推断具体是账户未开通、授权被撤销还是换错凭证。该响应已越过网络连通边界，重启本地服务不能恢复云端授权。诊断不得输出 API Key。
- 适用版本：DSH `0.1.2-alpha.3`，Call `dsh-call/8`，Seeduplex 3.0 模型 `1.2.6.1`；2026-09-09 至 10 官方文档及真实服务验证。
- 旧链路来源：`volc.bigasr.sauc.duration` 是 ASR 1.0，`volc.seedasr.sauc.duration` 是 2.0；RTC 的 2.0 还要求 StreamMode=1/2，二遍需 enable_nonstream。`volc.service_type.10029` 是 TTS 1.0，2.0 要求 seed-tts-2.0 及匹配音色。只选 Seed 2.0 LLM 不会升级 ASR，路径 v3 也不是产品 3.0 证明。
- 新链路：3.0 使用独立全双工 WebSocket、模型标识 1.2.6.1 和 Function Calling。RTC S2S 参数表仅列 O2.0/SC2.0，不能把新模型标识塞入旧 API。
- 声纹边界：3.0 全双工公开接口未列声纹注册、匹配或目标说话人过滤参数，不能据此宣称底层模型绝无此能力，也不能把输出音色当作输入身份识别。RTC 的 [VoicePrint](https://www.volcengine.com/docs/6348/1807452?lang=zh)另提供目标说话人降噪与身份识别，[官方更新日志](https://www.volcengine.com/docs/6348/1544162?lang=zh)记录声纹校验后仅将匹配的 ASR 送入模型；该契约不自动适用于当前直连 3.0，与新模型的组合需另行核验。详见[能力边界](../../archive/dsh-call-capabilities.md#声纹能力边界)。
- 鉴权：语音 X-Api-Key、方舟 key、云 AK/SK 和 RTC App Key 不可互换。ListAPIKeys（speech_saas_prod、cn-beijing、2025-05-20）可用已有 AK/SK 查询有效语音 key，不创建或扩大凭证权限。已用查询所得有效 key 实际建立并关闭 3.0 会话、识别和合成音频，验证服务可用；通话侧只保留这一 key，主会话模型配置独立。
- 音色目录：3.0 接口的“音色列表”链接仍指向旧 S2S 锚点，但综合目录顶部已标注 TTS 2.0 / S2S-O2.0 / 全双工。uranus 预设可供 3.0 使用，音色名称的 2.0 不代表降级通话模型。目录混有资源不兼容的 ICL 音色：温婉珊珊返回 `resource ID is mismatched with speaker related resource`，傲娇女友则成功，不能仅按 ICL 前缀判断。设置只开放当前目录中经过逐一短句合成验证的 93 个普通预设，并保留原 Vivi；93 个新增项与原 Vivi 均返回实际音频。目录、Hub 下拉选项和 Host 校验共用 Call schema；搜索只过滤展示，不能改变已保存选择。真实设置页验证了无匹配时保持选择且保存仍禁用、Esc 取消、方向键选择、小何保存后 Host 读取对应 voice_type，以及恢复原音色后的刷新持久化。
- PCM 根因：输入是 16 kHz int16 little endian、20 ms/640 字节，输出 PCM 实测为 24 kHz float32 little endian。误用 int16 解码输出会产生失真并把播放时长翻倍，可能进一步触发错误的积压断线；按 float32 逐样本验证和实际播放恢复。正常合成可快于播放，不可只允许极短播放缓冲。
- 旧浏览器采集的设备根因（Call ≤9）：真实 Chrome 通话中，系统已选择 USB 麦克风，但 getUserMedia 未指定设备时仍选中内置麦克风；AudioContext=running、track=live、WebSocket 持续发帧，采样却全部为零。请求 deviceId='default' 仍落在同一内置设备，不能据此宣称跟随系统。通过 enumerateDevices 展示实际设备，使用用户选择的精确 deviceId 后立即恢复有效音量、ASR 和中英口述转写。规则：接通、帧数和声音能量是不同证据；保留通话内设备选择与能量诊断，旧版设备 ID 只在浏览器保存；Call 10 改为 Host 持久选择，本机设备信息仍不下发语音服务。切换失败保留旧流，关麦与挂断必须围住迟到的新流。回归执行实际 Worklet 代码并检查换设备、失败、恢复、全零输入和取消竞争；真实 DSH 页面另验换设备后转写与回复。
- 播放错误归因：`dsh-call/6` Client 的 onmessage 把 JSON 解析和 packet 分发放在同一个 catch 内。离线执行实际 BrowserAudio/VoiceClient 已证实，合法 float32 音频排队超过 30 秒也会被显示成“语音消息格式错误”，原始异常未保留；该提示不能证明云端 JSON 非法。`dsh-call/7` 区分解析与媒体异常，缓冲超限清空、取消当前回复并继续聆听，忽略该回复迟到音频，下一回复可播放；缓冲仍有有限上限。历史缺少原始异常时，不得据此反推某次断线的唯一原因。
- 渲染卡顿断线：`dsh-call/9` 真实 Chromium 中阻塞主线程 3 秒，Worklet 继续采集，恢复后旧帧集中发送，触发 Client 上行积压或 Host 帧速率保护；Host 原来只记录统一“音频连接已断开”。Worklet 帧携带采集时钟，恢复时丢弃超过 250 ms 的过期帧，维持实时上传；保留容量和速率保护，并把中继关闭原因同时交给 Client 和结束账本。同条件复测丢弃 137 个过期帧，连接 active、后续实时上传继续。此路径已复现，但不能把缺少原始关闭码的某次历史事件认定为唯一同因。
- 连续播放边界：回复 ID 用于围栏和归档，不代表用户要求打断。实际 Provider → Client → BrowserAudio 重放证明旧 Client 会在新 response_id 开始时清空尚未播放的上一段；应连续排队，只在 ASR、主动停止、静默、取消或挂断时清空，旧回复迟到音频仍拒绝。唱歌真实样本下发约 89 秒合法 float32 音频，Provider 转发长度一致；云端生成可显著快于播放，text.done 更不表示音频已经消费完。模型声称 MIDI/曲库受限不是根因证据，唱歌开关受理也不保证整首曲目可用。
- 播放完成与取消 ACK（DSH `0.1.2-alpha.3`、Call `dsh-call/9`，2026-09-11）：旧 Client 在 cloud audio.done 时立刻显示聆听，实际音频还在排队；对 canceled ACK 再次 clear 则能截掉取消后已经开始的新回复。按正在生成的回复集合与实际播放队列分别计数，只有两者均空才完成；clear 先撤销完成标记，再停止媒体，避免 onOutput 回调误完成。官方将 response.canceled 定义为客户端取消 ACK，因此主动取消即时生效，迟到 ACK 不再改变播放或通知调度状态。`check-duplex-config.mjs` 通过真实 Provider → Client → NativeAudio 重放（原 Call 9 使用 BrowserAudio）覆盖多段交叠、静音尾包、生成间隙、缺 question_id 的匹配 done、迟到 ACK 和静默恢复；真实 Chrome 另验证公共歌曲音频排队至 onended。
- 唱歌云端诊断（同版本）：隔离请求可出现 334 字回复、仅约 2.9 秒合法音频，原始与转发字节相同且无后续 ASR，说明这类停止发生在上游生成边界；同一音色后续请求又生成约 108 秒，Vivi 两次约 117/115 秒。2026-09-16 以当前娇喘女声 2.0 做四次合成点歌、随后持续送数字静音，两首歌均返回歌词但仅 0.98–2.88 秒 PCM，包含默认语速对照；同音色普通讲话为 10.61 秒，Vivi 同曲对照为 28.82/75.18 秒。七次原始与转发音频逐字节相同，输出开始后均无新 ASR、清空或取消；真实原生桥另完成 28.82 秒样本的全部 145 块播放。这支持已测音色组合的上游唱歌输出异常，不能外推为该音色永久不支持、Vivi 全曲稳定或所有历史断音的共同原因。普通试听受理不等于唱歌支持，text.done 和歌词长度不等于完整音频。供应商内部原因仍未确认；不通过关闭插话或扩大本地缓冲掩盖上游短音频。证据来自隔离公开合成点歌、逐字节对照及原生播放。
- 长通话清理缺口：实际 Provider 会过滤被打断回复的迟到 text.done，而旧 Client 的 playback-clear/canceled 未清理 texts 中的半截回复。隔离事件重放经过实际 Provider → Client，32 条残留后第 33 条新回复触发“回复数量异常”，同样误报为格式错误。`dsh-call/7` 在打断、模式变化和清空播放时一并清理未完成字幕，40 次真实事件形状重放保持 active 且无残留；不移除容量限制，也不将此路径等同于所有历史断线。
- Host 错误分类：`dsh-call/8` 同样拆开 Provider 的 JSON 解析与事件处理；合法 JSON 中的错误工具结构会返回事件类别和真实处理错误，非法 JSON 单独分类。浏览器播放超限记录当前积压秒数和上限，不打印整包音频或私有内容。不能只修 Client catch 而保留上游统一「格式错误」入口。
- 事件差异：ASR delta 实测是同一 item 的完整替换文本；回复文本 delta 才是增量。音频 delta 有时只有 type/delta/event_id，必须继承最近 audio.started 的 response_id/question_id，再做代次及打断围栏。FC done 的 items 具有 call_id/name/arguments，但实测没有问题 ID；不能依赖不存在的字段，工具结果要按批次聚合。
- 动态切换根因：真实连续背景语音中直接 session.update 可无 ACK；response.cancel 在没有活动回复时也可无 ACK。增加必填字段或仅调整 cancel/update 顺序均未修复。按输入 started/completed 跟踪话轮，主动模式切换必要时强制 commit 并等 ASR 定稿后更新，后台快照只等自然定稿且可被取消；取消回复只发事件、不以缺失回执判失败。真实连续音频四次往返切换通过，空闲四次切换也通过；麦克风始终采集，强制判停只用于主动控制。
- 更新与保活：session.updated ACK 无可靠请求标识，已发出的更新须收完 ACK 后才能串行发送下一次；调用方取消不能提前释放槽位。关麦停帧时发送 input_audio_mute，恢复先发 unmute 再发音频，否则可能超时或次序错误。音频代理的来源校验和所有权校验分别验证，Origin 正确不等于拥有通话。
- 长期待机契约（2026-09-12 文档核验，同 DSH/Seeduplex 版本）：[接入必读](https://docs.volcengine.com/docs/6561/2549732?lang=zh) 将 `45000003 / Abnormal silence audio` 定义为超过 10 分钟无交互后释放连接；上行音频保活或静音事件不等于无限会话，公开参数未列取消该限制的开关。文档允许用返回的 `session.id` 接续，默认保留最近 20 轮问答，未在该说明中承诺无限保存时间。排查必须对照实际结束原因，不能把所有长聆听断线归为这一错误。
- 待机计量边界（同日核验）：[语音计费说明](https://docs.volcengine.com/docs/6561/1359370?lang=zh) 按音频、文本、上下文和缓存等 token 计费，非单按 WebSocket 在线时长。通用实时语音刊例列输入音频 80 元/百万 token、约 6.25 token/秒；该页未单列全双工 3.0 的纯静音扣除规则，不能据此推算确定的静默账单或宣称不播音就无费用。实际额度、模型计量及价格须以账号账单为准。本地关键词检测与当前云端语义聆听是不同能力；仅前者在不上传音频、不调用云端时不产生待机语音推理用量。相关设计边界见 [Call 长期待机](../../archive/dsh-call.md#长期待机设计边界)。
- 结果播报：speech_text_buffer.commit/replacement 是指定文本合成，不是 ExternalTextToLLM。实测空闲会话的 replacement.append/commit 未播出独立通知，speech_text_buffer.commit 立即产生 chat_tts_text 音频；背景通知须使用后者。主会话基于完整执行结果产出第一段短摘要后合成，不能截断报告前文当作模型总结；上下文注入也不能假定触发回答。任务查询仍从账本取完整事实。
- 独立试听：同一 3.0 模型可用空 tools、无 dialog_context 的最小 session.create，随后 input_audio_mute.commit 与固定短句 speech_text_buffer.commit 合成音频，无需构造通话或主 Agent。实测 Vivi、小何、英文 Tim 返回完整样音；浏览器另验证 native audio 的 paused=false、currentTime 前进及正常时长，而非仅检查生成状态。跨音色试听前后已保存参数和 Call 账本哈希保持不变。
- 试听取消契约：HTTP 响应断开须传播到云端连接，切换请求期间即使旧请求仍在读取配置，也必须结算旧 HTTP 响应；客户端必须用请求身份拒绝迟到的 fetch、play Promise 和 ended 回调。check-voice-preview 用真实本机 HTTP 验证同源围栏、错误恢复、替换、断连与卸载，另以不遵守 AbortSignal 的响应挑战播放围栏和有限缓存；真实设置页验证快速连点后停止及播放中关闭窗口。
- 扩展配置的类型差异：全双工表格将部分字段标为 string，但官方 Web Demo 和真实服务确认 `extension.dialog.extra`、`location`、`extension.tts.extra.aigc_metadata` 使用对象；`extension.asr.extra.context` 才是 JSON 字符串。不可把表格中的类型错误直接扩散到通用 JSON 覆盖。内置搜索使用独立融合信息搜索 Key，不能复用语音 Key；启用前校验凭据，关闭时不下发搜索 Key。
- 上下文运行时契约：真实服务验证 create/retrieve/delete 返回带 ID 的 items；update 不依赖未稳定文档化的 ACK，发送后 retrieve 并比较同 ID 文本。create 的回执可能与普通工具回执使用同一事件类别，必须匹配角色和文本，查询/删除匹配目标 ID；只等待事件名会误报成功。预置问答成对注入，恢复语音 Session ID 时不再重复注入 Main 历史。该 ID 与 Main 会话 ID 不同。
- 配置验收边界：公开样本会话成功接受音乐、响度、退出意图、方言、括号过滤、水印参数并输出有效 PCM；这只证明服务受理与指定文本合成，不证明唱歌质量、所有音色组合或水印提取。真实设置页验证无效上下文、缺少搜索 Key、不兼容方言均在写入前拦截。详见[能力配置说明](../../archive/dsh-call-capabilities.md)。
- 回归：check-dsh-call-audio 用真实本机 WebSocket 挑战跨源、错误/重复所有者、非法长度和速率洪泛，另验证 float32、晚到权限、unmute 次序和 ACK 取消竞争。真实浏览器及云端验证与这些隔离回归分层进行。
- 来源：[当前 ASR](https://docs.volcengine.com/docs/6561/2630027?lang=zh)、[RTC 参数](https://docs.volcengine.com/docs/6348/2123348?lang=zh)、[全双工协议](https://docs.volcengine.com/docs/6561/2549778?lang=zh)、[API Key 查询](https://docs.volcengine.com/docs/6561/1801323?lang=zh) 及受控音频实测。正式通话 API 已用合成语音触发主会话 Bash/date，精确任务完成后短摘要音频返回并清理；英文 Eva/API 合成样本的最终识别正确，二遍修正了中间字母。准确率仍须同批真人语音对照，不由产品代数推断。

## KB-067：语音任务转达不等于直接人类输入，停止请求不等于取消操作

- 适用版本：DSH `0.1.2-alpha.3`。缺口在 Call `dsh-call/6` 诊断；`dsh-call/8` 补齐指定取消、任务列表和明确语音写入授权；`dsh-call/10` 修正参数错误断线并加入范围取消。
- 授权边界：Call 将明确语音任务送入主会话时使用 plugin/relay 身份；工作台的直接写入检查只认可当前根 Agent 轮次内的 user 来源。实际写入被拒绝，离线调用真实 taskMessage 与 hasDirectHumanInput 也证实同样内容的语音转达不通过、直接用户来源通过。因此“必须打字”来自跨插件身份契约，不能归因于语音服务能力或推断为有意的全局安全设计。
- 修复约束：保留被动字幕、背景通知与真正新任务的信任区别；需要可核验的当前人类意图和操作范围，不能把所有 Call 消息标为 user，也不能取消工作台的准入检查。直接任务授权与原生审批仍是两条边界。
- 写入契约：`dsh_todo_write` 专门承载直接写入意图，MainBridge 将权限与持久 task、inputMessageId、resetSeq 绑定。工作台通过可卸载的 Cordis `callTaskAuthority` 服务核验当前根 Agent 轮次内的精确消息和 claim，保留原生审批规则。已受理任务可在正常挂断后继续；历史、被动字幕、篡改正文、其他来源、已取消任务及卸载后的服务均不授权。不依赖跨插件源码 import 或把 relay 冒充 user。
- 健康记录扩展（2026-09-24）：同一已核验的当前语音任务可通过 `canWriteUserTask` 授权健康插件写入；它复用 task、消息正文、运行轮次及取消/重置校验，不要求待办专用的 `todoWrite` 标记。健康工具仍要求当前根 Assistant 执行和当前人类意图；`canWriteTodo` 的专用边界保持不变。隔离回归覆盖有效转达、伪造来源与旧轮次拒绝，真实语音到健康数据的完整回读须另验。
- 已证伪的可选标记方案：真实 Seeduplex 合成语音输入已明确说“记到待办里”，模型调用通用请求却遗漏可选写入布尔标记。仅暴露参数描述不能保证写入链路可用，因此改为专用写入函数，权限由 Host 根据函数名登记，不让模型补填隐藏授权位。
- 语音选择验证：隔离 Seeduplex 会话使用公开合成输入，依次正确调用 dsh_task_list、dsh_cancel_task、dsh_todo_write；取消使用列表回执中的精确目标 ID。云端只接收公开测试问答，工具回执为隔离数据；实际取消和写入另由本机原生方法及工作台数据库测试验证，不把两类测试合称为完整生产端到端验收。
- 停止边界：官方 Agent.followup/steer 只投递输入；Agent.cancel 才中止活动。真实停止追问先进入 next-turn、再被转入 next-step，正在运行的 Bash 仍等到自身超时才退出，随后模型才读取停止意图。Inbox 中 outcome=canceled 的移除也可能只是消息转入另一队列，不能据此认定任务已被中止。
- 控制约束：取消入口须校验目标任务、当前主会话及实际执行轮次。官方 cancel 默认连待办输入一起清空；keepInbox 仅保留未启动输入，仍会中止整个当前活动，没有仅中止某个步骤而继续同一轮次的公开操作。多个任务共享一个 turn 时，必须明确受影响范围，不得宣称只取消某一独立任务；独立后台 job 另查其所有权和生命周期。
- 当前取消实现：活动列表从原生 Inbox/turn 投影，覆盖当前 Main 中文本及跨通话提交的任务；排队项按输入 ID remove，活动项按稳定目标核验后同步调用 cancel，保留其他排队项。共享 turn 返回相关任务并等待用户明确确认；旧目标不存在时不回退到“取消当前”。回执仅称已发送信号，turn/end aborted 后标为 canceled，取消任务不再自动播一次完成通知。
- 参数错误断线（2026-09-12）：真实主会话中“先取消一下任务”先获得一个运行项和一个排队项，随后通话结束记录明确为“取消任务参数错误”，没有取消工具回执。`parseTool` 拒绝参数后异常穿过 calls/events；Client 将同一批次重试三次后挂断。原始失败参数未留存，不能断言具体是多余字段、null 还是布尔类型错误。后来的原生停止事件移除队列并结束 turn，不是语音取消成功的证据。
- 错误分层与重试：有效工具身份下的参数错误应作为 `invalid` 工具回执，让模型更正；不能升级为连接故障。取消动作前持久占用调用 ID，动作或最终回执写入失败均不得重放 scope=queued/all 到新的任务集合；保留整次通话的回执身份。失败注入覆盖 flush 失败、回执落盘失败、重复调用与后来入队项；未知结果通过列表恢复。
- 范围与结算：running 作用于当前轮次，queued 覆盖两个原生待执行队列的所有页，all 合并两者；指定项仍保留共享轮次确认。原生页面停止产生的用户 aborted 及 canceled 输入也应抑制自动失败通知，不依赖必须存在 Call 自己的 cancelRequestedAt。
- 语音回归（Call/10）：`check-call-task-controls.mjs --live-voice` 通过本机公开合成语音、真实 Seeduplex ASR/函数选择、VoiceClient 批次、CallController、CallDelivery 与真实 Session/Inbox 验证 queued/running/all 三种范围，均选对工具参数并保持通话 active。任务和账本为隔离测试数据，未运行用户 Main 模型；真实麦克风、页面连接与主会话端到端仍须分别验收。
- 状态证据：turn/end completed 表示 Agent 轮次正常结束，不证明工作台写入成功，也不证明被停止的原目标完成。此次真实失败写入及放弃排查均被账本标为 completed；展示和口播应区分执行轮次结束、业务结果以及取消状态。
- 补充授权回归（2026-10-02）：同一次 Desktop 通话中首个待办写入成功，后两次追加均以通用请求且无关联任务提交，持久任务因此为 `todoWrite=false`。默认路由要求所有补充用通用工具，与目的地规则冲突；不能通过放宽工作台准入修复。写入补充继续选择专用工具，并关联精确、未被替代的原任务；accepted 回执与事实快照都带经过桥接验证的 `todoWrite`，避免模型猜目的地。真实合成语音的两轮创建/受理/结果/追加检查通过，第二轮沿用专用工具与回执 taskId；单轮查询及个人记忆没有写入授权。仅注入一个没有实际受理对话的冷快照曾出现编造 taskId；schema enum 和 ACK 都不能单独证明真实模型会正确关联，仍须按连续交互验证并保留服务端的旧任务、伪造、取消及重置拒绝。该检查未操作用户 Main 或实际业务数据库。
- 验收入口：`check-call-task-controls.mjs` 执行真实 Session/Inbox、从安装版提取的原生 cancel 方法、AbortSignal 与实际测试子进程，证实取消信号使执行退出且其他排队项保留。真实工作台领域工具和隔离数据库验证授权写入与伪造、历史、卸载拒绝；函数路由验证列表不建任务、重复取消不重复执行和更改同 ID 参数被拒绝。该隔离测试未启动完整 Main 模型，也不修改用户待办；真人语义及端到端体验须另外验证。

## KB-068：社交平台扫码授权不包含未开放的个人收藏能力

- 适用范围：工作台渠道接入设计；外部平台公开文档核验于 2026-09-11，与 DSH 运行时版本无关。本次为文档及源码核验，未实测个人账号同步。
- 易混淆点：账号登录成功、获得 access_token、查询作者作品或获赞数，都不能证明能够读取用户收藏的其他作者内容；网页 Cookie 也不是开放平台授予的只读收藏权限。
- 已验证契约：抖音扫码授权须匹配应用及用户获准 scope，其当前 OpenAPI 目录未找到个人收藏夹／喜欢列表；小红书账号平台已提供 Web 设备扫码，但当前只开放 basic_info，规划中的 read_notes 指用户发布的笔记；B站公开文档将未列出的数据能力引向商务咨询。目录未列出只能说明没有本次可核验的公开契约，不能扩大为平台内部绝无能力。
- 规则：渠道立项分别核验身份授权、收藏夹枚举、成员分页与内容展示。第三方工具只能作为其实现方式的证据，不能替代官方开放范围或当前账号实测；文档站“收藏”按钮和视频收藏数不得作为收藏读取接口证据。
- 验收边界：需用所选账号证明分类身份、跨页完整性、重复导入、会话失效和取消收藏行为；页面读取失败不能当作空集合覆盖本地记录。现有连接器与验收范围见 [工作台](../../features/content.md#本机社交收藏实验)。
- 来源：[抖音授权码](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/account-permission/douyin-get-permission-code)、[抖音 API 目录](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/list)、[小红书 Scope](https://openaccount.xiaohongshu.com/docs/scope)、[小红书扫码 API](https://openaccount.xiaohongshu.com/docs/api-reference)、[B站未列能力说明](https://open.bilibili.com/doc/4/c381daac-4b6d-9ed3-3604-19a78d358eec)。

## KB-069：米家设备控制、音箱文字桥接与实时音频必须分别验收

- 本机环境恢复（DSH `0.1.2-alpha.3`、UTM `4.7.5`）：`UTM.app/Contents/MacOS/utmctl list --hide` 返回 UUID、状态及名称，`start --hide UUID` 支持启动停止的 VM 或恢复挂起 VM；运行态实读为 `started`。UTM CLI 通过原生应用控制工作，沙箱内运行可能直接中止，独立工具成功不能代替实际 DSH Host 的自动化权限验收。只匹配唯一 HA 名称或用户配置 UUID，默认 HA 域名以外的局域网地址必须显式绑定本机 VM；公网 HA 不触发本机启动。依据：本机 `utmctl --help` / 子命令帮助与实际 Host 回执。
- 冷启动的完成条件：先检查 HA API，只有网络不可达才进入启动流程；401/403、HTTP 错误、无效响应、灯具 unavailable 分别诊断，不能归为“UTM 未开”。真实主会话从 HA VM `stopped` 发起 `home_lights` 后自动启动并读回状态，复用原访问令牌；随后 `home_setup status` 回报 HA、授权及 Xiaomi Home 已加载，`home_set_light` 完成亮度调整并恢复原始值，两次均 `confirmed`。这证明文字 Main → Host → UTM → HA → 灯具链路，不代替麦克风端到端或全新安装/扫码授权验收。
- 启动恢复发生在设备写请求之前，绑定原工具取消与插件生命周期；取消时只停止等待，不关闭已启动的 VM，不补发原控灯请求。运行中的 VM 不强制重启；设备写请求发出后的未知结果仍只允许状态查询，不能进入启动重发逻辑。回归：`scripts/check-home-environment.mjs` 与 `scripts/check-home.mjs`；覆盖多候选、远端隔离、无效授权、取消/卸载、配置变更及恢复后的单次写入。固定安装与授权入口由 `home_setup` 和包内 `SETUP.md` 提供，打开页面与用户完成授权分别验收。

- 适用范围：DSH `0.1.2-alpha.3` 外部能力与家庭语音渠道设计；核验于 2026-09-11。已完成 macOS UTM 中 HAOS 18.2、Core 2026.9.1 与 Xiaomi Home v0.4.7 的安装、小米官方 OAuth、指定家庭设备导入，以及 Sound Pro 文字指令控制挂灯的实机联调。`@dsh-plugins/dsh-home` 已通过本地 HTTP 集成测试、真实 Host 加载、设置保存、禁用/重新启用、独立 HA 访问令牌鉴权，以及 DSH 主会话模型经工具控制挂灯的端到端验证；实际麦克风输入控灯和离线控制仍分别待验收。
- 易混淆点：Web 展示不限制本机 Host 的工具能力；能够控制小爱播放不代表可以读取其麦克风；获取云端识别文字不代表获得可直接接入 Call 的实时音频。
- 工具契约：安装版 `dsh-mcp-client` 支持 stdio、Streamable HTTP 和自定义请求 headers，只桥接 tools，不桥接 resources/prompts。Home Assistant MCP Server 的 `/api/mcp` 支持 Streamable HTTP 和令牌鉴权，默认 Assist 能力受暴露实体列表约束。因此二者存在文档层面的对接路径；不能只依赖 MCP resource 向当前 DSH 提供家庭状态，也不能把 DSH 的 MCP 客户端当作音箱提交任务的服务端。
- 米家控制边界：小米官方 Xiaomi Home 集成支持云端控制；完整本地路径依赖兼容的中枢网关及固件。独立 Xiaomi LAN control 只覆盖同网段 IP 设备，官方提示可能异常并不建议使用。设备发现成功不能外推为全部属性、动作及离线能力均受支持。
- 中枢与 Mesh：普通蓝牙 Mesh 网关功能不能证明设备实现 Xiaomi Home 本地模式所需的消息 broker；须核对中枢型号及固件。官方 Wiki 还说明部分旧设备只能向云端报告属性，即使集成已连接本地中枢，也不能推断断网后全部状态可用。Wiki 型号表标注截至 2025-11，不视为后续新机型的完整清单。
- 小爱工具：官方 Wiki 以 `xiaomi.wifispeaker.l05b` 为例，分别定义 Play Text 和 Execute Text Directive；后者接受文字及 Silent Execution 布尔值，可静默执行文字指令，无需声学唤醒。带参 MIoT action 在该集成中映射为 Notify 实体，参数须遵循具体设备 schema。播报文字不能替代执行指令，静默执行也不能证明命令已完成；目标型号及实际动作仍需验证，不能假设默认 Assist MCP 自动暴露所有 Notify 动作。
- Sound Pro 规格：公开 MIoT 目录列出 `xiaomi.wifispeaker.l17a` 的 released v1/v2；本次直接读取两个版本的原始实例，均确认 service 7 的 action 3 为 Play Text，输入属性 `[1]`；action 4 为 Execute Text Directive，输入属性 `[1,2]`，依次为 string 文字和 bool 静默开关。二者不是其他机型示例中的 service 5。规格定义不证明用户设备当前固件、账号权限及执行结果；不得据此报告已完成设备联调。
- 实机调用契约：Sound Pro `xiaomi.wifispeaker.l17a` 固件 1.98.3 在 Xiaomi Home 中暴露“智能音箱 执行文本指令”Notify 实体，对应 service 7 / action 4。通过 HA 动作工具调用 `notify.send_message`，`target.entity_id` 使用导入的实际实体，`data.message` 为 JSON 数组字符串，例如 `'["打开目标设备名", true]'`；第二个参数是布尔值，不能写成字符串。首次验证以该入口依次关闭、打开 `xiaomi.light.bar2` 固件 1.1.3 的挂灯，灯光实体回报关闭后恢复开启及原 46% 亮度，用户同时确认实物先灭后亮。该证据覆盖音箱文字桥接，不等于直接调用 `light.turn_on`、外部 Agent API 或音箱麦克风接入已验证。
- 授权入口：电脑与音箱的蓝牙音频配对不能替代 MIoT 授权。使用官方 Xiaomi Home 集成时，在 Home Assistant 添加集成、登录绑定音箱的小米账号、匹配米家地区并选择家庭及设备，再按导入的设备 schema 调用对应 Action。已有设备不因新增集成而要求重新蓝牙配对；调用凭据保留在 Host/集成服务，不能放进模型上下文或 Web Client。
- Agent 凭据边界：HA 页面内动作工具复用用户的浏览器登录，并不自动给 DSH Host 提供可用的 API 身份。外部 Host 的 HA 鉴权须单独配置和验证；不要用已登录网页或小米 OAuth 成功替代这一验收。家庭控制插件将 HA 令牌声明为 Hub 的 `secret` 字段，工具输出仅投影灯具状态；待凭据授权期间仍可完成代码、故障测试和真实插件生命周期验证。
- DSH 实机验收：在 HA「用户资料 → 安全 → 长期访问令牌」创建插件专用凭据，在 DSH「设置 → Super DSH → 家庭控制」保存。通过主会话分别提交“关灯”“开灯”，模型实际调用 `home_set_light` 的 `off`/`on`，两次工具回执均为 `confirmed`，前后状态形成开→关→开，并恢复原亮度。首次验证覆盖 Host REST 身份、默认灯解析、音箱指令与目标状态回读。标准接口升级后，重启 DSH 并以主会话自然语言再次实测“最黄 + 20%”，实际调用 `home_set_light` 的 `warmest` 与 20，HA 确认 2700K、20%；随后自然语言“最暗 + 最冷白”映射到 `min`、`coolest` 并确认 3/255、6500K，最后恢复测试前开启状态、50% 与 6500K。长对话仍可能沿用“只支持开关”的旧结论，必须通过当前 `home_lights` 回执更新能力认知；只重启 Host 不会清除对话中的旧说法。文字进入主会话不能替代麦克风 → 实时语音函数 → 主会话入口的单独验收。
- 灯光能力发现：`xiaomi.light.bar2` 的 HA 实体实读为 `supported_color_modes: ["color_temp"]`、2700–6500 K，并暴露电脑、温馨、休闲、办公等 `effect_list` 选项。不能因状态同时包含 `rgb_color` 就判断支持 RGB 控制；参数准入应依据声明的颜色模式、色温上下界和效果选项。HA `light.turn_on` 统一承载亮度、色温和效果，设备协议转换由 Xiaomi Home 集成完成；家庭控制插件已改用标准灯光服务并实测亮度、色温极值、相对调整和电脑/温馨模式，HA 回读后恢复原设置。不能只检查开关：灯已经开启时仍须发送改变的参数，回执须逐项匹配请求目标。Kelvin 下最暖对应最小值、最冷对应最大值；最低开启亮度与 0（关闭）必须区分。该挂灯实测发送 `brightness: 1` 后未获目标回报（回读保持原值），`brightness_pct: 1` 则成功回报 3/255；不能把标准接口的最小整数当作所有集成的可用物理下限。工具统一使用整数百分比，`min` 定义为最低开启档 1%，不做自动探测重发。依据：[LightEntity 契约](https://developers.home-assistant.io/docs/core/entity/light/)、[light.turn_on](https://www.home-assistant.io/actions/light.turn_on/)，以及 Xiaomi Home v0.4.7 `light.py`。

- 空调伴侣新增与身份：Xiaomi Home v0.4.7 的已授权集成不会因米家新增设备就必然生成 HA 实体；本次通过集成选项 `update_devices` 更新原家庭，保存前核对新增 2、移除 0，随后导入两台 `lumi.acpartner.mcn02`。二者在 HA 都显示“空调 空调”，必须用米家设备选择页的房间与设备身份建立客厅/卧室映射，不能凭显示名或列表顺序猜目标。既有 HA 令牌可直接使用，不需要重新授权。回归同时验证旧灯具配置与仅空调配置、精确别名和默认设备，以及实体 ID 与别名的交叉重名拒绝。核验于 2026-09-14。
- 空调启停与回报边界：两台伴侣实际导入 `climate`，声明 `supported_features=425`，包含 `TURN_ON=256`、`TURN_OFF=128`。使用标准 `climate.turn_on` / `turn_off` 写空调开关；插座通断不能替代空调启停。HA 的 `hvac_mode` 是实体状态，`cool` / `heat` / `fan_only` 等均为开启，`hvac_action=idle` 只描述暂时没有制冷/制热动作。原 Main 的查询与两台启停测试均实际调用专用工具，四次控制返回 `confirmed`，最后两台均回报关闭；开启后的首个回报曾显示客厅 20、卧室 27，卧室约半秒后的后续属性回报刷新为 26。插件未发送温度或模式参数，但不能因此保证其他属性不变，也不能把首个开关回报当成所有属性已稳定的原子快照。回执只证明 HA 集成状态，不是空调收到了红外或压缩机运行的独立物理证据。依据：[ClimateEntity 契约](https://developers.home-assistant.io/docs/core/entity/climate/)、Xiaomi Home v0.4.7 的 `FeatureOnOff` / `AirConditioner`、真实 HA 实体与原 Main 工具回执。`check-home-climate.mjs` 覆盖未知模式拒绝、不同房间隔离、默认目标、与灯具共享写锁、派发后取消、无回报不重发及失败恢复。
- 空调组合服务与回报顺序（2026-09-14，DSH `0.1.2-alpha.3`、Xiaomi Home `v0.4.7`、HA `2026.9.1`）：Xiaomi `FeatureTargetTemperature.async_set_temperature` 只处理温度，不处理同一请求附带的 `hvac_mode`，因此不能由 HA 服务通用 schema 推断该集成会同时设置模式。使用独立 `set_hvac_mode` 后再调温、风速、扫风；每一步核对累计目标，检测后续 MIoT 属性回报是否覆盖已设参数。组合操作并非原子事务，失败或取消后必须停止尚未发送的服务，按实际最后回报返回未确认，不自动回滚或重放。HTTP 回归构造“只回报模式、温度不更新”“瞬时匹配随后回退”“风速回报覆盖先前温度”“第二服务失败”“首步派发后取消”，验证均不继续后续写入。实机仅切换送风/除湿/自动模式时也观察到设定温度或风速随后变化，因此恢复测试必须明确写回原参数，再单独关机，不能只恢复模式。原 Main 的客厅九次控制全部确认，覆盖五种模式、四档风速、两种扫风、绝对/相对调温及恢复；禁用/启用与页面刷新后查询正常，卧室仅只读核验。依据：[Xiaomi climate 实现](https://github.com/XiaoMi/ha_xiaomi_home/blob/v0.4.7/custom_components/xiaomi_home/climate.py)、[HA climate 服务](https://www.home-assistant.io/integrations/climate/)。
- 空调温度单位：HA `ClimateEntity.capability_attributes` 与 `state_attributes` 会将上下限与温度换算成 HA 系统单位；实体 attributes 不包含系统单位，须读取 `/api/config` 的 `unit_system.temperature`，不能默认为摄氏度。`target_temp_step` 仍取集成原始值，不能把它当作已转换的华氏步长。当前小米设备在摄氏系统下声明 16–30、步长 1；未知单位或缺少上下限时拒绝调温。依据：[HA 2026.9.1 climate 实现](https://github.com/home-assistant/core/blob/2026.9.1/homeassistant/components/climate/__init__.py)，回归覆盖缺失单位、华氏显示、范围与相对调整。
- 工具执行边界：DSH `dsh-tools` 的 `timeoutMs` 只声明预算，由 timeout-policy 包装层实施；外部设备工具自身仍需将调用取消、插件卸载和请求截止时间传入 HTTP 请求。HTTP 发送后的取消不能证明硬件未执行，测试必须覆盖“请求取消后设备迟到改变状态”，返回未确认并允许只读查询，不能自动重发。验收脚本见 `scripts/check-home.mjs`；官方依据为安装版 `dsh-tools/README.zh.md` 与 `lib/types/index.d.ts`。
- OAuth 回调：Xiaomi Home `v0.4.7` 的授权服务固定使用 `http://homeassistant.local:8123`，授权前须从用户实际操作的浏览器验证该地址可达。虚拟机能出网或通过 IP 打开 HA，不足以证明回调可达。官方给出的自定义地址处理方式是在授权后的回调 URL 中替换来源地址并保留路径与查询参数，不修改集成的 OAuth 客户端或绕过授权；回调中的授权码不得进入日志或模型上下文。依据：[官方 OAuth 回调说明](https://github.com/XiaoMi/ha_xiaomi_home/wiki/OAuth-2.0-login-when-Home-Assistant-URL-is-not-homeassistant.local:8123)。
- 默认端口：HAOS 从 Core 2026.8 起新安装默认使用 80。此次首次配置阶段 8123 曾返回 307 并保留路径和查询参数；完成本地账号设置后，实际小米回调访问 8123 被拒绝，而 80 正常。按官方方法只替换回调来源地址后，真实 OAuth 和家庭读取成功。因此首次配置期间的连通性不能证明后续回调持续可用；授权前应重新核验。可在 HA 的“设置 > 系统 > 网络”中配置 HTTP 端口，但本次沿用默认端口，没有修改 OAuth 客户端。依据：[HTTP 官方配置](https://www.home-assistant.io/integrations/http/)。
- 向导生命周期：修正 OAuth 回调时保留原 Xiaomi Home 配置向导，使用另一页面完成回调并等待原向导进入家庭选择。“认证成功”页只证明回调被接收，不代表集成已创建。关闭原向导后重新添加同一账号，可能被仍在运行的旧流程以 `already_in_progress` 拒绝；本次重启 HA 清除未完成流程、重新完成同一授权后成功导入。不要以重复授权代替处理遗留流程，也不要把回调页成功当成导入完成。
- 安装故障边界：此次 Core 镜像中的 `/init`、`brotli.py` 曾为空文件；仅删除镜像标签并重新拉取仍复用异常缓存，回收未使用的镜像缓存后重新拉取同一版本，文件长度和核心 Python 入口导入恢复正常，随后网页可用。最初产生空文件的原因未确认，不能归咎于上游发行包；恢复时保留 HA 配置与运行组件，不逐个修补容器依赖。镜像拉取成功或 Supervisor 的启动日志不能替代核心容器状态、应用错误及实际 HTTP 页面的检查。
- 音箱输入边界：XiaoGPT 源码读取最新对话记录；MiGPT 原理文档明确轮询对话列表后请求 AI，再调用 TTS 播放。MiGPT-Next 文档说明此路径存在回复打断延迟和 TTS 失败，并移除了连续对话及流式响应。Open-XiaoAI 提供音频接管路线，但教程仅覆盖 LX06/OH2P，要求刷机。核验时 MiGPT、MiGPT-Next、Open-XiaoAI 原仓库均已声明停止维护；这些事实不能视为其他型号或社区分支的兼容证明。
- 接入前验证：分别证明工具发现与状态读取、动作执行后的状态回读、断网失败与恢复、文本输入去重，以及硬件端停止播放和迟到音频丢弃。MCP 接通、命令受理、设备动作完成与用户听完回复是四种不同证据。常开音箱链路还应在 DSH 页面关闭时验证任务接收与结果返回。
- 来源：安装版 `dsh-mcp-client/README.zh.md`、`lib/types/index.d.ts`、`lib/index.js`；[Home Assistant MCP Server](https://www.home-assistant.io/integrations/mcp_server/)、[小米官方集成](https://github.com/XiaoMi/ha_xiaomi_home)、[XiaoGPT 实现](https://github.com/yihong0618/xiaogpt/blob/main/xiaogpt/xiaogpt.py)、[MiGPT 原理](https://github.com/idootop/mi-gpt/blob/main/docs/how-it-works.md)、[MiGPT-Next](https://github.com/idootop/migpt-next)、[Open-XiaoAI](https://github.com/idootop/open-xiaoai)。
- 网关与音箱动作来源：[中枢兼容及离线状态限制](https://github.com/XiaoMi/ha_xiaomi_home/wiki/Central-hub-gateway-device-models)、[播放文字与静默执行指令](https://github.com/XiaoMi/ha_xiaomi_home/wiki/Feed,-start-cooking,-play-text-and-execute-text-directive)。
- Sound Pro 原始规格来源：[公开型号目录](https://miot-spec.org/miot-spec-v2/instances?status=all)、[L17A v1](https://miot-spec.org/miot-spec-v2/instance?type=urn%3Amiot-spec-v2%3Adevice%3Aspeaker%3A0000A015%3Axiaomi-l17a%3A1)、[L17A v2](https://miot-spec.org/miot-spec-v2/instance?type=urn%3Amiot-spec-v2%3Adevice%3Aspeaker%3A0000A015%3Axiaomi-l17a%3A2)；产品名与 L17A 对照见 [MiGPT 兼容表](https://github.com/idootop/mi-gpt/blob/main/docs/compatibility.md)。

## KB-070：社交收藏读取必须验证真实分页、数值 ID 和当前媒体协议

- 适用范围：工作台本机浏览器连接器；2026-09-11 在 DSH `0.1.2-alpha.3`、Node 26、macOS Chrome 与本人账号验证。这是网站内部接口适配，不是开放平台 OAuth 收藏权限。
- 抖音根因：收藏夹列表可成功返回，但 JSON 中的 64 位数值 ID 超出 JavaScript 安全整数范围。普通解析后再转字符串已无法恢复精度，会导致按夹读取失败。必须在 JSON 解析阶段保留原始整数文本；验证须从枚举得到的 ID 继续读取夹内作品。`aweme/favorite` 对应喜欢，`aweme/listcollection` 对应收藏，不能按英文名称猜测。
- 小红书失败方案：静态签名模块在同一登录会话下可读账号、但读取收藏返回 HTTP 406。官网当前请求客户端额外处理会话签名；复用其初始化实例后，喜欢、收藏及详情读取成功。只暴露固定读取操作，返回原始字段时关闭字段转换与 data 提取；不要按请求路径旁听任意响应，以免混入页面自身请求。客户端模块及字段发生变化应报错，不能用账号读取成功掩盖列表失败。
- 媒体契约：当前实测小红书视频流使用 `EF4`，仅解析旧 `h264` 字段会显示无媒体；详情中的图片和视频可返回 HTTP CDN 链接，已验证同地址 HTTPS 可用。只对允许的平台 CDN 生成 HTTPS 媒体票据，重定向继续校验，登录 Cookie 不转发给媒体代理。验收须看到视频时间推进、图片自然宽度大于零及关闭预览后媒体元素卸载。
- 分页边界：当前小红书空专辑响应只有 `boards: []`，不含总数；非空响应缺分页依据仍应报错。抖音实测某夹源计数 39，返回末页后去重为 37，原因未确认；源计数与已读数量须分开展示，不把“末页”解释为已恢复所有历史收藏，也不按读取失败删除本地投递。
- 回归验证：离线覆盖数值 ID 精度、空／非空专辑分页、夹成员读取、会话失效恢复、账号切换隔离、并发连接与卸载竞态、媒体地址／来源／Range／重定向边界。本人账号实测两平台喜欢与收藏翻页、抖音夹内读取、两平台图集和视频预览；小红书非空专辑缺少实机样本。重复投递同一抖音作品只新增一条 Capture，退出及外部状态变化不删除已保存内容。
- 来源：[F2 crawler](https://github.com/Johnserf-Seed/f2/blob/7dab3e2ffffaa2535834d28fca99dbc2e89fa9d3/f2/apps/douyin/crawler.py)、[redbook](https://github.com/lucasygu/redbook/tree/1435483c64d8290dcf6e10a74be3586b8921cd66)、小红书当前官网加载的请求客户端与媒体选择代码；实现及实机范围见 [工作台本机社交收藏实验](../../features/content.md#本机社交收藏实验)。
- 会话根因与契约（2026-10-03）：专用 `launchPersistentContext` 目录已经保存 Cookie 和网站存储，改造前的连接状态依赖内存浏览器与账号对象，关闭浏览器或重建 Host 会丢失界面状态。现按官网账号确认恢复已有资料，关闭浏览器与卸载保留目录；仅明确退出清除。版本化 0600 状态文件原子保存最近账号、时间与暂停，不能把已保存账号或 Cookie 到期时间当成当前有效性的证明。隔离检查覆盖页面刷新、浏览器重开、Library 重建、账号变化和旧任务迟到；本人抖音资料重开后均读取 12 个收藏夹和 20 条首屏作品。
- 请求与暂停：改造前独立读取收藏夹和作品会分别确认账号，首屏执行四次平台请求。统一 `social/refresh` 后执行一次账号确认和两次列表读取；同参数进行中操作合并，平台读取串行且默认至少间隔两秒，状态查询完全被动。HTTP 401 / 明确游客进入需要登录；461 / 471、403、429 分别持久暂停为安全验证、访问限制、限流，取消后续读取，手动确认成功才恢复。429 优先有效 `Retry-After`，缺失默认 60 秒。未知业务码、页面变化及网络错误保留资料与已加载内容。异常验证使用本地模拟，没有主动制造真人账号限制，历史风控原因仍未确定。
- 二维码加载根因：小红书官网在初始化完成前被最小化时，登录按钮未正常响应，二维码等待失败；匿名测试在完成页面 `load` 后再最小化，成功提取官网 PNG。最小化窗口的截图等待也会延迟，直接读取已加载官网图片并在原生窗口状态改变后设置 Chrome 焦点模拟；正式 Desktop 曾在最小化状态停住读取，打开原窗口后立即完成，调整设置顺序后自动恢复首屏成功。官网包装可能忽略 fetch 的超时或取消参数，Host 另设 25 秒等待上限、尝试取消并丢弃迟到结果，模拟挂起请求验证超时后保留账号及手动恢复。错误页可能返回 HTML，HTTP 状态须保留用于安全验证、限制和限流分类；小红书官网客户端抛出的数值业务码也须独立提取。每个平台认证任务归 Host，Client 刷新与切换复用；两分钟超时、官网失效、用户取消及卸载撤销本机短期图片票据，迟到任务无法发布结果。两平台匿名官网二维码及受限 PNG 路由已验证；真人扫码成功仍需用户操作。
- 真实注册验证：Web `0.1.5-rc.2` 的 `connection.register` 使用完整 Context 的 `get`，仅提供 `effect/webServer` 的假件会抛出 `owner.get is not a function`。内容运营在显式 `ctx.inject(['webServer', 'connection'])` 的作用域调用 `connection.register(scope, channel, handler)`，传入完整作用域 Context。真实 Loader 直接挂载 `apply`，模块导出的 `inject` 数组未提供该函数的属性依赖授权；挂载整个模块对象的测试曾漏掉 `cannot get property "webServer" without inject`，正式界面因此返回 HTTP 405。只有 Fiber 激活也曾漏掉 HTTP 405，完整注册所有者必须保留 Context 的依赖授权与生命周期。回归同时直接挂载入口函数，并在完整 Desktop Loader 中检查实际状态 RPC；Web 与 Desktop `0.2.0-rc.2` Connection 验证结构化错误、来源限制及卸载重连。Desktop 原生页面转发在 Host 前移除原始 Origin 并注入本机来源与授权，媒体路由继续使用本机同源规则。假 Connection 通过或 fiber 激活均无法代替这些检查。
- 工作台数据库迁移：宿主保留旧数据库时，`PRAGMA user_version` 可能高于当前源码。组件会在注册 RPC 前打开数据库，因此缺少向前兼容迁移会让组件进入异常状态，浏览器随后把所有请求显示为 HTTP 405。新增版本必须同时更新 `SCHEMA_VERSION`、全新数据库初始化和逐版本迁移；本次 v4 为 `daily_reports.planned_item_ids_json`，旧数据迁移前创建 0600 备份，并在真实 Desktop 重启后检查组件状态与 `changes/version`。

- 媒体浮层回归（2026-10-03，Web `0.1.5-rc.2` / Desktop `0.2.0-rc.2`）：来源封面尺寸可能与代理返回图片比例不同；用故意错误的方形尺寸及竖长图片重放，验证加载后采用 naturalWidth/naturalHeight 且不限制竖长比例。玻璃详情的 backdrop-filter 会给内部 fixed 元素建立包含块；全屏 Dialog Portal 在该详情内时，浏览器实测浮层偏离视口并被父层裁切。全屏 Portal 应使用 body，沿用 Radix 的嵌套焦点管理，并验证实际浮层四边、键盘切换、首次 Escape 保留详情、关闭后焦点恢复和窄屏父 Dialog。仅验证 Dialog 出现或图片索引变化无法发现这类尺寸错误。`check-content-client.mjs` 保留嵌套关闭与焦点回归；浮层几何和播放前后的媒体尺寸另由真实浏览器核验。
- 预览与图片性能（2026-10-04，Web `0.1.5-rc.2` / Desktop `0.2.0-rc.2`）：详情会先确认账号再读取作品，两次平台请求各自受默认两秒间隔约束；等待详情后才挂载媒体会把 API 等待计入图片呈现延迟。列表已返回的媒体应立即挂载，详情负责补全。媒体 `no-store` 会让图集、全屏和重新打开重复下载；使用独立直连 dispatcher 与有界图片缓存，每次本机复核票据后提供图片或 ETag 304，视频和二维码保持原行为。正常 HTTP 响应也会触发 `close`，取消判定须检查 `writableFinished`，否则完成下载会被当成取消而无法缓存。`check-content-media.mjs` 通过真实本机 HTTP 验证完整响应缓存、断连不缓存、过期/撤销拒绝缓存内容、HEAD/304/Range、容量淘汰及独立 dispatcher；`check-content-client.mjs` 将详情保持 pending，验证封面已经呈现。

## KB-071：汽水音乐的原生操作与播放证据不能由点击回执替代

> 历史实现记录：2026-10-03 专用应用插件已移除；以下诊断用于理解证据边界，不作为当前控制接口。当前实现见[应用控制](../../../packages/dsh-agent-desktop/README.md)。

- Desktop 授权入口实机边界（2026-10-03）：真实 Main 的只读音乐查询触发引导，两项权限均为 false；用户按钮对应的原生请求分别打开辅助功能与录屏面板，TCC 将桥接的请求归属 `com.deepseek.dsh`。当时辅助功能中 DeepSeek Harness 开关关闭，录屏列表未显示该应用。因此系统请求和面板打开都不证明授权或列表注册；界面须提供“列表无应用时点击 +，选择应用程序中的 DeepSeek Harness.app”的用户操作说明。后续同一真实 Main 的原始工具回执为 `accessibility=true`、`screenCapture=true`、`status=observed`、`playing=false`，证明授权恢复后可读取播放状态；本任务未代替用户开启权限，也未执行播放验收。
- 授权引导契约（2026-10-03，Web `0.1.5-rc.2` / Desktop `0.2.0-rc.2`）：桌面入口不会替插件自动申请辅助功能和录屏权限；Music 原有桥接只检查、不请求，工具报错不会产生用户可操作的授权入口。工具预检与请求权限必须分开：无提示 `AXIsProcessTrusted` / `CGPreflightScreenCaptureAccess` 可用于预检；只有用户点击后才调用 `AXIsProcessTrustedWithOptions(prompt=true)` / `CGRequestScreenCaptureAccess`。辅助功能请求异步、不改变返回值，系统也可能抑制已拒绝的提示，因此保留固定系统面板入口，再查询同一 Host 才确认授权。引导只发布状态，关闭后抑制同类失败重复弹窗；加载插件、轮询引导状态与后台音乐观察不请求权限。搜索、来源查询和音量只需辅助功能，播放与状态核验另需录屏。回归以“缺权限时没有音乐操作”“请求回执不等于 granted”“恢复只查询、不重放”“失效 RPC 不操作宿主”为判据；测试见 `check-music-permissions.mjs`、`check-music-permissions-client.mjs` 与原生 `--check`。实际系统开关和播放验收仍以真实 Desktop Host 为准。API 证据：[Apple 辅助功能授权](https://developer.apple.com/documentation/applicationservices/1459186-axisprocesstrustedwithoptions)、[屏幕采集授权](https://developer.apple.com/documentation/coregraphics/cgrequestscreencaptureaccess())；宿主边界来自已安装 Desktop 的入口与麦克风授权实现。
- 适用范围：2026-09-14，macOS 汽水音乐 `3.7.0 (1856)`、DSH `0.1.2-alpha.3`。属于客户端界面适配，不是官方远程播放 API。
- 权限不对称与误诊：实际主会话在 `screenCapture=false, accessibility=true` 时，抖音继续/暂停仍能 confirmed，汽水点歌则 `applied=true` 后因无法取图超时。同期 TCC 将请求归属 Ghostty，系统录屏授权列表没有 Ghostty；Codex 执行同一桥接却可读到两项权限和正确播放状态。抖音控制的 AX 状态不依赖屏幕录制，不能用它或另一宿主的成功推断汽水权限完整。旧汽水实现将缺屏幕权限返回为 nil，吞掉明确故障，且点歌前未检查必需权限；现在在派发播放动作前拒绝并返回 `screen_permission_required/preflight/applied=false`，搜索和音量仍独立可用。原生自检覆盖所有五种播放动作缺权限时不进入应用操作，Host 回归覆盖权限恢复只查询、不重放。
- 状态查询的进程边界：旧 `music_status` 连续创建权限、音量、播放三个桥接进程；音量准备失败后又重新激活播放查询，最终将音量失焦和缺屏幕权限混为一个播放故障。状态查询现在由一个原生进程准备一次主窗口，分别保留播放 `code/reason` 与音量 `volumeCode/volumeReason`；后台观察保持独立。已验证授权宿主可查询、续播 confirmed、暂停 confirmed、重复暂停 unchanged，且音量维持原值。原宿主授权后的恢复必须由同一个真实 Main 另行验收，不能由 Codex 的通过记录代替。
- 缺权限实机回归：原 Ghostty Main 调用 `music_control pause` 返回 `unconfirmed, applied=false, phase=preflight, code=screen_permission_required`，主会话正确解释为预检阻止且没有重试。原生二进制每次派发重新启动，编译后的预检可直接生效；Host JavaScript 的单进程查询与工具说明仍需重启 DSH 后装载，页面刷新不能代替。
- 症状与根因：歌曲行暴露 `AXPress`，但该动作只派发单击，应用需要双击才开始播放。初版点击无错误而当前歌曲未变；向 PID 投递带屏幕坐标的鼠标事件也未完成目标播放，不能由事件提交成功推断生效。当前方案根据已核对标题的实时 AX 区域执行屏幕双击，并在每次点击前验证前台进程与系统命中目标，界面变化即停止。
- 状态陷阱：底部 `slider-tip` 的时间是悬停提示缓存，实测切歌后仍保留上一首时间；底部曲名的 AXDescription 还可能混入 VIP 文案。读取标题的首个实际文本节点；当前主界面播放按钮 SVG 没有 AX 状态标签；旧实现为读取 `sound-wave.playing` 主动展开播放列表，造成用户不需要的界面变化。改为在本机识别底部按钮的三角形/双竖条，联合实际进度条宽度随时间增加；取图需要宿主屏幕录制权限，只在内存分析限定图标，无法辨识则未知。静止进度不等于已暂停，单独播放标记也不证明曲目已正常前进。
- 后台回读与结果契约：真实主会话曾在暂停已生效后持续读到旧的 `playing=true` 和固定进度，并错误回报“没关成”；继续播放也曾读到旧的暂停状态，导致随后的幂等暂停跳过按钮。每次新建桥接进程并不能保证第三方应用的 AX 树已刷新。搜索、播放、控制和状态查询先恢复主窗口到前台并等待界面就绪，后续只读核验若失焦、隐藏或最小化则停止；不通过重发切换按钮修复核验。`applied` 与核验结论分开，`unconfirmed` 的播放状态和进度均为 `null`，未知不能作为操作失败证据。底部歌手跑马灯还会复制节点，须按首次出现的顺序去重，否则相同曲目会被误判为不同歌手集合。
- 原生事务与激活：较新的真实主会话先成功播放抖音，随后汽水继续播放返回 `applied=true`、失焦且未确认，稍后的只读查询确认同曲正在播放。原实现只返回动作派发结果，由 Host 多次另启 `inspect` 进程；每次重建焦点读取边界也会延长未确认窗口。对齐抖音的准备方式，检查并设置 `AXMain`、`AXFrontmost`，等待系统应用与主窗口焦点连续稳定；播放动作和连续状态核验在同一原生进程完成后才交付最终结果。Host 严格核对动作、曲目、目标状态与播放进度证据，不在已确认结果后再启动核验进程。实际失焦仍立即停止，不再激活或重发；准备失败、焦点读取失败、真实失焦和证据不足分别保留 `phase`、`code` 和 `applied`。历史失败回执未记录系统焦点 PID，不能反推当时是哪一个焦点信号异常。
- 只读图标与命中边界：同进程实现的实机续播已派发，但读取播放图标时仍被 `checkedPoint` 的 `obscured_control` 拦截。图标来自精确匹配 PID 与窗口几何的独立窗口截图，读状态无需屏幕命中对象等于旧 AX 按钮。移除只读识别中的系统命中条件后，“抖音在前台 → 汽水继续播放 → 暂停”均返回 `confirmed`，重复暂停/继续返回 `unchanged`。截取前后仍校验前台、曲目和图标几何；歌曲点击与音量拖动继续校验实际命中，不能把只读规则推广到指针操作。主动在核验阶段切回抖音得到 `applied=true`、`phase=verification`、`code=focus_changed` 且播放状态与进度为空，后续暂停与查询恢复正常。JavaScript 回归拒绝矛盾或不完整回执；原生自检覆盖曲目变化、状态波动和进度停滞。此轮是本机桥接验收，Host 新版装载及真实语音须单独验证。
- 后台视觉观察：跟随音乐的舞蹈不能轮询会激活窗口的 `music_status`。独立 `background-observe` 通过 `SCScreenshotManager` 取得精确窗口图像，在本机内存识别播放图标，不采音、不点击、不激活应用。实测其他应用在前台且覆盖汽水普通窗口时，后台暂停读到 false、播放读到 true，前台始终未变；最小化返回 unknown，恢复后重新读到 true。隐藏、最小化、窗口关闭、权限不足或图标不明都不恢复窗口，而是返回 `playing=null, observedAt=0`。这是播放按钮的观测，不证明实际有声或曲目进度；既有控制操作的前台与命中围栏继续保留。
- 替代信号排除：在汽水已确认播放时，`MRMediaRemoteGetNowPlayingInfo` 返回 nil，应用 PID 无法对应有效运行应用，`GetNowPlayingApplicationIsPlaying` 返回 false，三个回调均完成；这是该观测未取得汽水信息，不能判定暂停，也不能推断无信息原因。CoreAudio 的 `kAudioProcessPropertyIsRunningOutput` 在匹配 `com.soda.music.helper` 时播放为 true，正常暂停已确认后两次相隔约 20 秒的读取仍为 true，继续播放后也为 true。因此活动输出流不能替代播放状态，持续活动的原因未确定。后台 AX 的陈旧标记与悬停时间问题沿用上文已验证结论，三者均不能作为舞蹈持续运行的充分证据。
- 搜索边界：指定歌名和歌手的搜索仍可返回翻唱、同名和不同发行版本；实测“晴天 周杰伦”的首条不是周杰伦原唱。搜索成功不等于精确匹配；播放前重新核对查询与歌曲、歌手、专辑、时长，不使用陈旧行号。相同歌手/精确歌名的不同发行专辑默认按结果顺序选择，不将不同歌手或标题含 Live 的版本混同。真实“郭源潮 宋冬野”有 07:25 与 07:22 两个发行版；要求同时长会把明确点歌停在候选列表。
- 权限与执行：辅助功能权限受原生执行宿主影响；沙箱内 `AXIsProcessTrusted=false` 和应用不可见不能证明本机没有权限。本次 Codex 获准执行的桥接读到 trusted=true 并播放成功，但重启后的 DSH 主会话调用同一二进制仍返回 accessibility=false；本地 CLI 成功不能替代实际 Host 权限验收。macOS 26.4 实测系统设置中桥接开关已开启，DSH 仍未授权；同次调用的 `tccd` 日志 `AUTHREQ_ATTRIBUTION` 将 `accessing` 标为桥接、`responsible` 标为 Ghostty，而 Ghostty 开关关闭。DSH 的 PPID 已为 launchd，仍保留终端的权限归属；不能仅凭当前父进程或桥接开关判断。用户须在系统设置授权本次请求的 responsible 宿主，再由主会话重新读取状态；不直接修改 TCC。原生程序限固定应用与音乐动作，JSON 参数不拼接脚本，读取不包含链接中的设备配置、账号凭据或系统最近文稿菜单。
- 跨进程焦点读取：Swift 命令行进程未初始化 `NSApplication` 时，系统 AXFocusedApplication 实测返回 cannotComplete（-25204），即使目标 App 可见且其 AXFocusedWindow 正确。初始化 NSWorkspace 或等待 RunLoop 均未修复，初始化 NSApplication 后立即读到正确 PID。每个桥接进程均初始化 AppKit，核验用新的系统 AX 焦点，不能把 nil 当成用户切走，也不能通过重新激活掩盖真正失焦。搜索框的 AX 聚焦和值写入同样是异步更新，须等焦点和值回读一致才发 Enter，再核验查询页和歌曲列表。
- 界面就绪边界：授权后首次调用曾返回 `unsupported_ui`，同期原生辅助功能树仅有窗口壳；未升级、重启或修改应用，后续读取已出现完整控件树，同一 Host 复测成功。单次控件缺失不能据此判定应用升级或适配失效；先观察界面树是否就绪。窗口准备逻辑已实测可恢复最小化窗口；只读 `inspect` 在最小化时返回 `focus_changed`，随后状态查询恢复窗口并读到暂停。此验证不覆盖锁屏或特殊迷你播放器布局。
- 验证：本机桥接实际播放赵雷《成都》，三项回读一致；重复暂停/继续保持目标状态，前后切歌均读到不同曲目及前进的进度。Ghostty 授权后，未重启 DSH，真实主会话返回 `accessibility=true`；两次暂停依次返回 `confirmed`、`unchanged` 且进度固定，两次继续依次返回 `confirmed`、`unchanged` 且进度前进，原生播放器图标同步变化。后台回读修复后重启 Host，从最小化窗口重跑原句“关闭当前正在播放的音乐”，原始工具回执为 `confirmed`、`applied=true`、`playing=false`，主会话正确回复已暂停，原生按钮显示播放三角。离线挑战错误歌手、翻唱、同名版本、陈旧/已消费结果、未播放、进度停滞、错误曲目、点击不确定、核验陈旧/缺失/失焦、只读恢复、并发、取消与卸载。完整 `npm run check` 通过；真实麦克风输入和听感属于独立验收边界。
- 应用音量契约（3.7.0）：原生静音保留应用原音量；滑块显示 `isMuted ? 0 : volume`，零音量与静音在当前 AX 界面上无法区分，恢复后仍为零不能宣称声音已恢复，也不能自行加大音量。零高度填充条的 AX 尺寸会包含溢出的手柄，直接按填充条高度计算曾把零值误报为约 9%；须根据手柄位置读取。浮层使用缩放动画，曾读到 138 点而稳定尺寸为 136 点，固定等待时间不足以证明几何稳定。设置音量还触发一秒自动收起定时器；重新进入按钮与动作后回读应避开该定时器，避免重复重建浮层。100% 的普通边缘点击也可能落在取整后的边界外，已通过起点命中校验与浮层内单次拖动核验到准确 100%。
- 拖动取消：Host 终止原生子进程与 Swift 抛出异常不是同一路径，不能只依赖 `defer` 释放鼠标。桥接须在终止信号到达时释放自己持有的按钮，不能释放用户原先的拖动。真实测试在检测到插件按下滑块后发送 SIGTERM，确认子进程退出且系统鼠标状态回到松开；只取消状态查询不能覆盖这个时点。
- 来源：安装版汽水音乐 Info.plist、随包客户端 UI 实现、原生 AX、独立窗口截图、MediaRemote 回调与 CoreAudio 属性对照实测，以及同次 DSH 工具回执、系统辅助功能开关与 `tccd` 归属日志；`check-music.mjs` 覆盖后台观察缓存、取消、卸载与控制独立性；[Apple AXUIElementPerformAction](https://developer.apple.com/documentation/applicationservices/1462091-axuielementperformaction)、[官方 Mac 下载](https://www.qishui.com/download)；原专用音乐实现已移除。

## KB-072：抖音当前作品、导航名称与互动状态必须分别核验

> 历史实现记录：2026-10-03 专用应用插件已移除；以下诊断用于理解证据边界，不作为当前控制接口。当前实现见[应用控制](../../../packages/dsh-agent-desktop/README.md)。

- 适用范围：2026-09-12，macOS 抖音 `8.5.1`、DSH `0.1.2-alpha.3`，属于本机客户端辅助功能适配。
- 导航：朋友入口的 AXDescription 会附带未读数量；按完整描述匹配“朋友”会错误报告入口不存在。限定主导航，读取实际首个文本节点并联合链接路径，回读选中项。实机四个列表均切换成功，重复导航返回 unchanged；精选显示内容网格时保持无播放器，不自行打开首条。
- 作品：辅助功能树同时包含当前与预加载作品，不能选第一个 video 节点。结合主窗口可见范围、播放器信息区域和唯一作品 ID；多个候选时停止。作品 ID 保留原始十进制字符串，不能转为 JavaScript number。连续调用之间可能自动连播到另一作品；工具幂等性针对开始执行时的当前作品，不能把两个独立调用当作同一目标的测试。
- 互动：当前播放器的点赞选中类在真实添加/取消后发生变化；计数不是状态。收藏星标对应的 AXSelected 在添加前后仍为 false，开启官方读屏标签也未补齐状态，不能由该属性的存在推断可用。经用户确认后，收藏采用本机星标颜色识别：黄色为选中、白色为未选中，操作前后均要求连续两次一致。图标直接叠在视频上，要求四个边角全部为黑色曾把可辨认的白星误判为未知；应检查中心相连的星标色块是否独立，拒绝与背景连成一片或近似实心矩形的区域。颜色不明仍不切换。
- 本机取图：实际宿主需要屏幕录制权限。ScreenCaptureKit 在当前系统上使用极小 sourceRect 的取图曾失败；通过同一 PID、主窗口几何与图标命中校验限定窗口，在内存取图后裁剪星标，并在取图前后重新确认作品、位置与焦点。图像不落盘、不上传。
- 暂停/继续：`xgplayer-playing` 在暂停时仍可能保留，不能单独当作播放状态。当前作品内联合 `xgplayer-pause` 与播放按钮子图标 `xg-icon-play` / `xg-icon-pause` 判断，再直接 AXPress 唯一按钮。系统坐标命中可能落在常驻 fullscreen_capture_feedback 容器，不能为此改用猜测坐标点击；原生按钮动作不依赖坐标派发。实测同一作品继续、重复继续、暂停、重复暂停分别返回 confirmed、unchanged、confirmed、unchanged，状态与按钮同步，作品 ID 未变。
- 激活与焦点：真实语音主会话先读到当前作品暂停，随后 resume 分别出现 applied=false 和 applied=true 的失焦回执；第二次只读查询确认 playing=true。因此“播放没成功”和“用户必须先点前台”都不是这些回执能直接证明的结论。原窗口准备逻辑只检查 NSWorkspace 的前台属性，后续操作却检查系统 AXFocusedApplication 与 AXFocusedWindow，两者没有相同的就绪标准。安装版 AppKit SDK 明确 NSRunningApplication 的变化属性依赖主 RunLoop 刷新，activation 请求已发送也不保证窗口实际取得焦点。
- 自动恢复：本机抖音 8.5.1 实测 AXMain 与 AXFrontmost 可写，写入成功；窗口 AXFocused 不可写，不应盲设。用前两者设定主窗口和应用前台，解除最小化并提升窗口，等待系统 AX 焦点连续稳定后才操作。仅换成 NSWorkspace.openApplication 的 activates 配置未通过实际 Host 验收，不能把应用打开接口回调当作焦点证据。激活准备失败、界面未加载、实际弹窗、操作中失焦与焦点读取失败应分别报告，不能把任意就绪超时解释为登录问题。操作后不重新激活或重发按钮，保留用户切走时停止核验的边界。诊断须记录调用阶段、目标 PID、系统焦点 PID 和窗口匹配；此次实机也观察到其他应用实际取得焦点，历史回执缺少这些细节时不能断言所有失焦都是插件误判。依据：[Apple 激活接口](https://developer.apple.com/documentation/appkit/nsrunningapplication/activate(options:))、本机同版 AppKit NSRunningApplication.h、AXAttributeConstants.h 与实际 AX 记录。
- 键盘与鼠标焦点：只恢复前台并设置 AXWebArea 焦点，鼠标仍停在音量区时，真实 Down 未切换作品，音量也未变。保持同一作品与页面焦点，仅将鼠标移入正文后，单次 Down 切换作品、Up 回到原作品，音量保持 45%。当前适配必须同时恢复正文鼠标落点；音量与状态读取会展开浮层，成功结束后也须恢复正文落点。点击视频会切换播放，因此使用 mouseMoved 而非点击。系统 AX 命中可能是 fullscreen_capture_feedback 容器；实测当前 player 是其后代，此时可以结合唯一当前作品、正文几何、窗口与焦点核验安全移入，但不能将任意父窗口命中当成按钮点击授权。该对照证明当前客户端的方向键链路，不等于已验证物理手柄映射。
- 翻页工具：使用命中当前播放器的单次纵向滚轮事件，再核对作品 ID 变化，图文同样以整个作品为单位；边界或失焦时返回未知，不重发。
- 应用音量：抖音 8.5.1 使用普通 xg-slider/div/xg-drag，没有 AXValue/aria-valuenow；实际读数在 xgplayer-value-label 文本。静音显示 0，非静音显示四舍五入的百分比；零音量填充为固定 4px，不能从填充高度推算。悬停通过 slide-show 展开，失焦或离开会收起；真实 AX 树在收起期间仍能短暂返回旧数字与几何。必须同时确认展开类与连续稳定的滑块几何，不能因读到了标签就直接点击。整数百分比经屏幕滑块调整后可能量化约一个百分点，结果须报告实际读数；0/100 边界和静音另行核验。操作前后还须维持同一作品及播放状态，失焦后不重发。来源为本机播放器源文件与真实 45%→目标 30%/读回 31% 的核验。
- 音量控件事件：外层 xgplayer-volume 暴露 AXPress，但实测调用后仍为原音量；同版源码的静音 click 只绑定内部 xgplayer-icon。对实际图标执行经系统命中、当前作品与几何核验的点按后，21%→0% 成功，重复静音保持 0% 且不再次点按。普通静音后恢复到原 21%，重复恢复不再点击；滑块设置为 0 后，取消静音则由客户端恢复到 20%。这两条恢复路径必须分别验证，不能假设读数为 0 就具有相同内部状态。辅助功能动作返回成功只表示派发，不能替代目标状态回读。滑块在 mousedown 时按位置设置音量，无需持有鼠标拖动；点按过程仍须释放自己持有的按钮。
- 点按取消与终态：真实事件监听只在匹配本次生产子进程的鼠标按下后发送 SIGTERM，观察到同进程抬起、在 Host 强杀期限内正常退出及连续三次按钮松开；没有测试程序补发释放。完整调音覆盖精确 0/100、相对值截断、重复静音与恢复，并成对确认系统音量和作品暂停状态未变。最终正式 open 后由独立进程发送标准 macOS Down/Up，已切换并返回原作品。
- 验证边界：本机已观察四列表、网格无播放器、点赞及收藏状态变化、重复收藏与前后作品身份变化，并实际验证失焦停止和取消后新实例恢复；JavaScript 隔离测试覆盖参数、目标状态、未知恢复、并发、取消和卸载，不能替代原生弹窗、网络失败及真实 Host/语音验收。安装后必须由实际 DSH 宿主再验，不能把 Codex 的辅助功能权限当作 Host 权限。
- 搜索与直播：同一客户端有原生与普通 Web 两套搜索页面；已验证 `/root/search/`、`/search/`，升级到 8.6.1 后精选入口还会进入 `/jingxuan/search/`。搜索输入、分类类名不同，搜索页不具备原主导航。按公开页面地址判定页面，再核验用户分类；账号身份从同一张卡片内唯一主页 URL、昵称、抖音号和粉丝数读取，不按排名自动选择同名账号。视频浮层保留底层搜索控件的 AX 几何，搜索前须通过可核验的返回入口退出浮层；主导航可以沿已知返回入口恢复。跳转需等待地址与页面内容稳定，单次出现目标 URL 可能紧接空白过渡页；分类按钮可能晚于地址提交，必须等唯一分类控件就绪再派发一次，不重复提交搜索或盲点其他标签。
- 原生加载失败：8.6.1 冷启动实测打开包内 `app.asar/pages/error/index.html`，提示 `ERR_TUNNEL_CONNECTION_FAILED`。这属于客户端网络加载错误，不能误报已进入目标或推断缺少登录；由已核验的包内错误页读取有限错误码，返回独立加载失败。不同应用实际取得焦点时仍停止，不能把网络错误和系统焦点变化合并解释。
- 直播与退出：直播预览、直播大厅和真实房间是不同状态；`live.douyin.com/数字房间号` 的稳定地址证明进入房间，播放器状态须另读，未知可为 null。大厅只返回当前可见房间；多个候选返回 selection_required，目标 URL 必须来自当前入口，不能构造房间号。退出应用直接正常 terminate 并等待进程消失；不依赖当前播放器、是否暂停或 AX 页面，已退出为 unchanged，不能通过暂停、关闭视频浮层或强杀冒充正常退出。
- 语音实体名称：实测二遍 ASR 是正确博主名称，而音频模型生成的 `dsh_request` 改成同音字；仅加提示词仍会复现。Host 为当前已完成的输入保留原始转写，并随委托目标交给 Main，实体名称以原话为准。下一输入开始即清除，迟到转写与静默代次不得附加到新任务；原始工具批次的去重指纹不随转发上下文改变。
- 来源：安装版客户端 Info.plist、当前主导航和播放器辅助功能树、真实原生动作前后状态；原专用抖音实现已移除。

## KB-073：重启后的 Client 接口须与当前 DSH 版本共同核验

- 适用范围：2026-09-12，安装版 DSH `0.1.2-alpha.3`。
- 已验证根因：Assistant 客户端的 `loadPresets()` 仍访问 `connection.api.agentPresets.list`，实际页面报 `Cannot read properties of undefined (reading 'agentPresets')`。当前官方客户端改用 `ctx.remote.agentPresets.list()`，`ctx.connection` 保留通用 `rpc.call` 载体；旧 `connection.api` 不能作为当前契约。三方工具仅在 Host 注册、没有 Client 代码，也可能因既有客户端接口漂移而无法从主会话验收。
- 核验边界：本次只确认了该预设调用的接口失配，未完成 Assistant 迁移；同页 `snapshot.nodes is not iterable` 仍需独立追踪，不能归因到新增原生插件。Host 重启、认证页面打开或 CLI 成功均不等于主会话工具已可用。
- 来源：当前 `dsh-client-connection` README 与 `rpc.d.ts`、官方 `dsh-client-ui-agent-preset/lib/client.js`、本仓库 Assistant `loadPresets()` 及真实浏览器错误。

## KB-074：独立语音视觉层须隔离生命周期与历史读取

- 适用范围：DSH `0.1.5-rc.2`、本项目 `dshCallVisual` v2 和 EVA 场景。2026-11-03 更新为 Canvas 2D 精灵播放器。以下服务与路由属于项目契约。
- 装载与槽位：同版 Web shell 等待全部插件条目激活后才 mountApp，因此角色 fallback 的首次 effect 不先于首屏插件装载；single slot 按最低 priority 选中，EVA 使用 0、Call fallback 使用 100。此为安装版 shell 源码核验，模拟槽位预览不能替代正式装载端到端。
- 视觉所有权：另建视觉插件时，若订阅直接暴露语音可变状态、允许观察者异常向外传播，渲染故障可能影响现有通话。Call 的视觉服务提供稳定、冻结的快照和已有控制方法；Client 通过可卸载的 `ctx.inject(['dshCallVisual'])` 接入，v2 通过 `dsh-call.character` 单角色槽位和提供统一 `Button` 属性的 `dsh-call.actions` 槽位接入；不兼容版本不挂载角色或入口。订阅异常被隔离；视觉卸载只释放订阅、槽位及自身资源，不调用停止通话，也不取得媒体控制器或原生问题 carrier。`check-dsh-call-visual.mjs` 已验证快照保护、异常观察者、原方法转交和重复释放。
- 嵌套设备弹窗（DSH `0.1.5-rc.2`）：全屏 Radix Dialog 复用 Call 的原生 `<dialog>` 时，仅将设备窗口 Portal 到 body 会落在父层焦点边界之外；即使移回父层，Escape 仍会同时命中原生关闭与 Radix 的文档监听，造成设备窗口连全屏一起退出。设备窗口应挂在全屏 DOM 内，父层 `onEscapeKeyDown` 识别事件来自已打开的原生 dialog 后阻止父层关闭，并用 `requestClose()` 走原生 cancel 流程。真实浏览器已验证关闭后焦点回到输入设备按钮且全屏保留；interaction 回归同时断言设备窗口移除、全屏关闭计数不变。组件树或静态样式检查不能替代该按键路径。
- 播放旁路与时钟：既有 NativeAudio `onOutput` 在音频入队时报告该块 RMS，参与 VoiceClient 的语音活动判断，不能为了口型把它改成另一种时序。角色另读 mixer tap 电平；采样只更新独立缓存，原 `onOutput`、`remoteLevel`、播放队列和完成回调保持原语义。设备重建、clear、mute/unmute 使用 JS 发起的独立 meter epoch；不能镜像原播放 generation，否则设备 ready 的迟到回执可能覆盖并发 clear 的增量，使后续电平永久失配。epoch 与采样起点共同拒绝 unmute 后才到达的旧声音。Host 先验证电平新鲜度；Client 按新样本身份记录本地 `playbackReceivedAt`，避免拿 Host 绝对时间与远程浏览器墙钟比较，同一旧样本的普通状态更新不得续期。local、visual 与 animation 回归已覆盖这两类控制竞争、两端时钟偏差和旧样本重复投递；真实输出与音频听感仍由设备测试分别验证。
- 真实输出验证：AVAudioEngine tap 的 bufferSize 是请求值，本机请求约 100 ms 时实际收到约 300 ms；以首样本时间判断窗口是否跨过控制重置点，以末样本时间判断新鲜度，避免缓冲时长加轮询延迟耗尽有效期。正式原生桥的预排队合成音验证有声、内部静音、恢复、mute/unmute、clear，原输入采样持续。真实豆包通话中，云端 `response.done` 后仍观测到本地播放驱动口型，随后自然结束归零；打断得到 `response.canceled` 并闭嘴。重连输入、卸载及恢复视觉插件时，同一供应商会话及配置保持，采样增长且无丢帧。该证据验证旁路与通话独立性，不等于逐音素同步或量化 AEC 效果。
- 画布布局与变换：Dialog 入场 `scale(.99)` 改变 `getBoundingClientRect()`，不会改变布局尺寸或触发对应的 ResizeObserver 更新；用该 rect 初始化渲染器会留下较小分辨率。初始化与重排使用 `canvas.clientWidth/clientHeight`；鼠标屏幕位置则通过当前 rect 换算到渲染器坐标，视线和命中共享这一换算。回归使用 1920×817 布局配缩放 rect，并覆盖后续尺寸变化与多个变换比例；不能以移除入场动画替代坐标系修复。
- 全屏画布与构图区（DSH `0.1.5-rc.2`）：用 CSS inset 缩小 canvas 来给控件留空，会把 WebGL framebuffer 的边界变成窗口内部的裁切线；`overflow:visible` 无法显示缓冲之外的角色像素。修复须让画布覆盖整个视口，把顶部、底部和聊天预留空间只用于模型比例与默认位置计算。构图 padding 变化不改变画布尺寸，须另观察容器 content box，拖动百分比也必须使用同一构图宽高，否则打开聊天后位移会偏离指针。真实拖动已核验角色跨过原底边后完整、超出窗口才裁切；animation 回归验证完整渲染尺寸、聊天中轴、逐像素拖动和悬浮恢复。
- 拖拽与切换：坐标转换沿用同一个 canvas 变换规则；只有模型命中区才能开始拖拽，固定首个 pointerId，超出点击阈值后不得再发 tap motion。取消、失焦、页面隐藏和销毁都须释放 pointer capture。模型切换同时隔离 fetch、舞台创建回执和 metrics，旧异步观察不能写入新角色画布；旧回调即使不影响图像，也会污染后续验收观测。`check-dsh-call-scene-animation.mjs` 用真实事件监听路径验证空白、右键、第二指针、CSS 缩放坐标、拖动与点击互斥、取消和清理。
- 悬浮透明区穿透：仅在渲染器中拒绝透明像素，浏览器仍保留矩形命中区。浮层须关闭空白祖先的 pointer-events，并以当前帧真实 alpha 生成 clip-path。扫描线合并须保留孔洞。CSS 轮廓使用小数布局尺寸，整数 clientWidth 在缩放下会产生边缘偏差。Canvas 2D 的 ImageData 从左上角开始。`check-dsh-call-scene-animation.mjs` 检查透明孔洞、alpha=1、小数 CSS 尺寸和清理。真实浏览器另查画面及指针送达。
- 视图切换与资源重试：常驻场景拥有同一个播放器。悬浮和沉浸切换只移动 canvas 并重算布局，保持动画进度。重试隔离旧加载与回调，使用新的舞台身份。错误入口须位于 canvas 上层，避免空画布遮挡。interaction 回归检查共享画布、失败重试和迟到回执。模拟电平验证动作状态限制，真实语音另行验证。
- 冷读与初始化：安装版 `sessionController.inspect(sessionId, signal)` 对已挂载 Session 返回事件副本，否则读取持久事件，不解析或恢复 Agent。Assistant 的 `status()` 与 `resolveExisting()` 都会进入 `prepareCandidate()`；已有 Main 没有活动 Agent 时通过 `sessionController.resolveAgent` 恢复（`create` 只用于尚不存在的候选 Session，见 KB-109 rc.3 补充），并可能修正标题。因此沉浸页初开借用既有 `status` 获取 Main 身份不能表述为完全只读；持续历史读取使用显式 `sessionId` 的 inspect，不循环初始化主会话。 独立进程的持久化冷读 inspect 会补内存合成结束事件；判断运行中 Host 是否空闲须联合真实运行状态，并核对官方 `readFrom(sessionId, 0)` 的持久前缀，不能单用合成 turn/end。只读媒体诊断脚本按此读取，不探取 Host 日志中的认证材料。`main/resolve` 还可能创建新的 Main 身份，不作为历史查询入口。
- Remote 子服务注入：真实沉浸页发送文字时，仅声明 `inject: ['remote']` 报 `cannot get property remote.session without inject`，仅声明 `remote.session` 又报 `cannot get property remote without inject`。访问 `ctx.remote.session.prompt` 必须同时声明 `inject: ['remote', 'remote.session']`，父命名空间与命名子服务各自受访问围栏约束；安装版官方 Chat Client 也同时声明两者。普通对象替身不会触发 Cordis 访问围栏，因此构建通过不能代替真实页面发送验证；原生 prompt 仍负责提交已有主会话，视觉 Host 不新增发送接口。
- 历史身份：Call 把转写保存为官方 `user/message` 的 plugin notice，事件角色不等于实际发言人。视觉投影只接受 `source.kind=user` 的人类消息、`assistant/message` 的 model 正文，以及来源为 `@dsh-plugins/dsh-call`、form=notice、有效 v1 `callRecord` 且符合转写协议的记录；不能凭“用户/语音助理”字样猜角色，也不能把 notice summary、工具、思考或模型上下文当作聊天。测试直接使用 Call 的真实 notice 生产函数，并注入其他来源、无元数据、错误版本和 relay，验证拒绝与原日志不变。Main 忙时未归档的转写可继续用现有实时字幕显示，不改变 Call 归档路径。
- 有界投影：当前返回最多 200 条、单条 12000 个 UTF-16 代码单元、合计 240000 个代码单元，只扫描最新 20000 个原始事件，并用 `hasMore` / `truncated` 标明截断。此限制约束投影与响应，不能声称 inspect 本身已分页；它仍可能读取完整会话。长期历史的读取成本必须与 UI 轮询频率一起评估。
- 静态资源：自注册 `webServer` 路由没有 Connection RPC 的自动认证门。EVA 仅提供包内 assets，限制 loopback Host 与同源请求，拒绝路径穿越、二次编码及软链接，限定 MIME 和文件大小，并使用内容 SHA-256 ETag 重验证；不接受浏览器提供的磁盘根目录或远程 URL。`check-dsh-call-scene-host.mjs` 已通过真实本机 HTTP 验证跨源拒绝、恶意路径、软链接、文件内容变化后缓存失效、HEAD、取消和禁用/重新启用。该来源策略面向本机 Web，不等于已支持远程网关部署。
- 证据来源：同版 `dsh-api-session-controller` 的 inspect 类型与实现、`dsh-client-connection` 的 RPC 认证注册、`dsh-host-webserver` 路由契约；本仓库 Assistant coordinator、Call notice 协议及上述回归脚本。该条目未把隔离测试视为真人语音、角色渲染或远程访问的端到端验收；整体实现见 [EVA 角色与窗口](../../archive/dsh-call-visual.md)。

- DSH `0.1.2-alpha.3` 的真实 `SlotOutlet` 在槽位内容外渲染 `div[data-slot]`，样式为 `display: contents`。它不参与 flex 布局，但仍是 DOM 父节点；工具栏用直接子代选择器隐藏按钮会漏掉槽位提供的沉浸入口。控制样式须覆盖包内控件类的后代，预览夹具保留真实锚点结构；`check-dsh-call-controls.mjs` 验证嵌套按钮收起时同样不可。

## KB-075：内置接入技能与自动升级须分别证明可加载、隔离和恢复

- 适用版本：DSH 0.1.2-alpha.3、Home Assistant Core 2026.9.1、Xiaomi Home v0.4.7，macOS 本机链接插件。
- 同步首表单必须按实际 HTTP 回执验证：v0.4.7 的 async_step_init 返回 step_id=config_options，并不返回 init。真实 Main 的 sync 在首表单报“未支持的配置步骤”；原隔离测试因手写 init 而全部通过。故障版本的 optionInput 白名单及 update_devices 分支均使用 init；测试通过不能证明真实云端导入可用。应以真实表单形状验证首步及完整后续流程，明确区分已导入设备登记、云端同步和自动维护恢复。现已按 config_options 和完整有序流程修复；真实同步已返回新增 0/移除 0，失败回执包含白名单步骤与字段，并转维护技能。
- HA unavailable、未知开关状态和实物离线不是同一事实：加热器原始 climate 状态 unavailable 被投影为 unknown/available=false，Main 随后断言实物离线；用户同时确认米家 App 可控。诊断须保留原始状态、来源和报告时间，核对登记身份、集成状态及针对目标的日志，不由 HA 单一状态推断断电或 OAuth 失效。同期历史 MIPS 断连缺少目标设备关联，不能冒充本次根因。状态投影复现、实际 HA 只读回执及原 Main 文字构成回归证据；物理控制仍另行验收。
- 状态查询不等于刷新上游：实际安装的 Xiaomi Home v0.4.7 使用消息订阅维护设备状态，MIPS 连接恢复触发云端设备全量刷新，HA 实体不轮询；Home 的 get_states 只读 HA 已有状态。本次设备在 MIPS 断连约 11 秒后更新缓存并恢复实体，符合重连刷新路径；用户操作也在同一时段，不能唯一归因于其中一项。非同时采集的 cache online=true 与先前 HA unavailable 不能证明实时传播矛盾。设备级诊断须区分采样时间、缓存来源和主动刷新能力，不用重复 get_states 代替上游校准。
- 诊断输出还须区分 button 的动作时间与设备状态：button unknown 是最近动作时间未知，不是 unavailable。真实 Main 曾在同一回答中说“8 个实体全部可用”和“button 不可用”，并由单次新时间戳推断持续刷新正常；工具应直接给出分类计数及 continuousRefresh=not_verified，不依赖模型自行修正矛盾。已在原 Main 再次调用新诊断验证：最终正确区分 7 个已知设备状态、0 个 unavailable、1 个动作历史未知，并明确持续刷新未验证；不能只检查调用了诊断工具。
- 有界重载只适用于已核验身份、未禁用且已加载的目标 Xiaomi Home 集成；HA Core 的 reload 回应仅有 require_restart，不能作为设备恢复证据。提交前记录、同一目标连续两次回读、未知结果不重放及恢复后冷却须由 Host 执行，不能只写在提示词里。同一集成的另一台设备健康不能解除目标的未知恢复记录；回归覆盖丢失 HTTP 回应、取消、宿主重启、配置/实体身份变化以及健康后再次故障。运行流程见[状态诊断与恢复](../../../packages/dsh-home/skills/mihome-manage/references/diagnostics.md)。
- 原 Main 排障须核验实际参数和终态：home_setup 返回正确地址，模型临时脚本仍写死旧 8123 端口而连接失败；该错误不能反证 HA 不可达。同步失败后事件显示下一步模型等待约 123 秒无输出，随后 aborted/user；这不等于模型主动放弃或维护工具缺失，实际请求头已包含 plugin_maintenance。长上下文是潜在影响因素，缺少本次 HTTP 回应时不借用旧 503 作直接归因。诊断/技能缺口及回归要求统一见上述排查记录。
- 运行 SOP 只维护在 [mihome-manage](../../../packages/dsh-home/skills/mihome-manage/SKILL.md) 与 [dsh-plugin-maintain](../../../packages/dsh-assistant/skills/dsh-plugin-maintain/SKILL.md)。插件通过 `ctx.skills.register` 声明 directory resourceBase，使用 Cordis effect 注销；原 Main 已实际从技能目录加载 mihome-manage，并通过 read 读取包内引用文件。文件存在或页面菜单显示不能代替模型资源读取证明。
- Cordis 异步插件 apply / inject 回调只能兑现为 void 或 disposer。返回一个普通执行器对象会触发 Invalid effect，已登记贡献随后被撤销；函数内部曾调用 register 不等于插件最终加载成功。使用真实 Cordis fiber 等待加载并检查工具/技能，再验证 dispose 后两者移除，不能用不检查返回值的对象替身覆盖这一契约。
- DSH 结构化工具输出必须是无损 JSON，包含值为 undefined 的可选字段也会被拒绝，即使 render 能 JSON.stringify。维护状态统一用 null 表示未产生的检查、错误和版本；prepare 已落盘而回执被拒绝时，只查询 status，不重复创建。回归检查输出往返 JSON 后结构完全一致。
- 独立升级用 `Agent.runMaintenance` 占用真实空闲边界；仅观察 status=idle 不阻止下一条输入并发进入。通话准备入口同步占用，已有准备、通话与清理均阻止启用。独立进程保存阶段并负责加载失败后的源码恢复，详见包内执行器契约。测试覆盖候选失败、源码冲突、部分应用恢复和并发修改保留。
- 隔离检查的两个实测陷阱：Seatbelt 同一规则中的多个路径条件须用 require-any 表达并集；Node / esbuild 还需读取路径祖先目录。只允许指定目录本身读取，不开放其余文件内容。复用软链接依赖会改变 esbuild 生成文件中的路径，导致原本通过的构建一致性检查失败；候选和封存目录改用独立依赖副本，全部原检查保持执行。
- macOS 拒绝进程在现有沙箱内重新 sandbox_apply。外层升级检查已实际运行所有 Home 专项和 npm run check；执行器自测在外层沙箱内验证“嵌套替换被拒绝”，常规运行则验证可启动隔离进程、私有文件不可读、封存源码不可写。不能将嵌套失败改成无隔离降级。
- 真实净化器注册表中包含尾随制表符的展示名称。将 HA 展示名称直接套用用户配置严格校验，会导致单个诊断传感器阻止整个设备登记；真实工具错误应提供可定位字段，名称清理与稳定身份必须分开处理。回归应使用实际异常展示元数据，不根据正常手写名称样本宣称全设备可接入。
- 原 Main 已实际完成候选编辑、隔离 validate、排队 activate、宿主重启及加载证明，并自动收到维护结果继续设备登记。自动开发仍须审查原状态与组合意图：摇头字段曾错误反转显式开机；去掉冗余服务步骤后，目标已满足也必须保留 expected，让控制层返回 unchanged。运行规则和案例边界见包内维护技能。
- 验证来源：已安装 dsh-skill / dsh-agent 类型与实现、原 Main 工具和资源读取回执、check-home-devices / check-plugin-maintenance 及完整封存候选检查。设备登记、实物控制、真人语音和自动开发链的具体完成情况另见本次验收记录，不由隔离通过推断。

## KB-076：持续“深度求索中”须区分请求等待、输入丢失和上游拒绝

- 适用版本：DSH `0.1.2-alpha.3`，官方 `deepseek-official` 适配器。
- 症状与已验证边界：原 Main 的文字和语音指令均已领取，持久记录存在 `step/start` 与 `user/message`，持续等待期间却没有 `assistant/chunk` 或 `tool/call`，最终以用户取消结束。同期无历史、无工具的官方接口最小请求返回 HTTP 503、`service_unavailable_error` / `Service is too busy`，证明存在独立于主会话内容的上游异常；没有取得原 Main 的 HTTP 响应时，不把这个探针当作每一条历史请求同因的直接证据。
- 契约：Agent Loop 在进入适配器之前记录 `request/header`，相同 Header 后续可以复用而不新增事件；它只能证明已组装请求，不能证明 HTTP 已派发或服务端已接收。适配器默认 `streamIdleTimeoutMs=300000`，SSE 注释等传输活动可以刷新空闲计时；该设置不是首 token 或整轮完成的硬性期限。“深度求索中”也不证明已经收到推理内容。
- 总用时与流中停顿：Web 的“用时”弹窗表示本轮总用时，须与首 token 用时及 reasoning 块分别核验。已完成的 Flash / Off 问候样本在约 2.25 秒收到首段正文，随后正文事件间隔 48.364 秒，总用时 55.863 秒；没有 reasoning 块和工具调用。该证据定位的是流输出中途停顿，不能将总用时称为思考时间，也不能仅凭接收事件断定上游、网络或宿主中的唯一故障位置。
- Off 与复现边界：真实 DeepSeekAdapter 的离线线协议检查确认 Off 发送 `thinking.type=disabled`；即使请求 Off，注入响应的 `reasoning_content` 仍完整转换为 reasoning-delta，解析器不按等级过滤它。官方接口 Low 公开题返回推理 Token，原 Main 的 Off 短问候正常完成。获授权重放完整问候输入及原始输出上限，两次均未复现长停顿；输入 Token 一致但缓存与服务端负载并非原故障状态，因此只能排除必现故障，不能反推原来 48 秒的内部活动。
- 缓存与修改归因的反证：完整输入重放可能比原请求命中更多缓存；可用无内部材料的虚构工具及长文本作体积对照，并以供应商 usage 确认实际缓存命中，而不是仅凭随机标记声称未命中。已验证 76 个虚构工具、约 3.56 万输入 Token、零缓存命中仍约一秒完成。比对安装文件时先验证官方同版本发布包完整性；本次适配器、Agent Loop、Session 的核验文件完全一致，Chat UI 的全部差异精确匹配已登记的语音展示补丁，正反向哈希及现有 chat 回归均通过。这些结果排除对应的必现解释，不代替故障当刻传输和宿主遥测。
- 清理后的输入体积：以原生 `foldSurface` / `deriveEventMessage` 重放请求边界，确认旧聊天是否仍在实际消息中。已验证 `/new` 后只剩清理标记、新输入、运行时规则和重新注入的技能目录，而系统提示与完整工具定义仍在 Header 中；仅一句问候仍可有数万输入 Token。将供应商 input/cache/output 与模块字符数分开，不用磁盘历史条数或聊天区可见旧消息判断清理失败。
- 排查规则：先读取原始持久事件，避免冷加载补写的内存结束事件掩盖未完成事实；再核对 Main 活动状态与 Inbox。用当前配置端点的有界最小请求区分 DNS/TLS、认证、上游拒绝和主会话材料问题，只保留状态、耗时与脱敏错误，不输出凭据、身份标识或会话内容。不要因等待就清空历史、创建替代 Main、重放设备写入或推断设备执行成功。
- 恢复验证：经原 Main UI 发送明确禁止工具的纯文本探针，取消后同时验证页面退出等待、持久 `turn/end` 与 Main idle / Inbox 空。取消成功证明调度可恢复，不代表上游已经恢复。
- 证据来源：安装版 `dsh-agent-loop` 的 `buildRequest` / `step`、`dsh-llm-deepseek` 的 `streamWithConnection` / `parseSse` / `resolveAdapterOptions`，原 Main 页面与持久事件、官方接口最小请求回执。

## KB-077：米家窗帘的主控制实体与开合语义必须分别核验

- 适用版本：Home Assistant Core 2026.9.1、Xiaomi Home v0.4.7、Home 插件设备目录。
- 症状与实际缺口：客厅与卧室窗帘已在 HA 中，但 `home_devices` 只拿到 `switch.*_motor_reverse`（电机反向）与 `select.*_motor_calibrate`（电机校准），返回 `capabilityGaps[{domain:"cover", reason:"unsupported_entity_domain"}]`，既不能登记也不能控制。这不是设备未接入，而是插件只识别 light/climate/fan/switch/number/select/sensor 域，`cover` 域整体缺失。进门台灯同批接入但属标准 `light` 域，只需登记，不能与窗帘混为一类缺口。
- 真实实体形状：`zhiee.curtain.bjcl1` 在本机注册表中同时暴露 `cover.<id>_s_2_curtain`（`supported_features=15`）、`switch.<id>_motor_reverse`、`select.<id>_motor_calibrate`、`select.<id>_toggle` 与电池 sensor。主控制必须取 cover 实体；电机反向是配置实体，当成控制入口会得到相反的开关语义。注册表实体顺序不可依赖，不能以“第一个可用实体”确定主控制。
- 简化边界来自用户指令：只适配开合，不实现位置百分比、停止与倾斜。HA 的 cover 状态本身就是 `open` / `closed`，运行中为 `opening` / `closing`；直接投影不做 on/off 翻译，开合目标与回读值一一对应，运行中状态不会被读成已完成。设备声明但未适配的能力位以 `capabilityGaps.unmappedFeatures`（本例 12）原样上报，不静默丢弃，也不按商品名补出位置能力。
- 回归的证伪要求：新增 `scripts/check-home-cover.mjs` 在隔离 HA mock 中覆盖发现与缺口、登记与默认目标、只开合、幂等、非法参数（on/off、toggle、stop、percentage）、运行中状态、缺失回报、写入失败、取消、不可用、实体改名与生命周期。夹具必须让电机反向实体先于 cover 出现，否则“取第一个可用实体”的缺陷不会被发现；本检查经变异测试逐项确认（去掉 cover 分派、放宽参数、错误期望状态、去掉主控制优先级、去掉 curtain 类别、忽略缺口位、忽略声明能力、未知状态当目标），未被检测到的变异须先修夹具而不是放宽断言。
- 维护范围边界：自动维护只允许改 `packages/dsh-home/` 与新增 `scripts/check-home-<能力>.mjs`；把知识库文档写进候选会被拒绝为“超出 Home 适配范围”，可复用契约应沉淀在包内 `skills/mihome-manage/references/integration.md`，本条目由人工在原仓库补写。
- 验证来源：本机 HA 注册表与状态只读回执、隔离检查与变异测试；实物开合仍待用户明确请求时另行验收。

## KB-079：Preset 配置删除不代表现有会话工具立即卸载

- 适用版本：`@deepseek-ai/dsh-agent-presets@0.1.2-alpha.3`。其他版本须重新核验 standing composition 生命周期。
- 症状：外部 MCP 服务已卸载且 Preset 配置块已删除，但已有 Main 可能仍持有旧工具注册；配置清理、服务进程停止与实时工具注销是三个不同状态。
- 根因：Preset 的 composition 文件变化决定后续新 generation；已有会话继续引用原 generation，已替代的 standing subtree 保留至宿主进程退出。读取配置文件或 composition inventory 不能替代当前会话工具列表。
- 持久规则：卸载验收分别检查激活配置、安装文件/数据、服务进程与当前会话 registry；未读取 registry 时明确保留该验证边界。不要为了宣称清理完成而默认重启 DSH、干扰现有会话。
- 验证：GBrain 清理中精确删除 Preset 块，确认安装和测试库不存在、匹配进程为零、DSH 宿主仍运行；未取得 Main 实时工具列表，因此不宣称已观察到工具注销。generation 行为由已安装包 README 的 Context interface 与 Limitations 核实。
- 证据来源：已安装 `dsh-agent-presets` 官方 README、包版本及本机卸载回读；不是通过重启或会话切换完成的实机注销测试。

## KB-080：插件更名必须同时处理安装引用、身份组合与持久标识

- 适用版本：DSH `0.1.2-alpha.3`，本仓库 Super DSH 更名与产品拆分。
- 契约：包目录、npm 包名、Host Loader ID、Client 注册 ID、Assistant Preset 的身份 import 和历史任务来源不是同一个标识。只改展示名或安装包不能完成迁移；已有主会话的托管身份组合仍可能引用旧包，历史任务也仍携带旧来源。
- 迁移规则：通过官方 `dsh plugin` CLI 更新 Profile 依赖，只迁移本仓库拥有的启停覆盖项和通过严格形状校验的 Assistant 身份 import；配置键、数据库位置与主会话身份保持稳定，历史任务来源按明确的旧标识识别。不直接编辑 Loader 生成配置，也不重建 Main。实现与回归见 `scripts/migrate-super-dsh.mjs`、`scripts/check-assistant.mjs`。
- 拆分规则：内容运营持有收藏浏览器数据，工作台持有投递数据库；投递通过可选 `workbenchCapture` 服务调用。真实 Cordis 生命周期验证表明，提供方卸载时必须清除消费者保存的回调，重新启用时重新绑定，否则消费者会持有已经关闭的存储实例。独立浏览、依赖缺失、重连与持久幂等均由 `scripts/check-product-split.mjs` 验证。
- 界面验收：Market 启停可能要求整个 Web Client 重载，设置弹窗关闭属于该流程。应检查重载后的导航与 Host 启停状态，不能等待原弹窗继续存在。实际 Web 验证覆盖三页切换、工作台关闭后内容运营独立显示，以及工作台重新启用后原数据恢复。
- 证据来源：已安装 DSH CLI 与真实 Cordis、隔离迁移及失败路径回归、本地 Web Profile 更名后的导航和设置操作；不以这些结果代替抖音、小红书在线登录或媒体播放验收。


## KB-081：工作台即时搜索须覆盖中文子串与派生标题更新

- 适用版本：本仓库工作台，Node 26 内置 SQLite FTS5，DSH `0.1.2-alpha.3`。
- 症状：标题为“自媒体账号起号方法”时，搜索“自媒”没有命中；详情已显示修订后的标题，关联投递仍可能按旧标题命中。
- 根因：FTS5 的 `unicode61` 将连续中文作为整体词元，不能承担逐字输入的子串匹配。投递展示标题又来自建议或关联记录，只刷新直接修改对象的索引会遗漏这个依赖。
- 持久规则：全文匹配与字面子串匹配合并去重，保持类型筛选、结果上限和多个关键词的 AND 语义；百分号不作通配符解释。派生投递标题的索引在来源创建、修改、删除、恢复与建议变化时更新，打开旧库时重新建立该派生投影。原文保持不变。
- 验证：`scripts/check-workbench-model.mjs` 覆盖中文片段、多词组合、百分号与引号字面量、已关闭项默认排除、换空间后旧编号可搜和标签改名后重建索引。隔离浏览器验证“自媒”能同时返回记录和投递，并可用方向键与 Enter 打开结果。
- 浮层契约：Base UI 1.8 的 `Autocomplete.Empty` 在有结果时只清空子节点，仍保留用于播报的根节点；内边距应放在子节点上，否则空容器形成额外空白。不要隐藏或卸载这个 live region。Cmd+K 应同时设置展开状态与焦点，单独调用 `focus()` 无法在输入框已持有焦点时重新展开。
- RC.2 激活焦点：Assistant 应用切换使用逗号分组选择器找到 DOM 顺序中的首个匹配元素；`data-app-autofocus` 写在后面的元素上并不获得优先级。仅移除搜索的 `onFocus → setOpen(true)` 只能隐藏症状，焦点仍停在输入框。阅读型工作台在最外层 `main` 上声明 `tabIndex=-1` 和 `data-app-autofocus`，使宿主直接聚焦容器；不通过 blur、定时抢焦点或取消 Tab 可达性处理。`check-workbench-client.mjs` 使用宿主原选择器核验落点；正式页面进入与切换亦需分别验证。
- 证据边界：上述为真实领域逻辑的内存库回归与实际客户端的隔离验收，不证明模型提炼质量或正式宿主已加载新代码。

## KB-082：历史列表的软删除范围必须贯穿派生查询

- 症状：工作台删除一个动作后，整个历史页面显示“暂无记录”，无法从历史恢复。
- 根因：`records/list(includeDeleted: true)` 正确读取了软删除动作，但随后用只允许活动记录的 `isActionExecutable` 装饰每条结果；该调用抛出 `not-found`，使历史依赖的并行读取整体失败。客户端又将加载失败渲染为无数据。
- 规则：历史只读投影可以包含删除记录；执行资格仍只对活动动作求值，不能为展示历史而放宽执行路径。加载失败必须显示错误和重试，不得与空集合合并。
- 验证：旧模型检查已随重设计删除；新模型由 `scripts/check-workbench-model.mjs` 覆盖依赖已删除项被拒、删除不复用编号和标签使用数排除已删除项，`check-workbench-client.mjs` 覆盖所看的项被删除时详情保留并提示。隔离浏览器完成新建动作、删除、撤销、历史列表读取和从历史恢复；正式宿主装载另行验收。
- 适用范围：当前工作台领域/RPC 与客户端；证据来自实际内存库领域调用和客户端交互，不涉及 DSH 版本特有行为。

## KB-083：详情切换到表单时不能复用正在激活的按钮

- 症状：点击工作台类型详情中的“创建新版本”，没有停留在编辑表单，直接生成了一个内容未变的新版本。
- 根因：详情和编辑表单返回同类型、同位置的 React 节点，页脚按钮被复用。点击回调切换视图后，原来的普通按钮已变成关联新表单的提交按钮；同一次原生点击随后执行了新的默认提交行为。仅在旧视图声明 `type="button"` 不足以保证安全。
- 规则：语义不同的详情与表单使用独立的 React 节点身份；打开编辑只改变客户端视图，写入必须来自新表单的显式提交。不要靠额外确认框或延迟提交掩盖节点复用。
- 验证：隔离浏览器复现自动生成新版本，修复后先停留在表单，再编辑并显式提交成功。当时的工作台客户端回归（随 2026-10 重设计删除）挂载真实客户端、React/Radix 和内存领域服务，断言打开时无写入、旧按钮已卸载、提交仅生成一版、取消不新增版本，并覆盖分类项冲突后保留草稿与恢复。
- 适用范围：React 客户端的详情/编辑视图切换，不依赖 DSH 特定版本；正式宿主装载仍须单独验证。

## KB-084：列表选中态不能作为表单详情就绪的依据

- 症状：工作台投递切换时短暂出现空表单或上一条表单；仅查看并切换，也可能产生“未保存更改”，之后返回仍显示空值而非整理建议。
- 根因：列表先返回便形成选中对象，详情请求尚未完成时已渲染共享表单状态。离开页面又无条件将当前表单写入所选记录的草稿缓存，导致未初始化或属于前一条记录的值被当成人工编辑；详情返回优先读取缓存，进一步遮蔽正确建议。
- 规则：可编辑表单须同时满足选中记录与已读取详情身份一致；未就绪只显示加载或可重试的错误。草稿由实际编辑事件产生，不能由“查看、离开、缓存命中”推断编辑意图。异步读取取消和用户草稿保护必须同时成立。
- 验证：真实 React/Radix 与内存 Domain 回归控制详情返回时机，覆盖初次加载、快速往返、过期响应、读取失败重试、未编辑不变脏及实际编辑跨记录保留。隔离浏览器核验往返后标题/摘要与建议一致，状态仍为待确认。
- 适用范围：工作台列表/详情异步加载及草稿缓存，不依赖 DSH 特定版本；隔离验收不代替正式宿主验证。

记录页补充验证：跨页复用列表状态时，旧集合可能在新页加载失败后继续留存；旧详情也可能与当前选择不一致。自动选择和列表投影必须按实体类型筛选，详情投影必须校验记录 ID，不能因已有 `detail` 对象就优先展示。未成功读取的集合不显示上一页数量。真实浏览器复现“记录列表失败却显示投递数量”及窄屏详情错位后，回归覆盖列表失败→重试、详情未就绪禁止编辑、详情失败返回/重试与编辑草稿跨记录保留。

重复选择补充验证（2026-09-25）：筛选隐藏再恢复当前记录后，点击同一行会触发选择处理器，但 selectedId 没变，详情读取 effect 不会重跑；若此时无条件清空 detail，页面会永久停在读取中。选择及搜索跳转到相同 ID 时保留已读取详情，只有目标变化才清空；显式重试仍走刷新依赖。当时的客户端回归覆盖筛选为空、恢复后重选当前记录、搜索跨标签筛选跳转与失败重试。适用 React 工作台客户端，不依赖 Host 版本。

## KB-085：独立 Cordis Context 的清理入口是所属 Fiber

- 适用版本：DSH `0.1.2-alpha.3` 所带 `@deepseek-ai/cordis`。
- 症状：隔离工作台预览收到停止信号后抛出 `attachmentContext.dispose is not a function`，附件临时目录清理未执行。
- 根因：独立 `Context` 没有 `dispose()` 方法；其根执行范围由 `ctx.fiber` 持有。`ctx.plugin()` 返回的插件 Fiber 同样提供异步 `dispose()`。
- 规则：关闭独立测试 Context 时等待 `ctx.fiber.dispose()`；只卸载某个插件时使用该插件返回的 Fiber。不要照搬其他版本框架的 Context 清理方法。
- 验证：依据已安装包 `src/context.ts` 和 `lib/types/fiber.d.ts` 确认契约；当时的工作台隔离预览改用根 Fiber 后，实际启动、请求与 SIGINT 退出成功，退出码 0，清理流程继续完成。该结论不代表正式 DSH 已重启。

## KB-086：Select 隐藏表单节点须包含在局部定位包装内

- 适用范围：当前工作台，`@radix-ui/react-select` 2.3.7；浏览器布局行为，不依赖 DSH Host 版本。
- 症状：展开动作依赖后，选择目标或聚焦循环依赖错误会把顶部导航卷出视口，底部露出根渐变。1440×1024 下根容器的 scrollHeight 达到 1225 px，scrollTop 达到 132 px；其余面板本身高度正确。
- 根因：Radix Root 在表单内会自动生成绝对定位的隐藏 Select 作为其 children 的兄弟节点。原包装只包含 Trigger，隐藏节点在面板滚动区外寻找定位祖先，使根容器产生本不应存在的滚动范围。`overflow:hidden` 仍允许焦点触发程序化滚动。
- 规则：用 `position:relative` 的本地包装包含整个 Select Root，让隐藏表单节点和 Trigger 共享局部定位范围；保留 primitive 的表单及无障碍行为，不移除隐藏控件、不截断错误焦点、不手写 Select 内核。
- 验证：实际浏览器重放展开依赖→选择关系/目标→循环拒绝及错误聚焦。修复后根 scrollHeight=1024、scrollTop=0，导航 y=0、内容 bottom=1024；390×844 下导航仍固定、内容覆盖全宽，关系/目标控件同为 x=21…370、高 46 px。对照源码 `Select`/`SelectBubbleInput` 与修复前后 DOM 几何确认；JS DOM 回归不能替代此布局验证。


## KB-088：Main 修改正在读取的规则结构会阻断自身后续步骤

- 适用版本：DSH `0.1.2-alpha.3` 与当前 Assistant 上下文模块实现。
- 症状：文件编辑工具已成功删除一个规则模块，随后 turn/end 报“Assistant 规则文件无效；结构修改后请构建并重新加载插件”，语音也因绑定失败结束。
- 根因：每步请求重新读 rules.json，而 package.json 声明已经由旧 Host 导入；两者数量和结构不一致。模型尚未执行构建便无法进入下一步。该次 userProfile 删除还遗漏了构建器必需键与配置初始化的直接读取，因此单独重跑构建也不能修复。
- 规则：结构修改在隔离候选中同步处理声明、调用方、构建与回归；自维护由外部执行端在空闲边界部署，不能从待修复的 Main 内承担恢复职责。Home 的自动维护器不是通用部署器，不通过提权直写运行源码替代隔离。
- 运行防护：Assistant 只整体采纳合法的规则热更新。已有运行实例保留最近有效版本并报告拒绝原因；严格预览仍失败。冷启动无有效基线则失败，不能用空规则启动。恢复兼容正文可自动恢复；结构部署仍必须重载。
- 验证：原始持久 tool/result 证明提权后的 edit 成功，随后 turn/end 记录结构错误；当前源码复现两条规则对三条声明。check-context-modules 在隔离包中验证结构删除、半写 JSON、文件缺失、非法文本、严格预览、冷启动拒绝及恢复；check-assistant 验证旧 userProfile 不进入设置，保持身份与工作区约束。
- 实机验收：构建与完整检查通过后，从外部在空闲且无通话时重启 Host；原 Main 的新请求携带维护边界且不再含旧 profile 段，DeepSeek 已返回消息、加载维护技能并继续调用配置核对与 OpenViking 读取工具。消息在页面显示不等于已提交，须以持久化 user/message、request/header 和模型或工具事件确认恢复。

## KB-089：时间上下文需检查消息来源，日报错日不等于时钟错误

- 适用版本：DSH `0.1.2-alpha.3` 安装版。
- 已验证契约：官方 `dsh-time-context` 是可选插件，在 `agent/pre-step` 追加来源为 `time-context` 的持久 user-role 快照，不写入 system header；只检查 `request/header.system` 不能证明没有时钟。默认每步注入，正数 `refreshIntervalMs` 可能跳过紧邻的新请求。时区来自当前轮 Host 校验后的 `user-rpc.clientTimeZone`；配置时区只作显示回退，缺失或混合来源时官方正文仍要求澄清。
- 排查证据：日报争议对应的持久事件带有 `Asia/Shanghai` 客户端时区，但没有上述时钟快照。模型曾主动调用 `date` 并正确报告本地日期，之后仍把用户自述、执行证据日期和凌晨日报归属混用。因此自动时钟与归档策略须分开验证，不能把全部问题归因于缺少日期。
- 验收方法：检查真实请求对应的有效消息与快照来源；分别覆盖跨午夜、快速连续输入、缺失时区的语音输入，以及用户明确纠正日报日期。用户自述可注明来源直接记录；助手声称自己完成的操作才依赖工具回执。历史目录修改时间不能单独证明某项工作在当日完成。
- 实现与依据：Assistant 管理的 Agent preset 固定加载官方 `dsh-time-context`，显式设置 `refreshIntervalMs: 0`，因此每个模型 step 都采样到秒级时间；不增加界面、定位、日报分界或减少确认规则。安装包 `dsh-time-context/README.md`、`lib/index.js` 和 Main 持久事件构成契约与验收依据。伙伴系统后 Main 退役，同一配置改由伙伴的 DSH 引擎给 Eva 与每位伙伴的会话挂载，见 KB-226。

## KB-090：Inbox 原位替换不等于任务取消，异常轮次也不保证续跑队列

- 适用版本：DSH `0.1.2-alpha.3` 起。下文的调度修复原由 `patches/dsh-queue-recovery.json` 管理，P6（2026-11-05）随零补丁删除：伙伴会话改由协调层负责（KB-227），普通项目会话的失败续跑与重启保留保留为一份默认不应用的可选补丁（KB-230）。
- 症状：输入框仍显示待发送任务，语音任务列表却为空，Call 账本记录 canceled。原生 `Inbox.replace()` 的单个 splice 同时删除旧消息、插入相同 ID，并携带 `outcome: canceled`。旧 Call 投影先登记 inserted，再处理 removed，使旧项的取消覆盖了新项的 queued。修复先处理移除再处理插入，并依据原生排队/领取证据纠正旧误取消账本，不重新投递。原位替换不能证明用户取消，也不能据此确定操作者。
- 验证：安装版真实 Session/Inbox 的隔离实例依次 append、同 ID replace，原生 nextTurn 仍包含该 ID，旧 Call 投影却为 canceled；实际 Main 的持久事件具有相同结构。`check-call-task-controls.mjs` 覆盖原位编辑、不同 ID 替换、纯删除、先领取后修复、跨队列移动、对账及恢复请求去重。
- 独立调度边界：未打补丁时，AgentLoop.turn 记录 error 后抛出，kick 收束至 idle；只有 wakeRequested 才再次启动。正常运行期间 followup 不设置此标志，因此既有 next-turn 可留在 Inbox 而不开始。修复复用官方模型重试，在失败轮次结束后以 1 秒、2 秒间隔继续后续输入，连续三轮异常暂停余量。取消、卸载或空队列终止等待，不重做失败轮次。`resumeQueued()` 与 `queueRecovery` 是受控补丁的本地扩展，不是上游通用契约；语音查询公开等待/暂停状态，明确请求通过 `dsh_resume_tasks` 恢复。
- 重启边界：原生生命周期卸载调用 cancel 时默认清空 Inbox，实机重启会取消尚未领取的任务。补丁在 disposed 时保留 Inbox，仍取消正在运行的信号；冷恢复保留队列，显式继续才唤醒。不能把因重启产生的取消推断成用户主动取消，更不能自动重放已领取的设备任务。
- HA 证据边界：环境探测 `/api/config` 成功不代表设备实体均已出现。旧 home_lights 的单个 404 会使整次列表失败，且错误缺少实体路径。修复仅在本次环境恢复后有界等待实体出现并脱离 unavailable/unknown，保留逐设备结果及 404 实体身份；控制发送后不再进入启动等待或重发。启动后恢复正常支持暂态假设，但不能事后坐实集成加载延迟。
- 零补丁后（2026-11-05，P6）：`resumeQueued()`、`queueRecovery` 与补丁里的卸载保留随 `dsh-queue-recovery`、可靠性补丁一并删除。官方 `0.2.1-rc.3` 仍是：异常轮次后不续跑 Inbox、Host 卸载以 `cancel({ kind: 'disposed' })` 清空 Inbox（持久记为 `outcome: canceled`）；只有 `cancel(cause, { keepInbox: true })` 是官方选项。伙伴会话的失败后续、连续失败暂停、停止保留和重启后保持暂停由伙伴协调层负责（KB-227），回归为 `check-partner-queue.mjs`。Call 保持需求基线的实现，仍把语音任务直接写进主 Agent 的 Inbox，伙伴第一期不接入（A-123）；依赖补丁版 `setQueuePaused` 的 `check-call-task-controls.mjs` 已移出 `npm run check`。
- 回归与回报：`check-queue-recovery.mjs` 执行安装版驱动与真实 Session/Inbox，验证失败后下一输入准确领取、连续异常暂停及取消。`check-home-readiness.mjs` 验证实体迟到、不可用恢复、部分列表、超时、401、取消及丢失写响应不重放。语音受理回执提供 `executionConfirmed: false`；失败结果保留家庭请求 HTTP 状态与模型 503/429 分类，不回传潜在敏感原始错误。
- 实机验收边界：Host 加载修复后，Main 的 `home_lights` 只读调用返回两项有效 HA 状态且轮次 completed；没有发送设备控制，冷启动迟到场景由隔离回归验证。当前灯具状态不能倒推历史时刻的物理状态。“语音网络积压”由语音 WebSocket 发送缓冲阈值触发，不能仅凭 HA 的失败和后续成功把两者归为同一故障。
- 证据来源：Main 原始持久事件、当前 `packages/dsh-call/dsh/bridge.js`、`packages/dsh-home/dsh/{environment,home}.js`，以及安装版 `dsh-agent`、`dsh-agent-loop` 和 `dsh-api-session-controller` 实现。


## KB-092：升级宿主须同时迁移会话契约与插件账本

- 适用范围：`0.1.2-alpha.3` → `0.1.5-rc.2`；本节记录 2026-09-20 的升级前契约核验，后续宿主切换与验收另按发布流程核对。
- 已确认契约断点：新版 Session 没有公开 `events`，通过 `snapshotEvents()` 读取；Call 的任务投影、Workbench 的轮次鉴权及 Assistant 维护恢复仍访问旧字段。`sessionController.inspect()` 返回的 `SessionInspection.events` 仍存在，不能批量替换所有 `.events`。
- Surface 不变量：V3 替换对象要求 `startSeq/endSeq`，旧 `start/end` 被拒绝；普通替换不能消耗首个系统消息。Vision 的历史图片替换与 Assistant `/new` 都需适配，后者还必须保留受保护头节点。
- 外部账本边界：官方 V2→V3 转换插入系统消息并重排事件序号，只重映射明确列出的同产物引用。Call 独立持久化的 `resetSeq`、`resultEventSeq` 不会自动同步。升级测试须覆盖已有重置边界、未完成任务与待播报结果，以稳定消息身份重新关联；不能把序号错位当作用户取消或自动重放设备任务。
- 本地扩展边界：三组 `patches/dsh-*.json` 均锁定旧版；当前安装文件与其 `afterSha256` 一致。目标标签没有聊天 `conversation.chat.presentation` 扩展、问题 carrier 的 `previewAnswer` 或 Agent 的 `resumeQueued`。必须分别评估迁移或上游替代，不能直接移除补丁围栏。
- 零补丁后（2026-11-05，P6）：上述三个扩展点都不再使用：伙伴聊天自己展示与排队，提问由伙伴卡片承载，队列恢复归伙伴协调层（KB-227）；补丁清单与围栏已删除。
- 验证规则：目标宿主、Profile、插件构建、仍在使用的补丁（P6 起默认没有，见 KB-230）与插件数据须形成同一验收和回退单元。已有静态检查及旧版真实 Session 测试不能证明目标版本兼容；先在独立数据副本验证迁移、失败恢复、禁用重启和前端实际交互。
- 证据来源：官方 `dsh-v0.1.5-rc.2` 的 `packages/core/session/src/{index,surface}.ts`、`packages/api/session-controller/src/index.ts`、`packages/session/session-format-v2-to-v3/README.zh.md`；本项目 `packages/dsh-call/dsh/bridge.js`、`packages/dsh-workbench/dsh/tools.js`、`packages/dsh-assistant/dsh/agent.js`、`packages/dsh-vision/dsh/index.js` 及补丁清单。入口见[官方资料索引](official-sources.md#015-rc2-升级前契约核验)。


### RC.2 隔离验证补充

以下为切换前的隔离安装包实测与同标签源码事实。

- 官方 `session-format-v0-to-v1` 冻结校验已知 message source 的字段。历史 `kind: user` 上的 `plugin/organizerTask`，以及插件 notice 的 `source.callRecord` 不在允许字段内；不能通过删除字段、把版本号改成 V3 或放松白名单规避。已发布的 v2 子代理描述符也会被此迁移器拒绝。V2→V3 另会拒绝首次 step 前的 surface 以及未分类的消息来源。必须逐会话实际打开，列表可见只证明标头可读。
- 原生 V3 新写入的 `source.callRecord` 经关闭句柄、使用新的持久化服务重新打开后完整保留。因此“新记录可读写”不能证明“已有历史可升级”。官方源码证据是 `session-format-v0-to-v1/src/{validation,payload-validation}.ts` 与 `session-format-v2-to-v3/src/{migration,payload}.ts`；不要修改冻结迁移器来制造通过结果。
- RC.2 新 Session 的首条 Inbox 事件可以是 seq 0。无重置用 `null` 表达，比较时显式使用空边界；不能用 0 排除首个任务。插件账本必须同时迁移 calls、tasks、notices 的重置边界、结果缓存位置和回复中的结果去重引用，以稳定消息身份核对；身份缺失、重复或内容冲突时拒绝迁移，不能重发任务。
- Chat 按 `useChatNode(key)` 读取节点，并另有 `useChatNodeProcess(key)`。只包装 `useChat` 会改变列表却保留原节点渲染；分组和隐藏投影应同时接入节点 hook。应执行目标版真实 Chat 组件，不能只断言投影数组。
- `request/header.data.header` 不再承载系统提示词。规则预览从该请求标头之前的 `system/message` 读取，不能用后来更新的系统头冒充此前请求；用量按 `snapshotEvents()` 及 `request/header.data.header.config.model` 关联。此处输入是活 Session，区别于历史入口的 `SessionInspection.events`。
- 迁移预检在独立副本运行官方转换链并重新打开，全部通过前不得发布候选目录。中断后的未完成副本重新由冻结源生成；成功重复执行校验源与产物 SHA-256。会话迁移通过仍不代表插件账本、绝对工作目录、浏览器登录目录和设备入口已隔离，更不等于允许切换。

### RC.2 新环境与真实宿主边界

- 放弃历史正文只免除历史会话转换，不免除插件适配。新环境由 Assistant 正常建立 Main；旧执行账本和待播报结果只归档，不移入新运行目录。输入设备与唤醒校准独立保留。初始化器必须从一致快照复制，使用 SQLite 在线备份或停写备份，校验内外符号链接，完成标记发布后才生成运行副本；运行副本与不可变初始化产物分离。
- RC.2 `Connection.rpc.handle` 内的 `owner.webServer` 在真实兄弟插件提供 WebServer 时会触发 Cordis 依赖访问围栏；根 Context 直接 `provide` 的测试不能复现。最小目标版补丁改为公开 `owner.get('webServer')`，保留调用方 `owner.effect` 的卸载归属及原有 Origin、Cookie 校验。真实 Cordis 兄弟插件测试覆盖注册、拒绝、卸载与重新注册。
- Slot 子插槽只能由一个声明者拥有。覆盖 `main` 后再次声明官方 `main.conversation` 会冲突；新版布局接入由原生容器传递已经渲染的 conversation 节点，Assistant 只拥有外层展示容器。`chain` 选择首个匹配项，不是中间件流水线；Call 分组与 Assistant 时间上下文过滤须有独立、可组合的展示入口，否则高优先级项会遮蔽另一项。
- RC.2 客户端使用 `remote.agentPresets.list/select` 与 `remote.session.follow/page`。选择预设返回值是预设名称；当前预设来自会话 projection。历史分页必须保留首次快照的 `cursor` 作为 `throughSeq`，切换或关闭时取消未完成请求。异步导航以 `layout.beginNavigation()` 判断是否仍有效，最后才提交 `sessions.open` 与 `layout.selectPanel(null)`。
- RC.2 浏览器认证同时保护原生主页和 RPC，Remote 的旧无 Cookie 转发会失败；RPC 名称也由旧点号变为 namespace/method，实时通道改为 `/api/remote.mux`。代理只在宿主内通过公开 Connection 认证流程取得 authority-bound Cookie，不能下发原生 Cookie 或启动令牌给远端。远端仍使用独立可撤销配对凭证；HTTP 与每条逻辑流分别按已审查集合放行，未知方法和配置/凭据接口拒绝。真实 RC.2 宿主验证了 RPC、事件流、Origin 拒绝、撤销断流、重连及特权流拒绝。此结论不代表公网 Tunnel 或全部远端插件界面已验收。
- 实际新版 Main 已完成模型回复、工作台工具写入及页面读回；原生 `/new` 在同一 Main 上生成成功命令事件，替换边界不包含系统头。这些结果不代替语音设备、媒体和家庭设备实机验收。
- RC.2 启动器安装进程级 HTTP 代理。原本直接访问的本地 Home Assistant 可能因此经代理失败，并触发两分钟环境等待；不能据此断定设备离线或重启虚拟机。启动环境须保留原代理，仅将明确配置的本地 HA 主机加入大小写一致的 `NO_PROXY/no_proxy`，子进程使用同一环境。公共服务不自动改为直连。
- Node 26.0 内置 Undici 8.0.2 的 fetch 只读取 `controller.rawHeaders`；RC.2 的 Undici 8.10 系列 HTTP/2 路径还会用对象形式传递响应头。实测表现为代理请求状态 200、响应头为空、正文仍是 gzip，JSON 解析失败；独立直连请求却正常。使用固定 Node 26.9.0（内置 Undici 8.10.2）后，同一代理请求保留响应头并正常解压。不能在视觉插件按魔数猜测解压来掩盖运行时契约问题；Host 与维护子进程、验收脚本都必须使用已核验 Node。
- Vision 附件 slot 接管必须组合官方附件组件，否则原生文件选择的草稿会被隐藏。上传等待从启用裁决开始计入，首张缩略图尚未出现时也必须阻止提前提交；异步结果绑定原会话，依赖作用域卸载后不得恢复 slot 或留下已确认暂存的图片引用。真实 React 生命周期测试与 RC.2 附件/V3 重开测试分别验证浏览器状态和持久化边界，损坏图片不能作为有效引擎验收输入。

- RC.2 的 `SlotCore.StoredEntry.registrant` 位于条目顶层，`options` 只含 key/id/order/label/priority。沿用 `entry.options.registrant` 会让 Vision 找不到官方附件组件：上传和模型引用成功，但缩略图与删除入口缺失。使用目标版真实 SlotCore 验证排序、组合和卸载，不能用复制旧结构的 mock 证明契约正确；此回归先在真实 Core 测试中复现，再修正字段访问。
- 隔离数据根不仅影响文件读写，也影响上下文预览中的配置来源与故障提示。来源应使用本包解析后的实际数据根，提示不能把用户指向生产默认目录；隔离模块测试必须复制新引入的包内路径模块。

## KB-093：语音重试去重须绑定输入身份，不能只绑定工具调用 ID

- 适用：DSH 0.1.5-rc.2 的 DuplexProvider → Call → Main 委托链路。
- 已验证症状：一次用户发言可以引出不同工具调用 ID、不同参数措辞的多次任务投递；按工具 ID 保证幂等只能阻挡网络重放，不能阻挡模型再次生成委托。
- 规则：在 Provider 已验证的输入身份与运行代次内，同一输入只接受首批合法委托。后续委托返回重复回执及已知原任务 ID，查询和取消仍可执行。新的输入身份允许用户主动重复相同文字，不按文本或时间窗口去重。
- 失败边界：只有明确 `invalid` 且 `applied=false` 的拒绝才允许更正重试；等待回执和 `not-confirmed` 都不授权再次执行。此门禁不替代 Host 对相同工具 ID 内容变化的拒绝。
- 验证：`check-dsh-call-attention.mjs` 覆盖不同 ID/措辞重发、受理前后重复、混合查询、用户新一轮复述、参数更正及未知回执不重放；完整 RC.2 检查覆盖下游任务、取消、持久化和播报契约。

- 真实模型诊断（2026-09-28，Seeduplex `1.2.6.1`）：[官方工具回传协议](https://docs.volcengine.com/docs/DoubaoVoice/endtoend-realtime-voice-full-duplex-version?lang=zh)明确回传结果后模型继续生成回复；`accepted` 和 `answerOwner=main` 只是数据，现有规则本身不能硬性封住第二份答案。隔离候选验证了按输入身份阻断自主音频/字幕、由指定文本 TTS 播放动态承接及 Main 结果的路径，尚未替换运行版本。真实合成语音同时暴露普通计算误委托、承接偏向任务复述，以及一次 `session.closed` ACK 超时；不能据离线检查或一次成功样本宣布自然度和真实路由通过。收紧参数描述、缩短长度和更名均未稳定产生纯思考语气；不应继续把提示词改写当作程序保证，也不使用固定词库伪装模型生成。

- 答案所有权补充（`dsh-call/12`）：委托回执中的 `answerOwner=main` 和提示词不能阻断提供方继续生成同一输入的答案。Provider 必须在合法委托的入口就取消当前输出并建立输入级音频/字幕围栏，受理后只经指定文本 TTS 播放模型在参数中生成的承接语。不能等受理回执才封口，也不能仅靠 cancel ACK 解除本地等待；缺失 ACK 时结果交付仍须前进。围栏不应封住新输入或 Main 指定结果，全部 `invalid/applied=false` 才可解除。
- 交付补充：整批工具回执送达不等于查询结果已获播报资格；同批含委托时，自主回答受围栏阻挡，查询结果必须留在后台交付通道。否则原有“查询消费通知”逻辑会把未听到的结果吞掉。`check-call-answer-owner.mjs` 经 Provider → VoiceClient 验证音频与历史围栏、承接去重、未知受理、打断和拒绝恢复；`check-dsh-call-delivery.mjs` 验证混合批次保留待播结果。真人自然度和委托前是否提前回答另验。
- 真实模型边界：Seeduplex `1.2.6.1` 的隔离合成语音测试中，函数参数生成的短承接多次偏向复述任务；缩短字数、加强参数描述或更名均未稳定得到纯思考语气。纯语气测试保留在 `--pure-filler`，不能用离线文本替身或模型自己说会遵守证明自然度通过。目标为纯口语停顿，不复述任务；该风格在真实模型验收中仍未稳定通过，不增加固定词库。普通算术在收紧工具用途后曾直接回答，后续仍复现误委托；路由不具备程序级语义保证。收尾的 `session.closed` ACK 另有超时样本，测试须报告清理失败而不丢失前面的语音观察。候选硬围栏通过不构成完整真实语音验收。

- 2026-09-28 真人追问诊断：首次任务的受理和结果都在账本，后续只有用户追问和助理“等下……”转写，没有新任务记录；不能把口头承诺当作任务受理，也不能把所有未提交归因于上下文超时。
- 更新竞态已用虚构软件问题在真实 Seeduplex 复现：工具回执、指定短承接与 `session.update` 并发时缺少 `session.updated`；同样流程等 TTS 完成再更新可收到 ACK。只让规则变更等待空档不足，任务快照走同一协议也必须等待；指定结果播报还须等待已经开始的更新结束。ACK 无请求配对标识，超时后不能清空占位重发并把迟到回执记给下一版。
- 验证入口：`check-dsh-call-delivery.mjs` 覆盖未结束输入、实际播放、静音时可同步、更新期间结果排队、ACK 后一次播报及取消；`check-context-governance.mjs` 覆盖短承接尚未开始时不发更新。`check-call-live-continuity.mjs --live-voice` 用空历史、虚构软件问题和隔离回执检查连续追问；`--sync-during-tool` 仅用于复现错误更新时机。词语检查只排除测试话题复述，不能证明真人自然度；已观察到加强描述及 schema 字数限制仍会生成任务概括。

## KB-094：汽水展开布局与连续窗口采集是两个独立边界

> 历史实现记录：2026-10-03 专用应用插件已移除；以下诊断用于理解证据边界，不作为当前控制接口。当前实现见[应用控制](../../../packages/dsh-agent-desktop/README.md)。

- 适用：macOS 汽水音乐 3.7.0；RC.2 候选原生桥接实机验证。
- 布局事实：展开音频播放器隐藏底部歌名/歌手。网页存在的 `audio-info/title` 容器会被 Chromium 辅助功能树省略；实际可读的是唯一 `fullscreen-player/player-box` 下、歌手组之前的歌名文本及可选会员标记。仅增加网页类名选择器仍不能读取曲目。模糊标题、多播放器转场或有效元数据冲突必须拒绝控制。
- 采集事实：已复现同一进程第一次 `SCScreenshotManager.captureImage` 完成、第二次图像回调超时；窗口枚举成功，几何和曲目保持一致。单次后台观察通过不能证明多次播放核验通过；增加 autoreleasepool 未解决本机复现，不能据此断言系统 API 普遍故障。
- 已采纳实现：一次控制事务持有一个仅目标窗口的 SCStream，每次核验要求新 complete 帧，或确认先前像素未变的新 idle 帧；空白/停止/超时均返回未知。结束时显式停止采集，不保存图像、不采集音频，不降低原有焦点、曲目及进度条件。
- 验证：原生 `--check` 覆盖标题歧义、元数据冲突和播放证据；实际展开播放器通过暂停无动作核验、恢复播放及进度前进、恢复暂停。Host 的模拟检查仍覆盖未知结果不重放、取消、并发和卸载。真实扬声器听感不由图标和进度证明。

## KB-095：缺少轮次结束事件时，通话任务不能永久显示处理中

- 适用：DSH `0.1.5-rc.2` 的 Call 账本与主会话事件投影。
- 已验证症状：原生取消后某轮次未写入 `turn/end`，后续轮次已经结束，但该任务在独立账本中仍为 `running`，悬浮球持续显示一项处理中；原生活动队列已不含此任务。
- 根因：投影保留了 Inbox 消息被领用时的 `running` 状态，账本对账仅以 `turn/end` 终结它。缺失结束事件时，即使 Agent 已空闲或活动轮次已变，仍把过期状态写回账本。
- 规则：当已领用轮次没有结束事件，且不再是活动轮次或 Agent 已空闲，账本标记为 `interrupted` 并说明结果未确认；不能猜作完成或已取消，也不能重放任务。原生轮次仍在运行时继续保持 `running`。
- 验证：`scripts/check-dsh-call.mjs` 用真实 Session/Inbox 构造缺失结束事件，验证运行中不提前终结、空闲后消除活动计数、保留原任务 ID 且不重新入队。

## KB-097：汽水来源选择与播放状态查询须走不同入口

> 历史实现记录：2026-10-03 专用应用插件已移除；以下诊断用于理解证据边界，不作为当前控制接口。当前实现见[应用控制](../../../packages/dsh-agent-desktop/README.md)。

- 适用：汽水音乐 Mac 3.7.0、DSH `0.1.5-rc.2`；2026-09-23 的主会话记录和客户端界面核对。
- 已验证症状：语音请求“推荐音乐”与“我喜欢的音乐”时，模型用 `music_search` 搜同名歌曲，不能进入用户自己的推荐或收藏。普通 `music_status` 每次先读取音量，因此鼠标会悬停音量按钮并展开浮层；同轮记录多次返回播放图标未知，一次点歌已派发后在曲目切换期间返回 `track_changed`。这些回执不能证明点击失败，也不能把音量从 16.2% 变为 100% 归因于音量工具，因为该轮没有 `music_volume` 调用。
- 客户端边界：侧栏“推荐”进入推荐播放器，但从暂停状态打开时仍可保持暂停；“听歌模式”的常用模式卡片点击会开始播放；“我喜欢的音乐”与收藏歌单页面有“播放全部”。来源名称应从侧栏核对并通过专用工具选择，不能作为歌曲关键词。普通播放状态查询不需要音量浮层；仅明确查询/调整音量时读取滑块。播放核验遇到短暂曲目切换可在原事务期限内继续观察，失焦和权限故障仍须立即停止。
- 回执边界：`recommend` 分支先点击“推荐”并等待展开播放器，再调用继续播放控制；后者若因图标未知在预检退出，会返回 `applied=false`。这个值只说明播放按钮未按，不能据此断言“没有切到推荐”。主会话曾据此登记任务失败；调用顺序证明来源导航已执行，之后的只读界面检查也显示“推荐”页，但不能反推当时的播放状态。来源导航、播放动作和播放核验须分别表达。`state_unknown` 还汇合了控件定位、窗口取图、新帧等待和图标形状识别等多个失败位置；仅凭现有回执不能确定具体是哪一处。
- 修复与回归：来源回执独立返回 `sourceOpened`，只有来源已打开且播放、曲目和进度证据同时成立才确认播放。原生窗口流初帧可能早于读取循环已到达；原实现先取当前修订号再等待下一帧，静止页面没有后续帧时会误报图标未知。现在允许读取当前完整帧，并在播放控件动作前结束旧流、动作后重建，避免复用动作前画面。读取失败区分控件、窗口匹配、取帧、布局变化和图标形状；真实主会话先前的 `state_unknown` 不能反推其具体子原因。`check-music.mjs` 覆盖来源已打开但播放预检失败、缺失来源证据不得确认；原生 `--check` 和完整项目检查通过，实际 Host 重启与音乐实测仍须单独验收。
- 验证边界：本次客户端点击确认模式卡片和收藏歌单“播放全部”可启动播放，测试后已暂停；原生编译、`--check` 与 `check-music.mjs` 验证代码路径。新工具经真实 DSH 主会话的四类来源播放、音量读回与图标识别仍需人工验收，不能把静态检查称为实机通过。

## KB-098：取消保留队列与视觉草稿消费必须分别核验

- 适用：DSH `0.1.5-rc.2`，包含队列恢复和主会话可靠性补丁。
- 队列根因：运行中 `followup` 入队不会设置 `wakeRequested`；原生 `sessionController.cancel` 使用 `keepInbox: true`。随后取消令 driver 回到 idle，但原队列仍在，错误恢复补丁也明确排除 aborted。安装版真实 AgentLoop/Session/Inbox 的隔离夹具按“运行、入队、取消”顺序复现 idle 且 pending 为 1；实际 Main 的持久事件与界面具有相同状态。此时没有新的模型请求，不能归因于上游视觉推理失败。
- UI 边界：RC.2 QueueDock 对非文本消息禁用编辑，对 idle 状态禁用插话发送，叠加后仅剩删除入口。重启后保留 Inbox 不等于自动恢复。恢复应显式唤醒未领取项，不重放已领取轮次；取消来源的 `kind: user` 不能单独定位到具体控件或操作者。
- 草稿根因：Vision 上传即将路径写入按 Session 索引的 pending registry，任意 `agent/pre-step` 都会消费。实际语音查询的后续 step 在没有网页提交消息时领取了刚粘贴的图片。验收必须覆盖“主会话正在执行另一项任务时只粘贴、不发送”，并断言图片不进入历史、surface 或工具；只有输入提交才能转移草稿所有权。
- 错误根因：Vision 的 `abortableWait` 直接抛出 `signal.reason`，DSH 用户取消原因是普通对象，工具格式化回落为 `String(error)`，产生 `Error: [object Object]`。隔离实际 `cachedLocalVisionResult` 并以对象原因取消，复现相同错误。不能据此判断引擎响应异常；同一现场另有成功视觉结果。调用者等待取消与共享 provider 请求的超时信号不同，上游请求是否终止须独立核验。
- 证据来源：安装版 `dsh-agent-loop`、`dsh-api-session-controller`、`dsh-client-ui-conversation`、`dsh-tools`，本项目 `packages/dsh-vision/dsh/index.js`，Main 原始事件、当前浏览器队列及隔离夹具。现有 `check-vision-client.mjs` 通过不代表完整正式 Composer 的缩略图问题已经排除。

### RC.2 修复与对抗验收

- 队列功能扩展必须保留官方 QueueDock 的面板、折叠、图标按钮、Tooltip 与原 CSS，只在原动作上接入恢复和 Composer 编辑。整段替换渲染会丢失官方交互规范，功能测试通过不能替代真实页面视觉验收；回归检查同时比较原 CSS 并核验官方结构。

- 停止保留 Inbox，恢复必须显式调用 resumeQueued；冷启动的待执行项默认暂停。编辑采用原消息 ID 和 expectedContent，附件准入后再次核验仍未领取；跨页面领取后返回冲突并保留 Composer 草稿。真实两页面竞争和安装版 AgentLoop 并发恢复均验证未重复领取。
- 零补丁后（2026-11-05，P6）：以上 QueueDock、Composer 与 `dsh-api-remotes` 的队列编辑扩展都已删除；Eva 的排队、编辑（含图片）、删除与继续在伙伴聊天里实现，官方 Composer 不再承担这些动作。
- RC.2 浏览器还有 `dsh-api-remotes/lib/client.js` 的内联 RPC schema，仅修改 controller 的 typert 文件不够；实际图片编辑会在浏览器拒绝 request。协议、宿主及浏览器内联校验须在同一版本/哈希补丁中更新。
- slot 共同注入的 input 是状态快照，不能用同名 prop 传递 InputHub 方法；队列编辑传递明确的回调，官方 Composer 保持草稿所有权。真实页面发现此冲突，单独提取方法的模拟测试不能覆盖。
- 新 Vision 使用官方草稿和持久附件，取消等待者与取消共享请求分开。真实页面证明只粘贴未提交不触发模型；实际 HTTP 证明文本适配与原生图片两条路径。旧缩略图问题的唯一历史根因仍未确定。

## KB-099：工具领域结果可读不代表满足 DSH 无损 JSON 输出契约

- 适用：DSH `0.1.5-rc.2` 的 Assistant 工具输出。隔离主会话写入身体测量时，事务已提交且回执查询、日期范围查询均能回读，但直接写入输出与 `health_get_day` 报 `invalid output: value is not lossless JSON`。
- 根因：健康插件把 `facts` 与 `library` 行用同一投影函数处理；身体记录所在表没有 `name` 列，资料库表没有 `local_date` 列，原实现分别生成 `name: undefined` 和 `date: undefined`。`JSON.stringify` 会静默丢弃这些字段，DSH 的工具边界则拒绝非无损 JSON，因此数据库成功与工具返回失败同时成立。
- 规则与验证：投影只包含实际存在的字段；不能靠 `JSON.stringify` 清洗后再把失败输出当作写入失败重试。先按原 `requestId` 查已提交回执，再回读实体。`check-health.mjs` 对空白日、已写入日、写入回执及资料库查询验证 JSON 往返等价；修复并重启隔离 Host 后，真实 Main 的身体测量写入直接返回 `confirmed`，`health_get_day` 以同一实体 ID 回读成功。资料库的同类修复通过隔离领域检查，尚未单独运行真实 Main 调用。

## KB-100：按需技能的发现文案不能扩张记录目的地

- 适用：DSH `0.1.5-rc.2` 的 Assistant 主会话与工作台工具。安装版 `dsh-skill` 将技能的 `description` 和 `whenToUse` 定义为发现阶段的路由文案；`systemPrompt.section` 则是独立的常驻注入。
- 已验证冲突：工作台的 `organizer` 技能曾把泛指“记一下、保存、收藏”等列为使用条件，同时在 Agent scope 注入 `organizer:usage` 常驻提示；Assistant 的 `recordDestination` 规则明确将未指定位置的个人记录交给 OpenViking。两个插件因此给同一请求提供相反的目的地指引。源码能证明上下文冲突，不能单凭此断言模型已发生错误写入。
- 规则：记录目的地由 Assistant 统一判断；工作台只注册业务工具及明确面向工作台或待办的按需技能。技能正文说明目的地确定后的操作，不用泛指动词重新决定目的地；工具执行授权仍在入口校验。
- 验证：`check-workbench-tools.mjs` 注册全部工具与 `organizer` 技能，并检查技能发现文案；`check:context` 校验 Assistant 规则组装。真实 Main 对泛指记录与明确待办的语义选择仍须在 Host 重载后单独观察。

## KB-101：日期选择器的默认组件与焦点需要跨 Portal 验证

- 适用：DSH `0.1.5-rc.2`，React DayPicker `9.14.0` 与 Radix Popover。选择日历标题模式仍会打包 DayPicker 的默认原生 Select，因为组件表在运行时合并；只覆盖渲染 props 不能移除这段产物，原生 Select 门禁仍会失败。
- 规则：构建将 DayPicker 的默认 Select 模块解析到包内 Radix 适配器，保留原门禁；升级 DayPicker 后必须重新检查模块路径与生成物。不修改 node_modules，不豁免第三方日期组件的原生下拉实现。`build-clients.mjs` 中每个客户端用 `dayPickerSelect` 声明自己的适配器（健身饮食、工作台各一份，不跨包 import）；新引入 DayPicker 的插件也照此声明，否则原生 Select 门禁失败。
- 布局边界（2026-11-02，工作台）：未引入 DayPicker 默认样式时，默认 `navLayout` 把上一月、下一月按钮放在 `rdp-months` 下的独立 `nav` 里，自写样式容易把两个按钮挤在标题左侧；用 `navLayout: 'around'` 让按钮进入 `rdp-month`，再用网格放到标题两侧。
- 焦点边界：Dialog 内的 Popover 默认自动聚焦第一个按钮，会覆盖日历选中日的焦点；仅阻止默认聚焦又可能停留在触发按钮。Popover 打开时把焦点交给 DayPicker 标记的可聚焦日期，日期键盘移动仍完全由库负责，关闭后由 Radix 恢复触发器焦点。
- 验证：`check-health-client.mjs` 执行真实 ModuleLoader 构建产物，验证打开后选中日焦点、方向键、选日关闭、Esc、焦点恢复、数字小数/清空/下限、读取失败重试和跨日草稿。真实 DSH 页面另核验浮层与按钮间隙为 0、圆角与导航中轴，以及桌面/窄屏布局；JS DOM 不代替几何验收。

## KB-102：嵌入式月历只能滚动自身容器

- 适用：DSH `0.1.5-rc.2` 健身饮食 Client。桌面/窄屏往返后点击“回到今天”，原生 `scrollIntoView` 沿全部祖先滚动，实测文档根 `scrollTop=73`、插件工具栏 `top=-53`，导航被卷出视口。
- 规则：月份跳转直接调整月历容器 `scrollTop`；日期聚焦使用 `preventScroll`，再将需要露出的部分滚入月历。导航月份按月历可视区最上方月份确定，扣除容器边框并忽略不足 1px 的上一月残留，避免小数高度与滚动量取整造成错月。
- 验证：实机“回到今天→下一月→上一月”分别显示正确月份，文档根滚动量保持 0，工具栏保持原位。`check-health-client.mjs` 使用亚像素月边界回归标题判断，并禁止插件月格/月份调用跨祖先的 `scrollIntoView`；第三方组件内部滚动不受该断言影响。

## KB-103：健康记录的成功回执不能证明语义正确或日历可见

- 适用：DSH `0.1.5-rc.2`、健身饮食 SQLite schema v1，2026-09-24 原话/回执/页面诊断及后续结构化契约修复。历史事实未自动迁移或纠正。
- 已验证链路：对照 Main 原始人类输入、实际工具参数、SQLite 回执及真实页面，发现次数区间被模型展开为未经用户提供的逐组整数，组数未知的动作被写成一组 completed，重量和左右侧次数只留在 note。工具的 confirmed 证明提交成功，不证明参数忠实于原话；更正工具仅支持已有 itemId 的局部修改，迁入时补充动作又被拆到另一条训练记录。
- 展示根因：训练部位按钮读取新建草稿的单选 category（默认背），不投影历史动作；已存训练按 session 拼接动作名，隐藏逐组字段。月历只在存在计划组数时显示训练进度；任何目标营养字段不完整就隐藏整条饮食进度，但问号只由整项营养全未知触发，因此部分营养已知的有记录日期可以显示为空白。真实页面与领域摘要重放一致。
- 诊断规则：按原话 → 工具参数 → canonicalData → 日摘要 → 页面逐层核对；分别验证记录存在、数据完整度、目标存在和完成比例，不能用后一个条件抹去前一个事实。数据迁入须复核计划/实际及逐项求和，不能把记忆中的累计文案当作正确总数。
- 回归要求：包含已完成但没有计划、某一营养字段缺失而其他字段完整、用户主动不计的配料、次数区间、左右侧次数、组数未知、已有训练补充动作及跨日只读导航。逐动作视图需保留部位、组数、次数、重量的证据边界；稳定未知值不得因表单占位变成实际完成一组。修复后的界面和模型录入是独立验收层级，不能以 Schema 通过宣称模型永不误解。

- 营养诊断补充：实账回读与 `summarize` 对照证明，“缺失”列表记录的是每项食物未提供的营养字段，不代表计算故障或用户营养不足；按营养素重复列举同一食物会误导用户。明细应按食物展示已记录用量及其营养快照，未知、零值、主动不计分别表达。营养快照已经按实际用量折算，展示层不得再次乘数量，也不能从鸡蛋个数补出未称量净重。`check-health-client.mjs` 验证部分未知与零值并存、不重复折算，以及计划/推断/未食用/主动排除不冒充已计摄入；实际 DSH 页面另验证内部滚动与部位图标。

- 修复回归：`check-health.mjs` 验证结构化范围、未知 count、每侧口径、同场 append/remove、版本/重试、同计划去重及推断审核后才进入确认合计；`check-health-client.mjs` 用构建产物连接隔离 SQLite 的真实 RPC，验证只读详情、多部位显示、未知和区间保留、推断不混入确认值、空日期、读取失败恢复与导航不写入。领域拒绝新模型记录缺失部位数组/组数占位字段，技能约束原话优先和 plan/reported/inferred 区分；成功回执仍不是语义验证替代品。
- RC.2 工具边界：原生 JSON Schema 注册不等于 PTC SDK 可生成；安装版 `dsh-tools.assertSupportedJsonSchema` 拒绝 type 数组和 pattern/minimum/maxItems/uniqueItems 等关键字。nullable 用 oneOf 表达，数值范围、数组上限和唯一性由领域层验证；回归同时运行安装版 JSON 校验及 TS/Python SDK 投影，避免只测 execute 函数而漏掉模型入口。

- 只读 UI 回归（2026-09-25）：真实旧账本仍可能缺少 bodyParts，且四组用四条 set 存储。只测新 Schema 夹具会漏掉实际页面的全灭标签与重复四行；Client 回归必须保留这种旧数据形态。展示层合并相同组、优先结构化部位，仅为明确动作名称投影部位，不写回账本。训练没有 planId，计划/实际只有唯一动作匹配才对照，歧义记录分别展示；餐食仍用 planId 避免重复列出已兑现计划。已在 DSH RC.2 真实历史页面和隔离组件回归验证。

- 单月日历回归（2026-09-25，React DayPicker 9.14 / Radix Dialog）：可见邻月日期也需要摘要，calendar/range 应覆盖固定六周并裁剪领域日期边界；切月读取须丢弃迟到结果。无 Dialog.Trigger 的日期详情不能在关闭按钮的 requestAnimationFrame 中抢先聚焦，Radix 后续默认恢复会将焦点覆盖；使用 Content.onCloseAutoFocus 阻止默认恢复，并按最近打开日期聚焦真实 DayButton。构建产物回归验证邻月点击、六周/闰年边界、键盘移动、迟到响应、失败重试及 Escape 返回焦点；真实 Host 页面另验证农历和摘要布局。

## KB-105：语音上行定时器漂移会表现为判停延迟

- 适用：DSH `0.1.5-rc.2`、Call 原生音频上行、Seeduplex `1.2.6.1`。
- 根因：每发一帧后用 `max(上一截止时间 + 20, 当前时间 + 18)` 安排下一帧，会把大于 2 ms 的回调延迟不断加入发送时钟。采集仍每 20 ms 产生一帧，句尾静音被排在积压后面；云端看到的停顿晚于用户实际停顿。旧测试只回放有限缓存，没有同时持续采集，无法发现增长中的积压。
- 规则：按 PCM 的固定 20 ms 截止时间发送，普通调度抖动不重设时钟；空队列释放时钟，Host 停滞超过 250 ms 时丢弃过期采样并重新定时，避免恢复时突发重放。唤醒和建连的首句缓存仍按实时速率保留，不用加速播放、删语音或强制判停掩盖等待。
- 验证：`check-dsh-call-input-pacing.mjs` 持续注入 30 秒采样及每次 8 ms 的回调延迟，旧实现积压 6.92 秒；修复后 1500 帧按序全部送出，队列为零，最大调度延迟 8 ms。另覆盖静音、首句缓存、空队列、Host 停滞、关麦、待机、恢复与关闭。诊断分别查看 `queuedInputSeconds` 和 `lastUplinkFrameAgeMs`，前者不包含原生采集或已经发送到云端的耗时。
- 真实链路：公开合成短句经 NativeAudio → 实际云端连接，先连续采集 15 秒，再输入短句，每次发送附加 8 ms 的处理负载。旧调度在句尾后 6589 ms 完成转写、6646 ms 开始回复音频，结束时积压 5.8 秒；修复后分别为 929/932 ms，积压为零、末帧本地排队 1 ms。两次都完整识别并回答“5”。该受控探针不采集麦克风或发送 Main 历史，不证明真人噪声环境的时延，也不能由此归因缺少时间记录的历史请求。
- 装载验收：完整 `npm run check` 通过；在 Main 空闲、无排队输入且语音待机时重启正式 Host，核对 Profile 链接与源码 SHA-256，并通过新增的上行延迟诊断字段确认运行代码已更新。真实麦克风恢复连续采集且没有丢帧，浏览器恢复本地唤醒待机；真人收尾听感仍由实际试说确认。


## KB-106：继承主会话模型必须验证实际输出预算与适配器 HTTP

- 适用：DSH `0.1.5-rc.2`，插件使用 `ctx.llm.prepareCall()` 独立处理资讯。真实三条公开 RSS 验收中，上游评分的 1,024-token cap 与主会话 High 推理组合产生 `max-tokens`，预筛/结构化成功不能证明评分可用。
- 根因与规则：推理和最终答案共用输出预算。固定主会话 Provider/模型/reasoning 的同时，应采用模型的默认输出预算；无推理文本模型保留阶段 cap。保存终止回执并识别 `max-tokens`，不能把截断 JSON 当作低评分或重算历史的理由。修复后的三条内容均有不同 receipt ID 的两次评分，并由正式 RPC 回读；入选门槛保持原值。
- 自定义路由的元数据可解析不等于能够发 HTTP。公开 pi-ai `createProvider()` 的模型描述必须包含 provider、api、baseUrl；Provider 还必须声明 apiKey 认证方式，才能消费适配器传入的密钥。缺少模型 provider 时，隔离真实适配器流报 `Unknown provider: undefined`，单独 `resolveModelInfo()` 不会暴露此错误。
- 验证方法：本机假 OpenAI-compatible 服务捕获真实官方适配器请求，先解析 A 再切换 B，确认 A 的请求仍到 A 地址并使用 A 假密钥；成功响应恢复不再到达 HTTP，回执没有密钥。另以停用过程中收到响应的隔离用例验证“响应先保存、业务后提交、重新启用零重复发送”。对应检查：`check-news-model.mjs`、`check-news-recovery.mjs`，正式接口和证据边界见[资讯热点](../../archive/news.md)。


## KB-107：迁入独立 Web 前端时必须统一容器、路由和浮层边界

- 适用：DSH React 18 Client 中迁入 AIHOT 的 React/Tailwind 页面。独立站点的全局 CSS、窗口滚动和浏览器路径不能直接作为插件边界；这些适配不要求重写原页面。
- 已验证的根因：把原 `[data-theme="dark"]` 放进 `@scope (.dsh-news-root)` 后，它不匹配作用域根，出现深色文字区域与浅色日期栏混用；必须改为 `:scope[data-theme="dark"]`。只限制 CSS 仍不足，Portal 到 body 会丢失主题，窗口媒体断点也不能反映 DSH 侧栏占用后的可用宽度。
- 规则：保留上游布局组件，把数据读取、内存路由、插件容器滚动、容器断点和 Portal 目标集中适配；浮层坐标转换为容器坐标。正文、收藏和报告页复用源码应由逐文件来源清单证明，不能用“看起来相似”替代复用。
- 验证：Chromium 正式 Host 核对了根节点深色变量、桌面时间线与阅读页、事件归并、管理页 Radix 展开/方向键/Esc。`check-news-views.mjs` 对抗重复报道顶起事件、筛选计数串域、跨筛选游标和只读触发 AI；`check-news-client.mjs` 使用实际生成产物验证原组件和持久收藏。JSDOM 不支持本项目 scoped Tailwind CSS 的解析，不能据其组件测试声称视觉验收通过。

- 内容运营的容器与媒体布局补充（2026-10-03，Web `0.1.5-rc.2` / Desktop `0.2.0-rc.2`）：CSS 容器查询测量内容宽度，带内边距根节点的边界盒测量会提前切换布局。将容器根的内边距交给内部页面，瀑布流按容器的 400/640/1024/1280px 切换列数；body Portal 的详情 Dialog 则按视口决定分栏和窄屏上下布局，不能沿用业务列表宽度决定浮层尺寸。迁入 Vora 的 1px 行占位时，测量完整卡片及作者、点赞数、标题，读完全部高度再写入向上取整的跨度，并将 ResizeObserver 回调合并到一帧；只测封面会让标题与下一张卡片重叠。Chromium 在 13 个断点及其前一像素验证无横向溢出，混合横图/竖图/超长标题与 80 项连续追加验证零卡片重叠。详情在响应式变化时保留同一 React 组件，避免重新挂载丢失图集和正文位置；嵌套全屏仍由 Radix 管理焦点，首次 Escape 保留详情并恢复图片按钮。

## KB-108：Radix Select.Value 与 ItemText 不透传 className 与 style

- 适用：工作台、`@radix-ui/react-select` 2.3.7，DSH `0.1.5-rc.2` 下的客户端；升级 primitive 后重新核验。
- 症状：筛选按钮的四字标签换行；已有单行省略样式没有作用，给 `Select.Value` 添加 `className` 后实际 DOM 仍没有该类。
- 根因：该版本 `SelectValue` 与 `SelectItemText` 都解构并丢弃 `className`、`style`，只透传其余属性（ItemText 的内容会被复制进 Value）；Hub 设置页曾因此让勾选标记和下拉箭头紧贴文字（2026-12-05）。源码中的样式类存在不代表实际节点匹配。筛选列还须为四个汉字、内边距、箭头、间距与边框共同预留宽度。
- 规则：布局类放在包住 Value、ItemText 的外层 `span` 上（Assistant、Hub 的做法），或通过包内已有的 `data-slot="select-value"` 定位真实 Value 节点，保持单行并对长值省略；用最小列宽控制按钮换行，不能依赖文字换行压缩控件。沿用 Radix 的受控值、Portal 与键盘交互。
- 验证：安装包 `SelectValue` 源码与正式 Host DOM 相互核对；1920 px 桌面四个按钮同排、默认标签完整，五字标签单行省略且菜单保留全文，方向键展开、Esc 关闭并恢复焦点。390 px 隔离预览标签保持单行、根容器没有横向溢出；JSDOM 回归不能代替这些几何检查。

## KB-109：Desktop 迁移需分别处理 Profile、公共契约和历史校验

- 适用：官方 Desktop `0.2.0-rc.2` / Electron `44.0.0` / Node `24.18.1`，原 Web `0.1.5-rc.2` / Node `26.9.0`；2026-10-01 本机迁移。
- 安装边界：共享项目/会话列表不继承插件；Desktop 独占 `$DSH_HOME/profiles/desktop` 的依赖、bundle 与启停。用桌面内置 CLI 在应用完整退出后安装。实际兼容门禁读取 DSH `peerDependencies`，`dsh.engines.dsh` 不能代替它。12 个自研插件支持两个已验证的精确版本；Remote 保留原围栏，暂不安装到 Desktop。
- 公共契约：RPC 用 `connection.register`，传入插件所有的完整 Context，保留 `effect`、`webServer` 与 `get`，确保卸载能撤销监听并同时适配 Desktop 的 `owner.webServer` 和已修复 Web 的 `owner.get('webServer')`。只提供 `effect/webServer` 的假件会漏掉 Web 注册失败；通道须为单段路径，Client 与 Host 统一声明。音乐授权回归另通过真实 Connection 注册、跨来源拒绝和 Desktop HTTP 回执核验，不能仅凭插件 fiber active 判定其可选 RPC 已注册。传入 `ctx` 时，模块导出的 `inject` 必须声明 `webServer`：Desktop `0.2.1-rc.3` 读 `owner.webServer`，未声明会抛出 `cannot get property "webServer" without inject`，插件启动失败，界面对该通道的请求返回 HTTP 405；Web 补丁走 `owner.get('webServer')`，不经过依赖围栏，所以只在 Web 上跑的真实检查也会放过它。工作台第 2 期重写入口时漏掉了这一项，再次出现了这个症状；`check-workbench-runtime.mjs` 用 Loader 方式挂载整个模块、真实 Connection 与 HTTP，并在 Web 上同样读取 `owner.webServer`，删掉该声明后在 Web 与 Desktop 运行时都会失败。Cordis 按倒序撤销 effect，`apply` 中途抛错时也会撤销已登记的部分，但不等前一个异步撤销完成：持有数据库的插件应让关库 effect 最先登记，并在其中先等其他异步收尾。Desktop 预设经公共 registry 注册，以 Session 的 `agentPreset` projection 判断身份；projection 明确为空时不能回落到旧 header。Client 用 `uiWorkspace.openSession`，Web 保留原导航入口。V4 自研消息使用 `source.kind = plugin:<标识>`，生产者不再写退休的 `kind: plugin` 包装；读取旧记录仍需识别其历史归属。
- 当前会话补充（2026-10-02）：V4 的 `sessions.list` 不再提供旧 `current`。主视图选择来自 `uiSession.current.getSnapshot().key`；运行状态列表更新不等于用户切换会话。Assistant 若把每次列表更新中的空 current 当作切换，会关闭当前插件面板并返回 Main。只按主绑定的真实选择改变关闭面板，Web 旧版使用其原列表字段。`check-assistant-companion.mjs --desktop` 覆盖无旧字段、Main 运行更新不抢焦点及真实换会话关闭。实机以等待命令驱动 Main，核验工作台处理中可保持、四个业务面板连续切换及完成后保留当前面板。
- 历史根因：旧 Main 的首批通话被动通知位于首个系统消息之前，旧压缩还曾覆盖后置系统消息。原生 V4 恢复因此拒绝整个历史正文；列表可见不是正文可读证明。兼容读取仅允许已确认的 Call `notice` / `callRecord.version=1` 前缀，保留原事件顺序、内容及原来的 node-0 系统头保护语义；普通人类、其他插件、错误通知形式或版本仍被拒绝。新 V4 Call 在首次系统消息形成前持久保留被动通知，避免产生同类新前缀。
- 解析与校验边界：单独覆盖格式包不会覆盖已绑定的父模块或独立 Worker。Profile 内同时部署同版的格式 catalog / JSONL persistence，并核验其 bundled `worker.cjs`；只读 `inspect` 成功还必须补充实际 Agent 打开、V4 发布和再次读取。覆盖包完整复制自已签名应用，所有差异由 `patches/dsh-desktop.json` 逐文件 SHA-256 围栏管理，不修改签名 ASAR。
- 队列边界：V4 Client inbox 不再提供旧 `preview`，预览从 `content` 推导；官方 Composer snapshot 用 `draft`，不能复制旧组件状态名。Host / remote-client 的严格 wire schema、公开类型描述与 mutation 必须一起支持 `expectedContent`、原始图片和 `resume`，图片最终由官方 Attachment admission 持久化。保存保留 message ID，过期 CAS、领取竞争和损坏图片不能覆盖原消息。核验工具为 `check-desktop-runtime.mjs`，另做真实 Client 编辑/删除。
- 维护边界：Desktop 使用原生重启流程；文件就绪为 `awaiting_restart`，新 Host 核验成功才为 `active`。失败恢复文件后为 `awaiting_rollback_restart`，再次重启后核验基线。不能从 Desktop 调用旧 Web 的 Market 重启器。执行器及隔离检查见[维护契约](../../../packages/dsh-assistant/skills/dsh-plugin-maintain/references/executor.md)。
- 已验证：12 插件实际挂载、正式桌面插件页、同一 Main 历史恢复、原健身饮食/工作台/资讯读取及资讯详情导航；两条历史会话在备份副本中实际打开/发布 V4，用户与助手消息 ID、顺序和文字保真；13 通话 / 57 任务 / 1 通知的引用迁移核对；Web 完整回归、Desktop 队列/图片与维护隔离及恢复检查。工具注册不代表实物控制；真实云端语音、设备操作和新会话 OpenViking 自动记忆全链路仍单独验收。
- 官方边界：[Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/apps/desktop/README.md)、[App boot](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/boot/app-boot/README.zh.md)。实际安装流程见[开发手册](development-playbook.md#desktop-迁移与回退)。
- `0.2.1-rc.2` 升级补充（2026-10-18，Electron `44.7.0` / Node `24.21.0`）：
  - 兼容裁决优先级：`dsh-app-boot` 的 `evaluatePluginCompatibility` 先检查顶层 `engines.dsh`，声明后单独决定兼容性并忽略 `peerDependencies`；未声明时才检查 `@deepseek-ai/dsh*` 的 `peerDependencies`。全部 10 个自研包统一更新 `engines.dsh`、`dsh.engines.dsh` 与 `peerDependencies["@deepseek-ai/dsh"]` 为 `"0.1.5-rc.2 || 0.2.1-rc.2"`；`runtime-overrides/openviking-memory/package.json` 写入 `engines.dsh: "0.2.1-rc.2"`，覆盖上游 `<0.2.0` 的 peer 范围。
  - 跨版本覆盖目录替换：`prepareDesktopRuntime` 在 `runtime-overrides/<pkg>/package.json` 版本与当前 `manifest.packageVersion` 一致时保留原有的 `beforeSha256` / `afterSha256` 防篡改核验；当宿主升级导致旧覆盖目录仍停留在上一版本时，以临时 stage 目录从新 `app.asar` 重建并原子替换，避免跨版本升级被误判为本地手工篡改。
  - 宿主与客户端补丁漂移：`@deepseek-ai/dsh-api-session-controller` 将 `prompt` / `updateQueue` 拆入 `SessionCommands`，且 `typert.host.js` 与 `typert.remote-client.js` 同时生成 `_parameter_0$schema` 和 `_parameter_0_strict$schema`，两处 schema 必须同步放行 `expectedContent`、原始图片与 `resume`；`@deepseek-ai/dsh-client-ui-chat` 将行列表渲染拆入 `conversation.chat.flow`（`ChatFlow`），并在 `TurnGroups.rebuild` 中按 `isAtOrOutside(node, "process")`（`turn-process` 节点需携带 `groupTree: "turn"`）切分过程分组，`ChatPresentation` 须把 `{ useChat, useChatNode, renderSlot, flowSlotRef }` 传入 `conversation.chat.flow`；`@deepseek-ai/dsh-client-ui-conversation` 的 `QueueDock` 改为通过 `renderFactorySlot("conversation.user.text", ...)` 渲染队列文本预览。
- `0.2.1-rc.3` 升级补充（2026-10-24，Electron / Node 未变）：
  - 症状：应用自动更新后窗口停在启动页，崩溃日志为 `web boot: 30 entries did not activate`，官方 `dsh-client-ui-*` 全部 `waiting for service: sessions`。根因是 Desktop Profile 仍链接 rc.2 的 `runtime-overrides`，与 rc.3 宿主混用；同时自研包 `engines.dsh` 不含新版本。修复是更新版本围栏与补丁清单后，在应用完整退出时用新应用的 Electron Node mode 执行 `prepare-runtime.mjs <应用> <desktop Profile> --apply` 重建覆盖目录。
  - Desktop 向 Host 注入的 `DSH_CLIENT_VERSION` 由 `desktopClientVersion()` 写死为应用版本，不能用来判定“是否 Desktop”。Call 伴生进程曾按其精确值判定，升到 `0.2.2-rc.1` 后桌面悬浮静默降级为应用内（提示“当前桌面版本暂不支持桌面悬浮”）。现以 `process.versions.electron` 判定：Desktop Host 跑在 Electron Node mode，Web DSH 是普通 Node；回归验证为默认构造的 `CompanionManager` 在 `ELECTRON_RUN_AS_NODE=1` 的 Desktop 二进制下 `desktop === true`、普通 Node 下为 `false`。
  - 官方 CI 重建会改变客户端 bundle 中的源码绝对路径与 CSS Module 类名哈希，`beforeSha256` 随之失效而逻辑未必变化。判定方法：用旧覆盖文件按清单反向还原出上一版原文，与新版原文做“去路径、去 6 位类名前缀”的归一化 diff；再确认每个 `before` 锚点在新原文中仍唯一，才按原编辑重算两端哈希。本次仅 chat / conversation / user-questions 三个 bundle 变化，其中 conversation 新增 `appendDraft`、`whenDraftExists` 与 `conversation.session.header.views.actions` 槽位，与现有补丁区域不重叠。
  - 回归验证：`check-desktop-runtime.mjs <应用>` 在临时 `DSH_HOME` 通过；正式 Profile 部署无 skipped bundle，重复执行幂等，篡改覆盖文件会被拒绝。
  - `session.create({ sessionId })` 语义分叉（Desktop 迁移起即存在，rc.3 实机才暴露）：Web `0.1.5` 走 `ensureSession`，指定 id 已存在即采用；Desktop `0.2.x` 走 `claim`，只认领未归档、未出现 `turn/start` 的 Session，否则静默 `createMinted` 新 id。Assistant 每次启动的 `status()` / `resolveExisting()` 因此各铸造一个空 Session 并报 `session.create returned a different candidate id`（侧栏主会话下的错误提示）。两版都提供 `sessionController.resolveAgent(sessionId)` → `{ agent } | { error }`：恢复已存在的 Session 必须用它，`create` 只用于尚不存在的候选。测试替身若沿用 Web 的“采用已有”语义会掩盖此问题；`check-assistant.mjs` 替身按 Desktop 契约铸造新 id，`check-desktop-assistant-resume.mjs` 用两次 Host 启动验证真实恢复。直接 `agent.scope.dispose()` 模拟冷启动会触发插件 `cannot get property "href" without inject`，不是可用的验证手段。
- 零补丁后（2026-11-05，P6）：`patches/dsh-desktop.json`、`dsh-desktop-memory.json`、`prepare-runtime.mjs`、`prepare-memory.mjs` 与 `verify-session-upgrade.mjs` 已删除，Desktop Profile 不再有 `runtime-overrides`。`check-desktop-runtime.mjs` 改为断言 Profile 没有覆盖目录、官方包只解析到应用内部。没有会话格式兼容补丁时，首批通话通知排在系统头之前的旧 Main 日志被官方读取器拒绝（KB-229）；其对话已迁入 Eva 的时间线。日常 Profile 里仍有的旧 `runtime-overrides` 由切换手册清理。

## KB-110：无障碍动作回执须区分送达、元素值与应用业务结果

- 适用：`dsh-agent-desktop`、官方 `agent-desktop@0.9.4`，macOS 严格无障碍模式；2026-10-03 在 Web `0.1.5-rc.2` 与 Desktop `0.2.0-rc.2` 验收。工具、权限和迁移边界见[插件契约](../../../packages/dsh-agent-desktop/README.md)。
- 参数与回执：官方 CLI 文档的位置参数不能直接当作 batch 字段；引用是 `ref_id`，`type` 使用 `text`，`set-value` 使用 `value`，错误字段返回 `INVALID_ARGS / not_delivered`。batch 外层 `ok=true` 只说明执行批次，单项仍可失败；必须检查 `data.results[0]`。DSH 保留原始错误和 disposition，不把它改写成业务成功。
- 固定发行核验：上游调研提交的 workspace 版本号可能与发行程序相同，而接口已经变化。2026-10-03 读取已安装 `0.9.4` 的帮助并挑战真实 batch 解析器，确认 `press` 仅接受 `combo/app/force`，传 `window_id` 在派发前返回 `INVALID_ARGS / not_delivered`；全局 `--headed` 作用于原生调用。授权 physical 模式由 Host 构造该策略，press 包装层核验唯一窗口并转换为上游应用参数。扩展接口必须用固定发行程序核验。
- 实机根因：汽水音乐与抖音的搜索框对 `type` 返回 `AXSelectedText` 调用成功，但操作后值仍为空，最终为 `ACTION_FAILED / delivered_unverified / retry=unsafe`。读取返回状态后，使用控件支持的 `set-value` 能核验输入值；这只证明 `verification_scope=element_value`，其 `application_commit` 仍为 `not_verified`，不能据此声称搜索或播放完成。该结论仅适用于实测控件，不能推广为所有应用都必须用同一动作。
- 业务核验：早期严格语义验收中，Desktop Main 在抖音输入“猫”，点击实际“搜索”按钮后观察到结果页；回执本身仍为 `delivered_unverified`。汽水音乐可以核验输入与导航，树中没有可用的搜索触发按钮。现已提供授权通用按键，实际搜索提交与结果须重新验收。播放、点赞与单条内容收藏没有可读状态时保持“无法确认”，收藏页签的选中态不能当作内容收藏状态。
- 权限边界：上游统一申请入口会请求三类权限；当前分别由用户打开固定辅助功能或屏幕录制设置页，不调用统一申请或申请自动化权限。实际 Desktop 设置页由同一 Host 核验授权；Web 显示实际终端或宿主。`ACTION_FAILED` 不作为缺权限的依据。失败、稍后、复查与恢复使用隔离服务及实际 React/Radix 界面检查，恢复不重放动作。
- 隔离与卸载：真实 Web Host 的第二个 DSH 会话读取第一个会话的引用时返回 `SNAPSHOT_NOT_FOUND / not_delivered`；必须在自己的会话重新观察。插件卸载要等待已取消的原生进程退出后完成，不能只发送终止信号；原生进程边界检查覆盖调用取消、截止取消、运行中卸载及队列恢复，真实 Connection 检查覆盖撤销注册与重新启用。
- 切换证据：通过对应 Profile 的正式管理流程移除两个旧插件并加入新包，正式 Desktop 完整退出后重启；插件页显示新插件启用，旧插件消失，原 Main 继续可读，P1 Runtime overrides 与用户 patch 保留。完整项目回归、上下文检查、官方版本/帮助/解析检查通过；Web 的真实 Host 另核验输入值、语义导航回执和状态回读。EVA 实机在有舞蹈资源的 Haru 角色上验证了手动循环的“正在跳”状态与停止恢复，并还原原 Hiyori 角色；舞蹈入口按角色资源显示。注册和通过回归不证明所有应用控件都可操作。
- 通用控制迭代（2026-10-03）：固定版本普通窗口 screenshot 保留阴影，像素宽高无法直接映射窗口 bounds；官方 snapshot visual-debug 导出使用无阴影窗口帧并校验身份与等比例尺寸。包装层复用导出，验证 PNG、窗口几何与缩放，不猜测阴影偏移。固定发行源码与几何失败检查证明此契约，真实截图质量和动作另行验收。
- 模型契约：模型目录属于建议目录，调用必须经 `prepareCall()` 固定适配器与配置，并检查捕获的 image 能力。原生图片块使用 DSH 附件和官方消息构造；不完整终止或无效定位格式不能生成点击目标。真实 Desktop Host 已核验准备接口与官方 read_image；Main 实际授权卡片显示当前 `deepseek-account/deepseek-flash`，识别质量仍需实际调用验证。
- 授权与取消：授权绑定真实会话、应用 PID/进程实例和截图接收模型。批准、拒绝、撤销仅由受保护的界面 RPC 执行；取消清理卡片，中途撤销阻止后续按键。写操作发出前废弃旧视觉目标，避免超时后复用可能已执行的点击。授权、取消、进程清理与 UI 正常/失败/恢复检查通过。
- 管理流程：正式管理器会重解析当前 bundles，包括帮助命令结束后的 reconcile。卸载前删除目录会导致无法解析既有 bundle；恢复目录、完成正式 remove、确认依赖消失后再删除。Web 与 Desktop 已通过各自正式入口移除 dsh-vision，Desktop 重启后新插件启用、旧插件消失，P1 overrides 与用户 patch 字节不变。

## KB-111：独立 WKWebView 角色窗口须验证管道读取与真实画布切换

- 适用：DSH Call 合并后的 macOS 系统窗口，`companion/1`；Web `0.1.5-rc.2` / Node `26.9.0`、Desktop `0.2.0-rc.2` / Electron `44.0.0` / Node `24.18.1`，2026-10-03 隔离验证。
- 管道根因：Swift 标准输入使用要求较大读取长度的方式时，短初始化消息已经写入，原生窗口仍等待读取完成，表现为收到 hello 后长期停在 starting。读取端只取当前可用数据，自行保留跨块的未完成行、限制长度，并在 EOF 终止子进程；就绪超时覆盖 hello 到页面 ready 的整个过程。独立安装校验须执行实际 hello 握手。读取循环的内存约束见 KB-120。
- 图形根因：Pixi 销毁角色后继续复用同一 HTMLCanvasElement，WKWebView 返回失效的 WebGL 环境，实际显示简洁浮层并报告 `Invalid value of 0 passed to checkMaxIfStatementsInShader`。单独的配置角色身份与旧帧计数不能证明新角色渲染。每个角色使用独立 canvas，取消旧加载并拒绝迟到 metrics；验收同时检查当前角色身份、新绘制帧、截图和不同截图哈希。三个实际 Cubism 模型已在一份模拟音频实例中完成切换。
- 所有权：系统窗口读取不带 surfaceId 的状态，控制按代次、通话身份和单调指令标识转交现有 LocalVoice。原生窗口不领取问题事件；关闭视觉、进程崩溃和资源失败保留同一模拟通话及页面问题租约。旧进程的迟到管道消息与回执须在当前子进程身份处拒绝。重启验收须等待新的进程代次和新绘制帧，页面 ready 在控件完成挂载后发送；旧窗口的 running 状态无法证明恢复完成。回执丢失读取状态，不自动重放静音等切换操作；不确定操作的提示独立保存，后续正常状态快照不能立即清除它。实际 WKWebView 丢弃回执后，静音只执行一次，提示持续可见。
- 安装与恢复：清单绑定实际编译的源码快照，发布前与插件源码核对。当前清单损坏时，恢复工具仍须允许验证 previous 并原子回退；恢复回执在切换后重新读取实际 current 清单。真实构建、清单损坏拒绝与回退后的读回一致性检查通过。角色设置校验与语音凭据分开，云端开始仍验证凭据；独立 Desktop Host 已验证无凭据角色设置保存。
- 正式交付诊断（2026-10-04，Desktop `0.2.0-rc.2`）：正式页面显示“系统悬浮程序未安装”，实际点击重试后提示不变；默认插件数据目录缺少 companion 程序及清单。`build:clients` 只生成窗口页面，`scripts/desktop/install.mjs` 只登记插件，原生程序仍由仓库根目录的 `setup:call-companion` 单独构建。隔离调用使用真实文件校验，初始化、重试和一次后台 tick 共检查三次、启动零次，均返回 `fallback`；缺文件未进入子进程崩溃计数。重试只清除状态并再次启动已有程序，没有组件准备能力，界面没有请求进行中反馈，Host 把校验失败转换为状态后仍返回成功 RPC。验收必须从目标 Profile 和实际 `DSH_PLUGINS_HOME` 的全新目录检查安装→准备→启动；使用现成二进制或替换 verify 的进程测试不能证明正式交付完整。当前校验把所有 lstat 异常合并为“未安装”，排查时应另查实际文件和访问错误，不能从提示推断具体文件错误。
- 交付修复（2026-10-04，同版本）：原生 arm64/x64 程序及源码/二进制哈希清单随插件提供，构建入口核验包内资源；Host 在首次启动及校验失败时自动准备组件，正常运行不编译。组件准备失败停止后台重复尝试，显式恢复合并并发请求并提供进度与失败反馈；损坏的 current 不能覆盖已经保留的回退版本。隔离回归覆盖全新目录、损坏恢复、坏包保留现有程序、准备期间切换模式、失败停止重复尝试和界面职责；真实 Desktop Host 在全新目录完成 WKWebView 就绪、损坏清单后恢复，并保持音频 idle 与页面问题所有权。x64 产物通过交叉编译、签名和架构/哈希校验，实际运行边界须在 x64 机器独立验证。原生程序在沙箱中握手超时，本机授权执行后完成握手；该失败不能归因为窗口协议或编译错误。正式 Desktop 完整重启后自动准备并启动当前包内组件，源码/二进制哈希读回一致，原安装提示消失。
- 呈现与可用性（2026-10-12，同版本）：普通主界面入口与沉浸入口必须分别验证。`main` 只打开主界面；沉浸入口通过确认或心跳登记五秒有效期。Host 曾只按手动隐藏状态生成 `visible`，导致沉浸界面与系统角色同时显示。显示判断同时检查手动隐藏与有效的沉浸状态，隐藏期间保持 `running`，防止页面创建兼容浮层。退出或续期中断后恢复原有隐藏设置。`check-call-companion.mjs` 覆盖入口确认、直接进入、续期、到期、其他页面退出和手动隐藏；`check-dsh-call-controls.mjs` 同步覆盖入口确认。
- 原生菜单与恢复工具（2026-10-12，同版本）：非激活窗口在 `FloatingPanel.sendEvent` 处理右键和 Control-click，并使用 `NSMenu` 展示与状态栏相同的操作。隐藏消息与 Main 的 `dsh_call_show_assistant` 共用 Host 隐藏状态；恢复工具在等待组件就绪前后分别校验当前 Main，保留沉浸状态与语音状态。真实隔离窗口已完成右键菜单隐藏与工具恢复；独立 Desktop Host 已验证工具注册、其他 Agent 拒绝和沉浸期延后显示。此验收没有调用真实模型，工具描述与注册可用性不能证明每次自然语言请求都会选中该工具。
- 桌面控件一致性（2026-10-04，同版本）：原生窗口必须复用 `CallControls` 与 `callStatus`，主程序入口使用共享 `CallButton` 的官方 `DeepseekIcon`；独立窗口只补充布局颜色变量和状态气泡样式。若仅复用按钮逻辑却遗漏 `--call-control-bg` / `--call-control-hover`，原生窗口按钮会失去背景和悬停反馈。回归同时检查共享组件引用、主程序按钮类型和悬停变量。
- 主程序入口边界（2026-10-04，同版本）：系统窗口的 DSH 图标发送独立的 `main` 消息，由 Host 直接调用 DeepSeek Harness Deep Link；复用 `ui` 会创建沉浸界面请求并触发全屏流程。角色和状态气泡继续使用 `ui`，两条入口必须分别验收。
- 悬浮控件坐标与麦克风控制（2026-10-04，同版本）：WebKit 上报的命中区域使用 DOM 左上角坐标，Swift 转换后保存为 AppKit 左下角坐标；`hitTest` 必须使用 `point.y - panel.frame.minY`，混用 `panel.frame.maxY - point.y` 会让点击、悬停和拖动穿透到后方窗口。麦克风阵列面板留在悬浮窗口内，使用 `voice/devices`、`voice/select-microphone` 和 `voice/resume` 控制端点，并保留数组回执；把输入按钮复用为 `ui` 会错误打开沉浸式界面。回归覆盖命中区域静态检查、控制回执数组和隔离浏览器交互验证，真实系统鼠标送达仍需实机验收。
- 系统悬浮悬停通道（2026-10-04，同版本）：`NSPanel.ignoresMouseEvents = true` 会让透明窗口对鼠标事件完全穿透；只按 DOM 按钮矩形临时切换为可交互，无法保证 WKWebView 收到连续 `mouseMoved`，因此网页 `:hover` 可能始终不触发。保留透明区穿透时，由原生定时命中计算把屏幕坐标转换为 DOM 坐标，通过 `window.DSHCompanion.pointer(x, y, inside)` 更新窗口悬停和当前按钮标记，按钮点击仍由命中矩形放行。Swift 编译、源码/二进制清单校验和隔离回归通过；当前执行环境无法完成带界面 `NSApplication` 握手，真实系统鼠标送达仍需在 Desktop 实机核验。依据：[NSWindow.ignoresMouseEvents](https://developer.apple.com/documentation/appkit/nswindow/ignoresmouseevents)、[NSTrackingArea](https://developer.apple.com/documentation/appkit/nstrackingarea)。
- 原生悬浮启动闪退（2026-10-04，同版本）：macOS 当前系统对没有 Hardened Runtime 标记的临时签名子进程可能直接发送 `SIGKILL (Code Signature Invalid)`；`codesign --verify` 通过不能证明任务能够启动。内置程序构建必须使用 `codesign --sign - --options runtime`，并在目标架构上实际启动保持存活后再生成清单；仅重新计算二进制哈希会把不可启动的程序继续发布。
- 消息气泡统一（2026-10-04，同版本）：网页与系统悬浮共用 `packages/dsh-call/dsh/message-bubble.js`，最近的用户/助理转写、系统状态和错误都进入同一个消息气泡组件；系统悬浮把气泡放在角色头顶，由原生 `pointerInside` 控制显隐，脚底不再单独渲染可点击状态节点。静态检查覆盖组件引用、错误角色和生成客户端，实际系统鼠标与重启显示仍需 Desktop 实机验收。
- 隔离回归：只改变 HOME 不会覆盖已经设置的 DSH_PLUGINS_HOME，配置假件必须明确设置自己的数据目录；路径断言使用实际 PLUGINS_ROOT。官方 `dsh plugin --profile` 连帮助参数也会先初始化 Profile，读取帮助时同样需指定隔离 DSH_HOME。CLI 只读源码核验其 pnpm 转交与 reconcile 契约，不能把帮助入口视为无写入操作。
- 非激活面板与 `document.hidden`（2026-10-06）：macOS 非激活 `NSPanel`（`canBecomeKey=false`）上的 WKWebView 在窗口仍可见时也会报告 `document.hidden=true`。渲染器若据此停帧，`--eva-hit-region` 会停在默认 `inset(50%)`，角色像素被裁空，只剩工具栏矩形命中区。关闭 DeepSea Harness 再打开时，companion 往往在面板仍 `orderOut` 或 hidden 时就 ready，更容易复现。悬浮呈现必须忽略 `document.hidden` 继续 rAF；沉浸场景仍可在后台停帧。`check-dsh-call-scene-animation.mjs` 覆盖 floating + hidden 仍有动画帧。
- 启动双次加载卡死（2026-10-06）：页面在首个快照前先加载默认模型，快照到达后切换到配置模型，会中止首次加载并重新发起 fetch；实际 WKWebView 中约三分之一概率新请求永远不出网，既无渲染也无报错，角色缺失而工具栏正常。页面须等收到首个快照（`generation !== ''`）再创建渲染器，只加载一次配置模型。用真实 WKWebView 夹具（hello → initialize → 读取 `--eva-hit-region`）连续启动 ≥12 次验证：修复前约 1/3 停在 `inset(50%)`，修复后 14/14 渲染。
- 唤醒回执超时（2026-10-06）：companion 控制回执默认 5 秒，而 `session.create` 允许 10 秒。唤醒期间点「回到聆听」若正值 `attentionChanging`，旧实现直接丢弃，回执超时后界面报语音超时。`voice/start` 与 `voice/attention` 等待 25 秒；切换进行中把下一次聆听/对话请求排队，完成后补发。回归见 `check-dsh-call-attention.mjs` 与 `check-call-companion.mjs`。
- 正常关闭与固定悬浮布局（2026-10-06）：从云端对话切回本地唤醒聆听时，`session.closed` 回执丢失属于清理阶段故障，不能覆盖已经完成的聆听状态；控制器保留重新连接路径的错误提示，并将聆听状态显示为“请说唤醒词，继续对话”。应用内浮层使用固定悬浮区域，角色画布按底部中心锚定并单独缩放；气泡使用内容宽度并设置最大宽度，最多显示两行，工具栏尺寸和位置不随角色缩放改变。六个工具栏动作提供悬停说明。回归见 `check-dsh-call-attention.mjs`、`check-dsh-call-controls.mjs`、`check-call-companion.mjs` 和 `check-dsh-call-scene-interaction.mjs`；真实系统窗口鼠标与多显示器几何仍需实机验收。
- 边界：完整 Web 检查、真实独立 Desktop Host 接口、实际 WKWebView 渲染及模拟故障恢复通过；真实麦克风、正式 Deep Link、实体多显示器和全屏空间的鼠标验收独立安排。原生 alpha 数据保留内部空隙的检查证明几何数据，真实系统鼠标送达仍需要实机验证。窗口实现和安装流程见 [角色与窗口](../../archive/dsh-call-visual.md)。

## KB-112：延迟渲染页面须通过实际 Loader 逐项进入

- 适用：工作台 Web Client，Web `0.1.5-rc.2` / Node `26.9.0`、Desktop `0.2.0-rc.2`，2026-10-04 验证。
- 症状与根因：点击「历史」触发 `ReferenceError: ToggleGroupPrimitive is not defined`。历史筛选引用了缺失的 Radix ToggleGroup 导入；该分支仅在进入历史时渲染。语法解析、构建成功及导航标签存在均无法发现它，未捕获的渲染异常会使 React 应用内容卸载，正式桌面表现为内容黑屏、切换失效，重启恢复。
- 持久规则：从 `client.source.js` 修复依赖并重建 `client.js`；客户端回归直接执行生成的 `window.__ModuleLoader__.load` 与 factory，逐项进入所有导航页面。验证实际产物时，隔离 VM 必须提供浏览器元素、事件、布局观察和微任务环境，避免依赖打包差异导致夹具错误。
- 验证：新增点击历史的行为回归在修复前重现相同异常；修复后实际 Loader 验证历史详情、原始数据展开、空删除列表、外部删除后的刷新、恢复失败与重试、列表读取失败与重试及全部标签往返。正式 Desktop 重启后实测历史入口、详情、原始数据和已删除筛选。恢复写入使用内存数据库夹具，正式用户记录不参与恢复测试。
- 证据入口：`packages/dsh-workbench/dsh/client.source.js`、`scripts/check-workbench-client.mjs`；验收流程见[开发手册](development-playbook.md#1-快速静态检查)。
- 导航回归补充（2026-10-04）：页面选择按标签保存，跨页面关联跳转须显式指定目标标签，避免更新离开页面的选择。切换时清空当前集合与详情，再查询目标页面的最新数据；在旧请求迟到、目标记录已删除、主动关闭及经过其他标签后分别验证详情归属。实际 Loader 回归和正式 Desktop 待办/动作往返均通过。

## KB-113：看板外层可滚动不能保证被裁切的泳道可滚动

- 适用：工作台 Web Client，Web `0.1.5-rc.2` / Desktop `0.2.0-rc.2`，2026-10-04 浏览器与正式桌面验证。
- 根因：看板外层设置 `overflow:auto`，泳道自身设置 `overflow:hidden`，内部卡片列表随内容增长。实测看板高度和滚动高度相等，泳道内容超出自身高度，列表没有可用的滚动区域；外层滚轮无法访问被泳道裁切的卡片。
- 规则：泳道使用固定标题行与 `minmax(0,1fr)` 卡片行，列表设置 `min-height:0` 与原生 `overflow:auto`；卡片禁止压缩。纵向滚动由各泳道列表承担，看板承担横向滚动。列表提供区域名称和键盘焦点，列表末尾限制纵向滚动传播。
- 验证：当时的隔离预览 `--long-actions` 使用内存领域数据生成三条长泳道及一条空泳道。浏览器实测滚轮上下、End 到达末尾、相邻泳道位置不变、标题固定、文档根滚动量为零；390px 窄屏看板横向滚动可到达最后泳道，末尾卡片可打开详情，打开详情后高度约束仍保持。正式 Desktop 已加载命名泳道区域，并通过滚轮查看后续卡片。JSDOM 没有布局计算能力，领域或客户端渲染检查无法独立证明滚动范围。
- 证据边界：动作看板已随 2026-10 工作台重设计移除；规则适用于任何嵌在可滚动容器里的列表。

## KB-114：重新选择同一输入设备也必须能够重建采集引擎

- 适用：`dsh-call` 本机音频切换与麦克风健康恢复。
- 根因：持久化的设备标识可能仍未改变，但原生采集路由已经失效。仅比较新旧 `deviceId` 会跳过重启，界面持续保留“未收到麦克风采样”或“所选麦克风不可用”。
- 规则：输入设备选择操作显式传递 `forceRestart`，即使选择同一行也重建采集引擎；普通开关麦克风只改变静音状态，避免把开关动作变成等待设备回执的切换操作。设备切换成功后再保存持久化标识，并清除采集健康窗口。
- 验证：`scripts/check-dsh-call-local.mjs` 覆盖健康输入、全零采样、设备切换失败回退、重新连接、关闭竞争，以及重新选择同一设备后的即时恢复。

## KB-115：悬浮窗口缩放控件必须属于底部工具栏

- 适用：`dsh-call` 系统悬浮窗口的角色缩放交互。
- 规则：缩放按钮作为工具栏最后一个动作渲染，保持右侧顺序。点击后在工具栏**下方**弹出一条无文字的细横向胶囊滑块（8px 灰轨 + 白填充，24px 命中高度，类似 iOS 控制中心），拖拽 50%–200%。位置由用户明确指定为工具栏下方，不得因“贴底会被裁切”改成上方；正确做法是让窗口永久预留空间：`.companion` 底部 padding 40px、Swift 窗口高度 `300 * scale + 120`，滑块落在这条预留带内。弹层用 `position:fixed`，系统窗口内用 `bottom` 锚定，应用内浮层用 `top`；拖动期间冻结坐标和宽度，松开后再对齐。系统窗口缩放必须由原生用 `setFrame` 固定左下角：`setContentSize` 保持左上角，窗口底边会随缩放上下移动，底部锚定的滑块因此在屏幕上漂移；窗口贴屏幕右缘时 `fitToScreen` 还会在变宽时横向推窗口，所以鼠标按下期间推迟夹紧，松开后再执行（真实原生窗口缩放 1→1.6→0.6 底边保持不变）。命中区必须包含 `[role=dialog]` 与 `[role=slider]`；滑块打开时工具栏保持显示。
- 验证：`scripts/check-dsh-call-controls.mjs` 检查工具按钮语义、胶囊滑块源、关闭态无文案和指针换算；`scripts/check-call-companion.mjs` 检查悬浮工具栏布局、对话框/滑块命中和生成源。

## KB-117：Cordis Context 包装器不能继承后覆盖 get

- 适用：插件需要把可选的模型服务注入现有 Coordinator，同时保留 `agents`、`attachments` 等宿主字段。
- 根因：Cordis Context 使用代理解析依赖。通过 `Object.create(ctx)` 继承 Context 后覆盖 `get`，再从覆盖方法调用 `ctx.get`，会被代理重新转发到覆盖方法，最终在 Host 启动阶段触发 `Maximum call stack size exceeded`。
- 规则：Coordinator 使用显式普通对象，只复制实际读取的宿主字段；原始 `get` 先绑定到宿主 Context，再由包装器转发。不要让包装器参与 Cordis 的代理原型链。
- 验证：Host 崩溃日志的调用链包含 `cordis Object.get`、`coordinatorContext.get` 的重复帧；修复后工作台领域、总览生成、客户端 Loader 和生成客户端检查均通过。

## KB-118：工作台总览模型提示必须声明完整 JSON 契约

- 适用：工作台总览建议生成，Web `0.1.5-rc.2`，2026-10-06 验证。
- 根因：模型适配器只要求返回 JSON，却没有在提示中列出 `schemaVersion`、`suggestions`、`category`、`content` 和 `relatedIds` 的完整结构。模型返回可读建议时可能省略 `schemaVersion`，领域校验随后把生成任务标记为失败，页面显示“模型建议结构无效”。
- 规则：系统提示必须包含可复制的最小 JSON 对象，明确分类集合、关联标识来源、建议数量、内容长度和空数组规则。适配器在校验前可将省略的 `schemaVersion` 归一化为当前版本，并继续执行记录标识和数量边界校验。
- 验证：当时的总览检查覆盖省略版本字段、超过十个关联标识和不存在标识（重设计后的标语与建议提示同样声明完整 JSON，`scripts/check-workbench-daily.mjs` 覆盖无效分类、空内容和不存在的关联编号）；隔离浏览器页面验证百分比显示为整数、总览标题移除以及无关系数据的用户可读空态。当时完整检查停在官方模型包解析阶段；后续确认检查入口使用了错误 Node 且未指定 Runtime，根因与修复见 KB-121。

## KB-119：桌面 Host 重启必须先验证 profile bundle 完整

- 适用：工作台数据迁移后重启 Desktop Host，涉及桌面 profile 的第三方插件。
- 根因：profile 引用了已经无法从 DSH 安装或 desktop profile 目录解析的插件包时，Host 会在启动前终止；工作台数据库和插件代码本身不会导致这个错误。
- 规则：数据迁移完成后先检查 profile 中每个 bundle 是否可解析，再进行界面验收。不要为了恢复单个插件而自动禁用第三方插件或修改 profile patch；这类配置变更需要用户明确授权。
- 验证：Host 启动输出明确报告缺少 `@dsh-plugins/dsh-live2d-pets`，工作台领域、客户端和生成产物检查仍可独立通过；界面实机验收保持未完成状态。

## KB-120：原生常驻读取不能放在永不返回的 GCD 块里

- 适用：DSH Call macOS 系统窗口 `companion/1`，Desktop `0.2.0-rc.2`，macOS arm64，2026-10-11 诊断与修复。
- 症状：`DSHCallCompanion` 运行 3 天后 `footprint` 约 24 GB，几乎全部为原生 `MALLOC_SMALL`，RSS 只有数十 MB，其余被压缩或换出；系统交换区接近占满，其他重负载任务被系统停止。增长约 100 KB/s，与用户操作无关；WebKit 页面进程不计入，companion 进程内 WebKit malloc 只有 2 MB。
- 根因：标准输入读取循环运行在 `DispatchQueue.global().async` 中的 `while true` 块里。全局并发队列不会在块内排空 autorelease pool，块永不返回，`FileHandle.availableData` 的缓冲区和 `JSONSerialization` 的对象树都被池持有，不会释放。Host 每 250 ms 无条件发送一次快照，每次读取保留约 18–25 KB。对象仍被池引用，`leaks` 不会将其报告为泄漏。
- 规则：常驻输入使用主队列 `DispatchSourceRead` 和 `read()`，每次可读事件都是一个短工作项，由 AppKit 运行循环排空对象；与 `receive()` 同在主线程，无需跨线程转发。不要只在原循环外加一层 `autoreleasepool` 后继续保留阻塞线程。其他需要长期运行的 Foundation 循环也必须让每轮迭代处于能被排空的池中。
- 诊断：不要对已膨胀的进程运行 `heap`、`leaks`、`vmmap`，这些工具会把换出的内存重新读入。先用 `footprint -f bytes <pid>` 按固定间隔采样，判断增长是否线性、是否与定时消息同频；再用新进程逐条（每次读取一条）送入快照复现。批量写入会让多条消息合并到一次读取中，每条消息的泄漏量会被严重低估（同一循环下约为 0.4 KB 对 11.5 KB）。
- 回归：`scripts/check-call-companion-memory.mjs` 驱动经清单校验的包内二进制。预热后逐条发送 2000 份快照，以有序测试脚本回执确认消息已全部处理，要求 `footprint` 增长低于 4 MB；同时覆盖跨读取分片、单次读取多行、EOF 正常退出和超长未终止行。修复前的二进制在同一检查中增长 35.5 MB 并失败，修复后增长在 ±2 MB 噪声范围内。


## KB-121：检查入口必须绑定固定 Node 与官方 Runtime

- 适用：Web DSH `0.1.5-rc.2` / Node `26.9.0`；Desktop `0.2.0-rc.2` / Electron Node `24.18.1`。2026-10-12 核验。
- 症状：直接运行 `npm run check`，资讯检查在 `hostModule('@deepseek-ai/dsh-llm')` 报“当前 Host 缺少”。官方 Web 与 Desktop 均已有同版本模型服务包。
- 根因：检查命令继承系统 Node `26.0.0`，环境没有 `DSH_RUNTIME_ROOT`。资讯检查先于 `dsh-runtime.mjs` 的版本校验执行；模块解析只能看到插件与检查脚本目录，找不到安装在独立官方 Runtime 中的模型包。Web 启动包装器已有正确环境，独立 npm 检查没有建立该环境。
- 修复：所有 npm 检查入口使用 `scripts/run-checks.mjs`，先读取显式 Runtime 或 Web Profile 链接，验证官方 DSH、模型包和 Node 版本，再给全部检查传递同一环境。显式错误路径、版本不匹配和缺失安装立即拒绝。检查命令保留在 `scripts/check-suites.json`，无需在自研包中复制官方依赖。
- 验证：`check-check-environment.mjs` 覆盖默认链接解析、显式覆盖、子进程环境、路径缺失与版本拒绝。普通 `npm run check:news` 的五组检查通过，包括官方适配器的本地 HTTP 流。官方 Desktop 内置运行时也已实际加载 `BlockAssembler`、`createUserMessage`。全量检查越过资讯阶段后，在灵感提交工作台的字段契约检查发现独立失败；该失败与官方模型包定位分别报告。
- 限制：此验收没有重启正式 Host，没有使用真实模型服务，也不证明产品的全部模型调用链已验收。Desktop 专项继续通过官方 Electron 和隔离 Profile 执行。

## KB-122：跨端短期租约必须从原挑战开始计时

- 适用：Remote `eva-mobile/1` 认证基础模块，Node `26.9.0`，2026-10-13；当前尚未接入正式 DSH Host 或 Android。
- 症状：把云端绝对到期时间直接与 Host 的“当前时间加三十秒”比较，会使正常的时钟偏差触发过期或超长租约拒绝。收到迟到响应后重新计时，还会增加撤销的实际等待时间。
- 根因：云端签名证明使用服务时钟，Host 的停止期限属于本机时钟。两个绝对时间不能直接承担同一段经过时间的测量。
- 规则：Host 先生成不可预测的挑战并记录本机时间及单调时间。云端证明签名覆盖该挑战、授权版本、签发时间和到期时间。Host 校验签名期限最多三十秒，再从原挑战起点计算本机截止时间。迟到证明、系统时间回退和新连接都不能延长原期限。服务请求使用挑战返回的服务时间签名，由云端自己的时钟消费一次性 nonce。
- 验证：公开检查 `scripts/check-remote-mobile.mjs` 覆盖迟到租约和本机时间回退；闭源 `eva-connect/test/host-integration.mjs` 使用真实 HTTP、SQLite 和 PostgreSQL，覆盖云端与 Host 正负二十秒偏差，并确认三十秒后拒绝命令资格。
- 限制：此证据只覆盖协议计时。移动系统休眠、WSS 续租调度、媒体和下载停止仍需各自实机验证。


## KB-123：Android TLS 连接释放也必须离开主线程

- 适用：Eva Android 的 OkHttp 4.12.0、Android 36，以及官方 DSH Desktop 0.2.0-rc.2 本地中转联调。
- 症状：HTTPS 发现请求已完成，配对仍停在 pending，并持续重连。安全诊断显示 `NetworkOnMainThreadException`。
- 根因：请求放在 IO dispatcher 后，调用方回到主线程；`connectionPool.evictAll()` 关闭 TLS 连接仍可产生网络操作。
- 修复：连接池释放在客户端后台 executor 执行。关闭操作保持幂等，并释放 executor。取消旧连接任务后等待其清理，再建立新连接。
- 验证：Android 仪器测试通过真实 TLS / WSS，覆盖配对、强制断线恢复、电脑撤销与手机解除配对。实现和复现入口见 `apps/eva-android/README.md`。
- 验收边界：模拟器首次启动曾因加载缓慢出现 startup ANR。应读取 `ApplicationExitInfo` 区分运行器启动故障和用例失败；预编译测试包后，用例正常执行。模拟器结果不替代手机摄像头及后台策略验收。

## KB-124：手机 WebRTC 原生音频必须与 Electron Host 隔离

- 适用：Desktop `0.2.0-rc.2`、Electron `44.0.0` / Node `24.18.1`、`@roamhq/wrtc` `0.10.0`，macOS arm64，2026-10-13。
- 症状：角色数据通道正常工作；手机添加麦克风后，Host 以退出码 134 终止。JavaScript 没有收到异常。
- 定位：仅创建 `RTCAudioSource`、连接 `RTCAudioSink` 并送入 480 个采样即可在独立 Electron 进程复现；相同代码在普通 Node 收到 480 个采样并正常退出。这证明问题位于原生音频与 Electron 的兼容边界。Electron 官方另说明，外部 ArrayBuffer 与其内存隔离机制存在兼容约束；本次无原生错误文本，未进一步断言内部失败函数。参见 [Electron memory cage](https://www.electronjs.org/blog/v8-memory-cage)。
- 规则：Electron 内不得加载该 WebRTC 原生模块。独立 Node 子进程只持有媒体连接；Host 保留授权、资源选择、Call Provider 和 Main。IPC 有界，协商有期限，Host 授权失效立即终止媒体进程。子进程丢失 Host 帧或 IPC 后自行退出。
- 发行运行库边界：本机官方应用附带的 Node 24.21.0 受 macOS Library Validation 限制，加载第三方 `wrtc.node` 时报告 Team IDs 不同。当前验证使用独立安装的 Node。`DSH_CALL_MEDIA_NODE` 必须由启动环境传入；官方加载器拒绝在 `.dsh/.env` 中设置此类 `DSH_` 启动变量。不能依据附带 Node 文件存在就判定媒体可用。
- 验证：`check-call-mobile.mjs` 覆盖子进程异常退出、重复清理和授权失效。Android `VoiceFlowTest` 经过官方 Electron Host，完成双向音频、真实 Main 队列投递、断线和撤销；Host 持续运行。验收边界见 [本地连接契约](../../archive/eva-mobile-local.md)。

## KB-125：Eva 移动渲染构建需要安装 Pixi 的 CSP 适配器

- 适用：Eva Android WebView、PixiJS `6.5.10`、现有 Cubism 渲染器，2026-10-13。
- 症状：角色文件及哈希全部正确，WebView 仍没有角色。先出现 blob 资源被 CSP 拒绝；修正后出现 `new Function` 被拒绝。
- 根因：原有 Pixi ShaderSystem 会动态生成 JavaScript；仅导入 `@pixi/unsafe-eval` 的 ES 模块不会自动安装其适配器。渲染器另使用本地 blob 资源和 WebAssembly。
- 规则：移动入口显式调用 `install({ ShaderSystem })`，再复用同一 Eva 渲染器。CSP 允许必需的本地 blob 与 WebAssembly；JavaScript 字符串执行保持关闭。角色下载只包含数据，所有脚本随 APK 构建。
- 验证：Android `VoiceFlowTest` 检查实际 WebView 渲染帧数、页面错误和播放驱动的嘴型。只检查文件下载或构建成功不能证明角色已显示。

## KB-126：Android 收信计时不能取消已经消费的回执

- 适用：Eva Android、kotlinx.coroutines `1.10.2`，2026-10-13。
- 症状：Host 已完成签名回执，手机仍等待二十秒，随后关闭媒体并重新连接。
- 根因：`withTimeoutOrNull(100) { inbox.receive() }` 会取消接收协程。Channel 的 prompt cancellation 允许消息已经被消费、接收续执行仍被取消；未配置未交付回调时，该消息无法重新读取。参见 [Kotlin receive 契约](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.channels/-receive-channel/receive.html)。
- 规则：周期调度使用 `select` 选择接收或计时。计时分支只结束本轮等待，不取消已获选的接收。真正断线或父任务取消时继续释放全部媒体与待处理请求。
- 验证：`ReceiveFrameTest` 消费回执后故意延迟续执行，超过计时期限仍必须返回原回执；随后检查空闲计时及下一条消息。真实语音、任务执行、播报用例通过。

## KB-127：语音摘要清理 Markdown 前要保留算式含义

- 适用：Call `spokenResults` 与真实移动播报，2026-10-13。
- 症状：Main 的文件内容和结果为 `137*29 = 3973`，播报文本却变成 `13729 = 3973`。
- 根因：摘要将所有星号当作 Markdown 标记移除，导致乘数相邻。
- 修复：在清理格式前，将数字之间的单星号转换成“乘以”。加粗标记仍按原规则清理。
- 验证：`check-call-mobile.mjs` 覆盖连续乘法、负数、小数与加粗数字；原有 Call 交付检查通过。真实模型工具写入、读回、结果回执和手机播报另由 `LiveVoiceFlowTest` 验证。

## KB-128：ICE 重新协商不能只依据旧的收集完成状态

- 适用：Eva Android WebRTC `150.7871.01`、Host `@roamhq/wrtc` `0.10.0`，2026-10-13。
- 症状：TURN 初次通话正常，凭据续期时手机报告无法取得媒体连接地址。等待全部网卡收集完成又会使不可达网络接口拖延可用连接。
- 规则：重新协商要检查本轮 local SDP 已包含候选地址；旧的 `COMPLETE` 状态不能证明新 SDP 可用。非 trickle 协议使用有界收集时间，期限内保留已取得的候选，无候选时明确失败。协商使用互斥锁，避免用户开启麦克风与自动续期同时改写 SDP。
- 验证：实际 coturn 的 UDP 和 TCP 路径均选择 relay/relay 候选，并完成双向音频、数据及凭据续期。Android `VoiceFlowTest` 的 TURN 模式覆盖服务密钥轮换、通话中续期、断线和撤销。测试必须检查实际候选与音频，配置中出现 TURN 地址不足以证明使用了中转。

## KB-128：本地 MLX 语音验收必须限制缓存并测量物理占用

- 适用：Apple Silicon 上同时运行 MLX 小模型与 VoxCPM2；本机验证为 M5 Pro、48 GB、macOS 26.4、MLX 0.32.2。
- 根因：MLX 缓存会保留已经释放的分配。VoxCPM2 的活动张量约 2.34 GB 时，未限制的缓存曾增长至约 10.9 GB，进程物理占用达到约 13.5 GB，并增加系统交换内存。单看 RSS 或模型参数量会低估资源需求。
- 有效方法：为每个模型工作进程设置明确缓存上限，记录 Darwin `TASK_VM_INFO.phys_footprint`、MLX 活动与缓存字节，以及系统交换内存变化。RSS 与 MLX 数据不可相加。分别验证加载峰值和稳定合成，并保留块到达时间以检查音频连续供给。
- 跨引擎计量：llama.cpp 使用 mmap 时，文件映射权重没有全部计入物理足迹。同机 Qwen3.5-4B F16 的物理足迹约 1.59 GiB，RSS 峰值约 8.42 GiB；不能把前者当作完整模型占用。同一 Q4_K_M 改用 `--load-mode none` 后，物理足迹从约 1.59 GiB 升至 3.56 GiB，固定问题的回复一致。跨引擎同时保留物理足迹、RSS、映射方式和模型缓冲区信息，避免直接比较单一指标，也不能将有重叠的指标相加。
- 验证：隔离测试将 VoxCPM2 缓存限制为 1 GiB 后，进程稳定占用约 4.2 GB；256 MiB 上限下的 6 步合成在该桌面负载中频繁供给不足。缓存容量和实时能力必须联合验收。
- 播放检查：640/960 ms 启动缓冲仍出现欠载。双模型同进程、顺序使用 GPU 的最终 100 次测试，在 1920 ms 启动缓冲、3200 ms 队列下未出现欠载。取消通过独立控制路径清空队列，迟到 PCM 被拒收。起始音频长度与真实等待分别记录；这组测试还包含短话术回退，不能扩大为任意文本和负载的保证。
- 限制：单模型性能不能证明双模型与 DSH 实际负载下的表现；模拟播放缓冲不能证明真实扬声器打断延迟。当前推理约束见 [本地语音方案](../../archive/dsh-call-local-plan.md#14-本机组件实测形成的约束)。

## KB-129：自带 Python 需要联合验证 wheel 制品与模型特殊标记

- 适用：插件内独立 CPython 与 Pipecat、MLX LM、VoxWeft 联合发行。
- 根因：Pipecat 的间接依赖 `num2words → docopt` 不能直接完成仅 wheel 安装；安装成功也不能证明 tokenizer 与模型契约一致。
- 有效方法：在发行构建环境预制缺失的纯 Python wheel，固定全部制品哈希；推理环境使用自带解释器与隔离模式。AudioVAE 在构建环境转换，推理环境不安装 PyTorch。分别验证普通中文与模型特殊标记的 token ID。
- 验证：CPython 3.11.17 下联合依赖检查与离线模型加载通过。Transformers 4.57.6 / 5.10.0 的普通输入一致，但 VoxCPM2 的 `im_start` / `im_end` 从 73441 / 73440 变成 73443 / 73442。隔离修正直接读取模型的 `tokenizer.json`，保留中文多字词拆分；240 条普通文本与旧版参考一致，23 个特殊标记编号保持模型定义，52 条协议标记输入被拒绝。修正无需增加推理依赖，尚未集成到业务插件。
- 限制：本轮实际 MLX wheel 要求 macOS 26；中文目录下成功导入仅覆盖运行库搬动。干净机器安装、签名、全模型搬动与旧版系统均需独立验证。

## KB-130：小脑的分类与事实审查不能成为任务执行凭据

- 适用：Qwen3-4B 与 Qwen3.5 系列的本地陪伴、任务转交与状态播报，2026-10-13 至 2026-10-14 隔离验证。
- 问题：提示修改与同模型审查仍会漏过编造的共同经历。增加审查规则也曾使已经通过的进度判断回退。有限用例通过不能证明自然语言审查具有确定性。
- 有效边界：控制器根据类型化事实生成受理、状态和结果播报。检查请求标识、版本、接受状态，以及补充所属任务。模型输出只携带分类建议，主会话接收完整原始发言和任务引用。
- 验证：过期结果、其他请求回执、其他任务的补充回执和未接受回执均不能确认当前操作。最终 88 条意图案例仍有 4 条细分类别错误；28 条事实审查案例有 2 条漏检。因此分类不能直接创建或修改任务，自由闲聊审查仍需独立验收。
- 审查根因：强制选择标签后的相对分数没有经过事实正确率校准。52 条固定样本中，0.90 门限产生 1 条漏检、8 条误拦；删除门限变为 3 条漏检、5 条误拦。删除门限需要同时改进判断规则，不能独立作为修复。成对示例改善边界识别，另留未用于改提示的样本检查泛化。
- 分类根因：缺少近期交流和任务主题会把个人更正识别为任务补充，把等待闲聊识别为状态查询。加入语境与分类示例后，100 次回归没有出现闲聊与外部处理之间的错误分流；随后 16 条新表达仍有 1 条未来记忆能力问题错误。分类继续仅作建议。
- 来源边界：用户自述、助手历史、虚构情节与业务回执分别标记。模型会把助手此前编造的内容再次当作事实。要求生成引用或增加独立思考步骤均未消除该问题；格式可解析和引用可匹配不能证明整段回复正确。
- 短期记忆：小脑可以使用 DSH 提供的历史摘要和本次用户消息。能力提示应承认已有短期记忆，缺少某项事实只说明该项未知。隔离连续对话中，Qwen3.5-4B 4bit 能回忆摘要与部分更正，也曾把植物指代为宠物，并在空摘要时补写花卉偏好。摘要到达和上下文注入成功不能替代记忆准确性验收。
- 审查反例：新冻结的 24 条成对语料中，要求 4bit 模型先写理由再给结论，仍有 1 条漏检、6 条误拦。理由还会错误声称候选回复推断了首次尝试。审查输出需对照实际候选原文复核，不能把生成的理由作为正确判断的证据。
- 连续对话验证：孤立问答与真实回流的多轮脚本分开测试。Qwen3.5-4B 在 27 轮脚本中出现宠物、植物与人物事实混淆；移除全部助手历史或只引用上一条，也产生新指代错误。需要同时检查来源准确性和话题连续性，不能只通过删减上下文提高个别回忆题成绩。8bit 对照仍复现部分关键错误，量化精度没有单独解决问题。
- DSH 摘要边界：`0.2.0-rc.2` 的 `BasicCompactionEngine.summarize()` 通过官方 LLM 服务执行辅助请求，默认指令要求英文工程摘要。隔离实测包含两段合成中文历史、四种摘要形式、各重复两次，仍出现猫名遗漏、未知生日被改成确定排除、助手建议进入计划。34 条 JSON 引用全部通过原文匹配，摘要仍扩写了用户未确认的计划。引用匹配、语义支持和关键事实覆盖需要独立评价。
- 摘要计量边界：同一模型 tokenizer 下，详细来源 JSON 可能长于短历史。审计记录与交给小脑的文本应分别预算；官方摘要函数返回成功也不证明完整压缩事务通过缩减检查。真实摘要、人工校准摘要、相同近期原文和原始历史应采用同题对照，再区分摘要误差、上下文组织与模型生成误差。
- 真实摘要组合：已完成 264 条固定近期对话矩阵、36 轮实际回复回流和 96 条问句诊断。人工校准摘要与完整原文仍复现报告完成状态误读；连续回流把猫、狗与围巾归属混在一起。五组相同摘要的围巾题采用原生用户／助手角色时保留用户本人织完的核心事实，装入单条 JSON 后出现额外主体或状态错误。直接问法改善部分前提误读，追加核对规则仍不稳定。角色字段存在不等于模型遵守来源；问句、提示、模型与摘要均需分别验证，不能只归因于摘要遗漏或模型规模。
- 根因分离：保持问题、提示与种子相同，对照真实摘要、单处错误校正、完整原文和最小相关原话。仅修正生日未知被改成确定排除日期的摘要，即可恢复未知边界。报告、书架和围巾在最小材料中改善，重新加入近期消息又出现错误，说明输入组织影响这些具体结果。按来源选择的最小材料不能证明自动检索可靠。4bit 与 8bit 在最小材料中仍会把用户等同朋友；浮点权重也保留部分实体和状态错误。
- 跨引擎归因：固定官方权重、聊天模板、输入 token 和贪心生成，分别检查转换精度与量化格式。Qwen3.5-4B 在 MLX LM 0.32.0 与 llama.cpp b11429 的同源 F16 对照中，36 条回复文本完全一致；本组没有观察到 MLX 独有的回答错误。归一化权重偏移的 BF16/F32 转换差异已通过 81 组数值核验，提高该步骤精度没有改变事实题评分。不同四位量化格式具有不同权重，不能直接用其回答差异证明引擎缺陷；量化既可能修复个别答案，也可能新增错误。剩余问题继续按摘要来源、上下文组织与模型行为分别验证。
- 关系分组边界：按主体并列同类属性，对个别口味和宠物归属有改善；真实 DSH 新摘要仍会更换用户身份或否定物品名称。片段筛选可能丢失主体关系，直接陈述提示可能退化现实边界。少糖与喜欢甜味属于不同维度，评分应核对原始偏好及其主体。局部实体题通过不能作为摘要格式或提示的发布验收。
- 摘要证据边界：六段合成历史的两种压缩要求各重复两次，带原话证据的摘要仍会把未知姓名改成确定排除，并更换说话者或增加地点、时间。事实覆盖、来源支持、额外断言和摘要长度分别计量；引用存在及较高事实保留率不能替代完整正确性验收。评分由助手逐条审阅时必须注明尚未经用户复核，不称为人工验收。
- 问句评分边界：用户消息可以同时包含新事实陈述和疑问。将“排练定下来了，所以可以订场地了？”一律按旧摘要判错，会误伤有效更新。应分别测试明确告知、明确询问和假设，歧义句单列。四场景、三种表达、两个种子的独立对照中，Qwen3.5-4B 两种提示的核心状态判断均为 24/24，额外细节编造仍存在。此成绩不能解释为完整回复通过。
- 事实笔记边界：先生成相关事实再自由回应，在本次 14 道明确事实诊断中从 5/14 改善为 9/14，核对笔记仍可能误读原文；同组回应中位耗时从 0.73 秒增至 1.73 秒。明确故事续写也被收窄为资料未知。两次生成不能自动成为可信审查，事实、额外编造和正常创作必须分别验收。
- 原生短思考协议：2026-10-14 的 Qwen3.5-4B MLX 4bit 贪心隔离对照中，强制结束 48/128 token 思考后仍会输出分析文字或复制内部标签。官方建议采样组合的四题补充对照仍复现截断分析，结论限定到当前模型文件和运行方式。结束标记不能证明后续内容成为播报正文。思考、完整正文、输出截断和首个模型 token 分别计量；思考首 token 不能当作正文或发声时间。
- 单次生成的核对与回流：单次生成 `check` 与 `reply` 在部分固定题中改善事实回答，连续回流仍出现格式和来源错误。普通上下文的 39 轮中有 19 次缺失 JSON；加入中文来源提示后 39 次语法和字段结构通过，仍混淆人物、物品归属与完成状态。格式成功、核对理由和整段事实正确分别验收。协议失败保留用户发言，跳过无效助手回复；内部核对与未交付产物不能成为共同交流事实。
- 摘要未知范围：未知字段须限定到具体属性。新摘要曾同时保留白茶偏好并笼统写用户偏好未知，也曾保留虚构森林地点后追加地点未知。逐条引用和关键事实覆盖不能发现全部跨条矛盾；需要核验摘要内部的已知值、未知范围、说话者和来源编号。
- 体验边界：保留自由中文短句，审查后最多定向改写一次，失败时承接当前交流。Qwen3.5-4B 候选在 100 次回归中有 2 次永久陪伴请求采用限定承接；模型仍误读“第一次成功”，也可能暗示现实共同活动。正常安慰误拦、生成编造、语义准确性和自然度必须分开检查。9B 的更多资源消耗没有带来稳定的整体质量收益。
- 真源：[本地语音方案的事实边界](../../archive/dsh-call-local-plan.md#143-小脑事实边界与音色输入)。摘要实验仅调用隔离的官方 LLM 与压缩组件，没有向真实主会话提交业务任务。

## KB-131：MLX 前缀缓存必须同时管理 token 与计算位置

- 适用：MLX LM 0.32.0，Qwen3-4B 与 Qwen3.5-4B 的会话内短期上下文缓存。
- Qwen3 方法：比较完全相同的 token 前缀，裁剪分歧位置后的缓存。会话切换清空缓存。取消后同步计算，只保留已确认计算位置对应的 token。
- 验证：追加输入、替换输入、事实变化、规则变化、会话切换、窗口缩短、取消及取消恢复的 8 项对照中，缓存路径与全新计算的输出 token 一致。4096 token 背景的重复前缀显著减少首个输出等待；完整重算仍有冷计算开销。
- Qwen3.5 方法：混合使用线性状态与注意力缓存，不能沿用任意前缀裁剪。复制完整静态前缀快照，取消时丢弃工作副本。7 项对照有 5 项 token 完全一致，另外两项措辞不同；新增 32 条审查的缓存与完整重算标签一致。不能声称自由生成逐 token 等价。正式实现还需限制快照数量、会话身份和生命周期。
- 限制：单个共享前缀的结果不能代表任意变化的历史。前台预算按完整消息保留内容，当前用户发言超出预算时保留原文并交由主会话处理。不能通过截断当前需求制造低延迟指标。
- 真源：[本地语音方案的前缀缓存](../../archive/dsh-call-local-plan.md#144-会话内前缀缓存)。

## KB-132：公网 TURN 验收必须检查协议响应和实际媒体

- 适用：Caddy HTTPS/WSS 与 coturn 分别监听端口的官方中转部署。
- 失败证据：公网 TCP socket 曾报告建连成功，实际 STUN 请求仍超时。服务器本机的 STUN 请求成功，公网 3478 抓包未收到测试请求。仅凭建连结果不能确认 TURN 可用。
- 检查方法：分别检查本机 STUN、公网 STUN、服务器入站包和云安全组。最后强制 relay 候选，验证双向非静音音频。公网信令成功和本地音频成功分别记录。
- NAT 根因：只有公网 `external-ip` 时，同机 relay/relay 的对端地址会落入私网拒绝范围。配置 `external-ip=公网IPv4/本机内网IPv4` 与明确的 `relay-ip` 后，两条音频路径通过。coturn 完整映射只明确放行该中转地址，其他私网规则继续保留。依据：[coturn 4.7.0 地址映射实现](https://github.com/coturn/coturn/blob/4.7.0/src/apps/relay/mainrelay.c)。
- 验证：云安全组放行后，公网 UDP/TCP STUN 和两条 relay/relay 双向音频均通过。回环、云元数据、Docker 内网和其他私网权限请求被拒绝。公网协议检查没有使用真实 Call 或 Main。参见[移动连接契约](../../archive/eva-mobile-local.md)。


## KB-133：手机状态回执必须排除桌面麦克风校准数据

- 适用：Desktop `0.2.0-rc.2`、Call Mobile、Remote `eva-mobile/1`，2026-10-13 公网验收。
- 症状：手机刚开启真实通话，Host WSS 以 1009 关闭，随后媒体授权失效。关闭时租约仍有二十余秒。
- 根因：完整 `LocalVoice.state()` 包含桌面唤醒校准数据。本机校准 JSON 约 68 KB，签名后的手机回执超过中转服务 32 KiB 消息限制。没有校准数据的隔离配置未暴露问题。
- 修复：移动接口明确投影所需状态，限制字幕和最近两项任务的文字长度；开启通话响应只携带阶段和错误。校准及桌面设备设置留在本机。
- 验证：`check-call-mobile.mjs` 使用大体积校准数据和中文长文本，检查字段隔离及签名消息容量。真实 Desktop 配置随后通过公网 TURN 输入语音，并完成 Main 写入、读回及结果音频生成。完整安卓验收范围见[移动连接契约](../../archive/eva-mobile-local.md)。

## KB-134：Host 心跳接收不能等待媒体操作完成

- 适用：Remote Host WSS 将业务消息串行分发的实现。
- 根因：媒体协商会等待网络；心跳若进入同一队列，已经收到的心跳不能及时刷新存活时间。
- 规则：接收端立即处理心跳，业务命令继续串行执行。检查当前 socket 身份，丢弃旧连接迟到事件。
- 验证：`check-remote-mobile.mjs` 挂起媒体操作并推进时钟。期间持续收到心跳时保留连接；真正停止心跳后终止连接。该问题与超大回执触发的 1009 分别验证。


## KB-135：安卓角色验收必须检查画布尺寸

- 适用：Compose `AndroidView` 内嵌透明 `WebView`，使用 Call 角色播放器。
- 失败证据：角色帧数已超过三十，页面状态为空，实际画布高度仍为零。旧播放器将渲染高度限制为一个像素，因此仅检查帧数会误报成功。
- 修复：创建 WebView 时明确设置宽高为 `ViewGroup.LayoutParams.MATCH_PARENT`。HTML 使用视口尺寸。只把 CSS 百分比高度换成视口高度，仍未修复原生测量约束。
- 验证：`PresentationTest` 同时检查帧数、加载状态和有效渲染尺寸。历史模拟器截图确认旧角色实际可见；更换精灵素材后重新执行画面验收。连接后角色也由 `VoiceFlowTest` 检查尺寸。
- 真源：当时的 `apps/eva-android/README.md`，该应用已于 2026-12-29 删除，见 git 历史。

## KB-136：语音结束决策必须保护恢复说话的输入边界

- 适用：流式 ASR、Silero VAD、Smart Turn 和静音超时组合；2026-10-14 在 Pipecat 1.12.0、sherpa-onnx 1.13.8 的独立 CPU 实验中核验。
- 根因：VAD 的原始语音概率、音量平滑和起声确认具有不同的时间边界。用户恢复说话时，原始概率已经较高，确认状态仍可为 QUIET。超时提交随后重置识别流，截去恢复发言的前部。
- 失败证据：一条实际节奏回放中，原始概率约 0.799、音量约 0.310。超时提交比确认起声提前约 80 ms；“不要取消任务”变成“要取消任务”。整条音频连续识别保留了“不”字，问题发生在提交和重置边界。
- 约束：持续保存已收到的输入。语音恢复候选、确认起声、ASR 收尾和正式提交分别管理。结束候选不能直接清空仍在接收的识别流。异步语义预测携带音频截点及输入版本；新语音出现后，旧结果失效。
- 回归：覆盖超时前、超时附近和超时后的续句，检查否定词、数字、姓名及自我修正。分别记录续句前提交、续句起声期间提交和完整文字。迟到的完成预测不得结束新内容。
- 验证限制：实验按原始概率暂停结束后保留了该否定词。其他恢复边界仍有失败，业务实现未修改。VAD 缩短起声条件和 Smart Turn 高完成概率都没有完成整条输入验收。
- 区间修复：结束候选保存输入版本、前段起点和前段终点。接收结果时核验这些字段，只消费该前段；候选终点之后的全部音频继续保留并重放到新识别流。处理结果时的当前位置不能直接成为消费终点。2026-10-14 的 263 条录音、两种 VAD 条件共 526 次回归中，原 14 次恢复说话切入降至零，音频区间全部连续且重建一致；原失败样本的 28 个否定、数字和修正字段全部保留。该结果限定于独立文件回放，业务实现未修改。
- 异步收尾：输入关闭须处理已经发起的定稿计算，并重新核验版本。曾在双视图计算期间直接丢弃录音结束后的结果，造成两个否定词样本没有定稿。注入 3.2 秒定稿延后后，有效结果能在输入关闭后提交；恢复声音导致失效的旧结果被拒绝，后续有效结果仍完成。输入关闭不创建新的结束候选。
- 识别分歧：音频完整仍可能出现 ASR 窗口差异。“四点半／四点”和“别取消／也取消”均有实测。保留各个候选与来源，不自行改写成确定要求。任一前段有关键分歧时，整条输入保持待确认；不能删除有分歧的前段后单独放行剩余文字。两个窗口一致也不能证明全文正确。原 ASR、VAD 和语义完整性继续单独验收。
- 测量方法：录音文件首尾静音不能直接充当开口和最后音素边界。使用独立标注或明确说明限制的能量估计；保留原始波形、未裁剪对照与全部失败结果。显式 ASR 结束标记和完整转写分别核验。
- 短句遗漏复现（2026-10-15）：同一有效合成录音的“我是谁”，完整文件识别保留“谁”，当前输入服务定稿为“我是”。定稿音频包含完整原始语音及尾部静音；保持结束位置不变，仅改变前置静音长度，也会改变尾字结果。54 组起点与补零对照证明，0.3–2.4 秒尾部补零没有稳定消除该窗口分歧。该证据确认了解码窗口敏感性，未证明真人原话的声音被截去，也未构成修复验收。
- 本机修复（2026-10-15）：SenseVoice 最终识别恢复了“我是谁”样本的尾字。两个模型对同一噪声窗口仍能同时误识别“别取消”为“也取消”。提前一帧或保留更多前置音频后出现正确否定词，证明仅检查两个固定视图不足以保护该样本。最终路径增加有界起点稳定性检查；检查只决定是否需要确认，不选择或拼接猜测文字。
- 核验范围回归（2026-10-15）：完整音频所有权缓存曾被直接作为 SenseVoice 补充视图。缓存中的前段提示音含“没”“一遍”，即使当前“我是谁呀”正确，也会制造关键字段分歧。独立连续样本 12/12 复现误拦；所有核验视图限制在当前识别起点额外 500 ms 后，12/12 保留原转写且通过。音频所有权连续性与当前语句的核验范围必须分别验证。真人历史可证实连续误拦，但缺少当时录音及候选，不能将该复现当作真人声学原因的完整证明。
- 业务放行：关键字段分歧发生后，取消本轮生成并读回完整原句。提示播放完毕后重置输入代次，防止后续半句绕过确认。用户的明确确认只能释放当前待确认原句；确认本身有分歧时继续等待。完整更正和新问题替代旧内容。主动停止播报、关闭输入与返回聆听撤销待确认内容。验证必须覆盖否定、含糊确认、旧确认、过期播放回执和新问题恢复。
- 真源：[中文输入与恢复说话边界](../../archive/dsh-call-local-plan.md#145-中文输入与恢复说话边界)。

## KB-137：桌面设置转发与语音挂断必须分别验证

- 适用：Desktop `0.2.0-rc.2` 的 `dsh-app://app` 页面和 Call 线路切换。
- 设置失败：Desktop 转发器校验应用来源后，移除 Origin、Host 和 Sec-Fetch-Site，再注入已认证 Cookie。要求 HTTP Origin 必须存在的自注册设置校验路由会拒绝正常桌面保存。普通浏览器同源测试曾漏掉此问题。
- 规则：Origin 缺失的设置请求须同时满足精确本机地址、回环 socket、非跨站请求，以及 Connection 的 `requestRejection` 认证。缺失 Origin 本身不构成授权。语音 WebSocket 的来源规则独立保留。
- 挂断失败：在通话失效之前异步读取新线路，会给已经排队的告别播报留下可运行窗口。`check-call-social.mjs` 的 hangup 场景在此窗口发出一次播报。
- 规则：挂断立即使通话失效并关闭事件连接，再读取配置和保存换线目标。旧播报、识别和工具回执均须服从通话失效状态。
- 验证：配置检查覆盖无 Origin 的认证请求、匿名请求、跨站来源、伪造 Host 和非回环连接。告别播报检查覆盖静音、关闭、异常、超时和迟到事件；线路测试同时验证待办执行身份保留与通知责任转移。
- 自动切换（2026-10-15）：保存完成事件由配置存储在原子写入后发布，Host 使用可释放订阅处理线路变化。旧通话先失效，再等待采集、Provider、启动中操作和清理任务。新聆听只接受当前切换版本。失败保存、相同线路保存、连续切换、清理失败、模型失败、显式停止和订阅释放分别回归。
- 真源：[语音线路](../../archive/dsh-call.md#语音线路)。

## KB-138：空应用名称会使 agent-desktop 全局枚举失败

- 适用：macOS、官方 `agent-desktop@0.9.4`；2026-10-15 本机复现。
- 症状：`list-apps` 返回 `application_inventory_unstable`；`list-windows` 返回 `global_window_inventory_unstable`，并带有 `last_code=APP_UNRESPONSIVE`、`last_kind=appkit_bridge`。调用约五秒后返回 `TIMEOUT`。指定应用名称的窗口查询也可受全局枚举失败影响。
- 根因：上游 `crates/macos/src/system/appkit_bridge.m` 遍历 `NSWorkspace.runningApplications`。任何可列举记录的 `localizedName` 为空，都会返回 `status=2`，拒绝整份清单。本机 `com.apple.FollowUpUI` 的存活进程持续返回空名称，触发该分支。错误中的 `APP_UNRESPONSIVE` 不能单独证明目标业务应用无响应。
- 验证：真实 DSH 调用记录与独立原生程序查询返回相同错误。独立诊断进程的辅助功能和屏幕录制检查均为 granted。直接编译固定发行标签的 AppKit 桥接源码，连续得到 `status=2`。临时对照程序仅在名称为空时使用 `bundleIdentifier`，得到 `status=0` 和非空 JSON；随后原版仍返回 `status=2`。
- 排查：检查单项 batch 回执，再区分权限、全局枚举和目标窗口故障。复核空名称、进程身份及桥接状态，保留当前宿主的权限边界。持久异常记录未变化时，重复查询仍会失败。
- 修复：插件直接使用固定上游源码构建的 arm64/x64 程序与 helper。唯一修改文件为 `appkit_bridge.m`；缺失名称依次使用应用标识、可执行文件名、进程编号。保留进程身份及无效记录检查。构建入口核验上游源码包和原始文件哈希，Host 核验修改源码与程序哈希，源码和程序不一致时拒绝执行。
- 修复验收：原版在空名称回归中失败；修复版覆盖空值、空白、缺失标识、缺失路径、正常名称、重复编号、无效编号、异常长度、非法时间、禁止展示的进程和恢复路径。实际应用与窗口清单恢复成功，汽水音乐搜索框写入后独立读取成功，再恢复原值并回读确认。插件专项检查和官方 Desktop `0.2.0-rc.2` 隔离验收通过；当前桌面应用已正常退出并重新启动。
- 限制：输入回读证明元素值已改变，播放等业务结果仍需另行验收。一次窗口读取返回 CoreGraphics 超时，后续只读复查成功；该错误与空名称错误分别记录。完整项目检查在既有工作台 `originKind, externalRefs` 字段契约处失败。Intel 产物已编译并校验，未在 Intel 实机上验证。
- 真源：[插件契约](../../../packages/dsh-agent-desktop/README.md)、[上游固定版本桥接实现](https://github.com/lahfir/agent-desktop/blob/v0.9.4/crates/macos/src/system/appkit_bridge.m)。


## KB-139：按键语音须独立验证输入收尾和音频事件归属

- 适用：2026-10-15，Call 豆包 Provider 的按住说话模式和持续媒体连接。
- 实测：提交确认没有识别条目标识。一次发言可产生多个识别分段与修订。TTS 音频分段也可能没有 `response_id`，起始与完成事件携带标识。
- 输入规则：确认提交后立即停止接收新语音，在有界收尾窗口内收集本次全部识别分段。显式取消使当前识别归属失效。结果不确定时关闭当前识别连接，避免旧识别归入下一次按键。
- 播放规则：只有经过校验的指定文本播报起始事件可以建立当前回复。缺少标识的分段归入该回复。打断后保留已结束回复的标识，拒绝旧起始、旧完成和旧播放确认。无法确定起始归属时关闭连接。
- 失败与修复：直接按标识过滤会丢弃实际服务的音频分段。把流式 float32 音频视作 PCM16 会产生错误波形。按实际格式转换采样率，并使用已确认的起始事件管理后续分段。
- 验证：自动回归覆盖分段修订、缺少标识、取消、迟到结果与播放确认。真实服务探针在同一连接完成两次合成中文输入及指定回复；探针未创建 Main 任务。板子音频并发和真人收音仍需单独验收。
- 真源：[Passport Remote 接入](../../archive/ai-passport-remote.md)。

## KB-141：板子接入需要交接电脑自动聆听的语音所有权

- 适用：DSH Call、AI Passport 和默认开启的电脑自动聆听，2026-10-16。
- 现场证据：0.2.1 板子使用现有 Wi-Fi 和授权完成约四秒的握手，随后收到 `CALL_FAILED`。电脑持久通话状态为 `local=true`、`attention=listening`、`status=active`，尚未连接云端语音。
- 根因与复现：Passport 在准备语音前直接拒绝已有 `controller.active`。带真实 CallController 和 MainBridge 的回归重建电脑待机后，接入在 `AUDIO_BUSY` 处失败。APK 的启动流程已经释放电脑待机，板子此前没有执行这一步。
- 交接规则：核对电脑客户端与当前通话身份、待机状态及线路状态，释放该待机并等待清理。整个准备期间保留 Passport 语音所有权，防止自动聆听并发重启；清理后重新检查授权。
- 回归边界：正在通话、其他设备持有的待机、线路切换和并发接入不能自动接管；交接期间撤销授权不能创建新语音会话。
- 真源：[Passport Remote 接入](../../archive/ai-passport-remote.md)。


## KB-142：语音前段与实时队列需要一致的容量和处理规则

- 适用：AI Passport `0.2.2-eva-remote`、DSH Call，2026-10-17。
- 现场证据：按键输入后 DSH 记录 `INPUT_BACKPRESSURE`。板子同期记录约五百毫秒签名和媒体发送积压，Wi-Fi 保持在线。
- 根因：服务允许暂存签名开始消息之前一秒、五十帧音频；开始时将全部前段放入五百毫秒、二十五帧实时队列。有效六百毫秒前段就会在第二十六帧触发拒绝。定时器每二十毫秒只发送一帧，也无法消除事件调度抖动留下的积压。
- 修复：逐帧接收并转交有界前段。每次实时定时处理转交全部已到达帧。保留采样连续性、队列容量、帧过期、输入总时长及 Provider 发送容量限制。
- 验证：原实现被六百毫秒前段回归拒绝。修复通过前段、合并到达、队列满、过期、缺帧和 Main 单次交付测试。完整项目检查通过。
- 实机边界：修复加载后，一条约 6.38 秒录音完整送入 Main，任务已完成。第二次录音在板子触发过期，重连后的播报接收也失败。已确认的输入前段修复与剩余固件问题分别验收。
- 限制：同次设备断开还记录了 TLS 内存分配失败及多秒发送等待。它们是否独立持续，需要修复加载后的实机证据；主机回归不能证明声音播放正常。
- 真源：[Passport Remote 接入](../../archive/ai-passport-remote.md)。

## KB-140：嵌入式远程握手需要跨端字段与接收时间验证

- 适用：ESP32-C3、EVA Remote、持续控制与媒体连接，2026-10-16。
- 实测：板子完成 DSH 授权后重复重连。中转观测到一次挑战至响应耗时 22.275 秒。固件原握手限时十秒；其同步 HTTPS 请求也推迟心跳处理。
- 字段根因：DSH 媒体协商缺少 `serviceOrigin`。生产固件的目标校验会拒绝该回复。只模拟 JavaScript 设备的完整流程测试没有执行这段 C 校验。
- 修复方法：在已认证控制连接复用挑战与租约操作，并保持签名、一次性挑战和授权期限。心跳发送独立执行，接收时间在传输回调记录。媒体回复补全 origin，并让实际 DSH 输出通过生产 C 校验。
- 回归：22.275 秒握手仍受原始授权期限约束；过期、旧 epoch、错误随机数、错误媒体字段、重复证明、连接替换及撤销必须失败。既有 APK 链路继续验证。
- 限制：本地跨端测试使用隔离数据和确定的语音服务。新固件的持续连接、内存和语音体验仍需烧录后验证。
- 真源：[Passport Remote 接入](../../archive/ai-passport-remote.md)。

## KB-143：「连接手机」是导航「更多」里的动作条目，不进侧栏底部

- 适用：dsh-remote 与 dsh-assistant 的 `assistantApps`；DSH Desktop 0.2.2-rc.5。2026-12-08 实机验证。
- 演变：入口原先放在 `sidebar.footer.action`，先是叠放在设置行上（遮挡 Desktop 更新胶囊），后改为 Portal 进设置行做 flex 子项；设置行被 Vora 账户胶囊占用后，入口挤在胶囊旁边显得突兀，用户要求收进导航的「更多」（2026-12-08）。按 hash 类名、ARIA 属性或 DOM 层级猜设置行的做法都已删除。
- 契约：`assistantApps.register` 接受 `component`（产品页，叠在 Eva 聊天上）或 `select`（动作，自己打开对话框等界面）二者之一；两者同样参与排序、「更多」与「自定义导航」，默认都在「更多」。动作条目不会成为当前页，`assistantApps.open` 对它报错；导航点它时调用 `select({ trigger })`，主区域不变。
- dsh-remote：对话框挂在 `shell.overlay`（整个应用一份，同时轮询连接状态），导航图标右上角的圆点跟随状态；菜单行打开对话框后会被卸载，所以对话框关闭时不把焦点还给触发点。
- 检查注意：`check-style-contract.mjs` 只把带 `component` 的注册当产品页（要求顶栏避让与拖拽行），动作条目没有页面；正则要跨行匹配 `register({...})`，dsh-news 的注册是多行写法。
- 回归验证：`check-remote-client.mjs` 断言对话框注册在 `shell.overlay`、导航条目是动作而非页面、`select` 打开面板、图标带状态圆点；`check-assistant.mjs` 断言动作条目默认在「更多」、不能 `open`、`component` 与 `select` 必须二选一。Desktop 实测「更多」里出现「连接手机」，点开弹出连接面板，侧栏底部只剩账户胶囊。

## KB-144：整体换肤只能经主题覆盖层改 token，Desktop 侧栏与首帧另有平台差异

- 适用版本：Web `0.1.5-rc.2`、Desktop `0.2.1-rc.2` 的 `dsh-client-ui-theme`、`dsh-client-ui-layout`、`dsh-desktop-host`。
- 覆盖层契约：`ctx.theme.overrideTokens(source, tokens)` 只接受 `{ "--name": { light, dark } }`，裸字符串或缺任一模式直接抛 TypeError；同一 source 再次调用替换整层，disposer 只移除本次创建的层。ThemePresenter 把合成结果逐项写成 `body` 内联变量，变量名不限于 `--dsw-alias-*`。圆角尺寸由 `:root` 的 `--dsw-radius-xs…panel` 提供（另有约 420 处写死值）；形状由 `--dsw-corner-shape` 统一控制：官方在 `@supports` 内对 `*,:before,:after` 设置 `corner-shape: var(--dsw-corner-shape)`，圆形控件显式写 `corner-shape: round` 退出。覆盖该 token 为 `bevel` 即把全部圆角改为切角，圆形控件不受影响；实机评审认为全局切角过于突兀（胶囊按钮变六边形），主题已放弃这条路径，保留官方圆角。`register()` 注册的是独立主题 id，会替换明/暗偏好；与官方明/暗/跟随系统并存的主题插件用覆盖层。
- 局部换色：侧栏背景读 `--dsw-specific-sidebar-fill`，文字读 label 别名。在 `[data-slot="sidebar"]` 锚点上重新声明 label/hover/border 变量即可只改侧栏子树；Portal 的菜单和对话框不受影响。
- Desktop 侧栏：macOS 的 `[data-platform=darwin]` 规则把侧栏列按 40%（亮）/50%（暗）`color-mix` 透明并叠加窗口毛玻璃，比例写死；新会话按钮另有写死的 `#ffffff8c`。token 无法使其不透明，需用 `:has(> [data-slot="sidebar"])` 与 `button[aria-keyshortcuts="Meta+N"]` 等稳定属性覆盖，升级后须复验选择器。
- 首帧差异：Web 把 `webserver/index-inject` 行渲染进 index.html，遮罩是真正的首帧。Desktop 窗口直接读取 dist 中的静态 index.html（只插入 `__DSH_BOOT_READY__`），先显示官方 Loading 页；Host 就绪时 `dsh-desktop-host` 发送一次 `collectIndexInjections()`，页面再执行这些行。因此 Desktop 的行内数据在整个 Host 生命周期中固定，且晚于窗口首帧约 1 秒。
- 回归验证：`check-theme.mjs`；`check-desktop-runtime.mjs` 断言注入表包含启动画面；真实 Desktop 窗口用临时 `DSH_HOME`、独立 `--user-data-dir` 与 `--remote-debugging-port` 的 CDP 截屏核对时序与计算样式。

## KB-145：Assistant 在全新的 Web 0.1.5 Home 上无法创建 Preset

- 症状：临时 `DSH_HOME` 的 Web `0.1.5-rc.2` Profile 启动失败，`provisionAssistantPreset` 报 `agentPresets.register is not a function`。
- 根因：0.1.5 的 `agentPresets` 只有 `readDocument/copy/list` 等方法，没有 `register`；已有 Home 中存在 Assistant Preset 文档，走不到注册分支，所以正式环境不暴露问题。Desktop `0.2.1-rc.2` 有 `register`，同一路径正常。
- 影响：全新安装 Web 版 Assistant 会使整个插件树加载失败；隔离 Web 预览不能包含 Assistant。
- 修复（2026-11-05）：`provisionAssistantPreset` 按 `agentPresets.register` 是否存在选择路径，不按 `readDocument`：有 `register`（Desktop 0.2.1）就注册插件自有预设，没有（Web 0.1.5）就复制 `standard` 为用户预设后改写组合。回归：`check-assistant.mjs` 的「fresh Web 0.1.5 Home without preset registration」用只有 `readDocument/read/copy/list` 的预设服务首次引导，旧判断报 `agentPresets.register is not a function`。隔离 Web Host 已能经 Profile 整包加载 dsh-assistant（`scripts/preview-partners.mjs`）。

## KB-146：官方设置对话框渲染在侧栏子树内，侧栏局部换色会泄漏进设置页

- 适用版本：Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 的 `dsh-client-ui-settings-general`。
- 症状：启用 dsh-theme 的亮色主题时，设置对话框的导航文字被洗白、Super DSH 卡片底色变黑。
- 根因：`sidebar.settings` 的 `SettingsRoot` 在 `open` 时直接渲染 `SettingsPanel`（`role="presentation"` / `role="dialog"`），不 Portal，祖先链为 `settings.section → dialog → presentation → sidebar.settings → sidebar`。在 `[data-slot="sidebar"]` 上重声明的暗色变量因此被对话框继承。
- 规则：被改写的每个变量先在 `body` 上声明快照 `--x-page-*: var(--x)`（`var()` 在声明元素处求值，快照为页面值并向下继承），再在侧栏内的 `[role="dialog"]` 上把原变量指回快照。不要复制官方或主题取值，也不要用 `revert`/`inherit`：它们都会回落到侧栏祖先的取值。
- 回归验证：`check-theme.mjs` 断言每个侧栏变量都有快照与还原；浏览器实测设置卡片在亮色下为白底深字。
- 后续（2026-10-29）：按用户决定，亮色主题不再使用黑色侧栏，侧栏回到官方亮色变量，快照与还原机制随之删除。该规则仍适用于今后任何在侧栏子树里局部改写变量的方案。

## KB-147：Super DSH 插件面板走 keyed 子槽，表单行为测试须先装 DOM 再加载 react-dom

- 适用版本：DSH `0.1.5-rc.2`、`0.2.1-rc.3` 的 slot 契约。
- 契约：注册时以 `children: { name: { kind: 'keyed', scope: 'root' } }` 声明子槽，子项以 `register({ name, key })` 贡献，父级 `renderSlot(name, owner, { entryKey, fallback })` 按 key 分发；未声明前 `ctx.slots.inject` 自然等待。插件无法枚举某 key 是否有注册者，所以“是否有面板”由 `dsh.meta.settingsPanel` 静态声明，并由检查脚本核对两者一致。
- BUG 根因：Hub 客户端模块级 `var CSS = [...]` 遮蔽了全局 `CSS`，`CSS.supports('-webkit-text-security')` 恒为假，密钥字段一直退回 `type=password`，正是注释想避免的钥匙串提示。模块常量不得与浏览器全局同名。
- 测试陷阱：react-dom 在模块加载时探测 `input` 事件支持；若先 `require('react-dom')` 再把 JSDOM 的 `window/document` 挂到全局，受控输入派发 `input` 事件不会触发 `onChange`。DOM 全局须在加载 react-dom 之前就位（`navigator` 只读，用 `defineProperty`）。
- 回归验证：`check-hub.mjs` 在 JSDOM 中驱动生成产物，覆盖声明式隐藏、整数校验、只提交可见修改、规则恢复默认提交空值、保存失败保留修改、面板分发与分组放置；实时生效后的保存语义见 KB-161。

## KB-148：插件浮层玻璃须落在令牌作用域内，并按平台与偏好降级

- 适用版本：Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 下的插件自有界面。
- 规则：Radix `Portal` 默认挂到 `document.body`，离开插件根节点后读不到插件令牌（Hub 的 `--dshp-*`）。要么把浮层类名列进令牌声明的选择器（Hub 的 Select 面板与帮助气泡），要么给 `Portal` 传插件根节点作为 `container`（工作台）。浮层底色用 `color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, transparent)` 派生（暗色 80%），随主题换色，不复制参考产品的色值。
- 降级：`body[data-ds-dark-theme]` 切换暗色透明度与阴影；`@supports not (backdrop-filter: blur(1px))` 与 `prefers-reduced-transparency: reduce`、`forced-colors: active` 改为实色、去掉模糊。早期曾按 Cindy 透明窗口实测对 `:root[data-platform=win32]` 一律降级，但在 Vora Agent 的非透明 Windows 窗口上无需该限制（已于 KB-315 解除）。
- 回归验证：隔离工作台预览中 Select 面板计算样式为 90% 底色、`blur(6px)`、12px 圆角、`0 4px 16px` 阴影，宽度等于触发器；自定义弹窗遮罩为 50% 黑加 `blur(4px)`。

## KB-149：资讯样式包在 `@scope` 内，`:root` 会被改写成 `:scope`

- 适用范围：`packages/dsh-news/client/build.mjs` 生成的样式。
- 根因：构建把上游 `app.css` 包进 `@scope (.dsh-news-root)`，并把 `:root`、`html`、`body`、`:host` 一律替换为 `:scope`。写成 `:root[data-platform="win32"] .glass-pop` 的平台降级会变成 `:scope[data-platform="win32"] …`，而平台属性在 `<html>` 上，规则永不命中。
- 规则：资讯样式里需要匹配根元素属性时，直接写 `[data-platform="win32"] .x`（作用域内选择器仍可匹配作用域外的祖先），不要写 `:root`、`html` 或 `body`。暗色用资讯自己的 `[data-theme="dark"]`。Portal 内容须经 `useNewsPortal()` 挂进资讯根节点，否则作用域样式不生效。
- 平台与偏好降级现已由 dsh-theme 经契约令牌统一施加（KB-150），资讯样式不再写平台选择器；本条规则仍适用于任何需要匹配根元素属性的新样式。

## KB-150：插件风格经主题契约令牌开启，令牌须声明在 body 上

- 适用版本：Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3`。
- 规则：dsh-theme 以独立样式表在 `body` 上声明 `--sdsh-*`，插件写 `var(--sdsh-x, 官方令牌)`。不能声明在 `:root`：ThemePresenter 把官方 alias 写成 `body` 的内联变量，`:root` 上的 `color-mix(… var(--dsw-alias-bg-layer-1) …)` 会在 alias 不存在处求值。也不宜用 `overrideTokens`：它写成 `body` 内联变量，后续样式表无法再按平台或媒体查询降级。
- 优先级：亮色 `body`、暗色 `body[data-ds-dark-theme]`，降级用 `:root body`（与暗色同特异度、排在其后）与 `:root[data-platform="win32"] body`（更高），保证 Windows 与减少透明度在暗色下同样生效。
- 回归验证：`check-style-contract.mjs` 校验插件引用全部已发布且带回退；隔离 Host 对比主题开与关，Hub 保存按钮分别为胶囊 EVA 橙与 8px 官方主按钮，浮层分别为 90% 毛玻璃与官方实色、`--dsw-elevation-panel` 阴影。


## KB-151：壁纸毛玻璃只能挂在稳定锚点上，侧栏列不能成为包含块或层叠上下文

- 适用版本：Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 的 `dsh-client-ui-layout`、`dsh-client-ui-conversation`。
- 会遮住壁纸的官方表面与稳定锚点：外框 `[data-slot="root"] > *`（`--dsw-alias-bg-base`）、侧栏列 `:has(> [data-slot="sidebar"])` 与侧栏根 `[data-slot="sidebar"] > *`（`--dsw-specific-sidebar-fill`）、主栏 `:has(> [data-slot="main"])`、会话根 `[data-slot="main.conversation"] > *`（其 `data-phase` 为 `hero` / `active`）、会话底部的粘性输入区 `:has(> [data-slot="conversation.composer"])`（active 时为渐变到 `bg-base` 的遮挡带）、输入卡片 `[data-composer-card]`（`--dsw-specific-input-major`）。`data-slot` 节点本身是 `display: contents`。
- BUG 根因：在侧栏列上直接写 `backdrop-filter` 后，不 Portal 的官方设置对话框（`position: fixed`，见 KB-146）以侧栏列为包含块，被压缩进 280px 侧栏；改用 `isolation: isolate` 包住伪元素又会让对话框困在侧栏的层叠上下文里，被主栏内容盖住。规则：侧栏列只设 `position: relative` 与透明底，毛玻璃放在 `::before`（`z-index: -1`），伪元素加入 `body` 的层叠上下文，排在壁纸层之后、全部内容之前。`filter`、`transform`、`opacity`、`isolation`、`z-index` 都不能落在侧栏列上。
- 优先级：官方样式按需加载，晚于插件在 `head` 中插入的样式表；同特异度时官方胜出。Desktop `0.2.1-rc.3` 的 macOS 主栏选择器带平台属性，特异度高于 `body :has(> [data-slot="main"])`，导致已加载的壁纸被实色背景覆盖。主栏使用 `:root body :has(> [data-slot="main"])`；macOS 暗色侧栏另有主题属性，透明覆盖须使用 `:root[data-platform="darwin"] body :has(> [data-slot="sidebar"])`。仅检查 Web 默认平台无法发现此问题。
- 自定义图片契约：磁盘索引使用 `{ id, ext }`，Host 下发使用 `{ id, url }`。背景曾对下发对象再次拼接扩展名，产生 `.undefined` 请求和 404，而设置缩略图仍正常。Host 在解析外观前统一转换成公开描述，Client 的缩略图和背景都读取 `url`；首帧注入、`/state`、上传和删除响应必须保持同一形状。
- 组合材质：主会话曾通过 Assistant 的玻璃外壳追加固定模糊、遮罩和内阴影；主题壁纸设为可见度 100%、模糊 0px 后，该外壳仍然遮挡图像。主题与 Hub 的隔离预览未包含 Assistant，因此漏掉此路径。主会话及其标题区统一使用主题的 `--sdsh-page-*` 页面材质契约；有壁纸时页面材质透明，模糊只作用于底层图像。侧栏固定烟熏效果改为同一可调遮罩，两栏交界移除官方描边和主会话内阴影。输入卡片与浮动小窗保留各自材质。
- 设置语义：界面「背景不透明度」为 0–100%，显示和提交均转换为 `100 - wallpaperVisibility`；保存字段保持原有语义。验收必须同时读取两个滑块值、底层图像 filter、主会话 backdrop-filter、两栏背景与几何边界，检查零值保存后重新加载。
- 回归验证：`check-theme.mjs` 拒绝侧栏列规则出现上述属性，并要求每条覆盖以 `body`/`:root` 开头；隔离 Web 预览中打开设置，对话框位于 x=320、宽 800 且盖在主栏之上。
- 2026-10-29 验证：真实 Desktop 控制台确认 `.undefined` 图片 404；读取已安装 Desktop 的布局样式确认平台覆盖规则。新增回归检查明暗模式、macOS/Windows 和两种样式加载顺序，以及上传、保存、首帧、删除回退和 Client 释放。隔离 Web 页面验证预设与自定义图片加载成功；本次未重新加载正在使用语音的正式 Desktop 窗口。
- 同日组合验收：使用 Desktop `0.2.1-rc.3` 的真实客户端、Hub、主题和 Assistant，在独立数据目录通过浏览器验证明暗模式。不透明度 0%、模糊 0px 时，图像为 `blur(0px)`，主会话背景透明，额外模糊和内阴影均为 `none`，两栏边界差为 0px。实际面板还验证不透明度 100%、模糊 40px、保存与刷新恢复。该检查覆盖桌面版本页面和 macOS 样式，未操作正式桌面进程的原生语音功能。

## KB-152：插件 webServer 路由不在 DSH 页面令牌之后

- 适用版本：Web `0.1.5-rc.2`。
- 事实：`ctx.webServer.register` 注册的插件路由不校验 DSH 页面的 `?token=` 会话；对任意 `Host` 头返回 200（`/dsh-plugins/hub` 实测）。
- 规则：读路由只要涉及个人数据（如上传的壁纸），就和写路由一样要求回环 `Host`（同时防 DNS rebinding）与同源或直接请求，并对文件加 `Cross-Origin-Resource-Policy: same-origin`；内容无关个人数据的资源（主题预设图）可公开，但须带 `Content-Security-Policy: default-src 'none'`。用户上传按文件签名判定格式，拒绝 SVG，避免在本源执行脚本。
- 回归验证：`check-theme.mjs` 覆盖外部 Host、跨站、跨源写、路径穿越与伪装 PNG 的 SVG。

## KB-153：重命名 workspace 包后须重装依赖，隔离预览的 Hub 才能发现插件

- 症状：只含 Hub 与主题的隔离 Web 预览中，「Super DSH」显示未发现插件，`/dsh-plugins/hub` 返回空数组。
- 根因：预览 Profile 没有 `profileContext.dir`，Hub 退回从自身真实路径解析兄弟包，即仓库根 `node_modules/@dsh-plugins/*` 的 workspace 链接；`git mv` 改目录后旧链接失效，新包没有链接。官方插件清单本身正常列出了该包。
- 规则：重命名或新增包后执行 `npm install --offline` 刷新 workspace 链接与 `package-lock.json`；已安装的正式 Profile 另用 `scripts/migrate-super-dsh.mjs <profile>` 替换旧包引用。

## KB-154：Profile 迁移须用所属 Runtime 的 CLI，并读回 bundles 确认安装

- 适用版本：Web CLI `0.1.5-rc.2`（PATH 中的 `dsh`，pnpm 11.4）、Desktop `0.2.1-rc.3` 内置 CLI（`DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`，Node 24、pnpm 11.28）。
- 风险：用 PATH 中的 Web CLI 改 Desktop Profile，会以另一版本的 DSH 与 pnpm 重写其 `pnpm-lock.yaml`，可能重新解析官方依赖；应用运行时改写 Profile 会与其文件锁冲突。
- BUG 根因：Desktop 内置 CLI 在应用刚退出后执行 `plugin add`，在 `withFileLock` 内抛错，依赖已写入 `dependencies` 但未写入 `dsh.profile.bundles`；再次 `add` 只报告 `Already up to date`，不补 bundles。只看退出码的迁移会继续移除旧包，留下“旧插件已卸、新插件不加载”的 Profile。
- 规则：`scripts/migrate-super-dsh.mjs` 按 Profile 选择 CLI（`desktop` 用应用内置 CLI，可用 `DSH_DESKTOP_APP` 指定应用），应用运行时拒绝执行；`add` 之后读回 `package.json`，新包必须同时出现在依赖与 bundles 中才移除旧包，只有依赖没有 bundle 的半成品先 `remove` 再 `add`；移除后核对旧包消失，并清理 pnpm 留下的悬空链接。
- 回归验证：`check-product-split.mjs` 用假 CLI 重现半写入，断言首次运行停止且保留旧包、重跑按 remove → add → remove 旧包修复、运行中与 CLI 缺失时零调用；真实环境下 Desktop 运行时脚本拒绝执行，Profile 哈希不变。

## KB-155：Eva 官网构建须先检查输出目录与源码、输入安装包的重叠

- 适用范围：`apps/eva-site/build.mjs` 的静态官网与 APK 打包。
- 根因：仅比较输出目录与源码目录是否相等，会漏掉源码子目录。递归复制资源前创建输出目录，会在输入错误时污染源码；符号链接还会绕过字符串路径比较。
- 规则：写入前解析真实路径。拒绝源码的父目录、子目录和包含输入 APK 的输出目录。先校验版本、安装包和模板，再写入构建产物。
- 验证：无效版本、空 APK、缺失 APK 保留已有输出；源码父子目录与符号链接别名均在写入前被拒绝；正常独立目录构建后，下载文件的 SHA-256 与输入一致。构建与本机预览方式见 Eva 官网说明（Eva 官网未迁入本仓库）。

## KB-156：Eva 官网插画的强调色包含灯光与宠物外壳

- 适用素材：2026-10-26 用户提供的官网首页插画与下载区域人物、宠物图层。
- 已核实事实：首页红色背景光、人物反射和宠物灯光已合成进像素。宠物下半部外壳、耳部底面和侧部模块也使用红色。修改 CSS 变量后，这些图片区域仍需独立改色。
- 操作约束：保留橙发、橙瞳、肤色和服装固有色；按受光区域修改轮廓光、发丝光和反射。人物与宠物透明层须检查 alpha 通道，黑色预览背景不能证明图片不透明。整图色相旋转会同时改变人物固有色。
- 交付契约：界面与图标按同一方案构建。用户于 2026-10-27 选定灰雾蓝，并指定新的首页原图；该首页原图保留原始颜色与背景。用户于 2026-10-28 选择静态图配合代码效果。精简官网在首页使用玻璃鲸鱼二维原画，通过 CSS 添加整体悬浮与柔光，通过 JavaScript 添加鼠标视差。浅色强调背景使用深色文字，浅色内容区域使用配套深色强调文字。数值、图片位置与验收要求见 官网强调色规范（Eva 官网未迁入本仓库）。
- 背景融合：仅对左侧和顶部添加遮罩会留下右侧、底部的矩形边界；图片暗部与页面深蓝黑也存在色差。2026-10-27 使用统一页面底色、限定在首页内的 `lighten` 混合与四周渐变遮罩修正。桌面和手机浏览器验证了边缘过渡与角色点击状态，原图 SHA-256 保持一致。渐隐位置按构图设置，更换插画后须重新检查人物边缘。

## KB-157：Blender 宠物导出与网页透射材质

- 适用范围：Blender 5.4 Alpha 与 Three.js 0.186.1 的玻璃鲸鱼三维研究。官网已于 2026-10-28 改用静态原画与代码动效；本条保留三维研究中已核实的技术经验。
- 导出边界：仅设置 `use_selection` 会带入其他场景中已选中的默认 Cube。同时设置 `use_active_scene`，并验证唯一场景根节点与预期部件。发光曲线先转换为网格，避免光环与 HUD 遗失；源文件保持不变。
- 材质契约：Three.js 的透射预绘制只包含不透明物体。内部角色使用带透明裁切的发光表面，纳入透射预绘制；发光图像关闭漫反射，避免场景灯光使角色过曝。玻璃使用正面绘制和较低粗糙度。Cycles 体积材质由网页投影光束、局部照明与光晕近似表达，网页效果须独立验收。
- 资源与恢复：glTF 几何和纹理作为同源文件发布。WebGL 上下文恢复后重新生成环境反射贴图；旧 GPU 内容不能作为恢复依据。加载失败或上下文丢失期间显示原有透明预览图。
- 清晰度：Three.js 0.186.1 的物理材质着色器将粗糙度下限设为 0.0525，并加入曲面导数；透射采样层级还受折射率影响。降低折射率虽能减少模糊，也会削弱玻璃表现。当前通过 `onBeforeCompile` 仅让透射采样使用材质原始粗糙度，保留正常反射、折射率和厚度；固定依赖版本，测试核验替换位置与其他透射参数。角色原图的细节足以覆盖网页显示尺寸，避免把渲染损失误判为缺少模型面数。
- 发光与透明：角色贴图、灯环在 HDR 缓冲内绘制，局部照明提供舱内受光，Bloom 提供光晕。UnrealBloomPass 的模糊纹理 alpha 为不透明，直接合成会覆盖页面背景；输出分别保留场景 alpha 和光晕覆盖率。深色与浅色背景、上下文恢复后的实际画面均须核验。glTF 加载器会清理对象名，查找原始部件使用 `userData.name`；该契约已有回归测试。
- 角色轮廓光：整张浅色角色贴图统一提高发光强度会压缩五官对比，即使原图与画布分辨率足够，脸部仍会发白。当前增强贴图局部线条和中间色调对比，将提亮后的主体限制在 Bloom 阈值以下；相邻 alpha 的变化提供外轮廓发光，局部亮度差的正值提供内部笔画发光。使用亮度差绝对值会同时照亮线芯，降低眼睛和发丝对比；保留正值后，光线沿笔画明亮侧分布，深色线芯与平坦肤色保持清晰。边缘采样宽度按贴图像素和屏幕导数控制。网页原尺寸、放大画面和浅色背景用于检查发光范围。
- 屏幕密度：2026-10-28 实测页面 `devicePixelRatio=2`，370 CSS 像素宽的实时宠物画布仍为 370 像素。只在初始化时调用 `setPixelRatio` 会保留旧密度；CSS 宽度不变时 ResizeObserver 也不会触发。当前监听 resolution 媒体查询，并在每次触发后按新密度重新订阅；画布和 HDR/Bloom 缓冲同步调整。实际页面确认画布恢复到 740 像素，回归测试覆盖连续密度变化、旧监听移除和销毁。
- 验证：模型缺失时图片可见，恢复文件并刷新后显示三维模型；模拟图形上下文丢失与恢复通过。浏览器观察了左右鼠标视角变化、暂停像素稳定、手机布局与控制台。导出边界、资源完整性、角度限制与不同刷新率的平滑行为由官网测试覆盖。入口见 Eva 官网说明（Eva 官网未迁入本仓库）。

## KB-158：HiEva 伙伴会话复用主会话协议，侧栏区域须自行滚动

- 适用版本：Desktop `0.2.1-rc.3`。
- 伙伴会话：每个非 Assistant 预设复用 `MainSessionCoordinator` 的 candidate → active 协议，以及「私有初始化消息 + `agent/pre-step` 拒绝」的物化方式。会话在 `~/.dsh-plugins/assistant/partners/<presetId>/home` 运行，不调用模型、不注册工作区。隔离 Desktop 中首次点击创建并打开会话，再次点击续上同一 ID。初始化轮次在会话顶部显示为「已完成」，与主会话相同。
- 预设元数据：0.2.1 的 `agentPresets.list()` 只返回 `id/name/description/order/broken`，内置预设没有 `name`。显示名必须读取官方 `settings.agentPreset` 词典（`preset<Standard|Ptc|Minimal|Cordis>Name/Description`）。PTC 的 id 是 `ptc`，不是 `code`。预设没有头像字段，头像由插件自持。
- 最近消息：`sessions.list` 行的 `projectionValues.turnOutline` 末项包含 `prompt`（≤50 字）和定稿后的 `response`（≤120 字）。冷行可能没有该投影，用 `sessions.refreshProjections(id)` 补齐，不必打开会话。未读只有 `uiSession.sessionStatus` 的 `completionUnread` 布尔值，刷新后丢失，没有计数。
- 侧栏高度：官方 `regionArea` 是 `flex:1; min-height:0; overflow:hidden`，面板列表为 `flex:none`，因此上方官方行不会被挤压，但 `sidebar.workspaces` 内超出部分会被直接裁掉。600px 高的窗口里展开 HiEva 后，工作区树曾被压到 0 高度。规则：由 shadow 根容器自行纵向滚动，官方工作区保留最小高度。
- 设置跳转：0.2.1 没有公开的「打开设置某分区」API，`openSection` 是设置组件内部状态。因此 HiEva 不放「新建伙伴」入口。
- 后续（2026-11-05）：HiEva 改读伙伴库，预设伙伴的协调器与 `partners/resolve` 已删除，本条中关于预设伙伴会话、预设显示名与故障隔离的部分只适用于迁移前的旧数据；侧栏高度规则仍然有效。
- 故障隔离（2026-10-28 隔离 Desktop 复现）：只损坏一个伙伴的状态文件，已加载的页面仍能打开其他伙伴；刷新页面后，所有非 Eva 伙伴都消失，它们的会话落入官方「未分组」。根因：`partners/list` 一次聚合读取全部状态，其中任一次失败都会让整个列表失败，冷启动的客户端因此拿不到用于隐藏会话的伙伴集合。现规则：列表按伙伴逐个隔离读取失败，读不出状态的伙伴仍然列出、`sessionId` 为 `null`，损坏文件保持原样；只有打开它时 `partners/resolve` 才拒绝并报告错误。代价是损坏伙伴自己的旧会话 ID 不可知，会出现在官方树中，直到文件修复。验收须覆盖三种状态：故障前已加载、故障后刷新、文件恢复后；单次点击失败不能证明伙伴之间的故障隔离。
- 导航恢复：导航写入失败的提示单独存放在 `navigationError`，不与打开会话的 `error` 共用，因此打开伙伴不会清掉它，下一次成功写入会清掉它。Host 按顺序排队写入，每次写入都携带完整的折叠状态，所以只由最新一次写入决定界面：较早的失败已被后续写入覆盖，不回滚、不提示；最新一次失败才回退到 Host 最后确认的状态。验收须同时检查磁盘状态、展开状态和错误提示，并覆盖「旧写入失败、新写入在途」的交错情况。
- 导航偏好可重建（2026-10-28 实机复现）：用户日常 Desktop 中残留 2026-10-04 的旧 `navigation.json`，文件名和 `version: 1` 都与现行格式相同，内容却是 `pinnedAppIds`、布尔值 `collapsed` 和 `recent`，git 历史中查不到写入者。当时的实现照搬了会话状态「损坏即拒绝覆盖」的策略，导致每次折叠都写入失败、立即弹回，并持续显示 `collapsed must be an object`。根因在策略本身：折叠状态只是可替换的界面偏好，没有需要保护的数据。现规则：内容不符合当前格式时按默认值读取，下一次切换直接原子覆盖；只有文件本身无法读取时才报错。会话状态和置顶列表仍保留「损坏即拒绝覆盖」。隔离夹具只构造「非法 JSON」，无法暴露「同名同版本、旧结构」的残留，复用文件名时须用真实安装数据回放。
- 文字对比度：官方 Desktop 0.2.1 浅色外观的 `label-tertiary` 为 `#81858c`，在侧栏底色 `#f9fafb` 上只有 3.55:1，叠加 14% 强调色的选中行只有 3.00:1；`label-secondary` 为 `#61666b`，分别为 5.55:1 和 4.69:1。开启主题插件后的黑色侧栏上，tertiary 在琥珀强调色 `#FFB224` 的选中行降到 4.38:1。因此伙伴行的预览和时间改用 `label-secondary`。仍用 `label-tertiary` 显示可读文字的界面，在官方浅色外观下同样达不到 DESIGN.md §13 的 4.5:1，必须在实际普通、悬停、选中背景上逐一验算。
- 证据入口：`packages/dsh-assistant/dsh/{index.js,client.js}`、`scripts/check-assistant.mjs` 的伙伴与侧栏用例，以及隔离 Desktop 夹具（`scripts/desktop/fixture.mjs`）中的实测。

## KB-159：产品页须避让 macOS 窗口 chrome，页面材质由应用宿主统一提供

- 适用版本：Desktop `0.2.1-rc.3`（`dsh-client-ui-layout` 与 ui-web base.css）。Web `0.1.5-rc.2` 不发布下列变量，回退值为 0。
- 官方契约：macOS 下收起侧栏会把整列隐藏，框架随即在左上角挂载 root 作用域的 `shell.leading` 座，位于红绿灯右侧（`left:88px; top:11px`），里面放官方的「打开侧边栏」和新会话按钮。座挂载期间，`[data-sidebar-collapsed]` 框架上会声明 `--dsh-frame-leading-clearance`，非全屏为 160px，原生全屏为 84px；侧栏展开时不声明。根元素始终声明 `--dsh-frame-top-clearance`，macOS 为 48px，Windows 等于标题栏高度。官方会话标题行写 `padding-inline-start: max(0px, calc(var(--dsh-frame-leading-clearance,0px) - 20px))`，其中 20px 是标题栏自身的内边距。框架不声明 darwin drag：chrome 行带上 `data-window-drag` 后，由 base.css 统一设为 `-webkit-app-region: drag`；按钮、链接、输入框、`[tabindex]` 以及 dialog、menu、listbox 等角色会自动设为 no-drag。
- BUG 根因（顶栏遮挡）：产品页铺满中心工作区，顶栏左侧标题落在红绿灯和 leading 座下方。应用打开时官方会话标题栏被隐藏，主栏顶部因此没有任何拖拽行。规则：顶栏左内边距写 `max(本栏边距, var(--dsh-frame-leading-clearance, 0px))`，并声明 `data-window-drag`。窄布局没有顶栏时，在滚动容器外用 `--dsh-frame-top-clearance` 留出顶带。失败方案：把顶带加在页面内容的上内边距里，滚动后 `sticky top-0` 的工具条会回到红绿灯下方，「返回」按钮无法点击。资讯把 `dvh` 编译为 `cqh`，留出顶带的元素必须同时是 size container，页面最小高度才会扣除顶带，否则会多出 48px 的空滚动。
- BUG 根因（壁纸不可见）：主题只清空官方表面，并把 `--sdsh-page-surface` 设为透明。Assistant 应用表面另外铺了 86% 卡片色和外壳模糊，四个产品页的根节点或页面级容器又各自铺上 `--dsw-alias-bg-base` 实色，壁纸被这两层完全遮住。规则：应用表面与主会话共用 `--sdsh-page-*`，产品页不绘制页面底色。
- 回归验证：`check-style-contract.mjs` 要求注册了 `assistantApps` 的插件同时引用该避让变量和 `data-window-drag`，构造的缺失样本都会被拒绝。用构建产物的 CSS 搭建模拟框架后，三类顶栏标题在 160px 和 84px 处对齐，变量未发布时回到各自的边距；有壁纸时，应用表面和页面级容器都没有背景。正式 Desktop 窗口尚未重新加载验收。
- 证据入口：Desktop app.asar 中 `dsh-client-ui-layout` README 的「窗口 chrome 座」一节、`.frame[data-sidebar-collapsed]` 规则、ui-web base.css 的 `[data-window-drag]` 规则，以及 `scripts/check-style-contract.mjs`。

## KB-160：壁纸下产品页组件按遮罩逐级取半透明材质

- 适用范围：dsh-theme 壁纸模式与四个 `assistantApps` 产品页（工作台、健康、内容运营、资讯）。
- BUG 根因：KB-159 只让页面本身透明，卡片、按钮、输入框、标签、骨架和顶栏仍读官方实色层（`--dsw-alias-bg-layer-1/2`）或固定 86% 顶栏玻璃。在透明页面上，这些组件就成了一块块实色，和壁纸之间没有层次。只把页面背景调透明不够，必须让组件材质跟着用户的遮罩强度一起变化。
- 契约：主题只在设置壁纸时发布 `SDSH_WALLPAPER_TOKENS`。卡片为 `clamp(48%, 遮罩 + 32%, 100%)` 的卡片色，顶栏为 `clamp(40%, 遮罩 + 22%, 100%)`，内嵌区为正文色 7% 着色，所以任何可见度下各层都比页面更不透明。壁纸本身已作为图像模糊，卡片与内嵌区不再加 `backdrop-filter`（也避免卡片成为固定定位后代的包含块）；只有内容在下方滚动的顶栏使用 `--sdsh-bar-filter`。无壁纸时不发布卡片和内嵌令牌，插件保留官方实色。减少透明度与强制颜色模式下这两个令牌重置为 `initial`，插件回到各自的回退值。弹窗、菜单、提示仍用实色或浮层玻璃；作用域要限定在页面根节点，Portal 出去的对话框不能继承半透明卡片色。
- 失败模式：在半透明卡片上用卡片色覆盖做挖空，会露出底下的图形或页面实色。例如工作台进度环中心用 `::after` 盖了一层卡片色，资讯时间线圆点用页面色 `box-shadow` 描边。改用 `radial-gradient` 遮罩或几何留白。浮层提示也不能用卡片色作文字色，要用 `--dsw-alias-label-primary-inverted`。
- 回归验证：`check-theme.mjs` 断言壁纸令牌带遮罩阶梯、不含模糊，且减少透明度时会重置；`check-style-contract.mjs` 要求每个产品页都读取 `--sdsh-panel-surface`。用构建产物的 CSS 在 Chromium 中实测（暗色）：可见度 75% 时页面 25%、顶栏 47%、卡片 57%；可见度 100% 时为 0% / 40% / 48%；可见度 0% 和无壁纸时恢复官方实色，进度环中心透明。正式 Desktop 窗口须在重新加载后目视验收。

## KB-161：Super DSH 设置实时生效，按字段合并保存，不携带 revision

- 适用范围：`dsh-hub` 设置卡片与所有 `dsh-plugins.panel` 面板；宿主 `save-config` 不变。
- 契约：表单由已保存配置叠加用户修改构成，修改落地后即丢弃，表单重新跟随宿主。开关、下拉、滑块和面板 `setField` 立即保存；文本类字段停顿 600ms 或失焦时保存；secret 只在失焦或回车时保存；未通过校验的字段不提交。每张卡片同时只有一笔保存，后续修改在上一笔完成后提交；Section 将所有保存串行化。关闭设置时补存剩余的有效修改。面板 `save()` 改为「立即保存并等待落地」。
- BUG 根因与失败方案：起初沿用 revision 乐观锁。关闭设置时补存的请求可能晚于重新打开时的摘要加载，重开的卡片带着过期 revision，此后每次保存都被判冲突；由于失败不自动重试，表单卡在「未保存」，直到轮询刷新、用户再改一次。实时保存的补丁只含用户改过的字段，宿主按字段合并即可保留其他窗口对别的字段的修改，因此去掉 revision，同一字段以最后一次修改为准。去掉 revision 后仍需防止显示回滚：保存落地时递增轮询代次，丢弃所有在此之前发出的摘要。只在保存开始时递增代次没有作用，变异测试已证明这一点。
- 失败必须停在原值：保存失败后，若同一补丁再次触发自动保存，就会形成请求循环。错误状态记录失败的补丁，只有补丁变化或用户点「重试」才会重新提交。
- 主题外观面板：收起面板时不再把预览重置为已保存外观，而是等 `save()` 落地后读回 `/state`，同时清除预览，避免页面先闪回旧外观。
- 回归验证：`check-hub.mjs` 用模拟宿主（合并补丁并递增 revision）覆盖以下场景：失焦保存、停顿合并、密钥不在输入中途保存、校验失败不提交、恢复默认二次确认、拒绝后不循环与重试、关闭时补存、慢轮询不回滚、面板同一事件合并、面板 `save()` 在保存落地后 resolve 或在校验失败时 reject。变异验证：去掉关闭补存、失败保护或落地后递增代次，测试分别失败；失控的保存循环超过 200 次后挂起请求，使断言失败，而不是让测试一直运行。

## KB-162：SQLite 迁移前的「checkpoint 后复制文件」备份会静默缺数据

- 适用范围：所有用 `node:sqlite` 打开 WAL 数据库、并在迁移前复制文件做备份的插件；当前是工作台 `store.js` 的 `backupBeforeMigration`。
- BUG 根因：只要另一个连接停在旧的读快照上，`PRAGMA wal_checkpoint(TRUNCATE)` 不会报错，只返回 `busy=1`、`checkpointed < log`。此时复制的主文件缺少 WAL 里已提交的数据。现有实现不检查返回值，备份可能少行且无人察觉。
- 并发陷阱：两个进程同时启动时，后到的进程的检查点会按 `busy_timeout` 等到先到者迁移提交，复制到的是迁移后的文件，但备份名仍标着旧版本。
- 规则：
  - 迁移前备份必须要求 `busy=0` 且 `log = checkpointed`，否则拒绝迁移；也可以改用 `node:sqlite` 的 `backup()`。
  - 复制后读备份文件头第 60 字节（大端 uint32，即 `user_version`），确认仍是迁移前版本。不要以只读方式打开 WAL 副本来读版本，那样会在副本旁生成 `-wal` 和 `-shm`。
  - 备份完成到 `BEGIN IMMEDIATE` 之间若 `PRAGMA data_version` 变化，说明有其他连接提交，丢弃备份后重试。
  - 先校验 `application_id` 和 `user_version`，再设置 `journal_mode=WAL` 等 pragma。现有 store 先设 WAL 再校验，版本过高而被拒绝的文件头已经被改写。
- 可依赖的行为：`DROP`、`CREATE`、`ALTER` 和 `PRAGMA user_version` 放在同一个 `BEGIN IMMEDIATE` 事务里，抛错或被 SIGKILL 都会完整回滚到迁移前版本。
- 合表风险：按表分别建立的唯一索引（如幂等键）在合并成一张表后会跨表冲突，迁移须整体回滚，不能部分写入。
- 回归验证：工作台 v7 迁移演练（2026-10-30，真实库只读副本）中，旧快照下「checkpoint 后复制」得到 543 行，实际库为 544 行；校验返回值后拒绝迁移。并发启动、备份后写入、三处注入失败、SIGKILL、版本过高和外来库都有对应用例，去掉任一项防护的变异都会让用例失败。

## KB-163：判断 SQLite 库归属必须先读文件头，只读打开也会留下文件

- 适用范围：插件打开数据库前判断「是不是自己的库、是不是空库」，当前是工作台新库 `model/store.js`。
- 事实（Node v26.0.0 `node:sqlite`）：
  - 用 `readOnly: true` 打开 WAL 模式的库能读到尚未写回主文件的已提交数据，主文件和 `-wal` 字节不变，但会新建 `-shm`。只读打开不等于「不碰文件」。
  - WAL 尚未写回时，主文件头里的 `application_id`（偏移 68）、`user_version`（偏移 60）、schema cookie（偏移 40）都可能还是 0；只看文件头，会把本插件崩溃后的库误判成空库。
  - 只设过 `journal_mode=WAL`、还没建表的新库，schema cookie 为 0，可以据此识别并重建「设了 WAL 但建库前崩溃」的文件。
- 规则：先读文件头。`application_id` 非 0 且不是本插件的、或版本高于支持的，直接拒绝，不打开文件；只有 `application_id` 为 0 且 `-wal` 非空时，才只读打开探测 WAL 里的真实头信息。所有校验通过后才设置 pragma。
- 测试经验：多个 worker 用屏障同时起跑，也无法稳定复现「读到过期状态后再进写锁」的竞争。这类防护要用确定性交错测试验证（在 A 的事务入口先让 B 完成写入），否则变异测试会漏掉。
- 回归验证：`scripts/check-workbench-model-storage.mjs` 覆盖旧 organizer 库（含 WAL 未写回）、外来库（rollback 与 WAL 两种）、版本过高、非 SQLite 文件、符号链接，全部拒绝且文件不变；6 个进程同时首次建库只建一次 schema；去掉 WAL 探测或先设 pragma 后校验的变异都会让检查失败。

## KB-164：原始注册的 Tool 不校验参数，参数 schema 要守 DSH 子集并在工具边界自校验

- 适用：DSH `0.1.5-rc.2` 的 `dsh-tools`，插件通过 `scope.tools.register(definition)` 直接注册的工具。
- 事实（读 `dsh-tools/lib/index.js` 核实）：
  - `register()` 只用 `assertSupportedJsonSchema` 检查 `output.schema`，不检查 `parameters`，执行前也不拿参数对照 schema。只有 `defineTool()` 生成的工具才会严格校验参数。
  - DSH 支持的 JSON Schema 子集只有 `type`（单个类型，不支持类型数组）、`oneOf`、`properties`、`required`、布尔型 `additionalProperties`、`items`、标量 `enum`/`const`，外加 `description` 等注解。`minimum`、`maxItems`、`pattern`、`type: ['string','null']` 都在子集之外。
  - 工具抛错时，模型只看得到 `Error: <message>`；`HarnessError` 另外保留 `name` 和 `code`，自定义的 `details` 不会传给模型。
- 规则：参数 schema 只用子集，可空字段写成 `oneOf: [schema, { type: 'null' }]`，范围和长度交给领域层校验。工具外壳先按自己声明的 schema 校验参数（拒绝未知字段、类型不符和不满足 enum 的值），再交给领域层处理。模型需要的错误细节（如 `unknownTags`、`openItems`）要写进 `message`；`details` 统一带 `issues: []`，与 KB-021 的信封保持一致。
- 回归验证：`scripts/check-workbench-tools.mjs` 用 Runtime 的 `assertObjectJsonSchema` 检查全部工作台工具的参数和输出 schema，并覆盖未知字段、错误类型和 enum 越界；去掉 `additionalProperties` 检查或丢掉 `issues` 的变异都会让检查失败。

## KB-165：Assistant 工具的「本轮」与「用户原话」由 Session 事件推导，不信模型自报

- 适用：工作台第 2 期工具面（`packages/dsh-workbench/dsh/tools.js`），DSH `0.1.5-rc.2` 的 Session 事件。
- 契约：
  - 当前轮次取最后一个 `turn/start` 事件；它之后先出现 `turn/end` 就说明没有进行中的轮次，直接拒绝调用。轮次标识为 `<agent.id>:<turn/start 的 seq>`。Session 事件的 `seq` 等于它在日志中的位置，在会话内唯一且不会复用。
  - 写入授权只来自本轮的 `user/message`：`source.kind === 'user'`，或者 `callTaskAuthority.canWriteTodo(agent, message)` 为真的语音任务。插件通知、工具结果、网页正文和历史轮次都不算。
  - `quote` 必须逐字出现在本轮某一条授权消息里。比对时先做 NFKC，再忽略全部空白（模型常在中文字之间增删空格），至少两个字。核对通过后才把它作为 `actor.quote` 交给领域层。
  - 计划草稿记录提出它的轮次标识。`commit_plan` 要求当前轮次与它不同，并且带本轮原话，所以「同一轮预览后立即提交」和「拿历史轮次的确认去提交」都会被拒绝。
  - 原话检查只证明文字出自用户本轮消息，不证明完成事实。用户在同一条消息里既说「标成完成」又说「还没整理报告」时，工具层无法从语义上拒绝，只能由 skill 要求先问清楚。不要为此在工具层做否定词匹配。
- 验收范围（2026-10-31 用户澄清）：允许先创建用户明确要求的新空间和空项目；确认前检查拆解出的工作项未创建。每轮创建数量限制已移除。此前将空项目写入判为失败的标准撤销。
- 验收方法：通过真实主会话输入多项需求与明确未完成的请求，核对全部可写工具的实际调用和界面回读。
- 回归验证：`scripts/check-workbench-tools.mjs` 在真实 DSH Session 上模拟各轮次，覆盖插件通知轮次中全部写工具被拒且无任何写入、投递正文含注入指令时引用其中文字被拒、同轮提交、历史轮次确认、重复提交只写一次、过期、取消和语音授权。把轮次标识改成按调用 ID 生成、或去掉原话核对，对应的变异都会让检查失败。

## KB-166：测试插件依赖的 Cordis 服务要在插件作用域里 provide

- 适用：仓库检查脚本里用官方 `@deepseek-ai/cordis` `Context` 装载带 `inject` 的插件（DSH `0.1.5-rc.2`）。
- 症状：在根 Context 上直接 `host.provide('agents', value, true)` 后，`host.get('agents')` 能取到对象，但 `host.plugin(plugin)` 的 `apply` 一直不执行，插件停在等待注入的状态（fiber state 0）。
- 规则：在一个插件作用域里提供服务：`await host.plugin({ apply(scope) { scope.provide('agents', stub) } })`，之后装载的插件才会进入 `apply`。卸载后用 `host.get(name, false)` 断言服务已经撤销。
- 回归验证：`scripts/check-workbench-tools.mjs` 按这种方式装载 `dsh-workbench`，验证只给 Assistant Agent 注册工具、`workbenchCapture` v1 能写入新库、停用后保留的回调明确报「工作台已停用」、重新启用后数据完整。

## KB-167：同进程去重生成任务时，要在第一个 await 之前登记

- 适用：工作台协调层的每日标语和今日建议（`packages/dsh-workbench/dsh/coordinator.js`）。
- 根因：原写法先 `await` 模型就绪检查，再领取数据库记录并登记进行中的任务。两个并发的首次请求都会先通过「没有进行中任务」的判断；第二个请求领取时，数据库里已经是 `generating`，于是它拿到空标语返回，而不是等第一个请求的结果。
- 规则：async 方法在第一个 `await` 之前同步执行，所以要在任何 `await` 之前把整个生成流程（就绪检查、领取、调用模型）作为一个 Promise 登记到 Map 里，后续请求直接等它。跨进程和遗留记录仍由数据库领取事务保证只生成一次，超过 10 分钟未完成的领取视为放弃，可以重新领取。模型就绪失败（主会话或模型服务还没准备好）不写领取记录，不会用掉当天唯一一次标语生成。
- 回归验证：`scripts/check-workbench-daily.mjs` 让模型调用挂起，同时发出两个首次请求：两个请求都拿到同一条标语，模型只被调用一次。把登记挪回 `await` 之后、或者先领取再检查就绪，对应的变异都会让检查失败。

## KB-168：Assistant 应用里的 Esc 要逐层认领，面板内跳转后要接住焦点

- 适用：在 `assistantApps` 里注册、带浮层或侧面板的插件页面，Radix 1.x 浮层；2026-10-31 在工作台第 3 期 Client 上验证。
- 根因：Assistant 宿主在 `window` 上监听 keydown，遇到没有被 `preventDefault` 的 Escape 就关闭整个应用。Radix 的浮层在捕获阶段处理 Escape 并调用 `preventDefault`，早于 React 在页面根节点上的冒泡处理，所以页面能按「浮层 → 面板 → 宿主」的顺序逐层关闭，不需要 `stopPropagation`。第二个坑：面板里点链接切到另一条记录时，获得焦点的链接被卸载，焦点落到 `body`，此后的 Escape 不再经过页面根节点，直接到达宿主，整个应用被关掉。
- 规则：页面根节点的 Escape 处理先跳过 `defaultPrevented`，再在自己关闭面板时调用 `preventDefault`。面板内容因导航或刷新替换时，若焦点所在元素被卸载，把焦点交给面板容器（`tabIndex=-1`）。关闭面板后焦点回到打开它的行，行已不存在时回到页面根节点。
- 回归验证：`scripts/check-workbench-client.mjs` 断言 Select 打开时 Escape 只关 Select、焦点回到触发器、面板保留；面板打开时 Escape 只关面板且已被 `preventDefault`；没有面板时 Escape 才到达宿主；点依赖链接切换记录后焦点仍在面板内。删掉面板处理里的 `preventDefault` 的变异会让检查失败。隔离浏览器里用状态菜单复现了「菜单 → 面板 → 宿主」三次顺序。
- 焦点所在控件在原地消失或被禁用同样会让焦点落到 `body`（2026-10-31 桌面验收复现：状态菜单选「开始」后 Esc 退出整个工作台）。规则：请求进行中的触发器保持同一元素、可聚焦，只用 `aria-disabled` 拒绝打开，不替换成静态元素、不设 `disabled`；受控的 Radix `open` 不能写成 `open && !disabled`，否则 `useControllableState` 在值未变时不回调 `onOpenChange(false)`，请求结束后菜单会自己重新弹出。面板再兜底：Chrome 对被禁用的焦点元素会发 `focusout`（`relatedTarget` 为 `null`），对被移除的元素不发，所以同时监听 `focusout` 和子树 `MutationObserver`，焦点落到 `body` 时交给面板。
- 从 Radix 菜单项打开对话框：要等菜单卸载后再打开（在菜单的 `onCloseAutoFocus` 里 `preventDefault` 并打开）。若在 `onSelect` 里直接打开，鼠标路径下对话框遮罩滑到指针下方，菜单项收到 `pointerleave`，菜单内容把焦点抢回自己，随后菜单卸载，焦点落到 `body`，并出现 `Blocked aria-hidden` 警告；键盘路径没有 `pointerleave`，所以不复现。
- 共享控件同样适用：工作台的 `Button` 忙碌时曾设原生 `disabled`，第 4 期 QA（2026-11-01）在分拣写入失败后复现焦点落到 `body`。现在忙碌只设 `aria-disabled` 并忽略点击，非忙碌的禁用仍用原生 `disabled`。
- 回归验证：`check-workbench-client.mjs` 断言状态转换后焦点仍在同一触发器且菜单不重开、验收通过后焦点在面板且 Esc 只关面板、菜单打开时项被删除会关闭菜单；对应的三个变异（换回静态元素、去掉 `MutationObserver`、去掉禁用时关菜单）都会让检查失败。菜单到对话框的鼠标路径 jsdom 不能复现（没有 `pointerleave` 和退出动画），只能在真实浏览器里用 `scripts/preview-workbench.mjs` 验证。jsdom 节点用 `assert.equal` 比较失败时，Node 会遍历整个 DOM 生成差异并耗尽内存，比较节点用 `assert.ok(a === b, message)`。

## KB-169：用 `watchChanges` 测读取失败时，要先让游标前进

- 适用：所有用 `assistantApps.watchChanges` 刷新的插件 Client 及其 jsdom 检查。
- 根因：`watchChanges` 每次先读版本，只有游标变化、首次加载或上次刷新失败时才重新读取数据。检查里只把读取接口改成失败、不产生写入，后续节拍根本不会调用它，界面上没有错误也不代表失败路径被覆盖，检查会空过。
- 规则：读取失败与恢复的检查先注入失败，再产生一次真实写入让游标前进，断言出现可重试的错误且旧视图保留；然后撤掉失败、触发重试，断言错误消失、数据更新。外部改动的检查同理：先写入，再推进节拍，断言同一 DOM 节点被更新，而不是被重新挂载。
- 回归验证：`scripts/check-workbench-client.mjs` 的读取失败用例按上述顺序执行；去掉中间那次写入后，用例在修复前后都会通过，说明它没有测到失败路径。

## KB-170：DayPicker 键盘跨月会切换显示月份，日历回归必须固定“今天”

- 适用：React DayPicker `9.14.0`，健身饮食单月日历（`showOutsideDays` + `fixedWeeks`，周日起始）。
- 症状：`check-health-client.mjs` 在 2026-10-31 报 `Missing [data-date="2026-10-31"]`，前一天通过；Client 与检查脚本均未改动。
- 根因：DayPicker 的 `CalendarDay.isEqualTo` 同时比较日期与 `displayMonth`，键盘把焦点移到邻月日期时，即使该日期已作为外月格显示，也会调用 `goToMonth` 切到其所属月份。月末按 ArrowRight 后日历切到下月；下月 1 日若是周日（今天是周六月末，含周六年末），网格不含上月日期，“今天”随之消失。检查脚本假设键盘移动后今天仍可见，并用墙钟取今天，所以只在这类日期失败。Client 行为正确，未修改。
- 规则：键盘移动后断言焦点落在下一天且标题切到其月份，再用“今天”回到当月；依赖今天的 Client 回归须固定时钟，至少覆盖月中、普通月末、周六/周日月末、年末、周六年末与闰日，不能只在运行当天碰运气。
- 回归验证：`check-health-client.mjs` 以 Proxy 替换全局 `Date` 的无参构造与 `Date.now`，逐个固定上述日期跑完整流程，命令行参数可指定其他日期；删去回到“今天”的步骤后 2026-10-31 与 2022-12-31 失败，撤掉时钟固定后非当月日期失败。1900-01 与 2199-12 是领域边界月，网格不满 42 个日期按钮，不作为“今天”覆盖。

## KB-171：隔离预览要核对主题外观，须从官方 Host 读取运行时令牌

- 适用：Web `0.1.5-rc.2` 的 `dsh-web-frontend`，以及在隔离预览里核对插件页面亮暗、主题与壁纸材质的场景；2026-10-31 在工作台上验证。
- 根因：官方 `--dsw-*` 令牌不在任何样式表里（`dsh-web-frontend` 的 CSS 只有组件规则），由运行时主题服务在页面上注入。插件的隔离预览没有宿主，组件只能显示包内回退值；`--sdsh-*` 契约与壁纸令牌又都由 `--dsw-*` 混色得到，单独注入主题 CSS 也得不到真实材质。
- 方法：用 `scripts/preview-theme.mjs` 启动隔离的官方 Web Host（临时 DSH 主目录，带 dsh-theme），在亮、暗两种配色下遍历页面样式表与内联样式里出现的 `--dsw-*`、`--sdsh-*` 名称，读 `body` 的计算值（约 380 个）；再注入插件预览页面，同时注入 `wallpaperCss()` 与壁纸层，按 Assistant 应用表面补上 `--sdsh-page-*` 背景。读回卡片、顶栏和内嵌区的计算背景，与 KB-160 的阶梯对照。
- 证据边界：这是隔离核对，不等于正式 Desktop 的窗口 chrome、平台降级和真实壁纸已经验收。截图脚本属于一次性验收产物，不进仓库。

## KB-172：隔离 fixture 绕过公开入口建基础结构，会掩盖正式环境缺入口

- 适用：任何「新库从空开始」的插件（工作台 schema 1），以及用 fixture 准备数据的隔离预览和 Client 检查；2026-10-31 在工作台第 3 期上发现。
- 根因：新库建库只预置类型、结局和设置，不预置空间；而新建工作项和分拣入空间都必须带 `spaceId`。`createSpace` 只在领域层存在，21 个工具、RPC 和界面都没有调用它；空状态文案写「可以让 Eva 创建」，skill 却让用户去界面上建，两边互相指望。隔离预览、Client 检查和工具检查都用领域层直接建好 VOR、DSH、LIFE，所有检查都通过，可切换到本机后只有 `organizer_capture` 能写入，所有内容永远停在待分拣。
- 规则：fixture 可以直接调领域层准备数据，但每一种基础结构（空间这类其他写入的前提）至少要有一条检查从空库出发，只经公开入口（工具、RPC、界面）把它建出来，再写入依赖它的内容。新增「由人填写」或「由主会话写入」的定义时，核对它在界面、工具和 skill 三处说法一致且各有入口。
- 回归验证：`check-workbench-client.mjs` 用空 fixture 挂载，从「还没有空间」的按钮建空间，并断言进入新空间；`check-workbench-tools.mjs` 断言 `organizer_create_space` 缺原话、原话不在本轮、编号前缀非法、重名都拒绝且不写入。去掉对话框的 `onInteractOutside` 或名称输入的 `autoFocus`，Client 检查都会失败。

## KB-173：同一毫秒写入的记录按随机 ID 排序，检查不能假设先后

- 适用：工作台待分拣列表等按 `created_at` 排序、并以 `id`（随机 UUID）兜底的列表，以及在 fixture 里连续写入后断言顺序的检查；2026-11-01 在工作台第 4 期上发现。
- 根因：fixture 的时钟取 `Date.now()`，两次连续 `captureItem` 常落在同一毫秒，顺序便由随机 ID 决定。单独运行 `check-workbench-client.mjs` 能通过，放进 `npm run check` 后偶发失败。
- 规则：断言顺序的数据要用不同的时间写入（fixture 里用 `at()` 错开）；同一时刻写入的，只断言集合和「第一项被选中」这类与顺序无关的事实。

## KB-174：草稿里的决定要带上作出时的版本，提交时取最新版本等于没有并发控制

- 适用：先在界面暂存、再一次提交的批量决定（工作台周期确认），以及任何「订阅刷新数据、本地保留草稿」的界面；2026-11-01 在工作台第 4 期 QA 中发现。
- 根因：周期确认把决定存成 `{ itemId: action }`，提交时从当前 `items` 取 `expectedVersion`。外部修改经订阅刷新后，界面拿到的已经是新版本，领域层的版本校验必然通过，决定被套用到用户没看过的内容上。领域层的冲突回滚本身没问题，错在提交时挑选了哪个版本。已有检查只测「点确认那一刻才发生冲突」，没有等订阅先刷新，所以没发现。
- 规则：决定存 `{ action, version }`，提交用决定时的版本；实时版本与之不同时，界面把该决定当作未决定显示并提示重新决定，提交交给领域层整体拒绝。不能静默丢弃失效的决定，否则用户会在不知情的情况下按默认处理提交。
- 回归验证：`check-workbench-client.mjs` 先外部修改、推进节拍等界面刷新，再断言出现「决定后已在别处修改」、确认失败且不写入，重新决定后才能确认；移出本期的决定失效后，该项回到计划。把提交改回取 `item.version` 后检查失败。

- 同一机制也出现在单字段输入上（2026-11-02 第 5 期验收）：「自定义」的 `CommitInput` 编辑中保留草稿，订阅刷新却换掉了闭包着新版本的 `onCommit`，旧草稿以外部修改后的版本提交并覆盖了外部改名。规则相同：编辑开始（聚焦）时记下当时的值和 `onCommit`，提交用这一份；草稿等于编辑起点或最新值时不提交。`check-workbench-client.mjs` 在标签名上先输入、外部改名、等界面刷新再失焦，断言外部名称和版本不变且行内显示冲突；把提交改回调用最新的 `onCommit` 后检查失败。

## KB-175：会被卸载的条目不能持有焦点，检查要把按键发给焦点所在元素

- 适用：列表条目会因处理或外部刷新而消失的 listbox（工作台待分拣），以及用 jsdom 测试快捷键的 Client 检查；2026-11-01 在工作台第 4 期 QA 中发现。
- 根因：待分拣用 roving tabindex 把焦点放在条目上。按 A 采纳后条目被卸载，焦点落到 `body`，而快捷键挂在页面根节点上，后续按键收不到。检查把按键直接派发到 `main`，绕过了焦点，所以一直通过。
- 规则：条目会消失的列表，焦点放在列表容器上，用 `aria-activedescendant` 指向当前条目，选中项的焦点环画在条目上。按钮完成处理后，焦点只在仍位于本页或已落到 `body` 时交回列表，不抢走用户移到别处的焦点。检查要先让真实元素获得焦点，再把按键派发给 `document.activeElement`。
- 回归验证：`check-workbench-client.mjs` 点击条目后断言焦点在列表上，连续按 A、D 都生效；写入失败时焦点留在按钮上并能直接重试；请求进行中把焦点移到别处，完成后焦点不被拉回。换回旧的 `triage.js` 后检查失败。
- 补充（伙伴聊天，2026-11-05）：控件在聚焦时被卸载的场景很多（作答后的审批卡、删掉的排队项、本轮结束后消失的「停止」），逐个处理会漏。Chromium 152 在移除已聚焦元素时会对它派发 `blur` 与冒泡的 `focusout`（`relatedTarget` 为 null，实测），所以聊天根节点统一监听 `focusout`，下一帧若离开的元素已不在文档、焦点落在 `body`，就把焦点交给输入框；元素还在（切走窗口、点在文字上）时不动。jsdom 移除元素时什么事件都不发，`check-partner-chat.mjs` 用一个包住 `Node.prototype.removeChild` 的垫片按 Chromium 的顺序先派发 `focusout`，并先 `focus()` 再 `click()`（jsdom 点击不移动焦点）。去掉这条处理后，删除排队项、作答卡片、停止后的三条断言失败。

## KB-176：未提交的界面草稿要存到 Host，并且每次修改立即发送

- 适用：先暂存、再一次提交的界面（工作台周期确认）；Desktop 页面与隔离预览；2026-11-01 在工作台第 4 期 QA 中复现。
- 根因：决定和目标只放在 React 状态里，重新加载即丢失。Desktop 的页面源不保证跨启动稳定（见 assistant 文档），localStorage 不能承担要可靠恢复的草稿。
- 失败方案：把文档改成「重新加载后不恢复」不是修复。输入停顿 400 ms 再保存、离开页面时补发也不够：真实浏览器里输入后立即重新加载，补发的请求随页面一起被取消，移除操作恢复了而目标丢失。
- 规则：草稿存在插件自己的库（`cycle_drafts`），与正式计划分开，确认在同一事务里删除，周期结束时一并删除。每次修改立即发送，同一时刻只有一个保存在途，后到的只保留最新状态；保存失败保留输入，离开输入框或页面时重试。草稿带 `revision`，旧页面保存时冲突并载入较新的草稿，不静默覆盖。草稿里的决定仍带作出时的工作项版本（KB-174），恢复后照常判定失效。新增表的升级只含 `CREATE TABLE` 与 `user_version`，在 `BEGIN IMMEDIATE` 里原子完成、不改已有数据，因此不做迁移前备份；改动已有数据的升级仍按 KB-162 备份。
- 回归验证：`check-workbench-client.mjs` 输入即落库、`pagehide` 后重新挂载恢复目标与移除，离线期间的外部修改使恢复的决定失效，模拟另一页面保存后本页载入并提示，保存失败后离开输入框重试；去掉恢复或载入较新草稿的代码后检查失败。`check-workbench-model-time.mjs` 覆盖草稿不写工作项、周期、审计与游标，以及权限、校验和清理；`check-workbench-model-storage.mjs` 覆盖 schema 1 库升级。真实浏览器隔离预览：移除 VOR-7、输入目标后立即重新加载，两者均恢复；外部修改 VOR-7 后再加载，显示「决定后已在别处修改」，确认整体失败，重新移除后确认成功。

## KB-177：「沿用前文目的地」会把后续陈述写成待办，分类要先问有没有要做的事

- 适用：Assistant 主会话按 organizer skill 写工作台，同一会话里前文已在操作工作台时；2026-11-01 在工作台第 4 期 QA 中，「测试-早餐吃了燕麦」在验收说明之后被建成「将来也许」的待办。
- 根因：skill 规则 1 只在工作项、项目、丢弃之间分类，没有先判断消息里是否有要做的事；Assistant「记录目的地」规则让「相关补充」沿用已验证任务的目的地，模型把同一会话里的新陈述当成补充，继承了工作台。
- 失败方案：按「早餐」等词加特判或工具层关键词拦截。分类是模型判断，特判只覆盖一个说法，还会误伤真正要做的事（如「明天买燕麦」）。
- 规则：每条消息先看有没有要去做、要安排、要解决或要记得做的事；只陈述已发生的事、现状或感受时不写入并直接说明，拿不准时以 `disposition = discard` 捕获。「相关补充」只指对同一事项的补充或更正，新陈述按自身内容判断，不继承前文目的地与授权，也不擅自改写到其他插件或记忆。
- 回归验证：用户在真实主会话复验后确认第 4 期通过；`check-workbench-tools.mjs` 只校验 skill 规则与工具引用存在，模型分类效果须以真实主会话输入验收。


## KB-178：Radix Select 放进 `<form>` 会渲染隐藏的原生 `<select>`

- 适用：radix-ui 的 Select（本仓库各插件的 Select 包装），以及用 jsdom 断言 DOM 节点的检查；2026-11-02 在工作台第 5 期自定义页发现。
- 根因：Radix Select 判定触发器在 `<form>` 内时，会额外渲染一个隐藏的原生 `<select>` 供表单提交。工作台「添加字段」「新增结局」等行内表单用了 `<form>`，于是违反「不渲染原生 Select」的约束。检查里 `assert.equal(document.querySelector('select'), null)` 失败时，Node 为生成错误信息去 inspect 这个 jsdom 节点，遍历整棵文档，内存涨到约 10 GB，表现为进程卡死被杀，而不是断言失败。
- 规则：含 Select 的行内表单用 `role="group"` 容器加按钮，输入框里按 Enter 提交，并跳过输入法组合中的 Enter（`isComposing`）；不用 `<form>`。检查里对 DOM 节点的存在性断言比较布尔值，不把节点交给 `assert` 生成信息。
- 回归验证：`check-workbench-client.mjs` 在自定义页的每个含 Select 的表单之后断言没有原生 `<select>`，并断言组合中的 Enter 不提交、普通 Enter 提交。

## KB-179：人能改名的定义，界面不能按 ID 写死显示名

- 适用：工作台结局（「不做」「已修复」等）及任何允许用户改显示名的定义；2026-11-02 在工作台第 5 期实现「显示名」时发现。
- 根因：界面用 `RESOLUTION_LABELS` 按结局 ID 写死显示名，用 ID 白名单判断是否算完成。改名后状态菜单、行尾标记和动态仍显示旧名；主会话用自定义结局关闭的项一律显示为「完成」，且按白名单算不进完成。
- 规则：`shell/get` 下发全部结局的 `label` 与 `outcome`，界面经 `Resolutions` 上下文读取；显示名一律取这里，是否算完成按 `outcome`，与领域层的周期统计同一口径。结局显示名在全部结局中唯一，领域层拒绝重名，避免状态菜单出现两个相同选项。
- 回归验证：`check-workbench-client.mjs` 把「不做」改为「放弃」后断言今天页状态菜单显示「放弃」；`check-workbench-model.mjs` 断言新增和改名时重名被拒且不写入。

## KB-180：浮层统一走层级令牌，窄窗口按顶栏自身宽度收起

- 适用：带 Portal 下拉菜单的对话框、顶栏要避让 Desktop 窗口控件的产品页；2026-11-02 工作台第 5 期验收发现。
- 菜单根因：Select、菜单、提示和对话框挂在同一 Portal 根节点，层级各写数字，菜单 50 低于遮罩 60 和对话框 61。可访问性树里有 listbox、键盘能选，鼠标命中的却是遮罩。规则：根节点声明 `--wb-layer-sheet/scrim/modal/float`，所有 `z-index` 只取这些令牌；菜单和提示用 float，因为它们会在对话框里打开。Radix popper 包装层按内容的计算值复制层级，令牌可以直接用。
- 窄窗口根因：顶栏单行、各项不收缩，522px 窗口扣掉 160px 预留（KB-159）后只剩约 346px，按钮被挤出窗口；聚焦越界按钮让 `overflow:hidden` 的根节点水平滚动，同一根节点里绝对定位的对话框随之左移。规则：根节点用 `overflow:clip`，任何焦点都不能滚动它；顶栏声明为 `container: bar / inline-size`。容器查询量的是内容盒，已扣掉预留内边距，所以收起档按「真正剩下的宽度」切换，不用猜宿主是否预留。收起档隐藏标题（保留给读屏）、斜杠，待分拣改为收件箱图标加数量，空间名仍完整显示。
- 回归验证：jsdom 没有布局，`check-workbench-client.mjs` 从样式断言层级顺序 float > modal > scrim、菜单和提示用 float、样式里没有数字 `z-index`、根节点为 clip、顶栏是 bar 容器。真实布局在隔离预览里验收：522px 视口注入 `--dsh-frame-leading-clearance:160px`，顶栏 `scrollWidth` 等于视口宽度；在对话框里真实点击下拉选项，候选项中心的 `elementFromPoint` 落在选项内；强行把根节点 `scrollLeft` 设为 75 后读回仍为 0。DOM 存在和键盘选择都不能证明鼠标可用。

## KB-181：主会话要的事实和引导，要放在工具结果里

- 适用：Eva 通过工作台工具读写定义和设置；2026-11-02 第 5 期验收发现。
- 根因（设置）：「一天的分界」改成 04:30 后，Eva 仍回答 04:00。`organizer_list_definitions` 不返回设置，`organizer_get_cycle` 的今天也不带分界，模型只能沿用前文。根因（引导）：skill 里已经写了「类型和标签请用户在顶栏『自定义』新建」，但写入因未知类型、标签被拒时，工具报错只说「只能使用已有标签」，Eva 没有指出入口，还凭记忆报出了已改名的旧标签。
- 规则：模型需要回答的状态，要有工具能读回；`organizer_list_definitions` 返回全部设置，今天带 `dayStartsAt`，skill 要求回答设置前先读。被拒原因需要用户去别处操作时，领域错误带 `details.missingDefinition`（type、tag、resolution），工具层据此在报错里附上入口和「以读回为准」的引导；领域消息本身保持界面中立。空间可由 Eva 按原话新建，不附这段引导。
- 回归验证：`check-workbench-tools.mjs` 断言定义读回里的设置等于当前设置、今天的分界等于设置值、未知类型和未知标签的报错含「自定义」入口，未知空间的报错不含。模型是否稳定遵循仍要在真实主会话复验。
- 实机验证边界：2026-11-02，Desktop 0.2.1-rc.3 重启加载修复后，真实主会话正确回答修改后的分界；未知类型和标签均给出「自定义」入口。标签失败回复仍补充了历史旧名称，并把已归档的标签说成当前可用标签。错误中的入口提示已生效，词条事实约束仍未稳定遵循。回归须同时核对入口、名称、归档状态和失败后的零写入；不能只匹配回复是否包含「自定义」。

## KB-182：update 接口的 patch 至少要有一个字段

- 适用：工作台全部带 `expectedVersion` 的更新接口；2026-11-02 第 5 期验收发现。
- 根因：类型、标签、结局、空间的更新只用 `closedObject` 校验字段名，空 `patch:{}` 照样加版本、写审计、推进游标；设置、项目、工作项各自手写了非空判断。
- 规则：更新入口统一用 `patchObject(value, allowed)`，它同时拒绝未知字段和空 patch。新增 update 接口不要再手写这两步。
- 回归验证：`check-workbench-model.mjs` 对四个定义更新提交空 patch，断言 `bad-request`、定义不变、游标不动；把任一处换回 `closedObject` 后检查失败。

## KB-183：fixture 要把「上一期」锚定到周期起点，不能写死几天前

- 适用：工作台 fixture（`workbench-fixture.mjs`）以及依赖周期边界的检查和隔离预览；2026-11-02 发现。
- 根因：fixture 用「9 天前」「8 天前」造上一期的数据。每周一开始，这两天只在周三及以后都落在上一期；周一、周二至少有一天落到两期前，`check-workbench-client.mjs` 断言上一期有「不做」项时失败。同一提交在 04:00 分界前（工作日仍是周日）能通过，所以表现为按星期和时刻出现的偶发失败。
- 规则：按「当前工作日到本期起点的天数 + 周期长度」推算上一期的第 n 天，不写固定天数。与 KB-170 同理，涉及日期边界的检查不能依赖运行当天。

## KB-184：新增列要同时覆盖升级、旧导出导入，窄接口不能把缺省读成清除

- 适用：工作台 SQLite 新增列，以及只改一个字段的界面 RPC；2026-11-02 增加 `work_items.started_at` 与详情日期编辑时确认。
- 升级：`ALTER TABLE ... ADD COLUMN` 只在旧库上执行，新库由完整 `SCHEMA` 建表，两处都要写同一列定义。已有数据的取值从 `audit_events` 推导（最早一次进入 `doing` 或 `verify` 的审计），推导 SQL 只写一份，升级和导入共用。
- 导入：导入逐行用当前表的列名做 `closedObject` 并要求列齐全，旧版本导出缺新列会整体失败。按 `schemaVersion` 计算该版本应有的列（`ADDED_COLUMNS`），旧导出不带新列、导入后再推导；当前版本的导出仍必须带全列，旧版本导出带上新列按未知字段拒绝。
- 缺省：`date()`、`optionalText()` 等校验把 `undefined` 与 `null` 都归为 `null`。领域层 patch 里没有这个键就不处理，但界面窄接口（如 `items/set-planned-date`）把 payload 字段直接放进 patch，漏传字段就会被当作清除。窄接口必须先判断字段存在，缺省时拒绝。
- 回归验证：`check-workbench-model-storage.mjs` 删掉 `started_at` 并把版本设回 1，重开后断言回填值等于原值；`check-workbench-model.mjs` 去掉导出里的 `started_at`，按 schema 1、2 导入后断言推导值与原值相同，schema 2 导出带新列被拒；`check-workbench-client.mjs` 对两个日期接口漏传日期，断言失败且原值不变。

## KB-185：改 CHECK 要重建表，迁移须在外键关闭时执行

- 适用：工作台 SQLite 迁移要改列约束（`NOT NULL`、`CHECK`）；2026-11-02 取消待分拣（schema 4）时确认。
- 根因：SQLite 不能修改已有列的约束，只能新建表、复制、`DROP` 旧表再改名。`node:sqlite` 的 `DatabaseSync` 默认 `enableForeignKeyConstraints: true`；外键开启时 `DROP TABLE work_items` 会对子表做隐式删除，直接报 `FOREIGN KEY constraint failed`。`PRAGMA foreign_keys` 在事务内不生效，不能在迁移事务里临时关掉。
- 规则：`WorkbenchStore` 以 `enableForeignKeyConstraints: false` 打开连接，在初始化事务里跑迁移，提交前用 `PRAGMA foreign_key_check` 断言没有悬空引用，初始化完成后再开启外键。被重建的表的 DDL 用 `schema.js` 的表构建函数，迁移与新库共用；重建后补建该表的索引。迁移按列名插入行，不依赖列顺序（旧库里 `ALTER ADD COLUMN` 加的列在末尾）。
- 数据：旧行里迁移要改写的部分写成纯函数（`adoptLegacyTriage`），库迁移和旧版本导出的导入共用同一函数，两条路径的结果一致。
- 回归验证：`check-workbench-model.mjs` 把两张表还原成 schema 3 的约束、插入各状态的待分拣项并把版本设回 3，重开后断言收集箱编号与前缀避让、状态与结局改写、搜索键、审计和外键已开启；另以 schema 3 导出导入断言同样归入收集箱。`check-workbench-model-storage.mjs` 从 schema 1 逐版升级到 4。


## KB-186：生成精灵图的透明度与方向语义需要分别验收

- 适用：生成式工具输出的透明像素风人物图集；2026-11-03 EVA 素材制作验证。
- 透明度原因：原图虽有 alpha=0 区域，低透明度杂点仍会扩大非零 alpha 包围盒。直接查看底层 RGB 还会显示棕色区域。RGBA 标识和查看器背景均不足以判断实际合成效果。
- 处理：保留原图；先检查 alpha 分布，再在深浅背景合成。本批无半透明材质的素材采用 alpha 128 二值化，随后核对发丝、眼睛、衣服和鞋子轮廓。阈值不适用于透纱、阴影或淡出素材。
- 锚点：以鞋子位置计算平移，并保持全部帧原始尺度。根据整批最高轮廓设置共同脚底，避免自动填满画布引入人物尺寸变化。
- 方向原因：首次方向图虽然具备 16 帧，左右列实际朝向接近。明确屏幕左右、鼻尖和可见脸颊后修订，实际浏览器中可辨认左右朝向。提示词角度仍属于目标值。
- 回归：验证每张 4×4、单帧一致、alpha 值、完整边距、逐帧重组与 SHA-256；真实播放检查循环接缝、动作切换、方向选择与回正。文件检查通过仍需单独记录视觉限制。
- 动态跟随：静态方向帧只在鼠标移动时更新，停留会冻结。每方向独立循环与共同时间分别负责方向内容和动作进度；切换方向时不重置呼吸与眨眼。快速反向可延长转头，需验证眨眼到达时仍在转向的情况，并延后即将开始的眨眼至转头完成。
- 生成与合成失败：右向原图和修订图均交换托腮手。旧版裁剪合成后，用户仍发现下巴破损。以侧别正确的右上完整循环为编辑基准，重新生成右向循环后，下巴与托腮手连接完整。角色侧别与合成接缝需要逐帧视觉检查。
- 肩颈连续性：右侧中间姿势与相邻循环的肩颈位置不同，公共脚底无法约束这些部位。直接修订旧过渡图仍保留错位。以完整右向循环派生俯仰姿势，再替换两个完整过渡格，修订后的五姿势序列通过深浅背景检查。保留其他十四个过渡格、八个方向和八项动作，并用 SHA-256 核验。单个中间姿势仍有有限级数。用户于 2026-11-03 认可修订效果。
- 动态回归：九方向各 16 帧、72 种有向切换、快速和持续反向、共同时间、完整眨眼、边界抖动、回正与挂起恢复通过程序检查；真实浏览器检查方向选择、鼠标拖动、离开回正、原动作切换、暂停恢复和深浅背景。规则见[动态跟随契约](../../../.agents/skills/eva-sprite-production/references/follow-contract.md)。
- 制作检查边界：公共脚底高度需覆盖整批最高轮廓与安全边距。重复候选姿势与时间循环使用不同检查条件；现有提取程序要求 16 个不同帧。短暂闭眼画面的等待超时只能记录为未命中，需结合源帧、时序及真实播放判断。完整流程、失败处理和验收清单见[制作规范](../../../.agents/skills/eva-sprite-production/references/production-guide.md)。
- 播放器接入（DSH Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3`）：透明原生窗口的鼠标穿透会停止 WebKit pointermove。既有原生命中循环提供全屏指针坐标，须同时传入精灵播放器和控件悬停逻辑。动画自身继续按共享时间推进，静止指针不能冻结方向循环。17 张独立图集复用中心待机；每次资源重试独立持有解码、取消和释放。精灵帧的 alpha 读取方向与旧 WebGL 数据不同，直接复用翻转规则会使穿透区域上下颠倒。程序回归核对方向、透明孔洞、小数布局尺寸、迟到加载和释放；实际 WKWebView 指标核对有效尺寸、动作身份与持续绘制。
- 肤色校正（2026-11-03）：颜色阈值会选中相近的橙发高光，须结合连续区域、位置与选区预览。直接 RGB 偏移加截断曾压平高光；接近通道上下限时衰减偏移，并检查截断为零。像素与插画各自取样，保留全部 alpha、透明像素 RGB 与选区外像素。插画渐变不能使用像素风二值化参数。两套素材共 544 帧完成这些程序检查；颜色自然度与选区材质身份仍须视觉验收。方法与参数见[配色规范](../../../.agents/skills/eva-sprite-production/references/color-consistency.md)。
- 制作流程真源：[EVA 制作技能](../../../.agents/skills/eva-sprite-production/SKILL.md)和[动作契约](../../../.agents/skills/eva-sprite-production/references/sprite-contract.md)。
- 静态沉浸（2026-11-03）：真实预览中，通话与呈现快照会产生新对象；仅取消动画帧循环仍会因设置通知反复重画。按画布尺寸、像素密度、容器留白、人物位置和比例计算绘制条件，忽略无关快照。回归须同时证明不申请动画帧、相同布局不增加绘制次数、尺寸或位置改变后立即重画。模式切换复用 canvas 时必须释放旧渲染器；保留旧循环会继续读取语音或加载动画资源。
- 插画导出（2026-11-03）：原版比例待机保留渐变边缘，按本图 alpha 分布采用 128–240 线性映射并检查深浅与棋盘背景。RGBA 图集拼接直接复制像素，避免自带 alpha 再次作为粘贴蒙版。源格 256×384 扩展为 256×416 后保持人物尺度，最小边距达到 16 像素。生成尺寸须按实际文件记录；请求较大尺寸未保证输出尺寸，网页放大无法补充细节。参数与静态确认范围记录在制作技能中，动画仅完成试验预览。

## KB-187：Radix `Select.Icon` 不加 `asChild` 会给箭头套一层行盒，箭头偏离中心

- 适用：radix-ui Select 的触发器箭头，以及任何把图标包在非 flex 内联容器里的触发器；2026-11-03 工作台「分组」和自定义「周期」下拉验收发现。
- 根因：`Select.Icon` 默认渲染 `<span>`。样式类挂在这个 span 上时，它作为 flex 子项变成块级，高度取行高（12px 字号约 18.5px），里面的 svg 仍按内联元素落在基线上，比 28px 触发器中心高约 2.25px；顶栏切换器等把 `wb-chevron` 直接挂在 svg 上的触发器居中为 0，于是同一屏的箭头位置不一致。
- 规则：`Select.Icon` 一律用 `asChild`，把 `wb-chevron` 直接挂在箭头 svg 上；旋转规则 `[data-state="open"]>.wb-chevron` 因此命中 svg 本身。设置行这类右对齐的下拉列使用统一宽度、箭头靠右，否则不同长度的当前值让左缘参差，切换选项时触发器还会跳宽。
- 回归验证：`check-workbench-client.mjs` 断言「分组」触发器的最后一个子节点就是 `svg.wb-chevron[aria-hidden="true"]`，恢复 span 包裹时该断言失败。jsdom 没有布局，居中和列宽在隔离预览里用 `getBoundingClientRect` 验收：箭头中心与触发器中心差为 0，周期页各下拉左右缘一致，并在浅色和深色下目检。

## KB-188：资讯的令牌层只能有一处映射，构建期追加的覆盖在暗色下被 `[data-theme="dark"]` 压过

- 适用：`packages/dsh-news` 的 `client/app.css` 与 `client/build.mjs`；2026-11-03 资讯界面按 DESIGN.md 统一时在隔离预览中发现。
- 根因：上游令牌在 `:root` 和 `[data-theme="dark"]` 里写死颜色，构建再在 `@scope` 末尾追加一段 `:scope{--ink:var(--dsw-alias-label-primary,…)}` 改接 DSH。KB-149 的改写把暗色块变成 `:scope[data-theme="dark"]`，特异性高于末尾的 `:scope`，于是亮色走 DSH 令牌、暗色仍是上游写死的 `#e7eceb` 等值：深色主题下文字、线条与强调色不随 DSH 和 dsh-theme 变化，暗色 `--ink` 读回 `#e7eceb` 而不是官方的 `#FDF9F6`。
- 失败方案：在构建末尾再补暗色覆盖，或提高追加段的特异性。两套映射并存，任何一侧漏改都会再次分叉。
- 规则：角色令牌只在 `app.css` 的 `:root` 声明一次，每个值写成 `var(--dsw-alias-*|--sdsh-*, light-dark(亮, 暗))`；`[data-theme="dark"]` 只切 `color-scheme` 和少数无官方对应的派生值（如分段选中块阴影）。Tailwind 主题用 `--color-*: initial` 清空默认色板，只登记这些角色，类名里引用不存在的颜色会直接失效而不是落到 Tailwind 默认色。组件里不写 `dark:` 变体。语义色用作文字时向 `--ink` 混色派生（`--warn-ink`、`--ok-ink`、`--error-ink`），实测在官方亮暗取值下对各自的浅底均 ≥ 5.5:1。
- 回归验证：用 `scripts/preview-news.mjs --db <快照> --tokens <官方令牌>` 打开隔离预览，在亮暗两种模式下读回 `.dsh-news-root` 的 `--ink` 等于 `--dsw-alias-label-primary`，并对构建产物检查没有被引用却未定义的自定义属性；`npm run check:news` 与样式契约检查通过。官方令牌按 KB-171 从带 dsh-theme 的隔离 Web Host 读取。

## KB-189：检查脚本在 `finally` 里做清理断言，会用无关的清理错误掩盖中途失败

- 适用：用 `try { 场景 } finally { 卸载; 断言资源全部释放 }` 结构写的 Client 检查；2026-11-03 在 `check-dsh-call-scene-interaction.mjs` 做变异验证时发现。
- 根因：场景在中途断言失败时，后续步骤没有执行，渲染器、请求和订阅本来就没走完正常的释放流程。`finally` 里的释放断言随即失败并抛出，替换了原始错误，报告变成「each created or late-returned renderer has exactly one cleanup」，指向与改动无关的位置。
- 规则：`finally` 只负责卸载和关闭 DOM；释放类断言用一个在场景末尾置位的 `completed` 标志守住，只在场景完整跑完时执行。中途失败时原样抛出第一个错误。
- 回归验证：把工具栏形象切换的读屏名称改回「切换到 EVA 插画」、把沉浸设置的选项文字改回完整名称，两次变异都报出各自的原始断言；恢复后检查通过。

## KB-190：页内粘性行常驻半透明底会把壁纸透成色斑，且吸顶在 `top-0` 会藏到页面顶栏下

- 适用：资讯的日期分组头与事件页分区页签，以及任何放在产品页滚动区里的 `position: sticky` 行；2026-11-03 用户在正式 Desktop（深色、有壁纸）截图发现日期头左段比整条更深。
- 根因：这些行一直带着 `--sdsh-bar-surface`（壁纸下为卡片色约 62% 加模糊）。行停在原位、并未吸顶时，下面没有内容经过，这层底只是把壁纸透出来；壁纸明暗不同的位置在一条横带里形成一块块色斑，看起来像局部多了一层背景。纯色背景下整条亮度一致（截图采样均为 118），换成分区壁纸立刻出现同样的分块，说明不是某个元素多画了底。另外桌面端站点顶栏同样 `sticky top-0` 且 `z-30`，日期头吸顶在 0 时被 56px 顶栏完全盖住，滚动时看不到当前日期。
- 失败方案：给日期按钮或某一列补背景、调成与卡片同色。条带本身仍是半透明的，问题只会换个位置出现。
- 规则：页内粘性行静止时透明，只有吸顶时才铺粘性条材质（`.sticky-bar[data-stuck]`，150ms 过渡）；吸顶状态由 `lib/sticky.ts` 的 `useStuck` 按滚动位置与元素自身的计算 `top` 判定，跟随断点；桌面端吸顶偏移为顶栏高度（`lg:top-14`），手机端没有顶栏为 0。页面自己的顶栏（站点导航、文章页手机顶栏）始终在内容之上，保持常驻材质。
- 回归验证：隔离预览注入壁纸令牌与分区渐变背景，静止时日期头背景读回 `rgba(0,0,0,0)`、与周围壁纸一致；滚动后首个日期头 `data-stuck` 为真、`top` 等于顶栏底边 56px，其余日期头仍透明；回到顶部后全部撤掉；390px 下吸顶在 0；事件页分区页签同样在 56px 吸顶。正式 Desktop 的复验待用户重载插件后确认。

## KB-191：社交连接用 macOS 系统 WebView 替代 Chrome 时必须处理的五件事

- 适用：内容运营的原生连接窗口 `dsh-social-browser/1`（WKWebView，macOS 26.4 本机，DSH Desktop `0.2.1-rc.3`）；2026-11-03 以抖音已登录账号实测。
- 背景：Desktop 关闭了 `webviewTag`，Host 以 Node 模式运行，插件拿不到 Electron 窗口；抖音返回 `X-Frame-Options: DENY`，不能嵌 iframe。登录 Cookie 本身是持久的（抖音 `sessionid` 约 60 天，`sid_guard` 约一年），旧方案的痛点是每次读取都要拉起并最小化一个 Chrome 窗口。
- 可行性证据：抖音签名包装在 WebKit 下照常工作，隐藏窗口里账号、收藏夹、收藏作品接口均返回 200 / `status_code: 0`（23 个收藏夹、19 条作品）；`JSON.parse` 第三参数 `context.source` 可用，19 位作品 ID 不丢精度；`WKWebsiteDataStore(forIdentifier:)` 跨进程重启保持登录。
- 五个坑及规则：
  1. 窗口不能只建不显示：放在屏幕外并 `orderFrontRegardless`，页面会报 `document.hidden` 为真，但请求不受影响；默认 UA 缺 Safari 标识，用 `applicationNameForUserAgent` 补上。
  2. 未登录页面会在首次加载后自行刷新，`callAsyncJavaScript` 中仍在等待的脚本报 “Completion handler for function call is no longer reachable”。规则：长等待放在 Host 侧轮询短检查，每次检查独立；会改变页面的动作（点击登录）用页面级标记保证每次加载只做一次。
  3. 官网会用 `bitbrowser://` 等自定义协议探测指纹浏览器。WKWebView 把它交给 LaunchServices，macOS 每次弹「未设定用来打开 URL 的应用程序」。规则：`decidePolicyFor navigationAction` 只放行 https/http/about/data/blob，其余取消。
  4. `WKWebsiteDataStore.remove(forIdentifier:)` 在没建过 WebView 的新进程里永不回调。规则：清除用 `removeData(ofTypes: allWebsiteDataTypes(), modifiedSince: .distantPast)`，进程退出后由 Host 删除 `~/Library/WebKit/<程序名>/WebsiteDataStore/<id>/`；未加 Bundle 的命令行程序按可执行文件名分目录。
  5. `callAsyncJavaScript` 的错误描述只有 “A JavaScript exception occurred”，真实信息在 `userInfo["WKJavaScriptExceptionMessage"]`，需要原样带回 Host 才能排查。
- 迁移：Playwright 启动 Chrome 带 `--use-mock-keychain`，Cookie 用 `PBKDF2(“mock_password”, “saltysalt”, 1003, 16, SHA1)` 的 AES-128-CBC（IV 为 16 个空格）加密，`meta.version ≥ 24` 时明文前有 32 字节主机 SHA-256。只读打开（`?immutable=1`）即可解密迁移，无需用户重新扫码；迁移后删除 Chrome 资料只留插件状态文件。
- 回归验证：`scripts/check-content-browser.mjs` 驱动真实原生程序（不联网）覆盖握手、页面脚本与大整数、页面异常信息、自定义协议停留在 `about:`、仅 https 加载、Cookie 解密迁移与域名过滤、二进制篡改拒绝、清除后存储目录消失（去掉删除目录的变异会失败）；`check-content-auth-page.mjs` 覆盖刷新丢失检查后的重试与每次加载只点一次。真实账号读取与未登录二维码提取在本机实测通过；Desktop 内的真人扫码完成与安全验证窗口仍待用户在正式环境确认。

## KB-192：连接窗口隐藏要阻止 macOS 把带标题栏的窗口拉回屏幕；首屏慢在串行读取而非数据量

- 适用：内容运营原生连接窗口与抖音首屏刷新；2026-11-03 用户录屏发现打开内容运营时仍闪现黑框和抖音页面，首屏约 8.5 秒。
- 黑框根因：带标题栏的 `NSWindow` 每次被排入屏幕时，系统调用 `constrainFrameRect(_:to:)` 把它拉回可见屏幕；可行性验证用的是无边框窗口，不受约束，所以没暴露。规则：窗口从屏幕外创建，隐藏期间重写 `constrainFrameRect` 原样返回，只在显示时交给系统；`visible` 回复窗口是否与任何屏幕相交，`check-content-browser.mjs` 断言隐藏后不在屏幕上。
- 慢的根因（逐段计时）：启动窗口 0.17 秒、加载首页 2.2 秒，随后账号、收藏夹、作品三次请求串行，中间各等两秒节流，全部读完才交给界面，共约 7 秒。不是一次加载太多，而是串行加等待加全部完成才显示。
- 规则：已登录抖音页面的 `RENDER_DATA` 自带当前用户，`secUid` 与 `/user/profile/self/` 的 `sec_uid` 一致（本机比对），日常读取由此确认账号、不发请求，「继续读取」仍请求平台；首屏刷新只读作品并立即显示，收藏夹随后单独读取。实测作品 3.8 秒出现，收藏夹 4.7 秒补齐，节流间隔不变。
- 失败方案：签名包装就绪（约 1.0 秒，早于 2.2 秒的 load）即发请求，作品接口三次全部返回 403（平台限制）；签名在包装出现后仍需初始化，读取必须等页面 load。
- 连带修正：单次读取的 `network-error`、`invalid-response`、`platform-error` 只返回给发起方，不再把平台标成「不可用」。原实现中收藏夹或翻页偶发一次错误会禁用整个列表与刷新按钮，用户无法重试。
- 回归验证：`check-content-refresh.mjs` 断言首屏只发作品请求、页面带用户时零账号请求、「继续读取」仍请求、收藏夹失败不改变连接状态；`check-content-state.mjs` 断言作品先显示、收藏夹随后从第一页请求；`check-content-auth.mjs` 断言超时只返回错误且迟到响应不能确认账号。


## KB-193：主会话缺少写定义的工具时会直接改 SQLite，绕过审计；今日建议只看承诺工作会漏掉整个待办池

- 适用：工作台 `dsh-workbench`（schema 5，2026-11-04）。真实库里 MARGIN、VORA 两个空间被归档，进行中项目上限从 5 改到 20，`audit_events` 中都没有对应记录；Eva 自述是在 `danger-full-access` 下直接改的数据库。
- 根因：领域层早已为空间、类型、标签、结局与设置提供 `authorize('quoted')` 的写入函数，但工具面只包了 `create_space`，skill 又写着「缺了只提议、由人在自定义里建」。用户在对话里要求改动时，Eva 找不到合法路径，就绕到数据库层。这不是沙箱问题：工作台工具在 Host 进程里经插件自己的 store 写库，本来就不经过 shell 沙箱。
- 规则：用户能在界面做的定义写入，主会话都应该有对应工具，并且用同样的「本轮原话」门控；skill 明确禁止绕过工具改库。`organizer_get_history` 按记录返回变更的字段、操作者与原话，用来回答「谁改的」。验证记录与发生记录保持只追加（数据库触发器），写错的用追加一条记录纠正，不开放修改。
- 今日建议：`adviceSource` 原本只取本期、计划日不晚于今天或进行中的项。没排期的待办永远进不了模型输入，真实库 29 条待办里只有 2 条符合，所以建议长期只有两条。现在拆成 `items` 和 `pool` 两组；计划内可做的不足三条时，模型用 `pick` 从 `pool` 里挑。判定条件写成不含 NULL 的形式（`cycle_id IS ?`、`COALESCE(planned_date <= ?, 0)`）：`cycle_id = ?` 遇到 NULL 得 NULL，`NOT` 之后仍是 NULL，会把没有周期和计划日期的项从两组里同时漏掉。
- 回归验证：`check-workbench-tools.mjs` 覆盖每个定义工具在无原话、他轮原话、无授权轮次下拒绝且不改动定义，有原话时写入带 quote 的审计，历史只列真正变化的字段；`check-workbench-daily.mjs` 断言没排期的项进 `pool`、「将来也许」两组都不进、`pick` 只能引用 `pool`；在真实库副本上演练 schema 5 升级，`pool` 为 26 项，两组合计等于全部未结束且非将来的待办。

## KB-194：抖音首次 load 落在反爬过渡页，读取必须等官网应用页加载完成

- 适用：内容运营原生连接窗口（WKWebView）与抖音读取；2026-11-04 用户反馈首次打开内容运营显示「网络请求未完成，登录资料已保留」并停在「正在恢复连接」，手动刷新后正常。
- 根因（本机实测，全新存储）：抖音对缺少反爬 Cookie 的浏览器先返回过渡页，它设置 `__ac_nonce`/`__ac_signature` 后自行刷新。过渡页约 0.5 秒即 `didFinish`、`readyState` 为 `complete`，但无标题、无 `RENDER_DATA`；原生 `goto` 在首次 `didFinish` 就返回。被动账号读取找不到 `RENDER_DATA`，改发账号请求，页内 `fetch` 被刷新取消（`TypeError: Load failed`），映射为 status 0 的 `network-error`。约 0.6 秒后刷新开始，应用页约 3 秒才 `complete`，此时再刷新就成功了。
- 规则：页面只发一次 load 不代表官网已就绪。所有读取（`readPageAccount`、`platformRequest`）先经 `waitForOfficialPage`：Host 每 200ms 做一次独立检查，确认页面在官网 origin、`readyState === 'complete'`，抖音还须有 `RENDER_DATA`；检查期间的页面替换按未就绪处理；离开官网立即报 `page-unavailable`，20 秒未就绪报单次读取的 `network-error`。不要用固定延时或在 `goto` 后猜测是否还会刷新。小红书实测没有过渡页。
- 连带修正：`restoring` 原本只在账号确认成功时被替换，读取失败或「取消恢复」后状态一直停在「正在恢复连接」。现由发起恢复的读取在 `finally` 中把未确认的 `restoring` 收回为 `saved`；更具体的失败（失效、暂停、不可用）随后照常记录。
- 回归验证：`check-content-auth-page.mjs` 模拟「过渡页 → 刷新中 → 加载中 → 应用页」，断言请求只在应用页发出、被动账号读取等待后直接取到页面账号，并覆盖超时、取消和离开官网时零检查；`check-content-auth.mjs` 断言恢复失败和取消后状态为 `saved`。真实连接窗口在全新存储下三轮测试：`goto` 0.3–0.4 秒返回，读取在 2.5–3.6 秒发出并得到平台响应。已登录账号重启 Desktop 后首次打开的结果尚待在正式环境确认。

## KB-195：插件改名要连带迁移按名字派生的持久位置，WebKit 存储可整目录搬迁

- 适用：灵感来源（`dsh-inspiration`）2026-11-04 更名为内容运营（`dsh-content`）。
- 根因：除包名与 RPC 外，三处持久位置都由名字派生：插件数据目录 `~/.dsh-plugins/<名>`；连接窗口程序名决定 WebKit 根目录 `~/Library/WebKit/<程序名>/`；存储 ID 由 `<包 ID>:<平台>` 哈希得出。只改代码会让登录凭据留在旧位置，用户被迫重新扫码。
- 已验证：真实连接窗口在临时存储中导入 Cookie，退出后把存储目录移到另一个程序名的根目录并换成新 ID，再用新程序打开，Cookie 仍在；全新存储的对照组没有。WebKit 不在目录内记录程序名或 ID，存储可以整目录搬迁。
- 规则：登录存储只随旧数据目录一起迁移。`ensureContentRoot` 发现旧 `inspiration` 目录时先搬登录存储、再改目录名，中断后重来仍幂等；两处目录都存在时拒绝覆盖；登录存储在新位置不存在时才搬入，已在使用的新存储不覆盖，旧根目录清空后删除。Profile 中的旧包由 `migrate-super-dsh.mjs` 的 `renamedPlugins` 替换。
- 失败方案：最初在 `apply` 里无条件按真实 home 调用存储迁移。数据目录可由 `DSH_PLUGINS_HOME` 隔离，WebKit 根目录却总在真实 home，完整检查挂载插件时把开发机上真实的抖音登录存储搬走了（内容完整，等同提前迁移）。凡是落在插件目录之外的持久位置，迁移都必须由能被隔离的标记触发，测试显式传入临时根目录。
- 回归验证：`check-content-browser.mjs` 用临时 WebKit 根目录覆盖登录随存储搬迁、旧根目录清理、新存储不被覆盖、旧副本保留与无旧目录时无操作；`check-product-split.mjs` 覆盖数据目录迁移带走登录存储、幂等、两处并存拒绝、符号链接拒绝，以及没有旧安装的目录不触碰任何 WebKit 存储。

## KB-196：自管关闭动画的 Radix 弹层，焦点要在卸载回调里交还；jsdom 断言 DOM 节点相等会把 Node 内存撑爆

- 适用：内容运营 v3 查看器（Radix Dialog，2026-11-04），以及任何为了"缩回原卡片"而让弹层保持打开、动画结束后整体卸载的写法。
- 根因一：查看器在关闭动画结束后才把 `Dialog.Root` 整个卸载，不经过 Radix 的关闭流程。最初在卸载前的定时器里调用 `trigger.focus()`，紧接着焦点陷阱卸载，又把焦点带回 body，真实浏览器里焦点丢失。规则：在 `Dialog.Content` 的 `onCloseAutoFocus` 里 `preventDefault()`，再把焦点交给最后查看作品的卡片；这个回调在内容卸载后触发，晚于焦点陷阱的清理。
- 根因二：`Dialog.Portal` 会把 ref 挂到每个子元素上，函数组件直接作为 Portal 的子元素会触发 "Function components cannot be given refs"。Portal、Overlay 和 Content 要放在同一个组件里渲染。
- 测试陷阱：React 的 act 环境下，卸载的副作用要等 act 结束才执行，Radix 随后又在下一个宏任务里还焦点，断言要再 `settle()` 一次。`assert.equal(document.activeElement, 某个 jsdom 节点)` 失败时，Node 会序列化整棵 jsdom 树来生成错误信息，进程被系统以 137 杀掉且没有任何输出；排查时改为比较布尔值或标签文本。Radix RadioGroup 需要全局 `HTMLFormElement`，jsdom 全局列表要补上。
- 回归验证：`check-content-client.mjs` 断言关闭时先进入 `data-leaving` 缩回状态、卸载后焦点回到卡片，并覆盖搜索、记住布局、横向收藏夹条和平台菜单；真实浏览器在隔离预览（官方令牌、亮暗与壁纸、1280 与 420 宽）中核对放大与缩回、切换作品后关闭时焦点回到新卡片，以及鼠标打开时不残留 Tooltip。

## KB-197：图集翻页露黑底是因为相邻图片不在画面里；折叠动画不能依赖 rAF 和 `clip-path: none`

- 适用：内容运营 v3 查看器的图集与「收起正文 / 显示正文」（2026-11-04），以及任何可拖动翻页的图片轮播和展开收起过渡。
- 根因一：最初的图集只渲染当前图片，拖动时整张图随指针平移，让出的那一侧就是媒体区的黑底；单纯预加载下一张只能缩短换图后的空白，拖动过程中仍然是黑的。规则：把上一张、当前张、下一张并排放在一条轨道上（各自 `translateX(±100%)`），拖动只移动轨道，松手越过阈值时先让轨道滑过一整张、动画结束再改当前序号；序号变化后三张按新位置重排，元素按位置复用，已加载的图片不重新请求。再往外各一张用 `new Image()` + `decode()` 预取，连续快速翻页也有图可显示。跨多张跳转（点进度圆点）没有相邻图可滑，直接切换。
- 根因二：展开动画最初用两层 `requestAnimationFrame` 等浏览器先画出关闭态，DSH 面板处于后台或隐藏时 rAF 暂停，正文一直停在透明的关闭态。改为挂载后在 `useLayoutEffect` 里读一次 `getComputedStyle(el).opacity` 强制样式计算，再在同一提交里切到展开态，不依赖帧回调。
- 根因三：展开态写 `clip-path: none`、关闭态写 `inset(0 0 100% 0)` 时，`none` 与形状之间不能插值，裁切直接跳变；展开态必须显式写成 `inset(0 0 0 0)`。
- 结构约束：图片放在打开全屏的 `<button>` 里，加载失败时的「重试」按钮不能也放进去（按钮不能嵌套，React 会报 validateDOMNesting）；错误层作为该按钮的同级元素覆盖在媒体区上。
- 回归验证：`check-content-client.mjs` 断言翻页时轨道先带 `data-animate`、序号在动画结束后才变化、末张只保留前一张邻图、失败重试与键盘翻页；隔离预览中拖动到一半时下一张已占满让出的区域，`getAnimations()` 核对正文的 opacity、transform、clip-path 与箭头旋转都在过渡。

## KB-198：快捷键操作后落点容器和归还焦点的卡片被点亮，是 Chromium 的 `:focus-visible` 判定

- 适用：所有插件 Web Client 里会程序化移动焦点的弹层与页面（内容运营查看器 2026-11-04 复现，用户反馈其他项目也出现过）。
- 现象：鼠标打开详情后按 ↑ ↓ 切换作品，整个弹窗面板出现浏览器默认的蓝色 `outline: auto`；按 Esc 关闭后，焦点归还的卡片带着插件的强调色焦点环。
- 根因：Chromium 在任意按键后把当前已聚焦的元素判定为 `:focus-visible`，`tabindex="-1"` 的面板也不例外；之后脚本移动焦点时，新元素继承这个判定。插件的焦点环规则只写了后代选择器，面板本身走的是浏览器默认样式。
- 规则：页面根和每个弹窗面板这类只作焦点落点的容器写 `:focus-visible { outline: none }`；程序归还焦点时按打开方式传 `focus({ focusVisible })`，鼠标打开（`click` 的 `event.detail > 0`）传 `false`，键盘打开传 `true`。Chromium 152 已验证这个选项，以 `focusVisible: false` 聚焦的按钮之后再按普通快捷键也不会被点亮；按 Tab 移动焦点时焦点环照常出现。
- 回归验证：`check-content-client.mjs` 拦截 `HTMLElement.prototype.focus`，断言鼠标打开后关闭时卡片以 `focusVisible: false` 拿回焦点，并断言样式里有落点容器不画焦点环的规则；隔离预览里实测方向键、Esc、`]` 之后无焦点环，Tab 后强调色焦点环正常。
- 推广到其他插件（2026-11-04，工作台、健身饮食、远程、资讯、通话唤醒校准）：
  - 落点不止 `tabindex="-1"` 的面板。Radix Dialog 打开时默认聚焦第一个控件，宽屏工作台的非模态详情侧栏会把焦点留在被点的行上，这两种情况在下一次按键时都会被点亮，Esc 也算。鼠标打开时把焦点交给面板本身（`onOpenAutoFocus` 里 `preventDefault` 后聚焦 `event.currentTarget`）；键盘打开时保留默认落点。
  - 在后代选择器里写焦点环（如 `.dshp-workbench :focus-visible`），会压过组件类上的 `outline:none`：特异度 0,2,0 高于 0,1,0。落点容器的取消规则要写成同样带根类的选择器，并放在焦点环规则之后。
  - 由页面状态打开、拿不到 click 事件的弹窗（如资讯 `ReasonDialog`），打开时读取 opener 的 `matches(':focus-visible')`，归还时原样传给 `focusVisible`。这就是 Chromium 自己对打开方式的判定，不需要在各调用点传事件。
  - jsdom 回归的写法：`click()` 的 `detail` 是 0，代表键盘激活；模拟鼠标要派发 `new MouseEvent('click', { detail: 1 })`。拦截 `focus` 时跳过对当前焦点元素的调用（浏览器里这是空操作，DayPicker 会重复聚焦已聚焦的日期）。jsdom 把 `:focus-visible` 当作 `:focus`，需要时在测试里桩住 `matches`。Radix 卸载后归还焦点要在下一个 `act` 里才发生。对 DOM 节点用 `assert.equal` 失败时，Node 序列化差异会撑爆内存，进程以 137 退出，节点比较改用 `assert.ok(a === b)`。
  - 菜单类组件已覆盖（DropdownMenu、Select、Popover）：Radix 默认用不带参数的 `focus()` 把焦点还给触发器，所以由各插件自己的内容包装统一接管 `onCloseAutoFocus`，`preventDefault` 后调用 `trigger.focus({ preventScroll: true, focusVisible })`。打开方式按触发器上的最近一次按压判定：`pointerdown` 记为鼠标，打开它的 `keydown` 记为键盘。包装同时持有触发器时（资讯 `Menu`、`Select`），直接在触发器上监听这两个事件。触发器散在各调用点时（工作台），由根节点在捕获阶段记录最近一次按压；内容挂载时用 `aria-controls` 找到触发器，按压落在触发器内记为鼠标，否则记为键盘。调用方自己的 `onCloseAutoFocus` 先执行，已 `preventDefault` 就不再归还。归还时焦点已不在 `body`（菜单项动作已把焦点移进弹窗等处）也不归还。Presence 会给内容组件挂 ref，包装要 `forwardRef` 并合并 ref；读取只在内容节点首次挂上时做一次。
  - 后代选择器的特异度陷阱也会压掉菜单项上的 `outline:none`：工作台菜单项本来用高亮底色表示焦点，取消规则里要一并写上 `.wb-menu-item`。

## KB-199：外部 Agent 不能替换 DSH 的 Agent 驱动，也不能把轮次写进 DSH Session

- 适用：DSH `0.1.5-rc.2` / `0.2.1-rc.3`，伙伴系统接入 Codex app-server 等外部执行引擎的设计（2026-11-04 核对，尚未实现）。
- 事实一：`dsh-agent` 只有一个进程级工厂槽位，`setFactory()` 在已有工厂时直接抛错；`ctx.agents.create()` / `resume()` 都委托给 `dsh-agent-loop` 注册的这一个工厂。所以不能按会话把 DSH 的 Agent 驱动换成外部引擎，外部引擎只能与 DSH 引擎并列，由插件自己调度。
- 事实二：DSH Session 是追加日志，非官方事件读回时会被拒绝，也不能伪造需要真实 turn/step 的 `assistant/message`（KB-053）。外部引擎的轮次无法以原生形式存进 DSH Session，同一伙伴跨引擎的连续时间线只能由插件自己的消息库持有，DSH Session 与 Codex 线程都只作引擎句柄。
- 事实三：预设只能在空会话切换（`dsh-agent-presets`），长期主任务中途更换预设必须按换引擎处理，新开 DSH Session 并交接。
- 证据：`@deepseek-ai/dsh-agent/lib/types/index.d.ts` 的 `AgentFactory` 与 `setFactory` 注释，`dsh-agent`、`dsh-agent-loop`、`dsh-agent-presets` 的中文 README；设计结论见[伙伴系统规划](../../features/partners-plan.md#5-执行引擎)。

## KB-200：文件为当前值、数据库存版本快照时，文件写入要放进数据库写锁

- 适用：伙伴目录的 `SOUL.md`、`system_prompt.md` 与 `partner_profile_versions`（`dsh-assistant/dsh/partners/registry.js`），以及任何「磁盘文件是当前值、SQLite 行是冻结快照」的设计。
- BUG 根因：最初的实现先读当前版本、写文件，再开事务用 `WHERE current_version = ?` 做乐观检查，失败就把文件还原成自己开始时读到的内容。两个写者并发时，输掉检查的一方会把赢家刚提交的文件覆盖回旧内容，数据库版本与文件从此不一致，且不报错。
- 规则：读当前版本、比较、写文件、插入版本行全部放在同一个 `BEGIN IMMEDIATE` 事务里。写锁让其他写者在开始前等待，不会穿插；只有本事务已经写过文件、随后提交失败时才还原，还原的内容就是本事务开始时的文件。
- 回归验证：`check-partners.mjs` 中，第二个写者用过期的 `expectedVersion` 修改被拒，`SOUL.md` 保持赢家的内容；写完 `SOUL.md` 后让 `system_prompt.md` 写入失败，两份文件和版本行都回到修改前。去掉失败后的还原，检查失败。

## KB-201：`node:sqlite` 的唯一约束错误按 `errcode` 与列名区分

- 适用：Node `26.9.0` 的 `node:sqlite`（`DatabaseSync`），需要把约束冲突翻译成业务错误的插件。
- 事实：唯一约束冲突抛出的错误为 `code: 'ERR_SQLITE_ERROR'`、`errcode: 2067`（`SQLITE_CONSTRAINT_UNIQUE`）、`errstr: 'constraint failed'`，`message` 为 `UNIQUE constraint failed: <表>.<列>[, <表>.<列>]`。部分唯一索引（`CREATE UNIQUE INDEX … WHERE …`）报的也是被索引的列，不是索引名。`TEXT PRIMARY KEY` 冲突的 `message` 形状相同，`errcode` 却是 `1555`（`SQLITE_CONSTRAINT_PRIMARYKEY`）。`code` 对所有 SQLite 错误都相同，不能单独用来判断冲突类型。
- 规则：先判断 `errcode` 是 `2067` 或 `1555`，再用 `message` 结尾的列名区分是哪一个约束；同一组列上不要建两个语义不同的唯一索引，否则无法从错误区分。
- 回归验证：`check-partners.mjs` 绕过应用层预检后，重名、第二个默认伙伴、第二条 `canonical` 关联和重复的引擎会话句柄分别被翻译为对应业务错误；迁移消息带上另一会话已用的 ID 时返回 `message-id-taken`，只认 `2067` 时检查失败。

## KB-202：并发首次打开同一个新 SQLite 库时切换 WAL 会直接报 database is locked

- 适用：用 `node:sqlite` 新建 WAL 库、并可能被多个进程同时首次打开的插件。伙伴库 `dsh-assistant/core/partners/database.js`、资讯 `dsh-news/dsh/store.js` 和健康 `dsh-health/dsh/store.js` 已按本条修正。工作台 `dsh-workbench/dsh/model/store.js` 仍是「打开后立即 `PRAGMA journal_mode = WAL`」的写法，6 个进程同时首次打开时同样有 3～4 个失败，尚未修正。它的检查用同一进程内的 Worker 竞争，暴露不出这个问题。
- BUG 根因：把文件切换为 WAL 时，SQLite 先开读事务看文件头，再把读锁升级为写锁去改头部版本字节。两个连接都持有读锁并请求升级时，等待会互相死锁，SQLite 因此直接返回 `SQLITE_BUSY`（`errcode 5`，`database is locked`），不调用 busy handler，`busy_timeout` 不起作用。文件已有表、只剩切换 WAL 这一步时同样会失败。先在 `BEGIN IMMEDIATE` 里建表、提交后再切换，只是把各进程错开，并发切换仍会失败。
- 规则：不要让多个连接初始化同一个共享文件。新库先在同目录的私有草稿里切换 WAL、建表、写 `application_id` 与 `user_version` 并关闭，再用 `link(2)` 发布到正式名字；`link` 遇到已存在的名字会失败，失败的一方删掉草稿，直接打开已发布的库。WAL 模式记录在文件头里，之后的连接不再执行 `journal_mode` pragma。草稿要在 SQLite 打开前就以 0600 创建，因为 SQLite 给 `-wal`、`-shm` 设置与主库相同的权限；如果先建库再 `chmod`，已经生成的 `-wal`、`-shm` 仍是 0644。
- 回归验证：`check-partners.mjs` 让 6 个进程导入模块后在同一时刻首次打开新库并各建一位伙伴，共跑 3 轮，要求全部成功，库与 `-wal`、`-shm` 都是 0600，且不留草稿。换回旧的 `database.js` 后，连续 3 次运行都有一轮出现 `database is locked`。
- 资讯与健康：已存在的文件（包括旧版本崩溃留下的空库）仍在原位初始化，所以 `journal_mode` pragma 保留；文件头已是 WAL 时它不加写锁。`check-news-storage.mjs`、`check-health-storage.mjs` 用同样的 6 进程 3 轮首开验证；去掉发布步骤后每次运行都失败。修正前 8 进程 60 轮压力下，资讯有 15 个进程、健康有 60 个进程失败（健康还包括重复建表，见 KB-233），修正后都是 0。

## KB-203：隔离路径判定要按操作系统解析后的目录身份比较

- 适用：判断 `DSH_HOME`、`DSH_PLUGINS_HOME` 等路径变量是否落在用户真实数据目录内的守卫；当前为 `scripts/isolated-environment.mjs`。
- 失败方案：先 `path.resolve` 或用 JS 版 `fs.realpathSync`，再比较字符串前缀。实测在 macOS 上能绕过三处：一是 JS 版 `realpathSync` 不规范化大小写，`/Users/X/.DSH-PLUGINS` 被当成另一个目录；二是 `path.resolve` 和 JS 版 `realpathSync` 都先按字面消掉 `..`，`<指向 assistant 的链接>/..` 被算成链接所在的目录，操作系统实际进入的却是 `~/.dsh-plugins`；三是 `realpathSync.native` 会原样保留 firmlink 路径 `/System/Volumes/Data/Users/...`，和 `/Users/...` 字符串不同，但两者是同一个目录（同一个 `dev` 与 `ino`）。
- 规则：路径中已存在的最长前缀用 `realpathSync.native` 解析，直接对原始字符串调用，不要先 `resolve`；目录按 `dev` 与 `ino` 判断是否相同，判断「位于其中」时沿解析结果逐级向上比较。尚不存在的尾部只保留名字，按大小写与 Unicode 规范化都不敏感的方式比较；尾部里出现 `.` 或 `..` 时拒绝，因为它们要等目录建好后才有确定的指向。真实目录本身还不存在时，同样以它的已存在上级加名字来比较。
- 回归验证：`check-partners.mjs` 在假的 home 下覆盖大小写变体、结尾斜杠、`/./`、`//`、`链接/..`、指向真实目录及其上级的链接，以及真实目录尚不存在时的大小写变体。旧守卫对大小写变体、`链接/..` 和「真实目录尚不存在时的大写写法」都放行。


## KB-204：插件自己 `ctx.agents.create()` 的 Agent 不会自动挂预设，工具会是空的

- 适用：DSH Web `0.1.5-rc.2`；伙伴运行时 `packages/dsh-assistant/dsh/partner-engine.js`（2026-11-05 隔离 Host 实测）。
- 症状：`meta.agentPreset: 'standard'` 写进了 Session，投影也是 `standard`，系统提示词里有「You are a coding agent…」，但 `request/header.tools` 为空，模型调用 `ask_user_question` 得到 `unknown tool`。
- 根因：预设由创建者在 `setup` 里挂载。官方 `sessionController.composeAgent()` 的 setup 是 `presets.mount(agentCtx, id)`；`meta.agentPreset` 只是记录。那句人格前缀来自 Web 的全局部署配置，不能证明预设生效。
- 规则：自己调用 `ctx.agents.create()` / `resume()` 时，在 setup 里 `await agentPresets.mount(agentCtx, presetId)`；恢复时取 `sessionProjections.stateOf(session, 'agentPreset')` 重新挂同一个预设。Agent 作用域的 `deployment:persona-prefix` 段会遮蔽预设 `persona` 行的同名段（rc.2 的段名是 `deployment:persona-prefix`，不是 `deployment:persona`）。创建后立即 `sessionController.rename()` 命名，就不会再发标题生成的模型请求。
- 回归验证：`scripts/check-partner-engine.mjs` 断言伙伴请求里没有预设人格、`ask_user_question` 能完成一轮，且没有标题请求。

## KB-205：Agent 作用域的审批与提问应答者必须 prepend

- 适用：DSH Web `0.1.5-rc.2` 的 `approval/request`、`user-questions/request` 瀑布事件。
- 症状：在 setup 里用 `agentCtx.on('approval/request', …)` 注册的应答者从未被调用，Session 停在 `approval/asked`，轮次一直不结束。
- 根因：Web 的窗口应答者是全局监听器，排在作用域监听器之前，接手后等浏览器作答；同级监听器的顺序不是策略优先级。
- 规则：插件要自己作答的 Agent，用 `{ prepend: true }` 注册作用域应答者；只对这一个 Agent 生效（作用域过滤），其他会话仍由官方窗口作答。中止信号到来时以 `cancelled` 结束并撤下界面上的待答项；信号是可选的，停止与关闭时应答者还要自己结束待答项（KB-208）。
- 回归验证：`scripts/check-partner-engine.mjs` 的批准、拒绝与提问各一轮，经伙伴协调器作答后工具结果与时间线一致。

## KB-206：`turn/end` 先于 Agent 回到 idle，下一条输入要等 idle 再投递

- 适用：DSH Web `0.1.5-rc.2` 的 AgentLoop。
- 症状：在 `turn/end` 事件里立即 `followup` 下一条排队输入会被 `running` 状态挡住；同一时刻执行 `/compact` 返回「agent is not idle」。
- 规则：轮次结束只做记录；投递下一条输入放在 `agent/status` 变为 `idle` 时，维护类操作（`runMaintenance`、`/compact`）先 `await agent.whenIdle()`。插件自己的队列不要在 DSH Inbox 里排队，空闲时一次只交一条。
- 回归验证：`scripts/check-partner-engine.mjs` 的停止后继续、审批后的下一轮与压缩后的一轮。

## KB-207：全局指令由宿主层注入每个会话，伙伴要按消息来源去掉

- 适用：DSH Web `0.1.5-rc.2` 的 `dsh-base`（含宿主层 `@deepseek-ai/dsh-agent-instructions`）。
- 事实：`agent-instructions` 是宿主层插件，给每个会话的第一步注入 `$DSH_HOME/AGENTS.md` 与项目指令链（来源 `agent-instructions`），之后每步再补。预设管不到宿主层插件。
- 规则：伙伴只用自己的记忆（partners-plan §3.5）。在伙伴 Agent 的 setup 里注册一个 prepend 的 `agent/pre-step` 监听，先 `await next()` 拿到最终批次，再按来源过滤这类消息；按来源判断，不按文字匹配。
- 回归验证：`scripts/check-partner-engine.mjs` 在隔离 `DSH_HOME/AGENTS.md` 写入标记文字：普通会话的请求含有它（对照），伙伴的所有请求都不含；删除该文件后伙伴 `memories/` 的 MD5 不变。

## KB-208：审批与提问请求的中止信号是可选的，应答者要自己在停止与关闭时结束待答项

- 适用：DSH Web `0.1.5-rc.2` 的 `approval.request()`（`dsh-user-approval`）与 `userQuestions.ask()`（`dsh-user-questions`）；伙伴运行时 `packages/dsh-assistant/dsh/partner-engine.js`（2026-11-05 隔离 Host 实测）。
- 事实：两种请求的 `signal` 都是可选字段。官方工具（`dsh-tools` 的审批、`ask_user_question`）会传 `exec.signal`，插件或宿主工具可以不传。不带信号时，审批服务直接等应答者的结果，不再和中止赛跑；而 AgentLoop 在 `cancel()` 之后仍要等进行中的工具调用全部结束，Agent 的 `dispose()` 也先 `cancel` 再 `await whenIdle()`。
- 症状：应答者只靠 `signal` 取消待答项时，不带信号的请求遇到停止，这一轮不结束；遇到 `dispose()`，关闭一直等下去。若取消路径还直接读 `signal.reason`，关闭会抛 TypeError，Agent 留在进程里，之后 `ctx.agents.resume()` 同一 Session 只能报占用。
- 规则：应答者在停止（`agent.cancel`）后与关闭前，主动以 `cancelled` 结束自己全部的待答项；有信号时信号只是让它更早结束。先结束待答项再 `dispose()`，否则 `dispose()` 会等不带信号的那一轮。关闭的每一步单独兜错，全部执行后再统一报错；关闭开始后到达的新请求立即以 `cancelled` 结束。
- 回归验证：`scripts/check-partner-engine.mjs` 用两个不传信号的宿主工具，在真实 Host 中覆盖停止、按时间线重建与 `release` 三种情形：待答项都以 `cancelled` 结束，旧 Agent 被释放，伙伴随后能重新打开原 Session；另用假 ctx 验证订阅者与监听撤销出错时 Agent 仍被释放。去掉停止时的取消，停止那一轮等待超时；去掉关闭前的取消，`release` 等待超时。

## KB-209：插件自己的主区面板用官方 `main` 键控槽位，不需要界面补丁

- 适用：DSH Web `0.1.5-rc.2` 的 `dsh-client-ui-layout` 与 `dsh-client-ui-conversation`（未打补丁的官方包，2026-11-05 隔离 Host 实测）。
- 事实：布局根把 `main` 声明为 keyed 子槽，按 `panelInfo.activePanelId`（缺省 `conversation`）渲染一个条目；官方会话面板就是 `{ name: 'main', key: 'conversation' }`。`layout.selectPanel(key)` 只接受已在 `main` 注册的键，否则抛错；官方工作区的 `openSession()` 每次都 `selectPanel(null)` 回到会话面板。
- 规则：插件要在中心区显示与 DSH 会话无关的页面（伙伴聊天）时，`slots.inject('main', …)` 注册自己的键，导航时 `selectPanel(<key>)`；面板挂载即表示正在显示，卸载即被别的导航替换，不必自己监听会话选择。`main.conversation.presentation` 是本项目补丁加的槽位，零补丁环境里不存在。
- 回归验证：`scripts/check-partner-chat.mjs` 断言聊天以 `main` / `assistant-partner` 注册；隔离 Web Host（界面包还原到官方哈希）中点击 HiEva 伙伴打开聊天，打开项目会话后回到官方会话面板。

## KB-210：官方 `MarkdownText` 必须传 `labels`，否则含代码块的消息让整个槽位崩溃

- 适用：DSH Web `0.1.5-rc.2` 的 `@deepseek-ai/dsh-client-ui-primitives`。
- 症状：伙伴回复里一出现 ``` 代码块，`main` 槽位渲染 `data-slot-error`，控制台为 `Cannot read properties of undefined (reading 'code')`。
- 根因：代码块渲染读取 `labels.code.copyLabel` / `copiedLabel`（脚注读 `labels.footnotes`），`labels` 没有默认值；官方调用方都传 `{ code: { copyLabel, copiedLabel }, footnotes }`。纯文字消息不走这条路径，所以只传 `text` 的调用看起来正常。
- 规则：每处 `MarkdownText` 都传完整 `labels`；本包用 `dsh/ui/chat.js` 的 `MARKDOWN_LABELS`，历史会话弹窗同样使用。流式中的文字另传 `streaming: true`。
- 回归验证：`check-partner-chat.mjs` 的 MarkdownText 替身在缺 `labels` 时抛错；去掉聊天里的 `labels` 后该检查失败。

## KB-211：Connection RPC 补丁改变了 `connection.register` 的 owner 约定

- 适用：DSH Web `0.1.5-rc.2` 的 `@deepseek-ai/dsh-client-connection`，`patches/dsh-connection-rpc.json`。
- 事实：官方 `register(owner, channel, handler)` 用 `owner.webServer.register(route)`；补丁改为 `owner.get("webServer")`。本仓库两种写法并存：assistant、call、health、news 传 `{ effect, webServer }`，在打过补丁的运行时装载即报 `owner.get is not a function`；workbench、remote、inspiration 传声明了 `webServer` 依赖的 Context，它既有 `webServer` 属性也有 `get`（未在未打补丁的运行时逐一实测）。
- 影响：清除 Connection RPC 补丁时要统一成一种写法。P6 实测（KB-228）推翻了这里原先给的「公开替代是 `ctx.connection.rpc.handle`」：未打补丁的 Web `0.1.5-rc.2` 上它在兄弟插件提供 webServer 时抛 `cannot get property "webServer" without inject`；能用的公开写法是 `ctx.connection.register(ctx, channel, handler)`，模块的 `inject` 声明 `webServer`。
- 回归验证：P3 的隔离 Web Host 把 `dsh-client-connection` 还原到补丁前哈希后，dsh-assistant 整包装载成功；未还原时装载报 `owner.get is not a function`。

## KB-212：一问一答的 RPC 上做实时界面：长轮询加带纪元的游标

- 适用：Connection RPC（只有一问一答，无服务端推送）；伙伴聊天 `core/engine/feed.js`、`dsh/ui/chat-store.js`。
- 规则：Host 为每位被查看的伙伴保留最近的事件（4000 条）并编号，请求带 `{ epoch, seq }`，有新事件立即返回，没有就最多等 20 秒；`epoch` 每个 Host 进程不同，游标来自别的进程或早于保留范围时返回 `reset`，客户端重读快照，不跳过事件。快照在同一个同步段里先取游标再读库，两者之间不会有事件落下；流式增量另在 Host 累计一份，刷新到一半也能接上。
- 测试陷阱：jsdom 中把「等 DOM 出现」的轮询放进 `act(async …)` 会一直等不到，因为 act 把回调期间的更新攒到回调结束才提交。长轮询驱动的界面测试不开启 `IS_REACT_ACT_ENVIRONMENT`，按浏览器方式调度，再轮询 DOM。
- 回归验证：`check-partner-chat.mjs` 覆盖空等结束、新事件唤醒、错误纪元与过旧游标的 `reset`、中止，以及界面在 `reset` 之后仍逐行对账。

## KB-213：鼠标点过的按钮在之后任意按键时被判为 `:focus-visible`，焦点环要按焦点来源决定

- 已被取代（2026-12-05）：U-034 改为产品界面一律不画焦点环，按来源区分的方案随 Vora 视觉迁移删除（`focus-origin.js` 已移除），检查改为断言插件样式里没有焦点环。下文保留为失败方案的记录：按来源区分在 Esc 归还（KB-245）等路径上反复漏，最终靠取消焦点环解决。

- 适用：Chromium（DSH Web 0.1.5-rc.2 隔离预览、Claude 浏览器面板实测）；dsh-assistant 的伙伴聊天与 HiEva 侧栏（`dsh/ui/focus-origin.js`）。
- 症状：用鼠标点开「调用 1 个工具」这类按钮后按方向键滚动聊天，按钮被画上 2px 强调色焦点环（P3 审查 Q2，违反 U-034）。
- 根因：Chromium 在任意非修饰按键后把当前已聚焦的元素判为 `:focus-visible`，不论焦点是怎么来的。KB-198 只解决了落点容器与程序归还焦点（`focus({ focusVisible: false })`），对用户自己点中的按钮无效：焦点是浏览器在 mousedown 时给的，脚本没有机会传参数。逐个按钮写 `outline:none` 会同时去掉键盘焦点环。
- 规则：焦点环看「焦点是怎么到达的」，不看「之后按了什么键」。文档级捕获 `pointerdown`（记为指针）与非修饰 `keydown`（记为键盘，带 Ctrl、Alt、Meta 的快捷键不算），`focusin` 时按最近一次输入在插件自己的元素上写 `data-focus-origin="pointer"` 或去掉它，`focusout` 时去掉；不移动焦点的按键不改记录。程序移动的焦点自然继承引起它的输入：鼠标打开的不亮，键盘打开的亮。样式先 `:focus{outline:none}` 去掉浏览器的 `outline:auto`，再写 `:focus-visible:where(:not([data-focus-origin="pointer"]))` 的焦点环；`:where` 让环的特异度不超过输入框自己的 `:focus` 样式。只标记本插件的元素（`ownsFocus`：聊天根节点内，或带 `dshp-assistant-` 类），不改别的插件和官方界面的 DOM。
- 回归验证：`check-partner-chat.mjs` 在 jsdom 中派发 `pointerdown` 后 `focus()` 工作过程按钮，断言标记为 `pointer`、按 ArrowDown 后不变、Tab 移到下一个按钮后新元素无标记且旧元素标记清除；并断言样式里每条 2px 焦点环规则都排除了指针来源。去掉 `trackFocusOrigin` 或环规则的排除后检查失败。浏览器实测：点击后按 ↓、↑、PageDown，`getComputedStyle().outlineStyle` 为 `none`（`matches(':focus-visible')` 仍为 true）；Tab 后为 `solid`。

## KB-214：可编辑的排队项要由 Host 持有，编辑态与投递流程才不会分叉

- 适用：伙伴协调器 `core/engine/conductor.js` 的队列与 `dsh/ui/chat-store.js` 的草稿。
- 症状：本轮运行中编辑队首排队项，编辑途中本轮结束，Host 按旧内容发出；之后每次保存都报「已经发出」，草稿退回编辑态，唯一的出口「取消编辑」又清空了修改（P3 审查 Q1）。
- 根因：编辑只存在于浏览器，Host 的投递（`pump`）不知道有人在改；浏览器把「已发出」当作普通失败处理，没有出口。
- 规则：
  - 进入编辑前先 `partners/queue/hold`：被持有的输入不投递，后面的也不越过它（保持顺序），保存（`edit`）、取消（`release`）或删除时放开并立即补投。持有是租约（120 秒），浏览器每四分之一租约续一次，页面关闭时 `pagehide` 主动放开，否则到期自动放开，不会因页面消失卡住队列。图片输入先暂存再领取，暂存期间开始编辑的，在领取前再查一次持有，不按旧内容发出；被持有的也不再暂存。
  - 输入进入时间线时沿用排队 ID，拒绝修改或持有时据此分清 `input-sent` 与 `not-found`。
  - 浏览器在任何竞态下都不丢修改：编辑中输入离开队列（租约到期后被发出、在别处删除、保存晚于发出），没有改动就关闭编辑并提示，有改动就转为「脱离」的草稿，只能作为新消息发送或显式放弃（Esc 不丢）。保存进行中输入框只读，保存的就是用户看到的。进入编辑前输入框里的草稿先收起，编辑结束时放回。
- 失败方案：只在保存失败时把草稿转为新消息，不让 Host 持有——正常的编辑节奏（慢回答约 30 秒）就会撞上，用户每次都要重新发一条；只靠 Host 持有不处理失败——租约到期、睡眠唤醒后仍会出现同样的死路。两者都要。
- 回归验证：`check-partner-chat.mjs` 的协调器用例覆盖本轮结束时不发、后续不越过、保存后按新内容发出、取消后按原样发出、删除放开、租约到期、暂存期间开始编辑；界面用例覆盖续租超过租约长度、保存失败后重试、取消后草稿放回、编辑中被发出后改动留作新消息、无改动时关闭并提示、保存晚于发出（事件被扣住时由拒绝本身转为脱离）。逐条去掉 `pump` 与领取前的持有检查、消息沿用 ID、续租、对账、保存失败分类、草稿放回，对应用例都失败。
- 测试陷阱：本检查的脚本引擎在 `turn-end` 时已把 `running` 置否，协调器在 `turn-end` 当场投递下一条，随后到达的 `status: false` 会把界面的运行状态改回否；真实 DSH 引擎先报 `turn/end` 再回到 idle（KB-206），不受影响。不要在这类用例里断言输入框按钮是「排队发送」。

## KB-215：「贴底」判断不能读浏览器滚动锚定引起的 scroll 事件

- 适用：Chromium（Claude 浏览器面板实测）；伙伴聊天 `.pc-scroll`。
- 症状：处在底部时把窗口从 1440 缩到 800，最后一条被输入区挡住，要手动滚动（P3 审查 Q4）；加了 `ResizeObserver` 贴底后仍偶尔失效，实测距底 56px。
- 根因：宽度变窄，正文重排变高，浏览器的滚动锚定（`overflow-anchor: auto`）为保持锚点位置改了 `scrollTop`，派发一次 scroll 事件；`onScroll` 按「距底 < 48px」重算贴底状态，把这次非用户的滚动当成用户离开底部（实测 47px、56px 两种值，后者跨过阈值），随后 `ResizeObserver` 就不再贴底。
- 规则：自己管理滚动位置的容器（贴底的聊天、加载更早内容时手动保持位置的列表）写 `overflow-anchor: none`，只让用户的滚动改变贴底状态；内容或容器尺寸变化由 `ResizeObserver` 在贴底时补一次置底。
- 回归验证：隔离预览中处在底部时 1440→800、800→1200、1200→800 各一次，距底都为 0；先滚到顶部附近（scrollTop 200）再缩放，位置不被拉回底部。jsdom 没有 `ResizeObserver` 与布局，这条只能在浏览器里验证。

## KB-216：已在运行的 DSH Agent 换模型，要在 `agent/request` 瀑布里改写，重开 Agent 不生效

- 适用：DSH Web `0.1.5-rc.2` 的 `@deepseek-ai/dsh-agent-loop`；伙伴的 DSH 引擎 `dsh/partner-engine.js`。
- 事实：`AgentOptions.provider/model/reasoningEffort` 只决定一个 Agent 的**第一次**请求；请求头写进会话日志后，之后每一步（包括 `resume` 出来的新 Agent）都取日志里的请求头（`agent/request` 的 `next()` 返回值，见 `runtime-types.d.ts` 对该事件的说明）。所以「改路由后释放再 `resume`」换不了模型。官方的 `/model` 走会话控制器的 `selectModel`，它与 `installModelSelection` 都靠这条瀑布。
- 规则：在 Agent 作用域的 setup 里挂 `agent/request` 监听，`await next()` 后按当前路由改写 `provider`、`model`，有档位时写 `reasoningEffort`、没有时去掉继承的档位；路由里没有型号（用 Host 默认模型）时原样返回。运行中的一步保持它开始时的模型，下一步起按新路由。
- 回归验证：`check-partner-settings.mjs` 在真实 Web Host 中换到 `hx-stub-alt` 与档位 `high` 后，下一次请求的 `options.model`、`options.reasoningEffort` 即为新值，主任务与原生会话 ID 不变；去掉这段改写后检查失败。

## KB-217：Web 0.1.5 的本地技能由预设的常驻层发现，按伙伴开关技能要在 Agent 自己的技能层遮住

- 适用：DSH Web `0.1.5-rc.2`（`dsh-web-app` 的 cordis patch 关闭了 Host 级 `skill-filesystem` 与 `tool-skill`）；伙伴的「能力」分组。
- 事实：
  - Web 应用里 `ctx.skills.list({ cwd })`（只看全局层）看不到 `$DSH_HOME/skills` 下的技能：本地技能发现挂在每个预设的常驻层里，Agent 看到的目录是「全局层 → 预设常驻层 → Agent 自己的层」逐层合并，后面的层按名字覆盖前面的。没有 Agent 时，用 `agentPresets.standingKeyFor(预设)` 得到的作用域键作为 `skills.list({ cwd, scope })` 的 `scope`，即可读到该工作方式下的共享技能。
  - 用户技能根还包括 `$DSH_AGENTS_HOME`（缺省 `~/.agents`）下的 `skills/`；只隔离 `DSH_HOME` 与 `DSH_PLUGINS_HOME` 的检查会读到用户真实的 `~/.agents` 技能。
- 规则：在 Agent 作用域 setup 里 `agentCtx.get('skills').registerProvider(...)`，提供方列出这位伙伴开着的自有技能，并为关掉的共享技能给出同名条目、`invocation` 为模型与用户都不可调用：`tool-skill` 的目录只列可被模型调用的条目，`skill` 工具也拒绝它。开关变化后调用提供方的 `control.invalidate()`，否则注册表会继续用缓存的目录。检查与预览的隔离副本同时把 `DSH_AGENTS_HOME` 指向副本（`createCheckEnvironment` 已这样做）。
- 回归验证：`check-partner-settings.mjs` 在真实 Web Host 中关掉共享技能后，下一轮请求里最新的技能目录不再列出它，模型调用 `skill` 加载它得到错误结果；再关自有技能、开共享技能，目录随之变化。去掉提供方注册或开关后的 `invalidate`，检查失败。

## KB-218：Host 进程里读用户目录的工具只打开普通文件，FIFO 会卡死整个 Host

- 适用：在 Host 进程内执行、按模型给的路径读用户目录的工具；伙伴的 `project_read`（`core/engine/tools.js`）。
- 事实：伙伴工具与所有伙伴、Web 服务、官方会话同在一个 Host 进程。把「不是目录」一律当文件、用同步 `openSync(path, O_RDONLY)` 打开时，命名管道（FIFO）的 `open` 会一直等到有进程写入，事件循环随之停住，连定时器都不再触发；改成异步打开也只是把 libuv 线程池的一个线程永久占住。Unix socket 打开得到原始系统错误（错误文字里带绝对路径），`/dev/null`、`/dev/zero` 这类设备被当成空文件返回。`realpath`、`lstat` 不打开文件，对 FIFO 是安全的。
- 规则：解析出真实路径后先 `lstat`，只有普通文件才打开、只有目录才列出，其余一律以「不是普通文件」拒绝；打开用 `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`，再对描述符 `fstat`，要求仍是普通文件且 `dev`、`ino` 与 `lstat` 相同，堵住检查与打开之间被换掉的窗口；读取有字节上限。目录列表如实标出条目类型（`file`、`directory`、`link`、`other`），让模型知道哪些不能读。
- 回归验证：`check-partner-settings.mjs` 的端点用例在关联项目里放 FIFO、指向它的链接与 Unix socket，并临时登记 `/dev` 读 `null`，四者都在 1 秒内以 `not-a-file` 拒绝；用例另起一个子进程每 3 秒以写方式打开 FIFO，旧实现被放行后检查失败，而不是挂住。换回旧的同步读取，检查在约 3 秒后失败于 FIFO 一条。

- Desktop 写权限对照（macOS，DSH 0.2.1-rc.3）：伙伴能读取两个已关联的合成项目。伙伴的常规工具在系统临时目录里的项目成功创建测试文件。对照项目位于伙伴工作目录之外、系统临时目录之外，同一伙伴尝试创建同名文件时收到 workspace-write 拒绝。两次都没有批准提权，并通过文件存在性复核。
- 验收方法：用独立的合成项目测试关联项目写入限制。将对照项目放在运行时原本不可写的位置，再核对工具回执和文件存在性。项目关联不授予写权限。路径原本可写时，关联也不会撤销运行时已有的权限。

## KB-219：给 Radix 单选项加 Tooltip：`data-state` 会被覆盖，`RadioGroup` 的方向键会关掉提示

- 适用：给 Radix `RadioGroup.Item`、`ToggleGroup.Item`、`Switch`、`Select.Trigger` 等自带 `data-state` 的控件加 Tooltip；只有图片或图标的单选项（伙伴设置的头像图库）。
- 事实：
  - `Tooltip.Trigger asChild` 经 Slot 把自己的 `data-state`（`closed`、`delayed-open`、`instant-open`）合并进子元素的 props；这些控件把传入的 props 展开在自己的 `data-state` 之后，于是 `checked`、`on` 被换成 Tooltip 的状态，靠它写的选中样式全部失效。`aria-checked`、`aria-expanded` 不受影响。
  - `RadioGroup` 的方向键先移焦点、再对新项 `click()` 选中它；Tooltip 触发器在 `click` 时关闭提示，所以用方向键浏览时提示一出现就消失，而且每按一次就选中并保存一次。
- 规则：被 Tooltip 包住的 Radix 控件按 ARIA 状态写样式（如 `[aria-checked="true"]`），包内的 `Hint` 组件在注释里写明这一点。只有图片的单选项用 `ToggleGroup type="single"`（同样是 `role=radiogroup`/`radio` 与 `aria-checked`）：方向键只移焦点，空格或回车才选定；空值（再点当前项）忽略。焦点与选中从此可以分开，选中项要有焦点环以外的标记（对勾）。
- 回归验证：`partner-settings-client.mjs` 在设置抽屉资料页逐个聚焦没有可见文字的控件（图库头像、返回、关闭），每个都出现与可访问名称相同的 tooltip；再从第一项按右方向键，焦点到第二项并显示它的名称，资料版本不变。图库项去掉 Tooltip，或换回 `RadioGroup`，检查都失败。选中对勾与焦点环的区分在浏览器里目检（浅色与深色）。

## KB-220：DSH 会话日志 v4 是一串独立的 Zstandard 帧，`zstdDecompressSync` 只解第一帧

- 适用：Desktop `0.2.1-rc.3` 写下的 `<DSH_HOME>/sessions/<cwd>/<会话目录>/session.v4.jsonl.zstd`（Web `0.1.5-rc.2` 能列出、打开同一格式）；读取器现为 `scripts/upgrade/session-log.mjs`（P9 删除迁移后只供诊断快照），原为伙伴迁移 `dsh/migration/session-log.js`。
- 事实：文件是多个独立帧首尾相接，每帧解压后是一批 JSONL 行；第一行是会话标头（`type: 'session'`、`version`、`id`、`cwd`、`agentPreset`），之后每行一个事件。Node 的 `zlib.zstdDecompressSync` 与 `createZstdDecompress` 流都只解出第一帧就结束，整文件解压只得到标头那一行。DSH 自己先按帧头扫描帧边界再逐帧解压，并且**拒绝第一帧不是恰好一行标头的文件**（报 `first frame is not exactly one header line`，Host 启动时工作区登记就会失败）。崩溃时最后一帧可能不完整，DSH 视为未写入。
- 规则：不用 DSH 运行时读日志时，按 RFC 8878 §3.1 的帧头（魔数、描述符、窗口、字典 ID、内容大小、块头的末块标记与类型、校验和）找出每个完整帧再逐帧解压；不完整的最后一帧与最后一行不完整的 JSON 都不读，并报告字节数。测试里伪造日志时，标头单独一帧。
- 回归验证：真实数据副本的 Eva Main（14266 行、5300 帧）读出 14265 个事件，`verify` 逐条 0 不一致；`check-partner-migration.mjs` 的合成日志带一个截断的最后一帧，迁移报告 `tornBytes > 0` 且不读其中的消息；合成日志若把标头与事件放进同一帧，`first-turn` 阶段的 Web Host 启动即失败。

## KB-221：工具结果的形状在会话格式 3 与 4 之间不同

- 适用：DSH 会话事件 `tool/result`；伙伴翻译层 `dsh/session-events.js`。
- 事实：格式 3（Web `0.1.5-rc.2` 写的会话）的 `data.message.content` 是一个 `{ type: 'tool-result', toolCallId, content: [...], isError }` 块；格式 4（Desktop `0.2.1-rc.3`）把 `toolCallId`、`isError` 放在消息本身，`content` 直接是文字、图片块。只按格式 3 读，格式 4 的结果就丢了调用 ID 与正文（伙伴时间线里的工具结果对不上调用）。
- 规则：翻译层先看第一个块是不是 `tool-result`，是就取块里的字段，否则取消息上的字段。
- 回归验证：`check-partner-migration.mjs` 的合成格式 4 日志要求工具结果行的 `toolUseId` 为调用 ID、正文完整；只保留格式 3 的读法时 `verify` 报告文字不一致而失败。`check-partner-engine.mjs` 在 Web 0.1.5 上覆盖格式 3。

## KB-222：压缩裁剪用 `surfaceOp: replace` 重写同 ID 的旧工具结果

- 适用：DSH `dsh-compaction` 的 `compaction/prune`；伙伴时间线（实时翻译与迁移）。
- 事实：裁剪时 DSH 先追加 `compaction/prune`，再追加一个 `tool/result` 事件，**消息 ID 与原结果相同**、正文被截短，带 `surfaceOp: { op: 'replace', startSeq, endSeq }` 指向原结果的位置；模型的工作上下文改用新的，原事件仍在日志里。真实 Eva Main 里有 38 次。把它当新消息会在时间线里多出一条截短的重复结果，按 ID 迁移则撞上消息 ID 唯一约束。
- 规则：`surfaceOp.op === 'replace'` 的 `tool/result`、`assistant/message` 是对模型上下文的重写，不是新消息，时间线保留原文（partners-plan §3.2）。`user/message` 的 replace 是新消息（如清空上下文的提示），照常按来源归类。
- 回归验证：去掉这条跳过后，真实数据副本的迁移报 `message-id-taken`，`check-partner-migration.mjs` 同样失败；保留时合成日志里裁剪前的全文留在时间线，报告 `rewrite:tool/result` 计 1。

## KB-223：`agent.inject` 的上下文等到下一次 followup 或 steer，谁发的都会带上

- 适用：DSH Web `0.1.5-rc.2` 的 `Agent.inject`；伙伴重建与迁移后的交接（`core/engine/conductor.js` 的 `primeHandoff`、`dsh/partner-engine.js` 的 `prime`）。
- 事实：`inject` 把一条面向模型的消息排到下一个 pre-step，**不唤醒** Agent；空闲的 Agent 一直留着它，直到有 followup 或 steer 开启下一轮，那一轮第一步一起进入模型。取消或释放 Agent 时可能丢弃未领取的注入（`runtime-types.d.ts` 对 `inject` 的说明）。
- 规则：交接在新原生会话建好时就注入，而不是附在协调器下一次投递的那条输入上：Eva 的下一轮可能由 Call 直接 `followup` 开启。时间线上交接是否已带出，以 `agent_switch` 之后有没有开启一轮的用户行（含替用户转交的请求）判断；Host 重启后恢复原生会话时仍欠着就再注入一次。
- 回归验证：`check-partner-main.mjs` 在真实 Web Host 中让 Call 的语音任务开启迁移后 Eva 的第一轮，`agent/pre-step` 记下的第一步含交接全文；把预置改成什么都不做，检查失败。`check-partner-migration.mjs` 的 `first-turn` 阶段对协调器投递的第一轮做同样检查。

## KB-224：改接“主助理”要改掉每个入口，用户也不能在伙伴的引擎 Session 上输入

- 适用：伙伴系统第 1 期（`dsh-assistant` 的 `assistantMain`、HiEva 产品页、Call 的打开主会话与沉浸体验、维护执行器、上下文预览）。
- 症状：只改 Host 契约 `assistantMain` 与产品工具授权，产品页的伴随小窗、Call 的“打开主会话”、沉浸体验的文字聊天、`plugin_maintenance` 与 Hub 上下文预览仍经 `status`、`main/resolve` 或旧状态文件找到旧 Main：用户在小窗里说的话进了没有产品工具的旧 Main，不进 Eva 的时间线，Eva 实际有两条活着的对话。
- 根因：“主助理是谁”散落在多个解析点，契约只改了其中一个。另一个不明显的旁路：伙伴的 DSH 引擎翻译层不写 `source: user` 的消息（那些由协调器投递时写），所以只要页面把用户导航到 Eva 的引擎 Session，用户在官方会话界面输入的话会进入模型却不进时间线。
- 规则：主助理只有一个解析入口；排查时按“谁会找主会话”列清单（端点、Client 服务、跨插件 RPC 调用、后台执行器、状态文件读取），逐个改接或删掉。任何入口都不导航到伙伴的引擎 Session：产品页在插件面板里叠在 Eva 的聊天之上，小窗就是伙伴聊天，其他插件打开 Eva 的聊天（`assistantMainView`），读写她的对话经 `assistantMain.conversation`、`send`。退役对象自己也要拒绝写入（退役预设的 Agent 插件每轮都抛出说明），不能只靠界面隐藏。
- 回归验证：`check-assistant-companion.mjs`（jsdom，生成的 `client.js`）证明产品页与小窗的消息经 `partners/send` 进入 Eva 的主任务、从不调用退役端点或打开 DSH 会话；`check-partner-main.mjs`（真实 Web Host）证明小窗开启的一轮能用工作台工具、沉浸体验读写她的消息库、退役端点不存在、退役 Main 被隐藏且拒绝新轮次、维护执行器只认 Eva。用旧 `client.js` 跑前者、去掉维护执行器的身份核对跑后者，都失败。

## KB-225：DSH 渲染系统提示时丢弃空段，按会话决定有无的段可以只注册一次

- 适用：DSH Web `0.1.5-rc.2` 的 `@deepseek-ai/dsh-system-prompt`（`renderPrompt` 先插值每段再 `filter(text => text.length > 0)` 后用空行连接）。
- 事实：一段的 `text` 函数在某次组装返回空字符串时，这一段在那次请求里不出现，也不多留空行；段名与顺序照常占用。
- 规则：只有部分伙伴会话需要的系统段（Eva 主任务的 `assistant:task-rules`），在每个伙伴 Agent 的 setup 里照常注册，由 `text` 按会话返回正文或空串，不必按伙伴类型分支注册，也不必在会话身份变化时重组 Agent。段文本里的 `{{` 仍会按变量插值，规则正文不能出现未注册的 `{{name}}`。
- 回归验证：`check-partner-main.mjs` 断言 `main.rules` 三条正文都在 Eva 的请求里、都不在另一位伙伴的请求里；去掉这一段的注册或让所有伙伴都拿到正文，检查分别失败。

## KB-226：伙伴的时钟挂在 Agent 作用域，时区要以 DSH 浏览器提示的来源形状交给 Agent

- 适用：DSH Web `0.1.5-rc.2` 的 `@deepseek-ai/dsh-time-context`、Cordis 事件与 `agentPresets`；`dsh-assistant` 的伙伴引擎（`dsh/partner-engine.js`）与协调器。Desktop `0.2.1-rc.3` 未验证。
- 症状：Main 退役后，Eva 与其他伙伴的请求里没有当前日期。旧 Main 的时间来自它预设里的 `assistant-time-context` 行，不是 `rules.json` 的规则，只按规则清单排查迁移发现不了：真实 Main 日志有 1541 条 `time-context` 快照（步骤 1518 个），迁移后的 Eva 会话里一条也没有。工作台、健身饮食的写入要 `YYYY-MM-DD`，模型只能猜“今天”“明天”是哪天。
- 已验证契约：
  - `dsh-time-context` 的 `agent/pre-step` 监听是 prepend 的：先 `await next()`，再在批次末尾追加一条来源为 `{ kind: 'plugin', plugin: 'time-context', form: 'snapshot' }` 的持久 user 消息；`refreshIntervalMs: 0` 时每一步都追加。时区只从当前轮里带 `rpcId` 与 `clientTimeZone` 的 `kind: 'user'` 来源读取（DSH 的 `user-rpc` 形状），只有 `clientTimeZone` 而没有 `rpcId` 等于没有；值必须是 `Intl` 规范后的名字，否则这一步抛错。没有时区时按插件加载时的进程时区显示，并要求模型向用户确认日期。
  - 在伙伴 Agent 的 `setup` 里 `await agentCtx.plugin(plugin, { refreshIntervalMs: 0 })` 把它挂在 Agent 作用域：监听只作用于这个 Agent；它注册的 `timeContext` 会话投影按键计数共享，与预设里挂的同一插件不冲突，恢复会话后从日志重算。插件自己的 `node_modules` 里没有这个包，用 `ctx.loader.import('@deepseek-ai/dsh-time-context')` 加 `ctx.loader.unwrapExports()` 取模块，与预设行按包名从 Host 安装解析相同。
  - 工作方式自己已组合它时（`agentPresets.compositionInventory()` 里该预设有 `moduleName` 为它、`enabled === true` 的行）不能再挂，否则每步两条；`enabled` 为 `'conditional'` 时由挂载才能决定，按没有处理。
  - Cordis 的同名事件监听是一张表，prepend 插到最前：Agent 组装时注册的 prepend 监听（伙伴时钟、全局记忆过滤）包在 Host 启动时就注册的监听外面，后者看到的是它们处理之前的批次。批次进入这一步后，DSH 在 `step/start` 之后把它逐条写成 `user/message` 事件；核对“这一步实际收到什么”读这些事件或模型请求，不用早注册的 pre-step 记录器。模型桩判断用户原话时要跳过 `form: 'snapshot'` 的消息，它们排在原话与工具结果之后。
- 规则：迁移、改接主助理这类工作列“迁移前生效的上下文”时，按旧会话日志里模型可见消息的来源分类统计，并核对预设的组合行，不能只看 `rules.json`。时钟只给当前时间与时区策略：工作台的一天分界（`dayStartsAt`）属于工作台设置，由它的工具读回，不复制进时钟。用户在浏览器里写下的输入（伙伴聊天、伴随小窗、Call 沉浸体验聊天）都要带时区；其他插件转交的任务没有用户设备，按 Host 时区并要求确认，与旧 Main 相同。
- 回归验证：`check-partner-engine.mjs`（真实 Web Host）覆盖每步一条快照、带时区的输入按该时区（非规范写法规范后存）、无时区按 Host 时区并要求确认、插话带时区、重启后再挂、次日读到次日的日期、非法时区拒绝且不入队、自带时钟的工作方式不重复、取不到插件时会话以 `clock-unavailable` 失败并下次重试；`check-partner-main.mjs` 覆盖 Eva 的 Call 转交、伴随小窗、沉浸体验聊天、另一位伙伴与上下文预览；`check-assistant-companion.mjs` 证明小窗发送带浏览器时区。去掉挂载、去掉 `rpcId`、投递时不传时区、去掉组合检查或时区校验，相应检查失败。

## KB-227：输入队列归伙伴协调层，伙伴的每一轮只从伙伴队列开启

- 适用：DSH Web `0.1.5-rc.2` 与 Desktop `0.2.1-rc.3` 的官方 `dsh-agent-loop`（无补丁）；`dsh-assistant` 的伙伴协调层（`core/engine/conductor.js`）与 DSH 引擎（`dsh/partner-engine.js`）。
- 根因：官方 Agent 的 Inbox 不是可靠队列。异常轮次后 driver 收束到 idle，留在 next-turn 的输入要等下一次 followup 才开始；Host 卸载清空 Inbox 并持久记为取消；停止（无 `keepInbox`）也清空。原先靠 `dsh-agent-loop` 补丁续跑、暂停与卸载保留，删除补丁后，凡是直接写进 Inbox 的输入都会退回这些行为。
- 做法：伙伴的每一轮只从伙伴队列开启，队列存在消息库的 `sessions.queue_json` 里。协调层只在引擎空闲时交出一条；失败的一轮之后照常交出下一条，连续三轮失败暂停（成功一次清零），停止暂停，Host 启动时把仍有输入的队列一律暂停（`holdWaitingQueues`），只有显式继续才放行，暂停原因由 `queue().reason` 给出。聊天的停止也能停下不是协调层开启的轮次（引擎报告运行中即可）。
- 取舍：补丁在失败后等 1 秒、2 秒再续跑；协调层不等，连续三轮失败就停，模型请求自己的重试仍在轮次内由 DSH 完成。
- 失败方案（已撤回）：P6 第 1、2 次开发曾让 Call 的语音任务经 `assistantMain.relay()` 排进 Eva 的伙伴队列，并让停止按钮拿走排队的通话任务；人决定伙伴第一期不含语音助手联动（A-123），这套转交队列已移除，Call 恢复为需求基线的实现。直接写进伙伴 Agent Inbox 的输入（插件拿 `assistantMain.resolveExisting()` 的 Agent 自己 `followup`）不受协调层的队列规则保护。
- 边界：协调层只管伙伴会话，普通项目会话见 KB-230。
- 回归验证：`check-partner-queue.mjs`（协调层全部场景，含 Host 重启：去掉 `holdWaitingQueues` 后重启后的新输入会把旧输入带出去，检查失败）；`check-desktop-runtime.mjs`（官方 Desktop Agent 循环：运行中发送的输入在 Eva 的队列而不在官方 Inbox，停止后保留、显式恢复后执行）。

## KB-228：未打补丁的运行时上，插件 RPC 用自己的 Context 调 `connection.register`

- 适用：DSH Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 的官方 `@deepseek-ai/dsh-client-connection`。
- 事实：`register(owner, channel, handler)` 在 owner 上读 `owner.webServer`。传入插件自己的 Context、模块 `inject` 声明 `webServer` 时，Web 与 Desktop 都能注册，卸载时随 owner 的 effect 撤销。Web `0.1.5-rc.2` 的 `connection.rpc.handle()` 在 webServer 由兄弟插件提供时抛 `cannot get property "webServer" without inject`（声明了 `webServer` 也一样），这正是已删除的 Connection RPC 补丁所绕开的，不能把它当成公开替代。传 `{ effect, webServer }` 这样的拼装对象在官方运行时也能用，但它绕过了 inject 声明，Desktop 上漏声明不会被发现，所以统一为传 Context。
- 回归验证：`check-connection-lifecycle.mjs` 在未打补丁的 Web 运行时用真实 Connection 与兄弟插件 webServer，按插件的写法注册、拒绝外来 Origin、卸载与重新挂载；`check-desktop-runtime.mjs` 在 Desktop 上启动全部插件并经 HTTP 调用 RPC。

## KB-229：官方读取器拒绝系统头之前有通话通知的旧 Main 日志

- 适用：Desktop `0.2.1-rc.3` 官方 `dsh-session-format-*`（无兼容补丁），旧 Main 是在补丁下发布的 V4 日志。
- 症状：`sessionController.inspect(<旧 Main>)` 抛 `SessionQueryError`，`code` 为 `SESSION_QUERY_CORRUPT_SESSION`，原因 `system/message requires a protected first surface head`。这是 KB-109 记下的历史根因（首批通话通知排在系统头之前），兼容补丁删除后官方读取器不再放行。
- 边界：只影响这一条日志。真实数据副本上同一 Host 的会话列表照常，其他会话能打开，Eva 的聊天显示迁移进伙伴消息库的全部历史；伙伴用过的引擎会话本来就从工作区树隐藏，用户界面上没有打开旧 Main 的入口。迁移读冻结的 v4 帧（KB-220），不经官方读取器，所以补丁删除不影响迁移。
- 观察：在从未被 Desktop 打开过的副本上第一次启动时，`sessionController.list()` 有一次只返回 2 条（之后同一副本稳定为全部 28 条），原因未查明；判断会话是否丢失要看磁盘上的会话目录，不能只看首次启动时的一次列表。


## KB-230：普通项目会话的队列是官方的，失败续跑与重启保留没有公开替代

- 适用：DSH Web `0.1.5-rc.2`、Desktop `0.2.1-rc.3` 的官方 `dsh-agent-loop`（两版相关代码逐段相同）；不经伙伴协调层的项目会话。
- 事实（真实 Web Host 与模型桩实测）：一轮失败后，排队的输入留在 Inbox，Agent 空闲，直到下一条输入唤醒才先发出它。Host 正常退出时卸载调用 `cancel({ kind: 'disposed' })` 清空 Inbox，持久写下 `agent/inbox/spliced`（`removedCount`、`outcome: canceled`），与用户在官方队列里删除一条同形；Host 被强杀时没有卸载，排队输入留在日志里，重启后照样等下一条输入。停止走 `cancel({ kind: 'user' }, { keepInbox: true })`，保留排队。`session.updateQueue` 只有 `edit`（只收文字）、`remove` 和 `steer`（仅运行中）。
- 失败方案：取出排队输入再 `followup` 能续跑，但留下 `outcome: canceled`，与用户删除无法区分；`send` 一条哨兵消息到 next-step、在 `agent/pre-step` 里滤掉，能续跑且模型看不到，但每次在用户会话日志里留一条合成的 Inbox 记录，过滤器没挂上时哨兵会作为用户消息发给模型；卸载时监听 `agent/inbox/discarded`、重启后放回，清空时没有可区分的信号（Agent 状态为 `running`、事件与用户删除同形，插件自己的卸载回调在其后），事后复活会重跑用户删掉的任务。按契约，`agent/pre-step` 返回 `reject` 时已领取的消息既不丢弃也不再发出，不能用来暂停。
- 做法：失败续跑与卸载保留恢复为一份不默认应用的补丁 `patches/dsh-agent-loop-queue.json`（两版 SHA-256 围栏，只有这两项改动），`scripts/patch-dsh-queue.mjs` 校验、应用与撤回（Web 原地；Desktop 在 Profile 放一个 `runtime-overrides/dsh-agent-loop` 覆盖包，带 KB-109 的自动更新风险）。默认配置与全部检查都跑在官方包上；是否应用是用户切换日常 Profile 时的可选项，由人决定（D-091）。暂停、继续队列、带图编辑与图片路由准入的入口只在已删除的界面补丁里，随之删除、不保留（D-092）。两者的能力对照见 `architecture.md`「零补丁运行」。
- 回归验证：`check-queue-recovery.mjs`（`check:upgrade`）在官方驱动上分别装官方与补丁的 `kick`：官方失败后不续跑；补丁续跑一次，第三次失败、等待中停止或删除即停；补丁含卸载 `keepInbox`，官方 `cancel(disposed)` 记下取消；运行时文件既不是官方也不是补丁后的样子时拒绝。`check-desktop-runtime.mjs` 核对 Desktop 应用里的官方文件仍与补丁匹配。去掉补丁里的续跑或卸载改动，检查失败。

## KB-232：打开 SQLite 前的识别要在一个读快照里读完，WAL 是否存在要一次 `stat`

- 适用范围：用 `node:sqlite` 打开 WAL 库、在设置 pragma 前先识别文件归属的插件；当前是工作台 `store.js` 的 `inspectFile`，并发首开时出现。
- BUG 根因：
  - 识别探针在自动提交模式下分三条语句读 `application_id`、`user_version` 和 `sqlite_master`，每条各开一个读事务。另一个进程恰在其间提交初始化，探针就会读到旧的 `application_id = 0` 配上新的版本与表，判成「文件不是工作台数据库」。并发首开时偶发，单跑不出现。
  - 先 `existsSync(wal)` 再 `statSync(wal)`：最后一个关闭的连接会做检查点并删除 `-wal`，两步之间被删就抛 `ENOENT`。
- 规则：
  - 识别用的几个值放在同一个显式 `BEGIN … COMMIT` 读事务里读（只读连接也可以），快照从第一次读取开始固定；`BEGIN IMMEDIATE` 里的初始化复查同理。
  - 判断 WAL 时用 `statSync(path, { throwIfNoEntry: false })` 一次拿到存在与大小。`-wal` 在判断后才被删时，只读探针照常打开，读到的是检查点后的主文件。
  - 不要靠重试或放宽识别来压掉偶发失败：外来库和旧版库仍要原样拒绝（KB-162）。
- 回归验证：`check-workbench-model-storage.mjs` 用一个连接把空库留在未检查点的 WAL 里，再替换 `StatementSync.prototype.get`，在探针第一次读取后让另一个 `WorkbenchStore` 完成初始化。分三条语句读时这个用例每次都失败，报错与偶发失败一致；改成一个快照后通过。WAL 删除的竞态没有确定性用例：6 个进程并行连跑该脚本，修复前 40 次里出现 1 次 `ENOENT`，修复后 60 次全部通过。

## KB-233：资讯与健康首开要在一个读快照里识别，`application_id` 为 0 的库只有完全为空才算新库

- 适用范围：资讯 `dsh-news/dsh/store.js`、健康 `dsh-health/dsh/store.js` 的打开流程；与工作台识别探针的快照问题是同一类（KB-232，工作台）。2026-11-05 修正。
- BUG 根因：
  - 资讯分两条自动提交语句读 `application_id` 和 `sqlite_master`，另一个进程在两条之间提交初始化，就会读到旧的 0 配上新表，报「文件不是资讯数据库」。健康在事务外读 `user_version`，`BEGIN IMMEDIATE` 里不复查，两个进程都会去建表，后到的报 `table facts already exists`。资讯的 v0→v1、v1→v2 也没有在写事务里复查。
  - 健康只拒绝 `application_id` 非 0 且不是自己的库。`application_id` 为 0 的外来库（多数 SQLite 文件都是）会被当成新库，在里面建表并改写文件头。
  - 两者都先设 `journal_mode=WAL` 再校验，版本过高或外来的文件在拒绝前就被改了文件头（KB-162）。资讯还先 `existsSync` 再 `lstatSync` 检查 `-wal`、`-shm`，两步之间文件被删就抛 `ENOENT`。
- 规则：
  - 打开后先设 `busy_timeout`，在一个 `BEGIN … COMMIT` 里读 `application_id`、`user_version` 和 `sqlite_master`，拒绝后才设其他 pragma；初始化与升级在 `BEGIN IMMEDIATE` 里用同一个判定函数复查，按复查结果执行。
  - 识别口径：`application_id`、`user_version` 都为 0 且 `sqlite_master` 为空才是新库；否则必须是本插件的 `application_id`、版本非 0 且不高于支持版本。文件状态用 `lstatSync(path, { throwIfNoEntry: false })` 一次拿到。
- 测试经验：`node:fs` 的 ESM 具名导入可以确定性地替换，改 `require('node:fs')` 对象上的函数后调用 `module.syncBuiltinESMExports()`，被测模块里 `import { lstatSync }` 拿到的就是替换后的版本。用它在 `lstatSync` 前删掉 `-wal`，就能稳定复现「判断后被删」的竞态，不必靠多进程碰运气。替换函数里不要调用 `rmSync`，它内部走 `fs.lstatSync`，会递归。
- 回归验证：`check-news-storage.mjs`、`check-health-storage.mjs` 覆盖外来库（有表、外来 id、只有版本号）、版本过高和非 SQLite 文件，全部拒绝且文件不变；替换 `StatementSync.prototype.get`，在首次读取后让另一个 store 完成初始化，后到者接受已建好的库；资讯另有 v1 升级和 `-wal` 被删的用例。去掉快照、去掉事务内复查、先设 pragma、健康不检查表、资讯先 exists 再 stat，每种变异都让检查失败。真实库副本（资讯 1957 篇、健康 55 条）打开正常。

## KB-234：Base UI Autocomplete 套在多行输入框上，列表关着时要挡掉它的按键处理

- 适用：`@base-ui/react` 1.8.0 的 `Autocomplete.Input` 以 `render: <textarea>` 做聊天输入框里的 `/`、`@` 补全（伙伴聊天的输入框）。
- 事实：`ComboboxInput` 的 `onKeyDown` 不分列表开关：Home、End 停止事件并把光标跳到整段开头或末尾，多行输入里按 Home 回不到行首；列表没挂载时 Esc 调 `setInputValue('')`；`onChange` 每输入一个字都请求打开列表；列表开着而没有高亮项时 Enter 只关列表。选项被选定时 Base UI 用项的字符串调 `setInputValue`，替换整段输入。列表关着时 `textarea` 不带 `role`，开着时才有 `role=combobox`、`aria-expanded`、`aria-controls` 指向 `listbox` 与 `aria-activedescendant`。键盘 Enter 选定时 Base UI 对高亮项调用 `click()`，所以项上的 `onClick` 对鼠标和键盘都生效；鼠标点项不会让输入框失焦。`mergeProps` 先调用外部传入的处理器，处理器里调 `event.preventBaseUIHandler()` 就跳过内置的那一个。
- 规则：`value` 受控、`onValueChange` 什么都不做，这样 Esc 清空与选定时的整段替换都落空；`open` 由光标所在的词决定，`onOpenChange` 只接受关闭；`mode: 'none'`，自己过滤后把结果作为 `items` 传入。列表关着时 `onChange`、`onClick` 与全部按键都调 `preventBaseUIHandler()`，输入框行为与原生一致；开着时把方向键、Enter、Esc、Home、End、PageUp、PageDown 交给 Base UI，Tab 自己按高亮项选定，列表为空时 Enter 仍按发送处理。选定在项的 `onClick` 里替换光标所在的词，并在下一次布局时恢复光标。
- 回归验证：`partner-settings-client.mjs` 在挂载的聊天里写 `/hx` 后按 Enter，草稿变成 `/hx-shared-skill ` 且没有发出；列表开着按 Esc 只关列表、草稿不变；两行草稿的末尾按 Home，光标不动（jsdom 没有原生默认动作，动了就是 Base UI 的跳转）；`@` 列出关联项目文件，按 Tab 写入 `@hx-项目甲/docs/hx-guide.md `。去掉列表关着时按键处理里的 `preventBaseUIHandler()`，Home 一条失败；Esc 一条此时仍通过，它防的是 `onValueChange` 将来被接上。鼠标点选、浏览器里的 ARIA 属性与深浅色下的列表外观在预览 Host 中目检。

## KB-235：聊天输入框不要随焦点收放，文字与工具栏两层常驻

- 适用：伙伴聊天输入框（`dsh/ui/chat.js` 的 `Composer`）。
- 失败方案：静止时收成单行胶囊、聚焦或有草稿时展开底部工具栏、失焦且草稿为空时收回（2026-11-06 做出，同日删除）。工具栏里的型号与思考档位 Select 会拿走焦点：Desktop 里选完型号，输入框就跟着收起，用户刚做的选择被折叠掉；收起时工具栏还要设成 `inert`，焦点追踪与 `inert` 叠加后很难保证每条路径都能回到可输入状态。用户判定是过度设计。
- 规则：上层文字、下层工具栏常驻，不按焦点改变布局，不对输入框的任何部分设 `inert`。放大模式仍用字段容器的 `min-height` 做过渡，不对文本框高度做过渡（自适应高度要先设 `auto` 再测量，会打断过渡）。主按钮在通话、发送、停止三种形态之间原地切换，按钮元素不变，本轮结束时焦点留在按钮上。
- 回归验证：`check-partner-suggestion.mjs` 在输入框没有焦点时断言工具栏的型号 Select 仍在、输入框没有 `data-open`、内部没有 `inert` 元素；`check-partner-chat.mjs` 在点击停止之后断言焦点仍在 `.pc-composer-main` 上，且 `data-mode` 为 `call`。

## KB-236：插件手工发一次模型请求：库模块不要 `unwrapExports`，系统提示放在 `system` 字段

- 适用：插件绕过 Agent 循环，自己用 `llm.prepareCall()` 和 `call.stream()` 发一次请求（提示词建议的 `DshEngine.completeText()`）。DSH Web `0.1.5-rc.2` 实测；Desktop `0.2.2-rc.1` 的包里同样有 `llm.prepareCall`。
- 事实：
  - `ctx.loader.unwrapExports()` 取的是插件模块的默认导出。对 `@deepseek-ai/dsh-llm` 这样的库这样处理，拿到的对象里没有 `BlockAssembler`，构造时报 `BlockAssembler is not a constructor`。
  - `GenerateOptions.system` 是手工请求的系统提示槽，排在 `messages` 前面；Agent 循环发出的请求则把系统提示放成开头的 system 消息、`system` 留空。所以手工请求的 `messages` 里只有 user 消息。
- 规则：库模块直接用 `ctx.loader.import(name)` 的命名空间，只对插件模块做 `unwrapExports`。手工请求的系统提示放进 `system`。测试用的模型桩要同时读 `options.system` 和 system 消息，否则手工请求看起来像没带系统提示。
- 回归验证：`check-partner-engine.mjs` 在真实 Web Host 上完成一轮后请求一次提示词建议，断言只有一次请求、`system` 是建议提示词、`messages` 只有一条 user、没有工具、`maxTokens` 为 96，并且时间线不变。

## KB-237：插件替会话做上下文压缩，走这条会话自己的 `/compact`，按固定文案识别失败

- 适用：伙伴的 `/compact`（`DshEngineHandle.compact()`）这类由插件代用户触发的原生压缩。DSH Web `0.1.5-rc.2` 实测，Desktop `0.2.2-rc.1` 包内的命令文案相同。
- 事实：
  - 压缩服务 `compaction` 由工作方式组装进 Agent 作用域。在插件拿到的 Agent 作用域上调用 `get('compaction')` 拿不到；直接读属性会报 `cannot get property "compaction" without inject`。
  - 每条会话都组装了 `/compact` 命令。`ctx.commands.execute(agent, '/compact', [], signal)` 在伙伴会话上可以直接执行：模型写摘要，原生会话 ID 不变，事件里有 `compaction/summary`。
  - 命令只返回 `{ kind, text, sourceEventSeq? }`，没有错误码。没有可压缩的历史时，`kind` 也是 `success`，但不带 `sourceEventSeq`。停止（`agent.cancel`）会取消进行中的压缩，返回 `Compaction cancelled.`。
- 规则：插件代用户压缩时走命令，不去够 Agent 作用域里的服务。用 `sourceEventSeq` 判断是否真的压缩了。失败按 dsh-command-compact 的固定英文文案对照成中文，对照不上的原样显示。压缩期间按一轮回答对待：向聊天报运行中，可以停止，停止后记作停止而不是错误。
- 回归验证：`check-partner-settings.mjs` 在真实 Web Host 上核对：这一轮在跑时拒绝；之后原生会话不变、模型写了摘要、时间线只多一行「已压缩」、排队输入仍暂停、下一轮不带交接；压缩中停止时返回 `{ compacted: false }`，并记一行「已停止这一轮」。

## KB-238：Radix 非模态菜单关闭时要立即卸载，否则马上再按触发器会被当成点在外面

- 适用：Radix `DropdownMenu`（`modal: false`）这类带 DismissableLayer 的浮层，且菜单样式里有退出动画（本包 `.pc-menu[data-state="closed"]` 的 80ms `pc-fade-out`）。伙伴输入框的加号菜单在 DSH Web `0.1.5-rc.2` 的预览 Host 里实测。
- 事实：
  - Presence 要等退出动画结束才卸载内容。这段时间里旧内容的 DismissableLayer 还在监听 `pointerdown`。在这个窗口内再按触发器，Radix 会复用这份还没卸载的内容：触发器先把菜单设为打开，旧层随即把同一次按下当成 `pointerDownOutside`，菜单刚打开就关上。
  - 复用的内容不会重新挂载 FocusScope，`onOpenAutoFocus` 不触发，焦点留在触发器或 `BODY`，方向键在菜单里不起作用。
  - 换成模态菜单也不行：同样不聚焦，而且模态把 `body` 设成 `pointer-events: none`，整页都点不动。
  - 在 `chat-styles.js` 里写 `.pc-add-menu[data-state="closed"]` 没有效果：它和 `settings-styles.js` 里的 `.pc-menu[data-state="closed"]` 优先级相同，后者加载更晚，会覆盖它。
- 规则：非模态 Radix 菜单关闭时不做退出动画（`.pc-menu.pc-add-menu[data-state="closed"]{animation:none}`，提高优先级才能盖过通用规则），让它关闭就卸载。Tooltip 包在菜单触发器外层（Radix 推荐的顺序），选中样式按 `aria-expanded` 写（KB-219）。验证时要在真实浏览器里快速连续操作：打开、Esc、点空白、再打开，再按加号关闭、立刻再打开。
- 回归验证：伙伴输入框的加号随后改为 Base UI Autocomplete 面板（与 `@` 共用），本包已没有 Radix 非模态菜单；以后再用 Radix 菜单时，按上面的快速连续操作在预览 Host 里目检。

## KB-239：插件给模型附任意文件：交给 DSH 的 `saveFile`，模型收到的是只读副本的路径

- 适用：伙伴聊天里图片以外的附件（`DshEngineHandle.stageFiles`）。DSH Web `0.1.5-rc.2` 实测；Desktop `0.2.2-rc.1` 的包里也有 `saveFile`。
- 事实：`attachments.saveFile({ data, name })` 原样保存任意字节，不做大小或类型准入，返回 `FileAttachmentRef`。把 `{ type: 'file', attachment }` 放进用户消息，dsh-llm 在请求前会把它换成一段文字：`[File "名字" (N bytes, sha256:…): verbatim read-only copy saved at "…路径…". Read that path with your file tools …]`。所以模型请求里没有 `file` 块，只有这段说明。`attachments.fileHostPath(ref)` 返回宿主上的实际路径。
- 规则：图片以外的文件不要自己拼路径文字，交给 DSH 的文件附件。伙伴自己的时间线只记 `{ id, name, bytes }`，字节存在伙伴目录的 `files/` 里，发送前再交给引擎。浏览器端拿不到文件的本机路径，没法照搬 Cindy 的路径引用。
- 回归验证：`check-partner-engine.mjs` 在真实 Web Host 上发一个 Markdown 文件，断言原生消息里有 `file` 块、`fileHostPath` 处的字节原样、模型请求里是上面那段只读副本说明；`partner-settings-client.mjs` 在 jsdom 中走一遍「添加文件、图片或视频…」→ 选一个 `.md` → 发送，核对伙伴目录里的字节与引擎收到的暂存文件。

## KB-240：Desktop 0.2.2 的启动注入要按 Peer 收集

- 适用：在 Desktop Host 上直接调用 `webServer.collectIndexInjections`（检查脚本、升级门禁）。Desktop `0.2.2-rc.1` 实测。
- 事实：`0.2.2-rc.1` 起签名是 `collectIndexInjections(peer)`，`webserver/index-inject` 事件以 `(table, peer)` 发出；`dsh-api-remote-access` 的订阅读取 `peer.principal`，不传 Peer 时 Host 以未捕获异常退出（`Cannot read properties of undefined (reading 'principal')`）。Desktop 自己传 `ctx.connection.browserPeer`。
- 规则：调用方一律传 `ctx.connection.browserPeer`；插件只订阅注入事件、不读 Peer 时不受影响（`dsh-theme` 即如此）。
- 回归验证：`upgrade-gate.mjs` 在 `0.2.2-rc.1` 上「接口契约与真实打开」通过；去掉传入的 Peer 即复现上述退出。可选队列补丁（切换手册第 10 步）没有 `0.2.2-rc.1` 的版本，因此已验证版本仍是 `0.2.1-rc.3`。

## KB-241：Codex app-server 的方法与字段以本机 Codex 生成的 schema 为准

- 适用：伙伴的 Codex 引擎（`packages/dsh-assistant/core/codex/`）。Codex CLI `0.166.0-alpha.6`（ChatGPT.app 内置）用 `codex app-server generate-json-schema --out <目录>` 生成的 schema 核对；只读 schema，不跑轮次、不花额度。
- 事实：
  - 登录状态只有 `account/read`：`{ account: null | {...}, requiresOpenaiAuth }`，`account` 为空且 `requiresOpenaiAuth` 不为 `false` 才算没登录。`model/list` 按 `cursor` 分页，`hidden` 的不列；它不证明额度可用。
  - 一轮的 Codex ID 只来自 `turn/start` 的应答（`turn.id`）；`turn/steer` 必须带 `expectedTurnId`；`thread/resume` 找不到线程时回 `-32600`，消息 `no rollout found for thread id <id>`（Cindy 只认这一句）。
  - 手动压缩是 `thread/compact/start { threadId }`，应答是空对象，不带轮次 ID；schema 说明手动 `/compact` 与 `/review` 一样是不能插话的一轮。压缩结果由 `contextCompaction` 类型的 item 表示，`thread/compacted { threadId, turnId }` 已标为弃用。
  - 每线程的设置写在 `thread/start`、`thread/resume` 的 `config` 里：技能是 `skills.config`（整份替换用户自己的条目），MCP 是 `mcp_servers.<名字>.{url, bearer_token_env_var, …}`。Cindy 的经验是已加载的线程再 `thread/resume` 不会换设置，要先 `thread/unsubscribe`（本项目照做，未在真实 Codex 上单独验证）。
- 规则：新增或修改 Codex 调用前先生成 schema 核对方法名与字段，不凭 Cindy 的旧版协议或记忆；schema 里有、真实行为没跑过的（压缩那一轮的通知顺序、MCP 默认审批是否弹确认）写进 Assistant「Codex 引擎」的冒烟清单，等人验证，不当作已验证。
- 回归验证：`check-partner-codex-client.mjs`、`check-partner-codex-engine.mjs`、`check-partner-codex-switch.mjs` 用 `scripts/codex-app-server-stub.mjs` 按上述形状回放；压缩一轮在 `turn/started` 才报出 ID，所以引擎在压缩等待期间把第一个开始的陌生轮次认作压缩本身，去掉这条认领后检查报「Codex 没有开始压缩」。

## KB-242：插件启动时查找本机程序，检查环境要显式关掉查找

- 适用：伙伴运行时启动就找用户自己的 Codex（`PATH` 与 `/Applications` 下的桌面应用）。
- 症状：本机装了 ChatGPT 桌面版时，任何挂载伙伴运行时的检查或预览都会接入用户自己的 Codex；只要读一次模型列表（设置检查、输入框的模型选择器挂载时就读）就会拉起真实的 app-server，用的是用户自己的登录。
- 规则：查找位置做成伙伴运行时的配置（`codex: { searchPath, appLocations, env }`），检查默认传「哪里都不找」（`scripts/partner-host.mjs` 的 `NO_CODEX`，直接挂载运行时的检查同样传它），Codex 相关检查与预览指向 `codex-app-server-stub.mjs`；真实 Codex 只在人按清单冒烟时用。接入引擎本身不起进程，进程在第一次用到时才启动。
- 回归验证：`check-partner-codex-switch.mjs` 在 Web Host 上先断言 Codex 缺失时一个假进程都没起，装上后读模型列表才起；结束后所有假进程已退出。

## KB-243：挂着引擎切换时，伙伴设置有两份路由，每个入口都要说清用哪一份

- 适用：伙伴的手动切换引擎（`core/engine/settings.js`、`core/engine/conductor.js`）。跨引擎改选只记意图：伙伴资料的主路由是下一条消息要去的路由（`nextRoute`），会话自己的路由（`routeFor`）仍是正在跑的那一份，两者引擎不同即挂着切换。
- 症状（P4 验收发现，已修）：DSH 伙伴用非默认工作方式，选一个 Codex 模型再选回 DSH 模型想取消，结果不弹确认就重建了 DSH 上下文、工作方式被改回默认：选回时按「下一条消息的路由」（Codex）取底，得出 DSH 的默认工作方式，协调器看到工作方式变了就重建。另一种：Codex 伙伴挂着切到 DSH 时，工作方式页按下一条消息的引擎（DSH）列出选项，写入却按会话正在跑的引擎（Codex）校验，必报「这种工作方式当前不可用」；辅助模型一行也按 Codex 判断可用性。
- 规则：选型号时以「目标引擎」取底：目标是会话正在跑的引擎，用会话自己的路由（Cindy 的同引擎 no-op，只换模型、清掉意图，工作方式和原生会话不动）；目标是挂着的意图的引擎，用意图的路由；都不是才用该引擎的默认。其余设置（工作方式、辅助模型、共享技能）一律按下一条消息的路由读写，与模型选择器同一个口径；挂着时改的工作方式只改意图，不重建。新增设置入口先回答「读哪一份、写哪一份」，读写不能落在不同的引擎上。
- 回归验证：`check-partner-codex-switch.mjs` 先把 DSH 伙伴设成非默认工作方式，改选 Codex 再选回，断言没有新的切换或重建行、原生会话不换、工作方式不变；挂着 Codex→DSH 时改工作方式成功且 Codex 会话不动，辅助模型是 DSH 的，切过去后按这个工作方式开会话。把选回的取底改回只看下一条消息的路由、把设置的引擎改回会话正在跑的那个、把默认辅助模型改回按会话引擎取，检查分别失败。

## KB-244：Base UI Autocomplete 的输入法组字不能拦截它的 onChange

- 适用：用 `@base-ui/react` 的 `Autocomplete.Input`（或 `Combobox.Input`）做受控输入框、并在自己的 `onChange` 里调用 `event.preventBaseUIHandler()` 的地方（Assistant 伙伴聊天输入框 `SuggestingInput`）。`@base-ui/react` 1.8 实测。
- 事实：Base UI 在 `compositionstart` 时把当前值记为组字值，渲染时输入框的值取「组字值 ?? 受控值」，组字中的每次 `input` 都靠它自己的 `onChange` 更新组字值。自己的 `onChange` 若一律 `preventBaseUIHandler()`，组字值停在组字开始前的文本，每次按键都把输入框改回去：中文输入法的候选框一出现就消失，什么也打不进去；英文直接输入不经过组字，不受影响。
- 规则：`event.nativeEvent.isComposing` 为真时照常更新自己的草稿，但不拦截 Base UI 的 handler；组字结束后再按原逻辑拦截。
- 回归验证：`check-partner-chat.mjs` 在输入框上派发 `compositionstart`、带 `isComposing` 的 `input` 与 `compositionend`，断言组字中的文本和上屏结果都留在输入框；去掉修复即在「the composing text stays in the field」失败。

## KB-245：Base UI 弹层按 Esc 关闭后，焦点归还要按打开方式传 `focusVisible`

- 适用：本包用 Base UI（`Combobox`、`Autocomplete`、`Popover` 等）做、由触发器打开的弹层，如伙伴输入框的模型面板（`composer-tools.js` 的 `ModelPicker`）。`@base-ui/react` 1.8、Chromium 实测。
- 现象：鼠标打开模型面板、按 Esc 关闭，焦点回到触发器时带着强调色焦点环。
- 根因：`focus-origin.js` 按「导致焦点移动的那次输入」记来源，Esc 是按键，归还焦点于是算键盘移动；Base UI 默认的归还也不区分打开方式。KB-198 的规则（鼠标打开的弹层归还时不点亮）因此在 Esc 关闭时失效。
- 2026-12-05 起插件不画焦点环（KB-213），本条只剩 Base UI 归还焦点不触发浏览器默认 `outline:auto` 的作用。
- 规则：触发器 `onPointerDown` 记为指针打开、`onKeyDown` 记为键盘打开；`Popup` 的 `finalFocus` 传函数，自己调用 `trigger.focus({ focusVisible: 键盘打开 })` 并返回 `false`，让 Base UI 不再移动焦点。
- 回归验证：隔离预览里鼠标打开面板后按 Esc，触发器的 `outlineStyle` 为 `none`；键盘打开再按 Esc 时焦点环照常出现。jsdom 里 Base UI 的 `Combobox.Trigger` 不响应派发的 `keydown` Enter（浏览器里是按钮原生把 Enter 转成 click），检查脚本用 `click()` 打开。

## KB-246：插件不能跳到 DSH 设置的某个分区

- 适用：插件界面想把用户带到 DSH 自己的设置页（如模型来源）。DSH 0.1.5-rc.2 运行时核对。
- 事实：`dsh-api-settings-controller` 只提供打开设置文档（`openSettingsDocument`）和 Agent 预设目录，没有打开设置界面某个分区的接口；插件能做的只有用 `settings.section` slot 往设置里加自己的分区（dsh-hub 的做法）。
- 规则：需要用户去 DSH 设置时，用文字写清在哪里改，不放假装能跳转的按钮（伙伴设置「引擎」页的 DSH 卡片）。宿主以后提供分区跳转接口时再加按钮。

## KB-247：只存在于前端的身份图片，模型看不到；伙伴要看的东西得是 Host 侧的真实文件

- 适用：伙伴「自己」的状态，即用户在界面上看得到、模型却要回答的东西，如头像、简介、当前模型（`core/engine/self-tools.js`）。DSH 0.1.5-rc.2、Codex app-server 核对。
- 现象：Eva 被问「能看到自己头像吗」时，查到头像字段为空，答「看不到」；Cindy 的伙伴能读出自己的头像并描述画面。
- 根因：默认伙伴的头像值是空串，界面看到空值才显示打包在 `client.js` 里的 data URL，图库头像当时也是界面现画的 SVG；Host 和伙伴目录里都没有这张图，模型的任何工具都碰不到。简介存在资料里却不进身份上下文，换模型的提示是 `notice` 行，交接时会被跳过，所以模型也不知道自己当前的模型。
- 规则：身份图片只保留一份纯数据真源（`core/partners/avatar-gallery.js`），界面和 Host 共用；模型要看时，Host 把当前那张写成伙伴目录里的真实文件，把绝对路径交给模型。伙伴工具的结果只有 JSON，看图交给引擎自带的工具：DSH 的 `read_image` 按路径读 PNG/JPEG/WebP/GIF（要求当前模型接受图片输入），Codex 用自己的 `view_image`。界面上显示、模型又可能被问到的设置，靠 `self_profile` 按需查，不逐轮塞进上下文。
- 回归验证：`partner-self-contracts.mjs` 断言 Eva 的头像文件与界面所画字节一致、图库头像的文件与界面所显示的字节一致、换头像后旧文件被清掉。2026-11-14 实测：DSH 伙伴用 `read_image`、Codex 伙伴用 `view_image` 都打开了自己的头像文件，描述与界面一致。

## KB-248：MOSS-Live 的补充和取消都是新委托，主动开口只能挂在委托上

- 适用：用 MOSS-Live（`moss-live-1.0`，客户端委托模式）做实时语音并把任务交给自己的执行器。2026-11-11 用 `scripts/probe-moss-live.mjs` 对真实服务核对了一轮，官方包 `@mossai/mosslive` 0.1.0 的报文校验器与之相符。
- 事实：
  - 模型先自己说一句承接语，再发 `session.delegation.created`；`session.thinking.append` 不播报，`session.commentary.append` 的进度和终态都会被改写成口语说出。客户端不需要自己做承接语、封口或播报调度。
  - 用户对进行中的任务追加补充、或口头说取消，服务端都是再发一条新的委托（目标形如「补充要求：……」「停止任务：……」），没有关联字段，实测没有出现 `session.delegation.cancelled`。
  - 没有「注入文字并让模型说出来」的入口：`conversation.item.create` 只接受 `function_call_output`，`response.create` 只接受 `call_ids`，不带委托的 `session.instructions.append` 会被确认但不播报。
  - 结果上限 2000 字符，超出返回 `content_too_long` 且连接保持；下行事件不带任何用量字段；关麦空闲 120 秒不断开，带 `session_id` 重连可续接会话记忆。
  - 被打断后模型知道说到哪里，用户说「接着说」会从断点后继续；前提是客户端按真实播放时长发 `playback.*` 回执。
- 规则：把每条委托当作一条独立的用户输入交给执行方，不要假设能从协议拿到「这是对上一条的补充」或「取消」的结构化信号；需要确定性的取消时注册一个控制工具。让模型开口的内容必须挂在一条进行中的委托上。是否委托由模型决定，不保证每次都触发。
- 未决：List Voices 返回的音色 `id` 传给 `change_voice` 被拒绝（`tts_voice_reference_invalid`），克隆音色能否用于实时对话尚无结论。
- 2026-12-28 更新（`moss-live-1.1`，只读过文档，没有用真实密钥核对）：`response.create` 可以带 `instructions` 或 `speech`，能主动开口，接通后的招呼用的就是它；文档写明 `change_voice` 收公开音色库的 `id`；有 `session.delegation.cancelled` 和 `session.delegation.cancel`；没有公开浏览器以外来源的跨域许可，`vora-ui://app` 的请求返回 403（实测），要由主进程转发。

## KB-249：Codex 生图受用户全局 features 开关控制，生图条目可能只给 savedPath 或 fileId

- 适用：伙伴在 Codex 引擎上生成图片（`core/codex/engine.js`、`translator.js`）。Codex CLI 0.167.0-alpha 的 app-server 协议核对。
- 现象：Eva 在 Codex 上被要求生成头像，只翻了 imagegen 的 SKILL.md，在工具列表里找不到生图工具，最后说「没有可用的图片生成工具」。
- 根因：用户的 `~/.codex/config.toml` 里有 `[features] image_generation = false`，所有线程都关掉了内置生图（`codex features list` 可查）；伙伴线程原本没有覆盖它。翻译层也没有移植 `imageGeneration` 条目，即使生成了，聊天里也看不到。
- 事实：线程配置的 `features.<名字>` 只作用于这一条线程（Cindy 也用这种方式关辅助线程的生图）。`ImageGenerationThreadItem` 必有 `id`、`status`；图片要么是 `result`（裸 Base64，也可能是 data URL 或网址），要么是 `fileId`（Codex 自己附件库里的标识），另外可能带 `savedPath`；失败时 `failure.type` 为 `usageLimitExceeded`。
- 规则：伙伴线程显式打开 `features.image_generation`；翻译层优先取内联字节，没有时读 `savedPath` 指向的本机文件；`fileId` 和网址不当作图片字节。图片由协调器存进伙伴自己的附件目录，不依赖 Codex 那份副本。
- 回归验证：`check-partner-codex-engine.mjs` 的生图一轮覆盖内联字节、只有文件、额度用尽、字节不是图片四种情况；线程配置断言带 `features.image_generation`。真实 Codex 账号能否在当前模型上生图要实测。

## KB-250：产品工具挂在 DSH Agent 上，伙伴换到 Codex 就全部消失；授权要改看「本轮输入」

- 适用：工作台、健身饮食、资讯等产品插件给 Eva 主任务的工具和技能（`assistantMain.provideCapabilities`、`core/engine/products.js`）。DSH 0.1.5-rc.2 与 Codex app-server 桩核对。
- 现象：Eva 换到 Codex 后说「操作不了工作台」；工具列表里只有伙伴工具，没有任何 `organizer_*`。
- 根因：产品插件监听 `agent/created`，用 `isMainAgent(agent)` 认出 Eva 的 DSH Agent 后直接往 `agent.ctx` 注册工具和技能，执行时再读 DSH 会话事件（`turn/start`、`user/message` 的 `source`）判断轮次和写入授权。Codex 上没有 DSH Agent，所以既拿不到工具，也没有可读的会话事件。
- 规则：产品只登记引擎无关的工具定义，不碰 DSH Agent。协调器只把产品工具装进 Eva 主任务的会话；引擎负责回答「这次调用属于哪一轮、本轮有哪些输入」（DSH 用 `dshTurn` 读会话事件，伙伴自己的输入全给、其他插件转述的按 `callTaskAuthority` 给出 `grants`，Codex 用协调器交给它的输入），产品只按 `grants` 和输入原文决定写入。技能以包内目录登记，DSH 进伙伴技能层，Codex 进线程的 `skills.config`。
- 事实：DSH `tools.register` 返回注销函数，可以在活 Agent 上整组换掉工具；`tools.schemas(agent)` 是这个 Agent 实际可见的全部工具。Codex 的 MCP 工具在线程载入时列出，本项目在工具变化后的下一轮前重新载入线程；真实 Codex 是否响应 `tools/list_changed` 未核对。
- 回归验证：`check-partner-main.mjs`（真实 Web Host：工作台工具只在 Eva 的 Agent 上、轮次外与别的 Agent 调用被拒、晚到的产品就地挂上和撤下）、`check-partner-codex-mcp.mjs`（Codex 上产品工具只给 Eva、拿到本轮输入、登记后下一轮重新载入线程、撤回即消失）、`check-call-task-controls.mjs`（语音任务经 `dshTurn` 与 `callTaskAuthority` 写进工作台）、`partner-settings-contracts.mjs`（`partners/tools` 按来源列出）。

## KB-251：Codex 上的伙伴线程会加载用户自己的 Codex 配置；卸载 Codex 与 DSH 插件各有残留

- 适用：伙伴用 Codex 引擎时能看到什么，以及卸载用户级插件。2026-11-12 从 Eva 的 Codex rollout 与本机卸载 OpenViking 的过程核对。
- 事实：伙伴线程用用户默认的 `CODEX_HOME`，线程里会出现用户在 `~/.codex/config.toml` 配置的插件、MCP 工具和 hook 注入（当时 Eva 的线程里有 `mcp__openviking_memory__*` 和 `<openviking-context>` 记忆摘要）。DSH 引擎只去掉 `agent-instructions`，Codex 引擎目前不按伙伴屏蔽用户的 Codex 配置。
- 规则：判断伙伴在 Codex 上「能看到什么」时，把用户的 Codex 配置算进去。引擎页的「沿用我的 Codex 配置」默认关：线程配置写 `features.hooks/apps/plugins/remote_plugin/tool_suggest/memories` 与 `memories.use_memories/generate_memories` 为 false，并把 `config/read` 读到的每个 MCP 名写成 `mcp_servers.<名>.enabled = false`（名里有点号等字符时加引号），伙伴自己的 `hieva_partner` 不动；Codex 0.169 用 `codex -c … features list` 核对过这些键都被接受（`plugin_hooks` 已是 removed，不写）。用户全局 `~/.codex/AGENTS.md` 没有线程级开关，只有换 `CODEX_HOME` 才能隔开，那会丢登录，所以不做。回归：`check-partner-codex-engine.mjs`、`check-partner-codex-switch.mjs`。
- 卸载 Codex 插件：用 `codex plugin remove <插件>@<市场>` 和 `codex plugin marketplace remove <市场>`；它们不清 `config.toml` 里该插件的 `[hooks.state."<插件>@<市场>:…"]` 信任记录，也会留下 `~/.codex/plugins/cache/<市场>`，需要另外删。
- 卸载 DSH 插件：`dsh plugin --profile <名字> remove` 只改 Profile 的依赖与 bundle，不删 `node_modules` 里指向 Profile 之外的软链；装在运行时目录里的包要另外从运行时的 `package.json`、锁文件与 `node_modules/.package-lock.json` 中去掉。
- 2026-11-12 OpenViking 已从本项目与本机移除：伙伴引擎的 OpenViking 屏蔽与转述输入、`check-partner-openviking.mjs`、升级运行时依赖都已删除。

## KB-252：Desktop 0.2 的 DSH 在每一步开始前定下模型，`agent/request` 不能再换

- 适用：伙伴的 DSH 引擎换型号或思考档位（`dsh/partner-engine.js` 的 `syncModel`）。Desktop 0.2.2-rc.1 与 Web 0.1.5-rc.2 核对。
- 现象：在 Desktop 上给 DSH 伙伴换了型号（设置里换，或伙伴用 `self_profile_update` 换），这一轮和之后每一轮都报 `agent/request proposed "<新>" after step preparation fixed "<旧>"; use agent.model.select() before step preparation`。Web 上的检查全部通过。
- 根因：0.2 的 `dsh-agent-loop` 把型号记成会话里的 `model/selection` 事件，每一步开始时（`preStep`）读 `agent.model.current()` 定下来，`prepareRequest` 只许 `agent/request` 改其他参数，provider、model 或档位与定下的不同就抛错。伙伴引擎原来在 `agent/request` 里按当前路由改写型号，这在 0.1.5 是唯一的做法。恢复已有会话时 0.2 也读会话里记下的选择，`agentOptions` 只在没有记录时生效。
- 规则：有 `agent.model.select` 时，在路由变化时（协调器 `changeRoute` 经句柄的 `routeChanged`）、每轮 `followup`/`steer` 之前和 `/compact` 之前调 `select()`，档位没选就不带，由型号用自己的默认；没有这个接口的 DSH 才挂 `agent/request` 改写。一轮中途换的型号从下一步起生效。
- 回归验证：`check-desktop-model-switch.mjs`（升级门禁第 4 步，跑在应用自带的 DSH 上）：两轮之间换型号由新型号回答下一轮，工具在一轮中途换型号后下一步就用新型号，没选的档位不带给模型，全程没有失败的轮次；撤掉 `syncModel` 时它报出上面那条错误。Web 上由 `check-partner-settings.mjs` 的「the chosen model answering the next turn」覆盖 `agent/request` 那条路。`npm run check` 只跑 Web 0.1.5，Desktop 才有的行为要进门禁。

## KB-253：头像超过 2 MB 时交给 DSH 附件存储缩小，不要拒绝

- 适用：伙伴头像的上传（设置页、`self_profile_update` 的 `latest-image` 与本机路径），`core/engine/settings.js` 的 `avatarImage`、`dsh/partner-runtime.js` 的 `fitAvatar`。
- 现象：Codex 生成的头像图常常超过 2 MB，`latest-image` 被拒，伙伴只好自己先压缩再用路径设置。
- 规则：头像来源上限与聊天图片相同（10 MB）；超过 2 MB 的图由 Host 用 DSH 附件服务 `saveImage` 存入、`readImageRequest` 取出重新编码的版本作头像，与发给模型的图片同一套编码（sharp）。两条 DSH 线的目标形状不同：Web 0.1.5 要 `{ maxPixels, maxBytes }`（像素预算），Desktop 0.2.2 要 `{ width, height, maxBytes }`（长边放进这个框），只给一种时另一条线报 `Image request width must be a positive integer.`；两边都只校验自己的字段，所以目标同时带上（`dsh/image-fit.js`）。附件服务不在时超过 2 MB 的图拒绝；附件存储拒收的字节报「不能用作头像」，头像不变。发给 Codex 的大图（B-003）走同一套，长边 1568。
- 回归验证：`check-partner-avatar-fit.mjs`（真实 Web Host）：设置页上传和伙伴从对话里取的大图都存成不超过 1 MB、一百万像素以内、比例不变的真实头像，超过 10 MB 与不是图片的字节被拒且头像不变，发给 Codex 的大图在像素预算内；`check-desktop-image-fit.mjs`（升级门禁第 5 步，应用自带的 DSH）：头像长边不超过 1024、Codex 用图长边 1568，只给像素预算时报上面那条错误；`partner-self-contracts.mjs` 断言没有缩图能力时仍按 2 MB 拒绝。2026-11-17 Desktop 复测时发现 Web 检查通过而 Desktop 全部失败，Desktop 才有的接口差异要进门禁。

## KB-254：Codex 压缩后按线程设置重建身份，之后补送的身份会丢

- 适用：伙伴在 Codex 上的身份与说明（`core/codex/engine.js` 的 `deliverInstructions`、`compacted`）。Codex app-server 0.16x 与 Cindy 源码核对。
- 事实：开对话（`thread/start`）或恢复（`thread/resume`）时给的 `developerInstructions` 是线程设置；Codex 压缩上下文（自动或 `thread/compact/start`）后，从线程设置重建开发者上下文，所以那份身份会自己回来。之后用 `thread/inject_items` 补送的新身份只是历史里的一条消息，压缩后被摘要代替。Cindy 在恢复线程时遇到 `compacted` 记录也视为需要重送。
- 规则：句柄记下线程设置里的那份说明；收到压缩（`thread/compacted` 或 `contextCompaction` 条目）就把「已送达」退回它，下一轮开头若当前身份不同就再补送一次。不必在压缩后无条件重送整份身份，那会和 Codex 重建的那份重复。
- 回归验证：`check-partner-codex-engine.mjs`：改了身份后补送一次，一轮里 Codex 自动压缩后下一轮再补送一次且只一次；撤掉 `compacted` 的处理时断言失败。

## KB-255：语音委托按「这一轮收下了哪些输入」结算，并且一律排队

- 适用：`assistantVoice` 把 MOSS-Live 的委托交给 Eva（`packages/dsh-assistant/core/engine/voice-port.js`），以及任何要等「某条输入对应的那一轮」结果的调用方。
- 事实：协调器发出输入时，用户行在投递事务里写库，引擎的事件可能先于这条用户行的 `message` 事件到达，所以按事件流里「看到用户行之后的下一个 `turn-end`」配对会错位。MOSS 对补充要求与口头取消都发一条新委托，两条委托之间没有关联字段（KB-248）；真实服务发来的委托里没有 `timeout_ms`。
- 失败方案：Eva 正在工作时把新委托引导（steer）进运行中的一轮、只让最新一件播报。两件不相干的事会并成一轮，结论只答了后一件时前一件就没人说了。
- 规则：委托一律排队，每件各占一轮；订阅 Eva 的事件，收到 `turn-end` 时从上一次结算到的 `seq` 起读时间线，凡是这段里出现的语音用户行都属于这一轮，最后一条有文字的回复是结果。取消做成 Call 的 `cancel_task` 工具，以 `cancel` 中止；通话结束（`closed`）和超时（`timeout`，服务不给时限，由 Call 自定）只停止等待，不打断 Eva。
- 回归验证：`check-voice-port.mjs`（第二件事排队并各自结算、排在打字一轮后面的任务取自己那一轮的回复、取消撤回与停止、通话结束 Eva 继续）；`check-call-moss.mjs`（中途进度、超时收尾、中止原因）。

## KB-256：语音委托的取消要覆盖「还在路上」的任务，通话前缀要封顶

- 适用：`assistantVoice` 的取消与通话记录前缀（`core/engine/voice-port.js`、`voice-call.js`、协调器 `steer` / `interrupt`）。
- 根因一：中止监听挂在 `await conductor.send()` 之后。引擎冷启动时这次等待有几秒，期间到达的取消已经触发过，之后再挂的监听永远不响：语音模型被告知已取消，Eva 照做并把结果播报出来。规则：等待之后先看 `signal.aborted`，已中止就直接走撤回，否则再挂监听。
- 根因二：取消正在跑的任务复用了聊天「停止」的 `interrupt`，它会挂起整个队列，排在后面的输入不再发出，语音侧等满时限后说「结果会留在聊天里」，实际卡在队列。规则：撤回单个任务用 `holdQueue: false`，只停这一轮。
- 根因三：通话前缀取「上一条用户行之后的全部通话记录」且没有上限，只闲聊不交任务的通话会一直累积（实测 40 通后前缀 36 万字）；插话（steer）先写用户行再读前缀，读到的永远是空，这段通话之后也不会再被读到。规则：前缀只取最新 20 段里放得进 6000 字的最新几句并标时间；任何写用户行的路径都先读前缀再写行。
- 回归验证：`check-voice-port.mjs`（途中取消、取消后排队的输入照常发出、插话带前缀、30 通闲聊后的前缀长度与单句截断）；`check-call-moss.mjs`（已写入的一句被打断后不重复记录、没有帧的线路不留日志文件）。

## KB-257：桌面悬浮窗不是 key 窗口，悬停要由原生上报再桥接成指针事件

- 适用：`packages/dsh-call/companion`（原生面板加 WKWebView）里任何依赖悬停或要画在人物之外的界面。
- 事实：面板 `canBecomeKey` 为 false（不抢用户正在用的应用的键盘），WebKit 因此不产生 `:hover`，也不派发悬停用的指针事件；点击在命中区内正常到达。面板隐藏（`orderOut`）时页面里的 CSS 动画不推进，等 `animationend` 才卸载的组件（Radix Presence）会一直挂着，所以验证关闭动画必须让窗口可见。
- 失败方案：用 `[title]::after` 伪元素画提示、把气泡钉在固定像素位置。窗口只有人物那么大且 `overflow:hidden`，靠边的提示和气泡必然被裁；人物放大后气泡压在脸上。
- 菜单：要把菜单挂在按钮以外的元素上（整个胶囊，左右两侧才对称），用 `radix-ui/internal` 的 `Menu`（有独立的 `Anchor`），不用 `DropdownMenu`（锚点只能是触发按钮）。`Menu.Sub` 只有受控形态，不自己保存开合状态，漏了它二级菜单悬停不展开；`Menu.Portal` 通过 ref 等关闭动画，自己包的内容组件必须 `forwardRef`。面板不是 key 窗口，点到别的应用页面收不到任何事件，由原生的全局鼠标监听调用 `DSHCompanion.dismiss()` 收起菜单。
- 模态对话框里的非模态菜单：沉浸界面是 Radix Dialog，它的焦点陷阱会把焦点从 Portal 到 `body` 的非模态 `Menu` 上收回，菜单随即因「焦点在外」自行关闭，表现为点了「更多」没有反应。菜单的 Portal 要指定到对话框内部的元素。跨 esbuild 入口各自打包的同一个 React Context 不是同一个实例，这类容器要用属性传给对方渲染的组件，不能指望 Context 穿过去。
- 规则：窗口比人物大，留白透明并点击穿透，浮层画在留白里；原生每帧上报指针，页面在 `bridgeHover` 里对指针下的元素派发 `pointerover` / `pointerout` / `pointermove`（`pointerType: 'mouse'`），Radix 的 Tooltip 等组件即可照常工作；样式上的悬停仍用 `data-pointer-hover`。窗口伸出屏幕的部分作为 `collisionPadding` 交给定位组件。
- 回归验证：`check-call-companion.mjs` / `check-dsh-call-controls.mjs` 的源码断言；实机用隔离模式（`DSH_COMPANION_TEST_PASSIVE=1`）启动内置二进制，发 `snapshot` 后用 `test` 消息执行脚本量 `.dsh-message-bubble`、`.dsh-call-tip` 的位置并截图。jsdom 里渲染气泡要补 `ResizeObserver` 和 `getComputedStyle`。

## KB-258：官方外观偏好的默认值不能改，只能给「从没选过」的用户写一次

- 适用：dsh-theme 的默认暗色（`packages/dsh-theme/dsh/index.js` 的 `applyDarkDefault`），以及任何想改官方设置默认值的插件。官方 `dsh-client-ui-theme`、`dsh-settings` 源码核对，DSH Web 0.1.5-rc.2 实测。
- 事实：主题偏好在官方 `ui-theme` 设置段，schema 默认 `system`，插件改不了别人注册的默认值或 `base` 层。`settings.get()` 返回合并后的值，分不出「没选过」和「选了跟随系统」；`settings.describe()` 的 `user` 字段是用户文档里的原始段，字段在不在才是「选没选过」。主题 Host 启动时官方段可能还没注册，`describe()` 里就没有这一项。
- 规则：用 `describe()` 找 `ui-theme`，用户层没有 `preference` 时带着读到的 `revision` 调 `update('ui-theme', { preference: 'dark' }, revision)`，并发写入会因 revision 过期被拒而不是覆盖。拿到设置服务时和每次渲染页面时各试一次，官方段未注册就等下次；写过或已选过之后不再碰。
- 回归验证：`check-theme.mjs` 覆盖写入、已选（含 system）、其他字段不算选择、未注册、不可写、冲突各分支；隔离 Web Host（`preview-theme.mjs`，系统为浅色）首次打开即为暗色，设置页「外观」选中「深色」，切到浅色后不再被改回。

## KB-259：数字设置字段不能靠 Hub 假定范围，插件与设置页读同一份声明

- 适用：Hub 设置页与所有在 `configSchema` 里声明 `number` 字段的插件；2026-12-05 资讯插件复现。
- 症状：资讯插件的「处理并发」「模型每分钟请求上限」默认值 2、300 一展开就标红「取值范围 1000–600000」，改不了也存不进去。
- 根因：Hub 宿主与 Client 对未声明 `min`/`max` 的数字字段统一假定 1000–600000（毫秒超时的范围）；资讯插件只在运行时 `config.js` 里写了各自的范围，清单没有声明，两处各写一份。
- 规则：数字字段一律在清单里声明 `min`、`max`，Hub 不假定范围、宿主拒绝未声明的字段；插件运行时从自己的清单读默认值和范围（资讯 `config.js` 的做法），不再另写一份表。`check-hub` 遍历所有包，要求每个数字字段声明范围且默认值落在其中。
- 验证：`check-hub` 覆盖未声明范围被拒和全包扫描；`check:news` 通过；浏览器里资讯卡片的「运行」分组不再报错。

## KB-260：模拟「别处已改、本屏未刷新」的检查要先挡住 `changes/version` 轮询

- 适用：用 `assistantAppsFixture` 挂载、经 `assistantApps.watchChanges` 每秒轮询 `changes/version` 的产品客户端检查；2026-12-06 在 `check-workbench-client` 复现。
- 症状：「过期的设置写入被拒」偶发失败（期望 `cycleWeeks` 为 2，实际 3），机器空闲时几十次都不出现，全量检查负载高时约三次一次。
- 根因：检查先在外部写入，再在界面上操作。轮询若正好落在两步之间，界面先载入最新版本，之后的写入带的是新版本号，不再过期。在两步之间人为等 1.1 秒，旧写法必定失败。
- 规则：这类步骤先 `gate('changes/version')` 并 `settle()`，等手头的刷新跑完，再做外部写入和界面操作，断言前放行（`check-workbench-client` 的 `unseenElsewhere`）。不要靠「两步之间来不及轮询」。
- 验证：两步之间插入 1.1 秒延迟时，新写法仍然通过；连续 20 次通过。

## KB-261：换掉侧栏品牌不用卸官方包，用更低的 `priority` 盖住单占位槽位

- 适用：DSH Web 0.1.5-rc.2 的 `dsh-client-ui-sidebar`、会话首屏与 `dsh-client-ui-brand-official`；落在 dsh-theme 的品牌位和 dsh-vora 的账户入口上。源码核对，2026-12-06 隔离 Web Host 实测。
- 契约：侧栏声明的子槽位中，`sidebar.brand.mark`、`sidebar.brand.name`、`sidebar.settings` 和 `sidebar.workspaces` 是 `single`；`sidebar.panellist` 和 `sidebar.footer.action` 是 `list`，按 `order` 升序排列。`single` 槽位上同一 `priority`（默认 0）重复注册会直接抛错（`already has a registration at priority 0`）；不同 priority 可以并存，**数值最小的那个渲染**，其余被遮住，撤掉之后自动恢复。官方品牌包只在 `official` 构建档里注册，用的是 priority 0；没有注册者时侧栏显示鱼形标志和「本地构建」字样。
- 规则：主题按官方的写法嵌套 `ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.inject('sidebar.brand.name', ...))`，以 `priority: -1` 注册。这样在 official 档里盖住官方注册，在其他构建档里盖住回退内容，两种情况都只显示 Vora。宽栏和 56px 窄栏都由 `sidebar.brand.mark` 渲染，窄栏传入的 `size` 同为 24。用户入口注册在 `sidebar.footer.action`（列表，`order` 取负值排在前面），显示在「设置」上方；若用 priority -1 占 `sidebar.settings`，官方的设置对话框会一起被遮掉。
- 首屏：会话首屏的动画鱼在 `conversation.hero.brand.mark`（单占位，渲染时传入 `size: 34` 和 `className`），同样以 priority -1 替换。首屏标题「探索未至之境」和「预览版」徽标不在这个槽位里。
- 未覆盖：Desktop 0.2.1-rc.3 的槽位声明没有复核。
- 回归验证：隔离 Web Host 加载 dsh-theme 和 dsh-vora 后，宽栏、窄栏和首屏都显示 Vora 标志，账户行排在设置上方，控制台无报错；`scripts/check-theme.mjs` 会断言这三处注册，并在停用时全部撤掉。

## KB-262：登录门槛用 body 级遮罩加捕获阶段拦截，不能写 `#root.inert`

- 适用：Vora 连接包「未登录只显示登录页」的门槛；DSH Web 0.1.5-rc.2。2026-12-06 隔离 Web Host 实测。
- 事实：`webserver/index-inject` 注入的 html、style 和内联 script 是 Web 的真正首帧（实测页面加载第 43ms 遮罩已在），内联脚本可以同步读取本地状态，决定是否立即移除遮罩。Client 插件声明 `immediately: true` 后在外壳挂载时接管遮罩。官方的「内测声明」和「添加 API Key」引导框是 `createPortal` 到 `body` 的模态框，打开时记下 `#root.inert` 的原值并设为 true，关闭时恢复成记下的值；两个框会同时挂载。
- 失败方案：遮罩给 `body` 的其他子节点（包括 `#root`）设置 `inert`。引导框在遮罩期间挂载，记下的「原值」就是遮罩写上的 true，关闭时又把 true 还原回去；登录后对话框都没了，`#root` 却仍是 inert，整个界面无法操作。只靠 inert 也拦不住 Tab：焦点会落到引导框 Portal 的 body 级空容器上。
- 规则：遮罩是 `body` 下的 fixed 全屏节点（`role="dialog"`、`aria-modal`，z-index 高于外壳的所有层），由它盖住鼠标；键盘和焦点靠 `window` 上**捕获阶段**的 `keydown`/`keyup`/`focusin` 监听拦截：目标不在遮罩内的事件一律 `stopImmediatePropagation`，并把焦点拉回遮罩。遮罩里没有文本输入框时，遮罩内的 Tab 也要 `preventDefault`：遮罩 Portal 是 body 的最后一个节点，Tab 会把焦点带出页面、交给浏览器自己的界面，之后 `document.hasFocus()` 为 false，也不会再触发 `focusin`。遮罩期间不写任何节点的 `inert`。退出登录时在活着的外壳上重新挂遮罩即可，无需刷新页面。
- 后续要处理：两个官方引导框已由 dsh-vora 替换（KB-263）。Desktop 首帧先显示官方 Loading 页，约 1 秒后才拿到注入行（KB-144），门槛在 Desktop 上还没实测。遮罩只挡界面；2026-12-07 起允许暂不登录，需要 Vora 账号的能力由 Host 侧以令牌状态判断，不能依赖界面遮挡。
- 回归验证：未登录时连按 8 次 Tab，焦点始终留在遮罩内的按钮上，`document.hasFocus()` 保持 true；合成的 `Meta+N` 到不了 document；外壳上的点击都落在遮罩上。登录、关掉两个引导框之后，`#root.inert` 为 false，界面可以操作；退出后能立即重新挡住，再登录后恢复。

- 补充（2026-12-07，访客模式下可关闭的登录提示）：拦截监听在 `window` 捕获阶段，任何晚注册的 Esc 监听都排在它后面。点舞台空白处后焦点留在 `<body>`，事件目标在舞台外，按键被拦截监听吞掉，Esc 关不掉舞台。可关闭时由拦截监听自己先认出 Esc 再处理，不另挂监听。Desktop 实测：点空白处后按 Esc 能关闭。用后台按键工具验证无效（它送不出真实 keydown，连 Radix 菜单也关不掉），要在前台按真实按键。

## KB-263：替换官方首次运行引导框，用同 id、更低 priority 盖住 `settings.onboarding` 步骤

- 适用：DSH Web 0.1.5-rc.2 的 `dsh-client-ui-settings-general`（引导外壳）和 `dsh-client-ui-settings-models`（两个步骤），落在 dsh-vora 上。源码核对，2026-12-06 隔离 Web Host 实测。
- 契约：`settings.onboarding` 是 `list` 槽位。外壳只在当前会话为空白（新会话首屏）时，按 `order` 升序每次挂载一个未完成的步骤；注册方收到 `complete()` 和 `openSection(id)`，离开空白会话时完成记录清零，回到首屏会重新走一遍。官方注册了两步：`welcome-notice`（order -100，DeepSeek 内测声明，确认版本写入 `ui-onboarding.welcomeNoticeVersion`）和 `deepseek-official`（order 0，没有任何可用模型时弹出的「添加 API Key」模态框，会把 `#root` 设为 inert）。列表槽位允许同一 id 以不同 priority 并存：注册表按 priority 升序排列，渲染时每个 id 只取第一个，所以以 priority -1 注册同 id 就能盖住官方步骤，不用卸官方包。外壳的步骤清单来自未去重的 `slots.entries()`，重复 id 只会让 `find` 先命中同一个 id，行为不变。设置页里模型分区的 id 是 `models`。
- 规则：替换步骤要和官方步骤在同一时刻注册，不能先等服务注入；晚注册的话，官方模态框会先挂上去。需要的远程服务通过 `ctx.inject([...])` 晚一点接上，接上之前步骤停在加载中，不渲染也不完成。「有没有可用模型」沿用模型页的判断：`llm.listProviders` 加 `llm.listConfigurableProviders`，再结合设置镜像（`settingsScope.describe()`）和 `credentials.describe`。路由已注册，并且 profile 的 `apiKeyEnv` 指向的密钥已存，才算可用；不指名密钥的 profile、以及注册了但没声明的路由，也算可用。读不出来时什么都不提示。监听 `llm/adapters-updated`、`credentials/reference-updated`、`settings/document-updated` 和 `connection/reset` 后重读。
- 首屏位置：新会话首屏里输入框下面没有槽位（`conversation.input.dock` 在输入框上方，而且要有会话）。2026-12-09 起不再用卡片：步骤只做空替换（立即 `complete()`），没有模型时的三种接入方式和推荐任务改由 `conversation.hero.options` 的组件 portal 到输入栏下方，定位要点见 KB-286。
- 回归验证：隔离 Web Host 上，登录后两个官方框都不出现，`#root.inert` 为 false。卡片出现在输入框下面，与输入卡片同宽（x 481、宽 820）。「填写 API Key」打开设置里的模型页；保存测试密钥后卡片自动消失，删掉密钥后重新出现；关闭后刷新也不再出现，深色和浅色都正常。`scripts/check-vora.mjs` 覆盖判断规则、加载竞争和注册顺序。

## KB-264：侧栏产品导航的「更多」菜单与拖动排序，三处容易踩的坑

- 适用：dsh-assistant 的产品导航（`dsh/ui/app-nav.js`），以及任何在 DSH 官方 `primitives.Tooltip` 里放 Radix 菜单触发器、或在 Client 里打包 motion 的插件。2026-12-06 隔离 Web Host（0.1.5-rc.2）实测。
- Tooltip 套在触发器外面：`DropdownMenu.Trigger asChild` 的子元素如果是官方 `Tooltip`，Radix 的事件和 ref 落在 Tooltip 上，到不了按钮，点了不开菜单。顺序必须是 `Tooltip(Trigger(button))`；菜单打开时给 Tooltip 传 `disabled`，免得提示盖住菜单。
- 拖动排序：motion 的 `Reorder` 只在 pointermove 连续推进时换位。Claude in Chrome 的 `left_click_drag` 一步跳到终点，不会换位，不能据此判断拖动坏了；验收时用分步派发的 PointerEvent（每帧移动几个像素）或真人拖动。
- `scripts/check-assistant.mjs` 的假 React 渲染器：它把每个函数组件直接当函数调用，Radix 的复合组件拿不到自己的 context 会抛「must be used within」。Radix 打包后没有 `displayName`，只有用 `__name` 写上的函数名，所以按函数名（`DropdownMenu*`、`Checkbox*`）把它们当成不透明节点，只渲染子元素。motion 在加载时就要 `queueMicrotask` 和 `React.Component`，沙箱和假 React 里都要提供。
- 回归验证：宽栏产品行、「更多」菜单从右侧弹出、自定义里取消勾选和拖动排序后保存、刷新后保持、窄栏「更多」能打开，深色和浅色都看过；`navigation.json` 只写与默认不同的部分，恢复默认后写回空的 `order` 和 `placement`。`check-assistant.mjs` 覆盖摆放规则、只存差异和 v2 文件校验。

## KB-265：入口舞台渲染出错会被宿主静默卸掉，门槛随之失效

- 适用：挂在 `shell.overlay` 槽位上的任何组件，尤其是 Vora 连接包的入口舞台（登录门槛）；DSH Web 0.1.5-rc.2。2026-12-07 隔离 Web Host 实测。
- 事实：槽位条目渲染时抛错，宿主只在控制台打一行 `slot entry crashed in 'shell.overlay'`，然后把这个条目整个卸掉，页面不报错也不刷新。对登录门槛来说，这意味着失败即放行：舞台消失，未登录的用户直接看到能操作的外壳。
- 实际踩到的原因：把带 hook 的子组件当普通函数调用（`LoginView({ store, state })`），面板从「正在连接」换成登录面板时 hook 数量变了，React 报 #310。子组件一律用 `h(LoginView, props)` 渲染。
- 规则：门槛类组件的渲染路径保持最简单，任何分支都要在浏览器里真实走一遍（启动、登录失败、退出后重新挡回）。纯 Node 检查不渲染 React，抓不到这类问题。2026-12-07 起允许暂不登录，舞台被卸掉的结果等同于访客；需要 Vora 账号的能力仍要由 Host 侧没有令牌就调不通、服务端拒绝来保证，不能靠界面遮挡。
- 首帧与实时舞台共用一份结构和 CSS（`dsh/stage.js`），交接才不会跳。验证方法：在页面里开一个同源全屏 iframe 加载 `/`，每帧记录面板、标志和标题的 `getBoundingClientRect`，首帧（`#vora-gate-boot`）和实时舞台的数值应完全相同。这个方法也能拿到刷新后头一秒的逐帧时序，Claude in Chrome 的截图赶不上。
- 回归验证：`scripts/check-vora.mjs` 断言首帧的类名都由实时舞台渲染、两边用同一份 CSS；浏览器里逐帧量过交接无位移，退出、登录、刷新三条路径都走过。

## KB-266：侧栏底部账户位是 `settings.launcher` 单占位，换掉它不影响模型页的 DeepSeek 登录

- 适用：DSH Desktop 0.2.2-rc.5 与 Web 0.1.5-rc.2 的 `dsh-client-ui-settings-general`（`SettingsRoot`）和 `dsh-client-ui-settings-account`；落在 dsh-vora 的账户入口上。源码核对，2026-12-07。
- 契约：`SettingsRoot` 渲染 `settings.launcher`（`single`，root 作用域），没有注册方时退回一个普通「设置」按钮。传给入口的 props 是 `{ wide, settingsOpen, openSettings(sectionId?), settingsShortcut?: { keys, aria }, openOnboarding(id) }`；`settingsOpen` 由 false 变 true 代表进入一次设置，关闭设置后焦点回到入口。DeepSeek 的账户菜单（设置、意见反馈、退出或登录）就是 settings-account 在拿到 `account/watch` 远程权限后，以默认 priority 0 注册在这里的组件。
- 规则：自己的账户入口以 `priority: -1` 注册到 `settings.launcher`，不要再往 `sidebar.footer.action` 里塞一行，否则 DeepSeek 菜单和自己的入口会上下叠两行。宽窄栏的形态由 `wide` 决定，入口自己管内边距；「设置」调用 `openSettings()`，快捷键文字用 `settingsShortcut.keys`。
- 代价：DeepSeek 菜单顺带挂着「DeepSeek 登录已过期」「模型需要登录」两个 Toast 和登录对话框（`account.loginVisible`），换掉菜单后它们都不再出现。DeepSeek 的登录本身还在：模型页的 `settings.models.sign-in`（AccountOnboarding）和设置里的 `account` 分区不受影响。
- 回归验证：`scripts/check-vora.mjs` 断言入口注册在 `settings.launcher`、不再用 `sidebar.footer.action`。2026-12-07 Desktop 0.2.2-rc.5 实测：已登录与访客两种胶囊、菜单（设置带 ⌘, 键帽）、「设置」打开设置页，深色与浅色都看过。macOS Desktop 收起侧栏会把整列隐藏，窄栏形态只在 Web 上出现，Desktop 上没有窄栏可看。
- 补充（2026-12-08）：官方 `primitives.Tooltip` 不带 `portal: true` 时把气泡渲染在触发器旁边，作为父元素的子节点。父元素给子节点写了定位（账户胶囊的 `.vora-account > :not(...) {position: relative}`），气泡就丢了固定定位，跑到窗口外面（实测 `top: 783px` 再相对父元素偏移），看起来像没有提示。胶囊、网格这类会给子节点写样式的容器里，Tooltip 一律加 `portal: true`；它默认也不是向上弹，要按 U-029 写 `side: 'top'`。胶囊里的弹出面板用 `Popover.Anchor` 的 `virtualRef` 锚在整枚胶囊上，不锚在小按钮上，否则面板会压住胶囊上沿。

## KB-267：接管侧栏顶部的「新会话」和全局面板列表，不改官方包

- 适用：DSH Desktop 0.2.2-rc.5 的 `dsh-client-ui-sidebar`；落在 dsh-assistant 的侧栏导航上（「新对话」行、面板与产品合成一个列表、一个「更多」）。源码核对，2026-12-07。
- 契约：
  - 「新会话」按钮只在 `useRemoteAccess('session/create')` 允许时渲染，外面包着 `hoc` 槽位 `sidebar.session.action`。HOC 层按 `order` 升序排，order 最小的在最外层（reduceRight 组合）；某一层返回 `null`，整个座位就空了。`deepseek-chat-import` 也往这里加了一层。
  - 全局面板列表是紧跟在区域容器前的 `nav`，区域容器里有 `[data-slot="sidebar.workspaces"]` 锚点。面板来自 `sidebar.panellist` 列表槽位，每项 options 是 `{ id, order, label: () => string }`，组件是接收 `{ size, active }` 的图标；`layout.selectPanel(id)` 打开面板，`layout.panelInfo.getSnapshot().activePanelId` 是当前面板。官方「更多」由 `sidebar.panellist.actions` 提供（未固定的面板、浏览更多插件、创建你的插件）。
- 规则：
  - 用 order 很小（-1000）的最外层注册一个返回 `null` 的组件，盖掉官方按钮和别的插件包的层；这个组件挂载本身就说明此页允许新建会话，由它把 `uiWorkspace.startSession` 交给自己的「新对话」行，卸载时收回。不要自己判断权限，也不要在没有这个 HOC 的旧宿主上无条件显示「新对话」。
  - 官方面板列表用锚点选择器隐藏：`nav:has(+ * [data-slot="sidebar.workspaces"])`；空出来的「新会话」行用 `:has(> [data-slot="sidebar.session.action"]:empty)` 收起。面板条目从 `slots.entriesOfSlot('sidebar.panellist')` 读出，和产品行合成一张列表，共用排序、「更多」和「自定义导航」。
  - 客户端给官方面板的导航 ID 加上 `panel:` 前缀。取消勾选时，客户端将面板 ID 写入 `apps.placement`。拖动排序时，客户端将面板 ID 写入 `apps.order`。Host 只校验产品 ID 时会拒绝这两种操作。回归测试覆盖保存、重新读取和分组显示。
  - 有意不搬的：官方「更多」里的「浏览更多插件」「创建你的插件」。「插件」本身是一行面板，从那里进。
  - 新会话按钮拿掉后，官方品牌行（`logoRow`，60px，为品牌名和下面的按钮留的高度）加上滚动区自带的 4px + 8px，字标到第一行导航会空出约 40px。dsh-theme 用 `:has(> * > * > * > [data-slot="sidebar.brand.mark"]:not([data-sidebar-toggle] *))` 把品牌行收到 44px（折叠按钮里那份标识排除在外），导航行自身不再加上边距。
- 回归验证：`scripts/check-assistant.mjs` 断言多出 `sidebar.session.action` 的注册、order 为负。2026-12-07 Desktop 0.2.2-rc.5 实测：顶部是 Vora 长字标，「新对话」、插件、自动化任务、工作台、内容运营、资讯热点、更多同一套样式，官方新会话按钮和面板列表都不再出现，深浅两种主题都看过。
- 补充（2026-12-08）：侧栏不再放字标（DESIGN.md §7 窗口外壳），同一个锚点选择器改为把宽栏品牌行连高度一起收起，第一行导航紧跟窗口按钮那一条。
- 补充（2026-12-08，第二轮）：
  - 品牌行收起后，官方留给它的间距还在：顶条 52px（折叠按钮居中在 11–39px，下面 12px 是给品牌行的）、滚动区 `margin-top: 4px`、滚动网格首行 8px 和隐藏面板列表后的 2px，「新对话」落在 66px。dsh-theme 把宽栏顶条（`:has(> [data-sidebar-toggle]):has(~ * > [data-sidebar-scrollport])`）收成 40px、按钮仍在 11px，滚动区去掉上边距，网格改为 `4px 0 0 max-content`（留 4px 给凸起按钮的阴影），「新对话」落在 44px。不要用负外边距把导航拉进顶条：顶条是窗口拖拽区，压住的那一截点不动。
  - 悬停滑块（`attachMenuHighlight`）在容器里取离指针最近的 `data-menu-row` 行。「新对话」不带这个属性，但放在同一个容器里时，指针在它上面会点亮下面的「插件」。「新对话」要放在滑块容器之外（`.dshp-nav-rows-list` 只装面板、产品和「更多」）。
  - 会话头视图页签后的「更多会话视图」是官方 `dsh-client-ui-entry-customization` 往 list 槽位 `conversation.session.header.views.actions` 注册的，插件撤不掉别人的列表项。dsh-theme 用 `[data-conversation-tabs] ~ *` 隐藏触发器。官方仍按「有动作」把可见页签限制在 `floor((页签行宽 - 48) / 120)` 个，超出的视图在这时看不到；目前会话视图只有对话、轨迹，用户确认去掉。

## KB-268：单面外壳与内嵌面板只锚在槽位出口和官方 `data-*` 属性上

- 适用：DSH Desktop 0.2.2-rc.5 的 `dsh-client-ui-conversation` 与框架；落在 dsh-theme 的 `dsh/shell.js`（[主题 · 外壳](../../features/theme.md#外壳)）。
- 契约：
  - rc.5 没有 `main.conversation.presentation` 这类能换会话外框的槽位，只能用 CSS。可靠的锚点：`[data-slot="root"]` 下的窗口框、`:has(> [data-slot="sidebar"])` 的侧栏列、`[data-slot="main.conversation"] > [data-phase] > [data-conversation-content]` 的会话内容区（带 `data-content-phase="hero|active"`）、`[data-composer-seat]`、`[data-composer-card]`、`[data-conversation-scroll]`、`[data-global-panel]`。哈希类名（`kiGsTW_composerStack` 之类）每个版本都变，Web 与 Desktop 也不同（KB-151）。
  - 新对话首屏的结构：内容区 > `scrollBody`（hero 阶段 `justify-content: center`）> 输入框座位 > 一列 `composerStack`：首屏标题（含 `conversation.hero.brand.mark`）、工作区行（官方按钮、`conversation.hero.workspace`、`conversation.hero.agentPreset`）、`conversation.composer.bar` 里的输入框卡片。`composerStack` 可以用 `:has(> [data-slot="conversation.composer.bar"])` 选中。
  - 官方会把面板里的会话根、列表淡出画成 `--dsw-alias-bg-base`。在面板上重新声明这个变量为面板色，面板里的官方代码就画面板色，不必逐个覆盖。
- 规则：
  - 新对话首屏照官方居中（2026-12-08 起不再把输入框压到底部）。要压到底部时，hero 阶段让座位和 `composerStack` 各 `flex: 1 0 auto`、首屏标题 `margin-block: auto`；不要改 `scrollBody` 的居中，它在 active 阶段不起作用。输入框卡片比 `composerStack` 宽 16px（左右各 8px），首屏标题要与卡片左沿对齐就左移 8px。首屏宽度有三处上限：`composerStack` 写死 744px 宽、卡片 `max-width: 712px`、首屏标题列 `max-width: 712px`（标题列是 `:has(> * > * > [data-slot="conversation.hero.brand.mark"])`）；`scrollBody` 是 `scrollbar-gutter: stable`，首屏没有滚动条也会让右边距多 7px。
  - CSS 不允许 `:has()` 套 `:has()`，整条规则静默失效。要从祖先往下够时写成扁平的 `:has(> * > [data-slot="…"])`。
  - 每条覆盖比它要盖的官方规则多一级选择器（`:root body …`），与样式加载顺序无关。
- 实机核对方法：用隔离的 Desktop 实例，不碰用户自己的 DSH：`DSH_HOME=<临时目录> DSH_PLUGINS_HOME=<临时目录>/plugins` 启动应用，并加 `--user-data-dir=<临时目录> --remote-debugging-port=<端口>`，再经 CDP 执行脚本和截图。改了 Host 侧代码要重启实例，只改 Client 时重建后重载页面即可。
- 回归验证：`scripts/check-theme.mjs` 断言外壳选择器不含哈希类名、面板与输入框在 jsdom 里的计算值。2026-12-08 Desktop 0.2.2-rc.5 实测：新对话的标志和问候语在面板中部，输入框底边离面板底 32px，深浅两种主题都看过。

## KB-269：换字体只改官方默认栈，用户选的字体仍然优先

- 适用：DSH Desktop 0.2.2-rc.5 与 Web 0.1.5-rc.2 的官方主题；落在 dsh-theme 的 `dsh/fonts.js`。
- 契约：官方把内置字体栈放在 `--dsh-font-family-text-default`、`--dsh-font-family-code-default`，再把「设置 → 外观」里用户选的字体排在前面，拼成实际使用的字体变量。
- 规则：
  - 只在 `:root:root` 上重新定义这两个默认值。官方界面和所有插件一起换字，用户自己选的字体照样排在前面。不要直接覆盖 `font-family`，否则用户的设置失效。
  - IBM Plex Mono 的许可保留了字体名（Reserved Font Name）：裁剪或改过的文件不能再叫 IBM Plex Mono，所以按原样随包。Google Sans Flex 没有这条限制，可以裁字符集、去掉斜体轴。
  - 字体文件由 Client 构建内联。Node 检查脚本要导入主题模块时，先用 `scripts/theme-source.mjs` 的 `loadThemeAssets()`（基于 `module.registerHooks`，按构建的做法把字体和 WebP 当作 data URL、把 SVG 当作文本模块）注册加载钩子，再动态 `import`；静态 `import` 会先于钩子求值并报未知扩展名。
- 回归验证：`scripts/check-theme.mjs` 的字体一节；2026-12-08 Desktop 实测 `body` 计算字体以 Google Sans Flex 开头、`font-stretch` 92%、`"ROND" 0`，见[主题 · 字体](../../features/theme.md#字体)。

## KB-270：官方超椭圆圆角会把胶囊画成方块，官方 Toast 只能落在窗口顶部

- 适用：DSH Desktop 0.2.2-rc.5（Chromium 支持 `corner-shape`）；落在所有插件的胶囊、圆钮和报错上。
- 契约：
  - 官方在 `@supports` 里写 `:root{--dsw-corner-shape: superellipse(1.5)}`，并给 `*, ::before, ::after` 都套上 `corner-shape: var(--dsw-corner-shape)`。`border-radius: 9999px` 因此画成圆角方块；官方要正圆的地方自己写 `corner-shape: round`。
  - `primitives.Toast` 的 `anchor` 只决定水平位置，纵向总在窗口顶部，是全局级提示。
- 规则：
  - 不要全局改 `--dsw-corner-shape`，这是官方形状（DESIGN.md §11，`check-theme.mjs` 断言不得覆盖）。插件自己的胶囊、圆钮、圆点就地写 `corner-shape: round`。
  - 对象级、字段级报错（U-108）不能用官方 Toast：在出错的对象上自己画圆点加说明卡，参考 dsh-assistant 的分支胶囊。
- 回归验证：`scripts/check-assistant.mjs` 断言分支胶囊的报错带 `aria-describedby`、不调用 Toast。

## KB-271：新对话上下文行：`conversation.hero.agentPreset` 槽位和会话所在工作区

- 适用：DSH Desktop 0.2.2-rc.5 的 `dsh-client-ui-conversation`；落在 dsh-assistant 的新对话上下文行。
- 契约：
  - `conversation.hero.agentPreset` 是 single 槽位，会话可能还不存在，props 为 `{}`。插件以 priority -10 注册后就排在官方工作区按钮后面。
  - 当前会话属于哪个工作区，官方的查法是 `workspaces.list.getSnapshot().items.find(w => w.sessionIds.includes(sessionId))`，没有单独的接口。
  - 宿主快捷键目录是 `shortcuts.catalog`（`subscribe`、`getSnapshot`），「新对话」键帽取 `id === 'session.new'` 那一行的 `keys`，跟随用户改过的快捷键，解绑后不显示。
- 规则：
  - 测试替身里的 `getSnapshot` 必须返回稳定的引用（如冻结的常量数组）。每次返回新数组会让 `useSyncExternalStore` 无限重渲染。
  - 工作区是手工写进 `workspace.json` 的，官方工作区切换要重载一次页面才能拿到。这是官方的状态问题，不是插件组件的问题。
- 回归验证：`scripts/check-assistant.mjs` 断言注册 ID、`git/branches` 与 `git/switch` 端点；companion、partner 等检查的替身补上 `shortcuts.catalog`。2026-12-08 Desktop 实测：gitt 工作区的 main/feat 切换，有未提交改动时报错落在分支胶囊上，深浅两种主题都看过。

## KB-272：壁纸透出外壳：不改官方令牌，改外壳背景与 `--vora-stage`

- 适用：DSH Desktop 0.2.2-rc.5 的官方主题与 dsh-theme 的壁纸（[主题 · 壁纸](../../features/theme.md#壁纸)）。
- 契约：`ctx.theme.overrideTokens` 把 `--dsw-*` 写进 `body` 的内联 `style`。样式表里再声明 `--dsw-alias-bg-base` 之类，不加 `!important` 一律被内联值盖掉。
- 规则：要让外壳透出壁纸，不去改官方令牌（它们还给对话框、菜单等需要实色的地方用），而是把窗口框和侧栏这两处背景设为透明，由壁纸层自己的遮罩充当外壳色；面板读 `--vora-stage`（主题样式表声明，不在内联里），有壁纸时在 `:root:root body` 上把它改成半透明，面板里重声明的 `--dsw-alias-bg-base` 跟着变。
- 回归验证：`check-theme.mjs` 断言窗口框、侧栏在 jsdom 里透明、`--vora-stage` 两种模式的半透明取值。2026-12-08 隔离 Desktop（暗色）实测：壁纸层图片已解码，面板背景 `rgb(25 25 25 / 0.19)`（可见度 63%），侧栏透明，首屏头像与输入框左沿同为 416.5px。


## KB-273：插件只给客户端用的库不能放 `dependencies`

- 适用：随 Vora Agent 安装包预装的插件（[发行 §3](../../distribution.md#3-换品牌)），Desktop `0.2.2-rc.5` 起。
- 契约：插件的 `dsh/client.js` 由 `build:clients` 预先打包，产物里没有裸模块 import；运行时只按 `dependencies` 安装 Host 侧代码要用的包。插件进 Desktop 运行时后，`dependencies` 里的每个包都会被装进 `app.asar/dsh`。
- BUG 根因：`dsh-workbench` 把只在客户端用的 `react-markdown`、`remark-gfm` 声明成 `dependencies`，它们带进 `mdast-util-gfm-autolink-literal`。上游把这个包登记为「补丁只用于构建期打包」（`runtime-patch-policy.ts` 的 `workspace-only`），运行时出现同名包就拒绝打包：`workspace-only dependency entered the runtime`。
- 规则：只给客户端用的库放 `devDependencies`（npm workspace 照样安装，`build:clients` 照样能打包）；`dependencies` 只放 Host 侧代码真正 import 的包。判断方法：在排除 `dsh/client*.js` 与 `dsh/ui/` 后搜索包名。
- 待清理：2026-12-08 同样情况还有 `dsh-assistant`、`dsh-hub`、`dsh-news`、`dsh-remote`、`dsh-vora`、`dsh-agent-desktop` 的图标、Radix、motion 等，目前不触发上游检查，只是让安装包变大。

## KB-274：把插件预装进 Desktop 运行时要过的三道上游检查

- 适用：`vora/scripts/package.mjs` 调上游 `package:desktop:*`，DSH `0.2.2-rc.5`、pnpm 11。
- 安装脚本：运行时用 pnpm 安装，未登记的依赖安装脚本一律报 `ERR_PNPM_IGNORED_BUILDS`。预装插件依赖的脚本在 `PRODUCT_RUNTIME_BUILD_DECISIONS` 逐个决定。`onnxruntime-node` 的 postinstall 只为 Linux 下载 CUDA 版二进制，macOS 与 Windows 的二进制在包内，拒绝即可。
- 完整性校验：打包后冒烟用封存的文件清单逐字节核对 `app.asar/dsh`。electron-builder 复制时默认丢掉 `.gitkeep`、`.npmignore`、`.github` 等名字（`app-builder-lib/out/fileMatcher.js` 的 `excludedNames`），上游自己的依赖碰巧没有，插件的依赖（`undici` 的 `lib/llhttp/.gitkeep`）有，于是报 `ASAR integrity verification failed`。修法是运行时文件策略直接读 `excludedNames` 省略这些条目（登记 `builder-exclusions`）。扩展名排除表（`excludedExts`）是否同样生效未实测，上游测试要求保留 `.obj`、`.pdb`，没有一并处理。
- 打包源：`npm pack` 会把插件目录里未被忽略的本地文件一起打进 tarball。曾因 `dsh-call/local-voice` 下 8.5 GB 本地模型得到 7 GB 的包。打包只从干净检出（或 `git archive`）进行。
- 打包期间不改工作区：上游在多个步骤记录 git 是否有未提交改动（`DSH_CLIENT_GIT_DIRTY`），前后不一致就报 `client build environment differs from the required artifact profile`。发布用的包从干净的提交打。
- 失败排查：每次打包的步骤与证据在 `apps/desktop/.desktop-build/packaging-runs/<时间>/events.jsonl`；完整性失败时用同样逻辑对比 ASAR 与 `dsh/desktop-runtime.json` 的 `files`，能直接列出缺失或多出的路径。

## KB-275：插件工作区嵌在上游仓库里，要挡住上层配置

- 适用：Vora Agent 仓库，插件工作区在 `vora/`，上层是 DeepSeek Harness 的根目录。
- BUG 根因：esbuild 对每个源文件使用最近的 `tsconfig.json`。迁入后 `vora/` 上层是上游的 `tsconfig.json`（继承 `strict: true`），`build:clients` 的每个产物都多出 `"use strict";`，`npm run check` 报全部客户端过期。
- 规则：`vora/tsconfig.json` 只写空的 `compilerOptions`，把插件工作区和上游配置隔开；产物与原 dsh-plugins 逐字节一致。新增的构建工具同样先确认它会不会向上查找配置（tsconfig、`.npmrc`、`pnpm-workspace.yaml`、lefthook）。
- 回归验证：`node scripts/build-clients.mjs --check` 在 `vora/` 通过，且重建后的 `dsh/client.js` 与迁入前相同。

## KB-276：插件检查在 `vora/runtime` 固定的官方 Web DSH 上跑

- 适用：`npm run check --prefix vora`（Web DSH `0.1.5-rc.2`、Node `26.9.0`）。
- 契约：`run-checks.mjs` 默认读 `~/.dsh/profiles/web` 的运行时，`DSH_RUNTIME_ROOT` 可指定别处。本机长期使用的运行时被打过补丁时，`check-queue-recovery.mjs` 报「dsh-agent-loop 既不是官方文件，也不是这份补丁的结果」并中止后面的全部检查。
- 规则：`npm ci --prefix vora/runtime` 装一份全新的官方运行时，`DSH_RUNTIME_ROOT` 指向其中的 `@deepseek-ai/dsh` 再检查；CI 门禁同样这样做，并跑在 macOS 上（含 Call 伴随窗口等 macOS 专属检查）。`check-notice.mjs` 用 `git grep`，插件文件未提交时会误报失败。
- 回归验证：2026-12-08 迁入后的工作区按此方式完整通过。


## KB-277：Desktop 预装插件要进运行时解析表，否则静默不加载

- 适用：Vora Agent 安装包（DSH Desktop `0.2.2-rc.5` 外壳）里随运行时预装的 `@dsh-plugins/*`。
- 根因：Desktop 宿主的 `installAnchor` 是 `app.asar/dsh/node_modules/@deepseek-ai/dsh/package.json`，运行时解析表的安装范围只收 `@deepseek-ai/dsh` 依赖图里的包。预装插件在 `app.asar/dsh/node_modules` 里，`resolveBundleDir` 按 Node 查找能找到 bundle，补丁层也生效，但 `collectProfileScopePackages` 默认 bundle 装在 profile 里、把它从表里删掉，插件导入时报 `ERR_MODULE_NOT_FOUND`。Desktop 主进程不打印宿主的「N entries did not activate」警告，界面只表现为官方外观。
- 修法：`VORA-PATCH(preinstall)` 只删除确实装在 profile `node_modules` 里的 bundle，其余保留解析表条目。不改 `installAnchor`：插件管理器等多处把它当作 dsh 包本身读版本与官方 bundle。
- 诊断：把 Desktop profile 复制到临时 `DSH_HOME` 下改名（Desktop 独占的 profile 拒绝 CLI 启动），用打包目录里的 `dsh/node_modules/@deepseek-ai/dsh/lib/bin.js --profile <名> --port <端口>` 启动，日志会列出每个未激活的条目；再看首页 HTML 的 `plugins/??` 预加载列表里有没有 `@dsh-plugins/*/client.js`。
- 回归验证：2026-12-09 修复后临时 profile 下发全部 8 个预装插件客户端；`packages/boot/app-boot` 单元测试全部通过。

### 独立 Host 的解析与目录选择验证（2026-12-17）

- 在 DSH `0.2.2-rc.5` 上将预装包链接到 Profile 的 `node_modules`，原始上游标签源码可以解析八个包并恢复同一伙伴会话。发行包仍需验证实际安装路径和离线加载。
- 浏览器测试的目录覆盖项还会注册 `ui-directory-picker-browse`。独立桌面 Host 直接配置 `dsh-host-directory-picker-native`，移除浏览器覆盖项后，原生目录能力仍可查询，官方 UI 加载项为零。
- 移除官方静态服务后，测试 Host 用 `connection.authorizeIndex` 处理入口认证。经认证的伙伴发送和读取仍可用。详细范围见[隔离实验记录](independent-client-migration.md#隔离实验记录)。

## KB-278：未签名 macOS 构建的应用内更新卡在「正在准备重启」

- 适用：Vora Agent 未签名（ad-hoc）macOS 安装包，electron-updater generic 渠道。
- 事实：`codesign -d -r-` 显示 ad-hoc 应用的指定要求是 `cdhash H"…"`，即旧包自身的哈希。Squirrel.Mac 安装前要求新包满足旧包的指定要求，ad-hoc 构建之间永远不满足。
- 现象：用 `VORA_AGENT_UPDATE_FEED_URL` 指向本地镜像时，检测和全量下载都成功（缓存目录 `~/Library/Caches/vora-agent-updater`），electron-updater 为 Squirrel 起了本地代理，但 Squirrel 从未请求代理，界面停在「正在准备重启…」，主进程不打印错误。
- 规则：这个限制只属于 Squirrel。0.1.8 至 0.1.10 的未签名 Mac 构建因此一律打开发布页，用户下载新 DMG 覆盖安装（profile 与数据保留）。独立客户端由 `mac-install.mjs` 自己替换 `.app`，不比对签名，2026-12-25 起未签名构建也在应用内更新；在开着 Gatekeeper 的 Mac 上还没验证。
- 回归验证：2026-12-09 0.1.0 → 0.1.1 本地镜像实测。

## KB-279：Desktop 原生欢迎窗会挡住 Vora 登录舞台

- 适用：DSH Desktop `0.2.2-rc.5` 外壳（Vora Agent 0.1.1 及以前）。
- 根因：主进程 `openInitialWindow` 读宿主的 `loggedIn`（DeepSeek 账号）和 `hasApiKey`，两者都没有时先开独立的原生欢迎窗（`welcome-window.ts`，DeepSeek 登录与「添加 API Key」），不进工作区；DeepSeek 退出登录或会话失效时再弹回来。Vora 登录舞台是工作区里的 `shell.overlay`，新用户先看到的永远是 DeepSeek 欢迎窗。
- 修法：`VORA-PATCH(native-welcome)` 删除整个原生欢迎流程，启动直接 `enterWorkspace()`。`welcome-backend.ts` 不是欢迎窗专用：主进程读账号状态、语言、主题、API Key 是否存在都走它，保留。外壳对话框的 `lib/welcome/design-platform.css` 原来由欢迎页的 vite 构建顺带产出，改为构建时直接拷贝。合并上游的处理方式见 `upstream-sync.md`「原生欢迎窗」。
- 验证方法：`HOME` 指向空目录（换 `~/.vora-agent`）加 `--user-data-dir` 指向空目录（macOS 的 Application Support 不随 `HOME` 变），再加 `--remote-debugging-port` 启动安装版，通过 CDP 读取页面并截图。只设 `HOME` 时 userData 仍是真实目录。
- 回归验证：2026-12-09 0.1.2 在全新目录下首屏是 Vora 登录舞台，只有工作区一个页面；`apps/desktop/tests` 失败集合与改动前一致（均为品牌断言基线）。

## KB-280：Desktop 里的模型卡片从未出现：设置服务改名，DeepSeek 账号路由另算

- 适用：dsh-vora 的模型卡片（`model-readiness.js`、`model-onboarding.js`），同时运行在 Web DSH `0.1.5-rc.2`（插件检查）和 Desktop 内置的 DSH `0.2.2-rc.5`（产品）上。
- 根因一：设置镜像在 Web DSH `0.1.5` 叫 `settingsScope`，在 DSH `0.2` 改叫 `configForms`，两者的 `describe()` 接口相同。插件只注入 `settingsScope`，在 Desktop 里注入回调永远不运行，卡片一直停在 `loading`，不报错。插件检查跑在 Web DSH 上，所以发现不了。
- 根因二：全新 profile 也注册了 `deepseek-account`，它的设置不声明 key。按「已注册且不需要 key 就算可用」的通用规则，它总是可用。官方模型页对它单独判断：`session.modelCatalog()` 里 `deepseek-account` 分组有模型（已登录 DeepSeek 账号）才算可用。
- 规则：对两个服务名各注入一次（每个宿主只提供其中一个）；`deepseek-account` 不参与 key 引用，只看模型目录；`credentials/record-updated` 也触发重读。原来原生欢迎窗拦着没登录也没 key 的用户进不了工作区，所以这两个问题一直没暴露。
- 诊断：插件状态没有全局句柄时，从 `#root` 的 React fiber 找到带 `readiness` 的组件读快照；找到 props 或 hooks 里的 Cordis context 后，用 `ctx.inject([名])` 逐个探测哪个服务名在当前宿主可用。
- 回归验证：2026-12-09 `vora/scripts/check-vora.mjs` 覆盖未登录、已登录 DeepSeek 账号两种情况和两个服务名；0.1.2 全新目录实测见 KB-279。

## KB-281：插件热更新只换代码，依赖留在安装包里

- 适用：Vora Agent Desktop（DSH `0.2.2-rc.5` 外壳）的预装插件热更新，见 [更新与更新日志](../../features/updates.md)。
- 事实：预装插件和它们的依赖都平铺在 `app.asar/dsh/node_modules`，Host 是 Electron 以 `ELECTRON_RUN_AS_NODE` 跑的子进程，能读 asar。Loader 以 profile 目录为基准解析插件行名，profile 里有实体目录 `node_modules/@dsh-plugins/<名>` 时插件代码和 Web 客户端都从这里取；`VORA-PATCH(preinstall)` 只删掉该包自己的解析表项，它的依赖表项仍以安装包那份 `package.json` 为声明方，裸导入照样解析到 asar。
- 限制：`resolveBundleDir` 先查安装树，所以 `cordis.patch.yml`、`dsh.bundle` 和兼容性检查仍读安装包那份；解析表在 Host 启动时算一次，运行中换目录会被拒绝，只能在 Host 启动前替换。
- 失败方案：官方 `pluginManager.installBundle(file:…)` 走 `pnpm add`，会从 npm 拉全部依赖（`dsh-call` 的原生依赖几百 MB）并要求批准安装脚本；`link:` 或指向 profile 之外的软链接会被当成 linked root，只解析 peer 依赖，普通依赖全部失败。
- 回归验证：2026-12-09 用 0.1.2 安装版，把 0.1.3 的插件集放进隔离 profile 的 `node_modules`，Hub 报告插件集 0.1.3、其余插件无加载错误；Hub 从本地镜像下载 0.1.4 并暂存，替换后运行 0.1.4。替换逻辑的单元测试在 `apps/desktop/tests/product-plugin-updates.spec.ts`，下载校验在 `vora/scripts/check-hub.mjs`。

## KB-282：Host 里用 fetch 下载大文件会让 Host 崩溃

- 适用：DSH Host（Vora Agent 0.1.3 安装包：Electron 44，Node 24.21.0，内置 undici 7.29.1）里的插件代码下载大文件。
- 现象：插件热更新下载 55 MB 的 `dsh-call` 时，Host 以 `fatal uncaught exception: AssertionError ... assert(!this.paused)` 退出（栈在 `Parser.finish` ← `Socket.onHttpSocketEnd`），Desktop 不会重新拉起 Host，窗口失去后端。
- 根因：`fetch` 的响应体因写盘背压暂停解析时，服务器关闭连接（`Connection: close`）触发 undici 内部断言；异常抛在 socket 事件里，任何 try/catch 都接不住。同一 Node 单独运行、慢速消费都没复现，Host 启动期间事件循环被插件加载占住时出现。
- 做法：插件里下载大文件用 `node:http(s)` 流加 `stream.pipeline`（`dsh-hub/dsh/plugin-updates.js` 的 `httpGet`），自己处理重定向和空闲超时；小的 JSON 也走同一个客户端，不混用。
- 回归验证：`vora/scripts/check-hub.mjs` 用真实 HTTP 服务器覆盖重定向、`Connection: close`、重定向循环、卡住超时和崩溃残留清理；在安装包的 Electron Node 下对本地镜像连续下载整套插件三次都完整通过。

## KB-283：jsdom 检查里对 Radix 浮层按 Esc 要等它成为最上层

- 适用：插件检查脚本在 jsdom 里驱动 Radix Dialog、AlertDialog、Select 等浮层，并对它们发 Esc。
- 现象：本机稳定通过，CI 的 macOS runner 上 `check-partner-settings` 偶发 `timed out waiting for the settings home`：确认框关掉后立刻对设置抽屉按 Esc，抽屉没有返回上一页。
- 根因：Radix 只把 Esc 交给最上层的浮层，而浮层登记和注销最上层、挂上 Esc 监听都在 React 的 passive effect 里，晚于 DOM 出现或消失。检查只看 DOM 就按键，落在这段空档里的 Esc 会被已经关掉的浮层吞掉，或者落到下层浮层。机器越慢，空档越长。
- 做法：按 Esc 前先等目标浮层 `style.pointerEvents` 不是 `none`（它重新成为最上层的那次更新会把它设回来），再让出一轮事件循环（`setImmediate`）让挂监听的 effect 跑完，见 `vora/scripts/partner-settings-client.mjs` 的 `pressEsc`。不要用重复按 Esc 掩盖丢键。

## KB-284：CI 发版不经过 workflow artifact，Windows 上 npm 要经 shell 调

- 适用：`.github/workflows/vora-release.yml` 在 GitHub Actions 上打包发布 Vora Agent（私有仓库）。
- 现象：2026-12-09 第一次完整 CI 发版，mac-arm64 与 mac-x64 都打包成功，却在 `actions/upload-artifact` 报 `Artifact storage quota has been hit`；win-x64 在 `pack-plugins.mjs` 报 `spawnSync npm ENOENT`。
- 根因：artifact 存储配额按账户算，一个安装包就约 500 MB，三个目标加插件包超过 1 GB，配额每 6–12 小时才重算，等待不能解决。Windows 上 `npm` 是 `.cmd` 脚本，`execFileSync('npm')` 不经 shell 找不到它。
- 做法：打包任务打完直接把文件传到草稿 release（`publish-release.mjs stage`），草稿由检查任务开好且只开一个（草稿不按 tag 去重，并行创建会得到几份草稿）；发布任务读回渠道文件和插件包，核对每个渠道文件列出的文件都已完整上传，再合并更新源、转正（`finish`）。仓库里调 npm 与 package.mjs 一样，在 Windows 上加 `shell: true`。Windows 上的打包步骤用默认的 PowerShell，不用 `shell: bash`：Git Bash 把 GNU tar 放在 PATH 前面，它把 `D:\…` 的盘符当成远程主机（`Cannot connect to D: resolve failed`），上游打包要用系统自带的 tar。
- 回归验证：`publish-release.mjs` 的 draft、stage、finish 用记录状态的假 `gh` 跑过一遍：未开草稿就 stage 被拒、上传被重置后重试、已完整上传的不重传、缺文件或大小不符时停在草稿、已发布版本不再复用。

## KB-285：模型页的账号与本机引擎：`settings.models.footer` 里声明子列表，DeepSeek 账号用官方 `remote.account`

- 适用：dsh-vora 在设置·模型页加「账号与本机引擎」（DeepSeek 账号、本机 Codex、Vora 积分），Desktop 内置 DSH `0.2.2-rc.5`。
- 契约：`settings.models.footer` 是列表槽位，渲染在供应商列表和「添加模型提供商」之后，零补丁可用。dsh-vora 注册一个组件并在注册项的 `children` 里声明 `vora.models.sources`（`kind: 'list', scope: 'root'`），组件用 `renderSlot(name, ownerProps)` 渲染子列表，行壳（`SourceRow`、`Meter`、`SwitchRow`）作为 owner props 传给每一行；dsh-assistant 把 `CodexSource` 注册进这个子列表，不跨插件 import。dsh-vora 另外 `ctx.provide('voraSettings', { open })`，别的插件用 `ctx.inject(['voraSettings'])` 打开设置的某一页（`settings.launcher` 提供的 `openSettings` 由 dsh-vora 绑定）。
- DeepSeek 账号：Host 侧服务 `remote.account` 提供 `getState`、`getProfile`、`getBalance`、`startSignIn(client, callbackOrigin, 'desktop')`、`cancelSignIn`、`signOut`、`watch`；客户端元数据来自 `accountUi.clientMetadata(locale)`，回调来源取 `__DSH_TRANSPORT__.streamBaseUrl`。登录是官方浏览器 OAuth：尝试进入 `waiting-browser` 时由主进程打开系统浏览器。余额来自 `get_user_summary`（充值与赠送两个钱包），用量明细和充值是状态里 `links` 给的 Platform 地址。注入时必须把 `'remote.account'` 单独列进 `ctx.inject` 的名单，只列 `remote` 会报 `cannot get property remote.account without inject`。
- 已知重复：登录后官方会注册自己的「账户」设置分区，余额在那里也显示一份。
- 回归验证：2026-12-09 开发版 Desktop 实测，未登录时行显示「未登录 · 登录」，Codex 行读到真实计划与额度，深浅两种主题目检；登录点击会打开真实浏览器，未在检查里自动化。`check-vora.mjs` 覆盖钱包格式。

## KB-286：在首屏输入栏下方挂内容，锚点要越过 `display: contents` 包装

- 适用：dsh-vora 的首屏推荐与模型接入胶囊（`hero-start.js`），`conversation.hero.options` 槽位只在首屏阶段存在，以 `inject: (sessionId) => ({ sessionId })` 注册拿到会话。
- 现象：按 `[data-composer-seat] [data-chain-overlay-fallback] > div > :last-child` 找到的元素是槽位渲染器包的 `display: contents` 盒子，绝对定位的块以它为锚时被排到屏幕外，看起来就是不显示。
- 做法：找到元素后沿 `firstElementChild` 往下走，直到 `getComputedStyle(...).display !== 'contents'`，再 portal 进去；CSS 用 `[data-composer-seat] :has(> .vora-hero-start) { position: relative }` 当锚，块本身 `position: absolute; top: calc(100% + 10px)`，左右取 `--dsh-composer-side-clearance`，输入卡片仍居中。点推荐填草稿用 `sessions.scope(sessionId).get('conversation').input.for(scope).setDraft(text)` 再 `.focus()`。
- 回归验证：2026-12-09 开发版 Desktop 深色与浅色实测：输入框保持居中，块在输入框下方，点击推荐填入草稿，「填写 API Key」打开设置·模型页。

## KB-287：Codex 额度用 app-server 的 `account/rateLimits/read`，窗口长度随计划变

- 适用：dsh-assistant 读取本机 Codex（ChatGPT 0.173 内置 `codex-cli`）的用量，显示在设置·模型页的本机 Codex 行。
- 契约：`account/rateLimits/read`（参数 `{ excludeResetCreditDetails: true }`）返回 `rateLimits.primary/secondary`，每个窗口是 `{ usedPercent, windowDurationMins, resetsAt }`（`resetsAt` 为秒），另有 `planType`。Plus 等付费计划是 300 分钟与 10080 分钟两个窗口；Free 只有一个 43200 分钟（30 天）窗口。API Key 登录的账号没有额度，较旧的 Codex 没有这个方法，都按「没有用量」处理（`usage` 为 null），不当成错误。
- 做法：窗口名按长度换算（`windowLabel`：10080 为「本周额度」，整天数为「N 天额度」，整小时数为「N 小时额度」）；重置时间一天内写小时、一周内写星期、更远写日期。只对 `chatgpt` 账号读额度。
- 回归验证：`check-partner-codex-client.mjs` 覆盖 stub 的额度读取和窗口命名；`check-partner-codex-switch.mjs` 核对 `partners/engines` 状态里的 `usage`；2026-12-09 开发版对真实 Free 账号显示「30 天额度 · 已用 0%，1 月 8 日重置」。

## KB-288：默认伙伴从 Eva 改名 Vora，只迁移没被用户改过的部分

- 适用：dsh-assistant 的默认伙伴（`kind: 'default'`）与产品内所有显示名，2026-12-09 产品名统一为 Vora。
- 做法：`ensureDefaultPartner` 每次启动检查默认伙伴：名字仍是 `Eva` 才改成 `Vora`；SOUL 文件（以伙伴家目录里的 `SOUL.md` 为准，伙伴对象上没有 SOUL 字段）仍以旧的第一句开头才换成新第一句，其余内容保留；已有自定义伙伴叫 Vora 时默认伙伴保留旧名。改名走 `registry.update`，产生一个新的资料版本。
- 不改的标识：手机协议（`eva-mobile/1`、`eva-*+jws`、中继域名）、Android 包名 `app.dsh.eva`、角色皮肤 id（`eva`、`eva-painted`）、CSS 类名和内部变量名，改了会让已配对手机和已存设置失效；唤醒词兼容逻辑仍认 Eva 的读音（`wake-config.js`），新默认的唤醒名跟随人设变成 Vora，未经真实语音验证。Codex 的客户端名与伙伴 MCP 服务名改为 `vora`、`vora_partner`，它们每次开线程随配置下发，没有存量。
- 回归验证：`check-eva-fresh.mjs` 覆盖旧名旧 SOUL、改写过的 SOUL、用户自选名字、名字被占用四种情况，以及二次启动不再产生版本；2026-12-09 开发版重启后侧栏伙伴显示为 Vora。

## KB-289：官方模型菜单里加自己的一行，用 `conversation.input.model.options` 槽位

- 状态：2026-12-09 起 dsh-assistant 不再在模型菜单里加「用 Codex 对话」；2026-12-10 起新对话就是任务的草稿，`assistantCodex` 已删除，换成 `assistantTasks.startNew({ engine })`（KB-297）。下面的槽位契约仍然成立。
- 适用：dsh-assistant 在官方会话的模型菜单里加「用 Codex 对话」，Desktop 内置 DSH `0.2.2-rc.5`。
- 契约：`conversation.input.model.options` 是会话作用域的列表槽位（源码 `packages/client/ui-model-selection/src/client/ModelSelect.tsx`），组件收到 `sessionId`、`useInput`、`inputActions`、`locked`、`dismiss`、`reportFailure`，零补丁可用。行的样式要自己照官方单元格写：高 34px、左右内边距 8px、13px 字，左边名称、右边次要文字。点完要调用 `dismiss()` 关掉菜单，失败交给 `reportFailure(error)`。
- 读写会话草稿：`sessions.scope(sessionId).get('conversation').input.for(scope)`，读用 `.state.getSnapshot().draft`，写用 `.setDraft(text)`。
- 会话属于哪个项目：读 `sessions.list.getSnapshot().byId[sessionId].cwd`，再到 `workspaces.list` 里按 `path` 找项目（项目名是 `title`，不是 `name`）。不要用项目的 `sessionIds`：首屏还没发过消息的新会话已经有 `cwd`，却要到第一条消息后才进项目的会话列表，按它判断时这一行在最常用的首屏上不出现。槽位组件里用 `props.useSessions(selector)` 读，会话换项目时跟着更新。
- 跨插件：别的插件要做同一件事时不 import，由本插件 `ctx.provide('assistantCodex', { version: 1, continueSession({ sessionId }) })`，dsh-vora 首屏用 `ctx.inject(['assistantCodex'])` 调用；会话不在任何项目里时 `continueSession` 拒绝并说明原因。
- 预览：Web 预览（`preview-partners.mjs` 在 Node 下）用 `vora/runtime` 的 DSH 0.1.5-rc.2，没有这个槽位，菜单里看不到这一行；要在 0.2.2-rc.5 的界面上看，得用已安装应用的 Electron 跑预览（`ELECTRON_RUN_AS_NODE=1`）。但 `scripts/desktop/runtime.mjs` 的 `desktopVersion` 仍是 0.2.1-rc.3，与 2026-12-09 已安装的 Vora Agent、DeepSeek Harness 自带的 0.2.2-rc.5 不符，直接运行会报版本不符。开发版 Desktop 不设 `DSH_PLUGINS_HOME` 时读写用户真实的 `~/.dsh-plugins`，Host 代码改了伙伴库结构时不能拿它验证，否则真实库被升级，已安装的旧版就打不开了。
- 回归验证：`check-assistant.mjs` 核对槽位注册、会话不在项目里时这一行不出现和服务的拒绝。2026-12-09 在隔离副本上用 Vora Agent 自带的 0.2.2-rc.5 运行预览，深浅两种主题目检：首屏新会话的模型菜单里有「用 Codex 对话 · hx-项目乙」，点下后带着草稿打开该项目的 Codex 会话。

## KB-290：对话端点改用 `chatId` 时，别用全局替换改名

- 适用：dsh-assistant 让伙伴与 Codex 会话共用聊天端点，把对话参数从 `partnerId` 改成 `chatId`。
- 现象：对协调器整文件把 `partnerId` 替换成 `chatId`，也替换了伙伴库会话对象上真实存在的字段 `session.partnerId`。`routeFor` 读到 `session.chatId`（不存在），伙伴的 Codex 线程拿不到模型，检查里表现为模型为 `undefined`，与改名毫无字面关联。客户端同样被替换的还有只属于伙伴的端点（`partners/projects/pick`、`partners/projects/set`），服务端仍要 `partnerId`，于是「添加目录」静默失败。
- 做法：改名只改参数和局部变量；数据对象的字段（`session.partnerId`）和只属于伙伴的端点逐个核对后保留原名。改完用 `grep -n "call('partners/[^']*', {"` 列出客户端的全部端点调用，逐个对照服务端端点要的参数名。
- 回归验证：`check-partner-codex-engine.mjs` 覆盖 Codex 线程的模型；`check-partner-settings.mjs` 覆盖 @ 面板里的添加和移除目录。

## KB-291：伙伴库升级版本：`user_version` 加逐版迁移，每版一个事务

- 适用：`core/partners/schema.js` 与 `database.js`；第 2 版加了 `direct_sessions` 表，第 3 版把它换成 `tasks` 并给伙伴补登待切换。
- 做法：新库直接按最新结构建表；旧库读 `user_version`，按 `MIGRATIONS[n]` 从当前版本逐版执行，每一版与写入新的 `user_version` 在同一个事务里，失败时回滚，库不会停在两版之间。比当前支持版本高的库原样拒绝（「版本 N 高于当前支持版本 M」），不降级、不改写。
- 注意：新表通过外键 `ON DELETE CASCADE` 跟随 `sessions` 删除，删会话的旧代码路径无需改动。改已有行含义的迁移（第 3 版的 `pending_switch_json`）只写原本为空的列，并用 SQL 在同一事务里从现有数据推出来，不依赖运行时代码；库外的文件（`direct/` → `tasks/`）在打开时搬，目标已存在就不动。
- 回归验证：`check-partners.mjs` 造第 1 版与第 2 版的库，打开后核对升到第 3 版、数据与文件保留、待切换只补给引擎不一致的伙伴，并核对第 4 版的库被拒绝。

## KB-292：Desktop 登录 DeepSeek 账号后弹出官方引导，盖住设置弹窗、整窗变成拖动区

- 适用：DSH Desktop 0.2.2-rc.5 的 `dsh-client-ui-settings-account`（`DesktopOnboardingEntry` / `OnboardingSurface`），落在 dsh-vora 上。2026-12-09 开发版 Desktop 实测。
- 症状：在设置·模型里登录 DeepSeek 账号后，窗口里什么都点不了、滚不动，设置的关闭按钮也没反应；点下去窗口会跟着移动。画面上是「欢迎使用 DeepSeek Harness / 开始设置」，右边看起来像工作台的部分只是引导页里的预览图（`#root` 已是 `opacity: 0` 且 inert）。
- 根因：账号插件以 `shell.overlay` 的 `desktop-onboarding` 注册 DeepSeek 自己的引导，只要 DeepSeek 账号已登录、`ui-onboarding` 的进度不是 `done` 就显示。它的第一个子节点 `dragBand` 在 macOS 上是铺满窗口的 `app-region: drag`（`inset: 8px`），靠文档顺序在后面、声明 `no-drag` 的节点把可交互区域减掉。设置弹窗已经先 portal 到 body，排在引导前面，它的 `no-drag` 被后来的拖动带盖住，整个窗口都成了拖动区。原生点击和滚动在窗口层就被当成拖动，页面收不到任何事件；CDP 派发的合成事件绕过窗口层，看起来一切正常，所以不能用它判断。
- 规则：Vora Agent 不显示 DeepSeek 的桌面引导，DeepSeek 账号只是接入模型的一种方式。dsh-vora 在 `registerOnboarding` 里以同一 id、`priority: -1` 注册一个返回 null 的条目（`shell.overlay` 是列表槽位，按 id 分格，同格数值小的渲染，KB-263 同理），和替换首次运行步骤一样立即注册。代价：引导完成时写入的偏好（工作步骤展示、用量详细程度、开发者工具）保持默认；`account.desktopOnboardingVisible` 在 Desktop 上停留在初值 true，只影响已被 `settings.launcher` 盖住的 DeepSeek 账户菜单（KB-266）。
- 排查方法：页面里挂捕获阶段的 `pointerdown`/`wheel` 探针，主进程（`--inspect` 端口）记 `BrowserWindow` 的 `move`/`show`/`hide`；真人点击时探针为空、窗口出现 `move`，就是拖动区问题。再遍历元素的计算样式 `app-region`，看哪个 `drag` 节点在 DOM 顺序上排在弹窗之后。
- 回归验证：`check-vora.mjs` 断言替换条目的 id、priority 和注册时机。开发版 Desktop 登录 DeepSeek 账号后不再出现官方引导，设置弹窗可点击、可滚动、可关闭。

## KB-293：主区域外壳整块是窗口拖动区，自带顶栏的伙伴页和产品页必须把自己减掉

- 适用：dsh-theme 的外壳样式（`dsh/shell.js`）与 dsh-assistant 的伙伴页、产品页（`.dshp-partner-panel[data-vora-stage-frame]`）；DSH Desktop 0.2.2-rc.5，macOS。2026-12-09 开发版 Desktop 实测。
- 症状：工作台、内容运营、资讯热点等自研插件页面里，卡片和列表都点不了、滚不动，只有顶栏的标签、按钮还能用。
- 根因：为了让面板上方 40px 的带子能拖动窗口，外壳把 `:has(> [data-slot="main"])[data-global-panel]` 整块设成 `app-region: drag`，再由面板占用者声明 `no-drag` 减掉。原来的减法只写在「没有自带顶栏」的占用者上（`:not([data-vora-stage-frame])`），伙伴页和产品页被排除后自己也没声明，整块内容都成了拖动区。顶栏的按钮和链接靠官方 `base.css` 里「`[data-window-drag]` 内的可交互元素一律 `no-drag`」的规则才还能点。
- 规则：`[data-global-panel] > [data-slot="main"] > *` 一律 `no-drag`，外观（下移 40px、舞台底色）仍只给没有自带顶栏的占用者。自带顶栏的页面在顶栏上标 `data-window-drag`，它在文档顺序上排在面板之后，只把那一行加回拖动。
- 排查方法：同 KB-292，遍历计算样式 `app-region` 找出尺寸接近整个内容区的 `drag` 节点；CDP 合成事件绕过窗口层，测不出这类问题，要用真实输入。
- 回归验证：`check-theme.mjs` 断言拖动规则与占用者的 `no-drag` 同时存在。开发版 Desktop 资讯热点页：真实滚动和点击落到列表条目上，产品顶栏仍可拖动窗口。

## KB-294：产品页的顶栏就是窗口顶带：产品标 `data-vora-band`，宿主管样式

- 适用：所有经 `assistantApps` 注册、带页面组件的产品页（工作台、内容运营、资讯热点、健身饮食）。DSH Desktop 0.2.2-rc.5，macOS，2026-12-09 开发版 Desktop 实测。
- 症状：产品页顶部有两行标题。Assistant 先画一条 40px 的顶带写产品名，下面的面板里产品又画了自己 56px 的实底顶栏，再写一遍产品名。
- 规则：Assistant 不再给产品页画顶带，产品页铺满整个框架（`.dshp-app-frame`）。产品在自己的顶栏上标 `data-vora-band`，标题标 `data-vora-band-title`，同级视图页签的容器标 `data-vora-band-tabs`，顶栏以下的主体标 `data-vora-stage-panel`。顶带行的高度与居中、透明背景、标题字号，以及视图页签的分段控件（轨道、选中块和它在页签间的滑动）由 Assistant 统一给出，面板的 stage 底色、圆角和描边也由它给。尺寸读主题发布的 `--vora-band`、`--vora-band-control` 令牌（50px、28px）；按样式契约，插件只能读取这些令牌，不能自己声明。 视图页签是所有产品共用的一个分段控件：选中块画在页签容器的 `::before` 上，用 `clip-path` 裁到当前页签并以 `clip-path` 过渡滑动；宿主用 MutationObserver 和 ResizeObserver 读当前页签（`aria-selected`、`aria-current="page"`、`aria-checked`）的位置，写进容器的 `--dshp-band-thumb-*` 变量。容器第一次可见时直接落位，之后的切换才滑动；隐藏时清掉位置，再显示不会从旧位置滑过来。
- 坑：
  - 面板的裁剪规则 `overflow: clip` 要写在 `:where()` 里。否则宿主规则的选择器权重更高，会盖掉产品给面板写的 `overflow: auto`，页面滚不动（健身日历、资讯列表都是面板自己在滚）。
  - 顶栏原来在滚动容器里吸顶（资讯热点），要改成顶栏在外、面板滚动。原来的吸顶偏移（`lg:top-14`）也要一起删掉。
  - 主体容器的类名不能复用产品里已有的类名。工作台把主体叫 `wb-panel`，而 `.wb-panel` 本来是页内卡片（1px 实线边框、圆角、surface 底），整块面板于是多了一圈实线，和对话页的面板边缘明显不一样。主体容器起一个新名字（工作台用 `wb-stage`）。
  - 顶带原来是 40px、上内边距 10px，内容中线在 y=25（对准窗口按钮），28px 控件的下沿离面板只剩 1px，看起来偏低。改为 50px、不加内边距：中线仍在 y=25，控件上下各空 11px。官方会话头本身也是 40px 加 10px 上内边距，主题把它改成同样的 50px，对话页与产品页的面板上沿一致。
  - 宿主的 `[data-vora-band-tabs]` 会写 `display`，会盖掉产品写在同一元素上的响应式显隐（资讯热点的 `hidden lg:flex`），显隐要放在外层包裹上。
- 回归验证：`check-assistant.mjs` 断言宿主不再画 `dshp-stage-band`，并断言顶带行居中、分段轨道、选中块的裁剪与滑动和位置追踪；`check-theme.mjs` 断言 `STAGE_BAND` 与会话头的高度。

## KB-295：插件写了 `scrollbar-width: thin` 或 `scrollbar-color`，主题的滚动条就管不到它

- 适用：dsh-theme 的全局滚动条（`dsh/scrollbar.js`）与所有插件的滚动区域；DSH Desktop 0.2.2-rc.5（Chromium 121 以后）。
- 症状：同一窗口里有的滚动条细而淡，有的是系统默认的粗条或别的颜色，主题改 `::-webkit-scrollbar` 对它们不起作用。
- 根因：Chromium 121 起，元素的 `scrollbar-width` 不是 `auto` 或 `scrollbar-color` 不是 `auto` 时，就改用标准滚动条属性绘制，忽略该元素的 `::-webkit-scrollbar*` 样式。官方外壳的滚动条全部走 `::-webkit-scrollbar`，读 `--dsh-scrollbar-thumb`、`-thumb-hover`、`-width`、`-thumb-border`、`-track-margin` 变量，官方组件在自己的类上改这些变量。
- 规则：滚动条只由主题决定。主题在 `:root body *` 上设这组变量（权重高于官方组件的单个类），滚动中的元素由主题标 `data-vora-scrolling` 才给滑块上色，停下 0.9 秒后撤掉；横向轨道另把 `margin-block` 换成 `margin-inline`。插件里不写 `scrollbar-width: thin` 和 `scrollbar-color`；要藏滚动条仍写 `scrollbar-width: none`，它不受影响。
- 回归验证：`check-theme.mjs` 断言变量规则、滚动标记的加上与清除；`check-style-contract.mjs` 拒绝插件源码里的 `scrollbar-width: thin` 与 `scrollbar-color`。

## KB-296：Codex 线程不指定型号就用 `~/.codex/config.toml` 的型号，和输入框显示的不一致

- 适用：dsh-assistant 的 Codex 引擎（`core/codex/engine.js`），真实 Codex app-server，ChatGPT 账号登录。
- 症状：输入框显示 GPT-6-Luna，发出后报「The 'gpt-6.2-astra' model is not supported when using Codex with a ChatGPT account」。
- 根因：会话路由里没有存型号（用户没在菜单里改过）时，`thread/start` 和 `turn/start` 不带 `model`，app-server 按 `~/.codex/config.toml` 的 `model` 与 `model_reasoning_effort` 跑；输入框却显示 `model/list` 里标了 `isDefault` 的那个。两边各取各的默认值。
- 规则：开线程和每一轮都显式带上实际要用的型号与推理强度（`runningRoute`）：路由里有就用路由的，没有就用 `model/list` 的默认型号和它的默认推理强度，与输入框显示的同一个来源。不依赖用户本机 Codex 配置里的默认值。
- 新对话首屏的插件控件：`conversation.hero.options` 槽位随首屏挂载、随首屏卸载，组件从自己的锚点找到 `[data-conversation-content]`，再用槽位锚点定位品牌行（`:has(> * > [data-slot="conversation.hero.brand.mark"])`）和输入栈（`:has(> [data-slot="conversation.composer.bar"])`），用 Portal 放进去；不用宿主的哈希类名。槽位座位带行内 `display: contents`，隐藏宿主输入卡要 `!important`。dsh-theme 隐藏品牌行里除品牌标志外的子元素，插件放进去的元素标 `data-vora-hero-side`。
- 首条消息之前的会话：草稿在 `tasks/list`（原 `direct/list`）里不出现，首条消息发出后才列出。发出后立即打开它时，若在消息落库前有一次列表刷新，会把它从列表挤掉，面板因此回退或卡在「正在读取对话」。客户端在发送完成前把这条任务保留在列表里（`startingTask`），发送结束后再按 Host 的列表为准。2026-12-10 起首屏不再有 Vora / Codex 分段控件，宿主输入卡总被任务输入框取代（KB-297）。
- 回归验证：`check-partner-codex-engine.mjs` 断言没有路由型号时用列表默认型号与推理强度；`check-partner-codex-switch.mjs` 断言草稿只在首条消息后列出；`check-assistant.mjs` 断言 `home` 的读写与 `navigation/set` 参数、`conversation.hero.options` 注册、`assistantCodex.chooseHome` 与侧栏「+」。2026-12-09 开发版 Desktop 真实 Codex 发送，会话日志型号为 `gpt-6-luna`。

## KB-297：新对话只开任务：宿主的工作区树和输入卡整个让位，不再逐个藏会话

- 适用：dsh-assistant 的侧栏（`sidebar.workspaces`）与新对话首屏（`conversation.hero.options`）；DSH Desktop 0.2.2-rc.5。2026-12-10 任务结构（partners-plan §4.3）。
- 做法：插件导航以官方 entry 的 `store`、`inject`、`locale` 注册到同一槽位，官方 Workspace Browser 不再实例化；项目就是 `workspaces.list` 的条目（`path`、`title`），加文件夹用 `uiWorkspace.pickDirectory()` 加 `workspaces.create({ path })`，和宿主自己的「添加项目」同一条路。首屏总是隐藏宿主的输入卡、上下文行和输入坞，换成任务草稿的输入框。宿主会话不是任务，于是不用再维护「要从官方树里藏起来的会话」：`partners/list` 的 `engineSessionIds`、读退役 Main `state.json` 的 `retiredMainSessionIds` 都已删掉。
- 开新任务带目标：新对话的入口（顶部「新对话」、项目行的「+」、对话组的「+」、`assistantTasks.startNew`）都先记下「文件夹 + 引擎」和一个递增序号，再调 `uiWorkspace.startSession()`；首屏组件以序号作 key 重挂草稿，同一目标再点一次也会回到干净的草稿。宿主快捷键直接开会话时沿用上次的目标。
- 坑：任务在第一条消息前没有标题，DSH 的 `sessionController.rename` 拒绝空标题（`session/title-invalid`），对话任务一上来就在 DSH 上起步时发送直接失败；协调器给引擎会话的名字在任务没标题时用「新任务」。Codex 不改名，所以只在 DSH 上暴露。
- 坑：任务在 DSH 上要保留全局 `AGENTS.md` 和项目说明链，伙伴才要滤掉；项目说明以 `source.kind === 'agent-instructions'` 的用户消息进入模型输入，不在 system 里，检查时要看输入而不是系统提示。
- 坑：`scope.get('uiWorkspace', false)` 在没有声明 `uiWorkspace` 的 `ctx.inject([...])` 作用域里取不到，实机上「添加文件夹」整个不出现；测试沙箱的 `get` 什么都给，掩盖了它。宿主服务只在声明了它的作用域里用，要给别处用就从那里发布出去（这里和 `startSession` 一起经 `hostNav` 发布 `pickDirectory`）。测试的作用域模拟不提供 `get`。
- 坑：交接文字原来只为伙伴写（「这条主任务」「用 history_search 查原文」「### 伙伴」），任务没有伙伴工具，引擎会去找不存在的工具。`buildHandoff` 按 `subject`（`partner` / `task`）换措辞，协调器按会话有没有伙伴传。
- 坑：首屏的「对话 / 项目」菜单 portal 到 body，DOM 不在输入框里，React 事件却沿组件树冒泡到输入框外壳的 `onMouseDown`（「点在框上空白处就聚焦输入框」）。它把焦点抢回输入框，Radix 菜单把焦点离开当成点在外面，在 `click` 之前就关了，`onSelect` 从不触发：点哪一项都没反应。外壳只处理 DOM 上真在框里的按下（`event.currentTarget.contains(event.target)`），不靠逐个列出要放过的角色或类名。排查：页面上挂捕获阶段的 `pointerdown`/`pointerup` 探针，看到菜单在 `pointerup` 前已是 `closed`，就沿菜单 DOM 的 React fiber 往上找带 `onMouseDown`/`onPointerDown` 的祖先。
- 坑：首屏输入框等 `tasks/draft` 返回才渲染，而宿主的输入卡在首屏挂上时就已藏起，中间几帧整块没有输入框，标志靠垂直居中掉下来再弹回：每点一次「新对话」、每切一次「对话 / 项目」都闪一下。草稿在第一条消息前每个「文件夹 + 引擎」固定一份（`registry.taskDraft`），所以按这个键缓存上次拿到的草稿，挂载时直接用；没缓存的目标先留着上一个输入框，新草稿到了再换。发出第一条后删掉该键的缓存。排查：窗口在后台时 rAF 和计时器被节流，用 `MutationObserver` 记录每次提交时首屏标记和 `.pc-draft` 是否同时在场，出现「有首屏、无输入框」就是空帧。
- 回归验证：`check-assistant.mjs`（导航取代官方树、`assistantTasks`、新对话目标与文件夹选择）、`check-partner-codex-switch.mjs`（对话任务在 DSH 上起步、项目任务的项目说明）、`check-partner-chat.mjs`（输入框外壳不响应 portal 出去的按下）。2026-12-10 开发版 Desktop 实测：首屏菜单能在「对话」和项目之间切换；项目组或项目行折叠时新建项目任务会展开并选中；删除当前任务后回到新对话首屏。

## KB-298：把插件设置分到宿主的多个设置页：一个面板槽只能有一处声明，每页各声明一个

- 适用：dsh-hub 的设置页注册（外观、个性化、语音通话、插件页签），DSH Desktop 0.2.2-rc.5。设计见 [Hub](../../archive/hub.md#设置页)。
- 坑：插件面板原来只有 Hub 卡片声明的 keyed 子槽 `dsh-plugins.panel`。把同一张卡片放到外观、个性化、语音通话各页时，若几个注册都在 `children` 里声明 `dsh-plugins.panel`，槽位只认第一处声明，其余页的面板不渲染，`renderSlot` 还会报「slot is not declared by this entry's children」。做法：每一页声明自己的子槽 `dsh-plugins.panel.<settingsPlacement>`，插件按 `dsh.meta.settingsPlacement` 注册到对应的那一个；`check-hub.mjs` 核对声明、位置与注册三者一致。
- 坑：宿主的导航是 `settings.section` 条目原样投影出来的，用同 id、低 priority 「盖住」一个上游页面并不会少一行，反而多出一行同名导航。要移走上游的页（DeepSeek「账号与余额」）或把上游的行挪到别的页（主题模式、字体、Agent 预设、更新渠道），只能改上游注册（补丁 `settings-layout`），插件侧做不到。
- 坑：locale 命名空间每种语言只能注册一次，插件无法覆盖上游导航文案（「模型」改「模型供应商」等），同样要走上游补丁。
- 坑：上游页内行（`settings.general.item` 等）由宿主的偏好行样式绘制，插件插进去的行要照它写（flex 两端、16px 上下内边距、0.5px `--dsw-alias-border-l2` 分隔、标题 14/20、说明 12/18 secondary），控件用 `@deepseek-ai/dsh-client-ui-primitives` 的 `Switch`、`Button`（构建时为外部依赖），否则和相邻的上游行对不齐。检查脚本加载 Hub 客户端时要给这个包一个替身。
- 回归验证：`check-hub.mjs`（各页子槽声明、导航图标、插件页分组、隐藏插件、独立页卡片常开、更新日志页的渠道槽、通知占位行）、`check-theme.mjs`（壁纸面板在外观槽）；上游 `ui-settings-*`、`ui-theme`、`ui-agent-preset` 测试随补丁更新。2026-12-10 开发版 Desktop 明暗两套逐页截图核对：七页导航与图标、通用页账号行与通知占位、外观页 Vora 主题卡片、个性化页两块间距、插件页分组与「DSH 内置」页签、更新日志页渠道行。
- 坑：页内槽位的座位是行内 `display: contents`，给座位写 `gap` 不起作用（个性化页两块贴在一起）；间距写在座位外的列容器上。

## KB-299：让官方界面用 Vora 的圆角刻度：令牌在主题里映射，写死的值打补丁，胶囊写全圆

- 适用：dsh-theme 的 `CONTRACT_CSS` 与 `radius-scale` 上游补丁，DSH Desktop 0.2.2-rc.5。规则见 [DESIGN.md](../../../DESIGN.md) §4。
- 事实：官方刻度 `--dsw-radius-xs/sm/md/lg` 是 4、8、12、16，与 Vora 相同；只有 xl（20）和 panel（28）不同，设置弹窗、Modal、反馈弹窗和会话输入框读 panel。它们声明在 `:root`（`ui-theme/src/styles/base.css`），主题在 `body` 上重新声明即可盖住，不必进 `overrideTokens`（那一层只收带明暗两值的颜色令牌）。
- 坑：官方文本输入框和按钮共用 md，无法只靠映射让输入框变 10px；做法是在 `base.css` 新增 `--dsw-radius-input`、`--dsw-radius-composer`（取上游原值 12px、28px），`Input`、`ConfigField`、设置表单输入框与会话输入框改读它们，主题再指到 10px、20px。令牌必须声明在 `base.css`：上游的 `radius-styles.client.spec.ts` 只认那里声明过的 `--dsw-radius-*`，引用别处的令牌会被当成拼错。
- 坑：官方的超椭圆（`corner-shape: superellipse(1.5)`）会把按半高写的胶囊（28px 高写 14px）画成圆角方块；胶囊要写 999px 并配 `corner-shape: round`，圆钮写 50%。
- 回归验证：上游 `ui-theme/tests/radius-styles.client.spec.ts`、`corner-shape-styles.client.spec.ts`（50% 与 999px 必须配 `corner-shape: round`）；`check-style-contract.mjs` 扫插件与 `packages/client`、`apps/desktop/renderer` 的样式表，拒绝刻度外的半径（4px 以下的细线与标记、≥ 99px 的全圆除外）；`check-theme.mjs` 断言四个映射和 well 令牌已退役。实验包（`packages/experimental`）与扩展不在产品里，不检查。

## KB-300：插件自带的可执行文件：安装包里要从 `app.asar` 解包，二进制构建时编译、不入库

- 适用：dsh-content 的内容解析器 `native/content-parse/` 与连接窗口程序 `native/`，以及以后任何插件自带的本机程序；electron-builder 打包的 Vora Agent。设计见[内容运营 · 下载程序](../../features/content.md#下载程序)。连接窗口程序已于 2026-12-27 删除，官方页面改为应用内显示（KB-393）。
- 坑：安装包里预装插件在 `app.asar` 里，`child_process.spawn` 不能启动 asar 内的文件。做法：`apps/desktop/scripts/electron-builder-config.mjs` 的解包列表加 `**/node_modules/@dsh-plugins/*/native/**/*`（`VORA-PATCH(plugin-native)`），Host 解析程序路径时把 `app.asar` 换成 `app.asar.unpacked`；连接窗口程序原来也有同样的问题，一并改了。
- 规则：Go 二进制是构建产物，不入库。`build:clients` 只编译本机平台供开发；`pack-plugins` 在暂存目录里为 darwin-arm64、darwin-x64、win32-x64 交叉编译（`CGO_ENABLED=0 -trimpath -buildvcs=false`）。每个平台目录写 `manifest.json`（目标、源码哈希、二进制 SHA-256），源码哈希没变且二进制校验通过就跳过编译；Host 启动前按清单校验，对不上就不启动。
- 坑：第三方声明要按目标系统分别收集：`go list -deps` 的结果随 `GOOS`/`GOARCH` 变化，`golang.org/x/sys` 只在 Windows 构建里出现，在 macOS 上跑一次会漏掉它。找不到许可证文件的模块直接让构建失败，不生成不完整的声明。
- 回归验证：`node native/build-parse.js` 与 `pack-plugins` 生成三个平台目录和 `THIRD_PARTY_NOTICES.txt`；CI 的检查、打包和插件任务都装 Go，检查任务跑 `go vet ./...` 与 `go test ./...`。2026-12-12 开发版 Desktop 实测解析哔哩哔哩链接与素材卡片上的抖音作品；安装包里的解包路径还没在签名安装包上实机验证。

## KB-301：页面级模式的 Esc 要在捕获阶段处理，否则宿主先把整个产品页关掉

- 适用：dsh-assistant 承载的产品页（内容运营等），DSH Desktop 0.2.2-rc.5。
- 症状：内容解析的下载选择模式里按 Esc，模式退了，整个内容运营页面也关了。
- 根因：宿主关闭产品页的 Esc 监听也挂在 `window` 的冒泡阶段，且先注册，先于插件执行；插件在自己的监听里 `preventDefault` 已经晚了。
- 规则：产品页里「先退出页内模式」的 Esc 处理挂在 `window` 的捕获阶段（`addEventListener('keydown', fn, true)`），消费后 `preventDefault`，宿主的处理会跳过 `defaultPrevented`。弹窗、菜单里的 Esc 交给 Radix，模式处理在事件目标位于 `[role="dialog"]`、`[role="menu"]` 内时不动。
- 回归验证：2026-12-12 开发版 Desktop 实测：下载选择模式与记录多选模式按 Esc 只退出模式，产品页留在原处；没有模式时 Esc 照常关闭产品页。

## KB-302：迁入 Vora Pick 解析器的几处行为差异

- 适用：dsh-content 的 `resolver/`（Go）与解析视图。
- 坑：各平台的链接是分开几轮提取的（抖音、TikTok、其余平台各一轮），拼起来的顺序与粘贴顺序无关，多条链接的记录顺序会颠倒。提取结束后按每条链接在原文里的位置排序；通用提取返回的 `RawInput` 是整段粘贴文本，所以位置按 `RawInput`、`URL` 及去掉协议的 `URL` 依次查找，整段原文本身不算。
- 坑：适配器的 `FusedText` 是「标题 + 换行 + 描述」，当正文展示会把标题重复一遍；哔哩哔哩空简介返回「-」。记录的正文只取 `Body`，不含字母或数字的描述视为没有正文。
- 坑：插件检查脚本的 RPC 桩对没登记的端点返回状态数组，记录列表读到的是 `undefined`。客户端读 `parse/records` 时先校验 `records` 是数组，不是就当作读取失败给出重试，不让一个形状不对的响应把页面弄崩。
- 坑：内容变长、出现滚动条时整列向左跳几像素。素材与解析共用的滚动区 `.org-social-main` 写 `scrollbar-gutter: stable`。
- 回归验证：`go test ./cmd/...` 的 `TestExtractKeepsPasteOrder`；`check-content-client.mjs` 提供 `parse/records` 桩；2026-12-12 实测两条链接按粘贴顺序出现、哔哩哔哩记录不再显示重复标题和「-」。

## KB-303：SVG 虚线跑马灯：偏移要带长度单位，一段虚线加间隔正好一圈，各层带自己的偏移

- 适用：dsh-content 解析记录行的绕边光（`parse-client.js` 的 `Orbit`），以及以后任何用 `stroke-dasharray` + `stroke-dashoffset` 绕闭合路径跑的光带。
- 症状：光停在左上角一小段不动；修好动起来之前，还会在路径起点附近缩没再整段冒出，三层羽化光带一圈比一圈错开。
- 根因一（不动）：关键帧写 `stroke-dashoffset: calc(var(--lead) - var(--perimeter))`，自定义属性是无单位数字，Chromium（DSH Desktop）不在两端之间插值，动画按离散值处理，光停在一个位置。偏移写成长度 `calc((var(--lead) - var(--perimeter)) * 1px)` 才连续变化。
- 根因二（断圈）：`stroke-dasharray: dash perimeter` 的图案周期是 `perimeter + dash`，动画只走 `perimeter`，到圈尾虚线滑出终点而起点没有接上。间隔写 `perimeter - dash`。
- 根因三（错层）：关键帧只写 `to`，各层从不同的内联偏移走向同一终点，速度不同。各层偏移放进 `--lead`，`from` 和 `to` 都以它为基准。周长按实际 `rect` 的宽高（扣掉描边内缩）算，与 `pathLength` 一致。
- 回归验证：2026-12-13 在开发版页面里用同一组 SVG 对照：无单位写法 0.7 秒后计算值已是终点 `calc(-518px)`（离散），`* 1px` 写法为中间值 `-207px`；`npm run check` 通过。实际解析一条链接时的观感由用户在 Desktop 里确认。

## KB-304：列表里每项都带 `backdrop-filter`，整个窗口会按块丢画面、频闪

- 适用：DSH Desktop（Electron，macOS）上铺着壁纸的产品页；dsh-content 的素材卡片悬停按钮、解析记录行的类型角标、详情里的媒体角标。
- 症状：素材页切换网格/瀑布流后，卡片、筛选条、页头和主导航大片消失又出现，有时整屏变黑，持续闪烁。
- 根因：每张卡片的「解析」悬停按钮都带 `backdrop-filter: blur(10px)`，平时 `opacity: 0` 仍是独立合成层，要读回下面的壁纸。几十个这样的层叠在整窗壁纸上，GPU 合成撑不住，整个窗口按块丢画面；切换布局时 FLIP 动画让所有卡片同时变换，问题更容易触发。
- 规则：毛玻璃只用于同时只出现一两个的浮层（菜单、Toast、预览里的箭头和控制条）。每张卡片、每行记录都重复出现的媒体角标和按钮，用 `--org-media-overlay` 半透明底，不加 `backdrop-filter`，与素材卡的类型角标一致。
- 排查方法：经 CDP 统计计算样式 `backdropFilter !== 'none'` 的元素数量，注入一条样式关掉可疑规则后连续截图对照；关掉稳定、恢复即复现，才算定位到根因。
- 回归验证：2026-12-13 开发版 Desktop 经 CDP 对照：39 张卡片带毛玻璃时连续截图出现整块空白和整屏黑帧，覆盖为 `none` 后 8 帧全部稳定；`npm run check` 通过。重启后的新实例只有 20 张卡片时，旧规则也不触发，切换布局 56 帧均正常，所以复现要在卡片多、运行较久的窗口里做。

## KB-305：jsdom 检查里断言节点为 `null` 失败，报错格式化会吃光内存，看着像死循环

- 适用：`scripts/check-*-client.mjs` 这类用 jsdom 挂真实 React 组件的检查。
- 症状：检查停在某一步不动，几十秒内内存涨到 10 GB，被系统以 137（Killed: 9）结束；计时器和信号诊断报告都不触发，像同步死循环。
- 根因：`assert.equal(document.querySelector(...), null)` 失败时，`assert` 要把实际值（一个 jsdom 节点）格式化进报错。React 挂载的节点带着 fiber 和整棵 DOM 的引用，`util.inspect` 会把整个对象图展开。2026-12-14 的这次，起因是新的「解析记录」小窗标了 `role="dialog"`，又常驻在 DOM 里，「扫码弹窗已关闭」那条断言就失败了。
- 规则：悬停展开、没有焦点管理的常驻面板不标 `role="dialog"`，用带 `aria-label` 的 `section`；页面的按键处理和检查都把 `[role="dialog"]` 当作「有弹窗开着」。检查卡死并且内存猛涨时，先怀疑某条节点断言失败了：在可疑断言前打印节点的 `className`，然后 `process.exit`，不要先去找死循环。
- 回归验证：把小窗临时改回 `role="dialog"`，用探针打印断言前剩下的对话框，结果是 `org-dock-window`，进程正常退出；改为 `section` 后 `npm run check` 通过。

## KB-306：嵌在宿主页面里的输入框，弹窗要挂到整窗的图层上

- 适用：dsh-assistant 里不占满面板、而是嵌进宿主布局的组件，例如新对话首屏的任务输入框（`HeroTask` → `DraftComposer`）。
- 症状：首屏切到 Codex 模型时，「换到 Codex？」确认框只露出标题，说明和按钮被裁掉，遮罩只是横过页面的一条；图层 Portal 进 `document.body` 后，新对话页在 macOS 与 Windows 上均无法按住顶部拖动窗口。
- 根因：弹窗经 `PortalContainer` 挂进最近的 `.dshp-partner-panel`，`.pc-scrim` 和 `.pc-dialog` 都按它绝对定位、居中；整页面板里这个元素就是整个窗口，首屏里它却是只有输入框那么高的一条。另一方面，Electron 计算窗口拖拽区只看元素几何位置和 DOM 顺序、不看 `pointer-events`；macOS（`base.css`）和 Windows（`windows-titlebar.js`）都把 `body > :not(#root)` 设为 `no-drag` 且带 `#root` 的 ID 优先级，排在 `#root` 后面的全屏图层会把整窗的拖拽区全部扣掉。
- 规则：嵌在宿主里的组件由调用方提供一层 `position:fixed; inset:0` 的 `.dshp-partner-panel` 图层（Portal 进 `body`，带面板令牌，`pointer-events:none`，子元素恢复），作为 `PortalContainer`；组件自己不再拿身边的小元素当容器。该整窗图层必须同时声明 `-webkit-app-region: initial !important`（只能写 `initial` 而非 `none`，当前 Electron 会把 `none` 算成 `no-drag`；且必须加 `!important` 才能压过 `body > :not(#root)` 的 ID 优先级），并给直接子元素 `.dshp-hero-layer > *` 声明 `-webkit-app-region: no-drag`，保证空白时不抵消窗口拖拽，弹出菜单、遮罩和对话框时仍不可拖且可点击。
- 回归验证：`check-assistant` 断言首屏渲染了 `dshp-hero-layer`，且图层本身 `-webkit-app-region:initial!important`、直接子元素 `-webkit-app-region:no-drag`；在 Chromium 里把面板压成 190px 高，遮罩仍是整窗 1200×760，弹窗完整居中；Windows Electron 桌面端实测新对话页顶栏与侧栏顶部可拖、菜单与「换到 Codex？」确认框可正常点击。

## KB-307：走真实 HTTP 的核验用例，确认窗口不能只给十几毫秒

- 适用：`HomeControl` 这类「发指令后在 `verifyMs` 内连续读到 `stableReads` 次目标状态才算确认」的逻辑，以及检查脚本里用本机 HTTP 服务模拟 Home Assistant 的用例（`check-home-climate`）。
- 症状：本机串行一直通过，CI 的 macOS runner 上偶发失败（2026-12-14 的 v0.1.5 断在「stop before swing」，写入次数多一条）。本机并行 40 份把 CPU 压满能复现：40 次里 16 次失败，多数是该确认的操作返回 `unconfirmed`。
- 根因：用例把核验窗口设成 `verifyMs: 15`、`pollMs: 3`。机器一忙，单次 HTTP 往返就超过 15ms，窗口里凑不齐两次稳定读数，确认结果随负载变化。产品默认是 12 秒窗口、500ms 轮询，不受影响。
- 规则：用真实 HTTP 往返的用例，核验窗口留到数百毫秒（现为 `verifyMs: 300`），轮询间隔可以保持很短。等不到确认的反向用例会把整个窗口等完，所以窗口不必更大。用假 `fetch` 的用例没有这个问题，可以保持毫秒级窗口。
- 回归验证：改后并行 40 份 0 失败，单次约 1.7 秒；其余家居检查各并行 30 份也都是 0 失败。

## KB-308：Codex 线程的审批策略要靠重新加载线程来换，不能每轮带沙箱策略

- 适用：`core/codex/engine.js` 里按审批方式（`ask` / `auto` / `full`）给 Codex 线程下发 `approvalPolicy`、`approvalsReviewer`、`sandbox`；2026-12-14 做三档审批时确定。
- 契约：`thread/start` 和 `thread/resume` 的 `sandbox` 是模式名（`workspace-write`），线程会带上用户 `config.toml` 里 `sandbox_workspace_write` 的细节（联网、额外可写目录）。`turn/start` 的 `sandboxPolicy` 是完整策略对象（`{ type: 'workspaceWrite' }`），覆盖后这些细节全部丢掉，并且对线程是粘性的。已加载的线程保留打开时的策略；没有跑过一轮的线程没有 rollout，不能 `thread/resume`。
- 失败方案：照 Cindy 每轮都带 `approvalPolicy` 和 `sandboxPolicy`。Cindy 自己管理可写目录所以没问题；我们的伙伴线程沿用用户的 Codex 配置，这样做会让配置了联网的用户每条联网命令都被询问。
- 规则：换档只把句柄标成过期，下一轮 `load()` 重新算线程参数，策略和加载时不同就 `thread/unsubscribe` 后冷 `thread/resume`。只有「线程还没跑过一轮、换过档」这一种情况在第一轮的 `turn/start` 里带策略，保证完全访问不会比用户的选择多活一轮；这一轮结束后线程有了 rollout，下一轮照常重新加载。`auto` 只在 `account/read` 返回 `chatgpt` 账号时提供，审查器走的是官方登录的路由。
- 运行中的一轮（2026-12-24，Codex 0.180 实测）：上面的规则只管下一轮。用户常在发出消息后才换档，只标过期会让这一轮继续问用户，而界面已经显示「帮我批准」。实验接口 `turn/settings/update` 能只对这一轮换 `approvalsReviewer`，`ask` 与 `auto` 互换都立即生效，返回 `applied`；这一轮已经结束时返回 `targetUnavailable`。它不接受 `approvalPolicy` 和 `sandboxPolicy`（按未知字段拒绝），所以进出 `full` 只能等下一轮；已经发出的批准请求，和换档时正在进行的那次模型请求产生的命令，仍归原来的审批人（实测会再问一次，之后的都归新审批人；`thread/guardianReview` 只收空闲线程，补不上，也不能不经审查就放行）；它不改线程设置，下一轮照旧要重新加载。请求失败时不知道 Codex 有没有换成，句柄把这一轮的审批人记为未知，下次换档一定再发一次。旧版 Codex 没有这个接口时报错，按「下一轮生效」处理。
- 回归验证：`check-partner-codex-engine.mjs` 直接起一条线程，依次断言：完全访问开线程的策略、首轮前改回 `ask` 时首轮带 `workspaceWrite`、第二轮重新加载且不再带策略、档位不变不重载、`auto` 的审查者、未知档位按 `ask`；运行中换档的几种情况：刚发出还没拿到轮次 ID、连续快速换档、进出完全访问、不支持该接口的 Codex。`check-partner-engine.mjs` 在真实 DSH 会话上断言换档立即切预设、别处改过预设后下一轮被改回。

## KB-309：宿主的默认型号不代表能用，新对话要按「来源列得出」选引擎

- 适用：`dsh/partner-rpc.js` 的 `tasks/draft`、`core/engine/settings.js` 的 `startEngine`，以及任何拿 `agentDefaultModel.currentSelection()` 当默认值的地方。
- 契约：宿主的 `llm-deepseek` 带一份内置型号目录，`agentDefaultModel.currentSelection()` 在用户没选过时返回其中的 `deepseek/deepseek-flash`，不看有没有登录或密钥。没登录时 `llm.listProviders()` 里没有这个 provider，所以引擎目录的 `fallback` 指向一个 `sources` 里不存在的型号。
- 症状：没登录 DeepSeek、只登录了 Codex 的用户，新对话输入框默认显示 `deepseek-flash`（找不到显示名，露出的是 ID），型号选择器里却只有 Codex 一组。
- 规则：判断一个引擎能不能接新对话，看它的 `fallback` 是否被自己的某个来源列出。草稿没人选过引擎和型号时，默认引擎列不出就改开到第一个列得出的引擎；先只问默认引擎，列不出才问其余引擎，不让每次打开首屏都等所有引擎的目录。
- 边界：选了型号的对话不动；改型号会写一条提示行，草稿从此算正式任务，不再经过这条规则。伙伴的固定对话不走草稿，仍按伙伴自己的路由。
- 回归验证：`partner-settings-contracts.mjs` 接入第二个脚本引擎，断言默认引擎列不出时同一份草稿移过去、都列不出留在默认、指定了引擎的照指定、选过型号的不动。

## KB-310：Windows 插件初始化与 Codex 发现

- Windows 下 `process.getuid` 缺失，目录执行 `chmod(0700)` 后仍可能读回 `0666`。启动时校验失败会让插件在注册 RPC 前退出，客户端 POST 可能收到静态资源处理器的 405。排查时先检查各插件初始化与带认证的 RPC 结果。
- 保存设置时，Windows 同步临时文件再原子替换，避免对目录执行会返回 EPERM 的同步。macOS 保留目录同步。文件和目录仍需分别检查类型与链接。
- Codex 的无 shell 传输不能直接启动 npm 的 `codex.cmd`，会收到 `spawn EINVAL`。Windows 桌面版在 `%LOCALAPPDATA%\OpenAI\Codex\bin` 下可同时存在多个版本，忽略暂存目录，优先选择修改时间最新的可执行文件。
- 运行 `node vora/scripts/check-desktop-platform.mjs` 检查目录、登录状态和显示设置读写、链接拒绝与程序发现。在隔离的桌面配置下另验伙伴、模型目录、工作台及内容运营，区分未配置凭据的空模型目录和接口未注册。

## KB-311：Windows 内容运营连接窗口验收（已失效）

独立的 WebView2 连接窗口已于 2026-12-27 删除，登录改在应用窗口里显示官方页面，见 KB-393。

## KB-312：Windows 桌面顶栏验收

Windows 预加载脚本在根元素标记 `data-windows-titlebar`，菜单是独立的 `data-windows-menu` 宿主。侧栏折叠按钮与品牌标记共用一行，隐藏整行会同时隐藏按钮。Electron 的页面截图不包含系统窗口按钮，验收时用 `navigator.windowControlsOverlay.getTitlebarAreaRect()` 核对最右侧可点击控件的位置。另验收起、展开侧栏和打开右栏后的布局。插件管理页会测量标题行再定位，测量副本和可见行需保留相同的左右内边距。

## KB-313：插件拿到的技能注册表只看得到内置技能

- 适用：Vora Agent Desktop 0.1.5（DSH Desktop 0.2.x）里由插件 `ctx.inject(['skills'])` 拿到的注册表；落在 dsh-skill-map。
- 现象：`registry.snapshot({ cwd })` 无论传家目录、`/tmp` 还是不传，都只返回 `source: bundled` 的内置技能；`~/.agents/skills` 和 `$DSH_HOME/skills` 里的技能一个都没有，尽管 skill-filesystem 的默认根目录包含它们、插件自己用 `fs` 能读到。
- 规则：插件要回答「Vora Agent 的全局层能用哪些技能」时，按 skill-filesystem 的默认根目录判断（`$DSH_HOME/skills`、`~/.agents/skills`），不问注册表。项目里的 `.agents/skills`、`.dsh/skills` 只在该项目的会话里生效。
- 排查方法：插件 Host 的 `console.error` 不进应用日志，Host 也不能写会话暂存目录；把调试输出写到插件自己的数据目录（`DSH_PLUGINS_HOME` 下）。在 Host 里 `await import('node:fs')` 失败，要用静态导入。
- 附带现象：失败信封缺 `details.issues` 时（KB-021），Desktop 页面上只显示 `connection: invalid server-response failure`，看不到插件写的中文报错；无参调用若发 `undefined` 作 payload，页面上是 `invalid client-request message`，无参也要发 `{}`。
- 回归验证：`scripts/check-skill-map.mjs` 断言通用目录里的副本算「Vora Agent 能用」、每个失败信封带 `issues: []`；2026-12-16 隔离实例（`DSH_HOME`、`DSH_PLUGINS_HOME`、`--user-data-dir` 都指向临时目录）实测「Vora Agent 能用」为 66，与通用目录数量一致。

## KB-314：Windows 插件热更新代理、tar 解包与技能地图路径/链接契约

- 适用：Windows x64 下的插件热更新（`dsh-hub/dsh/plugin-updates.js`、`apps/desktop/src/product-plugin-updates.ts`）与技能地图（`dsh-skill-map`）；2026-12-16 在 Windows 11 实机开发版与线上 `update-feed` 实测验证。
- 热更新代理与解包：Host 内为规避 undici 背压崩溃改用原始 `node:http(s)`（KB-282），默认既不读取 `HTTPS_PROXY`/`HTTP_PROXY`，也不读取 Windows WinINet 系统代理，在依赖系统代理访问 GitHub Release 资产的环境里会超时或极慢；应在非回环请求时解析环境变量代理或注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings`（`ProxyEnable`/`ProxyServer`/`ProxyOverride`），HTTPS 走 HTTP `CONNECT` 隧道并在建连后撤销隧道超时。解包 tarball 在 Windows 必须固定调用 `%SystemRoot%\System32\tar.exe`（内置 bsdtar），避免 `PATH` 中 Git/MSYS2 GNU `tar` 把盘符路径当作远程主机名。启动期 `applyStagedPluginUpdate` 的目录 `renameSync` 与 `rmSync` 需对 Windows 瞬时 `EPERM`/`EBUSY`/`EACCES` 做短重试，并用 `lstatSync` 识别悬空 junction。
- 技能地图链接与路径：Windows 未开开发者模式时 `fs.symlinkSync` 建目录软链报 `EPERM`，须使用绝对目标的 `junction`；跨盘符进回收站/恢复时 `renameSync` 报 `EXDEV`，须回退到复制加删除。`git checkout` 须加 `-c core.autocrlf=false`，否则默认 `core.autocrlf=true` 会把检出文件转成 CRLF，导致 `updates.js` 本地 blob SHA-1 与上游 LF 树对象永久失配。`git ls-files`/`ls-tree`、父子嵌套判断与 `~/.agents/skills` 前缀比较须统一正斜杠；`projectRoots` 切分须保留盘符冒号；Windows 单测隔离 `os.homedir()` 必须同时设置 `USERPROFILE` 与 `HOME`。
- 回归验证：`scripts/check-hub.mjs` 覆盖 Windows 代理表解析、`NO_PROXY`/`ProxyOverride` 与代理转发；`apps/desktop/tests/product-plugin-updates.spec.ts` 覆盖悬空 junction 替换；`scripts/check-skill-map.mjs` 在 `win32` 全量 17 项通过（含盘符分隔、`tilde`/`full` 往返与子目录 git 跟踪）；无代理环境变量实测走系统代理拉取并切换全部 8 个 0.1.7 正式 tarball，开发版桌面实机验过「技能地图」`~/` 路径与 Vora Agent junction 装卸。

## KB-315：Windows 下 Codex 系统代理透传与侧栏/标题栏壁纸透明

- 适用：Windows x64 桌面端下的 Codex 引擎（`dsh-assistant/core/codex/proxy.js`、`engine.js`、`discovery.js`）与壁纸/标题栏玻璃（`dsh-theme/dsh/wallpaper.js`、`windows-titlebar.js`、`apps/desktop/src/main.ts`、`preload-windows.ts`）。
- Codex 对话卡在「正在回复」：开启 Windows 系统代理但未设置 `HTTP_PROXY`/`HTTPS_PROXY` 环境变量时，Codex 的 `account/read` 和 `model/list` 能通过本地缓存或 WinINet 正常返回，但 `turn/start` 后的 `responses_websocket` 传输层只认代理环境变量、不读 Windows 注册表系统代理，导致永久卡在 `connecting to Responses WebSocket`。修复为启动 `codex app-server` 前在未设代理环境变量时读取 `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings`（`ProxyEnable`/`ProxyServer`/`ProxyOverride`）注入 `HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`，并在 `NO_PROXY` 中始终保留 `127.0.0.1,localhost,::1`，避免回调本地 `PartnerMcpBridge` 被误转发。
- 侧栏实黑与右上角系统按钮黑块：上游 `SidebarRoot.module.css` 只在 `[data-platform='darwin']` 下将 `.root` 设为透明并隐藏底部 `.scrollFade`，Windows 下两者继续画实色 `--dsw-specific-sidebar-fill` 遮住壁纸；Electron `titleBarOverlay` 则由 `preload-windows.ts` 固定采样实色 `--dsw-specific-sidebar-fill` 覆盖右上角按钮背景。修复为 `wallpaper.js` 同步清除 `[data-slot="sidebar"] > *` 背景并隐藏 `[data-sidebar-scrollport] + [aria-hidden="true"]`；`apps/desktop`（`VORA-PATCH(windows-caption-fill)`）将 `titleBarOverlay` 初始背景设为 `#00000000` 并让探针优先读取 `--vora-windows-caption-fill`，由 `windows-titlebar.js` 设为 `transparent`。
- Windows 组件玻璃缺失（左下角账号胶囊、输入框与浮层全实黑）：`dsh-theme/dsh/client.source.js` 沿用了 Cindy 透明窗口时期的 `:root[data-platform="win32"] body{VORA_SOLID}` 规则（`dsh-hub/dsh/updates-client.js` 也有两条 `[data-platform=win32]` 关模糊规则），导致 Windows 下所有 `--vora-glass-*` 退回不透明实色。Vora Agent 的 Windows 窗口是不透明 `BrowserWindow`（`backgroundColor` + DOM 壁纸层，非 `transparent: true`），CSS `backdrop-filter` 合成正常、无黑块。移除按平台强制降级，只保留 `@supports not (backdrop-filter: blur(1px))`、`prefers-reduced-transparency: reduce`、`forced-colors: active` 实色回退，Windows 恢复与 macOS 一致的三档玻璃观感。
- 回归验证：`scripts/check-desktop-platform.mjs` 覆盖 Windows 代理表解析与 `NO_PROXY` 回环保留；无代理环境变量实机运行 `CodexEngine` 携带 `PartnerMcpBridge` 完成真实对话；`scripts/check-theme.mjs` 断言 `win32` 与 `darwin` 在明暗两套主题下三档玻璃令牌一致且保留偏好降级；`apps/desktop/tests/preload-windows.client.spec.ts` 与 Windows 实机明暗双模式截图验证侧栏壁纸透出、右上角按钮透明、账号胶囊/输入框/菜单毛玻璃正常无黑块。

## KB-316：插件平台裁剪、构建期依赖与 tarball `files` 白名单

- 适用：Desktop 安装包封存（`apps/desktop/scripts/runtime-file-policy.ts`，`VORA-PATCH(plugin-platform-pruning)`）与各预装插件的 `package.json`（不含 `dsh-call`）。
- 平台裁剪：`dsh-content` 的通用插件 tarball 为兼容跨平台热更新携带全部目标平台的 `native/binaries/*` 与 `native/content-parse/*`，在 Desktop 打包进入 `prepare-dsh.ts` 时由 `desktopRuntimeFileExclusion` 按 `target.platform + '-' + target.arch` 裁剪异平台目录、异平台浏览器校验源码（macOS 仅留 `SocialBrowser.swift`，Windows 仅留 `SocialBrowser.cs`，因运行期各自哈希校验本平台源码）及构建脚本 `native/build*.js`，保留 `THIRD_PARTY_NOTICES.txt`。裁剪发生在 `writeDesktopRuntime` 封存 `desktop-runtime.json` 之前，与 ASAR 完整性校验一致。
- 依赖分离：凡只被 `scripts/build-clients.mjs` 打进 `dsh/client.js`、Host（`dsh/index.js`）运行期绝不导入的包（如 `@tailwindcss/oxide`、`@tailwindcss/node`、`tailwindcss`、`@base-ui/react`、`motion`、`react-router`、`react-day-picker`、`radix-ui`、`@hugeicons/*`）应声明在 `devDependencies` 而非 `dependencies`，避免把 Rust 原生二进制与巨量前端构建依赖打进桌面安装包（调整后须同步 `vora/package-lock.json`）。
- 白名单：各插件 `package.json` 声明 `files` 白名单，只保留 Host 运行期文件、`dsh/client.js`、运行期素材（壁纸/规则/技能/变更日志）与许可证文本，排除已内联进 `client.js` 的字体原文件、`client.source.js`、`dsh/ui`、`client/` 等构建源码。
- 回归验证：`apps/desktop/tests/runtime-file-policy.spec.ts` 覆盖 `win32-x64` / `darwin-arm64` / `darwin-x64` 裁剪；`scripts/check-upstream-changes.mjs`、`scripts/check-theme.mjs`、`scripts/check-hub.mjs` 与各插件 `npm pack --dry-run` 核对运行期文件闭包完整。

## KB-317：Windows 本地 AIGC 引擎（ComfyUI / Tela）显存调度、轮询竞态与子进程回收

- 适用：`packages/dsh-win-aigc/core`（Windows 11 x64 + RTX 4060 Ti 16 GB，ComfyUI 0.48.0，sfumato tela 0.5.21，uv 0.8.13）；2026-12-17 实机验证。
- ComfyUI `/free` 异步释放与显存口径：`POST /free`（`unload_models=true, free_memory=true`）仅置队列标志并在 <1 ms 返回 HTTP 200，t+0.08 s 仍占用 9.4–10.5 GiB，至 t+0.53–0.78 s 才释放回基线；且 `/system_stats` 的 `vram_free` 比 `nvidia-smi` 高 1.2–1.6 GiB。切引擎释放后必须轮询 `nvidia-smi` 直至连续稳定，不能在 HTTP 200 返回后立即启动下一引擎。
- ComfyUI 轮询完成态竞态：实机验收暴露了先查 `/history/{id}` 再查 `/queue` 的 TOCTOU 竞态——任务在两次 HTTP 请求间隙完成时，`/history` 尚未写入而 `/queue` 已出队，导致已成功任务被误判为 `job_interrupted`。必须严格先查 `/queue`、不在队列中再查 `/history/{id}`，并在空结果时做一次短暂复查。
- Windows WDDM 热缓存与同引擎连续调度：Windows WDDM 下 `nvidia-smi --query-compute-apps` 的逐进程显存返回 `[N/A]`，ComfyUI 在 `cudaMallocAsync` 下 `torch_vram_total` 也仅显示 32 MiB，而完工后仍在显存中保留约 13–14 GiB 模型权重。单卡调度若只看 `nvidia-smi` 剩余显存，会误拦同一引擎的连续任务；需持久化 `(last_gpu_engine, last_gpu_workflow, last_gpu_after_free_mib)`，同引擎同工作流且剩余显存未剧烈下跌时复用热缓存不触发释放，切换引擎/工作流或显存不足时先释放其他引擎与自身陈旧缓存，再复核 `nvidia-smi`。
- Tela 子进程与 FFmpeg 依赖：`tela render --preview off` 退出即归零显存，但 Windows 强杀父进程默认遗留子进程；必须绑定带 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 的 Win32 Job Object。Tela 输出的 MP4 为 H.264 `yuv420p` + AAC 32 kHz 且已 faststart（`moov` 在 `mdat` 前），但强依赖 FFmpeg（缺失时 `tela doctor --json` 报 `ok=false`，渲染立即退出码 1）。
- 回归验证：`core/tests/` 22 项离线单测全通过（含 `/queue`→`/history` 延迟提交复查、热缓存复用、外部队列保护与 Win32 Job Object）；Windows 实机通过连续 3 轮「图 → 视频 → 图」（817.4 s、0 OOM、自动释放 ComfyUI 显存）及 ComfyUI 不可达、缺模型、真实 CUDA 占满显存 3 项故障注入验收。
- 常驻 HTTP 与崩溃恢复（第 2 步，2026-12-17）：
  - `BaseHTTPRequestHandler` 开启 `HTTP/1.1` keep-alive 后，对带请求体的 `POST` 在未读完请求体前提前返回 `400`/`401`/`413` 时，未消费的请求体字节会留在复用 TCP 缓冲里污染下一条请求（表现为 `501 Unsupported method`）；须记录 `_body_consumed`，凡存在未读 `Content-Length`/`Transfer-Encoding` 时必须设 `close_connection = True` 并返回 `Connection: close`。
  - Windows 数据目录独占锁用 Win32 `CreateFileW(dwShareMode=0)`，双开立即以 `ERROR_SHARING_VIOLATION` 返回退出码 2，主进程被 `TerminateProcess` 强杀时内核即时释放句柄，重启无需清理陈旧锁文件。
  - HTTP 脱敏正则剔除 Windows 盘符路径时须排除协议前缀（`(?<![A-Za-z0-9_])[A-Za-z]:(?:\\|/(?!/))`），避免误把 `http://127.0.0.1:8000` 中的 `p:/` 当盘符截断。
  - 第 2 步回归：`core/tests/` 增至 35 项离线单测全通过（含 401/并发幂等、独占锁、stdin 关闭退出、Range 206/416、脱敏零路径泄露、v1→v2 备份升级、提交结果不明反查与三类崩溃恢复）；Windows 实机验过 ComfyUI 渲染中强杀重连入库（0 重复）、外部 ComfyUI 队列让行且不打断、Tela 占用 13.7 GiB 显存时强杀 1.5 s 内进程归零且显存恢复 14.1 GiB 并标「生成中断」。
- 插件 Host 接入与开发版挂载（第 3 步，2026-12-17）：
  - `dsh-webserver` 的 `prefix` 路由契约要求绝对路径**不带末尾斜杠**（`packages/host/webserver/src/index.ts`）；注册 `/dsh-win-aigc/media/` 会导致实机请求被宿主返回 404 `"Not Found"`，而绕过 `dsh-webserver` 直接挂 `node:http` 的单测不会暴露该缺陷。须注册 `/dsh-win-aigc/media` 并在检查脚本中断言 `!MEDIA_PATH.endsWith('/')`。
  - Windows 开发版安装非预装扩展插件：`dsh plugin --profile desktop` 被 CLI 拒绝（由 Electron 独占管理）；须在运行中开发版的「插件 › 添加插件」输入 `link:<绝对路径>` 安装并点击「立即启用」，会在 `development/home/profiles/desktop` 写入 `dependencies`、`dsh.profile.bundles` 与 junction，跨 `pnpm start:desktop` 重启持久保留，无需修改预装名单或上游文件。
  - `assistantMain.provideCapabilities` 的工具结果在 DSH 引擎（`dsh/partner-engine.js`）与 Codex MCP 桥接（`core/engine/partner-mcp.js`）两侧均固定序列化为纯文本 JSON，当前不支持直接返回图片块。
  - 第 3 步回归：`core/tests/` 增至 36 项通过（含 `/v1/assets/{id}/reveal` 本机/远程测试），`check-win-aigc.mjs` 6/6、`check-hub.mjs`（含 `stage: "beta"` 门禁与徽标）、`check-plugin-paths.mjs`、`check-upstream-changes.mjs` 全通过；Windows 开发版实机验过 `link:` 安装重启持久、Hub Beta 角标与 5 项设置、经 Vora 主对话完成 4 张生图 → 中途重启无缝续跑零重复 → 图生视频入库（`ast_7e380ea7b95c`，4.46 s MP4）、同源媒体 200/Range 206/thumb、停用核心清零再启用工具恢复及退出零残留进程。
- 前端页面与明暗双主题实机验收（第 4 步，2026-12-17）：
  - **轮询副作用的 `AbortController` 竞态**：根据 `activeJobsCount` 动态切换高频/低频轮询的 `useEffect` 若把轮询自身的 `controller.signal` 传给任务完成时触发的 `assets/list` 刷新，会在 `setJobs()` 使 `activeJobsCount` 从 1 降为 0 的瞬间触发清理函数并 `abort()` 刚发出的列表请求，表现为占位卡消失但画廊不刷新。完成态触发的列表刷新必须使用独立 `AbortController`（仅在卸载或被更新请求覆盖时中止），并已补入 `check-win-aigc-client.mjs` 回归用例。
  - **Windows 路径检查脚本兼容**：`vora/scripts/check-style-contract.mjs` 与 `vora/scripts/check.mjs` 原用 `new URL('..', import.meta.url).pathname` 在 Windows 产生 `/E:/...` 拼接错误，已改为 `fileURLToPath` 并统一正斜杠归一化。
  - 第 4 步回归：离线通过 `check-win-aigc.mjs`、`check-win-aigc-client.mjs`（覆盖生命周期、macOS 提示态、首启检查清单→自动进入、部分就绪、图片+LoRA 提交/取消/重试、视频首帧导入、筛选/搜索/翻页、自定义 VideoPlayer 查看器/再来一次/删除撤回/回收站恢复、环境胶囊暂停与释放显存、分级 Esc 及完成态独立信号回归）、`check-hub.mjs`、`check-style-contract.mjs`、`check.mjs`、`check-upstream-changes.mjs`；Windows 开发版实机验过真实 ComfyUI 生图自动入库、查看器参数与打开文件位置、一键转 Tela MiniMax-H3 图生视频（ComfyUI 自动释放显存→Tela 完成即归零回 13.8 GB）及自定义无原生条播放器播放（`readyState=4`）、删除撤回与回收站恢复、环境胶囊暂停/继续/释放显存、明暗双主题顶栏 Windows 窗口按钮避让与零原生 `<select>`，以及停用再启用样式清零无重复注册。
- 图生图和高清放大（`packages/app-win-aigc/core`，ComfyUI 0.48.0）：
  - `/object_info` 中 `CLIPLoader.clip_name` 用旧式数组，`UpscaleModelLoader.model_name` 用 `["COMBO", {"options": [...]}]`。只读数组会把已安装的放大模型误报为缺失。
  - `/ws?clientId=…` 的编号对应提交体的 `client_id`。按事件 `data.prompt_id` 区分任务。`progress` 里的 `value/max` 表示节点完成比例，768×1344 原图实测 KSampler 为 8 步，Real-ESRGAN 为 6 块。单块放大可能始终没有中间百分比。断线测试中，采样第 1 步后切断连接，HTTP 轮询仍在第 31.39 秒确认入库，下一项放大重新收到分块进度。
  - 293×512 的 WebP 连续上传 8 次，交替选 2 倍和 4 倍，结果为 586×1024 和 1172×2048。通过 `/history` 核对每次上传的文件名都含对应任务编号且不重复。冷启动耗时和显存见[实测表](../../../packages/app-win-aigc/README.md#用原图生成)。

- LoRA 文件识别（Windows，ComfyUI 0.48.0）：`/object_info/LoraLoaderModelOnly` 的子目录名含反斜杠，读取 `/view_metadata/loras` 时要把清单里的完整相对名作为 `filename` 查询参数传入。实测 71 个文件中，52 个能由 `base_model`、`ss_base_model_version` 或 `modelspec.architecture` 识别模型系列。其余文件可能只返回作者和来源，或直接返回 404。目录名、文件名和作者均不能用来判定兼容性。固定供 Tela 使用的 LoRA 只在 Tela 清单内，不能混进 ComfyUI 图片选项。

- 导入试跑（Windows，ComfyUI 0.48.0）：`POST /upload/image` 表单传 `type=temp` 时，`LoadImage.image` 需要文件名加空格和 `[temp]`。把试跑图的 `SaveImage` 换成 `PreviewImage` 并去掉文件前缀，按原保存节点编号和 `type=temp` 从历史记录取结果，可以避开图中其他预览节点。实机从 ComfyUI 前端导出双图混合与缩放的 API 图，试跑时 Vora 的任务和作品列表均为空，关闭后两份上传、结果和三张缩略图全部清除。ComfyUI 的临时目录保留自己的缓存，正式输出目录只有正常生成的图。

- Windows 上的 Tela 0.5.21 默认把生成命令写进 MP4 的 `comment` 标签，其中含模型和首帧的本机绝对路径。用 `tela render --metadata none` 生成后，`ffprobe -show_format -show_streams` 验证没有该标签。MiniMax-H3 以 `17k + 5` 帧对齐，两档 `--frames 97`、`--frames 121` 实测分别为 107 帧（4.458 秒）和 124 帧（5.167 秒），均为 24 帧/秒。应保留请求值，成品读容器时长。
- [Tela 0.5.21](https://github.com/sfumato-ai/tela/blob/v0.5.21/native/src/models/h3/geometry.cpp) 和 [0.6.3](https://github.com/sfumato-ai/tela/blob/v0.6.3/native/src/models/h3/geometry.cpp) 对显式帧数向上对齐。Windows、RTX 4060 Ti 16 GB、0.5.21 有声图生视频实测，1 秒向上对齐到 39 帧会得到 1.625 秒，改取最近的合法帧数 22 帧，`ffprobe` 读到 0.917 秒（768×1344）。27 秒以 288×512 验证单次生成 651 帧、27.125 秒。这个低分辨率测试只确认时长，不能据此推断相同显存下 768×1344 也能跑满。
- 视频入库后立即释放显存会遇到短暂的 `engine_busy`。任务已写成成功，工作线程还在查询显存，内存里的活动编号尚未清除。缓存读数应先于完成状态写入，手动释放以数据库里的运行状态为准。回归时在清除活动编号前暂停工作线程，确认已成功的任务可以立即释放显存。

## KB-318：桌面中文输入、授权返回与 Codex 启动验证

- 输入框的同步刷新可能在 Base UI 读取合成文字前恢复旧草稿。直接设置 `textarea.value` 的用例会漏掉这个问题。[桌面自检](../../../apps/desktop/self-test.mjs)通过键盘事件输入英文，再用 `Input.imeSetComposition` 检查每个候选阶段，确认后回读 Host 草稿。
- Vora 远端完成页会请求 `dsh://open`。系统可能唤起缺少运行目录的旧版开发进程。独立客户端使用本机结果页。DeepSeek 的 `login_source` 同时影响授权请求和完成地址。独立客户端使用 `web`，由主窗口处理授权状态。
- Codex 会在初始化前检查显式指定的 `CODEX_HOME`。目录缺失时，应用只能观察到 app-server 关闭。隔离测试须先创建该目录，再验证初始化和账号状态。

## KB-319：DSH `0.3.0-rc.3` 候选升级实测暴露的契约变更与 M7 选择性升级门禁

- 适用：`vora/independent/upgrade/*`、`vora/independent/profile/*`、`vora/packages/dsh-assistant/dsh/index.js`；2026-12-18 在 macOS arm64 对 `dsh-v0.2.2-rc.5` → `dsh-v0.3.0-rc.3` 实测验证。
- `cordis-plugin-include` YAML API 变更：`dsh-v0.3.0-rc.3` 将 `vendor/include` 从 `js-yaml`（导出 `entryListSchema`）切换为 `yaml`（导出 `parseEntryYaml`）并移除了 `entryListSchema`，导致 `dsh-assistant/dsh/index.js` 在模块导入阶段直接报 `SyntaxError`。已改为按运行时导出优先调用 `parseEntryYaml`，旧版回退 `load(content, { schema: entryListSchema })`，同时兼容 0.2.x 与 0.3.x。
- `dsh-client-connection` 认证拆分：`dsh-v0.3.0-rc.3` 从 `ctx.connection` 移除 `authenticatedUrl` 与 `authorizeIndex`，认证逻辑迁至新服务 `authentication-token`。已将 `connection` 纳入 `upgrade/diff-contract.mjs` 的 Host 服务静态扫描清单，升级门禁（`compat-gate.mjs`）可在 4 秒内静态阻断此类移除。
- Profile 与预设包结构变化：`dsh-v0.3.0-rc.3` 移除了 `@deepseek-ai/dsh-tool-cordis/host` 子路径（`cordis-inspect-providers` 并入 `cordis-host-runner`）、将 `agent-preset-registry` 移入 `base`、新增全局禁用项 `tool-session-control`、将预设包 `@deepseek-ai/dsh-tool-office` 更名为 `@deepseek-ai/dsh-tool-document`、`@deepseek-ai/dsh-tool-executor-ptc` 更名为 `@deepseek-ai/dsh-tool-registry-ptc`，并新增 `chat` 预设；`SESSION_FORMAT_VERSION` 维持 `4` 且 `0→1→2→3→4` 相邻迁移链完整。
- 插件版本匹配细节：DSH 上游 `plugin-compatibility.ts` 对 `engines.dsh` 使用 `semver.satisfies(version, range, { includePrerelease: true })`；不传 `includePrerelease: true` 会将 `0.2.2-rc.5` 与 `0.3.0-rc.3` 均误判为不满足 `>=0.2.1-rc.3`。

## KB-320：代理 fake-IP 模式下账号头像全部缺失

- 适用：`vora/apps/host/account-avatars.mjs`；2026-12-18 在 macOS 开发版的真实账号上复现。
- Clash、Surge、Shadowrocket 等代理的 fake-IP 模式会把所有域名解析到 `198.18.0.0/15`，同时返回一个内嵌同一 IPv4 地址的 IPv6 答复（如 `::ffff:0:c612:6fa`）；连接由代理再转到真实主机。`scutil --dns` 显示的 nameserver 是 `198.18.0.2` 时即为这种情况。
- 头像下载为了防止被引向内网，要求每个解析结果都是公网地址。原来的拦截名单包含 `198.18.0.0/15`，而且内嵌 IPv4 的 IPv6 地址又不在 `2000::/3` 内，所以 Vora 和 DeepSeek 头像全部返回空，界面只显示首字母。
- 现在放行 `198.18.0.0/15`；对 IPv4-mapped 和 IPv4-translated 的 IPv6 答复，取出其中的 IPv4 再按 IPv4 规则判断。其余私有、回环、链路本地和文档网段仍然拦截。

## KB-321：M8 自带 App 原生二进制预签名与 `SKILL.md` 打包保留约束

- 适用：`vora/independent/package.mjs`、`vora/independent/builder-config.mjs`、`vora/packages/app-content`、`vora/packages/app-workbench`；2026-12-18 在 macOS arm64 真实打包与隔离启动验证。
- 内容运营原生二进制预签名与摘要同步：将 `DSHContentBrowser` 与 `content-parse` 迁出 `Resources/runtime` 放至 `Contents/Resources/apps/content/native/` 后，必须在 `afterPack` 拷贝前对二者执行 `codesign --force --sign <identity> --options runtime`（即使 ad-hoc `-` 也必须带 `--options runtime`，否则 `verifyBrowserBundle` 与 macOS 运行时检查失败），签名完成后立即重算并回写各自 `manifest.json` 的 `binaryHash`，同时将 `'/Contents/Resources/apps/content/native/'` 加入 `mac.signIgnore`，防止 `electron-builder` 二次改写二进制导致运行期哈希校验失败。
- `stageAppDirectory()` 与 `SKILL.md`：`EXCLUDED_APP_BASENAME` 默认按 `\.md` 排除文档文件，若不对 `SKILL.md` 例外放行，`packages/app-workbench/skills/organizer/SKILL.md` 会在打包阶段被静默裁剪，导致主助手在打包应用中缺失工作台技能。须在复制过滤器中显式放行 `SKILL.md`，并在打包验收中核对 `app.asar` 内存在该文件。


## KB-322：整包更新实机测试副本必须换 bundle ID，重新打开的新版本拿不到启动时的环境变量

- 适用：`vora/apps/desktop/mac-install.mjs` 的替换脚本、`update-service.mjs` 的实机走查；2026-12-18 在 macOS arm64 用 M8 包换入新代码验证。
- 替换脚本用 `/usr/bin/open "<App 路径>"` 打开新版本。同一 bundle ID 的 App 已在运行时（本机正式版或开发版），LaunchServices 会唤起那个进程，不打开刚换进来的 App，脚本等不到健康标记，60 秒后回退。测试副本要改 `Info.plist` 的 `CFBundleIdentifier`，并同步改 `app.asar` 里 `independent/brand.mjs` 的 `PRODUCT_APP_ID`，否则 `prepareMacInstall` 的 bundle ID 核对不过。
- 经 `open` 启动的进程不继承调用方的环境变量，`VORA_INDEPENDENT_HOME` 和 `VORA_AGENT_UPDATE_FEED_URL` 都会丢失，换进来的新版本会读写默认数据目录。只有直接执行 `Contents/MacOS/Vora Agent` 才能带上这两个变量；这样启动的副本又不在「应用程序」文件夹里，`macInstallBlocker` 判为 `not-in-applications`，只能走到「下载安装包」。完整的「重启更新」走查要在没有其他 Vora Agent 运行的机器或账号上进行。
- 改测试副本的 `app.asar` 后，要把 `Info.plist` 里 `ElectronAsarIntegrity` → `Resources/app.asar` → `hash` 改成新 asar 头部字符串（`@electron/asar` 的 `getRawHeader(path).headerString`）的 SHA-256，再 ad-hoc 重签整个 App，否则 Electron 启动时拒绝加载。

## KB-323：`packages/` 下每个目录都要有 `package.json`，加包后同步锁文件

- 适用：`vora/package.json` 的 `workspaces: ["packages/*"]`、`scripts/build-context-modules.mjs`（`npm run build:clients` 的第一步）、CI 的 `npm ci --prefix vora`；2026-12-18 在 macOS arm64 验证。
- `build-context-modules.mjs` 逐个读取 `packages/<名>/package.json`，有一个目录缺这个文件，`build:clients` 就以 `ENOENT` 中止，后面的插件浏览器包一个都不重建。`packages/migration` 曾因此让 `build:clients` 无法运行，已提交的 `dsh-assistant`、`dsh-content` 浏览器包随之和源码脱节，直到补上 `package.json` 才被重建出来。
- 新增或重命名 `packages/` 下的目录时，同时写一个私有 `package.json`（`name: @vora/<名>`、`private: true`、`type: module`，照 `@vora/ui`、`@vora/runtime-adapter`），再运行 `npm install --package-lock-only --ignore-scripts --offline` 让 `package-lock.json` 收录它。`app-content`、`app-workbench` 曾漏收，提交的锁文件和工作区不一致；同步后检查 `git diff package-lock.json` 只多出新包的链接条目。

## KB-324：插件改为内置 App 时的媒体地址、源码检查和页面测试

- 适用：`packages/app-win-aigc`、`apps/desktop/app-media.mjs`、`independent/client.mjs` 的 `checkSource`；2026-12-18 在 macOS arm64 用 mock 引擎验证，Windows 实机未验收。
- 页面的图片和视频走 `vora-ui://app/<前缀>/…`。桌面主进程拒绝带查询串的请求，插件阶段的 `?include_deleted=1` 到了 App 里会直接失败。要把这类开关写进路径（本地生成改成末尾的 `/deleted`），并在 client-api 的媒体路径正则里同步登记。新 App 的媒体只要在 `app-media.mjs` 的前缀表加一行，用 `apps/host/media.mjs` 的 `createMediaStreams(app, 命名空间)` 提供 `open/read/close`，不必另写分块逻辑。
- `checkSource` 按字面匹配源码，注释也算：`controls.js` 的注释里写了 `<select>`，页面构建因此被拒。同样会被拒的还有 `--dsw-` 回退值、`dshp-` 类名、`assistantApps` 和 `__ModuleLoader__`。插件页面迁成 App 时，先把这几类字样全部清掉再构建。
- 插件阶段的 jsdom 测试通过 `__ModuleLoader__` 加载编译产物。改为 App 后，用 esbuild 加 App 的客户端插件打成 `cjs`，把 `react`、`react-dom` 设为 external，再用 `runInNewContext` 注入测试进程自己的 `require`。这样页面和测试共用同一个 React 实例，原来基于 `act` 的交互用例几乎不用改。
- 独立客户端只有 `packages/design-tokens/index.css` 和 `apps/client/shell.css` 定义的 `--vora-*`。圆角刻度 `--vora-radius-*`、`--vora-primary-hover`、`--vora-glass-*`、`--vora-scrim-filter` 等只有旧的 `dsh-theme` 插件定义过。插件样式原本靠 `var(--vora-x, var(--dsw-y, 字面值))` 兜底；删掉 `--dsw-` 时如果把字面值也一起删了，圆角会变成 0，主按钮悬停时背景透明、按钮消失。jsdom 测试发现不了这类问题，要在真实构建里截图。迁移时在别名处保留字面回退（圆角按 DESIGN.md §4，模糊和阴影映射到 `--vora-blur-*`、`--vora-shadow`）。`check-win-aigc-client.mjs` 会拒绝没有回退、客户端又没定义的变量。
- `content-page` 的网格第一行是 44 px 的标题带。自带页头的 App 页面要像 `.vora-workbench-page` 那样占满 `grid-row:1/-1`，否则页面被压进标题行，只剩 44 px 高，看起来一片空白。
- 2026-12-30 在 Windows 改成客户端 JSX 后，页面直接参加普通入口的 `checkSource`，删除专用加载器和豁免。页面测试保留同一个 React 实例，改用 `vm.compileFunction` 在 jsdom 已注入的环境执行。标题带和内容作为 `content-page` 的两个直接子元素时，各占一行，不再需要跨行的包装层。

## KB-325：Windows 独立客户端冷启摘要超时、受限终端 Ctrl-C 失效与测试清理顺序

- 适用：`vora/apps/host/runtime-check.mjs`、`vora/apps/host/child.mjs`、`vora/packages/runtime-adapter/terminal.mjs`、`vora/apps/host/content/content.test.mjs`、`vora/apps/client/conversation/host-smoke.mjs`；2026-12-18 在 Windows 11 x64（Build 22631）独立运行时与桌面自检（`VORA_NATIVE_CI=1`）实机验证。
- 冷启运行时摘要校验超时：`verifyRuntime()` 单线程同步 `readFileSync` 遍历 23,554 个运行时文件，在全新复制的目录上会被 Windows Defender 实时扫描逐个阻塞，总耗时超过 `supervisor.mjs` 的 60 s `host-timeout`（热缓存后 1.6 s）。`child.mjs` 改用 `verifyRuntimeAsync()` 以有界并发（32）并行读取并按排序路径折叠出完全一致的 SHA-256，冷启目录安装一次通过全部 29 项桌面自检。
- Windows 交互终端 Ctrl-C 失效：上游 `dsh-v0.2.2-rc.5` 的 `sandbox-windows-acl/runner.ts` 在 `CreateProcessAsUserW` 前调用 `SetConsoleCtrlHandler(NULL, TRUE)`；按 Win32 语义该标志会由子进程继承，导致 `workspace-write` 下的 `cmd.exe`、`ping.exe`、`node.exe` 静默丢弃 ConPTY 发出的 `\x03`。`terminal.mjs` 在 Windows 上以 `danger-full-access` 启动用户交互终端（与官方 DSH 用户终端一致），Agent 工具调用仍走原有沙箱策略；修改后 `project-smoke.mjs` 与 `desktop-test.mjs` 的 `workspace-terminal` 中断均即时生效。
- 测试句柄与环境边界：`node:test` 的 `t.after()` 按注册顺序（FIFO）执行，`content.test.mjs` 先注册 `rm(root)` 后注册 `workbenchApp.close()` 在 macOS 被 POSIX unlink 掩盖，在 Windows 报 `EBUSY`，合并为单处 `try/finally` 先关句柄再删目录。`host-smoke.mjs` 硬编码 POSIX `PATH: [root, '/usr/bin', '/bin']` 导致 Windows 上 `spawnSync('git')` 报 `ENOENT`，Windows 分支须保留原 `PATH`、`PATHEXT`、`ComSpec` 并将 stub 目录置前。`compat-gate.mjs` 与 M7 单测的基线自比对改用 `runtime-lock.json` 的 `upstream.commit`，避免 `origin` 未推送上游 `dsh-*` tag 时在 CI 与新克隆环境阻断。
- Windows 实机用户数据迁移三处阻断（`main.mjs`、`snapshot.mjs`、`inventory.mjs`、`lock.mjs`）：
  1. `runStartupMigration()` 原在 `requestSingleInstanceLock()` 与 `app.whenReady()` 之后运行，此时 Electron 自身已打开并独占锁定 `%APPDATA%\Vora Agent`（`U`）内的缓存与 `lockfile`，Windows 下快照复制报 `EBUSY` 且 `cutover` 重命名 `U` 必然报 `EPERM`/`EBUSY`。改为在 `main.mjs` 顶层（早于 `mkdirSync(userData)`、`requestSingleInstanceLock()` 与 `app.whenReady()`）通过 `ELECTRON_RUN_AS_NODE=1` 子进程同步完成迁移，再启动 Electron 浏览器进程。
  2. Electron 44 新增顶层目录 `U/GPUPersistentCache`（内含 `DawnGraphiteCache\...\cache.db`），补入 `inventory.mjs` 与 `snapshot.mjs` 的 `TRANSIENT_USERDATA_DIRS`。
  3. DSH 内容寻址附件（`H/attachments/v1/objects/...`）在 Windows 上带 `FILE_ATTRIBUTE_READONLY`（`0o444`），`copyFileSync` 保留只读位导致提交后 `rmWithRetry(stageDir)` 与清理 `*.migrate-old-*` 报 `EPERM`；`lock.mjs` 的 `makeTreeWritable()` 与 `rmWithRetry()` 原跳过 `win32` 且不处理文件，改为全平台递归对文件执行 `chmodSync(..., 0o600)` 清除只读属性后再删。实机 0.1.8 真实目录（2,699 文件）迁移至 `committed` 并成功清理临时目录，桌面窗口正常打开。
- Windows 独立客户端无边框标题栏与分栏溢出（`main.mjs`、`preload.cjs`、`shell.css`）：Electron `BrowserWindow` 在 Windows 上若只按 macOS 设 `titleBarStyle: 'hiddenInset'` 且不隐藏菜单栏，会同时露出白色原生标题栏与白色 `文件/Edit/View/Window` 菜单栏。Windows 改用 `titleBarStyle: 'hidden'` + 透明 `titleBarOverlay`（`height: 44`、`color: '#00000000'`，通过 `vora:win-theme` IPC 随 `data-theme` 同步 `symbolColor` 与窗口底色）+ `autoHideMenuBar: true` 与 `setMenuBarVisibility(false)`（不传 `Menu.setApplicationMenu(null)`，保留菜单快捷键），并在 `shell.css` 通过 `:root[data-windows-titlebar]` 与 `--vora-win-caption`（优先 `env(titlebar-area-x/width)`、兜底 `138px`、全屏清零）避让右上角控制按钮。注意 `.content-page` 必须显式设 `grid-template-columns: minmax(0, 1fr)` 且 `.content-band` 设 `min-width: 0`，否则给 `.project-page .content-band` 叠加 `--vora-win-caption` 右侧留白会把 `.workspace-guest` 撑宽超出窗口右界，触发 `preview.mjs` 的 `place()` 越界拒绝（`workspace-preview` 失败）。实机 `desktop-test.mjs`（29/29）与真机截图均验证通过。

## KB-326：无密钥时 DSH 仍上报默认模型 `deepseek-official` 与回合错误客户端分类

- 适用：`vora/packages/runtime-adapter/dsh-engine.mjs`、`vora/packages/partners/core/engine/conductor.js`、`vora/packages/partners/ui/composer-tools.js`、`vora/apps/client/conversation/turn-failure.mjs`；2026-12-19 在 macOS arm64 单测与 jsdom 验证。
- 上游 DSH 在未配置 `DEEPSEEK_API_KEY` 时，`agentDefaultModel.currentSelection()` 仍会返回 `deepseek-official / deepseek-v4-flash`，但 `llm.listModels('deepseek-official')` 返回空数组。`DshEngine.catalog()` 必须只在对应 provider 的模型列表实际包含所选模型时才返回 `fallback`，否则返回 `fallback: null`。
- 当会话路由未显式指定模型且目标引擎 `catalog().fallback` 为 `null` 时，`PartnerConductor.send()` 在入队前直接拒绝 `model-unavailable`（同步在 `packages/client-api/index.mjs` 与 `apps/client/conversation/session.mjs` 登记），同时输入框通过 `ModelControls` 的 `onModelReady` 禁用发送，避免消息进入时间线后才报 `MISSING_CREDENTIAL`。
- 已知的 `turn-failed` 错误码（如 Codex 的 `codex-usage-limit-exceeded`、DSH 的 `QUOTA`/`ACCOUNT_QUOTA`/`RATE_LIMIT`/`MISSING_CREDENTIAL`/`ACCOUNT_SIGN_IN_REQUIRED` 等）在客户端 `turn-failure.mjs` 统一分类为友好提示与一键恢复动作（换个模型、去设置、去登录），并在卡片底部弱化保留原始报错（含恢复时间等细节）。

## KB-327：独立包 `copyAppSources` 只排除 README Markdown，Host 子进程 stderr 透传到日志

- 适用：`vora/independent/package.mjs`、`vora/apps/host/supervisor.mjs`；2026-12-19 在 macOS arm64 `dev:mac` 实机验证。
- `copyAppSources()` 原先用 `EXCLUDED_APP_BASENAME` 排除了除 `SKILL.md` 外的全部 `.md` 文件，`packages/partners` 拆分迁入 `app.asar` 后导致运行时读取的 `packages/partners/core/partners/default-soul.md` 与 `vora-soul.md` 缺失，Host 子进程在 import 阶段即以 `ENOENT` 退出并表现为 `host-closed`「启动失败」。改为仅排除 `^README(?:\.[A-Za-z-]+)?\.md$`，保留运行时读取的非 README Markdown。
- `supervisor.mjs` 原以 `stdio: ['ignore', 'ignore', 'ignore', 'ipc']` 启动 `child.mjs`，导致子进程启动崩盘的堆栈不会写入 `~/.vora-agent-dev-test/launch.log`；改为 `['ignore', 'ignore', 'inherit', 'ipc']` 后，开发脚本日志可直接看到 Host 子进程报错，Finder 启动时 stderr 仍被系统丢弃，不影响正式包行为。
- 持久化的 `profiles/vora-desktop/package.json` 在 `boot.mjs` 启动时经 `reconcileBaseLayers()` 与随包基础层对齐（剔除已退役的内置插件、保留已批准的用户扩展），避免升级到精简基础层的新版时因旧 profile 触发 `Extension rejected { reason: 'bundles' }`；`dev-mac.mjs` 仅在复制进 runtime 的 `boot.mjs` 与 `extension-policy.mjs` 字节一致时才复用已有 runtime。

## KB-328：多文件夹项目与两引擎额外可写目录契约

- 适用：`vora/packages/partners/core/partners/schema.js`（v4）、`registry.js`、`conductor.js`、`vora/packages/runtime-adapter/dsh-engine.mjs`、`vora/packages/partners/core/codex/engine.js`、`vora/apps/host/service.mjs`；2026-12-19 在 macOS arm64 单测与本机 Codex JSON Schema 核验。
- **DSH 额外可写目录**：`ctx.sandboxPolicy.registerWritableRoot(agent.session, dir)` 授予的目录权限仅在当前运行时有效，会话恢复（`resume`）时不会自动持久化；因此必须在 `DshEngineHandle.compose()` 中注册（`start` 与 `resume` 均走 `compose`）。Windows 下仅文件工具遵守额外目录授权，子进程沙箱不生效。
- **Codex 额外可写目录**：经本机 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex app-server generate-json-schema` 核验，线程配置使用 `config['sandbox_workspace_write.writable_roots']: string[]`（见 `ConfigReadResponse.json`），回合级 `TurnStartParams.sandboxPolicy` 在 `type: 'workspaceWrite'` 下使用 `writableRoots: string[]`（见 `TurnStartParams.json`）。
- **下一条消息生效与安全边界**：`sessions.workspace_json` 记录当前原生会话创建时的 `{ cwd, roots }` 快照；项目文件夹修改后不中断正在运行的回合，`PartnerConductor.pump()` 在派发下一条消息前比对期望工作区与快照，不一致时以 `reason: 'project-folders'` 重建原生会话并携带交接摘要。删除项目与删除任务只删除数据库记录及 Vora 私有目录（`taskRoot`、`dialogueRoot`、`projectRoot`），绝不删除任何用户文件夹。

## KB-329：界面取值对齐 vora-frontend 时的共享层做法与实机截图注意

- 适用：`vora/packages/design-tokens/index.css`、`vora/packages/ui/`、`vora/apps/client/`、`vora/packages/dsh-hub/dsh/client.source.js`；2026-12-21 在 macOS arm64 `dev:mac` 实机验证，Windows 未实机验证。
- 取值以 vora-frontend 的 `DESIGN.md` 与 `src/index.css` 为准，先在 `design-tokens` 补令牌，再让各包的别名（`--pc-*`、`--dshp-*`）指向令牌；开关、键帽、菜单项这类跨包控件只在 `packages/ui/controls.css` 写一份规则。
- `Button` 的纯图标自动提示和 `Menu`、`Dialog` 的提示只在 `UIProvider` 内启用；单元测试里直接渲染组件时没有 `TooltipProvider`，无条件包 `Tooltip` 会抛错。
- `client.source.js` 的样式写在单行 JS 字符串里，插入换行会让 esbuild 报 `Unterminated string literal`；改后运行 `npm run build:clients` 生成 `client.js`。
- `Dialog` 有 `footer` 时默认不渲染右上角关闭按钮；底部没有取消类按钮的弹窗要显式传 `closeButton`。
- 输入框里随打字出现的建议（`/` 命令与技能）用 `composerAnchor()`（`packages/partners/ui/composer-tools.js`）锚到 `.pc-composer` 上沿，不盖住正在打的字。工具栏按钮的菜单（添加、模型、审批方式）锚在各自按钮上、向上 8px 弹出（2026-12-21 用户纠正：菜单和按钮之间隔着整块输入区，看上去像错位）。
- 带入场动画的玻璃弹层在动画期间 `backdrop-filter` 不生效，截图要等动画结束（约 1.5 秒）再截，否则会误判为背后文字透出。
- `independent/profile/generate.test.mjs` 的「reviewed bundles」用例在提交这批改动时失败（期望 5 个 bundle，实际 0 个）；该用例和它读取的文件不在界面改动范围内，原因未查，待单独处理。
- 复核配色令牌时，用同一窗口尺寸比较清理前后的浅色、深色和一套自定义前景与背景。只看默认主题发现不了自定义弱文字丢失的情况。空会话的推荐项会随机变化，比较时只排除推荐项区域。
- 在隐藏的 Electron 测试窗口里连续截取设置页与会话时，关闭弹窗后可能仍停留在动画帧。测试窗口调用 `webContents.setBackgroundThrottling(false)`，等弹窗卸载后再用 `capturePage`。此设置只用于测试。

## KB-330：验证工作区网页在切换标签后保留状态

- 适用范围为独立桌面端的 [网页预览](../../../apps/desktop/preview.mjs) 与 [工作区验收](../../../apps/desktop/workspace-test.mjs)。在 macOS arm64、Electron 44.7.0 验证。
- 隐藏 React 面板无法遮住单独挂载的 `WebContentsView`。从窗口移除原生视图并保留它的引用，再挂回同一个视图，可以保留网页脚本和 DOM 状态。关闭标签才调用 `webContents.close()`。切换时，旧标签延迟到达的隐藏请求只能移除它自己的视图。
- 验收时在本机测试页改写 DOM，再打开第二个独立网页，折叠并恢复工作区，回到第一个标签。检查挂载对象、分区隔离和改写内容，最后检查关闭该标签后原页面触发 `destroyed`。只核对 URL 发现不了网页被重载。

## KB-331：验证工作区终端的交互和目录

- 在 macOS arm64、Electron 44.7.0 验证。项目提示符可能自带目录名，键盘输入也会回显。检查目录时让子进程把前缀与实际工作目录拼接后输出，断言只会出现在运行结果里的连续文本。中断长命令后再运行一次计算并检查结果，看到 `^C` 不能确认前台程序已退出。
- [工作区界面测试](../../../independent/workspace-visual.mjs)使用临时主目录和项目，检查光标编辑、补全、Vim 进出备用屏幕、切换终端后未提交的输入和退出重开。[桌面自检](../../../apps/desktop/workspace-test.mjs)另走真实的主窗口 IPC，检查粘贴、项目目录与中断。隔离目录不会加载用户的 Shell 配置，用户配置相关的启动警告需要单独核对。

## KB-332：在 Base UI Combobox 面板旁展开二级菜单

- 适用范围为输入框工具栏的模型面板（[composer-tools.js](../../../packages/partners/ui/composer-tools.js) 的 `ModelPicker`）。在 macOS arm64 开发版实机验证，Windows 未验证。
- 二级菜单渲染成 `Combobox.Positioner` 里、`Combobox.Popup` 的兄弟节点，按行相对 Positioner 的位置绝对定位。放进 Popup 会被面板的 `overflow` 裁掉，嵌在带 `backdrop-filter` 的面板里模糊也会失效；另开一个 Portal 则点它会被 Combobox 当成点到外面而关掉面板。兄弟节点仍在 Positioner 内，点击和键盘聚焦都不会关闭面板。
- 菜单项在 `pointerdown` 时阻止默认行为，指针操作期间焦点留在搜索框，方向键继续在列表里移动；键盘用户按 → 才把焦点移进菜单，← 或 Esc 回到搜索框并停止冒泡，面板保持打开。
- 新对话页的品牌区绝对定位在面板正中，不参与输入坞的布局；示例提示和项目托盘的出现与消失都不会让它移动。把它放进文档流时，输入第一个字（示例提示消失）品牌就会跳一下。

## KB-333：会话菜单接入统一动效与导航整体折叠

- 适用范围为独立客户端的会话输入框菜单（[conversation.css](../../../apps/client/conversation/conversation.css) 的 `.pc-menu`）和窗口外壳（[shell.css](../../../apps/client/shell.css)）。在 macOS arm64 开发版实机验证，Windows 未验证。
- 悬停滑块只有 [menu-highlight.mjs](../../../packages/ui/menu-highlight.mjs) 一份实现。伙伴组件原先另有一份只差时长令牌的副本（80ms），是会话菜单滑动发涩的原因之一；另外两个原因是行间没有间距、行高不一时滑块高度瞬间跳变。新增成列菜单时给行加 `data-menu-row`、容器里放一个 `.pc-glide` 或 `.vora-highlight`，不让行自己用 `:hover` 换底色。
- Base UI 的弹层在关闭时先加 `data-closed` 并等 CSS 动画播完再卸载，`pop-out` 写在 `[data-closed]` 上即可；Radix Select 的内容关闭时立即卸载，收回动效播不出来。
- 展开行（悬停才显示说明）的高度不做过渡：滑块脚本在设置 `data-menu-active` 之后才量行高，同一帧里旧行收起、新行展开，滑块落点正确。给高度加过渡会让滑块量到中间值。
- macOS 下折叠按钮原来放在导航栏里、靠 88px 左内边距避开红绿灯；窄栏对子元素居中时这个超宽容器被整体左移，按钮落到绿灯上。现在按钮是外壳的直接子元素，位置由 `--nav-button-end` 决定，标题栏和内容顶带用同一个变量让开它。
- 主面板的网格在紧凑对话面板之外始终是三列，且第一列只用长度（`100%`、`clamp(…)`、`0px`）：`grid-template-columns` 只有在列数相同、对应列都是长度时才会插值，`minmax(0,1fr)` 与长度之间只会瞬间切换。拖动分隔条时给容器加 `data-resizing` 关掉过渡，否则宽度会追着指针走。
- 元素从 `hidden` 变回显示时 CSS 动画会重播；在一个正显示的元素上换 `animation-name` 也会重播。新标签页的入场标记因此保留到切走为止，不在动画结束时摘掉。

## KB-334：能力从插件改为 Host 直接创建后，旧约定静默失效

- 适用范围为独立客户端的 [Host 服务](../../../apps/host/service.mjs)及其检查脚本。在 macOS arm64 用构建出的运行时验证，Windows 未验证。
- 迁移程序对伙伴库与工作台库各写死了一个“支持的最高版本”。库的结构版本升级后，迁移会拒绝正常的用户数据。现在[清单](../../../packages/migration/inventory.mjs)直接引用各库导出的 `SCHEMA_VERSION`，不再另写一份数字。
- `conductor.liveOf()` 的参数是伙伴或任务的 ID，不是会话 ID。传入 `canonicalSessionId` 不报错，只返回空，表现为设置里的上下文预览始终没有发送记录、用量为 0。
- `pluginInventory.list()` 不返回包路径。Host 列出已安装的本地插件时，要从 `profileContext.dir` 解析 `<包名>/package.json`；读一个不存在的字段会让插件的设置面板整个消失。
- 插件密钥字段由 `type: 'secret'` 声明。Host 返回配置前按这个类型去掉原值，只给出是否已填写。
- 规则类字段在 `package.json` 里没有默认值，发布的文本在 `packages/partners/prompts/rules.json`。设置页要显示并能恢复默认，Host 必须把它填进字段默认值。
- 规则：把插件改成进程内模块时，同一次改动里逐个核对原 `ctx.get('<服务名>')`、RPC 通道和检查脚本。`ctx.get` 取不到服务时返回空，不会报错；没有一并迁移的检查会全部失败，从而失去提醒作用。
- Host 新增跨包引用时，要同时加进[暂存清单](../../../independent/package.mjs)和[打包清单](../../../independent/builder-config.mjs)。漏掉任意一份，源码检查和运行时冒烟仍会通过，但打包后的应用启动即报 `host-closed`。`verify-installer.test.mjs` 从桌面与 Host 入口沿引用核对两份清单。
- `app.asar` 里的模块解析不到 `Resources/runtime/node_modules`。它们导入的第三方包由 `package.mjs` 按各包的 `dependencies` 连同传递依赖放进 `app/node_modules`，再由打包清单里单独的一项带入；electron-builder 会忽略主清单里的根 `node_modules`。只给页面用的库放 `devDependencies`，否则会随安装包发布。伙伴核心直接导入 `js-yaml` 时漏了这一步，安装包离开仓库即报 `ERR_MODULE_NOT_FOUND` 和 `host-closed`。
- 开发版 `.app` 位于 `vora/.build/` 下，会沿上级目录找到 `vora/node_modules`，因此能启动不代表包是完整的。[安装包校验](../../../independent/verify-installer.mjs)从各进程入口沿导入核对包内文件，不受上级目录影响；新增按路径启动的进程或 Worker 时，把入口加进其中的 `PROCESS_ENTRIES`。启动验收要把 `.app` 复制到仓库以外，并用全新的 `VORA_INDEPENDENT_HOME`。
- `dev:mac` 带 `--skip-verify`，不会执行这项校验。改动打包内容后，用不带该参数的 `node vora/scripts/package.mjs mac-arm64 --dir` 验证。`packages/account` 和 `packages/theme` 的页面源码曾被整包带入，其中的 `--dsw-*` 样式变量让正式打包停在官方界面检查；现在由 `package.mjs` 的 `CLIENT_SOURCES` 排除。
- 回归验证：`node --test vora/apps/host/app-capabilities.test.mjs vora/packages/migration/migration.test.mjs`，以及 `apps/host/plugins/smoke.mjs`、`independent/preferences-test.mjs`。

## KB-335：主窗口拒绝全部网页权限时，复制按钮也会失效

- 适用范围为独立客户端的[主窗口](../../../apps/desktop/main.mjs)。在 macOS arm64 的打包应用里查询权限状态得到，Windows 未验证。
- Electron 把 `navigator.clipboard.writeText` 归入 `clipboard-sanitized-write` 权限。请求处理和检查处理都返回 `false` 时，`clipboard-write` 状态为 `denied`，复制只会提示失败。
- 规则：主窗口只放行 `clipboard-sanitized-write`，读取剪贴板、麦克风、通知等保持拒绝。网页预览使用另一个分区，仍全部拒绝。
- 用调试协议检查复制时，窗口不在前台会得到 `Document is not focused`，这不代表权限问题。先查 `navigator.permissions.query`，不要为测试覆盖用户的剪贴板。

## KB-336：插话被引擎接收不等于被模型读到，读到之前消息必须留在队列里

- 适用范围为伙伴协调层（[conductor.js](../../../packages/partners/core/engine/conductor.js)）及 DSH、Codex 两个引擎。在 macOS arm64 打包应用里用真实 Codex 0.179.0 和接本机模型桩的 DSH 验证，Windows 未验证。
- 规则：点「插话」只给排队消息加内存标记。引擎发 `steered` 后，协调层才在一个事务里把它移出队列并写入时间线。一轮因完成、失败、停止或断线结束时清掉标记，未读的消息仍在原来的位置，不丢也不重发。
- DSH 的已读信号是 `session/event` 的 `user/message`，`data.id` 就是消息 ID。未读的消息留在 Agent 的 Inbox 里，必须在 `agent/status` 转为空闲、协调层派发下一条之前用 `agent.inbox.remove` 撤回，否则它会被下一轮再带走一次。
- Codex 的 `turn/steer` 要带 `expectedTurnId` 和 `clientUserMessageId`；已读信号是 `item/completed` 的 `userMessage`，其 `clientId` 等于后者。只看 `turn/steer` 的应答会把还没读到的消息当成已送达。
- Codex 读插话很快：正在等待的命令会提前让出；正在写的回复直接作废并重新生成，旧回复不会再有 `item/completed`。[translator.js](../../../packages/partners/core/codex/translator.js) 收到 `userMessage` 时先把已写出的部分落成一行。漏掉这一步时，插话会排到半截回复上方，新旧两段文字还会连在一起。DSH 则写完当前回复才读插话。
- 语音委托独占一轮（KB-255），不能插话，也不显示按钮。
- 桌面端跨进程只传错误码，渲染进程拿到的 `message` 就是错误码。界面要展示的新错误码须登记到 [client-api](../../../packages/client-api/index.mjs)，再由会话控制器转成文字。
- 打包输出放在 `/private/tmp` 时 electron-builder 会拒绝，临时验证包应放在 `vora/.build` 下的独立目录。
- 回归验证：`check-partner-queue.mjs`、`check-partner-codex-engine.mjs`、`check-partner-engine.mjs`、`check-voice-port.mjs`、`node --test vora/apps/client/conversation/*.test.mjs`，以及对打包运行时执行的 `vora/apps/client/conversation/host-smoke.mjs`。

## KB-337：提示气泡会吃掉第一次 Esc

- 适用范围为所有使用公用 Tooltip 的 Radix 面板。在 macOS arm64 打包应用里用原生按键验证，Windows 未验证。
- 症状：指针停在快捷键速查的关闭按钮上时按 Esc，面板不关，要再按一次。自检停在 `keyboard-menu`，是否出现取决于鼠标位置。
- 根因：Radix 只把 Esc 交给最上面的浮层，而 `Tooltip.Content` 会把自己登记为一层。气泡可见时，第一次 Esc 只关掉气泡。
- 规则：提示统一用 [tip.mjs](../../../packages/ui/tip.mjs)，不直接用 Radix 的 `Tooltip.Content`。它只借用 Radix 的触发与定位，不登记浮层；收到 Esc 时自己消失，不拦截事件。
- 按键注入另有环境因素：窗口不在前台时，Chromium 会丢弃 `sendInputEvent` 的按键。自检用 `Emulation.setFocusEmulationEnabled` 固定焦点；渲染进程重启后要重新设置。
- 全新目录没有默认模型时发送按钮不可用。自动化发送前先选模型，不要归因于焦点或选择器。
- 没有消息的新对话不在 `tasks/list` 里。判断“当前对话是否属于某个项目”要用当前对话的 `projectId`，查任务列表会漏掉草稿对话；删除或归档项目后曾因此停在已不存在的对话里。
- 回归验证：`node --test vora/packages/ui/index.test.mjs`，以及打包应用的 `independent/desktop-test.mjs`。

## KB-338：淡出中的登录舞台仍算弹窗，焦点会丢在 `body`

- 适用范围为[账号舞台](../../../packages/account/client.source.js)及其下面的界面。在 macOS arm64 打包应用验证，Windows 未验证。
- 症状：启动后焦点在 `body`，直接打字没有反应；自检偶尔停在 `workspace-terminal`，终端已显示提示符却没有焦点。
- 根因：舞台淡出的 240 毫秒内仍是 `role=dialog`，还在拦截按键与焦点。输入框和终端只在自己就绪时聚焦一次，看到有弹窗就跳过，舞台离开后没有人补上。
- 失败方案：延长等待时间。焦点已经丢了，等多久都不会回来。
- 规则：带退场动画的遮挡层从开始退场起就要去掉弹窗角色并设为 `inert`。被它挡住的界面用 [useGateClear](../../../apps/client/gate.mjs) 得知它已离开，再补上聚焦或打开自己的弹窗。
- 复现方法：把 `vora-stage-out` 临时改为 3000 毫秒，偶发失败会变成必现。偶发的焦点问题先记录 `focusin`、`focusout` 与弹窗出现和离开的时间，再调整动画时长验证。
- 回归验证：打包应用自检的 `renderer-restart` 检查输入框重新获得焦点，`workspace-terminal` 检查终端焦点。

## KB-339：上游出厂默认模型不代表用户的选择，账号头像不能只信响应类型

- 适用范围为[默认模型](../../features/assistant.md#默认模型)和[头像下载](../../../apps/host/account-avatars.mjs)。规则由下列检查覆盖，Windows 未验证。
- 上游基础配置写死 `deepseek-official / deepseek-flash`，用户登录 DeepSeek 账号后也不会改。设置页直接显示 `agentDefaultModel.currentSelection()` 时，没登录的用户会看到一个报错的“默认模型”，而新任务实际已经落到其他引擎。KB-326 只挡住了发送，没有解决显示。
- 规则：用户的选择单独保存；界面和新任务都读同一个解析结果，再把结果写回引擎。不要把引擎当前值当成用户选过的值。判断草稿该不该跟随默认模型，要看包含待切换的下一条路由；只看会话当前路由时，旧的待切换会一直留着，手动选的跨引擎模型也可能被覆盖。
- 对象存储常用 `binary/octet-stream` 或不带类型返回用户上传的图片。头像下载对这类响应按文件签名判断，明确声明为其他类型的仍拒绝。2026-12-22 用真实 DeepSeek 账号核对：同一账号修改前没有头像，修改后正常显示。
- 头像读不到时界面只有占位，原因写进 Host 日志（`[account-avatars]`），不含带签名的地址。没有这行日志说明账号没有返回头像。
- 回归验证：`check-partner-settings.mjs`、`independent/preferences-test.mjs`，以及 `node --test vora/apps/client/models/models.test.mjs vora/apps/host/account-avatars.test.mjs`。

## KB-340：同一个 `agy acp` 进程里，一个项目的规则会作用到其他会话

- 适用范围为 [Antigravity 引擎](../../features/assistant.md#antigravity-引擎)。在 macOS arm64 上用真实 `agy` 1.6.2 验证，Windows 未验证。
- 症状：两个会话分别打开项目甲和项目乙，甲的 `AGENTS.md` 规则和 `.agents/skills` 在乙的会话里同样生效。进程的启动目录也对所有会话生效。
- 规则：必须带 `--process-per-session`，并从中性目录启动。最低版本定为 1.6.1：官方更新日志写明这一版修复了工作进程过早退出、恢复会话后命令仍在旧目录，以及并发刷新登录令牌导致掉登录。
- `--app-data-dir` 只接受相对 `~/.gemini` 的路径，绝对路径会报错。沿用用户配置又要保留会话时，用相对路径指回自己的数据目录。
- `/compact` 只有作为唯一的文本发送才是命令；前后带任何其他内容块都会被当成普通文字。
- 运行中再发一条 `session/prompt`，前一条约 15 毫秒内以 `end_turn` 返回，此时工具可能还在跑。不能把它当成这一轮结束。
- 后台命令退出后，要隔几秒模型才开口，这段时间没有未完成的请求。空闲释放只看“没有进行中的一轮”会把会话提前关掉，后续回复随之丢失；会话的任何动静都要重新计时。
- 从没发过消息的会话也能用 `session/resume` 恢复。
- 回归验证：`check-partner-antigravity-engine.mjs`、`check-partner-antigravity-switch.mjs`。

## KB-341：`Readable.toWeb` 的流被中途放弃时，会从事件回调抛出未捕获异常

- 适用范围为把 Node 流转成 Web 流、且读取方可能随时离开的代码（视频拖动进度、关闭窗口、中断请求）。在 macOS arm64 的 Node 26.9.0 和安装包自带的 Electron Node 24.21.0 上复现，Windows 未验证。
- 症状：`TypeError [ERR_INVALID_STATE]: Invalid state: Controller is already closed`，栈里只有 `ReadableStreamDefaultController.enqueue` ← `onData` ← `flow` ← `resume_`，没有业务代码。`check-win-aigc.mjs` 在并行负载下因此偶发失败。
- 根因：读取时适配层调用 `resume()`，真正推数据排在下一个 tick。这之前流被销毁、Web 流被关闭，而缓冲区里还有数据时，Node 只看 `close`、`error` 事件是否已发出，仍会触发 `data`，适配层就往已关闭的流里写。
- 触发条件因来源而异。文件流只要取消就会触发。HTTP 响应经 `reader.cancel()` 或请求的中止信号结束时不会，因为 `ClientRequest` 会先摘掉响应的 `data` 监听；绕过请求直接调用响应的 `destroy()` 才会。`app-content/social-media.mjs` 只走前一种路径，所以保留 `Readable.toWeb`；给它加直接销毁响应的代码前要先换掉转换方式。
- 后果：DSH 启动时安装的 `installFailLoud` 会让 Host 打印 `fatal uncaught exception` 并以 1 退出，进行中的任务随之中断。Desktop 在整个运行期间最多自动重启 Host 三次，次数不清零。桌面主进程没有自己的处理函数，按 Electron 默认行为弹出错误框。
- 规则：这类媒体流用 [toWebStream](../../../packages/client-api/web-stream.mjs)。它放在 `client-api`，因为内置 App 不得引用 `runtime-adapter`，违反时打包会失败。它在 `pull` 里逐块读取，迟到的结果由 Web 流丢弃；取消 Web 流是释放来源的唯一途径，不再另外返回 `cancel` 去销毁来源。
- 复现方法：先读一块，等几毫秒让缓冲区重新填满，再发起一次读取并立即离开，每次都会触发。打开后立刻中断时缓冲区往往还是空的，只会偶发。
- 回归验证：`check-win-aigc.mjs` 的「读取途中拖动进度或关闭窗口」和 `node --test vora/packages/runtime-adapter/index.test.mjs`。

## KB-342：在临时目录里验证沙箱写入范围，结果永远是“能写”

- 适用范围为所有验证“哪些文件夹可写”的检查。在 macOS arm64 的真实 DSH 运行时上验证，Windows 未验证。
- 症状：检查把项目文件夹建在测试根目录下，没有授权的文件夹也写得进去，看起来像授权没有生效，或者让只查“能写”的检查白白通过。
- 根因：DSH 的 `workspace-write` 除了工作目录和额外授权的目录，还放行 `/tmp` 和 `os.tmpdir()`。测试把 `TMPDIR` 指到根目录时，根目录下的一切都可写。
- 规则：给 Host 单独的 `TMPDIR`（根目录下的 `tmp/`），被测文件夹放在它外面，并同时检查一个该被拒绝的文件夹。
- 回归验证：`node vora/apps/client/conversation/host-smoke.mjs <runtime>` 检查关联的文件夹能写、没关联的被拒，对话中途关联和取消都从下一轮生效。

## KB-343：弹窗里有自动聚焦的字段时，关闭后焦点回不到触发它的控件

- 适用范围为公用 [Dialog](../../../packages/ui/index.jsx) 中由状态控制打开、没有 `trigger` 的弹窗。在 macOS arm64 验证，Windows 未验证。
- 症状：关闭弹窗后焦点落到 `body`，键盘用户要从头开始找。
- 根因：在 `onOpenAutoFocus` 里记录“原来的焦点”太晚了。带 `autoFocus` 的字段在内容挂载时已经拿走焦点，记下来的是弹窗里的字段，关闭后它已不存在。
- 规则：在 `open` 变为真的那次渲染里记录 `document.activeElement`，此时内容还没有挂载。
- 回归验证：`node --test vora/packages/ui/index.test.mjs`。

## KB-344：弹窗叠在弹窗上时，`autoFocus` 会被下层抢回，jsdom 测不出来

- 适用范围为公用 [Dialog](../../../packages/ui/index.jsx) 的嵌套弹窗。在 macOS arm64 的打包应用里验证，Windows 未验证。
- 症状：从设置里打开的弹窗，焦点落在右上角的关闭按钮，而不是写了 `autoFocus` 的输入框。单独打开的弹窗正常。
- 根因：内容挂载时下层弹窗的焦点限制还在生效。Chromium 里它在 `focusout` 时就把焦点抢回，新字段收不到 `focusin`；随后上层弹窗自己找第一个可聚焦元素，找到的是关闭按钮。jsdom 的事件顺序不同，用 `onFocus` 记录目标的修法在单测里通过，在真实应用里无效。
- 规则：字段用 `data-autofocus` 标记，由上层弹窗在 `onOpenAutoFocus` 里聚焦它，不依赖挂载时的焦点事件。焦点类的修复必须在打包应用里再看一次。
- 回归验证：`node --test vora/packages/ui/index.test.mjs`。

## KB-345：本机 MCP 服务在终端里能启动，从程序坞打开的应用里找不到 `npx`、`uvx`

- 适用范围为 Host 启动用户填写的本机命令。在 macOS arm64 验证，Windows 未验证（应用与终端的 `PATH` 相同，不做额外处理）。
- 症状：开发时从终端启动一切正常，从程序坞或访达打开后报找不到命令。
- 根因：macOS 图形应用只有系统的 `PATH`，用户在 shell 配置里加的目录不在其中。
- 规则：用登录加交互的 shell 跑 `/usr/bin/env` 读取 `PATH`，只读一次并限时；取最后一行 `PATH=`，因为用户的配置可能先打印别的内容。子进程还要去掉 Electron 与 Node 自己的变量（`ELECTRON_RUN_AS_NODE`、`NODE_OPTIONS` 等），否则用户的 Node 程序行为会变。
- 回归验证：`node --test vora/apps/host/connectors/connectors.test.mjs`。

## KB-346：DSH 会话里重新登记同名工具，会让正在进行的一步失去全部工具

- 适用范围为 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 往会话 Agent 挂伙伴工具。在 macOS arm64 的真实 DSH 运行时上验证，Windows 未验证。
- 症状：模型正在生成时有一个连接器连上，随后的调用报 `unknown tool`，连没有变化的记忆和应用工具也一样，下一步又恢复。
- 根因：DSH 在每一步开始时记下可用的工具登记，执行时只认同一次登记。原来的做法是名单有变化就全部注销再登记，同名工具也成了新的登记。
- 规则：按工具名比较，只注销消失的、只登记新增的。
- 回归验证：`node vora/apps/host/connectors/smoke.mjs <runtime>` 在模型生成途中新增连接器，再确认原有工具照常执行。

## KB-347：断言直接比较 jsdom 元素，失败时测试会卡住并吃掉几个 GB 内存

- 适用范围为所有基于 jsdom 的 `node --test` 检查。在 macOS arm64、Node 26 上验证。
- 症状：单独运行通过，与全部检查同时运行时某个文件卡两分钟后失败，没有断言信息，内存涨到约 5 GB。
- 根因：高负载下固定等待 20 毫秒不够，`assert.equal(document.activeElement, element)` 失败；生成失败信息时要展开两个元素连着的整个文档。
- 规则：断言只比较布尔值、文字或属性，不传元素；操作之后等条件成立，不用固定时长。
- 回归验证：`npm run check` 与全部 `*.test.mjs` 同时运行。

## KB-348：弹窗或菜单关闭后，打开它的按钮会自己冒出提示气泡

- 适用范围为所有用 Radix Tooltip 的触发控件，包括桌面外壳和内置 App。在 macOS arm64 开发包中用真实指针和按键复现并验证。
- 症状：点「新建项目」再按 Esc，指针已经移开，「新建项目」的提示仍然弹出并一直停着；工作台「自定义」、内容运营「连接设置」相同。
- 根因：弹窗关闭时把焦点还给触发按钮，Radix 的 `Tooltip.Trigger` 把任何非指针按下带来的聚焦都当成键盘走到了控件上。
- 规则：触发控件的 `onFocus` 在 `relatedTarget` 为空时 `preventDefault`。退回的焦点来自已卸载的弹窗，没有来源控件；Tab 和方向键带来的焦点有来源控件，提示照常显示。外壳写在 [tip.mjs](../../../packages/ui/tip.mjs)，内置 App 只能引用自己目录里的界面文件，各自在提示组件里写同一行。
- 回归验证：`node --test vora/packages/ui/index.test.mjs`；开发包中打开再关闭上述弹窗，指针放在别处，页面里没有 `[role=tooltip]`。

## KB-349：放在 Host 里的令牌，本机 Agent 都拿得到

- 适用范围为 Vora 账号的令牌。Agent 和它的 MCP 服务都在 Host 进程下面运行，同一个系统用户能读 Host 写下的文件，Host 也会把 MCP 令牌发给连接器。
- 失败方案：画布取数最初写在 Host，沿用登录令牌。后端把花积分、删除和公开交给「界面令牌」以后，这个位置不再合适：令牌放在 Host，Agent 就能绕过「MCP 不能花积分、不能删除」的限制。
- 规则：权限比 Agent 大的令牌只留在桌面主进程，用系统钥匙串加密，请求也从主进程发出；Host 只在登录那一刻经手并立即交出。只有真正用到的构建才申请它。
- 刷新令牌用过一次就作废，重复使用会断开这台电脑的整条授权，所以同一对令牌的刷新必须合并成一次，换到的新令牌先写盘再使用。
- 局限：同一台电脑、同一个用户下没有绝对隔离，它挡的是 Agent 误用和顺手读取。
- 回归验证：`node --test vora/apps/desktop/canvas/token.test.mjs`。

## KB-350：Vora 不为视频签缩略图，封面用 `<img>` 会显示破图

- 适用范围为画布模式里项目封面、文件列表等混有视频的地方，连本机后端验证。
- 症状：封面第一张是视频的项目显示破图，返回状态却是 200，因为拿到的是视频文件本身。
- 规则：按 `asset.video` 分开画，视频用静音的 `<video preload="metadata">` 停在 `#t=0.1`，统一走 [Picture.jsx](../../../apps/client/canvas/Picture.jsx)。

## KB-351：`vora-ui` 自定义协议没有浏览器缓存，图片失败也不会自己重来

- 适用范围为桌面端经 `vora-ui://app` 代取的图片，在 macOS 打包应用里验证。
- 症状：云端封面偶尔缺一格，重新挂载后又正常；清空搜索后刚显示过的封面会重新读取。
- 已确认的原因：`<img>` 失败一次就触发 `onError`，不说明原因，组件不重试就一直停在占位。响应头写 `max-age` 不起作用，清空一次搜索仍向存储重新读取 7 次。线上那次读取为什么失败没有查到，本机 9 次冷启动没有复现。
- 规则：主进程对瞬时失败重试并以 503 告诉界面「可以再问」，404 表示文件不存在、不重试；要避免重复读取，就在主进程内存里保留缩略图，不靠响应头。
- 回归验证：`node --test vora/apps/desktop/canvas/canvas.test.mjs vora/apps/client/canvas/recover.test.mjs`；打包应用里让一半存储读取失败，全部封面在约 11 秒内补齐。

## KB-352：各侧页面同时挂载，共用控件不能写死 id

- 适用范围为外壳里切走后仍保留的页面（画布页、对话页），用无头浏览器运行构建产物验证。
- 症状：画布首页用了新对话的「交给」选择器后，页面上同时有两个 `#crew`，按 id 找到的可能是藏起来的那个。
- 规则：会被两个页面复用的控件由调用方传 id；只在一处用的才写死。子控件通过回调报告的状态（如「没有可用模型」）也不要放进它自己的 `key`，否则重新挂载又会触发回调，来回循环。
- 回归验证：打开画布首页，确认 `document.querySelectorAll('#crew, #canvas-crew')` 各只有一个。

## KB-353：钥匙串授权被拒后，本次运行里不会再问

- 适用范围为 macOS 上用 Electron `safeStorage` 保存的内容（界面令牌），依据 Electron 44.7.0 保留的 `os_crypt_mac.mm` 源码；打包应用换签名后弹窗并被取消的现象在开发版上出现过。
- 症状：应用重新打包后，macOS 再次询问钥匙串授权。用户取消后日志出现 `userCanceledErr`（-128），画布一侧显示「重新登录」，其实令牌文件还在。
- 根因：密钥只向钥匙串要一次，成功或失败都记住，之后 `isEncryptionAvailable()` 一直返回 false。应用内再试多少次都不会弹窗，只有重新启动进程才会再问。
- 规则：有密文而 `isEncryptionAvailable()` 为 false 时报 `locked`，保留文件，界面给「重新打开」；密钥拿到了却解不开，才算需要重新登录。应用内的「重试」对这种情况无效，不要提供。
- 规则：系统弹窗会要电脑密码，出现之前必须先由应用说明用途。`apps/desktop/keychain.mjs` 包住 `safeStorage`，用户在说明里点「继续」之前不调用 `isEncryptionAvailable()`；说明只在用户进到手机连接或画布时出现（`apps/client/keychain`），应用启动时不弹，点过「稍后」只能从「授权」按钮再打开；凡是要加密的地方都用它，不直接用 `safeStorage`。会不会弹这样判断：`security find-generic-password -s '<应用名> Safe Storage'`（不带 `-w`、`-g`，不弹窗，条目不存在时退出码 44）查条目在不在，再比对 `codesign -dvvv` 的团队编号或 CDHash 与上次获准时记下的值。
- 局限：用户在系统弹窗里只点「允许」时，应用分辨不出来，同一版本下次启动会直接弹窗，没有事先说明。
- 现状：beta 期的正式包也是临时签名，每个版本的签名都不同，用户每次更新后都可能遇到这个弹窗。换成固定的开发者签名后不再出现。
- 未验证：Windows 用 DPAPI，不经过钥匙串，没有在实机上确认。
- 回归验证：`node --test vora/apps/desktop/keychain.test.mjs vora/apps/desktop/canvas/token.test.mjs vora/apps/client/canvas/store.test.mjs vora/apps/client/remote/remote.test.mjs`。

## KB-354：伙伴晚到时输入框会被换掉，焦点跟着丢

- 适用范围为用 `Composer` 加 `SuggestingInput` 的页面，在连真实 Host 的打包应用里发现。
- 症状：画布首页刚打开时输入框有焦点，伙伴读到后焦点回到 `BODY`；「做同款」填好的文字也没有选中。无头页面里伙伴立即返回，看不出来。
- 根因：`Composer` 在没有 `chatId` 时画普通 `<textarea>`，有了之后换成 `SuggestingInput`，旧元素连同焦点和选区一起被移除。
- 规则：聚焦和选中要等伙伴到了再做；已经聚焦过的，在伙伴到达且焦点落在 `BODY` 时补一次，不抢用户移到别处的焦点。验证聚焦类行为时让 `partners/list` 晚一点返回。
- 回归验证：让 `partners/list` 延迟 1.5 秒，在「精选」点「做同款」，确认焦点在输入框并选中第一处可替换的文字。

## KB-355：Codex 线程同一时间只能由一个进程写入

- 适用范围为与 ChatGPT 桌面版共用 `~/.codex` 的 Codex 引擎，用 ChatGPT 26.1218.51550 自带的 app-server 在临时 `CODEX_HOME` 里验证。
- 症状：ChatGPT 更新重启后先载入了同一个对话，Vora Agent 发送时停在「发送结果未知」，输入框一直锁着，重启也不恢复。
- 根因：第二个进程的 `thread/resume` 返回 -32600 `thread <id> already has an active writer`。协调器的 `send` 没有像其他投递失败那样暂停队列，把错误抛给了界面；用户再删掉排队的消息，Host 就永远回答 `unknown`，而界面把它当成「还不知道」。
- 规则：占用报 `thread-in-use`，消息留在队列，由用户选「重试」或「新开对话继续」。新对话用新线程，只带交接摘要和原线程记录文件的路径（`thread/read` 在被占用时仍可读），不自动执行。不用 `thread/fork`：副本带着全部历史，在 Codex 里是两个同名会话，且副本依赖原线程的记录文件；实测一个带 13 张图（约 29 MB）的线程分叉后，首轮 94 秒没有任何输出（原因未证实）。占用方只是 `thread/unsubscribe` 不会马上释放，提示要写「完全退出」；`thread/archive` 会释放，但归档的线程要先取消归档才能恢复。查询类接口要能给出终局答案，界面不能因为一个不会再变的回答一直锁着。
- 回归验证：`node --test vora/packages/partners/core/engine/opening.test.mjs vora/apps/client/conversation/conversation.test.mjs`，`node vora/scripts/check-partner-codex-engine.mjs`，`node vora/apps/host/service-smoke.mjs RUNTIME`。

## KB-356：入场动画写了 `both`，里面的菜单就模糊不到背后的页面

- 适用：Chromium（用 Chrome 实测；独立客户端的 Electron 44 是同一内核），任何带 `backdrop-filter` 的浮层挂在做过透明度入场动画的容器里。
- 症状：对话页的模型、权限等菜单只变暗不模糊，背后的文字清楚地叠在菜单文字下面；`getComputedStyle` 读到的 `backdrop-filter` 完全正常。挂在 `body` 下的菜单没有这个问题，所以只有「部分」菜单坏。
- 根因：`.task-holder` 的入场动画用了 `animation-fill-mode: both`。动画播完仍在生效，浏览器一直把它当成透明度动画的容器单独合成，`backdrop-filter` 只能取到容器以内的内容。
- 规则：容器的入场动画不写 `both` 或 `forwards`，关键帧只写 `from`，结束后落回元素自己的样式。只写 `from` 也避免另一个问题：公共的 `vora-fade` 原来写了 `to { opacity: 1 }`，用在本身半透明的元素上（伙伴弹窗的头像柔光是 .36）会先冲到全亮再跳回，看起来闪一下。
- 回归验证：打开长对话里的模型菜单，菜单空白处看不到背后的字；逐帧读新建伙伴弹窗柔光的 `opacity`，应从 0 单调升到 .36。

## KB-357：OpenCode 同一进程里，同一目录的会话共用 MCP 服务

- 适用范围为 [OpenCode 引擎](../../features/assistant.md#opencode-引擎)，依据 OpenCode 2.6.7 的源码；没有在真实程序上复现。
- 根因：`opencode acp` 按目录保存 MCP 服务，后开的会话用同一个名字登记时会替换前一个。
- 后果：两位伙伴在同一个项目目录里工作时，会用到对方的工具和记忆。
- 规则：每个会话单独起一个 `opencode acp` 进程。类似的 `agy` 问题见 KB-340。接入新的外部引擎时，先确认 MCP、规则和权限是按会话还是按目录、进程保存。

## KB-358：`readline` 会在 U+2028 和 U+2029 处断行，把一条 JSON 切成两半

- 适用范围为所有按行传 JSON 的子进程（`core/engine/stdio-transport.js`）。
- 症状：模型输出或命令结果里带有这两个字符时，这条消息解析失败，可能一直等不到回应。
- 根因：Node.js 的 `readline` 把它们当作换行，而 JSON 允许它们原样出现在字符串里。
- 规则：按行传输的 JSON 只在 `\n` 处切分，去掉行尾的 `\r`。
- 回归验证：`node vora/scripts/check-partner-pi.mjs`。

## KB-359：DSH 设置里的模型信息要按提供商补默认值

- 适用范围为直接读 `ctx.settings.describe()` 里 `llm-pi-ai` 的代码，在 Vora 现用的 DSH 运行时上确认。
- 症状：传给 Pi 的模型没有上下文长度，输入类型为空。
- 根因：没有写的 `input` 会被设置结构补成空数组，不是 `undefined`；`defaultContextWindow`、`defaultMaxTokens`、`defaultInput` 在每个提供商里，不在顶层。DeepSeek 的设置在这个版本叫 `llm-deepseek`，主干源码里已改名。
- 规则：空数组按没有写处理；找 DeepSeek 的设置时看它用的密钥名，不看设置的名字。
- 回归验证：`node vora/scripts/check-partner-pi-switch.mjs`。

## KB-360：设置里的一行只能给当前状态生成文案

- 适用范围为“模型供应商”里的本机应用各行（`apps/client/setup/engines.mjs` 的 `rowOf` 和 `apps/client/models/EngineRows.jsx`）。
- 症状：有一个引擎还没安装时，打开“模型供应商”整页崩溃，报 `Cannot read properties of undefined`。
- 根因：文案写成“状态 → 文字”的对象，每次渲染会把所有状态的文字都算一遍，而 Host 只返回当前状态才有的字段。只用“已连接”的数据测页面时发现不了。
- 规则：对象里放函数，只调用当前状态那一个；新增状态或字段时，用只带该状态字段的数据测一遍每一行。
- 回归验证：`node --test vora/apps/client/models/programs.test.mjs`。

## KB-361：伙伴默认能写系统临时目录，测审批要用别处的路径

- 适用范围为“请求批准”方式下的 DSH 引擎，在 macOS 打包应用上确认。
- 症状：测试让伙伴写临时目录里的文件，一直等不到确认框，文件直接写成了。
- 根因：沙箱把系统临时目录算在可写范围内。写到范围外时也不会马上询问：第一次调用先返回 `file access denied`，模型带 `sandbox_permissions` 和 `justification` 再调用一次，才出现确认框。
- 规则：用假模型测审批时，目标路径放在工作区和临时目录之外，并让假模型在被拒绝后带这两个参数重试。
- 回归验证：`vora/apps/desktop/remote/e2e.mjs` 第 4 项。

## KB-362：普通的「已允许」不会每次都在对话里留一行

- 适用范围为 `packages/partners/ui/timeline.js`。
- 症状：审批记录里有手机名，界面上却找不到；只有“已拒绝”会显示。
- 根因：允许后工具照常执行，时间线因此有意省略，只计入它的序号。同一段工作里只留最近一次，伙伴私聊里一次也不留。
- 规则：记录带 `by`（在手机上允许）或 `always`（始终允许，还能恢复询问）时要显示，判断在 `isPlainGrant`。给审批记录加新信息后，在真实对话里分别看允许和拒绝，只测组件发现不了。
- 回归验证：`node vora/scripts/check-partner-chat.mjs`。

## KB-363：Windows 上命令不存在，要等外壳退出后才从 `onerror` 报出来

- 适用范围为用 `cross-spawn` 启动程序的代码，包括 MCP 客户端的 `StdioClientTransport`。
- 症状：连接一个没安装的本地程序，macOS 上原因是 `command-missing`，Windows 上是 `exited`，附带系统语言的“不是内部或外部命令”。
- 根因：`cross-spawn` 在 Windows 上找不到可执行文件时改由 `cmd.exe` 启动。外壳本身启动成功，`start()` 随之完成；外壳以 1 退出后，`cross-spawn` 才补发 `ENOENT`。这时 `connect` 只会因管道关闭而失败，`ENOENT` 只到达 `client.onerror`。
- 规则：判断启动失败的原因时，同时看 `connect` 抛出的错误和 `client.onerror` 收到的 `spawn` 错误。不解析 `cmd.exe` 的提示文字，它随系统语言变化。
- 回归验证：Windows 上运行 `node vora/apps/host/connectors/smoke.mjs RUNTIME`。

## KB-364：测试只在 Windows CI 上失败的两种写法

- 适用范围为使用临时目录的测试，在 GitHub 的 Windows 运行器上确认。
- 症状：路径断言里一边是 `C:\Users\RUNNER~1`，另一边是 `C:\Users\runneradmin`；或者用例全部通过，最后删除临时目录报 `EPERM`。
- 根因：运行器的临时目录是 8.3 短路径，`realpathSync.native` 会展开成长路径，`realpathSync` 不会，而产品和 DSH 沙箱都用前者。Windows 也不允许删除仍被打开的 SQLite 数据库。
- 规则：期望值用 `realpathSync.native` 计算。测试打开的 `PartnerRegistry` 等数据库在删除目录前关闭，不靠重试或忽略错误。
- 回归验证：`node --test vora/packages/runtime-adapter/index.test.mjs vora/apps/desktop/remote/remote.test.mjs`。

## KB-365：回答里的图片要在写完那一刻留一份

- 适用范围为 Agent 回答里用绝对路径指向的图片和视频（`apps/host/reply-files.mjs`）。
- 症状：当天能看的图，过几天打开同一条对话变成「文件已不存在」。
- 根因：各引擎把生成的图放在系统临时目录或自己的缓存目录，系统会清理；同一路径也可能被下一次生成覆盖，旧回答因此显示新图。
- 规则：回答入库时就复制项目以外的媒体，副本按「消息 ID + 路径」命名；读取时有副本就用副本。项目里的文件不复制，显示当前内容。
- 回归验证：`node --test vora/apps/host/reply-files.test.mjs`。

## KB-366：请求过滤拦不住 WebRTC 和 DNS 预解析

- 适用范围为运行不可信网页的隔离视图（`apps/desktop/preview.mjs`、`local-page.mjs`），在 Electron 44.7.0 上确认。
- 症状：`webRequest.onBeforeRequest` 已拒绝所有外网，页面仍能通过 TURN over TCP 连到外部服务器，`<link rel="dns-prefetch">` 仍会发出 DNS 查询。
- 根因：两者都不是普通网络请求。`disable_non_proxied_udp` 只限制 UDP；CSP 的 `webrtc 'block'` 在这个版本不起作用。
- 规则：用 `blink-settings=dnsPrefetchingEnabled=false` 关掉预解析；用 `enable-features=ConnectionAllowlists` 加响应头 `Connection-Allowlist` 限制 WebRTC。升级 Electron 后用一个本机 TCP 监听和 `session.netLog` 重新确认。
- 另外：Electron 主进程用 ES 模块时，顶层 `await app.whenReady()` 会一直等不到，要写成 `.then()`。

## KB-367：打包应用自测时不要在启动途中刷新页面，也不要用脚本藏登录页

- 适用范围为用远程调试端口驱动打包应用的验收脚本。
- 症状：应用退出并报 `ERR_ABORTED (-3) loading 'vora-ui://app/index.html'`；或者点击正常、键盘全部没反应。
- 根因：主进程在等首屏 `loadURL` 完成，这时 `location.reload()` 会让它按启动失败处理。登录页在 `window` 上拦截键盘和焦点，只用样式隐藏时拦截仍在。
- 规则：等 `document.body.dataset.ready === 'yes'` 后再操作，需要重来就重启应用；登录页点「暂不登录」离开。右侧网页是独立视图，不在主页面截图里，要连接它自己的调试目标检查。

## KB-368：滚到顶带后面的按钮会让窗口拖不动

- 适用范围为独立客户端的窗口顶带（`apps/client/window.css`、`index.html`），Electron 44.7.0，macOS 26.4 arm64 实测；Windows 用同一套规则，只在 macOS 上切换平台标记核对过，未在实机验证。
- 症状：新对话里顶带能拖，长对话或带图片的对话里拖不动、双击也不放大；侧栏上方一直拖不动。
- 根因：Electron 按 DOM 顺序叠加每个声明了 `app-region` 的元素的几何框，不管层级、`overflow` 裁切和滚动。全局的 `button { no-drag }` 让滚出视野的消息按钮和图片从顶带里挖走自己的框。侧栏上方则从来没有声明。
- 规则：只有页面第一个元素 `.window-band` 声明 `drag`，只有压在顶带上的控件声明 `no-drag`。横向滚动的标签行按可见的外框整体扣除，里面的标签写 `initial`。覆盖整窗的登录页不扣除，图片查看器由自己的顶栏提供拖拽。
- 排查方法：CDP 合成事件绕过窗口层，测不出来。在测试副本的主进程里挂一个 N-API 模块，对窗口边框视图逐点调用 `hitTest:`：返回窗口边框视图的点可拖，返回 `RenderWidgetHostViewCocoa` 的点归页面。再与 `elementFromPoint` 对照，能同时找出拖不动的空白和点不到的按钮。
- 回归验证：`independent/client.test.mjs` 断言构建后的样式里只有这两处 `drag`、其余声明都限定在桌面平台下，且 `.window-band` 是页面第一个元素。

## KB-369：Codex 的一次性请求要开临时会话，否则每次都在用户的记录里留一份

- 适用：用 app-server 自己发一次请求的地方（`CodexEngine.completeText()`，提示词建议和对话命名都走它）。
- 症状：每条建议、每次命名都在 `~/.codex/sessions` 里多出一个约 160 KB 的会话文件，用户自己的 Codex 里也能看到。
- 规则：这类会话的 `thread/start` 传 `ephemeral: true`。检查里数「任务开了几个会话」时排除它们，不能取最后一个 `thread/start` 当作任务的会话；Antigravity 按工作目录区分。
- 回归验证：`check-partner-codex-engine.mjs` 断言辅助会话的参数，`check-partner-codex-switch.mjs`、`check-partner-antigravity-switch.mjs` 只数任务自己的会话。

## KB-370：引擎的会话文件和模型实际读到的不完全一样

- 适用：`Engine.readContext` 的读取器（`core/codex/context.js`、`core/pi/context.js`、`packages/runtime-adapter/dsh-context.mjs`）。Pi 1.11.0 和真实 Codex rollout 上核对过。
- 事实：
  - Pi 的系统提示分段记录，后写的同名段落替换前面的，模型只收到合并后的一份；失败后重试的回复用 `context_edit` 剔除，仍留在文件里；压缩后从 `firstKeptEntryId` 起保留，系统提示以压缩条目里的为准。
  - Codex 压缩后以 `replacement_history` 重新开始，之前的条目还在文件里，但模型不再读到。
  - Pi 不保存调用方的消息 ID，同一句话会出现多次，要用时间区分。
- 规则：按引擎自己重建上下文的规则折叠，不要直接列出文件里的全部条目。改读取器后，用真实程序接本机假模型跑一次，对照实际请求。
- 回归验证：`core/engine/message-context.test.mjs`、`packages/runtime-adapter/dsh-context.test.mjs`、`scripts/check-shipped-engine.mjs`。

## KB-371：DSH 有两条把会话发回厂商的通道，关掉一条不够

- 适用：DSH 0.2.2-rc.5 的预装层；升级引擎后要重新核对。
- 事实：`session-log-deepseek` 在用官方 API 时附带会话日志；`session-telemetry-otel` 在用户点赞、点踩时上传。两条各自独立，前者有设置项，后者没有。
- 规则：都在 `independent/boot.mjs` 写出的 `vora-listener.patch.yml` 里停用，不做成开关。引擎升级时检查有没有新增的上传插件。
- 回归验证：`independent/tests/smoke.mjs` 断言两个插件都是停用状态；用旧的 `boot.mjs` 跑会失败。

## KB-372：换掉已打包引擎里的文件后，要重算 runtime.json 的摘要再打包

- 适用：不重建引擎，拷一份 `runtime-signed` 换上新的 `boot.mjs` 做真机检查。
- 症状：窗口不出现，日志报 `runtime-integrity`；只改应用包里的 `runtime.json` 则报 `invalid-runtime`。
- 根因：Host 启动前核对引擎目录的摘要，应用包里另存了一份同样的值。
- 规则：替换文件后用 `computeRuntimeDigest` 改写 `runtime.json` 的 `sha256`，再重新打包应用层。

## KB-373：测试里不要对 jsdom 节点用 `assert.equal`

- 适用：`node --test` 加 jsdom 的界面测试。
- 症状：断言失败时测试进程跑一两分钟后整个崩掉，只报「test failed」，没有断言信息。
- 根因：`assert.equal(node, null)` 失败时要把整个节点展开成文字，节点连着 window 和 React 的内部结构，内存被撑爆。
- 规则：先变成布尔值或文字再比较，如 `assert.ok(!card())`、`assert.equal(card().textContent, …)`；运行时加 `--test-timeout`。
- 回归验证：`apps/client/updates/updates.test.mjs`。

## KB-374：Codex 子 Agent 的批准请求会被自动拒绝，用户看不到

- 适用：`core/codex/engine.js`、`core/codex/sub-agents.js`、`core/codex/app-server/`；2026-12-26 查明，Codex 实测用 ChatGPT 应用自带的 app-server。
- 症状：子 Agent 要批准的事没有出现，它的过程也不显示；`check-partner-codex-engine.mjs` 在机器很忙时约 1%～3% 报「timed out waiting for what the sub-agent asks」。请求没有挂着：子线程没人订阅，宿主按规定自动回 `decline`。
- 根因一：`await` 后面的代码要等同一次读到的所有行都处理完才运行。`turn/start` 的应答和后面的事件一起读到时，这一轮还没有 ID，主线程的事件会排队等 ID，子线程的开始和请求却已经被丢弃和拒绝。
- 根因二：Codex 各线程的事件互不排队。真实 Codex 上，子线程的 `turn/started` 有时先于派出它的条目（并发 16 个进程时，`collabAgentToolCall` 300 次里 8 次，`subAgentActivity` 300 次里 1 次）。丢了开始通知，这个子 Agent 后面的过程和请求就全丢了。
- 规则：应答决定后续消息归谁时，用 `request` 的 `onResult` 在处理下一条消息之前接住它，不写在 `await` 后面。不要假设两条线程之间的先后：没人订阅的线程开始一轮，且 `rootTurnId` 是正在进行的那一轮，就先接住，它的事件和请求按顺序等到派出它的条目来了再处理；这一轮先停下时，子 Agent 一起停，请求按拒绝回答。
- 真实顺序可以不花额度地测：临时 `CODEX_HOME` 里配一个指向本机的 `model_providers`（`wire_api = "responses"`、`requires_openai_auth = false`），由假接口回 `spawn_agent` 和 `exec_command` 调用。
- 回归验证：`check-partner-codex-engine.mjs` 的 `[sub-agent-at-once]`（一次写出，含已认识的子 Agent）、`[sub-agent-first]`（先提问后点名）、`[sub-agent-unnamed]`（一直没有点名，停止时拒绝并停下）。

## KB-375：群里交办的工作有两条落点，关联项目和不关联要各走一遍

- 适用：改 `group-work` 消息、`foldWork`、`messagePage` 的 `exceptWork`，或工作会话的时间线。
- 症状：关联了项目的群一切正常；没关联项目时，伙伴私聊里看不到这件工作是谁在哪个群交办的，进行中还显示「说点什么吧」。
- 根因：没有项目的工作进私聊，消息带着 `content.work`。私聊会把一件工作的步骤收成一条，进行中的步骤由后端略过；`group-work` 也带着同一个编号，被当成步骤一起去掉了。
- 规则：`group-work` 是要求，不是步骤，和用户的消息一样始终显示。按 `content.work` 过滤消息的地方都要把它排除在外。
- 回归验证：`apps/client/conversation/work-rows.test.mjs`、`packages/partners/core/groups/work.test.mjs`。

## KB-376：不打安装包也能在真的桌面应用里验收界面

- 适用：只改了 `apps/`、`packages/`，引擎没变，想看真窗口。
- 做法：`node independent/desktop.mjs <已有的 runtime> <electron 的 dist> .build/<自己的目录>` 只读引擎、几秒生成一份应用。启动时设 `VORA_INDEPENDENT_HOME`、单独的 `HOME` 和 `CODEX_HOME`，加 `--remote-debugging-port` 和 `--use-mock-keychain`；数据目录不同，可以和正在用的应用同时开。改了界面后用 `buildClient` 覆盖应用里的 `apps/client` 再重启。
- 注意：这种目录没有签名和更新配置，不能用来验证更新、公证和首次打开。页面里的 `location.reload()` 会被外壳拦下，要用调试协议的 `Page.reload`。

## KB-377：Codex 崩溃后马上关闭引擎，会留下一个新拉起的进程

- 适用：`core/codex/app-server/host.js`、`core/codex/engine.js`；2026-12-26 查明。
- 症状：`check-partner-codex-engine.mjs` 已经打印通过，偶尔（240 次里约 1 次）仍在删临时目录时报 `ENOTEMPTY`。产品里的表现是 Codex 刚崩溃就断开或退出时，关闭完成后又起了一个没人管的 Codex 进程。
- 根因：宿主的 `request()` 对任何请求都会先启动进程。崩溃的进程还在收尾时 `hasStarted` 仍为真，调用处的判断拦不住，收尾用的 `thread/unsubscribe` 就排队启动新进程。这时 `shutdown()` 发现已有关闭在进行，直接返回它，没有取消排队的启动。
- 确认方法：在检查删目录的那一刻数还活着的子进程，修复前 10 次里 10 次都有 1 个，修复后没有。`ENOTEMPTY` 要这个进程正好在删目录时写日志才出现，所以很少见；只看它有没有再出现，判断不了修没修好。
- 规则：`turn/interrupt` 和 `thread/unsubscribe` 放掉的东西随进程一起消失，没有进程就算完成，由宿主统一处理（`RELEASES`），调用处不再判断。`shutdown()` 每次都取消排队的启动，之后的请求仍可重新启动；引擎关闭用 `dispose()`，之后任何请求都不再启动进程。先登记关闭，再通知订阅者，订阅者当场发出的请求才会等旧进程关完。
- 回归验证：`check-partner-codex-client.mjs` 用可控的假连接覆盖崩溃收尾、排队启动、关闭途中的启动和彻底关闭；`check-partner-codex-engine.mjs` 末尾覆盖辅助模型那一轮崩溃后立即关闭引擎，以及不关闭时下一次请求重新启动。

## KB-378：`text-box: trim-both` 只能用在单独一段文字上

- 适用：聊天气泡、任何会显示 Markdown 的容器。
- 症状：第一段一换行，第二段就叠在它的末行上。只有一段的消息看不出来，用假数据测容易漏掉。
- 根因：`trim-both` 裁掉段落首行上方和末行下方的行距，`margin:0` 又去掉了段间距，相邻两段之间就没有空隙了。
- 规则：多段文字只裁第一段的上边和最后一段的下边，段间距保留。界面验收的数据里要有多段、带列表、第一段会换行的长消息。
- 回归验证：在群里看一条「两行的段落 + 一段 + 列表」的伙伴消息。

## KB-379：给 `agy` 沙盒开写权限，会连带关掉它对敏感文件的询问

- 适用：Antigravity 引擎的「请求批准」，以及以后改 `agy` 的权限规则或升级 `agy`。
- 现象（1.6.4 实测）：`accept-edits` 模式加 `--sandbox` 时，沙盒里的命令连项目文件夹都写不了，要有 `write_file(.)` 规则才行。这条规则同时会让文件工具改 `.git`、`.vscode`、`.env`、`.npmrc` 时不再询问。
- 规则：允许写项目的规则要和逐个写名字的 `ask` 规则一起给。`ask` 不支持通配（`**/.env` 不起作用），`agy` 也没有公开这份名单，现在的名单是逐个文件试出来的。这些设置放在 `--cli_dir_name` 指定的单独目录，只给沙盒进程用，否则计划模式也能写文件。
- 残留：少见的 `.env.<名字>` 不在名单里；沙盒里的命令新建 `.env` 不问。
- 回归验证：`check-partner-antigravity-engine.mjs` 的「asking before what leaves the folders」一节。升级 `agy` 后要用真实账号重试一次名单。

## KB-380：把正在显示的元素移到别处，怎样不丢滚动位置

- 适用：`apps/client/conversation/Preview.jsx`，以及任何要把同一份内容在两个容器之间搬动的界面。
- 症状：会话从右侧移到小窗后回到了开头，草稿和焦点都还在。
- 根因：`moveBefore` 会保留滚动位置，但新容器还没有高度时，内容全部放得下，浏览器把位置归零。小窗的尺寸是挂载后才算出来的。
- 规则：移动前新容器就要有接近最终的宽高，可以先不可见。不支持 `moveBefore` 时退回 `append`，只丢滚动位置。
- 相关：弹出菜单挂在会话自己的元素里时，会被小窗的 `overflow:hidden` 裁掉，焦点还会把小窗里的内容顶偏。预览的菜单和对话框挂在 `body` 下的 `.preview-layer`，它带 `task-page` 类，因为会话的样式变量声明在这个类上。
- 回归验证：在右侧把会话滚到中间再点「小窗打开」，位置不变；在小窗里打开模型菜单，菜单完整显示。

## KB-381：客户端接口多一层参数检查，改字段名要一起改

- 适用：`packages/client-api/index.mjs` 和各个 `*-rpc.js`。
- 症状：Host 和界面都改用 `projectIds` 后，单元测试全过，真的建群却报「请求参数无效」。
- 根因：客户端请求先按 `client-api` 的参数表检查，两边的单元测试都直接调用各自的函数，绕过了它。
- 规则：增删或改名请求字段时，同时改参数表和 `client-api/index.test.mjs` 里的样例。

## KB-382：宿主送进会话的消息，要逐处写明它不是用户说的

- 适用：给 `core/engine/conductor.js` 的队列新增一种由宿主发起的输入，例如 `group-work`、`request-answer`。
- 症状：漏掉一处，表面上能用，但伙伴会把宿主的话当成用户说的，或者一次「结果」被当成用户刚发的消息去命名、插话、编辑。
- 根因：队列默认把输入当成用户消息。来源不是一处决定的：入队时的 `inputs[].grants`、落库的 `inputRow`、`TURN_INPUT`、交接文字、队列里的显示、编辑和插话，各有一份判断。
- 规则：新增一种时一起改这几处：`registry.js` 的 `inputRow`、`TURN_INPUT`；`conductor.js` 的 `dispatch`（要传 `inputs`，否则没有 `grants`）、`queue`、`steerQueued`、`editQueued`、`work`；`handoff.js` 的 `HANDED`。`grants` 一律给 `false`，再测一次换引擎后的交接文字。
- 回归验证：`packages/partners/core/groups/opening.test.mjs` 的「once」一项。

## KB-383：从别处推导出来的状态，要先列清「证据没了」时怎么算

- 适用：任何不存状态、靠会话或工作记录现算的界面。
- 症状：群或会话一删，已经交付、等用户看的任务悄悄回到「计划待办」，像是没人做过。
- 根因：推导时先看「有没有会话、有没有执行记录」，再看「交付过没有」。前两样会跟着群和会话一起删，交付时间和结果写在任务自己身上，还在。
- 规则：写推导表时，每一种依据都补一行「它被删了算什么」，并各测一次：删群、删伙伴、删会话、重启。写在任务自己身上的事实（交付、关闭）先于从别处查来的。默认落在「正在执行」的分支要能说出是谁在做，说不出就是中断，否则停下以后会一直显示在做。
- 证据边界：出自任务看板，看板已在 2026-12-30 随群聊派活重做移除，规则继续适用。

## KB-384：共用菜单放进自带应用的弹窗，要先看两边是不是同一套层级

- 适用：`packages/app-content/ui/`，以及任何从 DSH 插件迁过来、自己声明层级令牌的页面。
- 症状：点「转入任务」没有反应。菜单其实打开了，压在作品弹窗下面，看不见也点不到；单元测试和构建都通过。
- 根因：内容运营的弹窗层级还是嵌在 DSH 页面里时的 1000 多，共用菜单用的是 DESIGN.md §5.3 的 70。
- 规则：自带应用的层级令牌一律指到 `--vora-z-scrim`、`--vora-z-modal`、`--vora-z-float`，不写数字，也不为某一个菜单单独抬高。在弹窗里新放一个共用控件后，用构建出来的客户端真点一次。
- 回归验证：`packages/app-content/app-content.test.mjs` 的「the dialogs of content take the layers every App shares」。

## KB-385：模型要用已有的东西时，给它编号，不让宿主按名字猜

- 适用：`packages/partners/core/groups/voice.js`，以及任何让模型「接着用已有那一件」的工具。
- 症状：看板上记了三件 Bug，伙伴一次改完，却多出第四件「修复三个登录缺陷」；复测通过后那三件还在待办，大任务停在 2/5。
- 根因：工具只收提出人的名字，宿主按标题去配。标题几乎不会一样，开着的又不止一件，配不上就悄悄新建。
- 规则：把已有的列成编号给模型看，工具收编号，允许一次选几件。该选没选时返回提醒并写出编号，不替它猜，也不悄悄新建。一次执行带几件时，状态、复测、退回和「停下来」都要按整组想一遍：只停其中一件，不能把别的也停掉。
- 证据边界：出自任务看板，看板已在 2026-12-30 随群聊派活重做移除，规则继续适用。

## KB-386：压缩也算「引擎在运行」，插话要单独排除

- 适用：`conductor.js` 的 `canSteer()`、`queue().steerable`，以及以后按 `handle.running` 判断的地方。
- 症状：压缩期间发消息，出现「插话没有送达」的红色提示，像卡住了；压缩结束后消息才一起得到回复。
- 根因：压缩时引擎的 `running` 为真，`canSteer()` 就认为能插话，但引擎拒绝把消息插进压缩。提示不会自己消失，消息离开队列后仍说「还在队列里」。
- 规则：`state.turn === 'compaction'` 时只排队。说某条排队消息的提示，在它离开队列时一起消失（`chat-store.js` 的 `waiting`）。没人等的空闲整理（`state.tidying`）对外一律算空闲。
- 验证：`chat-clear.test.mjs`；真实 Codex 上压缩开始后 0、1.5、4 秒各打断一次，3～5 毫秒停下，之前的上下文完好（2026-12-27）。

## KB-387：清空一个会话时留一行标记，序号不能从头数

- 适用：`registry.js` 的 `clearSession()`。
- 根因：评价、翻页和客户端合并都按消息的 `seq` 认消息，序号按现有最大值加一。全部删掉后会从 1 重新开始，新消息会顶替旧消息的位置，客户端也会把旧消息并回来。
- 规则：清空时先写一行 `cleared` 再删更早的，接口不返回这一行，只在 `partners/chat` 里给出它的序号 `cleared`；客户端只保留序号更大的消息。清空后事件流从头开始，拿着旧游标的客户端（含手机）会收到 `reset` 并整页重读。
- 验证：`chat-clear.test.mjs`、`apps/client/talk/talk.test.mjs`。

## KB-388：断言不要直接比较两个 DOM 节点，超时要连子进程一起结束

- 适用：所有用 jsdom 的测试和 `scripts/check-*-client.mjs`，以及自己包一层超时去跑 `node --test` 的时候。
- 症状：`draft-input.test.mjs` 空闲时每次都过，机器忙时偶尔不结束，既不报失败也不停涨内存；几份叠在一起后整台电脑内存告急并重启（2026-12-27）。
- 根因：两件事叠加。`assert.equal(document.activeElement, field)` 不相等时，Node 为了写出差异会展开整棵 jsdom 与 React 对象图，约 1 秒涨 2 GB。不相等的原因是 Radix 菜单关闭后用 `setTimeout(0)` 归还焦点，测试只等菜单消失就去聚焦输入框，忙的时候会排在归还之前。另外，只杀外层 `node --test`，它拉起的测试进程会变成孤儿继续涨。
- 规则：节点只比是不是同一个，写 `assert.ok(a === b, '说明')`、`assert.ok(!document.querySelector(…))`，或者比 `id`、文字。菜单、弹窗关闭后要接着操作焦点，先等焦点回到原来的按钮。跑测试的超时要结束整个进程组，并看住总内存；不并行压测。
- 回归验证：`draft-input.test.mjs` 降到后台优先级连跑；在菜单消失的那一刻就聚焦，会在 1 秒内报「the focus went to partner-menu」，内存不涨。

## KB-389：`package.mjs --dir` 不认 `--output`，会覆盖开发版

- 适用：想打一个单独的测试包，又不想动用户正在用的开发版时。
- 症状：执行 `node vora/scripts/package.mjs darwin-arm64 --dir --output <自己的目录>`，自己的目录是空的，`.build/independent/mac-arm64/unsigned-out/` 里的开发版被换成了新代码（2026-12-27）。
- 根因：`--dir` 模式直接返回固定工作目录 `unsigned-out` 里的应用，`--output` 只决定正式安装包放在哪。`dev-mac.mjs` 启动的正是这个目录。
- 规则：测试包不要用 `--dir --output`。要单独打包，就复制暂存目录，再让 electron-builder 输出到自己的目录。改动升了伙伴库版本时，先备份 `partners.db`，因为旧版应用读不了升级后的库。
- 回归验证：打包前后各看一次 `unsigned-out` 的修改时间，应该不变。

## KB-390：到点触发的一轮没有用户在场，权限判断要单独处理

- 适用：`core/schedules/`、`core/system/requests.js` 的 `mayGoAhead`，以及以后任何不由用户发起的一轮。
- 症状：按「用户这一轮说过的话」判断能不能做事的工具，在定时触发的一轮里要么全部拒绝，要么把很久以前的话当成刚说的。
- 规则：定时的一轮以任务里保存的原话为准，只够做这件事本身；需要系统能力时一律先问，「总是允许」也不例外。执行记录和对话行在任务真正送到引擎时才写，应用中途退出的记为没做成，还没开始的重新排队。
- 回归验证：`core/schedules/schedules.test.mjs` 里「nobody is there」和「what was cut off」两项；真实模型设了一次性提醒并准点执行（2026-12-27）。

## KB-391：测试包会用到本机已登录的 Antigravity

- 适用：用独立的 `VORA_INDEPENDENT_HOME` 打测试包走查时。
- 症状：数据目录和 `CODEX_HOME` 都是空的，点「允许」「重试」后伙伴仍然真的回了话（2026-12-27）。
- 根因：Antigravity 的登录不在这两个目录里，测试包照样能用，会消耗用户的额度，伙伴也真的会用工具。
- 规则：走查脚本要点会触发一轮的按钮时，先当它会真的执行；种子数据里的任务写成无害的内容。电脑上没登录时，这一步要改用脚本化引擎。

## KB-392：electron-builder 按启动时所在的目录找 `package.json`

- 适用：从项目外的脚本调用 electron-builder 打测试包。
- 症状：`package.json not found at <脚本所在目录>`，目录里只剩半个应用。
- 规则：先切到 `vora/` 再运行打包脚本。

## KB-393：在应用窗口里显示第三方登录页要注意的几件事

- 适用：`apps/desktop/sites.mjs`，以及以后任何把第三方官方页面嵌进应用窗口的登录。
- 裁切：登录面板按桌面宽度排版，窄于约 1100 时会横向溢出。按「舞台宽度 / 1100」缩放页面，最大 1。
- 二维码空白：窗口被别的窗口完全挡住时，Chromium 会节流并停止绘制。创建页面时关掉 `backgroundThrottling`；隐藏的页面也要给一个正常的尺寸，否则读不到渲染结果。
- 加载被打断：抖音首次访问先返回一个会自己刷新的过渡页，正在执行的脚本永远不会返回，`loadURL` 会报 `ERR_ABORTED`（-3）。等待时同时监听跳转和进程退出，-3 不当作失败，以 `dom-ready` 算打开。
- 外部应用：抖音登录后会反复请求 `openExternal`，不拒绝就会弹系统提示。权限请求和检查都直接拒绝。
- 判断登录成功看页面自己的登录状态，不看登录面板有没有消失；平台可能已经不认页面记着的登录，这时清掉分区再打开一次。
- 原生页面永远盖在网页上面。要显示弹窗、切换页面时先把它隐藏，不要指望层级。
- 回归验证：`node --test apps/desktop/sites.test.mjs packages/app-content/social-library.test.mjs`；2026-12-27 在 macOS 用真实账号走过扫码、两步认证、读取和重开。Windows 未验证。

## KB-394：在本机识别语音时要注意的几件事

- 适用：`packages/speech`、`apps/host/voice/dictation.mjs`，以及以后任何从页面把二进制声音交给 Host 的功能。
- 二进制参数：页面送到 Host 的 `Uint8Array` 会变成 `Buffer`，它可能共用一大块内存，`slice()` 也不复制。要用 `new Uint8Array(value)` 复制一份，再取 `.buffer`，否则会读到别的数据。
- 原生模块：`sherpa-onnx-node` 和用它的进程必须在 asar 外面，路径里的 `app.asar` 换成 `app.asar.unpacked`。各平台的原生包是可选依赖，跨平台打包要按 `package-lock.json` 的校验值单独取。
- 没有人说话的片段，SenseVoice 会输出 `그.` 之类的字，要过滤。
- 模型文件内容损坏时，sherpa-onnx 在加载时抛出 C++ 异常，整个进程以 SIGABRT 退出，JS 里接不到错误（2026-12-28 用全零文件实测）。所以识别放在单独的进程里，文件要大小和 SHA-256 都对才改成正式名字。
- 不是流式的模型也能边说边出字：只重识别还没定下来的一段，段落太长时在安静处切开。
- speech.cpp 0.20.3 的 `speech worker <模型>` 用一行一个 JSON 收发，协议版本 4，输出 24 kHz。macOS arm64 的 `speech` 可单独运行。Windows x64 要带上同包的 DLL。没有 Intel Mac 版。
- `sherpa-onnx-node` 标的是 Apache-2.0，预编译库却带有 GPL-3.0 的 espeak-ng。检查二进制时搜 `espeak-ng`，只搜 `espeak` 会误中 `OfflineSpeaker`。关闭 `SHERPA_ONNX_ENABLE_TTS` 后仍导出 Node 插件需要的符号，只替换 macOS 的 `libsherpa-onnx-c-api.dylib` 或 Windows 的 `sherpa-onnx-c-api.dll` 即可。Visual Studio 多配置生成器要指定 `--config Release`，DLL 在 `bin/Release`，`lib/Release` 下是导入库。
- Windows x64 实测中英文短句经 speech.cpp 合成、转为 16 kHz 单声道后，随包 SenseVoice 识别进程能还原文本。回归时用 `independent/verify-installer.test.mjs` 的 Windows 样例检查缺库和含 espeak-ng 的情形，再按[打包与校验](../../../independent/README.md#windows-打包与校验)核验实物。麦克风权限和扬声器播放需另测。

## KB-395：判断登录页是否离开，不能在首次渲染时读

- 适用：`apps/client/gate.mjs`，以及任何要等登录页离开才开始的界面。
- 登录页在首次渲染提交时才给 `<html>` 加上 `data-vora-gate`。同一次渲染里读，会得到「已经离开」，动画就在登录页底下播完，用户什么都看不到，截图也看不出来。
- 做法：初始值一律当作没离开，提交之后再读。检查时录下每个阶段的时间，不能只看最后一张截图。
- 回归验证：`node --test apps/client/setup/setup.test.mjs`。

## KB-396：用模型替身验证聊天状态时，不能返回空回复

- 适用：在真实应用里用 OpenAI 兼容的替身模型检查状态气泡、语音和任务的先后顺序。
- 工具调用之后替身返回空文字，DSH 会当作失败，按 0.5 秒起逐次加倍的间隔重试，最后一次在约 20 秒后（2026-12-29 实测）。界面一直写「正在输入」，看着像状态没收掉，其实轮次真的没结束。
- 做法：替身每一轮都以一段文字收尾；看到长时间停顿，先记下替身收到请求的时间，再判断是不是界面的问题。
- 只在客户端发生变化的状态要逐个查谁在监听：语音合成好发的是 `voice.message`，不是 `chat-changed`，对话、侧栏和桌面伙伴都要各自接上。
- 回归验证：`node --test apps/client/talk/talk.test.mjs`。

## KB-397：React Flow 画布上，每一步拖动都会通知所有画出来的连线

- 适用：`@xyflow/react` 12.8.4，连线上千条的画布。
- 每次节点变化，画出来的每条连线都会各自重算一遍订阅；连线组件里再用 `useInternalNode`，又各加两次。500 个节点、1,428 条连线时，拖动因此只有约 50 帧。
- 做法：只把视野附近的连线交给 React Flow（[near.mjs](../../../apps/client/canvas/board/near.mjs)），范围比屏幕各边多半屏，移出去才重算；端点由传进来的端口坐标推算，不读节点。同一张图上到了约 80 帧。
- 端口用整块命中区定位时，不能给节点做整体缩放的入场动画：React Flow 会在动画中途量端口，连线端点就偏了。缩放只加在卡片面上。
- 回归验证：`node --test apps/client/canvas/board/near.test.mjs`。

## KB-398：在真实应用里自动走登录和断网

- 登录由引擎进程执行系统的 `open` 打开浏览器。测试时在 `PATH` 最前面放一个只记录地址的 `open`，再用测试浏览器打开那个地址授权，就不会动用户的浏览器。
- 同一份登录只认原来的来源地址，经本机代理换端口会在授权最后一步失败。要模拟断网，启动时加 `--inspect`，把主进程的 `globalThis[Symbol.for('undici.globalDispatcher.1')]` 换成总是报错的分发器，并销毁原来的；恢复时换回新的 `Agent`。这个属性只能赋值，不能重新定义。
- 在 git worktree 里打包：先在它的 `vora/` 下运行 `npm ci`，再从主目录克隆 `.build/independent/mac-arm64` 下的 `runtime` 和 `engine`，可以省去重新编译引擎。打包输出接管道时要单独看退出码。
- 配合 `--use-mock-keychain` 和单独的 `VORA_INDEPENDENT_HOME`，不弹钥匙串，也不碰日常数据。

## KB-399：Windows 上的桌面伙伴要检查原生置顶状态

- Windows 11 x64、Electron 44.7.0 实测，同一个透明窗口设置 `setAlwaysOnTop(true, 'floating')` 时没有 `WS_EX_TOPMOST`，改为 `pop-up-menu` 后该位为 1，切回 `floating` 又变为 0。只验证调用参数不能确认窗口是否真的置顶。
- [桌面伙伴窗口](../../../apps/desktop/companion/clear-window.mjs)与菜单在 Windows 上都用 `pop-up-menu`，每次展开菜单时调用 `moveTop()`。macOS 保留伙伴 `floating`、菜单 `pop-up-menu` 两级。
- 回归时运行 `node --test apps/desktop/companion/companion.test.mjs`，再在 Windows 打包版检查伙伴窗口的扩展样式，切到普通窗口后复核遮挡顺序，反复打开菜单确认它仍在伙伴上方。

## KB-400：Windows 上 Pi 的版本检查和实际启动必须选同一个 Node.js

- Windows 的桌面程序继承启动进程的 PATH。在机器和用户 PATH 上只找到 Node.js 20.12.2，同一份旧安装包从开发工具启动时还找到 24.24.0，因此同一台电脑上可能分别出现「下载 Node.js」和「复制安装命令」。Electron 自带的运行时没有作为外部 `node.exe` 被探测。
- 旧脚本版 Pi 的入口存在时，安装前检查会选符合 22.19 要求的版本，启动却曾选到 PATH 中第一个过旧的版本。[Pi 启动程序](../../../packages/partners/core/pi/cli.js) 将通过检查的目录放到 PATH 首位，再用该目录中的 `node.exe` 检查版本和启动 RPC。由 Vora 安装的原生 `pi.exe` 可直接运行。
- 回归时分别使用不含 Node.js、只有旧版本和旧版本排在新版本之前的 PATH。既要检查引擎行的状态，也要在应用重启后核对实际执行文件和版本。Windows 安装流程见[引擎安装](../../features/assistant.md#windows-引擎安装)。

## KB-401：替身会盖住权限问题，花积分的接口要用「一定被拒绝」的请求核对

- 适用：客户端新接一个 Vora 接口，尤其是不能真的调用的接口（生成、重试）。
- 现象：画布的积分余额在测试页里正常，在真实应用里读不到。后端按令牌分了两份名单：界面令牌（`vui_at_`）只能调画布接口，账户、积分、订阅只认 MCP 令牌（`vmcp_at_`），用错的那种一律返回 403 `agent token is not accepted here`。单元测试和测试页都用替身，看不出来。
- 做法：接口归哪种令牌，先查 micro-service 的 `internal/handler/agent_client.go`（`AgentUIRoutes`、`AgentAccountRoutes`）。再在真实应用里直连后端，发一个一定不会成立的请求，例如不存在的模型、不存在的生成 ID：返回 400 说明权限通过、走到了业务校验，返回 403 说明令牌不对。这样不花积分。
- 走完整流程时，只把花积分的两个接口和查进度的接口转给替身，其余仍连真实后端，并在前后各读一次余额。换回真实连接时要新建原始的 `Agent`，不能用替身那个类的构造函数，否则请求还是发给了替身。
- 替身的图片要有横有竖：缩略图用网格居中而没有写死行高时，竖图会撑出方框，只有横图时看不出来。
- 账号会话的余额一分钟内只读一次。刚花过或刚充值时用 `account/session/get` 的 `fresh`，否则会用旧余额误报「积分不足」。
- 回归验证：`node vora/scripts/check-vora.mjs`、`node --test vora/apps/client/canvas/board/generator.test.mjs`。

## KB-402：隔离测试数据要用 `VORA_INDEPENDENT_HOME`，`VORA_DATA_HOME` 不够

- `VORA_DATA_HOME` 只换数据目录，不换 Electron 的 `userData`。打包应用这样启动会和本机正式版抢同一把单实例锁，自己以退出码 0 退出，并把正式版的窗口唤到前面。
- `VORA_INDEPENDENT_HOME` 同时换掉数据、引擎目录和 `userData`。启动后看该目录下有没有 `desktop/SingletonLock`，就知道隔离是否生效。

## KB-403：Electron 44 的主进程剪贴板是异步的，旧写法不报错也不生效

- 现象：主进程里 `clipboard.readText() === words` 永远不成立，`clipboard.write({ text, image })` 不再可用，单元测试看不出来。
- 事实：Electron 44.7 的 `clipboard` 只有 `clear / has / read / readText / write / writeText`，照 W3C 的写法返回 Promise；`readHTML`、`readImage`、`availableFormats` 都没有了。写入图片要用 `electron` 导出的 `ClipboardItem`，`image/png` 的值是 `Blob`，文字和图片放在同一个 `ClipboardItem` 里一次写入。
- 在真实应用里测剪贴板会覆盖用户正在复制的内容：先用 `read()` 看类型，只有纯文本时才动，测完写回去。

## KB-404：文件传完不等于上传完成，退出确认和更新锁要等到云端确认

- 现象：上传进度到 100% 后立刻退出，应用不询问就关了，文件没有留在画布上。
- 根因：「正在上传的数量」在字节发完时就减掉了，之后 Vora 还要核对文件，本机后端实测 2 秒以上。
- 做法：`uploads.mjs` 到 `complete` 成功才算结束；`complete` 暂时失败、等用户重试的不算，免得一直拦着退出和更新。
- 回归验证：`node --test vora/apps/desktop/canvas/files.test.mjs`。

## KB-405：画布里的 `:has()` 会让拖动变慢，性能要用客户端的全部样式量

- 现象：500 个节点的画布，拖动时 p95 从 17 毫秒升到 40 毫秒以上，看全图拖动从约 55 帧降到约 43 帧。JavaScript 的耗时没有变化。
- 根因：`.react-flow:has(.board-shared) .react-flow__handle.board-port` 用来在多选时隐藏端口。拖动的每一步都改动 `.react-flow` 里的元素，浏览器要重新判断这条规则，并重算所有端口的样式。
- 为什么 2A、2B 没发现：测试页只打包了画布自己的样式。客户端实际只有一份 `app.css`，要拿打包后的这一份来量。
- 做法：由出现的组件在 `.board-frame` 上加 `data-sharing`，消失时去掉。只去掉其他文件里带 `:hover` 的 `:has()` 没有效果，不必为此改它们。
- 找法：从 `app.css` 里分组删掉 `:has()` 规则，各量一次拖动，几次就能定位到具体一条。

## KB-406：Windows 更新要验证父进程退出后安装程序确实运行

- Windows 11 x64 上用 Node.js 20 和 24 以 `detached: true` 启动隐藏的 Windows PowerShell，实测进程返回 0，命令却没有写出约定文件。关闭分离后能收到就绪信号，但父进程退出后没有完成写入。单看 `spawn` 成功或退出码会漏掉这两种失败。
- [更新助手](../../../independent/windows-update.cs) 是独立的 Windows 图形子系统程序。用不同应用标识的两版 electron-builder NSIS 测试包在 Windows 上验证过，旧进程退出后静默覆盖安装，新程序写出的版本号与目标版本一致，启动恢复能删除暂存目录。回归还要覆盖接手后安装包被替换、安装程序返回非零和旧程序重新启动，见[Windows 打包与校验](../../../independent/README.md#windows-打包与校验)。

## KB-407：回答里的图片在桌面、气泡和手机上由同一份规则判断

- 现象：模型写「标题、换行、图片、换行、文件链接」时，桌面和手机都把图显示成文字链接。原来的三处判断都要求图片独占一段，而且各写一份：桌面读 react-markdown 的树，气泡拆分用正则读文字，手机读 marked 的 token。
- 做法：[pictures.mjs](../../../apps/client/conversation/pictures.mjs) 的 `showMedia` 只认「文字、换行、链接、图片、包着别的内容」这几种节点，由调用方说明怎么读自己的树。手机原样复制这个文件。测试同时核对网页的树和纯文字两种读法，结论必须一致。
- 远程连接一条消息要么完整到达要么没有，中途没有进度。需要进度的大内容要在应用层分段：每段长度是 3 的倍数，各段的 base64 可以直接相连；每段带文件的版本标记，前后不同就作废重读。断网时进行中的一段会等连上后继续，已读到的不用重来。见 [pictures.mjs](../../../apps/desktop/remote/pictures.mjs)。

## KB-408：Codex 边做边问的问题只写在消息里，DSH 的提问示例从 Vora 这边加

- 现象：换成新的 Codex 模型后，伙伴有时把问题当成一段话说出来，没有可以点的卡片。
- 根因：模型目录里部分模型（本机 Codex 0.180 实测有 gpt-6.1-sol、gpt-6.2-sol、gpt-6.2-astra、gpt-6.3-astra）带 `request_user_input_async`。它立刻返回 `{"accepted":true}`，不发服务器请求；问题只出现在 `agentMessage` 的 `questions: [{ title, options }]` 里，只读 `text` 就只剩文字。用 `tools.experimental_request_user_input` 关掉它，模型会改用只能发文字的 `send_message_to_user_async`，所以要接，不能关。
- 做法：[request-user-input.js](../../../packages/partners/core/codex/request-user-input.js) 把它转成普通提问。用户答完时那一轮还在做就用 `turn/steer` 送回，已经做完就用新的一轮送回；内容用 Codex 认得的 `<send_user_message_question_reply>`。
- 跳过的问题：DSH 收到 `selected: []`，工具说明写明这表示用户跳过；Codex 的阻塞提问收空答案，边做边问的要写一句话说明；ACP 不带这一题。
- 引擎按选项原文认答案。「(Recommended)」只在显示时去掉，发回去的必须是原文。
- 正式版的 DSH 由锁定的上游版本组装，改本仓库根目录的 `packages/` 不会进产品。选项的 `preview` 由 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 在会话范围里重新登记 `ask_user_question` 时加上，上游代码不用动。
- 回归验证：`scripts/check-partner-codex-engine.mjs`，以及对着打包后的运行时跑 `scripts/check-shipped-engine.mjs`。

## KB-409：伙伴之间的来回靠程序停，不靠提示词

- 现象：三位伙伴做一件必然被拒绝的事，互相转述「用户同意了」，约 4 分钟刷了 54 条，10 条的上限一直没有触发。
- 根因：四处叠加。汇报会 @ 派活的人，被 @ 的必须回应；一轮正常结束就记为做成；工作开始或结束都把计数清零；报错没说重试没有用。
- 做法：汇报不叫醒派活的人，由 [coordinator.js](../../../packages/partners/core/groups/coordinator.js) 的 `hear` 决定谁来看；做没做成由伙伴用 `group_result` 报，没报的不算；只有明确做成才清零；卡住的活在用户说话之前，重试和 @ 都由程序拒绝。
- 汇报改成不 @ 之后，等着它的那件工作要靠「谁派的」接上（`handOver` 的 `askedBy`），只看 @ 会让它一直等下去。
- 写这类回归测试时，假的伙伴要「故意不听话」：每次都 @、每次都想再试。只写配合的伙伴，测不出重复开工这种漏洞。
- 回归验证：`node --test vora/packages/partners/core/groups/goal.test.mjs`。

## KB-410：给伙伴的提示词要用真实模型演一遍，假引擎测不出「它怎么理解」

- 现象：假引擎的回归全部通过，换成真实模型（2026-12-30，GPT-6.3 Astra 和 Gemini Neon）重演「建三位伙伴、拉群、换头像」，一轮就暴露三处。
- 一次交代几样会断在第一样：点「允许」之后的那一轮由宿主发起，不带用户授权，再建第二位被 `user-only` 拒绝；提示词还写着「告诉用户，然后结束这一轮」。做法：[requests.js](../../../packages/partners/core/system/requests.js) 的 `settle` 在同意时带上 `userTask`，拒绝和作废不带；提示词改成「还有没做完的接着做」。
- 规则只写在报错里没有用：群里改不了头像，原来等工具拒绝时才说。真实模型看到「改设置要用户点头」就停了，根本没调用工具，还请用户在群里确认，而群里确认没有用。做法：把结论写进交办说明，并给 `group_result` 一个单独的原因 `alone`，负责人汇总时照着说。
- 「不知道的就说还不清楚」会让模型把所有没写到的事都列一遍。改成「没写的不用提」。
- 演的办法：打包后的应用用单独的 `VORA_INDEPENDENT_HOME`，通过调试端口调用 `window.vora.request`，自动点「允许」，把群消息和工作状态按时间打出来。一轮约一分半。

## KB-411：给模型开一轮的不只有用户消息

- 现象：伙伴用快速模型接话、再交给工作模型做事时，「上下文」里只有快速模型。工作模型的用量和发送内容其实都存了，只是列表按 `role = 'user'` 找消息，漏掉了交办这一条。
- 原因：快速模型交办、群里派的活、伙伴新开的对话、请求的结果、定时任务和批准的计划，在时间线里都是 `notice`，各自开一轮。只看用户消息，群里派出去的对话会整段没有记录。
- 做法：[message-context.js](../../../packages/partners/core/engine/message-context.js) 的 `OPENING` 列出这些 `kind`。以后按「轮」统计或回看时，先对照 `partners/registry.js` 的 `TURN_INPUT`，不要只筛用户消息。
- 回归：`message-context.test.mjs` 里交办和定时任务各开一轮，两轮都要出现在工作模型那一列。

## KB-412：两个分支各自正常，合并后变量没了声明，打包照样通过

- 现象：右侧所有标签页，包括子会话和空白的新标签页，都显示「此页面无法显示，请重新打开」，重试无效。
- 根因：一个分支给 `Tabs` 的参数和传给面板的属性都加了 `groupId`，另一个分支改过同一行参数。解决冲突时参数取了一边、属性取了另一边，`groupId` 只剩使用、没有声明。esbuild 把未声明的名字当成全局变量，打包和 `check.mjs` 都通过，渲染到那一行才抛 `ReferenceError`。
- 判断：报错占着标签栏的位置，说明崩的是整个工作区，不是标签里的内容。
- 做法：[check-names.mjs](../../../scripts/check-names.mjs) 用 oxlint 的 `no-undef` 扫描 `apps`、`packages`、`independent` 和 `scripts`，不到一秒。它在 `npm run check` 里，`npm run dev:mac` 打包前也先跑。运行环境特有的全局名字登记在 [undefined-names.json](../../../scripts/undefined-names.json)，不在源码里关掉规则。

## KB-413：Tela 的媒体库不能替代 FFmpeg 命令行程序

核对 [Tela 0.6.3 的 Windows x64 发布包](https://github.com/sfumato-ai/tela/releases/tag/v0.6.3)发现，压缩目录含 `avcodec-59.dll` 等动态库，缺少 `ffmpeg.exe` 与 `ffprobe.exe`。[doctor](https://github.com/sfumato-ai/tela/blob/v0.6.3/native/apps/tela/doctor.h) 另外调用这两个程序检测版本，未安装视频模型时即使能返回 JSON，退出码也可能非零。[安装检查](../../../packages/app-win-aigc/engine-runtime.js)与生成核心使用相同的 `TELA_FFMPEG`、`TELA_FFPROBE` 绝对路径，独立检查 JSON 中的 `media.ffmpeg` 和 `media.ffprobe`。

## KB-414：窄窗口顶栏浮层的左右位置要看真实窗口边缘

在 Windows 上用 Chrome 以 410 像素宽度加载「本地 AI 创作」页面和窗口按钮预留区，发现[环境浮层](../../../apps/client/win-aigc/environment.css)的左半边被裁掉。浮层按触发按钮右对齐，按钮右边还留着窗口控件的宽度。即使浮层宽度小于视口，且所有元素的 `scrollWidth` 与 `clientWidth` 一致，也会越界。窄屏时改为相对于整条顶栏定位。回归时打开浮层，检查两侧实际位置和第一列的可见性。

## KB-415：会话中的安装进度要跟随批准时的批次

伙伴的[时间线](../../../packages/partners/ui/timeline.js)会折叠工作过程里已批准的普通操作。只在待审批组件挂进度，页面先安装或用户重新打开会话时就会丢失进度。安装服务确认后由[宿主](../../../packages/partners/core/engine/conductor.js)在原会话留下批次回执。只有待处理的卡片能提交确认，回执只读，查看旧记录不会启动引擎。用[离线伙伴测试](../../../scripts/check-win-aigc-environment.mjs)核对普通批准被拒绝、页面先装时解除等待以及时间线里的批次，用[客户端检查](../../../scripts/check-win-aigc-client.mjs)核对旧批次不显示新任务。

## KB-416：等待 ComfyUI 启动的任务在提交时才能核对 LoRA 文件名

Windows 上的 [ComfyUI 启动回归](../../../packages/app-win-aigc/core/tests/test_queue_recovery.py)用模拟引擎重现了分隔符差异。启动期间入队时，调用方可能传入 `styles/ink.safetensors`，而真正提交时引擎清单返回 `styles\ink.safetensors`。只用入队参数做作品筛选和计数会漏掉这张图片。队列保存引擎任务编号时同步保存实际提交的 LoRA 参数，再由成品入库事务记入用量。

## KB-417：点击浮层外可能先卸载控件，再触发失焦

在 Windows Chrome 中，给 LoRA 强度输入 −3.2，直接点提示词，再打开浮层，原先只靠失焦保存时仍是 0.8。[共享浮层](../../../apps/client/canvas/board/generate/Popup.jsx)在外部按下指针时关闭，输入框可能无法收到失焦事件。[强度控件](../../../apps/client/win-aigc/LoraFields.jsx)把有效数字即时写进生成草稿，整理页的持久化仍按一次编辑提交。回归时模拟直接点生成，不先按回车或主动移走焦点。

## KB-418：本机 MiniMax-H3 与下载清单同名时可能是不同版本

Windows 上 Tela 0.5.21 能用已有的 `minimax-h3-fl2va-int4.safetensors` 完成图生视频，但该文件比[下载清单](../../../packages/app-win-aigc/catalog.js)中的同名模型大 2,747,338 字节。仅按下载大小判断会出现生成核心可用、环境页却要求补装的矛盾。留空模型目录时还要沿用核心读取的 `TELA_MODELS`。对这个已有版本，[安装服务](../../../packages/app-win-aigc/install-files.js)用长度和整个 safetensors 头部的摘要识别，不在轮询时读取全部权重。回归时分别核对只读发现、显式目录优先、截断文件、同大小错误头部、补装缺项和删除时保留已有文件。

## KB-419：安装记录的写锁与接管时的读取顺序

Windows 上让两个[安装服务](../../../packages/app-win-aigc/environment.js)在首次保存前打开同一目录，先写入的一方改动安装位置后，另一方仍显示默认选择。SQLite 的写锁能排除同时写入，但接管者在获取锁前缓存的记录可能已过期。只读时按需读取记录，获取写锁后再次读取，再应用局部修改。[离线检查](../../../scripts/check-win-aigc-environment.mjs)分别覆盖首份记录写入前后打开的宿主、持锁期间拒绝第二个写入者，以及原宿主退出后仅改自动打开选项时保留原目录和选择。

## KB-420：分屏时环境状态文字与浮层需要的宽度不同

Windows Chrome 加载[独立客户端](../../../independent/client.mjs)，窗口宽 1024 像素，左侧导航和右侧伙伴对话都展开时，创作页宽 396 像素。此时[环境浮层](../../../apps/client/win-aigc/environment.css)需要按整条顶栏定位，状态按钮仍放得下「正在下载」和百分比。共用一个宽度条件会过早隐藏进度，且顶栏的滚动宽度没有异常。回归时打开伙伴对话，分别核对顶栏状态文字的可见宽度、浮层左右缘和准备页的安装入口。

## KB-421：Windows 下测试清理顺序、文件链接与引擎启动

在 Windows 上用 Node 26.9 运行伙伴测试，先登记删除临时目录的 `t.after`，再登记关闭 SQLite 的回调，清理时会因 `partners.db` 仍被占用而报 `EPERM`。回调按登记顺序执行，重试删除仍会挡住后面的关闭操作。[测试工具](../../../packages/partners/core/groups/test-kit.mjs)在文件级 `after` 里删除目录，单个用例先释放句柄。跨群任务另有独立的时序问题，连续让出事件循环二十次仍可能早于下一项任务启动。[接续测试](../../../packages/partners/core/groups/work.test.mjs)以 `t.waitFor` 等待目标状态，并保留超时和状态断言。

Windows 的 Node 没有 `O_NOFOLLOW`，直接与其他打开标志按位或会丢失这个限制。[伙伴文件读取](../../../packages/partners/core/partners/files.js)打开前用 `lstat` 拒绝末级链接，读取前比对打开句柄和原文件的设备号、文件编号。目录联接保存绝对目标，[升级复制](../../../scripts/upgrade/prepare-fresh-data.mjs)先验证暂存区内的目标，再按发布目录创建联接。[回归检查](../../../scripts/check-fresh-data.mjs)验证发布后能读到副本中的文件，并拒绝外部目录和排除项。

在 Windows 上把 Unix 脚本当成本地引擎启动，可能只看到首轮请求超时。[引擎测试工具](../../../scripts/program-stub.mjs)用固定版本 Node 在临时目录生成可执行程序，覆盖程序发现、标准输入输出和退出。Pi 的 npm 安装用真实的 `node.exe` 加模拟入口，保留版本选择和参数检查。

## KB-422：进群空白数秒是入场动效把历史当成新消息

进入有 64 条消息的群，标题和输入框立刻出现，消息区要空白约 5.9 秒，数据其实 0.1 秒内就到了。群聊页先画出空列表再放进历史，[消息动效](../../../apps/client/talk/motion.mjs)把它们全当成新消息，每条递增延迟 90ms，等待时透明。私聊刚打开时没有这个问题，但后台服务断线重连后补回来的消息同样会排队。现在由 `ready` 说明对话是否已经读好：读取带来的消息直接显示，之后来的才有动效，错开的总时长封顶 450ms。[群聊](../../../apps/client/talk/motion.test.mjs)和[私聊](../../../apps/client/talk/talk.test.mjs)各有回归测试。排查时只看元素在不在页面里会误判为不慢，要看最后一条的 `opacity` 和 `getAnimations()` 的延迟。

## KB-423：桌面首次启动的文件校验与首窗显示

Windows 上用相同引擎分别复制到新目录执行[桌面自检](../../../independent/desktop-test.mjs)，原版等 Host 就绪、业务页加载完才显示窗口，约 46 秒。排除开发文件、按目录批量读取文件类型后，32 个异步校验任务在默认线程池中仍花约 25 秒才完成校验和服务定义加载。让 Windows Host 的文件系统线程池匹配任务并发数后，这段时间约 9 秒。复用同一目录再启动只有约 0.6 秒。冷启动验收要用新复制的目录，避免在测量前遍历并读取副本，且要单独记录首窗和业务页的时间。Windows 数据不能推算 macOS 耗时。

## KB-424：生成核心就绪时环境页仍提示下载

Windows 上的 ComfyUI 0.48.0 通过 `--extra-model-paths-config` 加载共享权重时，安装目录的 `models` 可以为空。Tela 0.5.21 位于标准安装位置时，程序路径设置也可以为空。实机上生成核心的五个工作流均通过检查，只看配置和受管文件的安装页仍列出 40.1 GB 下载。[安装服务](../../../packages/app-win-aigc/environment.js)需要等首次探测完成，按当前服务地址匹配模型清单，并把已发现的 Tela 程序纳入安装状态。服务列出的模型名不能确定实际磁盘位置或文件归属。[离线回归](../../../scripts/check-win-aigc-environment.mjs)覆盖切换地址、缺少单个权重、启动时立即选择安装、外部程序的优先级和确认前补齐文件。

## KB-425：新手引导的页面帧和伙伴重绘需要分别测量

Windows 上用 Chromium 和 NVIDIA D3D11 测试[开屏引导](../../../apps/client/setup/Warm.jsx)，关闭着色器磁盘缓存，按同样的节奏从欢迎页走到全屏导览。页面的 `requestAnimationFrame` 仍在运行时，伙伴也可能因为预绘主动暂停。要同时记录帧回调和播放器 `drawArrays` 的间隔，并与预绘开始、结束和实际点击时间对齐。单独预绘引擎圆环的径向和锥形渐变，能拆开首次绘制时叠加的长帧。计量图集时按 `texStorage2D` 分配和 `deleteTexture` 释放统计 RGBA8 字节数，这项数据只覆盖图集，不包含解码缓冲、窗口和驱动开销。macOS 的图形后端需另测。

## KB-426：macOS 首次打开要等系统扫描，预绘要放在启动外壳后面

在 M5 Pro 上启动新复制的未签名应用，窗口要 4.2～4.5 秒才出现，日常启动约 0.34 秒。用 `ELECTRON_RUN_AS_NODE=1` 运行同一份新复制的程序、不加载任何应用代码，第一次也要 4.2 秒，第二次 0.03 秒，日志里对应的是 `syspolicyd` 和 `XprotectService` 的扫描。应用代码无法缩短全新安装的这段时间。扫描结果在应用包改名移动后仍有效，所以[应用内更新](../../../apps/desktop/mac-install.mjs)在替换前先运行一次新版本的空进程。签名并公证的安装包没有测过。

清空本应用的 Metal 缓存后走完新手引导，把[预绘](../../../apps/client/setup/Warm.jsx)分散在各页时，画面超过 50 毫秒没有更新的时间合计约 2.7 秒，第一题出现后会停约 0.6 秒。全部移到启动外壳后面以后合计约 0.33 秒，欢迎页为 0，代价是首次安装多等约 3.7 秒。剩下的停顿在选模式、接引擎和离开引导时，各约 0.1 秒。测量时给测试包单独的 bundle id，每次清空 `$(getconf DARWIN_USER_CACHE_DIR)/<bundle id>`，新旧版本交替运行。Windows 未重测。

## KB-427：Windows 桌面和任务栏图标同时偏小

macOS 图标在 1024 像素画布上放了 824 像素的白色底板。Windows 缩放时保留了两侧留白。用 `PrivateExtractIcons` 从新旧 EXE 提取图标，沿水平中线数透明度通道值不低于 128 的像素，36 像素档的底板宽度从 30 增至 36，48 像素档从 38 增至 48。窗口还会单独加载 `app.asar` 内的 `icon.png`，检查打包结果时要把这份文件与 [Windows 原图](../../../brand/icon-windows.png)逐字节比对。

Windows 11 在 150% 缩放下实测，原位更换 EXE 和窗口图标后，桌面已更新，`WM_GETICON` 和 `shell:AppsFolder` 也都返回新图，任务栏仍显示旧图。完全退出再从开始菜单启动，开始菜单快捷方式的 `IconLocation` 取 `Vora Agent.exe,0` 时白底宽 29 像素，改用独立 ICO 后为 36 像素，恢复原引用后又变回 29 像素。确认该版 EXE 的图标组资源 ID 为 1 后，改用 `Vora Agent.exe,-1` 直接引用该组，移除独立 ICO 后重启仍为 36 像素。桌面快捷方式、目标程序和应用 ID 均保持原值。验收要测任务栏上实际显示的白底宽度。

electron-builder 26.17.0 的 NSIS 模板先运行 `addStartMenuLink`，再运行 `customInstall`。升级时 `keepShortcuts` 为真且快捷方式路径不变，前者会保留旧图标引用。[安装回归测试](../../../independent/tests/windows-shortcut.nsi)在临时目录中调用同一组宏，覆盖新建和保留两条路径。用 `IShellLink::SetIconLocation` 原地更新后，实测应用 ID 和启动参数均保留。

## KB-428：Codex 打开了哪个网页、命令读了哪些文件，要从协议的动作字段取

Codex app-server 的 `webSearch` 条目在 `item/started` 时还不知道做了什么，`action` 要到 `item/completed` 才有：`search` 只是搜索，`openPage` 和 `findInPage` 才带打开的网址。命令读过的文件在 `commandExecution` 的 `commandActions` 里，`type` 为 `read` 的带 `path`，可能是相对 `cwd` 的路径。[翻译层](../../../packages/partners/core/codex/translator.js)把它们写进步骤，[来源](../../../apps/client/conversation/sources.mjs)才分得清「搜到」和「读过」。回归验证：`node --test vora/apps/client/conversation/sources.test.mjs`。

## KB-429：SVG 分组上的 `clip-path` 百分比按图形外框算

[用量曲线](../../../apps/client/developer/ActivityRibbon.jsx)只画到当前钟点后，黑色部分停在光标左边很远的地方。`inset()` 的百分比默认按 `<g>` 里图形的外框计算，曲线变短，外框也跟着变窄。写成 `inset(…) view-box` 后按整个画布计算，和用容器宽度定位的光标对齐。

## KB-430：按提交号浅拉源码，拿不到两个版本之间的提交，也怕同时拉

- `git fetch --depth=1` 只取一个提交，适合拿源码（DSH 约 50 MB、5 秒）。它把提交的父级都截断了，`git log 旧..新` 因此不准。用 `--shallow-exclude=<旧版本>` 也会漏：从 `dsh-v0.2.2-rc.5` 到 `dsh-v0.3.0-rc.3` 实有 5,166 条提交，只拿到 4,867 条，早于旧版本分出去的支线丢了。升级检查靠提交标题认安全修复，漏了就会误判。
- 做法：提交记录另放一个仓库，用 `--filter=tree:0` 只拉提交不拉文件，10 MB、2 秒，条数完整。两者不能合用一个仓库，截断标记对整个仓库生效。
- 两个进程同时往一个浅仓库拉，后完成的会报 `shallow file has changed since we read it`，拉到一半时还可能撞上 `.lock`。两种都要等一下重试；判断报错文字前设 `LC_ALL=C`，否则中文系统上是翻译过的。
- 实现在 [engine-source.mjs](../../../independent/engine-source.mjs)。回归验证：删掉 `vora/.build/engine-source` 后运行 `node --test vora/independent/upgrade/*.test.mjs`，几个测试文件会同时下载。
