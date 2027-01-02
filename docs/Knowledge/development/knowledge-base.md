# 开发知识库

踩过的坑和从代码里看不出来的约束。每条写清现象、原因、做法和验证，都和现在的代码对过；带版本号的结论只对那个版本成立，升级后要重新确认。

- 按症状找：在本文搜报错原文或界面表现。`grep '^### ' knowledge-base.md` 列出全部标题。
- 代码注释和其他文档用 `KB-编号` 引用这里。编号不改也不重用，所以不连续。
- 新增一条：取最大编号加一，放进对应的分类。先看有没有同一件事的旧条目，有就改旧的。
- 只写已经验证过、以后还会碰到、代码里看不出来的内容。功能怎么工作写进对应的功能文档；代码删了，条目也一起删。

- [DSH 引擎](#dsh-引擎)
- [外部引擎](#外部引擎)
- [伙伴与上下文](#伙伴与上下文)
- [数据与并发](#数据与并发)
- [浮层与焦点](#浮层与焦点)
- [样式与动效](#样式与动效)
- [画布](#画布)
- [桌面外壳](#桌面外壳)
- [更新与打包](#更新与打包)
- [Windows](#windows)
- [语音与形象](#语音与形象)
- [内容运营与本地创作](#内容运营与本地创作)
- [账号与安全](#账号与安全)
- [测试与验收](#测试与验收)

## DSH 引擎

### KB-019：没有声明注入的 Cordis 服务，直接读属性会抛错

- 现象：在 DSH 的插件或 Agent 作用域里直接读 `ctx.skills`、`ctx.tools`、`ctx.systemPrompt`，报 `cannot get property "…" without inject`。发生在 Agent 组装阶段时，整个 Agent 都可能创建失败。
- 原因：这些是 Cordis 按作用域提供的服务，不是普通属性。所在作用域没有提供、也没有声明注入时，读取就会抛错。声明了注入但服务还没就绪，报的是 `cannot get required service "…" in inactive context`。
- 做法：
  - 必需的服务写进插件的 `inject`，例如 [offline-model.mjs](../../../apps/host/offline-model.mjs)。
  - 可能没有的服务用 `ctx.get('名称')`，再判断是否为空。[dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 组装 Agent 时对 `skills`、`sandboxPolicy` 就是这样取的。
  - 注册工具、技能和提示词要用传给组装函数的 `agentCtx`，让它们跟着这个 Agent 一起释放，不要注册到全局的 `ctx`。

### KB-020：工具返回值必须是无 `undefined` 的 lossless JSON

- 现象：工具里的写入已经成功，DSH 却报 `tool "…" returned invalid output: value is not lossless JSON`（错误码 `INVALID_TOOL_OUTPUT`）。模型以为失败会重试，造成版本冲突或重复写入。
- 原因：返回对象里有值为 `undefined` 的键。`JSON.stringify` 会悄悄丢掉它，DSH 则要求 JSON 往返后内容不变，否则拒绝整个结果。常见来源是旧记录缺少新字段，或几种记录共用一个投影函数。
- 做法：
  - 投影时只写实际存在的字段。需要统一处理时递归去掉 `undefined`，并把非有限数字换成 `null`，参考 [errors.js](../../../packages/app-win-aigc/errors.js) 的 `toLosslessJson`。
  - 伙伴工具的公共包装 [tool.js](../../../packages/partners/core/engine/tool.js) 只检查参数，不清理返回值，新工具要自己保证。
  - 写入类工具仍要有自己的去重。看到这个错误先查写入是否已经成功，不要直接重试。
- 未知的值写 `null`，不要留值为 `undefined` 的可选字段。
- 验证：断言 `deepEqual(value, JSON.parse(JSON.stringify(value)))`，见 [check-win-aigc.mjs](../../../scripts/check-win-aigc.mjs)。样例要包含缺少新字段的旧记录，只测新建记录发现不了。

### KB-032：改名时不能改已经写进会话记录的来源标识

- 现象：包改名后，改名前写下的会话内容认不出来，依赖它的功能找不到上下文。
- 原因：DSH 会话里 `user/message` 的 `source` 会随会话保存，不会跟着包名变。读取端只认新名字时，旧记录就对不上。
- 做法：
  - [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 里的 `HANDOFF_SOURCE`（`plugin:@dsh-plugins/dsh-assistant/handoff`）就是这种标识。它看起来像旧包名，但写入和查看上下文都用它，清理旧名字时不要顺手替换。
  - 必须换新名字时，新内容写新值，读取端同时认明确列出的旧值。不要用模糊的前缀匹配。
  - 工具名、接口名、导出格式和数据路径各自有兼容问题，不要跟着展示名或包名一起改。
- 验证：[check-partner-engine.mjs](../../../scripts/check-partner-engine.mjs) 和 [check-partner-settings.mjs](../../../scripts/check-partner-settings.mjs) 里有带这个来源的消息。改读取端时要另加一条旧来源的样例。

### KB-053：往 DSH 会话里追加自定义事件，会让整个会话以后读不出来

- 现象：`session.append()` 追加自定义事件时不报错，内存里的会话也正常。之后从磁盘读取时，DSH 拒绝打开整个会话，提示 `contains event type "…" unknown to this harness and not marked ignorable`。
- 原因：只有读取已保存的会话时才检查事件类型。不认识的事件必须带 `ignorable: true`，而 `append()` 只采纳 `surfaceOp` 和 `sourceEventSeqs`，传进去的 `ignorable` 会被丢掉。锁定的引擎 `0.2.2-rc.5` 仍是这样。它新增的 `appendPluginRecord` 会加这个标记，但官方标为实验功能，只允许自己的实验包调用。
- 做法：Vora 自己的数据存进 Vora 的库，不写进 DSH 会话。确实要写时，只用引擎已有的事件类型，例如 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 写的 `sandbox/mode`。不要伪造 `assistant/message`，也不要直接改会话文件来补标记。
- 验证：写入后关掉会话，再从磁盘重新打开。只看内存里的会话发现不了这个问题。

### KB-054：判断一条输入是否做完，要按消息 ID 找到它所在的那一轮

- 现象：等 `agent.whenIdle()` 来判断某条输入完成，结果一直等到其他排队的任务也做完。重复投递同一个消息 ID，有时会执行两次。
- 原因：
  - `whenIdle()` 等的是整个 Agent 空闲，不对应某一条输入。
  - 收件箱只拒绝仍在排队的重复 ID（`message "…" is already pending`）。消息被领取后，同一个 ID 可以再次排入。
- 做法：
  - 投递前先定好消息 ID，再按 ID 找到它进入的那一轮，用那一轮的 `turn/end` 判断结果。`agent/inbox/claimed` 事件带有消息和轮次。
  - 只看会话记录时，从 `user/message` 里找这个 ID，往后读到 `turn/end`，参考 [schedules.mjs](../../../apps/host/automation/schedules.mjs) 的 `execution`。不要拿最近一条回复或某个工具结果当作完成。
  - 还没有对应的 `user/message` 时，消息可能仍在排队，也可能已被取消或拒绝。`agent/inbox/spliced` 里带 `outcome: "canceled"` 的删除是取消，不带的是被领取。被拒绝的一轮以 `blocked` 结束，没有 `user/message`。
  - 重试去重由 Vora 自己保存记录，不能靠收件箱。
- 验证：[schedules.test.mjs](../../../apps/host/automation/schedules.test.mjs) 和 [check-queue-recovery.mjs](../../../scripts/check-queue-recovery.mjs)。

### KB-076：DSH 一直等待时，先分清是请求在等、输入丢了还是上游拒绝

- 现象：发出消息后长时间没有回复，看不出卡在哪一步。
- 容易误判的几点（按随应用发布的 `dsh-v0.2.2-rc.5` 核对）：
  - `request/header` 在组装请求时就写入，早于进入模型适配器，而且相同的内容不重复写。它只证明请求组装好了，不证明 HTTP 已发出。
  - `dsh-llm-deepseek` 的 `streamIdleTimeoutMs` 默认是 300000（5 分钟），SSE 心跳注释也会刷新它。它不是首字期限，也不是整轮期限。
  - 上游忙时会返回 503，`service_unavailable_error`、`Service is too busy`。没有历史、没有工具的最小请求也遇到过，和会话长短无关。
  - 流可能中途停很久：实测过一次正文间隔 48 秒、总共 56 秒，全程没有思考内容。总用时长不等于在思考。
  - 关闭思考时请求里带 `thinking.type=disabled`，但上游若仍返回 `reasoning_content`，解析器不会过滤。
  - 清空历史后只发一句问候，仍可能有数万输入 token，因为系统提示和工具定义还在。
- 做法：
  1. 先看会话的原始事件。有 `step/start` 和 `user/message`、后面没有输出，说明输入没丢，是在等模型。
  2. 再用最小请求依次排除 DNS/TLS、鉴权、上游拒绝。
  3. 不要因为等得久就清历史，也不要重放可能有副作用的操作。

### KB-085：Cordis 的 Context 用 fiber 清理，插件回调只能返回清理函数

- 现象：测试或脚本收尾时报 `xxx.dispose is not a function`；或者插件加载时报 `Invalid effect`，刚登记的内容随后消失。
- 原因：
  - 独立创建的 Cordis `Context` 没有 `dispose()`，生命周期在它的 `fiber` 上。
  - 插件的 `apply` 和 `inject` 回调只能返回空或清理函数。返回普通对象会报 `Invalid effect`（cordis 4.1.0 仍如此），已登记的内容会被撤销。
- 做法：
  - 清理整个环境用 `await ctx.fiber.dispose()`；只清理一个插件，用 `ctx.plugin()` 返回的 Fiber 的 `dispose()`。两者都是异步的，要等它完成。
  - 回调里最后一句是 `register(...)` 时，注意别用箭头函数的简写把它的返回值带出去，除非那正好是清理函数。
  - 函数里调用过 `register`，不等于插件加载成功，要等 Fiber 就绪后再检查。
- 验证：[check-connection-lifecycle.mjs](../../../scripts/check-connection-lifecycle.mjs) 覆盖加载、卸载和重新加载；[dsh-agent-fixture.mjs](../../../scripts/dsh-agent-fixture.mjs) 是测试里的清理写法。

### KB-090：Inbox 原位替换不等于任务取消，异常轮次也不保证续跑队列

- 现象：改了一条排队消息，界面却显示任务被取消；一轮出错或停止后，排队的消息一直不动；用户让它停，它还在做；取消原因显示成 `[object Object]`。
- 原因（按随应用发布的 `dsh-v0.2.2-rc.5` 源码核对）：
  - 同一 ID 的 `replace`，或把消息转到另一队列，会在一个 `agent/inbox/spliced` 事件里既删除又插入，并带 `outcome: canceled`。这不是用户取消。
  - `followup` 和 `steer` 只投递输入，只有 `Agent.cancel` 会中止正在进行的活动。模型口头说「停了」不算停。
  - `cancel(cause)` 默认清空 Inbox，`{ keepInbox: true }` 才保留。引擎自带的停止操作用的是保留。
  - 一轮抛错后引擎回到空闲，运行中 `followup` 进来的输入不会让它自己再启动；取消后保留的输入也一样。
  - 本地服务卸载已就绪的 Agent 时会清空 Inbox，并持久记为 `outcome: canceled`。
  - 取消原因是普通对象，如 `{ kind: 'user' }`，不是 `Error`。工具直接抛出 `signal.reason`，转成文字就可能是 `[object Object]`。
- 做法：
  - 处理 `agent/inbox/spliced` 时先处理移除、再处理插入，同一 ID 仍在就不算取消。
  - 不要指望引擎续跑队列。伙伴的队列归协调层管，应用重启后先暂停、等用户继续，见 KB-227；普通项目会话见 KB-230。
  - 引擎空闲后，没被读到的插话由 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 的 `withdrawUnread` 撤回。
  - 工具要把取消原因告诉模型时，先转成 `Error` 或一句文字。
- 验证：[check-queue-recovery.mjs](../../../scripts/check-queue-recovery.mjs)、[check-partner-queue.mjs](../../../scripts/check-partner-queue.mjs)。

### KB-092：升级引擎要一起核对会话格式、事件字段和 Node 版本

- 现象：升级 DSH 后旧会话打不开、系统提示读成空、外部保存的位置对不上；或者经代理的请求返回 200，响应头却是空的，正文仍是 gzip，JSON 解析失败。
- 会话与事件：
  - 活会话用 `snapshotEvents()` 读事件，没有公开的 `events`。
  - `request/header` 不再带系统提示，要读它之前最近的一条 `system/message`，见 [context.js](../../../packages/partners/context.js)。
  - V0→V1 迁移按白名单校验 `source` 字段，多余的字段会被拒绝。不能靠删字段、改版本号或放松校验绕过。
  - V2→V3 会插入系统消息并重排 `seq`，外部另存的 `seq` 会失效，要用消息 ID 关联。
  - 新会话第一个事件的 `seq` 可以是 0，「没有」要用 `null` 表示。
  - 会话出现在列表里只证明标头可读，要逐个打开才算迁移成功。
  - 迁移在副本上做，全部通过才切换，见 [migrate-session-copy.mjs](../../../scripts/upgrade/migrate-session-copy.mjs)。
- Node 与代理：
  - 响应头为空的根因是版本不配：Node 26.0 内置的 Undici 8.0.2 只读 `rawHeaders`，引擎装的 Undici 8.10 走 HTTP/2 时用对象形式给响应头。固定到 Node 26.9.0（内置 8.10.2）解决，不要在业务代码里按文件头猜着解压。
  - 引擎会装进程级 HTTP 代理，本机地址要写进 `NO_PROXY` 和 `no_proxy`，大小写都写。
- 测试：直接在根 Context 上 `provide` 服务，测不出 `without inject` 这类错误，要用真实的兄弟插件。
- 验证：[check-session-copy-migration.mjs](../../../scripts/check-session-copy-migration.mjs)、[check-proxy-compression.mjs](../../../scripts/check-proxy-compression.mjs)、[check-upgrade-launch.mjs](../../../scripts/check-upgrade-launch.mjs)。之后版本的变化见 KB-319。

### KB-164：直接注册的 DSH 工具不校验参数，参数格式还只能用 DSH 支持的那一部分

- 现象：模型传了多余字段或错误类型，工具照样执行。或者 schema 写了 `minimum`、`pattern`，看起来有限制，实际没有。
- 原因：
  - 引擎的 `register()` 只检查 `output.schema`，不检查 `parameters`，执行前也不拿参数去对照。只有 `defineTool()` 生成的工具才会校验。
  - DSH 只支持 JSON Schema 的一部分：单个 `type`、`oneOf`、`properties`、`required`、布尔的 `additionalProperties`、`items`、`enum`、`const` 和 `description` 等说明。`type` 写成数组不行。
- 做法：
  - 伙伴工具执行前先过 [arguments.js](../../../packages/partners/core/engine/arguments.js) 的 `checkArguments`，它拒绝未知字段、错误类型和不在 `enum` 里的值。范围和长度由业务代码检查。
  - `checkArguments` 支持的写法比 DSH 更少，新增写法前先看它认不认。
  - 工具抛错时，模型只看得到 `message`。模型改正需要的信息要写进 `message`，放在别的字段里它看不到。
- 验证：升级引擎后，重看 `dsh-tools` 的 `register()` 和它支持的 schema 写法。

### KB-199：外部 Agent 不能替换 DSH 的 Agent 驱动，也不能把轮次写进 DSH 会话

- 现象：想让 Codex 这类外部引擎冒充 DSH 的 Agent，或者把它的对话存进 DSH 会话，都走不通。
- 原因（DSH `0.1.5-rc.2` 与 `0.2.1-rc.3` 核对）：
  - `dsh-agent` 在一个进程里只有一个工厂槽位，`setFactory()` 在已有工厂时抛 `an agent factory is already registered`。`ctx.agents.create()` 和 `resume()` 都交给 `dsh-agent-loop` 注册的这一个工厂，不能按会话换驱动。
  - DSH 会话是追加日志，非官方事件读回时会被拒绝，也不能伪造需要真实轮次和步骤的 `assistant/message`。
  - 工作方式（预设）只能在空会话里切换。
- 做法：外部引擎和 DSH 引擎并列，都实现伙伴系统自己的引擎接口，由协调层调度。跨引擎的连续时间线只存在伙伴自己的消息库里，DSH 会话和 Codex 线程都只是引擎句柄。长期会话中途换工作方式，按换引擎处理：新开一条原生会话并做交接。设计见[伙伴系统规划](../../features/partners-plan.md#5-执行引擎)。

### KB-204：自己 `ctx.agents.create()` 的 DSH Agent 不会自动挂预设，工具会是空的

- 现象：会话里 `agentPreset` 写的是 `standard`，系统提示里也有「You are a coding agent…」，但请求头里的工具为空，模型调用 `ask_user_question` 得到 `unknown tool`。
- 原因：预设由创建者在 `setup` 里挂载，`meta.agentPreset` 只是一条记录。那句人格来自 Web 的全局部署配置，不能证明预设已生效。
- 做法（DSH Web `0.1.5-rc.2` 实测）：
  - 调用 `ctx.agents.create()` 或 `resume()` 时，在 setup 里 `await agentPresets.mount(agentCtx, presetId)`。
  - 恢复会话时，从 `sessionProjections.stateOf(session, 'agentPreset')` 取出原来的预设再挂一次。
  - 要换掉预设的人格，在 Agent 作用域里注册同名的 `deployment:persona-prefix` 段；段名不是 `deployment:persona`。
  - 创建后立即 `sessionController.rename()`，就不会再多发一次生成标题的模型请求。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs`。
- 验证：`scripts/check-partner-engine.mjs` 断言伙伴的请求里没有预设人格、`ask_user_question` 能完成一轮、没有标题请求。

### KB-205：DSH Agent 作用域的审批与提问应答者必须 `prepend`

- 现象：在 setup 里用 `agentCtx.on('approval/request', …)` 注册的应答者从来没被调用，会话停在 `approval/asked`，这一轮一直不结束。
- 原因：Web 自己的窗口应答者是全局监听器，排在作用域监听器之前，它接手后一直等浏览器作答。监听器的先后不等于作用域的优先级。
- 做法：`approval/request` 和 `user-questions/request` 都用 `{ prepend: true }` 注册。监听仍只对这一个 Agent 生效，其他会话不受影响。收到中止信号时以 `cancelled` 结束并撤下界面上的待答项；信号可能没有，见 KB-208。实现在 `packages/runtime-adapter/dsh-engine.mjs`。
- 验证：`scripts/check-partner-engine.mjs` 跑批准、拒绝和提问各一轮，作答后工具结果和时间线一致。

### KB-206：DSH 的 `turn/end` 先于 Agent 回到空闲，下一条输入要等空闲再投递

- 现象：在 `turn/end` 事件里立刻 `followup` 下一条排队输入，被 `running` 状态挡住；同一时刻执行 `/compact` 返回「agent is not idle」。
- 原因：DSH 先写下轮次结束，再把 Agent 状态改回 `idle`，两者之间有间隔。
- 做法：轮次结束时只做记录；投递下一条输入放在 `agent/status` 变为 `idle` 时；`/compact` 这类维护操作先 `await agent.whenIdle()`。自己的队列不要压进 DSH 的 Inbox，空闲时一次只交一条（KB-227）。实现在 `packages/runtime-adapter/dsh-engine.mjs`。
- 验证：`scripts/check-partner-engine.mjs` 覆盖停止后继续、审批后的下一轮、压缩后的一轮。

### KB-208：DSH 的审批与提问可能不带中止信号，应答者要自己结束待答项

- 现象：审批或提问还没回答时点停止，这一轮不结束；关闭会话时一直等下去。
- 原因：
  - `approval.request()` 和 `userQuestions.ask()` 的 `signal` 都是可选的。官方工具会传，别的工具可以不传。不带信号时，服务只等应答者的结果。
  - Agent 在 `cancel()` 之后仍要等进行中的工具全部结束；`dispose()` 也是先取消再等空闲。
  - 取消路径里直接读 `signal.reason` 会抛 TypeError，Agent 留在进程里，之后恢复同一会话只能报占用。
- 做法：
  - 停止之后、关闭之前，应答者主动以 `cancelled` 结束自己全部的待答项。信号只是让它更早结束。
  - 顺序是先结束待答项，再 `dispose()`。
  - 关闭的每一步单独兜错，全部执行完再统一报错；关闭开始后到达的新请求立即以 `cancelled` 结束。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `cancelInteractions()` 和 `teardown()`。
- 验证：`scripts/check-partner-engine.mjs` 用两个不传信号的工具，覆盖停止、重建和关闭。去掉停止时的取消或关闭前的取消，检查都会等到超时。

### KB-217：DSH 的本地技能由预设发现，按伙伴关掉技能要在 Agent 自己的技能层遮住

- 现象：Web `0.1.5-rc.2` 里 `ctx.skills.list({ cwd })` 看不到用户目录下的技能；想给某位伙伴单独关掉一项共享技能，也没有现成的开关。
- 原因：
  - 本地技能的发现挂在每个预设的常驻层里。Agent 看到的目录按「全局层 → 预设常驻层 → Agent 自己的层」合并，后面的按名字覆盖前面的。
  - 用户技能目录还包括 `$DSH_AGENTS_HOME`（默认 `~/.agents`）下的 `skills/`，只隔离 `DSH_HOME` 的检查会读到用户真实的技能。
- 做法：
  - 没有 Agent 时要读某个工作方式下的共享技能，先取得它的作用域再传给 `skills.list`：0.1.5 用 `agentPresets.standingKeyFor(预设)`，0.2 用 `acquireScope`。
  - 在 Agent 的 setup 里用 `registerProvider` 注册一个提供方，列出伙伴自己开着的技能；关掉的共享技能给一条同名条目，设为模型和用户都不能调用。
  - 开关变化后调用提供方的 `invalidate()`，否则继续用缓存的目录。
  - 隔离环境同时改 `DSH_AGENTS_HOME`，`scripts/isolated-environment.mjs` 的 `createCheckEnvironment` 已经这样做。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `composeSkills` 和 `sharedSkills`。
- 验证：`scripts/check-partner-settings.mjs` 关掉共享技能后，下一轮请求的技能目录里不再有它。

### KB-220：DSH 会话日志 v4 是一串独立的 Zstandard 帧，`zstdDecompressSync` 只解第一帧

- 现象：用 Node 解压 `session.v4.jsonl.zstd`，只得到第一行标头，后面的事件都没有，也不报错。
- 原因：文件是多个独立帧首尾相接。`zlib.zstdDecompressSync` 和 `createZstdDecompress` 都只解出第一帧就结束。第一帧只有一行会话标头（`type: 'session'`、`version`、`id`、`cwd`、`agentPreset`），之后每帧是一批事件行。崩溃时最后一帧可能不完整，DSH 当作没写入。
- 做法：
  - 不用 DSH 读日志时，按 RFC 8878 §3.1 的帧头找出每个完整的帧，逐帧解压；不完整的最后一帧和最后一行都不读，并报告丢了多少字节。实现在 `scripts/upgrade/session-log.mjs`。
  - 测试里伪造日志时，标头要单独一帧。DSH 会拒绝第一帧不是恰好一行标头的文件，报 `first frame is not exactly one header line`，服务启动时登记工作区就会失败。
- 人工修复日志时，先停掉引擎并留原件备份。不能全部解压改完再压成一帧，也不能给后面的事件统一改 `seq`，那会破坏 `sourceEventSeqs` 和 `surfaceOp: replace` 的范围。
- 验证：拿一份真实日志的副本，读出的事件数应和 DSH 自己列出的一致。

### KB-223：`agent.inject` 的内容等到下一次发消息才进模型，谁发的都会带上

- 现象：给新会话注入了交接内容，伙伴却没有动静；或者交接被别的入口发出的一轮带走了。
- 原因：DSH 的 `inject` 只把消息排到下一个步骤之前，不唤醒 Agent。空闲的 Agent 会一直留着它，直到有 `followup` 或 `steer` 开启下一轮，那一轮的第一步一起带进模型。取消或释放 Agent 时，还没领取的注入可能被丢掉。
- 做法：
  - 交接在新的原生会话建好时就注入，不附在协调层下一次投递的那条输入上，这样不管哪个入口开启第一轮都能带上。
  - 交接是否已经带出，以时间线上 `agent_switch` 之后有没有开启过一轮来判断；重启后恢复会话时仍欠着，就再注入一次。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `prime()` 和 `packages/partners/core/engine/conductor.js`。
- 验证：`scripts/check-partner-main.mjs` 断言重建后第一轮的第一步含交接全文，并且之后不再欠着。

### KB-225：DSH 渲染系统提示时丢弃空段，段文字里的 `{{名字}}` 会被插值

- 现象：某一段系统提示只有部分会话需要，不确定要不要按会话分别注册；规则文字里写了双花括号，发出去时被当成变量。
- 原因：`@deepseek-ai/dsh-system-prompt` 先对每段插值，再去掉空字符串，最后用空行连接。返回空字符串的段在那次请求里不出现，也不多留空行，段名和顺序照常占用。
- 做法：
  - 只有部分会话需要的段，在每个 Agent 的 setup 里照常注册，由 `text` 按会话返回正文或空字符串，不必分支注册，会话身份变化时也不必重建 Agent。`packages/runtime-adapter/dsh-engine.mjs` 里 Vora 的任务规则段就是这样。
  - 规则正文里不能出现没有注册过的 `{{名字}}`。
- 验证：`scripts/check-partner-main.mjs` 断言任务规则都在 Vora 的请求里，都不在另一位伙伴的请求里。

### KB-226：伙伴的时钟挂在 DSH Agent 作用域，时区要随用户输入的来源交给 Agent

- 现象：伙伴的请求里没有当前日期，只能猜「今天」「明天」是哪天；或者有日期，却没有按用户所在的时区算。
- 原因（DSH Web `0.1.5-rc.2` 核对）：
  - 时间来自 `@deepseek-ai/dsh-time-context` 插件，不在规则文件里，只有部分预设自带它。
  - 它只从带 `rpcId` 和 `clientTimeZone` 的 `kind: 'user'` 来源读时区，少了 `rpcId` 等于没有。没有时区时按进程时区显示，并要求模型向用户确认日期。时区必须是 `Intl` 规范后的名字，否则这一步抛错。
- 做法：
  - 用 `ctx.loader.import()` 加 `ctx.loader.unwrapExports()` 取模块，在 setup 里 `await agentCtx.plugin(plugin, { refreshIntervalMs: 0 })`，每一步都追加一条当前时间，只作用于这个 Agent。
  - 工作方式自己已带它时不能再挂，否则每步两条：看 `agentPresets.compositionInventory()` 里有没有 `moduleName` 是它且 `enabled === true` 的行，`'conditional'` 按没有处理。
  - 用户在界面上写下的输入都带时区；其他来源转交的没有用户设备，按本机时区并要求确认。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `mountClock`。
- 时间快照是一条 `user` 角色的消息，不在请求头或系统提示里，只查那里会以为没有时钟。`refreshIntervalMs` 为正数时，紧接着的请求可能不带新快照。
- 验证：
  - `scripts/check-partner-engine.mjs` 覆盖每步一条、按时区、插话、重启、非法时区、自带时钟和取不到插件（`clock-unavailable`）；`scripts/check-partner-main.mjs` 覆盖各入口。
  - `prepend` 的监听后注册的在外层，早注册的监听看到的是处理之前的批次。要核对一步实际收到什么，读 `user/message` 事件或模型请求。
  - 模型桩找用户原话时，要跳过 `form: 'snapshot'` 的消息，它们排在原话之后。

### KB-227：输入队列归伙伴协调层，每一轮只从伙伴自己的队列开启

- 现象：直接把下一条输入写进 DSH Agent 的 Inbox，遇到失败会停住，重启或停止后会丢。
- 原因：官方 Inbox 不是可靠的队列。一轮异常结束后，留在里面的输入要等下一次 `followup` 才开始；服务卸载会清空它并记为取消；停止时不带 `keepInbox` 也会清空。
- 做法：
  - 队列存在伙伴库的 `sessions.queue_json` 里，协调层只在引擎空闲时交出一条。
  - 一轮失败后照常交出下一条，不额外等待，模型请求的重试由引擎在轮次内完成；连续三轮失败才暂停，成功一次清零。
  - 用户点停止后暂停。服务启动时，仍有输入的队列一律暂停，等用户明确继续，新输入不会把旧输入带出去。暂停原因由 `queue().reason` 给出。
  - 绕过协调层、自己往 Agent 里 `followup` 的输入不受这些规则保护，不要这样做。
  - 实现在 `packages/partners/core/engine/conductor.js`。DSH 官方队列的具体行为见 KB-230。
- 验证：`scripts/check-partner-queue.mjs` 覆盖失败续发、三次失败暂停、停止、撤回和重启。

### KB-230：DSH 官方队列在失败后不续跑、退出时清空，没有公开的替代办法

- 现象：不经过伙伴协调层、直接用 DSH 会话时，一轮失败后排队的输入停着不动；正常退出再打开，排队的输入没了。
- 原因（`0.1.5-rc.2` 与 `0.2.1-rc.3` 的 `dsh-agent-loop` 实测，两版相同）：
  - 失败后输入留在 Inbox，直到下一条输入唤醒才先发出它。
  - 正常退出时卸载调用 `cancel({ kind: 'disposed' })` 清空 Inbox，写下 `agent/inbox/spliced`（`outcome: canceled`），和用户自己删除一条完全同形。进程被强杀时没有卸载，输入反而还在。
  - 用户停止走 `keepInbox: true`，保留排队。
- 失败方案：
  - 取出排队输入再 `followup`：能续跑，但留下的记录和用户删除分不开。
  - 发一条哨兵消息再在 `agent/pre-step` 里滤掉：每次都在会话日志里留一条假记录，过滤器没挂上时会真的发给模型。
  - 退出时记下、重启后放回：清空时没有可区分的信号，会重跑用户删掉的任务。
  - `agent/pre-step` 返回 `reject`：已领取的消息既不丢弃也不再发出，不能用来暂停。
- 做法：伙伴和任务都用协调层的队列（KB-227），不依赖官方队列。仓库另留一份默认不应用的补丁 `patches/dsh-agent-loop-queue.json`，由 `scripts/patch-dsh-queue.mjs` 校验、应用和撤回，按文件哈希限定这两个版本。
- 验证：`scripts/check-queue-recovery.mjs` 分别跑官方和打过补丁的驱动，核对续跑、第三次失败停止和退出时保留。

### KB-236：绕过 Agent 自己发一次 DSH 模型请求：库模块不要 `unwrapExports`，系统提示放在 `system` 字段

- 现象：用 `llm.prepareCall()` 和 `call.stream()` 手工发请求时，报 `BlockAssembler is not a constructor`；或者测试桩里看起来没带系统提示。
- 原因：
  - `ctx.loader.unwrapExports()` 取的是插件模块的默认导出。`@deepseek-ai/dsh-llm` 是库，这样处理后拿不到 `BlockAssembler`。
  - 手工请求的系统提示放在 `system` 字段；Agent 循环发出的请求则把系统提示放成开头的 system 消息，`system` 留空。
- 做法：
  - 库模块直接用 `ctx.loader.import(name)` 的结果，只对插件模块做 `unwrapExports`。
  - 手工请求的 `messages` 里只放用户消息，系统提示放进 `system`。
  - 测试用的模型桩同时读 `options.system` 和 system 消息。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `completeText()`。
- 验证：`scripts/check-partner-engine.mjs` 完成一轮后请求一次输入建议，核对这次请求的内容和 `maxTokens` 为 96。

### KB-237：替会话压缩上下文，走这条会话自己的 `/compact`，按固定文案识别失败

- 现象：想由产品代用户压缩 DSH 会话，在 Agent 作用域上 `get('compaction')` 拿不到服务，直接读属性报 `cannot get property "compaction" without inject`。
- 原因：压缩服务由工作方式装在更里面的作用域，外面够不到。每条会话都装了 `/compact` 命令，但它只返回 `{ kind, text, sourceEventSeq? }`，没有错误码；没有可压缩的内容时，`kind` 也是 `success`。
- 做法：
  - 用 `ctx.commands.execute(agent, '/compact', [], signal)` 执行。压缩后原生会话 ID 不变。
  - 用有没有 `sourceEventSeq` 判断是否真的压缩了。
  - 失败按 DSH 固定的英文文案对照成中文，对不上的原样显示。升级引擎时要核对这些文案。
  - 压缩期间按一轮回答对待：显示运行中，可以停止；停止后返回 `Compaction cancelled.`，记作停止而不是错误。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `compact()`。
- 验证：`scripts/check-partner-settings.mjs` 核对原生会话不变、写了摘要（`compaction/summary`），以及运行中拒绝和中途停止。

### KB-239：给 DSH 模型附任意文件用 `saveFile`，模型收到的是只读副本的路径

- 现象：图片以外的附件不知道怎么交给模型；检查模型请求时，也找不到 `file` 内容块。
- 原因：`attachments.saveFile({ data, name })` 原样保存任意字节，不限制大小和类型。把 `{ type: 'file', attachment }` 放进用户消息后，DSH 在请求前把它换成一段文字：`[File "名字" (N bytes, sha256:…): verbatim read-only copy saved at "…". Read that path with your file tools …]`。
- 做法：
  - 图片以外的文件交给 `saveFile`，不自己拼路径文字。需要本机路径时用 `attachments.fileHostPath(ref)`。
  - 时间线只记 `{ id, name, bytes }`，字节存在伙伴目录里，发送前再交给引擎。
  - 实现在 `packages/runtime-adapter/dsh-engine.mjs` 的 `stageFiles`。
- 验证：`scripts/check-partner-engine.mjs` 发一个 Markdown 文件，核对保存的字节原样、模型请求里是上面那段说明。

### KB-252：DSH 0.2 在每一步开始前定下模型，`agent/request` 不能再换

- 现象：给 DSH 伙伴换了模型后，这一轮和之后每一轮都报 `agent/request proposed "<新>" after step preparation fixed "<旧>"; use agent.model.select() before step preparation`。在 0.1.5 的 Web 运行时上跑检查却全部通过。
- 原因：0.2 把模型记成会话里的选择，每一步开始时读出来定下。之后 `agent/request` 只能改别的参数，provider、模型或思考强度和定下的不同就抛错。恢复已有会话时也读会话里记下的选择，`agentOptions` 只在没有记录时生效。0.1.5 没有这个接口，在 `agent/request` 里改写是当时唯一的做法。
- 做法：
  - 有 `agent.model.select` 时，在模型变化时、每轮开始或插话之前、压缩之前各调用一次，见 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 的 `syncModel`。没有这个接口才挂 `agent/request`。
  - 思考强度没选就不带，由模型用自己的默认值。
  - 一轮中途换模型，从下一步起生效。
- 没有 `agent.model.select` 的旧版，要在 `agent/request` 里先 `await next()`，再改写 provider 和 model；没选档位时去掉继承来的 `reasoningEffort`。只改路由再重开 Agent 没有用，它仍取会话日志里记的模型。
- 验证：`scripts/check-partner-settings.mjs` 换模型后核对下一轮由新模型回答，但它跑在 0.1.5 上，只覆盖 `agent/request` 那条路。改这里时，还要在打包用的 0.2 运行时上换一次模型。

### KB-253：DSH 缩小图片的参数，0.1.5 和 0.2 要的形状不同

- 现象：超过 2 MB 的头像要交给 DSH 的附件服务缩小。同一段代码在 0.1.5 上通过，在 0.2 上全部失败，报 `Image request width must be a positive integer.`。
- 原因：`readImageRequest` 在 0.1.5 要像素预算 `{ maxPixels, maxBytes }`，在 0.2 要外框 `{ width, height, maxBytes }`，长边放进这个框。两边都只检查自己认识的字段。
- 做法：
  - 目标同时带上两种字段，见 [image-fit.js](../../../packages/partners/image-fit.js)。头像长边不超过 1024，发给 Codex 这类本机引擎的大图长边不超过 1568。
  - 伙伴画出来的图常常超过 2 MB，不要直接拒绝。先用 `saveImage` 存入，再用 `readImageRequest` 取出重新编码的版本。
  - 附件服务不在时，超过 2 MB 的头像才拒绝；发给引擎的大图则原样发送。
- 验证：`scripts/check-partner-avatar-fit.mjs` 覆盖上传、从对话里取图、超过上限和不是图片的字节，跑在 0.1.5 上。`scripts/partner-self-contracts.mjs` 覆盖不能缩图时的拒绝。0.2 的那种形状要在打包用的运行时上另外核对。

### KB-297：DSH 拒绝空标题，还没有标题的任务要先给会话起个名字

- 现象：新任务的第一条消息在 DSH 上发送失败，报 `session/title-invalid`；换成 Codex 就正常。
- 原因：任务在第一条消息之前没有标题。我们新建 DSH 会话后会马上用 `sessionController.rename` 命名，免得 DSH 为起标题多调用一次模型，而 DSH 不接受去掉空白后为空的标题。Codex 不改名，所以只在 DSH 上暴露。
- 做法：
  - 协调器交给引擎的标题不能为空，任务没有标题时用占位名，见 [conductor.js](../../../packages/partners/core/engine/conductor.js) 的 `UNTITLED_TASK`。
  - 核对任务有没有带上项目说明时，看模型的输入，不看系统提示。DSH 把 `AGENTS.md` 这类说明作为 `source.kind === 'agent-instructions'` 的用户消息放进去。

### KB-319：升级到 DSH `0.3.0-rc.3` 会遇到的接口变更

- 现象：在 macOS arm64 上从 `dsh-v0.2.2-rc.5` 试升到 `dsh-v0.3.0-rc.3`，有几处直接断开，决定延期（记录在 `independent/upstream-decisions.json`）。现在锁定的仍是 `0.2.2-rc.5`，以后升级还会碰到。
- 变更：
  - `ctx.connection` 不再有 `authenticatedUrl` 和 `authorizeIndex`，认证移到新服务 `authentication-token`。
  - `@deepseek-ai/dsh-tool-cordis/host` 子路径取消，`cordis-inspect-providers` 并入 `cordis-host-runner`。
  - `agent-preset-registry` 移入 `base`，新增全局禁用项 `tool-session-control` 和 `chat` 预设。
  - 预设包改名：`dsh-tool-office` → `dsh-tool-document`，`dsh-tool-executor-ptc` → `dsh-tool-registry-ptc`。
  - `SESSION_FORMAT_VERSION` 仍是 4，0→4 的相邻迁移链完整。
- 做法：
  - 先跑 `independent/upgrade/compat-gate.mjs`，它几秒内就能静态拦下这类接口移除，再按[跟进上游](../../upstream-sync.md)演练。
  - 判断 `engines.dsh` 时 `semver.satisfies` 要带 `includePrerelease: true`，否则 rc 版本会被误判为不满足 `>=0.2.1-rc.3`。
  - 查有没有新增会把会话发回厂商的插件。现有两条互相独立：`session-log-deepseek` 随官方 API 请求附带会话日志，`session-telemetry-otel` 在点赞、点踩时上传；都在 `independent/boot.mjs` 里停用。
- 验证：`node --test independent/upgrade/*.test.mjs`；`independent/tests/smoke.mjs` 经 `verify-host.mjs` 断言两个上传插件都是停用状态。

### KB-326：没有密钥时 DSH 仍上报默认模型 `deepseek-official`

- 现象：没配密钥的用户能发出消息，进了时间线才报 `MISSING_CREDENTIAL`。
- 原因：没有 `DEEPSEEK_API_KEY` 时，DSH 的 `agentDefaultModel.currentSelection()` 照样返回 `deepseek-official` 的模型，但 `llm.listModels('deepseek-official')` 是空数组。
- 做法：
  - `packages/runtime-adapter/dsh-engine.mjs` 的 `catalog()` 只在该来源的模型列表真的含有所选模型时才返回 `fallback`，否则返回 `null`。
  - 会话没指定模型、引擎又没有 `fallback` 时，`packages/partners/core/engine/conductor.js` 在入队前就以 `model-unavailable` 拒绝；输入框通过 `ModelControls` 的 `onModelReady` 禁用发送。
  - 已知的失败码由 `apps/client/conversation/turn-failure.mjs` 显示成提示和恢复动作，原始报错弱化保留，里面有恢复时间等细节。
- 显示「默认模型」时的同类问题见 KB-339。
- 判断一个引擎能不能用，看默认模型有没有被它自己的来源列出，不看有没有默认值。没登录时 `llm.listProviders()` 里没有这个来源，默认模型却仍指向它。
- 验证：`node --test apps/client/conversation/turn-failure.test.mjs`。

### KB-328：一个项目有多个文件夹时，两个引擎怎么授权额外可写目录

- DSH：`sandboxPolicy.registerWritableRoot(session, dir)` 只在当前运行时有效，恢复会话不会带回来，所以每次打开会话（新建和恢复）都要重新登记，见 `packages/runtime-adapter/dsh-engine.mjs` 的 `grantFolders`。Windows 上只有文件工具遵守这个授权，子进程沙箱不认。
- Codex：线程配置用 `config['sandbox_workspace_write.writable_roots']: string[]`，回合级 `turn/start` 的 `sandboxPolicy` 在 `type: 'workspaceWrite'` 下用 `writableRoots: string[]`。字段名以 `codex app-server generate-json-schema` 的输出为准。
- 生效时机：会话表的 `workspace_json` 记着原生会话创建时的目录快照。改了项目文件夹不打断正在跑的一轮，协调器派下一条消息前比对，不一致就以 `project-folders` 为由重建原生会话并带上交接摘要。
- 边界：删除项目或任务只删数据库记录和 Vora 自己的目录，不删用户的文件夹。
- 验证：`node --test packages/partners/core/partners/projects.test.mjs packages/runtime-adapter/index.test.mjs`。

### KB-334：Host 模块和打包清单里不报错的几种遗漏

- 现象：源码检查和运行时冒烟都通过，打包后的应用一启动就报 `host-closed` 或 `ERR_MODULE_NOT_FOUND`；或者设置页某一块空白，没有报错。
- 打包：
  - Host 新增跨包引用时，要同时加进暂存清单 `independent/package.mjs` 和打包清单 `independent/builder-config.mjs`。
  - `app.asar` 里的模块找不到 `Resources/runtime/node_modules`。它们用的第三方包要写进所属包的 `dependencies`，由 `package.mjs` 放进 `app/node_modules`；electron-builder 会忽略主清单里的根 `node_modules`，所以另有单独一项带入。只给页面用的库放 `devDependencies`。
  - 开发版 `.app` 在 `.build/` 下，会沿上级目录找到仓库的 `node_modules`，能启动不代表包完整。启动验收要把 `.app` 复制到仓库外，并用全新的 `VORA_INDEPENDENT_HOME`。
  - 新增按路径启动的进程或 Worker 时，把入口加进 `independent/verify-installer.mjs` 的 `PROCESS_ENTRIES`。`dev:mac` 带 `--skip-verify`，不做这项校验，改了打包内容后用不带该参数的 `node scripts/package.mjs mac-arm64 --dir` 验证。
- 取不到就返回空的接口：
  - `ctx.get('<服务名>')` 找不到服务时返回空，不报错。
  - `conductor.liveOf()` 的参数是伙伴或任务的 ID。传会话 ID 只返回空，表现为用量一直是 0。
  - `pluginInventory.list()` 不返回包路径，要从 `profileContext.dir` 解析包的 `package.json`（`apps/host/hub.mjs`）。
- 迁移能接受的库版本直接引用各库导出的 `SCHEMA_VERSION`（`packages/migration/inventory.mjs`），另写一份数字会在升级后拒绝正常数据。
- 验证：`node --test independent/verify-installer.test.mjs apps/host/app-capabilities.test.mjs packages/migration/migration.test.mjs`。

### KB-339：上游出厂默认模型不代表用户的选择

- 现象：没登录 DeepSeek 的用户，设置里显示一个报错的「默认模型」，而新任务实际已经落到其他引擎。
- 原因：DSH 的基础配置写死了一个 `deepseek-official` 模型，用户登录后也不会改。直接显示 `agentDefaultModel.currentSelection()`，就把出厂值当成了用户的选择。KB-326 只挡住了发送，没有解决显示。
- 做法：用户的选择单独保存；界面和新任务读同一个解析结果（`packages/partners/core/engine/default-model.js`），再把结果写回引擎。规则见[默认模型](../../features/assistant.md#默认模型)。
- 判断草稿该不该跟随默认模型，要看包含待切换在内的下一条路由。只看会话当前路由，旧的待切换会一直留着，手动选的跨引擎模型也可能被覆盖。
- 验证：`scripts/check-partner-settings.mjs`、`independent/preferences-test.mjs`、`node --test apps/client/models/models.test.mjs`。

### KB-342：在临时目录里验证沙箱或审批，结果永远是「能写」

- 现象：检查把项目文件夹建在测试根目录下，没授权的文件夹也写得进去；或者让伙伴写临时目录里的文件，一直等不到确认框，文件直接写成了。
- 原因：DSH 的 `workspace-write` 除了工作目录和额外授权的目录，还放行 `/tmp` 和 `os.tmpdir()`。
- 做法：
  - 给 Host 单独的 `TMPDIR`（测试根目录下的 `tmp/`），被测文件夹放在它外面，并同时检查一个该被拒绝的文件夹。
  - 测审批时目标路径放在工作区和临时目录之外。写到范围外也不会马上询问：第一次调用先返回 `file access denied`，模型带 `sandbox_permissions` 和 `justification` 再调一次才出现确认框，假模型要照这样重试。
- 验证：`node apps/client/conversation/host-smoke.mjs <runtime>` 检查关联的文件夹能写、没关联的被拒；`apps/desktop/remote/e2e.mjs` 检查审批。

### KB-346：DSH 会话里重新登记同名工具，会让正在进行的一步失去全部工具

- 适用：`packages/runtime-adapter/dsh-engine.mjs` 往会话 Agent 挂伙伴工具。
- 现象：模型正在生成时有一个连接器连上，随后的调用报 `unknown tool`，连没有变化的记忆和应用工具也一样，下一步又恢复。
- 原因：DSH 在每一步开始时记下可用的工具登记，执行时只认同一次登记。名单一变就全部注销再登记，同名工具也成了新的登记。
- 做法：按工具名比较，只注销消失的、只登记新增的。
- 验证：`node apps/host/connectors/smoke.mjs <runtime>`，它在模型生成途中新增连接器，再确认原有工具照常执行。

### KB-359：DSH 设置里的模型信息要按提供商补默认值

- 适用：直接读 `ctx.settings.describe()` 里 `llm-pi-ai` 的代码，见 `packages/runtime-adapter/provider-keys.mjs`。
- 现象：传给 Pi 的模型没有上下文长度，输入类型为空。
- 原因：没写的 `input` 会被设置结构补成空数组，不是 `undefined`；`defaultContextWindow`、`defaultMaxTokens`、`defaultInput` 在每个提供商里，不在顶层。
- 做法：空数组按没有写处理。DeepSeek 的设置在各版 DSH 里名字不同（现用版本叫 `llm-deepseek`），按它用的密钥名找，不按设置名找。
- 验证：`node scripts/check-partner-pi-switch.mjs`。

### KB-372：换掉已打包引擎里的文件后，要重算 `runtime.json` 的摘要再打包

- 适用：不重建引擎，拷一份 `runtime-signed` 换上新的 `boot.mjs` 做真机检查。
- 现象：窗口不出现，日志报 `runtime-integrity`；只改应用包里的 `runtime.json` 则报 `invalid-runtime`。
- 原因：Host 启动前核对引擎目录的摘要，应用包里另存了一份同样的值。
- 做法：替换文件后用 `computeRuntimeDigest`（`independent/sign-runtime.mjs`）改写 `runtime.json` 的 `sha256`，再重新打包应用层。

### KB-433：自己注册的推理模型没声明「能关闭思考」，对话标题会是空的

- 现象：新对话一直没有标题，没有报错，正文回答正常。
- 原因：DSH 起标题时只给 64 个输出 token，并要求关闭思考。模型声明里没有「可以关闭」这一档时，它按默认强度思考，64 个 token 全用在思考上，正文为空（按随应用发布的 `dsh-v0.2.2-rc.5` 和 `deepseek-v4.1-flash` 实测）。
- 做法：注册模型时把思考强度列全，包括 `none`。设置里「添加模型服务」只传模型名，用它接推理模型会碰到这个问题；Vora 模型的强度来自后端。
- 验证：`apps/host/vora-models.test.mjs` 核对起标题那次请求带 `reasoning_effort: none`。

## 外部引擎

### KB-241：Codex app-server 的方法与字段以本机 Codex 生成的 schema 为准

- 现象：照旧协议或别的项目的写法调用 Codex，方法名或字段对不上。
- 原因：协议随 Codex 版本变化。以下是 `0.166.0-alpha.6` 的 schema 核对结果：
  - `account/read` 返回的 `account` 为空，且 `requiresOpenaiAuth` 不是 `false`，才算没登录。`model/list` 列得出模型不代表额度可用。
  - 轮次 ID 只来自 `turn/start` 的应答；`turn/steer` 必须带 `expectedTurnId`。
  - `thread/resume` 找不到线程时返回 `-32600`，消息是 `no rollout found for thread id <id>`。
  - 手动压缩是 `thread/compact/start`，应答是空对象，不带轮次 ID；结果由 `contextCompaction` 条目表示，`thread/compacted` 已弃用。
  - 每个线程的设置写在 `thread/start` 和 `thread/resume` 的 `config` 里：`skills.config` 会整份替换用户自己的条目，MCP 用 `mcp_servers.<名字>`。已加载的线程再 `resume` 不会换设置，要先 `thread/unsubscribe`（未在真实 Codex 上单独验证）。
- 做法：改动 Codex 调用前，先运行 `codex app-server generate-json-schema --out <目录>` 核对。schema 里有、真实行为没跑过的，写明未验证。压缩那一轮的 ID 要等 `turn/started` 才知道，所以等待期间把第一个开始的陌生轮次认作压缩本身。实现在 `packages/partners/core/codex/engine.js` 和 `packages/partners/core/codex/app-server/protocol.js`。
- 验证：`scripts/check-partner-codex-client.mjs`、`scripts/check-partner-codex-engine.mjs`、`scripts/check-partner-codex-switch.mjs` 用 `scripts/codex-app-server-stub.mjs` 回放，不花额度，但也证明不了真实 Codex 的行为。

### KB-249：Codex 生图受用户全局 features 开关控制，生图条目可能只给 savedPath 或 fileId

- 现象：伙伴在 Codex 上被要求画图，在工具列表里找不到生图工具，最后说「没有可用的图片生成工具」。
- 原因：用户的 `~/.codex/config.toml` 里有 `[features] image_generation = false`，所有线程的内置生图都被关掉，用 `codex features list` 可以查到。另外，`imageGeneration` 条目要由我们翻译成聊天里的图片，漏了这一步，生成了也看不到。
- 做法：
  - 伙伴线程的配置显式写 `features.image_generation: true`。`features.<名字>` 只作用于这一条线程，不改用户的全局设置。
  - 条目里的图片有几种形式：`result` 可能是裸 Base64、data URL 或网址，`savedPath` 是本机文件，`fileId` 是 Codex 自己附件库的标识。先取内联字节，没有再读 `savedPath`；网址和 `fileId` 不能当图片字节用。
  - 图片存进伙伴自己的附件目录，不依赖 Codex 那份。额度用尽时 `failure.type` 是 `usageLimitExceeded`，要单独说明。
  - 代码在 [engine.js](../../../packages/partners/core/codex/engine.js) 和 [translator.js](../../../packages/partners/core/codex/translator.js)。
- 验证：`scripts/check-partner-codex-engine.mjs` 覆盖内联字节、只有文件、额度用尽、字节不是图片四种情况，并断言线程配置带这个开关。

### KB-251：Codex 上的伙伴线程会加载用户自己的 Codex 配置

- 现象：伙伴在 Codex 上能看到用户自己装的插件和 MCP 工具，还会收到 hook 注入的内容。
- 原因：伙伴线程用的是用户默认的 `CODEX_HOME`，`~/.codex/config.toml` 里的插件、MCP、hook 和记忆都会带进来。
- 做法：
  - 「沿用我的 Codex 配置」默认关闭。关闭时，线程配置把 `features.hooks`、`apps`、`plugins`、`remote_plugin`、`tool_suggest`、`memories`，以及 `memories.use_memories`、`memories.generate_memories` 都写成 `false`。Codex 0.169 接受这些键；`plugin_hooks` 已被移除，不要写。
  - 用户的 MCP 没有总开关，要用 `config/read` 读出每个名字，逐个写 `mcp_servers.<名字>.enabled = false`。名字里有点号等字符时要加引号。
  - 用户全局的 `~/.codex/AGENTS.md` 没有线程级开关，仍会生效。换一个 `CODEX_HOME` 可以隔开它，但会丢掉登录，所以不这样做。
  - 判断伙伴在 Codex 上能看到什么时，把用户的 Codex 配置算进去。新增 Codex 版本后，用 `codex -c <键>=<值> features list` 核对这些键还认不认。
  - 代码在 [engine.js](../../../packages/partners/core/codex/engine.js) 的 `CODEX_ISOLATED_THREAD_CONFIG`。
- 验证：`scripts/check-partner-codex-engine.mjs`、`scripts/check-partner-codex-switch.mjs`。

### KB-254：Codex 压缩后按线程设置重建身份，之后补送的身份会丢

- 现象：对话中途改过伙伴的身份或说明，Codex 压缩上下文后，伙伴又变回改动前的样子。
- 原因：`thread/start` 和 `thread/resume` 时给的 `developerInstructions` 是线程设置，压缩后 Codex 会用它重建，所以那一份会自己回来。之后用 `thread/inject_items` 补送的新身份只是历史里的一条消息，压缩时被摘要代替。
- 做法：
  - 记住线程设置里的是哪一份说明。收到 `thread/compacted` 或 `contextCompaction` 条目时，把「已送达」退回那一份；下一轮开头发现当前身份不同，就再补送一次。见 [engine.js](../../../packages/partners/core/codex/engine.js) 的 `compacted` 和 `deliverInstructions`。
  - 不要在每次压缩后无条件重送整份身份，会和 Codex 重建的那份重复。
- 验证：`scripts/check-partner-codex-engine.mjs` 先改身份，再让 Codex 自动压缩，断言下一轮只补送一次。

### KB-308：Codex 线程的审批方式要靠重新加载线程来换，不能每轮带沙箱策略

- 现象：每一轮都带上审批和沙箱策略后，在 Codex 里配置了联网的用户，每条联网命令都会被询问。
- 原因：
  - `thread/start` 和 `thread/resume` 的 `sandbox` 是模式名，会带上用户在 `sandbox_workspace_write` 里的细节（联网、额外可写目录）。
  - `turn/start` 的 `sandboxPolicy` 是完整的策略对象，会把这些细节全部盖掉，而且对这条线程一直有效。
- 做法：
  - 换档只把线程标成过期。下一轮开始前重新算参数，和加载时不同就先 `thread/unsubscribe`，再 `thread/resume`。
  - 没跑过一轮的线程还没有记录，不能 `thread/resume`。只有这种情况，才在第一轮的 `turn/start` 里带策略。
  - 「帮我批准」由 Codex 官方的审查器处理，只在用 ChatGPT 账号登录时提供。
  - 正在进行的一轮用实验接口 `turn/settings/update` 换审批人（Codex 0.180 实测）。「请求批准」和「帮我批准」互换立即生效，返回 `applied`；这一轮已结束时返回 `targetUnavailable`。它不接受 `approvalPolicy` 和 `sandboxPolicy`，所以进出「完全访问」要等下一轮。
  - 已经发出的批准请求，以及换档时正在进行的那次模型请求带来的命令，仍归原来的审批人，会再问一次。
  - 请求失败时，不知道 Codex 有没有换成。把这一轮的审批人记为未知，下次换档一定再发一次。旧版 Codex 没有这个接口，按「下一轮生效」处理。
  - 代码在 [engine.js](../../../packages/partners/core/codex/engine.js) 的 `changeTurnPolicy`。
- 验证：`scripts/check-partner-codex-engine.mjs` 覆盖首轮前换档、档位不变不重载、运行中连续换档、进出完全访问，以及不支持该接口的 Codex。

### KB-336：插话被引擎接收不等于被模型读到，读到之前消息必须留在队列里

- 适用：`packages/partners/core/engine/conductor.js` 和支持插话的引擎。
- 规则：点「立即发送」只给排队消息加内存标记。引擎发 `steered` 后，协调层才在一个事务里把它移出队列、写入时间线。一轮因完成、失败、停止或断线结束时清掉标记，没读到的消息仍在原位，不丢也不重发。
- DSH：已读信号是 `session/event` 的 `user/message`，`data.id` 就是消息 ID。没读到的留在 Agent 的 Inbox 里，要在 Agent 空闲后、派下一条之前用 `agent.inbox.remove` 撤回，否则下一轮会再带走一次。DSH 写完当前回复才读插话。
- Codex：`turn/steer` 要带 `expectedTurnId` 和 `clientUserMessageId`；已读信号是 `item/completed` 的 `userMessage`，它的 `clientId` 等于后者。只看 `turn/steer` 的应答，会把没读到的当成已送达。
- Codex 读插话很快，正在写的回复直接作废重写，旧回复不再有 `item/completed`。`packages/partners/core/codex/translator.js` 收到 `userMessage` 时先把已写出的部分落成一行，否则插话会排到半截回复上方，新旧两段文字连在一起。
- 语音委托独占一轮（KB-255），不能插话。
- 桌面端跨进程只传错误码，要展示的新错误码须登记到 `packages/client-api/index.mjs`，再由会话控制器转成文字。
- 验证：`scripts/check-partner-queue.mjs`、`scripts/check-partner-codex-engine.mjs`、`scripts/check-partner-engine.mjs`，以及对打包运行时执行的 `apps/client/conversation/host-smoke.mjs`。

### KB-340：同一个 `agy acp` 进程里，一个项目的规则会作用到其他会话

- 适用：[Antigravity 引擎](../../features/assistant.md#antigravity-引擎)，在 macOS arm64 上用 `agy` 1.6.2 实测，Windows 未验证。
- 现象：两个会话分别打开项目甲和乙，甲的 `AGENTS.md` 和 `.agents/skills` 在乙里同样生效。进程的启动目录也对所有会话生效。
- 做法：带 `--process-per-session`，从中性目录启动。最低版本 1.6.1：官方更新日志写明这一版修复了工作进程过早退出、恢复会话后命令仍在旧目录，以及并发刷新令牌导致掉登录。
- 其他实测行为：
  - `--app-data-dir` 只接受相对 `~/.gemini` 的路径，绝对路径报错。
  - `/compact` 只有作为唯一的文本发送才是命令，前后带任何内容块都会被当成普通文字。
  - 运行中再发一条 `session/prompt`，前一条约 15 毫秒内以 `end_turn` 返回，工具可能还在跑，不能当成这一轮结束。
  - 后台命令退出后，要隔几秒模型才开口，这段时间没有未完成的请求。空闲释放只看「没有进行中的一轮」会把会话提前关掉、丢掉后续回复，会话的任何动静都要重新计时。
  - 从没发过消息的会话也能用 `session/resume` 恢复。
- 验证：`scripts/check-partner-antigravity-engine.mjs`、`scripts/check-partner-antigravity-switch.mjs`。

### KB-355：Codex 线程同一时间只能由一个进程写入

- 适用：与 ChatGPT 桌面版共用 `~/.codex` 的 Codex 引擎，在 ChatGPT 26.1218.51550 自带的 app-server 上验证。
- 现象：ChatGPT 先载入了同一个对话，Vora Agent 发送时停在「发送结果未知」，输入框一直锁着，重启也不恢复。
- 原因：第二个进程的 `thread/resume` 返回 -32600 `thread <id> already has an active writer`。
- 做法：报 `thread-in-use`，消息留在队列，由用户选「重试」或「新开对话继续」。新对话用新线程，只带交接摘要和原线程记录文件的路径（被占用时 `thread/read` 仍可读），不自动执行。
- 不用 `thread/fork`：副本带着全部历史，在 Codex 里成了两个同名会话，还依赖原线程的记录文件；实测一个带 13 张图（约 29 MB）的线程分叉后，首轮 94 秒没有输出，原因未证实。
- 占用方只是 `thread/unsubscribe` 不会马上释放，提示要写「完全退出」。`thread/archive` 会释放，但归档的线程要先取消归档才能恢复。
- 查询类接口要能给出终局答案，界面不能因为一个不会再变的「不知道」一直锁着。
- 验证：`node --test packages/partners/core/engine/opening.test.mjs apps/client/conversation/conversation.test.mjs`，`node scripts/check-partner-codex-engine.mjs`，`node apps/host/service-smoke.mjs <runtime>`。

### KB-357：OpenCode 同一进程里，同一目录的会话共用 MCP 服务

- 适用：[OpenCode 引擎](../../features/assistant.md#opencode-引擎)，依据 OpenCode 2.6.7 的源码，没有在真实程序上复现。
- 原因：`opencode acp` 按目录保存 MCP 服务，后开的会话用同一个名字登记时会替换前一个。
- 后果：两位伙伴在同一个项目目录里工作时，会用到对方的工具和记忆。
- 做法：每个会话单独起一个 `opencode acp` 进程。类似的 `agy` 问题见 KB-340。接入新的外部引擎时，先确认 MCP、规则和权限是按会话还是按目录、进程保存。

### KB-369：Codex 的一次性请求要开临时会话，否则每次都在用户的记录里留一份

- 适用：用 app-server 自己发一次请求的地方，即 `packages/partners/core/codex/engine.js` 的 `completeText()`，提示词建议和对话命名都走它。
- 现象：每条建议、每次命名都在 `~/.codex/sessions` 里多出一个约 160 KB 的会话文件，用户自己的 Codex 里也能看到。
- 做法：这类会话的 `thread/start` 传 `ephemeral: true`。检查脚本数「任务开了几个会话」时要排除它们，不能把最后一个 `thread/start` 当作任务的会话；Antigravity 按工作目录区分。
- 验证：`scripts/check-partner-codex-engine.mjs` 断言辅助会话的参数，`scripts/check-partner-codex-switch.mjs`、`scripts/check-partner-antigravity-switch.mjs` 只数任务自己的会话。

### KB-370：引擎的会话文件和模型实际读到的不完全一样

- 适用：`readContext` 的读取器（`packages/partners/core/codex/context.js`、`packages/partners/core/pi/context.js`、`packages/runtime-adapter/dsh-context.mjs`）。
- 事实（Pi 1.11.0 和真实 Codex 记录上核对过）：
  - Pi 的系统提示分段记录，后写的同名段落替换前面的。失败后重试的回复用 `context_edit` 剔除，仍留在文件里。压缩后从 `firstKeptEntryId` 起保留，系统提示以压缩条目里的为准。
  - Codex 压缩后以 `replacement_history` 重新开始，之前的条目还在文件里，但模型不再读到。
  - Pi 不保存调用方的消息 ID，同一句话会出现多次，要用时间区分。
- 做法：按引擎自己重建上下文的规则折叠，不要直接列出文件里的全部条目。改读取器后，用真实程序接本机假模型跑一次，对照实际请求。
- 验证：`node --test packages/partners/core/engine/message-context.test.mjs packages/runtime-adapter/dsh-context.test.mjs`，`scripts/check-shipped-engine.mjs`。

### KB-374：Codex 子 Agent 的批准请求会被自动拒绝，用户看不到

- 适用：`packages/partners/core/codex/engine.js`、`sub-agents.js` 和 `app-server/`。
- 现象：子 Agent 要批准的事没有出现，过程也不显示；机器很忙时 `scripts/check-partner-codex-engine.mjs` 约 1%～3% 报「timed out waiting for what the sub-agent asks」。请求没有挂着：子线程没人订阅，宿主按规定自动回了 `decline`。
- 原因一：`await` 后面的代码要等同一次读到的所有行都处理完才运行。`turn/start` 的应答和后面的事件一起读到时，这一轮还没有 ID，子线程的开始和请求已经被丢弃和拒绝。
- 原因二：Codex 各线程的事件互不排队，子线程的 `turn/started` 有时先于派出它的条目（并发 16 个进程时，`collabAgentToolCall` 300 次里 8 次，`subAgentActivity` 300 次里 1 次）。
- 做法：
  - 应答决定后续消息归谁时，用 `request` 的 `onResult` 在处理下一条消息之前接住它，不写在 `await` 后面。
  - 不假设两条线程之间的先后：没人订阅的线程开始一轮，且 `rootTurnId` 是正在进行的那一轮，就先接住，等派出它的条目来了再按顺序处理。这一轮先停下时，子 Agent 一起停，请求按拒绝回答。
- 不花额度测真实顺序：临时 `CODEX_HOME` 里配一个指向本机的 `model_providers`（`wire_api = "responses"`、`requires_openai_auth = false`），由假接口回 `spawn_agent` 和 `exec_command` 调用。
- 验证：`scripts/check-partner-codex-engine.mjs` 的 `[sub-agent-at-once]`、`[sub-agent-first]`、`[sub-agent-unnamed]`。

### KB-377：Codex 崩溃后马上关闭引擎，会留下一个新拉起的进程

- 适用：`packages/partners/core/codex/app-server/host.js`、`packages/partners/core/codex/engine.js`。
- 现象：Codex 刚崩溃就断开或退出时，关闭完成后又起了一个没人管的 Codex 进程。`scripts/check-partner-codex-engine.mjs` 则在打印通过后偶尔（240 次里约 1 次）删临时目录报 `ENOTEMPTY`。
- 原因：宿主的 `request()` 对任何请求都会先启动进程。崩溃的进程还在收尾时 `hasStarted` 仍为真，收尾用的 `thread/unsubscribe` 就排队启动新进程；`shutdown()` 发现已有关闭在进行就直接返回它，没有取消排队的启动。
- 做法：
  - `turn/interrupt` 和 `thread/unsubscribe` 放掉的东西随进程一起消失，没有进程就算完成，由宿主统一处理（`RELEASES`），调用处不再判断。
  - `shutdown()` 每次都取消排队的启动，之后的请求仍可重新启动；引擎关闭用 `dispose()`，之后任何请求都不再启动进程。
  - 先登记关闭，再通知订阅者，订阅者当场发出的请求才会等旧进程关完。
- 确认修复：在检查删目录的那一刻数还活着的子进程（修复前 10 次里 10 次都有 1 个，修复后没有）。只看 `ENOTEMPTY` 有没有再出现判断不了，它要新进程正好在写日志才会出现。
- 验证：`scripts/check-partner-codex-client.mjs`、`scripts/check-partner-codex-engine.mjs`。

### KB-379：给 `agy` 沙盒开写权限，会连带关掉它对敏感文件的询问

- 适用：Antigravity 引擎的「请求批准」（`packages/partners/core/antigravity/host.js`），以及以后改 `agy` 的权限规则或升级 `agy`。
- 现象（1.6.4 实测）：`accept-edits` 模式加 `--sandbox` 时，沙盒里的命令连项目文件夹都写不了，要有 `write_file(.)` 规则才行。这条规则同时会让文件工具改 `.git`、`.vscode`、`.env`、`.npmrc` 时不再询问。
- 做法：允许写项目的规则要和逐个写名字的 `ask` 规则一起给。`ask` 不支持通配（`**/.env` 不起作用），`agy` 也没有公开这份名单，现在的名单是逐个文件试出来的。这些设置放在 `--cli_dir_name` 指定的单独目录，只给沙盒进程用，否则计划模式也能写文件。
- 残留：少见的 `.env.<名字>` 不在名单里；沙盒里的命令新建 `.env` 不问。
- 验证：`scripts/check-partner-antigravity-engine.mjs` 的「asking before what leaves the folders」一节。升级 `agy` 后要用真实账号重试一次名单。

### KB-400：Windows 上 Pi 的版本检查和实际启动必须选同一个 Node.js

- 现象：同一台电脑上，同一份安装包有时提示「下载 Node.js」，有时提示「复制安装命令」；安装前检查通过了，启动用的却是另一个过旧的 Node.js。
- 原因：Windows 的桌面程序继承启动它的进程的 PATH，从开发工具启动时会多找到几个 Node.js。安装前检查选符合 22.19 要求的版本，启动却曾直接取 PATH 中的第一个。Electron 自带的运行时不会被当成外部 `node.exe`。
- 做法：[Pi 启动程序](../../../packages/partners/core/pi/cli.js)把通过检查的目录放到 PATH 首位，再用该目录中的 `node.exe` 检查版本和启动 RPC。由 Vora 安装的原生 `pi.exe` 可直接运行。
- 验证：分别用不含 Node.js、只有旧版本、旧版本排在新版本之前的 PATH 测；既看引擎行的状态，也在应用重启后核对实际执行的文件和版本。安装流程见[引擎安装](../../features/assistant.md#windows-引擎安装)。

### KB-408：Codex 边做边问的问题只写在消息里，DSH 的提问示例从 Vora 这边加

- 现象：换成新的 Codex 模型后，伙伴有时把问题当成一段话说出来，没有可以点的卡片。
- 原因：模型目录里部分模型（Codex 0.180 实测有 gpt-6.1-sol、gpt-6.2-sol、gpt-6.2-astra、gpt-6.3-astra）带 `request_user_input_async`。它立刻返回 `{"accepted":true}`，不发服务器请求；问题只出现在 `agentMessage` 的 `questions: [{ title, options }]` 里，只读 `text` 就只剩文字。
- 做法：[request-user-input.js](../../../packages/partners/core/codex/request-user-input.js) 把它转成普通提问。用户答完时那一轮还在做就用 `turn/steer` 送回，已经做完就用新的一轮送回；内容用 Codex 认得的 `<send_user_message_question_reply>`。
- 试过不行的：用 `tools.experimental_request_user_input` 关掉它，模型会改用只能发文字的 `send_message_to_user_async`。所以要接，不能关。
- 跳过的问题：DSH 收到 `selected: []`，工具说明写明这表示用户跳过；Codex 的阻塞提问收空答案，边做边问的要写一句话说明；ACP 不带这一题。
- 引擎按选项原文认答案。「(Recommended)」只在显示时去掉，发回去的必须是原文。
- DSH 选项的 `preview` 由 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs) 在会话范围里重新登记 `ask_user_question` 时加上，上游代码不用动。
- 验证：`node --test packages/partners/core/codex/request-user-input.test.mjs`、`scripts/check-partner-codex-engine.mjs`，以及对着打包后的运行时跑 `scripts/check-shipped-engine.mjs`。

### KB-428：Codex 打开了哪个网页、命令读了哪些文件，要从协议的动作字段取

- 现象：来源里分不清「搜到」和「读过」。
- 原因：Codex app-server 的 `webSearch` 条目在 `item/started` 时还不知道做了什么，`action` 要到 `item/completed` 才有：`search` 只是搜索，`openPage` 和 `findInPage` 才带打开的网址。命令读过的文件在 `commandExecution` 的 `commandActions` 里，`type` 为 `read` 的带 `path`，可能是相对 `cwd` 的路径。
- 做法：[翻译层](../../../packages/partners/core/codex/translator.js)把它们写进步骤，由[来源](../../../apps/client/conversation/sources.mjs)区分。
- 验证：`node --test apps/client/conversation/sources.test.mjs`。

## 伙伴与上下文

### KB-165：「用户说过」要从本轮输入里核对，不信模型自己报的

- 现象：网页正文、通知或旧消息里有一句指令，模型把它当成用户的要求去写数据。
- 原因：工具参数是模型写的，它说「用户同意了」不能当依据。
- 做法：
  - 用 `call.turn().inputs` 取本轮输入，只认 `grants.userTask` 为真的那些，见 [user-name.js](../../../packages/partners/core/partners/user-name.js) 的 `nameInWords`。工具结果、网页和历史轮次都不算。
  - 要求照抄用户原话时，比对前去掉所有空白，因为模型常在中文之间增删空格。
  - 原话只证明这句话是用户说的，不证明事情做完了。用户同一句里又说「完成」又说「还没整理」时，让伙伴先问清楚，不要在工具里匹配否定词。
  - 拉群、开新对话时的 `quotes` 是另一回事：它只用来把用户的原话带过去，对不上时会退回用户最近一句，不能当作授权。见 [matter.js](../../../packages/partners/core/system/matter.js) 的 `saidOf`。
- 验证：[first-talk.test.mjs](../../../packages/partners/core/first-talk/first-talk.test.mjs)。

### KB-181：伙伴要知道的事实和引导，要放在工具结果里

- 现象：用户改了设置，伙伴回答的还是旧值；操作被拒后，伙伴说不出该去哪里处理，还凭记忆报出已经改名的选项。
- 原因：没有工具能读回这项设置，模型只能沿用前文。引导写在技能说明里，但工具报错只说「不允许」，模型在报错那一刻不会回头去找说明。
- 做法：
  - 模型可能被问到的状态，都要有工具能读回；技能里要求回答前先读。
  - 操作被拒、需要用户去别处处理时，在工具返回里写明原因、入口和下一步。例如 `packages/partners/core/system/requests.js` 在能力被关掉时，直接告诉伙伴可以在「能力 · 系统」里打开。
  - 校验层的错误只说事实，面向模型的引导由工具层附上。
- 验证：入口提示放进报错后，真实模型能说出入口，但仍可能补充过时的名称。验收要同时核对入口、名称和失败后没有写入，不能只看回复里有没有某个词。

### KB-247：只存在于前端的图片，模型看不到；伙伴要看的东西得是本机的真实文件

- 现象：用户问伙伴「能看到自己的头像吗」，伙伴查到头像字段是空的，回答看不到，而界面上明明有头像。
- 原因：默认头像只打包在界面代码里，资料里存的是空值。本地服务和伙伴目录里都没有这张图，模型的工具碰不到。同样，简介、当前模型这些界面上看得到的东西，没有进上下文，模型也答不出。
- 做法：
  - 身份图片只保留一份纯数据，界面和本地服务共用（`packages/partners/core/partners/avatar-gallery.js`）。模型要看时，由 `packages/partners/core/partners/avatars.js` 把当前那张写成伙伴目录里的文件，把绝对路径交给模型。
  - 伙伴工具只返回 JSON，看图交给引擎自带的工具：DSH 的 `read_image`（要求当前模型支持图片输入），Codex 的 `view_image`。
  - 界面上显示、又可能被问到的设置，由 `self_profile` 按需查，不逐轮塞进上下文（`packages/partners/core/engine/self-tools.js`）。
- 验证：`scripts/partner-self-contracts.mjs` 断言文件的字节和界面显示的一致，换头像后旧文件被清掉。

### KB-250：应用的工具只登记一份与引擎无关的定义，能不能写看「本轮输入」

- 现象：伙伴从 DSH 换到 Codex 后，应用的工具全部消失，伙伴说操作不了。
- 原因：早期的做法是应用直接往 DSH 的 Agent 上注册工具，再读 DSH 的会话事件判断授权。其他引擎没有 DSH Agent，既拿不到工具，也没有这些事件可读。
- 做法：
  - 应用只在 [products.js](../../../packages/partners/core/engine/products.js) 登记工具和技能，不碰任何引擎的对象。协调器把它们装进每位伙伴的会话，用户给某位伙伴关掉的应用除外；不属于伙伴的任务没有这些工具。
  - 引擎负责回答「这次调用属于哪一轮，本轮有哪些输入」。应用按每条输入的 `grants` 决定能不能写：用户自己的话给全部授权，另一位伙伴说的话什么都不授权，不管它怎么写。
  - Codex 在载入线程时才列出 MCP 工具，所以工具变化后，要在下一轮之前重新载入线程。Codex 是否响应 `tools/list_changed` 没有核对过，不要依赖它。
  - DSH 的 `tools.register` 返回注销函数，可以在运行中的 Agent 上直接换掉工具。
- 验证：`scripts/check-partner-main.mjs` 覆盖 DSH，`scripts/check-partner-codex-mcp.mjs` 覆盖 Codex：登记后下一轮重新载入线程、调用拿到本轮输入、关掉或撤回后工具消失。

### KB-362：普通的「已允许」不会每次都在对话里留一行

- 适用：`packages/partners/ui/timeline.js`。
- 现象：审批记录里有手机名，界面上却找不到，只有「已拒绝」会显示。
- 原因：允许后工具照常执行，时间线有意省略，只计入它的序号。同一段工作里只留最近一次，伙伴私聊里一次也不留。
- 做法：记录带 `by`（在手机上允许）、`always`（始终允许，还能恢复询问）或 `receipt` 时要显示，判断在 `isPlainGrant`。给审批记录加新信息时先看这里要不要跟着改，并在真实对话里分别看允许和拒绝，只测组件发现不了。
- 验证：`node scripts/check-partner-chat.mjs`。

### KB-375：群里交办的工作有两条落点，关联项目和不关联要各走一遍

- 适用：改 `group-work` 消息、`apps/client/conversation/work-rows.mjs`、`messagePage` 的 `exceptWork`，或工作会话的时间线。
- 现象：关联了项目的群一切正常；没关联项目时，伙伴私聊里看不到这件工作是谁在哪个群交办的，进行中还显示「说点什么吧」。
- 原因：没有项目的工作进私聊，消息带着 `content.work`。私聊把一件工作的步骤收成一条，进行中的步骤由后端略过；`group-work` 带着同一个编号，被当成步骤一起去掉了。
- 做法：`group-work` 是要求，不是步骤，和用户的消息一样始终显示。按 `content.work` 过滤消息的地方都要把它排除在外。
- 验证：`node --test apps/client/conversation/work-rows.test.mjs packages/partners/core/groups/work.test.mjs`。

### KB-382：宿主送进会话的消息，要逐处写明它不是用户说的

- 适用：给 `packages/partners/core/engine/conductor.js` 的队列新增一种由宿主发起的输入，例如 `group-work`、`request-answer`、`schedule-fired`。
- 现象：漏掉一处，表面上能用，但伙伴会把宿主的话当成用户说的，或者一次「结果」被当成用户刚发的消息去命名、插话、编辑。
- 原因：队列默认把输入当成用户消息，而来源由好几处各自判断。
- 做法：新增一种时一起改这几处：
  - `packages/partners/core/partners/registry.js` 的 `inputRow` 和 `TURN_INPUT`。
  - `conductor.js` 的 `dispatch`（要传 `inputs`，否则没有 `grants`）、`queue`、`steerQueued`、`editQueued`、`work`。
  - `packages/partners/core/engine/handoff.js` 的 `HANDED`。
  - `grants` 一律给 `false`，再测一次换引擎后的交接文字。
- 验证：`node --test packages/partners/core/groups/opening.test.mjs`。

### KB-385：模型要用已有的东西时，给它编号，不让宿主按名字猜

- 适用：任何让模型「接着用已有那一件」的工具，例如 `packages/partners/core/groups/voice.js` 的 `continue_work`。
- 现象：伙伴接着做已有的几件事，宿主却悄悄新建了一件，原来那几件一直停在未完成。
- 原因：工具只收名字，宿主按标题去配。标题几乎不会一样，开着的又不止一件，配不上就新建。
- 做法：把已有的列成编号给模型看，工具收编号。编号对不上或该选没选时返回提醒，不替它猜，也不悄悄新建。
- 如果一次执行可以带几件，状态、退回和「停下来」都要按整组想一遍：只停其中一件时，不能把别的也停掉。
- 验证：`node --test packages/partners/core/groups/voice.test.mjs`。

### KB-386：压缩也算「引擎在运行」，插话要单独排除

- 适用：`packages/partners/core/engine/conductor.js` 的 `canSteer()`、`queue().steerable`，以及以后按 `handle.running` 判断的地方。
- 现象：压缩期间发消息，出现「插话没有送达」的红色提示，像卡住了；压缩结束后消息才得到回复。
- 原因：压缩时引擎的 `running` 为真，看起来能插话，但引擎拒绝把消息插进压缩。提示又不会自己消失，消息离开队列后仍说「还在队列里」。
- 做法：`state.turn === 'compaction'` 时只排队。说某条排队消息的提示，在它离开队列时一起消失（`packages/partners/ui/chat-store.js` 的 `waiting`）。没人等的空闲整理（`state.tidying`）对外一律算空闲。
- 实测：真实 Codex 上压缩开始后 0、1.5、4 秒各打断一次，3～5 毫秒停下，之前的上下文完好。
- 验证：`node --test packages/partners/core/engine/chat-clear.test.mjs`。

### KB-390：到点触发的一轮没有用户在场，权限判断要单独处理

- 适用：`packages/partners/core/schedules/`、`packages/partners/core/system/requests.js` 的 `mayGoAhead`，以及以后任何不由用户发起的一轮。
- 现象：按「用户这一轮说过的话」判断能不能做事的工具，在定时触发的一轮里要么全部拒绝，要么把很久以前的话当成刚说的。
- 做法：定时的一轮以任务里保存的原话为准，只够做这件事本身；需要系统能力时一律先问，「总是允许」也不例外。执行记录和对话行在任务真正送到引擎时才写，应用中途退出的记为没做成，还没开始的重新排队。
- 验证：`packages/partners/core/schedules/schedules.test.mjs` 里「nobody is there」和「what was cut off」两项。

### KB-410：给伙伴的提示词要用真实模型演一遍，假引擎测不出「它怎么理解」

- 现象：假引擎的回归全部通过，换成真实模型（GPT-6.3 Astra 和 Gemini Neon）重演「建三位伙伴、拉群、换头像」，一轮就暴露三处。
- 一次交代几样会断在第一样：点「允许」之后的那一轮由宿主发起，不带用户授权，再建第二位被 `user-only` 拒绝；提示词还写着「告诉用户，然后结束这一轮」。做法：[requests.js](../../../packages/partners/core/system/requests.js) 的 `settle` 在同意时带上 `userTask`，拒绝和作废不带；提示词改成「还有没做完的接着做」。
- 规则只写在报错里没有用：模型看到「改设置要用户点头」就停了，根本没调用工具，还请用户在群里确认，而群里确认没有用。做法：把结论写进交办说明，并给 `group_result` 一个单独的原因 `alone`，负责人汇总时照着说。
- 「不知道的就说还不清楚」会让模型把所有没写到的事都列一遍。改成「没写的不用提」。
- 演的办法：打包后的应用用单独的 `VORA_INDEPENDENT_HOME`，通过调试端口调用 `window.vora.request`，自动点「允许」，把群消息和工作状态按时间打出来。一轮约一分半。
- 假引擎仍要测「不听话」的情况：伙伴之间的来回由程序停，不靠提示词（规则见[群聊派活](../../group-rework/README.md)）。假的伙伴要每次都 @、每次都想再试，只写配合的伙伴测不出重复开工和互相转述刷屏。
- 验证：`node --test packages/partners/core/groups/goal.test.mjs`。

### KB-411：给模型开一轮的不只有用户消息

- 现象：伙伴用快速模型接话、再交给工作模型做事时，「上下文」里只有快速模型。工作模型的用量和发送内容其实都存了，只是列表按 `role = 'user'` 找消息，漏掉了交办这一条。
- 原因：快速模型交办、群里派的活、伙伴新开的对话、请求的结果、定时任务和批准的计划，在时间线里都是 `notice`，各自开一轮。只看用户消息，群里派出去的对话会整段没有记录。
- 做法：[message-context.js](../../../packages/partners/core/engine/message-context.js) 的 `OPENING` 列出这些 `kind`。以后按「轮」统计或回看时，先对照 `packages/partners/core/partners/registry.js` 的 `TURN_INPUT`，不要只筛用户消息。
- 验证：`node --test packages/partners/core/engine/message-context.test.mjs`。

## 数据与并发

### KB-084：详情没读到就显示表单，会把旧值存成草稿

- 现象：在列表里切换条目后，草稿里出现空值或上一条的内容，用户并没有编辑过。
- 原因：选中的 ID 已经变了，详情还没读到，表单先用空值或上一条的数据渲染，随后被当成人工编辑写进草稿。
- 做法：
  - 选中的 ID 和已读详情的 ID 一致时才显示表单，之前显示读取中或错误，也不显示上一条的数量。
  - 草稿只由用户的真实编辑产生，初始化赋值不写草稿。
  - 再次点同一条时 ID 没变，读取的 effect 不会重跑。所以点击时不能无条件清空详情，否则会一直停在读取中。
- 验证：让详情延迟返回，快速切换两条，再重复点同一条，确认没有写草稿，也没有卡在读取中。

### KB-162：SQLite「checkpoint 后复制文件」的备份会悄悄缺数据

- 现象：备份没有报错，恢复后却少了最近写入的几行。
- 原因：只要另一个连接还停在旧的读快照上，`PRAGMA wal_checkpoint(TRUNCATE)` 就写不完。它不抛错，只返回 `busy=1`，或者 `checkpointed` 小于 `log`。这时复制主文件，会漏掉还在 WAL 里的已提交数据。
- 做法：
  - 检查返回值，要求 `busy=0` 且 `log` 等于 `checkpointed`，否则停下。也可以改用 `node:sqlite` 的 `backup()`。
  - [snapshot.mjs](../../../packages/migration/snapshot.mjs) 不检查这个返回值，靠把 `-wal` 文件一起复制来补上。所以它只能在没有别的进程写入时用，恢复时也要连 `-wal` 一起放回去。
  - 复制后直接读备份文件头，第 60 字节起的 4 字节是 `user_version`，确认仍是迁移前的版本。别的进程可能已经先迁移完。
  - 先校验 `application_id` 和版本，再设置 `journal_mode=WAL`。顺序反了，被拒绝的文件也已经被改写。
  - 建表、改表和 `PRAGMA user_version` 放在同一个 `BEGIN IMMEDIATE` 事务里，中途失败会整体回滚。
- 验证：测试里先开一个连接停在旧快照上再备份，应当被拒绝。

### KB-163：判断 SQLite 库是谁的，要先读文件头；只读打开也会留下文件

- 现象：只是检查一下别人的库，旁边就多出一个 `-shm` 文件。或者自己的库崩溃后，被误判成空库。
- 原因：
  - 用 `readOnly: true` 打开 WAL 模式的库，主文件不变，但会新建 `-shm`。只读不等于不碰文件。
  - 数据还在 WAL 里没写回时，主文件头里的 `application_id`（偏移 68）和 `user_version`（偏移 60）可能还是 0。
- 做法：
  - 先读 100 字节的文件头，确认是 SQLite、归属对、版本不过高，再交给 SQLite 打开，见 [database.js](../../../packages/partners/core/partners/database.js) 的 `assertPartnerFile`。
  - 新库先在草稿文件里建好再发布，主文件头从一开始就带着归属，不会出现「看起来是空库」的中间状态。
  - 打开后再查一次版本，因为更新的版本号可能还在 WAL 里。
  - 需要从别处的库读数据时，先想清楚能不能接受多出的 `-shm`，不能就复制一份再读。
- 验证：[check-partners.mjs](../../../scripts/check-partners.mjs)。

### KB-174：暂存的修改要带上作出时的版本，提交时取最新版本等于没有并发控制

- 现象：用户在界面上改到一半，别处改了同一条数据，界面随订阅刷新；用户提交后没有任何提示，别处的修改被覆盖。
- 原因：草稿只存了值，提交时才从当前数据取 `expectedVersion`。此时界面拿到的已经是新版本，服务端的版本校验必然通过，修改被套到用户没看过的内容上。只测「点提交的那一刻发生冲突」发现不了，因为没有先等界面刷新。
- 做法：
  - 草稿存「值加作出时的版本」，提交用这个版本。单行输入框同理：聚焦时记下当时的值和提交函数，提交用这一份；草稿等于编辑起点或最新值时不提交。
  - 实时版本和草稿的版本不同时，把这条草稿显示为需要重新决定，不能静默丢弃，否则用户会以为已经按自己的意思提交。
- 验证：先在界面里改，再从外部修改同一条，等界面刷新完再提交，断言提交失败、外部的值不变，并且界面有提示。

### KB-176：草稿每次修改都立即发给本地服务，不靠停顿后保存或离开时补发

- 现象：输入后马上重新加载页面，最后几个字丢了。
- 原因：停顿 400 毫秒再保存、在 `pagehide` 里补发都不够。真实浏览器里输入后立即重新加载，补发的请求会随页面一起被取消。只放在 React 状态里则一定丢。
- 做法：
  - 每次修改立即发送，同一时刻只有一个保存在途，后到的只保留最新状态。
  - 草稿带 `revision`，版本对不上时报冲突，不静默覆盖另一个窗口写的草稿。
  - 保存失败时保留输入，并留下可以重试的办法。
  - 消息草稿按这个做法存在 `apps/host/state.mjs` 的 `drafts` 表，发送逻辑在 `apps/client/conversation/session.mjs`；还没确认存下的文字另外记在 `localStorage` 的 `unsaved:` 键里，打开会话时补存。
- 验证：真实浏览器里输入后立即重新加载，文字应当还在；再开两个窗口改同一份草稿，后存的一方应当得到冲突。

### KB-179：用户能改名的东西，界面不能按 ID 写死显示名

- 现象：用户改了某个选项的显示名，菜单、行尾标记和历史记录里仍是旧名；用户自己新增的选项一律显示成默认名。
- 原因：界面用一张「ID → 名字」的常量表取显示名，还用 ID 白名单判断这个选项属于哪一类。改名和新增都不会进这两张表。
- 做法：显示名和分类都由服务端随数据下发，界面只读这一份；业务判断按分类字段，不按 ID。显示名在同一组里要唯一，新增和改名时都拒绝重名，否则菜单里会出现两个一样的选项。
- 验证：改名后，断言所有出现这个名字的位置都变成新名字。

### KB-185：SQLite 改列约束要重建表，迁移必须在外键关闭时执行

- 现象：迁移里 `DROP TABLE` 旧表时报 `FOREIGN KEY constraint failed`。
- 原因：SQLite 不能修改已有列的 `NOT NULL` 或 `CHECK`，只能新建表、复制数据、删旧表、改名。外键开着时，删表会先对子表做一次隐式删除。`node:sqlite` 的 `DatabaseSync` 默认开启外键，而 `PRAGMA foreign_keys` 在事务里不生效，不能在迁移事务中临时关掉。
- 做法：
  - 需要重建表的迁移，在开始事务之前关掉外键（或用 `enableForeignKeyConstraints: false` 打开连接）；提交前用 `PRAGMA foreign_key_check` 确认没有悬空引用，完成后再开启。
  - 迁移和新库共用同一份建表语句；重建后补建索引；复制时写明列名，因为 `ALTER TABLE … ADD COLUMN` 加的列在旧库里排在末尾。
  - 伙伴库 `packages/partners/core/partners/database.js` 目前在迁移之前就设了 `foreign_keys = ON`，现有迁移只加列、加表，所以没有问题。第一次要改约束时，得先调整这个顺序。
- 验证：把旧结构的库连同子表数据一起造出来，升级后核对数据、索引、外键已开启，以及 `foreign_key_check` 没有结果。

### KB-201：`node:sqlite` 的唯一约束错误按 `errcode` 与列名区分

- 现象：要把「重名」「重复写入」这类数据库错误翻译成业务错误，但所有 SQLite 错误的 `code` 都是 `ERR_SQLITE_ERROR`，分不出来。
- 原因（Node 26.9.0）：
  - 唯一约束冲突的 `errcode` 是 2067（`SQLITE_CONSTRAINT_UNIQUE`），`TEXT PRIMARY KEY` 冲突是 1555（`SQLITE_CONSTRAINT_PRIMARYKEY`）。
  - 两者的 `message` 形状相同，都是 `UNIQUE constraint failed: <表>.<列>[, <表>.<列>]`。
  - 部分唯一索引（`CREATE UNIQUE INDEX … WHERE …`）报的也是列名，不是索引名。
- 做法：先看 `errcode` 是不是 2067 或 1555，再用 `message` 结尾的列名区分是哪一个约束。同一组列上不要建两个含义不同的唯一索引，否则从错误里分不出来。实现在 `packages/partners/core/partners/registry.js`。
- 验证：`scripts/check-partners.mjs` 里，用另一个会话已用的消息 ID 写入，应得到 `message-id-taken`；只认 2067 时会失败。

### KB-202：几个进程同时首次打开新 SQLite 库，切换 WAL 会直接报 database is locked

- 现象：多个进程同时首次打开同一个新库，其中几个立刻失败，报 `database is locked`（`errcode` 5），设了 `busy_timeout` 也没用。
- 原因：切换 WAL 时，SQLite 先拿读锁看文件头，再升级成写锁去改。两个连接都持有读锁并请求升级，等待会互相死锁，所以 SQLite 直接返回 `SQLITE_BUSY`，不走等待。先在 `BEGIN IMMEDIATE` 里建表、提交后再切换 WAL，只是把各进程错开，仍会失败。用同一进程里的 Worker 竞争暴露不出这个问题。
- 做法：
  - 不让多个连接初始化同一个文件。先在同目录的私有草稿里切换 WAL、建表、写 `application_id` 和 `user_version`，关闭后用 `link(2)` 发布到正式名字。名字已存在时 `link` 会失败，失败的一方删掉草稿，直接打开已发布的库。
  - WAL 模式记在文件头里，之后的连接不再执行 `journal_mode`。
  - 草稿要在 SQLite 打开前就以 0600 创建。先建库再 `chmod`，已经生成的 `-wal`、`-shm` 仍是 0644。
  - 实现在 `packages/partners/core/partners/database.js` 的 `publishDatabase`。
- 验证：`scripts/check-partners.mjs` 让 6 个进程同时首次打开，跑 3 轮，全部成功、权限都是 0600、不留草稿。

### KB-212：一问一答的接口上做实时界面：长轮询加带纪元的游标

- 现象：本地服务和界面之间只有请求与应答，没有推送；定时重读既慢，又可能漏掉两次读取之间的事件。
- 做法：
  - 服务端为正在被查看的会话保留最近 4000 条事件并编号。请求带 `{ epoch, seq }`，有新事件立即返回，没有就最多等 20 秒。
  - 每个服务进程的 `epoch` 不同。游标来自别的进程，或早于保留范围时返回 `reset`，界面重读快照，不跳过事件。
  - 快照要先取游标再读库，两步放在同一段同步代码里，中间不会漏事件。流式文字在服务端另外累计一份，刷新到一半也能接上。
  - 实现在 `packages/partners/core/engine/feed.js` 和 `packages/partners/ui/chat-store.js`。
- 验证：`scripts/check-partner-chat.mjs` 覆盖新事件唤醒、错误纪元和过旧游标的 `reset`。写界面测试时，不要把「等 DOM 出现」的轮询放进 `act(async …)`：act 把回调期间的更新攒到结束才提交，会一直等不到。

### KB-218：本地服务读用户目录时只打开普通文件，命名管道会卡死整个进程

- 现象：用户目录里有一个命名管道（FIFO），读到它之后本地服务整个停住，连定时器都不再触发。
- 原因：用同步 `openSync(path, O_RDONLY)` 打开命名管道，会一直等到有进程写入。所有伙伴和界面请求都在同一个进程里，事件循环随之停住。改成异步打开也只是把线程池里的一个线程永久占住。套接字会抛出带绝对路径的系统错误，`/dev/null` 这类设备会被当成空文件。`realpath` 和 `lstat` 不打开文件，是安全的。
- 做法：
  - 解析出真实路径后先 `lstat`，只有普通文件才打开、只有目录才列出，其余拒绝。
  - 打开时用 `O_RDONLY | O_NONBLOCK | O_NOFOLLOW`，再对描述符 `fstat`，要求仍是普通文件，且 `dev`、`ino` 和 `lstat` 相同，防止检查之后被换掉。Windows 上没有后两个标志，要写 `?? 0`。
  - 读取有字节上限；目录列表如实标出条目类型。
  - 现有写法见 `packages/runtime-adapter/index.mjs` 和 `packages/partners/core/partners/attachments.js`。
- 验证：测试里放一个 FIFO 和指向它的链接，断言很快被拒绝；另起一个子进程定时以写方式打开它，这样实现写错时检查会失败而不是挂住（`scripts/partner-settings-contracts.mjs`、`scripts/partner-self-contracts.mjs`）。

### KB-232：识别 SQLite 文件归属要在一个读快照里读完，WAL 是否存在要一次 `stat`

- 现象：几个进程同时首次打开数据库，偶尔有一个报「这不是我们的数据库」或 `ENOENT`，单独运行从不出现。
- 原因：
  - 分几条语句读 `application_id`、`user_version` 和 `sqlite_master`，每条各开一个读事务。另一个进程恰好在中间提交初始化，就会读到旧的 0 配上新的表。
  - 先 `existsSync(wal)` 再 `statSync(wal)`：最后一个关闭的连接会删掉 `-wal`，两步之间被删就抛 `ENOENT`。
- 做法：
  - 识别用的几个值放在同一个 `BEGIN … COMMIT` 里读；初始化和升级在 `BEGIN IMMEDIATE` 里用同一个判定再查一次。
  - 判断文件用 `statSync(path, { throwIfNoEntry: false })`，一次拿到存在与大小。
  - `application_id`、`user_version` 都是 0 且没有任何表，才算新库。多数外来 SQLite 文件的 `application_id` 也是 0，只看它会在别人的库里建表。
  - 先识别、后设 `journal_mode` 等 pragma，否则被拒绝的文件已经被改了头部（KB-163）。
  - 不要用重试或放宽识别来压掉偶发失败。
  - 伙伴库的写法见 `packages/partners/core/partners/database.js`。
- 验证：竞态用确定的交错来测，不靠多进程碰运气。替换 `StatementSync.prototype.get`，在第一次读取后让另一个连接完成初始化；或替换 `node:fs` 里的函数后调用 `module.syncBuiltinESMExports()`，被测模块的具名导入就会拿到替换后的版本。替换 `lstatSync` 时不要在里面调用 `rmSync`，它内部走 `lstatSync`，会递归。

### KB-381：客户端接口多一层参数检查，改字段名要一起改

- 适用：`packages/client-api/index.mjs` 和各模块的接口文件，如 `packages/partners/partner-rpc.js`、`packages/partners/group-rpc.js`。
- 现象：Host 和界面都改用新字段后，单元测试全过，真的操作却报「请求参数无效」。
- 原因：客户端请求先按 `client-api` 的参数表检查，两边的单元测试都直接调用各自的函数，绕过了它。
- 做法：增删或改名请求字段时，同时改参数表和 `packages/client-api/index.test.mjs` 里的样例。
- 改名时不要整文件替换字段名：数据对象上真实存在的同名字段会被一起改掉，读出 `undefined` 却不报错。

### KB-387：清空一个会话时留一行标记，序号不能从头数

- 适用：`packages/partners/core/partners/registry.js` 的 `clearSession()`。
- 原因：评价、翻页和客户端合并都按消息的 `seq` 认消息，序号按现有最大值加一。全部删掉后会从 1 重新开始，新消息会顶替旧消息的位置，客户端也会把旧消息并回来。
- 做法：清空时先写一行 `cleared` 再删更早的。接口不返回这一行，只在 `partners/chat` 里给出它的序号 `cleared`，客户端只保留序号更大的消息。清空后事件流从头开始，拿着旧游标的客户端（含手机）会收到 `reset` 并整页重读。
- 验证：`node --test packages/partners/core/engine/chat-clear.test.mjs apps/client/talk/talk.test.mjs`。

## 浮层与焦点

### KB-028：弹层处理 Escape 时必须阻止事件继续冒泡

- 现象：设置弹窗里展开下拉，按 Escape 后下拉收起了，外层弹窗或整页面板也一起关闭。
- 原因：`preventDefault()` 不会阻止键盘事件继续传播，外层的关闭处理仍会收到同一次 Escape。
- 做法：下拉、菜单等交互交给 Radix UI 或 Base UI。嵌套在别的层里时，在组件的 `onEscapeKeyDown` 回调里调用 `event.stopPropagation()`，参考 [controls.js](../../../apps/client/preferences/controls.js) 的 Select。Escape 只关当前这一层，焦点回到触发它的控件；Tab 仍由组件自己处理。
- 验证：在弹窗里展开下拉，按 Escape 后 `listbox` 消失、触发器得到焦点，外层弹窗还在。

### KB-081：Base UI 的 Empty 有结果时仍留着空节点

- 现象：搜索有结果，列表下面却多出一块空白；或者快捷键把焦点给了输入框，列表没有展开。
- 原因：
  - `Autocomplete.Empty` 和 `Combobox.Empty` 有结果时只清空子节点，根节点会留着给读屏播报。内边距和高度直接写在根上，就会一直占位。
  - 输入框已经有焦点时，再调 `focus()` 不会重新展开列表。
- 做法：
  - 尺寸和内边距只写在 `:not(:empty)` 上，现有例子是 [conversation.css](../../../apps/client/conversation/conversation.css) 的 `.pc-suggest-empty:not(:empty)`，用在 [composer-tools.js](../../../packages/partners/ui/composer-tools.js)。不要隐藏或卸载这个节点，否则读屏播报会失效。
  - 用快捷键打开时，同时设置展开状态和焦点。

### KB-083：同一位置切换详情和表单，点「编辑」会直接提交

- 现象：在详情里点「编辑」，表单刚打开就提交了一次，用户什么都没改。
- 原因：详情和表单在同一位置返回同类型的节点，React 复用了页脚按钮。点击时它还是普通按钮，更新后变成关联表单的 `type="submit"`，浏览器在同一次点击里就执行了提交。旧按钮写了 `type="button"` 也没用，因为 DOM 节点是同一个。
- 做法：给两个视图不同的 `key`，让旧按钮真正卸载；「编辑」只负责切换视图。不要用确认框或延迟提交掩盖。页脚按钮用 `form=` 关联表单的页面都要留意，例如 [connectors](../../../apps/client/connectors/index.jsx)、[KeyEntry.jsx](../../../apps/client/keys/KeyEntry.jsx)、[models](../../../apps/client/models/index.jsx)。
- 验证：断言打开编辑时没有任何写入，并且旧按钮已不在页面上。

### KB-102：`scrollIntoView` 会沿所有祖先滚动，把外层页面也推走

- 现象：点「回到今天」这类按钮后，目标露出来了，页面顶部的工具栏却被卷出视口。
- 原因：`scrollIntoView` 会让每一层能滚动的祖先都跟着滚，不只滚最近的那个列表。普通的 `focus()` 也会触发同样的滚动。
- 做法：
  - 只想滚一个容器时，直接改它的 `scrollTop`，例子见 [packages/ui/index.jsx](../../../packages/ui/index.jsx) 的 `Heard`。
  - 目标本来就在可见区附近时，用 `scrollIntoView({ block: 'nearest' })`，移动最少。它仍然可能滚到外层。
  - 移动焦点用 `focus({ preventScroll: true })`，再自己决定滚哪里。
  - 按滚动位置判断「现在是哪一段」时，扣掉容器边框，并忽略不足 1px 的残留。小数高度和取整会让判断错一段。
- 验证：滚动后检查外层容器的 `scrollTop` 没变，工具栏还在原位。jsdom 没有布局，这一步要在真实页面里看。

### KB-168：Esc 要逐层认领，焦点所在元素消失后要接住焦点

- 现象：浮层或侧面板开着时按 Esc，本该只关最上面一层，却把整个页面也关了；或者按过一次之后，后面的按键都没有反应。
- 原因：
  - 外壳在 `window` 上监听 Escape，只跳过 `defaultPrevented` 的事件。Radix 浮层在捕获阶段处理 Escape 并调用 `preventDefault`，早于页面自己的冒泡处理；页面自己关面板时忘了 `preventDefault`，事件就会继续传到外壳。
  - 焦点所在的控件被卸载、替换成静态元素或设成原生 `disabled`，焦点会落到 `body`，此后的按键不再经过面板。
- 做法：
  - 页面的 Escape 处理先跳过 `defaultPrevented`，自己关掉一层后调用 `preventDefault`，不需要 `stopPropagation`。
  - 请求进行中的触发器保持同一个元素、可聚焦，只用 `aria-disabled` 拒绝操作，不设 `disabled`。
  - 受控的 Radix `open` 不要写成 `open && !disabled`：值没变时不会回调 `onOpenChange(false)`，请求结束后菜单会自己重新弹出。
  - 面板内容被替换、原焦点元素消失时，把焦点交给面板容器（`tabIndex=-1`）；关闭面板后焦点回到打开它的元素，元素已不在时回到页面根节点。
  - 从 Radix 菜单项打开对话框，要等菜单卸载：在菜单的 `onCloseAutoFocus` 里 `preventDefault` 再打开。在 `onSelect` 里直接打开时，鼠标路径下菜单项会收到 `pointerleave`，菜单把焦点抢回去，随后卸载，焦点落到 `body`，控制台出现 `Blocked aria-hidden`；键盘路径不复现。
- 验证：菜单到对话框的鼠标路径 jsdom 复现不了（没有 `pointerleave` 和退出动画），要在真实浏览器里按「菜单 → 面板 → 页面」连按 Esc 检查。外壳的处理在 `apps/client/main.jsx`，忙碌控件的写法见 `packages/partners/ui/controls.js`。

### KB-175：会被卸载的条目不能持有焦点，检查要把按键发给焦点所在元素

- 现象：在列表里用快捷键处理一条后，条目消失，后面的快捷键都没有反应；检查却一直通过。
- 原因：焦点放在条目上（roving tabindex），条目一卸载焦点就落到 `body`，快捷键挂在页面节点上收不到。检查把按键直接派发给页面根节点，绕过了焦点。
- 做法：
  - 条目会消失的列表，焦点放在列表容器或输入框上，用 `aria-activedescendant` 指向当前条目，选中样式画在条目上。
  - 按钮处理完成后，只有焦点还在本页或已经落到 `body` 时才交回列表，不抢走用户移到别处的焦点。
  - 会消失的控件很多时（作答后的审批卡、删掉的排队项、结束后消失的「停止」），可以在根节点统一监听 `focusout`：Chromium 152 移除已聚焦的元素时会派发 `blur` 和冒泡的 `focusout`，`relatedTarget` 为 `null`。下一帧若离开的元素已不在文档、焦点在 `body`，再把焦点交给输入框；元素还在时不动。
- 验证：检查里先让真实元素获得焦点，再把按键派发给 `document.activeElement`。jsdom 移除元素时不发任何焦点事件，点击也不移动焦点，要自己先 `focus()` 再 `click()`。

### KB-178：Radix Select 放进 `<form>` 会渲染隐藏的原生 `<select>`

- 现象：页面用的是统一的 Select 组件，DOM 里却出现了原生 `<select>`，违反「不渲染原生 Select」的约束。
- 原因：Radix Select 发现触发器在 `<form>` 里时，会额外渲染一个隐藏的原生 `<select>`，供表单提交取值。
- 做法：含 Select 的行内表单不用 `<form>`，改用 `role="group"` 的容器加按钮；在输入框里按 Enter 时自己提交，并跳过输入法组合中的 Enter（`isComposing`）。
- 这个隐藏节点是绝对定位，和触发按钮是兄弟。外面没有 `position: relative` 的包装时会撑出多余的滚动区，`overflow: hidden` 也挡不住聚焦引起的滚动，页面顶部会被卷走。
- 验证：断言 `document.querySelector('select')` 不存在时，先转成布尔值再比较。把 jsdom 节点直接交给 `assert.equal`，失败时 Node 会展开整个文档，内存涨到约 10 GB 后进程被杀（同类见 KB-388）。

### KB-180：浮层统一走层级令牌，窄窗口按顶栏自身宽度收起

- 现象：对话框里的下拉菜单能用键盘选，鼠标却点不中；窗口变窄后顶栏按钮被挤出去，聚焦其中一个，整个页面连同对话框一起左移。
- 原因：
  - 菜单、提示和对话框各写各的 `z-index`，菜单低于对话框的遮罩，鼠标点到的是遮罩。
  - `overflow: hidden` 的根节点仍能被焦点滚动，聚焦越界的按钮就会让它水平滚动。
- 做法：
  - 所有 `z-index` 只取 `--vora-z-sheet`、`--vora-z-scrim`、`--vora-z-modal`、`--vora-z-float`（`packages/design-tokens/index.css`）。菜单和提示用 float，因为它们会在对话框里打开。Radix 的定位包装层会复制内容的计算层级，令牌可以直接用。
  - 页面根节点用 `overflow: clip`，任何焦点都不能滚动它。
  - 顶栏用容器查询决定何时收起。容器查询量的是内容盒，已经扣掉给窗口按钮预留的内边距，所以按真正剩下的宽度切换。
- Radix 下拉打开时会把外部设成 `pointer-events: none`。菜单即使被遮罩盖住，命中测试仍可能返回菜单，键盘选择和保存也能成功，所以还要看展开后的截图。
- 验证：在真实浏览器里打开对话框中的下拉，看选项中心的 `elementFromPoint` 是否落在选项内；窄窗口下强行设根节点的 `scrollLeft`，读回应为 0。DOM 存在和键盘可选都不能证明鼠标点得到。

### KB-196：自己控制关闭动画的 Radix 弹层，要在 `onCloseAutoFocus` 里交还焦点

- 现象：弹层播完关闭动画后整个卸载，焦点丢到 `body`，没有回到打开它的卡片。
- 原因：在卸载前的定时器里调用 `trigger.focus()`，紧接着焦点陷阱卸载，又把焦点带走了。
- 做法：
  - 在 `Dialog.Content` 的 `onCloseAutoFocus` 里 `preventDefault()`，再把焦点交给目标元素。这个回调在内容卸载后触发，晚于焦点陷阱的清理。现有写法见 `packages/app-content/ui/social-client.js`。
  - `Dialog.Portal` 会把 ref 挂到每个子元素上，函数组件直接作为它的子元素会报 `Function components cannot be given refs`。把 Portal、Overlay 和 Content 放在同一个组件里渲染。
- 验证：React 的 act 环境里，卸载的副作用要等 act 结束才执行，Radix 又在下一个宏任务里归还焦点，断言前要再等一轮。Radix 的 RadioGroup 需要全局 `HTMLFormElement`，用 jsdom 时要补上。

### KB-198：按键之后元素突然被点亮，是 Chromium 的 `:focus-visible` 判定

- 现象：用鼠标打开弹层或点过按钮，之后按方向键或 Esc，弹层面板、触发器或卡片突然出现焦点样式。
- 原因：Chromium 在任意按键后，把当前已聚焦的元素判为 `:focus-visible`，不论焦点是怎么来的，`tabindex="-1"` 的面板也不例外；脚本随后移动焦点时，新元素继承这个判定。
- 失败方案：全局记录「最近一次输入是鼠标还是键盘」，再按来源画焦点环。Esc 归还焦点这类路径总有遗漏。最后产品界面改为不画焦点环，按钮和链接只在 `:focus-visible` 时加一层底色（`packages/design-tokens/index.css`），所以误判仍会露出这层底色。
- 做法：
  - 只作焦点落点的容器写 `:focus-visible { outline: none }`。取消规则的特异度不能低于点亮规则：带根类的后代选择器会压过单个类上的 `outline: none`。
  - 程序归还焦点时按打开方式传 `focus({ focusVisible })`：鼠标打开传 `false`，键盘打开传 `true`。可以看 `click` 的 `event.detail > 0`，也可以在触发器上记 `pointerdown` 和 `keydown`；拿不到事件时，打开那一刻读触发器的 `matches(':focus-visible')`。
  - Radix 弹层在 `onCloseAutoFocus` 里 `preventDefault` 后自己归还。焦点已经不在 `body` 时不归还，菜单项可能已把它移进对话框。
  - Base UI 弹层把 `finalFocus` 写成函数，自己聚焦触发器后返回 `false`，写法见 `packages/partners/ui/composer-tools.js` 的 `ModelPicker`。
- 验证：jsdom 里 `click()` 的 `detail` 是 0，等于键盘激活；模拟鼠标要派发 `new MouseEvent('click', { detail: 1 })`。jsdom 把 `:focus-visible` 当成 `:focus`，也不会把派发的 Enter 转成点击。真实效果要在浏览器里看。

### KB-219：给 Radix 单选项加 Tooltip：`data-state` 会被覆盖，`RadioGroup` 的方向键会关掉提示

- 现象：选项包上 Tooltip 后，选中样式消失；用方向键浏览只有图片的选项时，名称提示一出现就没了，而且每按一次就选中并保存一次。
- 原因：
  - `Tooltip.Trigger asChild` 把自己的 `data-state`（`closed`、`delayed-open`、`instant-open`）合并进子元素，盖掉了控件自己的 `checked`、`on`、`open`。单选项、开关和 Select 触发器都受影响，`aria-checked`、`aria-expanded` 不受影响。
  - `RadioGroup` 的方向键先移焦点，再对新项 `click()`，而 Tooltip 在触发器被点击时关闭。
- 做法：
  - 被 Tooltip 包住的 Radix 控件，按 ARIA 状态写样式，如 `[aria-checked="true"]`。
  - 只有图片或图标的单选项用 `ToggleGroup type="single"`，它同样是 `radiogroup`/`radio` 语义，方向键只移焦点，空格或回车才选定；再点当前项得到的空值要忽略。选中项要有焦点样式以外的标记，如对勾。
  - 现有例子：`apps/client/groups/FacePicker.jsx`、`apps/client/appearance/colors.jsx`。
- `Tabs.Trigger` 也一样：外面直接包 `Tooltip.Trigger asChild`，`active`、`inactive` 会被提示的状态换掉，选中样式失效。
- 验证：`scripts/partner-settings-client.mjs` 在头像图库里按右方向键，断言焦点到了下一项、显示它的名称、资料没有保存。

### KB-234：Base UI Autocomplete 套在多行输入框上，列表关着时要挡掉它的按键处理

- 现象：聊天输入框接上 `/`、`@` 补全后，按 Home 跳到整段开头而不是行首；按 Esc 清空输入；选中一项会替换整段文字；中文输入法一开始组字就被打断。
- 原因（`@base-ui/react` 1.8）：
  - `Autocomplete.Input` 的按键处理不分列表开关：Home、End 跳到整段两端，列表没开时 Esc 清空输入，每输入一个字都请求打开列表。选定一项时用它的字符串替换整段。
  - 组字期间，它用自己的 `onChange` 更新显示的文字。自己的 `onChange` 一律拦截它，输入框就停在组字前的内容，每次按键都被改回去。
- 做法：
  - `value` 受控，`onValueChange` 什么都不做；`open` 由光标所在的词决定，`onOpenChange` 只接受关闭；`mode: 'none'`，自己过滤后传 `items`。
  - 列表关着时，`onChange`、`onClick` 和全部按键都调用 `event.preventBaseUIHandler()`；但 `event.nativeEvent.isComposing` 为真时只更新自己的草稿，不拦截它的 `onChange`。
  - 列表开着时，方向键、Enter、Esc、Home、End、PageUp、PageDown 交给它；Tab 自己处理；列表为空时 Enter 仍是发送。
  - 选定写在项的 `onClick` 里，只替换光标所在的词。键盘 Enter 选定时它也会对高亮项调用 `click()`，鼠标和键盘走同一处。
  - 实现在 `packages/partners/ui/composer-tools.js` 的 `SuggestingInput`。
- 验证：`apps/client/conversation/draft-input.test.mjs` 派发组字事件，断言组字中的文字和上屏结果都留在输入框里。Home、Esc 的行为要在浏览器里试。

### KB-238：Radix 非模态菜单带退出动画时，关闭后马上再按触发器会打不开

- 现象：关掉一个菜单后立刻再点它的按钮，菜单一闪就关上；或者菜单开着，方向键却不起作用。
- 原因：`modal: false` 的菜单有退出动画时，Radix 要等动画结束才卸载内容，这段时间旧内容仍在监听 `pointerdown`。此时再按触发器，Radix 复用还没卸载的内容：触发器先设为打开，旧内容随即把同一次按下当成「点在外面」，又关掉。复用的内容不会重新接管焦点，`onOpenAutoFocus` 不触发。改成模态菜单也不行，同样不聚焦，还会让整页在动画期间点不动。
- 做法：非模态菜单关闭时不做退出动画，让它立即卸载（`[data-state="closed"] { animation: none }`）。这条规则的优先级要高于通用菜单的退出动画，优先级相同时后加载的样式会盖过它。`packages/app-content/ui/downloads.jsx` 和 `packages/app-content/ui/social-client.js` 目前有带退出动画的非模态菜单，出现上面的现象时先看这里。
- 验证：在真实浏览器里快速连续操作：打开、Esc、点空白、再打开；再用按钮关闭并立刻打开，用方向键确认焦点在菜单里。

### KB-301：页面里的临时模式要在捕获阶段处理 Esc，否则整个页面先被关掉

- 现象：在页面里的选择模式下按 Esc，模式退出了，整个页面也跟着关了。
- 原因：窗口自己有一个关闭页面的 Esc 监听，挂在 `window` 的冒泡阶段，而且先注册。页面也在冒泡阶段监听时，等到自己 `preventDefault`，窗口已经处理完了。
- 做法：
  - 「先退出模式」的监听挂在 `window` 的捕获阶段：`addEventListener('keydown', fn, true)`，处理后调用 `preventDefault`。窗口的监听会跳过 `defaultPrevented` 的事件，见 [main.jsx](../../../apps/client/main.jsx)。
  - 事件来自 `[role="dialog"]` 或 `[role="menu"]` 里面时不处理，交给弹窗和菜单自己关。
  - 现成的例子是 [downloads.jsx](../../../packages/app-content/ui/downloads.jsx) 的多选模式。
- 验证：有模式时按 Esc 只退出模式；没有模式时按 Esc 照常关闭页面。

### KB-332：在 Base UI Combobox 面板旁展开二级菜单

- 适用：`packages/partners/ui/composer-tools.js` 的 `ModelPicker` 这类 Combobox 面板。现在的面板没有二级菜单，以后要加时照这个做。Windows 未验证。
- 做法：把二级菜单渲染在 `Combobox.Positioner` 里，作为 `Combobox.Popup` 的兄弟节点，按行相对 Positioner 绝对定位。点击和键盘聚焦都不会关掉面板。
- 试过不行的：放进 Popup 会被 `overflow` 裁掉；嵌在带 `backdrop-filter` 的面板里，模糊会失效；另开一个 Portal，点它会被当成点到外面，面板随之关闭。
- 焦点：菜单项在 `pointerdown` 时阻止默认行为，焦点就留在搜索框，方向键继续在列表里移动。按 → 才把焦点移进菜单，← 或 Esc 回到搜索框并停止冒泡。

### KB-337：提示气泡会吃掉第一次 Esc

- 现象：指针停在面板的关闭按钮上时按 Esc，面板不关，要再按一次。是否出现取决于鼠标位置。
- 原因：Radix 只把 Esc 交给最上面的浮层，而 `Tooltip.Content` 会把自己登记为一层。
- 做法：提示统一用 `packages/ui/tip.mjs`，不直接用 Radix 的 `Tooltip.Content`。它只借 Radix 的触发和定位，收到 Esc 时自己消失，不拦截事件。
- 自动化测试还要注意：
  - 窗口不在前台时，Chromium 会丢弃 `sendInputEvent` 的按键。自检用 `Emulation.setFocusEmulationEnabled` 固定焦点，渲染进程重启后要重新设置。
  - 全新目录没有默认模型时发送按钮不可用，发送前先选模型，不要归因于焦点或选择器。
  - 没有消息的新对话不在 `tasks/list` 里。判断当前对话属于哪个项目要用它自己的 `projectId`，查列表会漏掉草稿对话。
- 验证：`node --test packages/ui/index.test.mjs`，以及打包应用的 `independent/desktop-test.mjs`。

### KB-338：淡出中的登录舞台仍算弹窗，焦点会丢在 `body`

- 现象：启动后焦点在 `body`，直接打字没反应；自检偶尔停在 `workspace-terminal`，终端有提示符却没有焦点。
- 原因：舞台淡出的 240 毫秒内仍是 `role=dialog`，还在拦截按键和焦点。输入框和终端只在自己就绪时聚焦一次，看到有弹窗就跳过，之后没人补上。延长等待时间没有用，焦点已经丢了。
- 做法：带退场动画的遮挡层从开始退场起就去掉弹窗角色并设为 `inert`（`packages/account/client.source.js`）。被它挡住的界面用 `apps/client/gate.mjs` 的 `useGateClear` 得知它已离开，再补聚焦或打开自己的弹窗。
- 不要在首次渲染时读「登录页是否离开」：登录页在首次渲染提交时才给 `<html>` 加上 `data-vora-gate`，同一次渲染里读会得到「已经离开」，动画就在登录页底下播完。初始值一律当作没离开，提交后再读。
- 排查：把 `vora-stage-out` 临时改成 3000 毫秒，偶发失败会变成必现。偶发的焦点问题先记录 `focusin`、`focusout` 和弹窗出现、离开的时间。
- 验证：打包应用自检的 `renderer-restart` 和 `workspace-terminal` 两项；`node --test apps/client/setup/setup.test.mjs`。

### KB-344：弹窗的自动聚焦：下层会抢回焦点，关闭后焦点回不到原处

- 适用：`packages/ui/index.jsx` 的 `Dialog`。
- 现象一：从弹窗里再打开的弹窗，焦点落在右上角的关闭按钮，而不是写了 `autoFocus` 的输入框。单独打开时正常。
- 原因一：内容挂载时下层弹窗的焦点限制还在生效，Chromium 里它在 `focusout` 时就把焦点抢回，新字段收不到 `focusin`；随后上层自己找第一个可聚焦元素，找到关闭按钮。jsdom 的事件顺序不同，用 `onFocus` 记录目标的修法单测通过、真实应用里无效。
- 做法一：字段用 `data-autofocus` 标记，由上层弹窗在 `onOpenAutoFocus` 里聚焦它。
- 现象二：由状态控制打开、没有 `trigger` 的弹窗，关闭后焦点落到 `body`。
- 原因二：在 `onOpenAutoFocus` 里记「原来的焦点」太晚，带 `autoFocus` 的字段挂载时已经拿走焦点。
- 做法二：在 `open` 变为真的那次渲染里记录 `document.activeElement`，此时内容还没挂载。
- 验证：`node --test packages/ui/index.test.mjs`。焦点类修复还要在打包应用里再看一次。

### KB-348：弹窗或菜单关闭后，打开它的按钮会自己冒出提示气泡

- 现象：点「新建项目」再按 Esc，指针已经移开，提示仍然弹出并一直停着。
- 原因：弹窗关闭时把焦点还给触发按钮，Radix 的 `Tooltip.Trigger` 把任何非指针按下带来的聚焦都当成键盘走到了控件上。
- 做法：触发控件的 `onFocus` 用 `packages/ui/moved.mjs` 的 `onlyMoved`：只有用户正按着 Tab、方向键、Home 或 End 移动时才放行，界面自己放上去的焦点一律不出提示。`packages/ui/tip.mjs` 和 `packages/app-content/ui/tip.js` 都用它，新写提示组件时也要用。
- 验证：`node --test packages/ui/index.test.mjs`；在真实应用里打开再关闭弹窗，指针放在别处，页面里没有 `[role=tooltip]`。

### KB-352：各侧页面同时挂载，共用控件不能写死 id

- 现象：画布首页用了新对话的「交给」选择器后，页面上同时有两个 `#crew`，按 id 找到的可能是藏起来的那个。
- 原因：外壳里切走的页面（画布页、对话页）仍然挂载，只是隐藏。
- 做法：会被两个页面复用的控件由调用方传 id，例如 `apps/client/canvas/Home.jsx` 传 `canvas-crew`，只在一处用的才写死。
- 另外：子控件通过回调报告的状态（如「没有可用模型」）不要放进它自己的 `key`，否则重新挂载又触发回调，来回循环。
- 验证：打开画布首页，`document.querySelectorAll('#crew, #canvas-crew')` 各只有一个。

### KB-354：伙伴晚到时输入框会被换掉，焦点跟着丢

- 现象：画布首页刚打开时输入框有焦点，伙伴读到后焦点回到 `BODY`；「做同款」填好的文字也没有选中。无头页面里伙伴立即返回，看不出来。
- 原因：`Composer` 在没有 `chatId` 时画普通 `<textarea>`，有了之后换成 `SuggestingInput`，旧元素连同焦点和选区一起被移除。
- 做法：聚焦和选中等伙伴到了再做。已经聚焦过的，在伙伴到达且焦点落在 `BODY` 时补一次，不抢用户移到别处的焦点。
- 验证：让 `partners/list` 延迟 1.5 秒，在「精选」点「做同款」，确认焦点在输入框并选中第一处可替换的文字。验证聚焦类行为都要让它晚一点返回。

### KB-380：把正在显示的元素移到别处，怎样不丢滚动位置

- 适用：`apps/client/conversation/Preview.jsx`，以及任何要把同一份内容在两个容器之间搬动的界面。
- 现象：会话从右侧移到小窗后回到了开头，草稿和焦点都还在。
- 原因：`moveBefore` 会保留滚动位置，但新容器还没有高度时内容全部放得下，浏览器把位置归零。小窗的尺寸是挂载后才算出来的。
- 做法：移动前新容器就要有接近最终的宽高，可以先不可见。不支持 `moveBefore` 时退回 `append`，只丢滚动位置。
- 弹出菜单不要挂在会话自己的元素里：会被小窗的 `overflow: hidden` 裁掉，焦点还会把小窗里的内容顶偏。预览的菜单和对话框挂在 `body` 下的 `.preview-layer`，它带 `task-page` 类，因为会话的样式变量声明在这个类上。
- 验证：在右侧把会话滚到中间再点「小窗打开」，位置不变；在小窗里打开模型菜单，菜单完整显示。

### KB-384：共用菜单放进自带应用的弹窗，要先看两边是不是同一套层级

- 适用：`packages/app-content/ui/`，以及任何自己声明层级令牌的页面。
- 现象：点弹窗里的菜单没有反应。菜单其实打开了，压在弹窗下面，看不见也点不到；单元测试和构建都通过。
- 原因：页面自己的弹窗层级写成 1000 多，共用菜单用的是 DESIGN.md §5.3 的 70。
- 做法：自带应用的层级令牌一律指到 `--vora-z-scrim`、`--vora-z-modal`、`--vora-z-float`，不写数字，也不为某一个菜单单独抬高。在弹窗里新放一个共用控件后，用构建出来的客户端真点一次。
- 验证：`packages/app-content/app-content.test.mjs` 的「the dialogs of content take the layers every App shares」。

### KB-417：点击浮层外可能先卸载控件，再触发失焦

- 现象：给 LoRA 强度输入 −3.2，直接点提示词，再打开浮层，仍是原来的 0.8。在 Windows Chrome 中实测。
- 原因：[共享浮层](../../../apps/client/canvas/board/generate/Popup.jsx)在外部按下指针时关闭，输入框随之卸载，可能收不到失焦事件，只靠失焦保存就丢了。
- 做法：[强度控件](../../../apps/client/win-aigc/LoraFields.jsx)把有效数字即时写进生成草稿，整理页的持久化仍按一次编辑提交。
- 验证：输入后直接点生成，不先按回车或主动移走焦点。

## 样式与动效

### KB-030：派生的颜色令牌要定义在主题变量实际生效的元素上

- 现象：浅色主题正常，切到暗色后某个表面仍是白色。检查样式时，规则里确实写了 `var(--…)`。
- 原因：自定义属性里的 `var()` 在声明它的元素上就已经算好，子元素继承的是结果，不是表达式。主题变量只在某个子容器上改了值，而派生令牌写在 `:root` 时，它用的仍是 `:root` 上的旧值或兜底值。
- 做法：
  - 现在主题属性和用户自选颜色都设在 `:root` 上，派生令牌也写在 `:root`，见 [index.css](../../../packages/design-tokens/index.css) 和 [palette.mjs](../../../apps/client/appearance/palette.mjs)。
  - 只在局部改 `--vora-ink` 这类基础令牌时，`--vora-hover` 等由它算出来的令牌不会跟着变，需要在同一个元素上重新声明。
  - 浮层会 Portal 到 `body`，读不到写在原来父元素上的局部变量。局部配色要传给每一个 Portal 的根，包括浮层里再打开的下拉。
- 也可以把浮层的类名一起列进声明令牌的选择器，或给 Portal 指定页面里的 `container`。
- 验证：浅色和暗色各看一遍页面、浮层和浮层里的下拉，比较计算后的颜色。

### KB-031：组件 reset 必须使用零权重选择器

- 现象：按钮、下拉、复选框已经写了 `border`，计算样式仍是 `border-width: 0px`。给单个组件再加边框颜色也没用。
- 原因：`.page button { border: 0 }` 的权重是 `(0,1,1)`，高于组件类 `.component` 的 `(0,1,0)`。写在后面也盖不过它，组件的声明会整批失效。
- 做法：在页面根类下重置元素样式时，用 `:where()` 把权重降到零，例如 `:where(.task-page) :where(button)`，见 [conversation.css](../../../apps/client/conversation/conversation.css)。最终外观由组件类决定。不要用 `!important`，也不要逐个提高组件的权重。
- 验证：看真实页面里组件的计算样式，不只看源码里有没有写。

### KB-074：画布初始化用布局尺寸，指针换算用屏幕矩形

- 现象：角色画布偶尔发虚，入场动画结束后也不恢复；角色边缘被齐齐切掉；点角色旁边的透明处，点不到下面的窗口。
- 原因：
  - 入场动画的 `scale(.99)` 会改变 `getBoundingClientRect()`，但不改布局尺寸，也不触发 `ResizeObserver`。用它初始化画布，偏小的分辨率会一直留着。
  - 用 CSS `inset` 缩小 canvas 来留空，画布边界就成了裁切线，`overflow: visible` 救不了。
  - 只在渲染器里忽略透明像素，浏览器仍按矩形拦下点击。
- 做法：
  - 初始化和重排用 `clientWidth` / `clientHeight`；只有把鼠标位置换算到画布时，才用当前的 `getBoundingClientRect()`。
  - 画布铺满容器，留白放进构图里。
  - 按当前帧的像素透明度判断是否点中角色，没点中就让窗口放行鼠标。
- 现在的写法：[figure.mjs](../../../packages/companion/figure.mjs) 的 `resize` 和 `contains`，[桌面伙伴页面](../../../apps/client/companion/page/main.jsx)的坐标换算，[桌面外壳](../../../apps/desktop/companion/index.mjs)的 `setIgnoreMouseEvents`。
- 验证：[companion.test.mjs](../../../packages/companion/companion.test.mjs) 覆盖「画布有尺寸之前不解码」；裁切和点击穿透要在实机上看。

### KB-108：Radix Select.Value 与 ItemText 不透传 className 与 style

- 现象：给 `Select.Value` 加了单行省略的类，文字照样换行。检查 DOM 时，节点上根本没有这个类。勾选标记和箭头紧贴文字也是同一个原因。
- 原因：`@radix-ui/react-select` 2.3.7 的 `SelectValue` 和 `SelectItemText` 会取出 `className`、`style` 后丢掉，只透传其余属性，也不报错。
- 做法：
  - 布局类放在包住 Value、ItemText 的外层 `span` 上，见 [packages/partners/ui/controls.js](../../../packages/partners/ui/controls.js) 和 [apps/client/preferences/controls.js](../../../apps/client/preferences/controls.js)。
  - 按钮要给文字、内边距、箭头和边框一起留出宽度，长文字单行省略，菜单里保留全文。
  - 升级 Radix 后重新看一遍这两个组件的源码。
- 验证：在真实页面里看最长的选项。jsdom 没有布局，查不出换行。

### KB-151：毛玻璃和滤镜会改变里面固定定位元素的参照，弹窗会被压扁或盖住

- 现象：给侧栏加上 `backdrop-filter` 后，侧栏里打开的 `position: fixed` 弹窗被压进侧栏的宽度。改用 `isolation: isolate` 后宽度对了，弹窗又被主栏盖住。
- 原因：
  - `backdrop-filter`、`filter`、`transform` 会让元素成为固定定位后代的包含块，弹窗就按这个元素定位，不再按窗口定位。
  - `isolation`、`opacity`、带定位的 `z-index` 会建立层叠上下文，里面的 `z-index` 再大也出不去。
- 做法：
  - 弹窗、菜单一律 Portal 到 `body`，不要留在带玻璃的容器里。
  - 容器里确实有不能移走的固定定位元素时，把毛玻璃放到它的 `::before` 上，写 `z-index: -1`，容器自己不写上面这些属性。
  - `z-index: -1` 的底层要有正确的层叠上下文接住。壁纸就是这样画的，`body` 上的 `isolation: isolate` 不能删，见 [appearance.css](../../../apps/client/appearance/appearance.css) 和 [index.css](../../../packages/design-tokens/index.css)。
- 验证：在真实页面里打开弹窗，确认它按窗口居中，并盖在主栏上面。jsdom 查不出来。

### KB-157：换到另一块屏幕后画布会糊，`ResizeObserver` 发现不了

- 现象：窗口从普通屏拖到高分屏后，画布里的图变糊，重新打开才恢复。
- 原因：画布的像素尺寸是「CSS 尺寸 × `devicePixelRatio`」。换屏时只有 `devicePixelRatio` 变了，CSS 尺寸没变，`ResizeObserver` 不会触发，画布还留着旧的像素尺寸。
- 做法：
  - 除了 `ResizeObserver`，还要在密度变化时重算。桌面伙伴的两种写法可以照用：[figure.mjs](../../../packages/companion/figure.mjs) 另外监听窗口的 `resize`，[smooth.mjs](../../../packages/companion/smooth.mjs) 每帧比较上次用的密度。
  - 也可以监听 `resolution` 媒体查询，但每次触发后要按新密度重新订阅。
  - 有离屏缓冲或后期效果时，它们的尺寸要一起改。
- 验证：换屏后读画布的 `width`，应等于 CSS 宽度乘以新的 `devicePixelRatio`。

### KB-160：卡片可能是半透明的，不能用卡片色盖出「挖空」

- 现象：设置壁纸后，进度环中心、时间线圆点的描边露出一块颜色不对的底，或透出底下的图形。
- 原因：有壁纸时，卡片和控件的底色会按「背景不透明度」变成半透明，见 [index.css](../../../packages/design-tokens/index.css)。用卡片色画一层盖住下面的图形，只在卡片是实色时才看不出来。
- 做法：
  - 要挖空就真的挖空：SVG 用 `fill-rule="evenodd"`，CSS 用 `mask`，或者直接留出间隙。例子见 [StateGlyph.mjs](../../../apps/client/product/StateGlyph.mjs)。
  - 深色提示上的文字不用卡片色，用 `--vora-on-primary` 这类专门配对的颜色。
  - 新的卡片和内嵌区也要读会随壁纸变化的令牌，否则在壁纸上会成为一块实色。
  - 弹窗和菜单用浮层自己的玻璃令牌，不继承页面里的半透明卡片色。
- 验证：设置壁纸，把背景不透明度调到最低，浅色和暗色各看一遍。

### KB-187：Radix `Select.Icon` 不加 `asChild` 会给箭头套一层行盒，箭头偏离中心

- 现象：同一屏的几个下拉，有的箭头居中，有的偏高约 2 像素。
- 原因：`Select.Icon` 默认渲染 `<span>`。它在 flex 触发器里变成块级，高度取行高（12px 字号约 18.5px），里面的 svg 仍按内联元素落在基线上，比 28px 触发器的中心高约 2.25px。直接把样式类挂在 svg 上的触发器没有这个偏差。
- 做法：`Select.Icon` 一律加 `asChild`，样式类直接挂在箭头 svg 上，`[data-state="open"]` 的旋转也写在它上面。现有写法见 `packages/ui/index.jsx` 和 `packages/partners/ui/controls.js`。设置行里右对齐的下拉用统一宽度、箭头靠右，否则切换选项时触发器会跳宽。
- 验证：jsdom 没有布局，要在浏览器里用 `getBoundingClientRect` 比较箭头和触发器的中心，差值应为 0。

### KB-197：展开收起的过渡不能依赖 `requestAnimationFrame` 和 `clip-path: none`

- 现象：窗口在后台时展开一段内容，它一直停在透明的关闭态；或者展开时裁切没有过渡，直接跳变。
- 原因：
  - 页面隐藏或在后台时，`requestAnimationFrame` 会暂停。用两层 rAF 等浏览器先画出关闭态，展开就永远不会发生。
  - `clip-path: none` 和 `inset(0 0 100% 0)` 之间不能插值。
- 做法：
  - 挂载后在 `useLayoutEffect` 里读一次 `getComputedStyle(el).opacity`，强制计算关闭态的样式，再在同一次提交里切到展开态，不等帧回调。
  - 展开态显式写 `clip-path: inset(0 0 0 0)`。
  - 可拖动翻页的图集把上一张、当前、下一张并排放在一条轨道上，拖动只移动轨道；只渲染当前一张时，拖动让出的一侧是黑的，预加载也解决不了。
  - 图片放在打开全屏的 `<button>` 里时，加载失败的「重试」要做成它的同级元素，按钮不能嵌套。
- 验证：在浏览器里用 `getAnimations()` 看 opacity 和 clip-path 是否都在过渡。现有实现在 `packages/app-content/ui/social-client.js` 和 `packages/app-content/ui/social-styles.js`。

### KB-215：「贴底」判断不能读浏览器滚动锚定引起的 scroll 事件

- 现象：聊天停在底部时把窗口变窄，最后一条被输入区挡住，要手动滚动；加了 `ResizeObserver` 自动贴底后仍偶尔失效。
- 原因：宽度变窄，正文重排变高，浏览器的滚动锚定（`overflow-anchor: auto`）为保持位置改了 `scrollTop`，并派发一次 scroll 事件。`onScroll` 按离底部的距离重算「是否贴底」，把这次不是用户做的滚动当成用户离开了底部，之后就不再贴底。
- 做法：自己管理滚动位置的容器（贴底的聊天、加载更早内容时手动保持位置的列表）写 `overflow-anchor: none`，只让用户的滚动改变贴底状态；内容或容器尺寸变化时，由 `ResizeObserver` 在贴底状态下补一次置底。现有写法见 `apps/client/task.css`、`apps/client/talk/talk.css` 和 `apps/client/Task.jsx`。
- 验证：jsdom 没有布局，只能在浏览器里看。停在底部时来回改变窗口宽度，离底部应为 0；先滚到上面再改，位置不应被拉回底部。

### KB-295：写了 `scrollbar-width: thin` 或 `scrollbar-color`，全局滚动条样式就管不到它

- 现象：同一个窗口里，有的滚动条细而淡，有的是系统默认的样子。改 `::-webkit-scrollbar` 对后者不起作用。
- 原因：Chromium 121 起，元素的 `scrollbar-width` 或 `scrollbar-color` 只要不是 `auto`，就改用标准属性绘制，忽略这个元素的 `::-webkit-scrollbar*` 样式。
- 做法：
  - 滚动条只由 [design-tokens](../../../packages/design-tokens/index.css) 里的 `::-webkit-scrollbar` 规则决定，其他样式不写 `scrollbar-width: thin` 和 `scrollbar-color`。
  - 要藏起滚动条，写 `scrollbar-width: none`，这个不受影响。
  - 某一处滚动条看着和别处不同时，先查这两个属性。

### KB-303：用 SVG 虚线做跑动的光，偏移要带长度单位，图案长度要正好一圈

- 现象：光停在一小段不动。能动以后，又会在起点附近缩没再整段冒出，叠在一起的几层光越跑越错开。
- 原因和做法：
  - 不动：关键帧写 `stroke-dashoffset: calc(var(--a) - var(--b))`，变量是没有单位的数字，Chromium 不在两端之间插值，动画直接跳到终点。写成 `calc((var(--a) - var(--b)) * 1px)` 才会连续变化。直接写死数字（如 `100` 到 `0`）没有这个问题。
  - 断圈：`stroke-dasharray` 的虚线加间隔，必须正好等于动画走过的长度。间隔写成「周长减虚线长」，不要写成周长。
  - 错层：关键帧只写 `to` 时，各层从不同的起点走向同一个终点，速度就不同。`from` 和 `to` 都要写，各层自己的位移放进图案或变量里。
  - 最省事的办法是给路径设 `pathLength={100}`，所有数字按百分比写。画布连线的光就是这样做的，见 [board.css](../../../apps/client/canvas/board/board.css) 的 `board-run` 和 [edges.jsx](../../../apps/client/canvas/board/edges.jsx)：每层图案加起来都是 100，偏移从 100 到 0。
- 验证：动画进行到一半时读 `stroke-dashoffset` 的计算值，应该是中间值，不是终点值。

### KB-304：列表里每项都带 `backdrop-filter`，整个窗口会按块丢画面、频闪

- 现象：铺着壁纸的列表页里，卡片、顶栏和导航大片消失又出现，有时整屏变黑，持续闪烁。切换布局时更容易触发。
- 原因：每个带 `backdrop-filter` 的元素都是一个独立的合成层，要读回下面的壁纸，`opacity: 0` 时也一样。几十个叠在整窗壁纸上，GPU 合成撑不住。
- 做法：
  - 毛玻璃只用在同时只出现一两个的浮层上，例如菜单、提示条、预览里的控制条。
  - 每张卡片、每行都会重复的角标和按钮，用半透明底色，不加 `backdrop-filter`。内容运营用的是 `--org-media-overlay`，见 [download-styles.js](../../../packages/app-content/ui/download-styles.js)。
- 验证：
  - 数一数页面里计算样式 `backdropFilter` 不是 `none` 的元素。
  - 用一条样式把可疑的规则关掉，连续截图对照；关掉就稳定、恢复就复现，才算找到原因。
  - 要在卡片多、开了较久的窗口里试：39 张卡片时能复现，刚启动、只有 20 张时没有复现。

### KB-329：核对界面取值和截图时容易看错的几处

- 玻璃弹层在入场动画期间 `backdrop-filter` 不生效，截图要等动画结束（约 1.5 秒），否则会误判为背后文字透出。动画结束后仍不模糊，见 KB-356。
- 隐藏的 Electron 测试窗口会节流，关掉弹窗后可能停在动画帧。测试窗口调用 `webContents.setBackgroundThrottling(false)`，等弹窗卸载后再 `capturePage`。只用于测试。
- 核对配色令牌时，除了浅色和深色，还要看一套自定义前景和背景，只看默认主题发现不了自定义弱文字丢失。空会话的推荐项会随机变，比较时只排除那一块。
- `packages/ui` 的按钮提示、`Menu` 和 `Dialog` 的提示只在 `UIProvider` 内启用。单元测试直接渲染组件时没有它，无条件包 `Tooltip` 会抛错。
- `Dialog` 有 `footer` 时默认不画右上角关闭按钮，底部没有取消类按钮的弹窗要显式传 `closeButton`。
- 随打字出现的建议用 `packages/partners/ui/composer-tools.js` 的 `composerAnchor()` 锚到输入框上沿；工具栏按钮的菜单锚在各自按钮上。两者混用时，菜单和按钮之间会隔着整块输入区。

### KB-333：菜单滑块、关闭动效和主面板分栏过渡的几个限制

- 悬停滑块只有 `packages/ui/menu-highlight.mjs` 一份。新增成列菜单时给行加 `data-menu-row`、容器里放 `.pc-glide` 或 `.vora-highlight`，行自己不用 `:hover` 换底色。行高不一或行间没有间距时，滑动会发涩。
- 展开行（悬停才显示说明）的高度不要加过渡：滑块在同一帧量行高，有过渡就量到中间值。
- Base UI 的弹层关闭时先加 `data-closed`，等 CSS 动画播完再卸载。Radix Select 关闭时立即卸载，收回动效播不出来。
- `grid-template-columns` 只有列数相同、对应列都是长度时才会插值，`minmax(0,1fr)` 和长度之间只会瞬间切换。主面板（`apps/client/shell.css` 的 `.app-stage`）因此始终三列，第一列只写长度。拖分隔条时加 `data-resizing` 关掉过渡，否则宽度追着指针走。
- 元素从 `hidden` 变回显示时 CSS 动画会重播，在显示中的元素上换 `animation-name` 也会重播。新标签页的入场标记要留到切走为止，不在动画结束时摘掉。
- macOS 的折叠按钮是外壳的直接子元素，位置由 `--nav-button-end` 决定。放在导航栏里时，窄栏居中会把它整体左移，压到红绿灯上。

### KB-356：入场动画写了 `both`，里面的菜单就模糊不到背后的页面

- 适用：Chromium，任何带 `backdrop-filter` 的浮层挂在做过透明度入场动画的容器里。
- 现象：对话页的模型、权限等菜单只变暗不模糊，背后的文字清楚地叠在下面；`getComputedStyle` 读到的 `backdrop-filter` 完全正常。挂在 `body` 下的菜单没有这个问题。
- 原因：容器的入场动画用了 `animation-fill-mode: both`，播完仍在生效，浏览器一直把它单独合成，`backdrop-filter` 只能取到容器以内的内容。
- 做法：容器的入场动画不写 `both` 或 `forwards`，关键帧只写 `from`，结束后落回元素自己的样式。只写 `from` 还避免另一个问题：公共的 `vora-fade`（`packages/ui/controls.css`）曾写 `to { opacity: 1 }`，用在本身半透明的元素上会先冲到全亮再跳回，看起来闪一下。
- 验证：打开长对话里的模型菜单，菜单空白处看不到背后的字。

### KB-360：按状态取文案时，只能给当前状态生成

- 适用：设置和引导里的引擎各行（`apps/client/setup/engines.mjs` 的 `rowOf`、`apps/client/models/EngineRows.jsx`）。
- 现象：有一个引擎还没安装时，打开模型设置整页崩溃，报 `Cannot read properties of undefined`。
- 原因：文案写成「状态 → 文字」的对象，每次渲染会把所有状态的文字都算一遍，而 Host 只返回当前状态才有的字段。只用「已连接」的数据测页面时发现不了。
- 做法：对象里放函数，只调用当前状态那一个。新增状态或字段时，用只带该状态字段的数据测一遍每一行。
- 验证：`node --test apps/client/setup/setup.test.mjs apps/client/models/rows.test.mjs`。

### KB-378：`text-box: trim-both` 只能用在单独一段文字上

- 适用：聊天气泡和任何会显示 Markdown 的容器。
- 现象：第一段一换行，第二段就叠在它的末行上。只有一段的消息看不出来，用假数据测容易漏掉。
- 原因：`trim-both` 裁掉段落首行上方和末行下方的行距，`margin: 0` 又去掉了段间距，相邻两段之间没有空隙。
- 做法：多段文字只裁第一段的上边和最后一段的下边，段间距保留。
- 验证：界面验收的数据里要有「两行的段落 + 一段 + 列表」的长消息。

### KB-422：进群空白数秒是入场动效把历史当成新消息

- 现象：进入有 64 条消息的群，标题和输入框立刻出现，消息区要空白约 5.9 秒，数据其实 0.1 秒内就到了。
- 原因：群聊页先画出空列表再放进历史，[消息动效](../../../apps/client/talk/motion.mjs)把它们全当成新消息，每条递增延迟 90 毫秒，等待时透明。私聊在后台服务断线重连后，补回来的消息同样会排队。
- 做法：由 `ready` 说明对话是否已经读好。读取带来的消息直接显示，之后来的才有动效，错开的总时长封顶 450 毫秒。
- 排查：只看元素在不在页面里会误判为不慢，要看最后一条的 `opacity` 和 `getAnimations()` 的延迟。
- 验证：`node --test apps/client/talk/motion.test.mjs apps/client/talk/talk.test.mjs`。

### KB-425：新手引导的页面帧和伙伴重绘需要分别测量

- 适用：[开屏引导](../../../apps/client/setup/Warm.jsx)的流畅度测量，在 Windows 的 Chromium 和 NVIDIA D3D11 上做过；macOS 的图形后端需另测。
- 现象：页面的 `requestAnimationFrame` 仍在运行时，伙伴也可能因为预绘主动暂停，只看其中一个会得出错误结论。
- 做法：
  - 关闭着色器磁盘缓存，按同样的节奏从欢迎页走到全屏导览。
  - 同时记录帧回调和播放器 `drawArrays` 的间隔，并与预绘开始、结束和实际点击时间对齐。
  - 单独预绘引擎圆环的径向和锥形渐变，能拆开首次绘制时叠加的长帧。
  - 计量图集时按 `texStorage2D` 分配和 `deleteTexture` 释放统计 RGBA8 字节数，这项数据不包含解码缓冲、窗口和驱动开销。

### KB-429：SVG 分组上的 `clip-path` 百分比按图形外框算

- 现象：[用量曲线](../../../apps/client/developer/ActivityRibbon.jsx)只画到当前钟点后，黑色部分停在光标左边很远的地方。
- 原因：`inset()` 的百分比默认按 `<g>` 里图形的外框计算，曲线变短，外框也跟着变窄。
- 做法：写成 `inset(…) view-box`，按整个画布计算，和用容器宽度定位的光标对齐。

### KB-431：发送消息时气泡变形、旧消息停一下再跳

- 适用：Electron 44.7（Chromium 152），缩放不是 100% 的屏幕，Retina 屏最明显；以及所有在页面忙碌时播放的动画。
- 现象：伙伴聊天里发出的气泡起飞时像一条方角长条，左边缘只收拢一半，动画结束的那一帧突然变窄、变成圆角；旧消息先停约 0.1 秒，再整段跳上去。「正在输入」长成正文时右侧也是直角。
- 原因：
  - 合成线程播放 `clip-path` 动画时没有乘屏幕缩放，2 倍屏上裁剪距离和圆角都只有一半。静止的 `clip-path` 没有这个问题，读计算样式也看不出来。
  - 带 `composite: 'add'` 的动画不能交给合成线程，页面一忙就停住，和同时播放的其他动画对不上。
  - 每收发一条消息，所有历史消息的 Markdown 都重新解析一遍，80 条消息时每次占用主线程 50～95 毫秒，发送后连着三次。
- 做法：
  - [main.mjs](../../../apps/desktop/main.mjs) 关掉 `CompositeClipPathAnimation`，整个应用的裁剪动画都由页面自己画。升级 Electron 后先复查，修好了再去掉。
  - 页面正忙的时刻播放的动画只用 `translate`、`scale`、`opacity`。要露出或收拢一个圆角色块，用两层同样圆角的元素，外层裁切、内层平移。
  - 中途改变目标时，从元素此刻的 `translate` 出发新起一个动画，不用叠加；只动看得见的行，免得每一行都占一个图层。
  - [MarkdownText](../../../apps/client/conversation/Text.jsx) 按文字缓存结果，传给它的 `plugins` 要保持同一个引用。
- 排查：录屏后逐帧量左边缘，或在同版本 Electron 里用 `beginFrameSubscription` 取合成后的画面。jsdom 和计算样式都看不到这类问题。
- 验证：`node --test apps/client/talk/motion.test.mjs apps/client/conversation/text.test.mjs`；再用 2 倍屏逐帧看一次发送和回复。

## 画布

### KB-405：画布里的 `:has()` 会让拖动变慢，性能要用客户端的全部样式量

- 现象：500 个节点的画布，拖动时 p95 从 17 毫秒升到 40 毫秒以上，看全图拖动从约 55 帧降到约 43 帧。JavaScript 的耗时没有变化。
- 原因：用来在多选时隐藏端口的 `.react-flow:has(.board-shared) .react-flow__handle.board-port`。拖动的每一步都改动 `.react-flow` 里的元素，浏览器要重新判断这条规则，并重算所有端口的样式。
- 做法：由出现的组件在 `.board-frame` 上加 `data-sharing`，消失时去掉（`apps/client/canvas/board/edges.jsx`）。只去掉其他文件里带 `:hover` 的 `:has()` 没有效果，不必为此改它们。
- 测量：只打包画布自己样式的测试页发现不了，要用打包后的整份 `app.css` 来量。
- 定位：从 `app.css` 里分组删掉 `:has()` 规则，各量一次拖动，几次就能找到具体一条。

## 桌面外壳

### KB-330：工作区网页在切换标签后要保留状态

- 现象：隐藏 React 面板挡不住单独挂载的 `WebContentsView`，网页仍盖在上面。
- 做法：从窗口移除原生视图但保留引用，再挂回同一个视图，网页的脚本和 DOM 状态都在。关闭标签才调用 `webContents.close()`。切换时旧标签的隐藏请求可能晚到，只能移除它自己的视图。实现在 `apps/desktop/preview.mjs`。
- 验证：`apps/desktop/workspace-test.mjs`。先改写测试页的 DOM，再打开第二个网页、折叠并恢复工作区、回到第一个标签，看改写还在不在，最后关闭标签确认触发 `destroyed`。只核对网址发现不了网页被重载。

### KB-331：测试工作区终端时怎样断言目录和中断

- 目录：提示符可能自带目录名，键盘输入也会回显，直接搜目录名会误判通过。让子进程把一个前缀和实际工作目录拼起来输出，断言只会出现在运行结果里的连续文本。
- 中断：看到 `^C` 不代表前台程序已经退出。中断长命令后再运行一次计算，检查结果。
- 隔离目录不加载用户的 Shell 配置，由用户配置引起的启动警告要单独核对。
- 验证：`independent/workspace-visual.mjs` 查光标编辑、补全、Vim 进出和切换终端后未提交的输入；`apps/desktop/workspace-test.mjs` 走真实主窗口，查粘贴、目录和中断。

### KB-335：主窗口拒绝全部网页权限时，复制按钮也会失效

- 现象：点复制只提示失败，`clipboard-write` 的状态是 `denied`。
- 原因：Electron 把 `navigator.clipboard.writeText` 归入 `clipboard-sanitized-write` 权限，请求处理和检查处理都返回 `false` 时就被拒绝。
- 做法：`apps/desktop/permissions.mjs` 放行 `clipboard-sanitized-write`，麦克风只给主窗口自己的页面，其余保持拒绝。网页预览用另一个分区，全部拒绝。
- 排查：用调试协议检查复制时，窗口不在前台会报 `Document is not focused`，这不是权限问题。先查 `navigator.permissions.query`，不要为测试覆盖用户的剪贴板。

### KB-341：`Readable.toWeb` 的流被中途放弃时，会从事件回调抛出未捕获异常

- 适用：把 Node 流转成 Web 流、且读取方随时可能离开的代码（拖动视频进度、关窗口、中断请求）。Node 26.9.0 和 Electron 自带的 Node 24.21.0 都能复现，Windows 未验证。
- 现象：`TypeError [ERR_INVALID_STATE]: Invalid state: Controller is already closed`，栈里只有 `ReadableStreamDefaultController.enqueue` ← `onData` ← `flow` ← `resume_`，没有业务代码。Host 会因此以 1 退出，进行中的任务随之中断；桌面主进程则弹出错误框。
- 原因：读取时适配层调用 `resume()`，真正推数据排在下一个 tick。这之前流被销毁、Web 流被关闭而缓冲区还有数据时，仍会触发 `data`，适配层就往已关闭的流里写。
- 做法：媒体流用 `packages/client-api/web-stream.mjs` 的 `toWebStream`，取消 Web 流是释放来源的唯一途径。
- 例外：HTTP 响应经 `reader.cancel()` 或请求的中止信号结束时不会触发，因为 `ClientRequest` 先摘掉了 `data` 监听，所以 `packages/app-content/social-media.mjs` 保留 `Readable.toWeb`。给它加直接 `destroy()` 响应的代码之前，要先换掉转换方式。
- 复现：先读一块，等几毫秒让缓冲区重新填满，再发起一次读取并立即离开，每次都会触发。打开后立刻中断只会偶发。
- 验证：`scripts/check-win-aigc.mjs` 的「读取途中拖动进度或关闭窗口」，`node --test packages/runtime-adapter/index.test.mjs`。

### KB-366：请求过滤拦不住 WebRTC 和 DNS 预解析

- 适用：运行不可信网页的隔离视图（`apps/desktop/preview.mjs`、`apps/desktop/local-page.mjs`），Electron 44.7.0。
- 现象：`webRequest.onBeforeRequest` 已拒绝所有外网，页面仍能通过 TURN over TCP 连到外部服务器，`<link rel="dns-prefetch">` 仍会发出 DNS 查询。
- 原因：两者都不是普通网络请求。`disable_non_proxied_udp` 只限制 UDP；CSP 的 `webrtc 'block'` 在这个版本不起作用。
- 做法：`apps/desktop/main.mjs` 用 `blink-settings=dnsPrefetchingEnabled=false` 关掉预解析，用 `enable-features=ConnectionAllowlists` 加响应头 `Connection-Allowlist` 限制 WebRTC。
- 验证：升级 Electron 后，用一个本机 TCP 监听和 `session.netLog` 重新确认两处仍有效。
- 另外：主进程用 ES 模块时，顶层 `await app.whenReady()` 会一直等不到，要写成 `.then()`。

### KB-368：滚到顶带后面的按钮会让窗口拖不动

- 适用：窗口顶带（`apps/client/window.css`），Electron 44.7.0，macOS 实测，Windows 未实机验证。
- 现象：新对话里顶带能拖，长对话或带图片的对话里拖不动、双击也不放大。
- 原因：Electron 按 DOM 顺序叠加每个声明了 `app-region` 的元素的几何框，不管层级、`overflow` 裁切和滚动。全局的 `button { no-drag }` 让滚出视野的消息按钮和图片从顶带里挖走自己的框。
- 做法：只有页面第一个元素 `.window-band` 声明 `drag`，只有压在顶带上的控件声明 `no-drag`。横向滚动的标签行按可见外框整体扣除，里面的标签写 `initial`。盖住整窗的图片查看器由自己的顶栏提供拖拽。
- 排查：调试协议的合成事件绕过窗口层，测不出来。在测试副本的主进程里挂一个 N-API 模块，对窗口边框视图逐点调用 `hitTest:`：返回边框视图的点可拖，返回 `RenderWidgetHostViewCocoa` 的点归页面。再与 `elementFromPoint` 对照，能同时找出拖不动的空白和点不到的按钮。
- 真人点击时页面收不到 `pointerdown`、窗口却触发 `move`，就是点在了拖动区里。遍历计算样式里的 `app-region`，找排在后面的 `drag` 节点。
- `app-region` 不看 `pointer-events`，透明的整窗图层也会挖掉拖动区。要取消声明只能写 `initial`，写 `none` 会被算成 `no-drag`。
- 验证：`node --test independent/client.test.mjs` 断言构建后的样式里只有这两处 `drag`，且 `.window-band` 是页面第一个元素。

### KB-393：在应用窗口里显示第三方登录页要注意的几件事

- 适用：`apps/desktop/sites.mjs`，以及以后任何把第三方官方页面嵌进应用窗口的登录。
- 加载被打断：抖音首次访问先返回一个会自己刷新的过渡页，正在执行的脚本永远不会返回，`loadURL` 会报 `ERR_ABORTED`（-3）。等待时同时监听跳转和进程退出，-3 不当作失败，以 `dom-ready` 算打开。
- 二维码空白：窗口被完全挡住时 Chromium 会节流并停止绘制，创建页面时要关掉 `backgroundThrottling`。隐藏的页面也要给一个正常的尺寸，否则读不到渲染结果。
- 裁切：登录面板按桌面宽度排版，窄于约 1100 时横向溢出，要按「舞台宽度 / 1100」缩放，最大 1。
- 登录成功看页面自己的登录状态，不看登录面板有没有消失。平台可能已经不认页面记着的登录，这时清掉分区再打开一次。
- 抖音登录后会反复请求 `openExternal`，权限请求和检查都要直接拒绝，否则会弹系统提示。
- 原生页面永远盖在网页上面，要显示弹窗或切换页面时先把它隐藏，不要指望层级。
- 验证：`node --test apps/desktop/sites.test.mjs packages/app-content/social-library.test.mjs`。Windows 未验证。

### KB-399：Windows 上的桌面伙伴要检查原生置顶状态

- 现象：Windows 11 x64、Electron 44.7.0 上，透明窗口设置 `setAlwaysOnTop(true, 'floating')` 后没有 `WS_EX_TOPMOST`，改为 `pop-up-menu` 才有，切回 `floating` 又消失。只验证调用参数不能确认窗口是否真的置顶。
- 做法：[桌面伙伴窗口](../../../apps/desktop/companion/clear-window.mjs)与菜单在 Windows 上都用 `pop-up-menu`，每次展开菜单时调用 `moveTop()`。macOS 保留伙伴 `floating`、菜单 `pop-up-menu` 两级。
- 验证：`node --test apps/desktop/companion/companion.test.mjs`；再在 Windows 打包版检查伙伴窗口的扩展样式，切到普通窗口后复核遮挡顺序，反复打开菜单确认它仍在伙伴上方。

### KB-403：Electron 44 的主进程剪贴板是异步的，旧写法不报错也不生效

- 现象：主进程里 `clipboard.readText() === words` 永远不成立，`clipboard.write({ text, image })` 不再可用，单元测试看不出来。
- 原因：Electron 44.7 的 `clipboard` 只有 `clear`、`has`、`read`、`readText`、`write`、`writeText`，照 W3C 的写法返回 Promise；`readHTML`、`readImage`、`availableFormats` 都没有了。
- 做法：读取都加 `await`。写入图片用 `electron` 导出的 `ClipboardItem`，`image/png` 的值是 `Blob`，文字和图片放在同一个 `ClipboardItem` 里一次写入（`apps/desktop/main.mjs`）。
- 在真实应用里测剪贴板会覆盖用户正在复制的内容：先用 `read()` 看类型，只有纯文本时才动，测完写回去。

## 更新与打包

### KB-282：Host 里用 fetch 下载大文件会让 Host 崩溃

- 现象：在 Host 里下载几十 MB 的文件，整个 Host 以 `fatal uncaught exception: AssertionError ... assert(!this.paused)` 退出，栈在 `Parser.finish` 和 `Socket.onHttpSocketEnd`。在 Electron 44、Node 24.21.0、内置 undici 7.29.1 上出现过。
- 原因：写盘跟不上时，`fetch` 的响应体会暂停解析。这时服务器关闭连接（`Connection: close`），就触发 undici 的内部断言。异常抛在 socket 事件里，任何 `try/catch` 都接不住。单独用同一个 Node 运行、或者只是慢慢读，都没有复现；Host 启动期间事件循环被占住时才出现。
- 做法：
  - Host 里下载大文件用 `node:http(s)` 的流加 `stream.pipeline`，自己处理重定向和空闲超时。
  - 不用另写，直接用 [uv.js](../../../packages/app-win-aigc/uv.js) 的 `httpGet`，它还支持断点续传和 Windows 系统代理。素材下载用 [social-media.mjs](../../../packages/app-content/social-media.mjs)。

### KB-300：自带的可执行文件不能放在 `app.asar` 里，许可证要按目标系统收集

- 现象：开发时能启动的本机程序，装成安装包后启动不了。或者安装包的第三方声明里少了几个依赖。
- 原因：
  - `child_process.spawn` 不能启动 asar 里的文件。
  - `go list -deps` 的结果随 `GOOS`、`GOARCH` 变化。例如 `golang.org/x/sys` 只在 Windows 构建里出现，在 macOS 上只跑一次会漏掉它。
- 做法：
  - 可执行文件放在 asar 外面。内容解析程序在安装包里位于 `Resources/apps/content/native`，路径由 [paths.mjs](../../../packages/app-content/paths.mjs) 解析；落在 asar 里时，它会换成 `app.asar.unpacked` 下的路径。
  - Go 程序在构建时编译，不提交。每个平台目录带一份 `manifest.json`，记录源码哈希和程序的 SHA-256，启动前核对，对不上就不启动。
  - macOS 签名会改变文件内容，签完要更新清单里的程序哈希，见 [package.mjs](../../../independent/package.mjs) 的 `stageContentNative`。
  - 许可证对每个目标各收集一次。找不到许可证文件就让构建失败，不生成不完整的声明，见 [build-parse.mjs](../../../packages/app-content/native/build-parse.mjs)。

### KB-322：整包更新的测试副本必须换 bundle ID，经 `open` 打开的新版本拿不到环境变量

- 现象：用测试副本走「重启更新」时，脚本等不到健康标记，60 秒后回退；或者换上的新版本读写了默认数据目录。
- 原因：替换脚本（`apps/desktop/mac-install.mjs`）用 `/usr/bin/open` 打开新版本。
  - 同一 bundle ID 的应用已在运行时，LaunchServices 只唤起那个进程，不打开刚换进来的。
  - 经 `open` 启动的进程不继承调用方的环境变量，`VORA_INDEPENDENT_HOME` 和 `VORA_AGENT_UPDATE_FEED_URL` 都会丢。
- 做法：
  - 测试副本改 `Info.plist` 的 `CFBundleIdentifier`，并同步改 `app.asar` 里 `independent/brand.mjs` 的 `PRODUCT_APP_ID`，否则 `prepareMacInstall` 核对不过。
  - 改过 `app.asar` 后，把 `Info.plist` 里 `ElectronAsarIntegrity` → `Resources/app.asar` → `hash` 换成新 asar 头部字符串（`@electron/asar` 的 `getRawHeader(path).headerString`）的 SHA-256，再 ad-hoc 重签整个应用，否则 Electron 启动时拒绝加载。
  - 直接执行 `Contents/MacOS/Vora Agent` 能带上环境变量，但副本不在「应用程序」文件夹里时，`macInstallBlocker` 判为 `not-in-applications`，只能走到手动下载。
  - 只验证替换和回退时用 `independent/tests/mac-swap-e2e.mjs`，它用 `open -n --env` 把数据目录传进去。

### KB-323：`packages/` 下每个目录都要有 `package.json`，加包后同步锁文件

- 现象：`npm run build:clients` 以 `ENOENT` 中止，后面的产物一个都不重建，已提交的产物和源码脱节。
- 原因：它的第一步 `scripts/build-context-modules.mjs` 逐个读取 `packages/<名>/package.json`，有一个目录缺这个文件就停。
- 做法：新增或重命名目录时写一个私有 `package.json`（`name: @vora/<名>`、`private: true`、`type: module`），再运行 `npm install --package-lock-only --ignore-scripts --offline`，让 `package-lock.json` 收录它。漏了这一步，锁文件会和工作区不一致。
- 验证：`git diff package-lock.json` 只多出新包的链接条目。

### KB-389：`package.mjs --dir` 不认 `--output`，会覆盖开发版

- 适用：想打一个单独的测试包，又不想动正在用的开发版时。
- 现象：执行 `node scripts/package.mjs mac-arm64 --dir --output <自己的目录>`，自己的目录是空的，`.build/independent/mac-arm64/unsigned-out/` 里的开发版却被换成了新代码。
- 原因：`--dir` 直接返回固定工作目录 `unsigned-out` 里的应用，`--output` 只决定正式安装包放在哪。`scripts/dev-mac.mjs` 启动的正是这个目录。
- 做法：测试包不要用 `--dir --output`。只看界面用 KB-376 的办法；要单独打包，就复制暂存目录，再让 electron-builder 输出到自己的目录。改动升了伙伴库版本时，先备份 `partners.db`，旧版应用读不了升级后的库。
- 验证：打包前后各看一次 `unsigned-out` 的修改时间，应该不变。

### KB-406：Windows 更新要验证父进程退出后安装程序确实运行

- 现象：Windows 11 x64 上用 Node.js 20 和 24 以 `detached: true` 启动隐藏的 Windows PowerShell，进程返回 0，命令却没有执行。关闭分离后能收到就绪信号，但父进程退出后没有完成写入。单看 `spawn` 成功或退出码会漏掉这两种失败。
- 做法：[更新助手](../../../independent/windows-update.cs)是独立的 Windows 图形子系统程序。用不同应用标识的两版 electron-builder NSIS 测试包验证过：旧进程退出后静默覆盖安装，新程序的版本号与目标一致，启动恢复能删除暂存目录。
- 验证：`node --test independent/verify-installer.test.mjs` 在 Windows 上实际运行助手。回归要覆盖接手后安装包被替换、安装程序返回非零和旧程序重新启动，见[Windows 打包与校验](../../../independent/README.md#windows-打包与校验)。

### KB-423：桌面首次启动的文件校验与首窗显示

- 现象：Windows 上把引擎复制到新目录后第一次启动，原先要等 Host 就绪、业务页加载完才显示窗口，约 46 秒。同一目录再启动只有约 0.6 秒。
- 原因：首次启动要校验引擎的全部文件。32 个异步校验任务在默认线程池里排队，排除开发文件、按目录批量读取文件类型后仍要约 25 秒。
- 做法：让 Windows Host 的文件系统线程池匹配任务并发数（`apps/host/supervisor.mjs` 设置 `UV_THREADPOOL_SIZE`），这段时间约 9 秒。
- 测量：冷启动要用新复制的目录，测量前不要遍历或读取副本，并单独记录首窗和业务页的时间，用[桌面自检](../../../independent/desktop-test.mjs)跑。Windows 的数据不能推算 macOS，macOS 见 KB-426。

### KB-426：macOS 首次打开要等系统扫描，预绘要放在启动外壳后面

- 首次打开慢：在 M5 Pro 上启动新复制的未签名应用，窗口要 4.2～4.5 秒才出现，日常约 0.34 秒。用 `ELECTRON_RUN_AS_NODE=1` 运行同一份程序、不加载任何应用代码，第一次也要 4.2 秒，第二次 0.03 秒，日志里对应 `syspolicyd` 和 `XprotectService` 的扫描。应用代码无法缩短全新安装的这段时间。
- 做法：扫描结果在应用包改名移动后仍有效，所以[应用内更新](../../../apps/desktop/mac-install.mjs)在替换前先运行一次新版本的空进程。签名并公证的安装包没有测过。
- 预绘的位置：清空 Metal 缓存后走完新手引导，把[预绘](../../../apps/client/setup/Warm.jsx)分散在各页时，超过 50 毫秒没有更新的时间合计约 2.7 秒，第一题出现后会停约 0.6 秒。全部移到启动外壳后面以后合计约 0.33 秒，代价是首次安装多等约 3.7 秒。剩下的停顿在选模式、接引擎和离开引导时，各约 0.1 秒。
- 测量：给测试包单独的 bundle ID，每次清空 `$(getconf DARWIN_USER_CACHE_DIR)/<bundle ID>`，新旧版本交替运行。Windows 未重测。

### KB-430：按提交号浅拉源码，拿不到两个版本之间的提交，也怕同时拉

- 现象：升级检查靠提交标题认安全修复，浅拉的仓库里提交记录不全，会误判。
- 原因：`git fetch --depth=1` 适合拿源码（DSH 约 50 MB、5 秒），但截断了父级，`git log 旧..新` 不准。用 `--shallow-exclude=<旧版本>` 也会漏：从 `dsh-v0.2.2-rc.5` 到 `dsh-v0.3.0-rc.3` 实有 5,166 条提交，只拿到 4,867 条，早于旧版本分出去的支线丢了。
- 做法：提交记录另放一个仓库，用 `--filter=tree:0` 只拉提交不拉文件，10 MB、2 秒，条数完整。两者不能合用一个仓库，截断标记对整个仓库生效。
- 同时拉取：两个进程同时往一个浅仓库拉，后完成的会报 `shallow file has changed since we read it`，中途还可能撞上 `.lock`，两种都要等一下重试。判断报错文字前设 `LC_ALL=C`，否则中文系统上是翻译过的。
- 验证：实现在 [engine-source.mjs](../../../independent/engine-source.mjs)。删掉 `.build/engine-source` 后运行 `node --test independent/upgrade/*.test.mjs`，几个测试文件会同时下载。

## Windows

### KB-310：Windows 上的目录校验、保存设置和 Codex 发现

- 现象：
  - 模块启动失败后没有注册接口，界面收到的却是 405，看不出真正的原因。
  - 启动 npm 装的 Codex 报 `spawn EINVAL`。
- 原因：
  - Windows 没有 `process.getuid`，对目录执行 `chmod(0700)` 后仍可能读回 `0666`，按权限位校验会失败。启动时抛错，后面的接口就没有注册，请求落到静态资源的处理上，所以是 405。
  - 对目录执行 `fsync`，Windows 返回 `EPERM`。
  - npm 装的 `codex.cmd` 是脚本，不经 shell 不能启动。
- 做法：
  - 收到 405 时，先查各模块有没有初始化成功，再查接口本身。
  - Windows 上不看权限位和用户编号，类型和链接检查照做。保存时同步临时文件再替换，不同步目录。
  - Codex 桌面版在 `%LOCALAPPDATA%\OpenAI\Codex\bin` 下可能同时有几个版本。忽略点号开头的暂存目录，取修改时间最新的 `codex.exe`；npm 装的，找它 `vendor` 目录里的 `codex.exe`。见 [discovery.js](../../../packages/partners/core/codex/discovery.js)。
  - 模型列表为空时，先分清是没有登录，还是接口没有注册。
- 验证：`node scripts/check-desktop-platform.mjs`。

### KB-312：Windows 顶栏要核对系统窗口按钮的实际位置，截图看不到它们

- 现象：页面截图里顶栏一切正常，实机上最右边的按钮却被系统的最小化、关闭按钮盖住。
- 原因：Windows 的窗口按钮由系统画在页面上面，Electron 的页面截图不包含它们。
- 做法：
  - 用 `navigator.windowControlsOverlay.getTitlebarAreaRect()` 取得可用区域，核对最右侧可点击控件没有超出。样式里的留白由 [shell.css](../../../apps/client/shell.css) 的 `--vora-win-caption` 统一给出，全屏时为 0。
  - 侧栏展开、侧栏收起、打开右栏三种布局都要核对，右侧留白由最右边的那一栏承担。
  - 侧栏的折叠按钮和其他内容在同一行时，不要隐藏整行，否则按钮也没了。

### KB-314：Windows 上的代理、解包、改名和目录链接

- 现象与原因：
  - 下载超时或极慢：`node:http(s)` 不读 `HTTPS_PROXY`，也不读 Windows 的系统代理。
  - Codex 一直停在「正在回复」，日志停在 `connecting to Responses WebSocket`：Codex 的登录和模型列表能走系统代理，对话用的 WebSocket 只认代理环境变量。
  - 解包报 `Cannot connect to D: resolve failed`：PATH 里先找到了 Git 自带的 GNU tar，它把盘符当成远程主机。
  - 脚本里调 npm 报 `spawnSync npm ENOENT`：Windows 上的 `npm` 是 `.cmd` 脚本。
  - 改名或删除偶尔报 `EPERM`、`EBUSY`、`EACCES`：文件被杀毒软件等短暂占用。
  - 建目录链接报 `EPERM`：没开开发者模式不能建普通软链接。
  - 跨盘移动报 `EXDEV`。
  - 文件哈希和 Git 里的对不上：默认的 `core.autocrlf=true` 把检出的文件换成了 CRLF。
- 做法：
  - 代理先看环境变量，再读注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings` 的 `ProxyEnable`、`ProxyServer`、`ProxyOverride`；HTTPS 走 `CONNECT` 隧道，建好后撤掉隧道的超时。本机地址不走代理。下载用 [uv.js](../../../packages/app-win-aigc/uv.js) 的 `httpGet`。
  - 启动 Codex 前，由 [proxy.js](../../../packages/partners/core/codex/proxy.js) 把系统代理写进环境变量，并在 `NO_PROXY` 里保留 `127.0.0.1,localhost,::1`，否则 Codex 连不上本机的伙伴工具。
  - 解包固定用 `%SystemRoot%\System32\tar.exe`。CI 的 Windows 打包步骤用默认的 PowerShell，不用 `shell: bash`。
  - 调 npm 时在 Windows 上加 `shell: true`，参数必须是固定的。
  - 改名和删除做次数有限的短重试，用 [rename.mjs](../../../apps/desktop/rename.mjs)。
  - 目录链接用绝对目标的 `junction`；用 `lstat` 判断存在，才能认出目标已经没了的链接。
  - 跨盘移动改成复制成功后再删除。
  - `git checkout` 加 `-c core.autocrlf=false`。比较路径前统一成正斜杠；按冒号切分路径时保留盘符。
  - 测试隔离用户目录时，`USERPROFILE` 和 `HOME` 都要设。
- 验证：`scripts/check-win-aigc.mjs` 覆盖代理解析和绕过规则，`scripts/check-desktop-platform.mjs` 覆盖 Codex 的代理和本机地址。

### KB-325：Windows 上的终端 Ctrl-C、旧数据迁移和无边框标题栏

- 终端 Ctrl-C 没反应：DSH `0.2.2-rc.5` 的 Windows 沙箱在 `CreateProcessAsUserW` 前调用 `SetConsoleCtrlHandler(NULL, TRUE)`，这个标志会被子进程继承，`cmd.exe`、`ping.exe`、`node.exe` 都会丢弃 ConPTY 发出的 `\x03`。`packages/runtime-adapter/terminal.mjs` 因此让用户自己的终端在 Windows 上以 `danger-full-access` 启动，Agent 的工具仍走原来的沙箱。
- 旧数据迁移报 `EBUSY`、`EPERM`，三个原因：
  1. Electron 一启动就独占锁住 `%APPDATA%\Vora Agent` 里的缓存和 `lockfile`。迁移必须早于 `requestSingleInstanceLock()` 和 `app.whenReady()`，由 `apps/desktop/main.mjs` 用 `ELECTRON_RUN_AS_NODE=1` 的子进程同步完成。
  2. Electron 44 新增顶层目录 `GPUPersistentCache`，要列入 `packages/migration/inventory.mjs` 的 `TRANSIENT_USERDATA_DIRS`。升级 Electron 后要再看有没有新目录。
  3. DSH 的附件带只读属性（`0o444`），`copyFileSync` 会保留它，之后删不掉。`packages/migration/lock.mjs` 的 `rmWithRetry` 先清掉只读再删。
- 标题栏：只按 macOS 设 `hiddenInset` 时，Windows 会露出白色原生标题栏和菜单栏。改用 `titleBarStyle: 'hidden'`、透明的 `titleBarOverlay`、`autoHideMenuBar` 和 `setMenuBarVisibility(false)`。不要用 `Menu.setApplicationMenu(null)`，那会丢掉菜单快捷键。右上角按钮由 `apps/client/shell.css` 的 `--vora-win-caption` 避让。
- 顶带加了右侧留白后，`.content-page` 必须是 `grid-template-columns: minmax(0, 1fr)`、`.content-band` 必须是 `min-width: 0`，否则网页预览区被撑出窗口，`apps/desktop/preview.mjs` 会以越界拒绝显示。
- 验证：在 Windows 上跑 `independent/desktop-test.mjs` 和 `packages/runtime-adapter/project-smoke.mjs`，看终端中断和网页预览两项。测试脚本要保留系统的 `PATH`、`PATHEXT`、`ComSpec`，替身目录放在最前面，写死 POSIX 路径会找不到 `git`。

### KB-363：Windows 上命令不存在，要等外壳退出后才从 `onerror` 报出来

- 适用：用 `cross-spawn` 启动程序的代码，包括 MCP 客户端的 `StdioClientTransport`（`apps/host/connectors/connection.mjs`）。
- 现象：连接一个没安装的本地程序，macOS 上原因是 `command-missing`，Windows 上是 `exited`，附带系统语言的「不是内部或外部命令」。
- 原因：`cross-spawn` 在 Windows 上找不到可执行文件时改由 `cmd.exe` 启动，外壳本身启动成功。外壳以 1 退出后才补发 `ENOENT`，这时 `connect` 只会因管道关闭而失败，`ENOENT` 只到达 `client.onerror`。
- 做法：判断启动失败的原因时，同时看 `connect` 抛出的错误和 `client.onerror` 收到的 `spawn` 错误。不解析 `cmd.exe` 的提示文字，它随系统语言变化。
- 验证：Windows 上运行 `node apps/host/connectors/smoke.mjs <runtime>`。

### KB-364：测试只在 Windows CI 上失败的两种写法

- 现象：路径断言里一边是 `C:\Users\RUNNER~1`，另一边是 `C:\Users\runneradmin`；或者用例全部通过，最后删除临时目录报 `EPERM`。
- 原因：GitHub 的 Windows 运行器，临时目录是 8.3 短路径。`realpathSync.native` 会展开成长路径，`realpathSync` 不会，而产品和 DSH 沙箱都用前者。Windows 也不允许删除仍被打开的 SQLite 数据库。
- 做法：期望值用 `realpathSync.native` 计算。测试打开的 `PartnerRegistry` 等数据库在删除目录前关闭，不靠重试或忽略错误，清理顺序见 KB-421。
- 验证：`node --test packages/runtime-adapter/index.test.mjs apps/desktop/remote/remote.test.mjs`。

### KB-414：窄窗口顶栏浮层的左右位置要看真实窗口边缘

- 适用：「本地 AI 创作」的[环境浮层](../../../apps/client/win-aigc/environment.css)和其他挂在顶栏按钮上的浮层，在 Windows Chrome 里实测。
- 现象：窗口 410 像素宽时，浮层的左半边被裁掉。所有元素的 `scrollWidth` 与 `clientWidth` 一致，只查滚动宽度发现不了。
- 原因：浮层按触发按钮右对齐，按钮右边还留着窗口控件的宽度，浮层即使比视口窄也会越界。
- 做法：窄屏时改为相对于整条顶栏定位。
- 分屏时不能共用一个宽度条件：窗口宽 1024 像素、左侧导航和右侧伙伴对话都展开时，创作页只有 396 像素。浮层需要按整条顶栏定位，状态按钮却仍放得下「正在下载」和百分比，共用条件会过早隐藏进度。
- 验证：窄窗口和打开伙伴对话两种情况下，分别打开浮层，看两侧实际位置、第一列是否可见，以及顶栏状态文字的可见宽度。

### KB-421：Windows 下测试清理顺序、文件链接与引擎启动

- 清理报 `EPERM`：`t.after` 的回调按登记顺序执行。先登记删除临时目录、再登记关闭 SQLite 时，删除那一刻 `partners.db` 仍被占用，重试删除也只会挡住后面的关闭。[测试工具](../../../packages/partners/core/groups/test-kit.mjs)在文件级 `after` 里删除目录，单个用例先释放句柄。
- 等待时序：连续让出事件循环二十次，仍可能早于下一项任务启动。[接续测试](../../../packages/partners/core/groups/work.test.mjs)以 `t.waitFor` 等待目标状态，并保留超时和状态断言。
- 文件链接：Windows 的 Node 没有 `O_NOFOLLOW`，直接与其他打开标志按位或会丢失这个限制。[伙伴文件读取](../../../packages/partners/core/partners/files.js)打开前用 `lstat` 拒绝末级链接，读取前比对打开句柄和原文件的设备号、文件编号。
- 目录联接保存绝对目标：[升级复制](../../../scripts/upgrade/prepare-fresh-data.mjs)先验证暂存区内的目标，再按发布目录创建联接。[回归检查](../../../scripts/check-fresh-data.mjs)验证发布后能读到副本中的文件，并拒绝外部目录和排除项。
- 启动引擎替身：把 Unix 脚本当成本地引擎启动，可能只看到首轮请求超时。[引擎测试工具](../../../scripts/program-stub.mjs)用固定版本 Node 在临时目录生成可执行程序。Pi 的 npm 安装用真实的 `node.exe` 加模拟入口，保留版本选择和参数检查。

### KB-427：Windows 桌面和任务栏图标同时偏小

- 原因一：macOS 图标在 1024 像素画布上放了 824 像素的白色底板，Windows 缩放时保留了两侧留白。换成铺满画布的 [Windows 原图](../../../brand/icon-windows.png)后，用 `PrivateExtractIcons` 从 EXE 提取图标，沿水平中线数透明度不低于 128 的像素，36 像素档的底板宽度从 30 增至 36，48 像素档从 38 增至 48。
- 窗口还会单独加载 `app.asar` 内的 `icon.png`，检查打包结果时要把这份文件与 Windows 原图逐字节比对。
- 原因二：换完图标后桌面已更新，`WM_GETICON` 和 `shell:AppsFolder` 也返回新图，任务栏仍是旧图（Windows 11，150% 缩放）。开始菜单快捷方式的 `IconLocation` 取 `Vora Agent.exe,0` 时白底宽 29 像素，改用 `Vora Agent.exe,-1` 按资源 ID 直接引用图标组后为 36 像素。改之前先确认该版 EXE 的图标组资源 ID 是 1。
- 原因三：electron-builder 26.17.0 的 NSIS 模板先运行 `addStartMenuLink`，再运行 `customInstall`。升级时 `keepShortcuts` 为真且快捷方式路径不变，前者会保留旧图标引用。用 `IShellLink::SetIconLocation` 原地更新，应用 ID 和启动参数都保留，实现在 `independent/windows-shortcut.nsh`。
- 验证：[安装回归测试](../../../independent/tests/windows-shortcut.nsi)覆盖新建和保留两条路径。验收要完全退出再从开始菜单启动，量任务栏上实际显示的白底宽度。

## 语音与形象

### KB-066：通话接通但没有声音，先查实际用的麦克风和音量

- 现象：通话已接通，`AudioContext` 是 running，音轨是 live，音频帧也一直在发，但对方听不到。查采样，全是零。系统里明明选了 USB 麦克风，浏览器用的却是内置麦克风。
- 原因：`getUserMedia` 不带 `deviceId` 时不一定跟随系统选中的设备；请求 `deviceId: 'default'` 仍可能落到同一个内置设备，所以它也不能证明「跟随系统」。
- 做法：
  - 「连接成功」「一直在发帧」「有声音能量」是三种不同的证据，前两个都不能说明用户被听到了。没声音时先看实际设备名和音量，再查网络和模型。
  - 用 `enumerateDevices` 列出设备让用户选，再用具体的 `deviceId` 打开。现在的入口是 [microphone.mjs](../../../apps/client/voice/microphone.mjs)：列表里去掉 `default` 和 `communications` 两个别名，选中的设备拔掉后回到系统默认。音量用 [meter.mjs](../../../apps/client/voice/meter.mjs) 读。
  - 云端生成语音比播放快，文字结束不等于声音播完，所以挂断前要给告别语留时间，见 [session.mjs](../../../apps/client/call/session.mjs) 的 `CALL_TIMINGS.farewell`。
  - 打开回声消除不等于没有回声，外放时模型会不会听到自己，要在实机上听。

### KB-093：语音模型会把一句话重复交办，按委托 ID 去重挡不住

- 现象：用户只说了一句话，伙伴收到两件措辞不同的任务；或者语音里答应了，伙伴却什么都没收到；人名、作品名写成了同音字。
- 原因：
  - 语音模型可能为同一句话生成多个委托，ID 和措辞都不同。按 ID 去重只能挡住同一个委托的重发，挡不住模型重复交办。这是在以前用的语音服务上看到的，换成 MOSS 后没有专门验证。
  - 口头说「等下」「挂了」，不等于真的发了委托或调用了工具。
  - 委托里的目标是模型写的，专有名词可能是按读音猜的。
- 做法：
  - 不要把 ID 去重当成「不会重复执行」的保证。现在 [session.mjs](../../../apps/client/call/session.mjs) 和 [voice-port.js](../../../packages/partners/core/engine/voice-port.js) 都只按委托 ID 认，同一件事换个 ID 再交办，伙伴会再收到一次。
  - 是否交办、是否挂断，以委托和工具调用为准，不看模型说了什么。同一次工具调用可能报两遍，按 `call_id` 去重。
  - 专有名词以用户的原始转写为准。交办前先把用户原话写进聊天，伙伴能对照。
  - 结果不确定时先查状态，不重放。
- 相关：KB-248、KB-255、KB-256。
- 验证：[session.test.mjs](../../../apps/client/call/session.test.mjs)、[check-voice-port.mjs](../../../scripts/check-voice-port.mjs)。

### KB-248：MOSS-Live 的补充和取消都是新委托，不能指望协议给出取消信号

- 现象：通话里用户说「再加一条要求」或「别查了」，应用收到的是一条新的委托，和上一条没有关联字段。
- 原因：前四条在 `moss-live-1.0`（客户端委托）上用真实服务核对过：
  - 模型先自己说一句承接语，再发 `session.delegation.created`。`session.commentary.append` 的进度和结果会被改写成口语说出，`session.thinking.append` 不播报。
  - 补充和口头取消都是再发一条委托，目标形如「补充要求：……」「停止任务：……」，没有出现过 `session.delegation.cancelled`。
  - 结果上限 2000 字符，超出返回 `content_too_long`，连接保持。
  - 打断后能接着说，前提是客户端按真实播放时长发 `playback.*` 回执。
  - `moss-live-1.1`（现用版本，多数只读过文档）：`response.create` 可以带 `instructions` 或 `speech` 主动开口，接通后的招呼就用它；文档里有 `session.delegation.cancelled` 和 `session.delegation.cancel`；`change_voice` 用公开音色库的 `id`。1.0 时音色列表返回的 `id` 传给它曾被拒绝，报 `tts_voice_reference_invalid`。
- 做法：
  - 每条委托当作一条独立的输入交给伙伴。要可靠的取消，就注册一个控制工具，现在是 `cancel_task`。是否委托由模型决定，不保证每次都触发。
  - 从 `vora-ui://app` 直接请求 MOSS 返回 403（实测），接通和挂断由桌面主进程转发（`apps/desktop/voice-relay.mjs`）。
  - 通话过程在 `apps/client/call/session.mjs`，规则在 `apps/host/voice/context.mjs`，现状与未验证项见[语音](../../voice/README.md)。
- 验证：`apps/client/call/session.test.mjs` 用假线路覆盖事件处理。真实服务的行为要用密钥打一通电话，看通话详情里的过程。

### KB-255：语音委托按「这一轮收下了哪些输入」结算，并且一律排队

- 现象：通话里交给伙伴的事，播报出来的结果对不上，或者两件事只说了一件的结论。
- 原因：
  - 引擎的事件可能比用户那一行的 `message` 事件先到。按「看到用户行之后的下一个 `turn-end`」配对，会错位。
  - MOSS 对补充要求和口头取消都会发一条新委托，两条之间没有关联字段，委托里也没有时限。
- 做法：
  - 收到 `turn-end` 时，从上次结算的 `seq` 起读时间线。这一段里出现的语音输入都属于这一轮，最后一条有文字的回复就是结果。见 [voice-port.js](../../../packages/partners/core/engine/voice-port.js)。
  - 委托一律排队，每件各占一轮。不要把新委托插进正在进行的一轮：两件不相干的事会并在一起，前一件的结论没人说。
  - 取消用单独的工具 `cancel_task`，以 `cancel` 为原因中止。通话结束和超时只是不再等待，伙伴继续做。
- 口头说停不算停，只有真的取消那一轮才停。能不能写入这类授权，不要做成让模型自己补的可选参数，它会漏填。参数错误作为工具结果退回让模型改，不当成断线。
- 引擎可能漏写 `turn-end`，等结果的一方不能一直等：已经空闲或换了轮次，就按没有结果收尾，不猜成完成，也不重放。通话侧最多等 10 分钟，见 `apps/host/voice/index.mjs` 的 `TASK_TIMINGS`。
- 验证：`scripts/check-voice-port.mjs` 覆盖第二件事排队并各自结算、排在打字那一轮后面的任务取自己的回复、取消时撤回或停止、通话结束后伙伴继续。

### KB-256：语音委托的取消要覆盖「还在路上」的任务，通话前缀要封顶

- 现象：
  - 通话里说了取消，伙伴还是把事做完并播报出来。
  - 取消一件事之后，排在后面的事不再开始，最后说「结果会留在聊天里」。
  - 只闲聊、不交任务的通话多了以后，下一条输入带的通话记录越来越长，实测 40 通后有 36 万字。
- 原因：
  - 引擎冷启动时，发送要等几秒。中止监听挂在这次等待之后，期间到达的取消已经触发过，监听永远不会响。
  - 取消复用了聊天里的「停止」，它会挂起整个队列。
  - 通话前缀没有上限。插话又是先写用户行、再读前缀，读到的永远是空，那段通话以后也不会再被读到。
- 做法：
  - 等待结束后先看 `signal.aborted`，已经中止就直接撤回，否则再挂监听。
  - 撤回单个任务用 `interrupt(…, { holdQueue: false })`，只停这一轮。
  - 前缀只取最近 20 段里放得进 6000 字的最新几句，每句最多 1000 字，并标上时间，见 [voice-call.js](../../../packages/partners/core/engine/voice-call.js)。任何写用户行的路径，都先读前缀再写。
- 验证：`scripts/check-voice-port.mjs` 覆盖途中取消、取消后排队的输入照常发出、插话带前缀，以及 30 通闲聊后的前缀长度。

### KB-394：在本机识别和合成语音时要注意的几件事

- 适用：`packages/speech`、`apps/host/voice/dictation.mjs`，以及以后任何从页面把二进制声音交给 Host 的功能。
- 二进制参数：页面送到 Host 的 `Uint8Array` 会变成 `Buffer`，它可能共用一大块内存，`slice()` 也不复制。要用 `new Uint8Array(value)` 复制一份再取 `.buffer`，否则会读到别的数据。
- 原生模块：`sherpa-onnx-node` 和用它的进程必须在 asar 外面，路径里的 `app.asar` 换成 `app.asar.unpacked`。各平台的原生包是可选依赖，跨平台打包要按 `package-lock.json` 的校验值单独取。
- 没有人说话的片段，SenseVoice 会输出 `그.` 之类的字，要过滤。
- 模型文件内容损坏时，sherpa-onnx 抛出 C++ 异常，整个进程以 SIGABRT 退出，JS 接不到错误。所以识别放在单独的进程里，文件要大小和 SHA-256 都对才改成正式名字。
- 不是流式的模型也能边说边出字：只重识别还没定下来的一段，段落太长时在安静处切开。
- speech.cpp 0.20.3 的 `speech worker <模型>` 用一行一个 JSON 收发，协议版本 4，输出 24 kHz。macOS arm64 可单独运行，Windows x64 要带上同包的 DLL，没有 Intel Mac 版。
- `sherpa-onnx-node` 标的是 Apache-2.0，预编译库却带有 GPL-3.0 的 espeak-ng：
  - 检查二进制时搜 `espeak-ng`，只搜 `espeak` 会误中 `OfflineSpeaker`。
  - 关闭 `SHERPA_ONNX_ENABLE_TTS` 后仍导出 Node 插件需要的符号，只替换 macOS 的 `libsherpa-onnx-c-api.dylib` 或 Windows 的 `sherpa-onnx-c-api.dll` 即可，实现在 `independent/speech-library.mjs`。
  - Visual Studio 多配置生成器要指定 `--config Release`，DLL 在 `bin/Release`，`lib/Release` 下是导入库。
- SenseVoice 自动判断语言时，很短的中文或英文可能被判成日语；指定中文能减少误判，但不保证只输出中文。`packages/speech/worker.mjs` 现在没有指定语言。
- 验证：`node --test independent/verify-installer.test.mjs` 检查缺库和含 espeak-ng 的情形，再按[打包与校验](../../../independent/README.md#windows-打包与校验)核验实物。麦克风权限和扬声器播放需另测。

## 内容运营与本地创作

### KB-317：Windows 本地创作：ComfyUI 和 Tela 的显存、轮询与文件

下面的数值来自 Windows 11、RTX 4060 Ti 16 GB、ComfyUI 0.48.0 和 Tela 0.5.21。代码在 `packages/app-win-aigc/core/win_aigc/`，帧数、进度和试跑的用法见 [README](../../../packages/app-win-aigc/README.md)。

**显存**

- ComfyUI 的 `POST /free` 不到 1 毫秒就返回 200，显存要 0.53～0.78 秒后才降下来。`/system_stats` 的 `vram_free` 还比 `nvidia-smi` 高 1.2～1.6 GiB。切换引擎前要轮询 `nvidia-smi`，读数连续稳定后再启动下一个。
- ComfyUI 做完后仍留着约 13～14 GiB 模型。只看剩余显存，会误拦同一引擎的下一个任务。Windows 上 `nvidia-smi` 的逐进程显存又是 `[N/A]`，查不出是谁占的。所以要记下上次的引擎、工作流和完成后的剩余显存：引擎和工作流相同、剩余没有大幅下降，就直接复用；否则先释放，再核对。
- 视频刚入库就释放显存，会短暂报 `engine_busy`：任务已写成成功，工作线程还没退出。能不能释放，以数据库里有没有运行中的任务为准。
- 强杀父进程时，Windows 默认留下子进程。Tela 要绑定带 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 的 Job Object，否则显存一直被占着。

**ComfyUI 接口**

- 先查 `/queue`，不在队列里再查 `/history/{id}`。反过来查，任务正好在两次请求之间完成时，会被误判为中断。历史为空时，隔 0.2 秒再查一次。
- `/object_info` 里的可选值有两种写法：旧的直接是数组，`UpscaleModelLoader.model_name` 这类是 `["COMBO", {"options": [...]}]`。只认数组，会把已安装的模型报成缺失。
- 进度的 `/ws?clientId=…` 对应提交时的 `client_id`，再按 `prompt_id` 区分任务。`value/max` 是当前节点的进度，只有一块的放大可能始终没有中间值。连接断开不影响结果，完成与否仍以 HTTP 查询为准。
- LoRA 的子目录名含反斜杠。读 `/view_metadata/loras` 时，把清单里的完整相对名放进 `filename` 参数。实测 71 个文件里只有 52 个能从元数据认出模型系列，其余没有信息或返回 404；不能靠目录名、文件名或作者猜是否兼容。
- 上传图片时传了 `type=temp`，`LoadImage.image` 要写成「文件名 + 空格 + `[temp]`」。试跑时把 `SaveImage` 换成 `PreviewImage`，并按原来的节点编号取结果，正式输出目录就不会多出图。

**Tela**

- 必须有 FFmpeg。缺少时 `tela doctor --json` 报 `ok=false`，渲染立即以退出码 1 结束。
- 默认会把生成命令写进 MP4 的 `comment` 标签，里面有模型和首帧的本机路径。要加 `--metadata none`。
- MiniMax-H3 的帧数必须是 `17k + 5`，24 帧/秒，Tela 会把给定的帧数向上对齐：97 帧得到 107 帧，121 帧得到 124 帧。短视频差得多，1 秒会变成 1.625 秒，所以由我们先取最接近的合法帧数。成片时长读文件，不用请求值。

**本地服务**

- 开了 keep-alive 后，没读完请求体就返回 400、401 或 413，剩下的字节会混进下一条请求，表现为 `501 Unsupported method`。有未读的请求体时，要关闭连接。
- 数据目录的独占锁用 `CreateFileW`，共享模式为 0。进程被强杀时系统会自动释放，不用清理锁文件。
- 去掉错误信息里的 Windows 路径时，正则要排除协议前缀，否则 `http://127.0.0.1` 里的 `p:/` 会被当成盘符。

- 验证：`packages/app-win-aigc/core/tests/` 的离线测试，主要是 `test_comfyui.py`、`test_gpu.py`、`test_tela.py`、`test_queue_recovery.py`、`test_http_api.py` 和 `test_server_lifecycle.py`。显存和真实出图要在 Windows 实机上试。

### KB-324：内置应用页面的媒体地址、源码检查和 jsdom 测试

- 媒体地址：页面的图片和视频走 `vora-ui://app/<前缀>/…`，桌面主进程拒绝带查询串的请求。开关要写进路径（本地 AI 创作用末尾的 `/deleted`），并在 `packages/client-api` 的路径正则里登记。新应用在 `apps/desktop/app-media.mjs` 的前缀表加一行，再用 `apps/host/media.mjs` 的 `createMediaStreams` 提供读取，不另写分块逻辑。
- 源码检查：`independent/client.mjs` 的 `checkSource` 按字面匹配，注释也算。注释里写了 `<select>`、`--dsw-` 或 `__ModuleLoader__`，页面构建同样被拒。
- 样式变量：客户端只有 `packages/design-tokens/index.css` 和 `apps/client/shell.css` 定义的 `--vora-*`。用了没定义又没有回退值的变量，圆角会变成 0，主按钮悬停时背景透明。jsdom 发现不了，要在真实构建里截图。`scripts/check-win-aigc-client.mjs` 会拒绝这类变量。
- 页面测试：打包时把 `react`、`react-dom` 设为 external，用测试进程自己的 `require` 执行，页面和测试才共用同一个 React 实例，`act` 才有效。`scripts/check-win-aigc-client.mjs` 用 `vm.compileFunction` 在已注入 jsdom 的环境里执行。

### KB-413：Tela 的媒体库不能替代 FFmpeg 命令行程序

- 现象：Tela 的 `doctor` 返回了 JSON，却以非零退出。
- 原因：[Tela 0.6.3 的 Windows x64 发布包](https://github.com/sfumato-ai/tela/releases/tag/v0.6.3)只含 `avcodec-59.dll` 等动态库，没有 `ffmpeg.exe` 与 `ffprobe.exe`，而 [doctor](https://github.com/sfumato-ai/tela/blob/v0.6.3/native/apps/tela/doctor.h) 要另外调用这两个程序检测版本。未安装视频模型时，即使能返回 JSON，退出码也可能非零。
- 做法：[安装检查](../../../packages/app-win-aigc/engine-runtime.js)与生成核心使用相同的 `TELA_FFMPEG`、`TELA_FFPROBE` 绝对路径，单独检查 JSON 中的 `media.ffmpeg` 和 `media.ffprobe`，不看退出码。

### KB-416：等待 ComfyUI 启动的任务在提交时才能核对 LoRA 文件名

- 现象：Windows 上，启动 ComfyUI 期间入队的图片，按 LoRA 筛选作品和计数时会漏掉。
- 原因：入队时调用方可能传入 `styles/ink.safetensors`，真正提交时引擎清单返回的是 `styles\ink.safetensors`，分隔符不同，只用入队参数就对不上。
- 做法：队列保存引擎任务编号时，同步保存实际提交的 LoRA 参数，再由成品入库事务记入用量。
- 验证：[ComfyUI 启动回归](../../../packages/app-win-aigc/core/tests/test_queue_recovery.py)用模拟引擎重现这一差异。

## 账号与安全

### KB-042：授权文件读不出来，不能当成内容损坏来恢复

- 现象：启动时暂时读不了已有的授权文件，程序按「没有授权」继续运行。权限恢复后再保存，就用空内容覆盖了原文件，本来有效的授权永久丢失。
- 原因：「读取失败」和「内容无效」走了同一个恢复分支，并把内存里的空值当成新的事实写回去。
- 做法：
  - 只有文件不存在，才当作还没有授权。权限、所有者或磁盘读取出错时停止使用，报错，不写回。只有字节已经读出、格式确实不对，才算损坏。
  - 读和写之前都确认目录是当前用户的真实目录，不是符号链接。macOS 上目录用 `0700`、文件用 `0600`。不要对符号链接用会跟随到目标的 `chmod`。Windows 不看权限位。
  - 写入用临时文件加改名。撤销和退出要先写盘成功，再更新内存和通知界面，否则重启后旧授权又会出现。
  - 会轮换的刷新令牌也要先写盘再使用。Vora 后端允许用过的刷新令牌在 24 小时内再换一次，前提是上次换到的那对还没用过；用过再换，会被当成令牌外泄，整台电脑的授权随之失效。只更新内存、没写进文件就开始用新令牌，重启后就会这样掉登录。写不进去时丢掉新的那对，继续用旧的去换。
  - 一份授权读不出来时，不能告诉其他模块「没有登录」，否则它们会把自己保存的令牌也删掉。[session.js](../../../packages/account/session.js) 这时不发通知，[token.mjs](../../../apps/desktop/canvas/token.mjs) 保留文件，读到之后再核对属于谁。
  - [social-session-state.mjs](../../../packages/app-content/social-session-state.mjs) 是现成的例子：读不出来时抛 `state-unavailable`，由用户处理。
  - 损坏后要重新生成的，先把旧文件改名为 `<原名>.unreadable-<时间>` 留下，改名失败就不写新的。[device-key.mjs](../../../apps/desktop/remote/device-key.mjs) 是例子：手机靠设备密钥认电脑，换了密钥就成了另一台。`decryptString` 失败时不说明原因，分不清文件损坏和系统密钥换了，两种都按损坏处理。
  - 桌面主进程里读这类文件的错误要变成界面状态，不能一路抛出去：`remote.start()` 在启动流程里，抛错会让整个应用打不开。Host 创建账号会话时同理。
- 验证：[app-content.test.mjs](../../../packages/app-content/app-content.test.mjs) 把登录状态文件的权限改松，断言拒绝读取，改回后能照常读出。[remote.test.mjs](../../../apps/desktop/remote/remote.test.mjs)、[token.test.mjs](../../../apps/desktop/canvas/token.test.mjs) 和 [check-vora.mjs](../../../scripts/check-vora.mjs) 替换 `node:fs` 的函数来模拟读写错误，再调用 `syncBuiltinESMExports()` 让具名导入也生效，不依赖权限位，两个平台都能跑。

### KB-320：账号头像缺失：代理 fake-IP 和不带类型的图片

- 现象：Vora 和 DeepSeek 头像全部为空，界面只显示首字母。
- 原因一：Clash、Surge、Shadowrocket 等代理的 fake-IP 模式把所有域名解析到 `198.18.0.0/15`，同时返回内嵌同一 IPv4 的 IPv6 答复（如 `::ffff:0:c612:6fa`），再由代理转到真实主机。`scutil --dns` 显示 nameserver 是 `198.18.0.2` 就是这种情况。头像下载为防止被引向内网，只接受公网地址，两种答复都被拦下。
- 原因二：对象存储常用 `binary/octet-stream` 或不带类型返回用户上传的图片，只看响应类型会拒绝。
- 做法：`apps/host/account-avatars.mjs` 放行 `198.18.0.0/15`；IPv4-mapped 和 IPv4-translated 的 IPv6 答复取出 IPv4 再判断，其余私有、回环、链路本地和文档网段仍拦截。类型不明的响应按文件签名认图，明确声明为其他类型的仍拒绝。
- 排查：读不到时原因写在 Host 日志的 `[account-avatars]`，不含带签名的地址。没有这行日志，说明账号本来就没返回头像。
- 验证：`node --test apps/host/account-avatars.test.mjs`。

### KB-353：钥匙串授权被拒后，本次运行里不会再问

- 适用：macOS 上用 Electron `safeStorage` 加密的内容，依据 Electron 44.7.0 的 `os_crypt_mac.mm` 源码。Windows 用 DPAPI，不经过钥匙串，未实机确认。
- 现象：应用重新打包后，macOS 再次询问钥匙串授权。用户取消后日志出现 `userCanceledErr`（-128），之后 `isEncryptionAvailable()` 一直是 false，其实令牌文件还在。
- 原因：密钥只向钥匙串要一次，成功或失败都记住，只有重启进程才会再问。
- 做法：
  - 有密文而 `isEncryptionAvailable()` 为 false 时报 `locked`，保留文件，界面给「重新打开」。应用内的「重试」无效，不要提供。密钥拿到了却解不开，才算需要重新登录。
  - 系统弹窗会要电脑密码，之前必须先由应用说明用途。要加密的地方都用 `apps/desktop/keychain.mjs`，不直接用 `safeStorage`；用户点「继续」之前不调用 `isEncryptionAvailable()`。
  - 会不会弹，用 `security find-generic-password -s '<应用名> Safe Storage'` 判断：不带 `-w`、`-g` 时不弹窗，条目不存在时退出码 44。再比对 `codesign -dvvv` 的团队编号或 CDHash 与上次获准时的值。
- 局限：用户在系统弹窗里只点「允许」时应用分辨不出来，下次启动会直接弹窗。临时签名的包每个版本签名都不同，更新后都可能再问，换成固定的开发者签名后不再出现。
- 验证：`node --test apps/desktop/keychain.test.mjs apps/desktop/canvas/token.test.mjs apps/client/canvas/store.test.mjs apps/client/remote/remote.test.mjs`。

### KB-401：替身会盖住权限问题，花积分的接口要用「一定被拒绝」的请求核对

- 适用：客户端新接一个 Vora 接口，尤其是不能真的调用的接口（生成、重试）。
- 现象：画布的积分余额在测试页里正常，在真实应用里读不到。
- 原因：后端按令牌分了两份名单。界面令牌（`vui_at_`）和 MCP 令牌（`vmcp_at_`）各有能调的接口，用错的一律返回 403 `agent token is not accepted here`。单元测试和测试页都用替身，看不出来。
- 做法：
  - 先查 micro-service 仓库 `services/user-api/internal/handler/agent_client.go` 的 `AgentUIRoutes`、`AgentAccountRoutes`，确认接口归哪种令牌。
  - 再在真实应用里直连后端，发一个一定不成立的请求，例如不存在的模型或生成 ID：400 说明权限通过、走到了业务校验，403 说明令牌不对。这样不花积分。
  - 走完整流程时，只把花积分的两个接口和查进度的接口转给替身，其余仍连真实后端，前后各读一次余额。换回真实连接时要新建原始的 `Agent`，用替身那个类的构造函数，请求还是会发给替身。
- 替身的图片要有横有竖：缩略图用网格居中而没有写死行高时，竖图会撑出方框。
- 账号会话的余额一分钟内只读一次。刚花过或刚充值时用 `account/session/get` 的 `fresh`，否则会用旧余额误报「积分不足」。
- 验证：`node scripts/check-vora.mjs`、`node --test apps/client/canvas/board/generator.test.mjs`。

## 测试与验收

### KB-147：jsdom 表单测试要先装 DOM，再加载 react-dom

- 现象：测试里给受控输入框派发 `input` 事件，`onChange` 不触发，页面上却是好的。
- 原因：react-dom 在模块加载时探测浏览器是否支持 `input` 事件。先加载 react-dom、后把 jsdom 的 `window` 和 `document` 挂到全局，探测结果就是不支持。
- 做法：
  - 先装好全局 DOM，再用 `await import('react-dom/client')` 动态加载，写法见 [page.test.mjs](../../../apps/client/groups/page.test.mjs)。静态 `import` 会被提前执行，不能用。
  - `navigator` 是只读的，要用 `Object.defineProperty` 替换。
  - 要用浏览器全局的模块里，不要给常量起同样的名字。曾有一个模块把样式文本命名为 `CSS`，遮住了全局的 `CSS`，`CSS.supports(…)` 一直不成立，密钥框因此退回 `type=password`。现在这段判断在 [apps/client/preferences/controls.js](../../../apps/client/preferences/controls.js) 的 `supportsTextSecurity`，那里的样式常量叫 `SETTINGS_CSS`。

### KB-166：测试里 `provide` 的第三个参数不是开关，传 `true` 会让插件一直不启动

- 现象：检查脚本里写了 `ctx.provide('agents', stub, true)`，`ctx.get('agents')` 能取到对象，依赖它的插件却一直不执行 `apply`，也没有异常抛出来。
- 原因：Cordis 4 的 `provide(name, value, check)` 第三个参数是「现在能不能用」的检查函数。传 `true` 时，调用它会出错，Cordis 只记一条日志，然后当作服务不可用，插件就停在等待依赖的状态。
- 做法：
  - 替身服务只传两个参数。直接在根 Context 上提供，或在一个插件的 `apply(scope)` 里提供，都可以，两种写法见 [check-connection-lifecycle.mjs](../../../scripts/check-connection-lifecycle.mjs)。
  - 需要测试「服务撤销后会怎样」时，放在插件里提供，卸载那个插件就能撤掉。
  - 插件不执行 `apply` 时，先看它 `inject` 里的每一项是否都能用。

### KB-189：在 `finally` 里做清理断言，会用无关的错误盖住真正的失败

- 现象：检查失败时报的是「资源没有全部释放」，指向和改动无关的位置，真正的断言错误看不到。
- 原因：检查写成 `try { 场景 } finally { 卸载；断言资源全部释放 }`。场景中途断言失败时，后面的步骤没有执行，资源本来就没走完正常的释放流程；`finally` 里的断言随即失败并抛出，替换了原来的错误。
- 做法：`finally` 只负责卸载和关闭 DOM。释放类断言用一个在场景末尾置位的 `completed` 标志守住，只在场景完整跑完后执行。
- 验证：故意改坏场景中间的一条断言，报出来的应当是这一条，不是清理错误。

### KB-203：判断路径是否落在某个目录里，要按操作系统解析后的目录身份比较

- 现象：检查脚本的隔离守卫放行了其实指向用户真实数据的路径。
- 原因：先 `path.resolve` 或用 JS 版 `fs.realpathSync`，再比较字符串前缀，在 macOS 上有三处能绕过：
  - JS 版 `realpathSync` 不规范大小写，`/Users/X/.VORA-AGENT` 被当成另一个目录。
  - 两者都先按字面消掉 `..`，`<链接>/..` 被算成链接所在的目录，系统实际进入的却是链接目标的上级。
  - `/System/Volumes/Data/Users/...` 和 `/Users/...` 字符串不同，却是同一个目录，`realpathSync.native` 也会原样保留。
- 做法：
  - 路径里已存在的最长前缀用 `realpathSync.native` 解析，直接传原始字符串，不先 `resolve`。
  - 用 `dev` 和 `ino` 判断是不是同一个目录；判断「位于其中」时沿解析结果逐级向上比较。
  - 还不存在的尾部只保留名字，按大小写和 Unicode 规范化都不敏感的方式比较；尾部出现 `.` 或 `..` 时拒绝。真实目录自己还不存在时，同样用它已存在的上级加名字来比较。
  - 实现在 `scripts/isolated-environment.mjs`，守 `DSH_HOME` 和 `VORA_DATA_HOME`。
- 验证：`scripts/check-partners.mjs` 在假的用户目录下覆盖大小写变体、`链接/..`、指向真实目录及其上级的链接，以及真实目录尚不存在的情形。

### KB-242：运行时会查找本机的 Agent 程序，检查环境要显式关掉查找

- 现象：在装了 ChatGPT 桌面版的电脑上跑检查，伙伴接上了用户自己的 Codex；只读一次模型列表，就拉起了真实的 app-server，用的是用户的登录和额度。
- 原因：伙伴运行时会在 `PATH` 和应用目录里找 Codex、Antigravity、OpenCode 和 Pi。换掉数据目录隔离不了这些程序。
- 做法：
  - 查找位置是运行时的参数，检查默认传「哪里都不找」：`scripts/partner-host.mjs` 的 `NO_CODEX`、`NO_ANTIGRAVITY`、`NO_OPENCODE`、`NO_PI`，单元测试用 `packages/partners/test-runtime.mjs`。直接创建运行时的检查也要自己传。
  - 要测某个引擎时，指向脚本化的替身，如 `scripts/codex-app-server-stub.mjs`。
  - 接入引擎本身不启动进程，第一次用到时才启动。
  - 新增外部引擎时，同时加上对应的关闭参数。
- 验证：`scripts/check-partner-codex-switch.mjs` 断言没有 Codex 时一个进程都没启动，读模型列表后才启动，结束后全部退出。打包后的应用没有这个开关，见 KB-402。

### KB-276：`npm run check` 要在没打过补丁的官方 DSH 上跑

- 现象：`check-queue-recovery.mjs` 报「dsh-agent-loop 既不是官方文件，也不是这份补丁的结果」，后面的检查全部中止。
- 原因：`scripts/run-checks.mjs` 没有指定运行时就用 `~/.dsh/profiles/web` 里的那一份。本机长期使用的运行时可能打过补丁。
- 做法：
  - 运行 `npm ci --prefix runtime` 装一份全新的，再把 `DSH_RUNTIME_ROOT` 指向其中的 `@deepseek-ai/dsh`（绝对路径）。Node 版本不对时，用 `DSH_CHECK_NODE` 指定。
  - 检查都经 `run-checks.mjs` 启动。它先核对 DSH 和 Node 的版本，再把同一套环境交给每个检查；直接用系统的 Node 跑，会报找不到 `@deepseek-ai/dsh-llm`。
  - `check-notice.mjs` 用 `git grep`，看不到还没加进 Git 的文件，会误报。

### KB-283：jsdom 检查里对 Radix 浮层按 Esc，要等它成为最上层

- 现象：本机稳定通过，在较慢的 CI 机器上偶尔超时：确认框刚关掉就对下面的面板按 Esc，面板没有反应。
- 原因：Radix 只把 Esc 交给最上层的浮层。浮层登记、注销最上层和挂上 Esc 监听，都在 React 的 passive effect 里，晚于 DOM 出现或消失。检查只看 DOM 就按键，按键会落在这段空档里，被已经关掉的浮层吞掉，或者落到下一层。机器越慢，空档越长。
- 做法：
  - 按 Esc 之前，先等目标浮层的 `style.pointerEvents` 不再是 `none`，它重新成为最上层时才会改回来。然后用 `setImmediate` 让出一轮事件循环，等挂监听的 effect 跑完。
  - 不要用重复按 Esc 来掩盖丢键，那样真的丢键也测不出来。

### KB-318：桌面中文输入与 Codex 启动的自测

- 现象：输入框的同步刷新可能在 Base UI 读取合成文字之前恢复旧草稿，中文打到一半丢字。直接设置 `textarea.value` 的用例测不出来。
- 做法：`apps/desktop/self-test.mjs` 用键盘事件输入英文，再用调试协议的 `Input.imeSetComposition` 逐个检查候选阶段，确认后回读 Host 里的草稿。改输入框时照这个方式测。
- 另外：Codex 在初始化前就检查显式指定的 `CODEX_HOME`，目录不存在时应用只能看到 app-server 关闭，没有别的提示。隔离测试要先建好这个目录，再验证初始化和账号状态。

### KB-367：打包应用自测时不要在启动途中刷新页面，也不要用脚本藏登录页

- 适用：用远程调试端口驱动打包应用的验收脚本。
- 现象：应用退出并报 `ERR_ABORTED (-3) loading 'vora-ui://app/index.html'`；或者点击正常、键盘全部没反应。
- 原因：主进程在等首屏 `loadURL` 完成，这时刷新会让它按启动失败处理。登录页在 `window` 上拦截键盘和焦点，只用样式隐藏时拦截仍在。
- 做法：等 `document.body.dataset.ready === 'yes'` 后再操作，需要重来就重启应用。登录页点「暂不登录」离开。
- 右侧网页是独立视图，不在主页面截图里，要连接它自己的调试目标检查。

### KB-376：不打安装包也能在真的桌面应用里验收界面

- 适用：只改了 `apps/`、`packages/`，引擎没变，想看真窗口。
- 做法：`node independent/desktop.mjs <已有的 runtime> <electron 的 dist> .build/<自己的目录>` 只读引擎，几秒生成一份应用。启动时设 `VORA_INDEPENDENT_HOME`、单独的 `HOME` 和 `CODEX_HOME`，加 `--remote-debugging-port` 和 `--use-mock-keychain`。数据目录不同，可以和正在用的应用同时开。改了界面后用 `independent/client.mjs` 的 `buildClient` 覆盖应用里的 `apps/client`，再重启。
- 注意：这种目录没有签名和更新配置，不能用来验证更新、公证和首次打开。页面里的 `location.reload()` 会被外壳拦下，要用调试协议的 `Page.reload`。

### KB-388：断言不要直接比较 DOM 节点，超时要连子进程一起结束

- 适用：所有用 jsdom 的测试和 `scripts/check-*-client.mjs`，以及自己包一层超时去跑 `node --test` 的时候。
- 现象：单独跑通过，机器忙时偶尔不结束，内存一直涨（约 1 秒 2 GB）；或者一两分钟后整个进程崩掉，只报「test failed」，没有断言信息。几份叠在一起曾让整台电脑内存告急并重启。
- 原因：
  - `assert.equal(document.activeElement, field)` 或 `assert.equal(node, null)` 失败时，Node 为了写出差异会展开整棵 jsdom 与 React 对象图。
  - 之所以会失败，是因为 Radix 菜单关闭后用 `setTimeout(0)` 归还焦点，测试只等菜单消失或固定等 20 毫秒就去聚焦输入框，忙的时候会排在归还之前。
  - 只杀外层 `node --test`，它拉起的测试进程会变成孤儿继续涨。
- 做法：
  - 断言只比较布尔值、文字或属性：`assert.ok(a === b, '说明')`、`assert.ok(!document.querySelector(…))`，或者比 `id`。
  - 操作之后等条件成立，不用固定时长。菜单、弹窗关闭后要接着操作焦点，先等焦点回到原来的按钮。
  - 运行时加 `--test-timeout`；自己包的超时要结束整个进程组。不并行压测。
- 常驻的小面板不要标 `role="dialog"`，按键处理和检查会当成有弹窗开着。
- 验证：`apps/client/conversation/draft-input.test.mjs` 降到后台优先级连跑。

### KB-396：用模型替身验证聊天状态时，不能返回空回复

- 适用：在真实应用里用 OpenAI 兼容的替身模型（`scripts/partner-model-stub.mjs`）检查状态气泡、语音和任务的先后顺序。
- 现象：界面一直写「正在输入」，看着像状态没收掉。
- 原因：工具调用之后替身返回空文字，DSH 会当作失败，按 0.5 秒起逐次加倍的间隔重试，最后一次在约 20 秒后。轮次真的没结束。
- 做法：替身每一轮都以一段文字收尾。看到长时间停顿，先记下替身收到请求的时间，再判断是不是界面的问题。
- 只在客户端发生变化的状态要逐个查谁在监听：语音合成好发的是 `voice.message`，不是 `chat-changed`，对话、侧栏、悬浮球和桌面伙伴都要各自接上。
- 验证：`node --test apps/client/talk/talk.test.mjs`。

### KB-398：在真实应用里自动走登录和断网

- 登录由引擎进程执行系统的 `open` 打开浏览器。测试时在 `PATH` 最前面放一个只记录地址的 `open`，再用测试浏览器打开那个地址授权，就不会动用户的浏览器。
- 同一份登录只认原来的来源地址，经本机代理换端口会在授权最后一步失败。要模拟断网，启动时加 `--inspect`，把主进程的 `globalThis[Symbol.for('undici.globalDispatcher.1')]` 换成总是报错的分发器，并销毁原来的；恢复时换回新的 `Agent`。这个属性只能赋值，不能重新定义。
- 在 git worktree 里打包：先在它的根目录运行 `npm ci`，再从主目录克隆 `.build/independent/mac-arm64` 下的 `runtime` 和 `engine`，可以省去重新编译引擎。打包输出接管道时要单独看退出码。
- 配合 `--use-mock-keychain` 和单独的 `VORA_INDEPENDENT_HOME`，不弹钥匙串，也不碰日常数据。

### KB-402：隔离测试数据要用 `VORA_INDEPENDENT_HOME`，`VORA_DATA_HOME` 不够

- 原因：`VORA_DATA_HOME` 只换数据目录，不换 Electron 的 `userData`。打包应用这样启动会和本机正式版抢同一把单实例锁，自己以退出码 0 退出，并把正式版的窗口唤到前面。
- 做法：用 `VORA_INDEPENDENT_HOME`，它同时换掉数据、引擎目录和 `userData`。启动后看该目录下有没有 `desktop/SingletonLock`，就知道隔离是否生效。
- 隔离不了的部分：Antigravity 的登录不在 `VORA_INDEPENDENT_HOME` 和 `CODEX_HOME` 里，测试包照样能用它，会消耗用户的额度，伙伴也真的会用工具。走查脚本要点「允许」「重试」这类会触发一轮的按钮时，先当它会真的执行，种子数据里的任务写成无害的内容。电脑上没登录 Antigravity 时，这一步要改用脚本化引擎。

### KB-412：两个分支各自正常，合并后变量没了声明，打包照样通过

- 现象：右侧所有标签页，包括空白的新标签页，都显示「此页面无法显示，请重新打开」，重试无效。
- 原因：两个分支改过同一行参数，解决冲突时参数取了一边、属性取了另一边，`groupId` 只剩使用、没有声明。esbuild 把未声明的名字当成全局变量，打包和其他检查都通过，渲染到那一行才抛 `ReferenceError`。
- 判断：报错占着标签栏的位置，说明崩的是整个工作区，不是标签里的内容。
- 做法：[check-names.mjs](../../../scripts/check-names.mjs) 用 oxlint 的 `no-undef` 扫描 `apps`、`packages`、`independent` 和 `scripts`，不到一秒，解决合并冲突后先跑它。运行环境特有的全局名字登记在 [undefined-names.json](../../../scripts/undefined-names.json)，不在源码里关掉规则。
- 只在进入某一页才渲染的分支，构建和检查导航标签都发现不了未定义的变量，要逐页真的进去一次。

### KB-432：重新打包 Live2D 播放器，会把 live2d-studio 没提交的引擎改动带进来

- 现象：只改了 `player.ts` 几行，`build.mjs` 打出来的 `player.js` 却有大量无关差别。
- 原因：`player.js` 直接打包隔壁 live2d-studio 工作区里的引擎源码，不认提交号。那边有没提交的改动，或者从上次打包后引擎变过，都会一起进来；反过来，换成干净的旧提交又会丢掉已经在用的引擎改动。
- 做法：打包前看那边 `src/core`、`src/render` 的 `git status`。只改 `player.ts` 时，打包后核对差别只落在文件末尾对应 `player.ts` 的那一段。引擎要跟着换时，把全部动作在真实 WebGL 里和旧版逐像素比一遍再提交。
- 比对的办法：live2d-studio 的 `scripts/studio/season-view.mjs` 用应用自己的播放器在无头浏览器里渲染任意动作的任意时刻。
