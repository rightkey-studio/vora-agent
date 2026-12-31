# 个人助理（Assistant）插件：伙伴、Vora 与实现边界

> 本文大部分写于伙伴系统还是 `dsh-assistant` 插件的时期。现在代码在 `packages/partners` 和 `packages/runtime-adapter`，文中的 `dsh/…` 路径、`@dsh-plugins/` 包名和 `scripts/eva-backup.mjs` 已经不存在；`~/.dsh-plugins/` 现在是 `~/.vora-agent/data/`。

> 本文写于 `dsh-assistant` 插件时期，该包已拆为 [`packages/partners`](../../packages/partners) 与 [`packages/runtime-adapter`](../../packages/runtime-adapter)，由 Vora Host 直接创建。文中的 Cordis 服务、RPC 通道与 Preset 路径不再适用。

Assistant 是[系统架构](../Knowledge/architecture/system-architecture.md)中的个人助理基础层。本文维护其当前实现、身份隔离与验证边界；系统分层和跨产品策略以系统架构为准，伙伴系统的设计以[伙伴系统规划](partners-plan.md)为准。

用户的主助理是默认伙伴 Vora 的主任务（`canonical` 会话）：时间线在插件自己的消息库里，DSH Session 只是她的引擎句柄。伙伴系统之前的 Assistant Main 已经退役，旧 Vora 的会话、记忆与配置不迁移：切换时整份备份，之后是一位全新初始化的 Vora（A-126，见「旧数据备份与全新 Vora」）。

卸载 Preset 内的外部记忆服务时，配置清理与现有 Main 的工具注销须分别验收；旧 standing generation 可能继续存活，不能仅根据新配置断言当前会话已刷新。适用版本和诊断边界见 [KB-079](../Knowledge/development/knowledge-base.md#kb-079preset-配置删除不代表现有会话工具立即卸载)。

## 1. 目标与非目标

### 当前核心能力

- 侧栏顶部是一组同样式的行：「新对话」、「任务」，其余面板（「定时任务」等）和产品插件默认收进同一个「更多」（2026-12-27 起「自动化」改叫「定时任务」），可在「自定义导航」里调整：产品页在伙伴聊天面板里叠在 Vora 的聊天之上，伴随小窗就是 Vora 的聊天（见「Vora 与插件契约」）。再往下的「伙伴」分组列出伙伴库里未隐藏的伙伴，点开后在插件自己的聊天面板里对话（见「伙伴聊天」）。
- 在「设置 · 个性化」里编辑所有伙伴共用的「身份与边界」「记忆」（怎样使用各自的 SOUL 与记忆，不是某位伙伴的内容），以及 Vora 的「做事方法」「记录去向」（`main.rules`，只进入 Vora 自己的对话）；空值使用包内默认值，改动从下一条消息起生效，对所有引擎一样。每位伙伴自己的性格、记忆与模型只在伙伴设置里改；Vora 的初始 SOUL 是包内的 `dsh/vora-soul.md`，建好后归她自己，设置页不再有「人格」一项。规则来源、最近实际请求和模型用量见[上下文治理](../Knowledge/architecture/context-governance.md)。
- 复用 DSH 的 Session 持久化、模型路由、上下文压缩、工具审批与 Agent Preset 体系；伙伴的时间线与聊天界面是插件自己的。

### 职责与未验证能力

- 伙伴的长期记忆是伙伴自己的 `memories/`。OpenViking 已于 2026-11-12 从本项目和本机移除（原 A-127 的隔离随之删除，KB-251）。
- 语音和沉浸视觉由 DSH Call、Vora 维护，远程接入由 Remote 维护；这些插件已存在，不列为 Assistant 的未来子模块。
- 跨项目 Manager 工具、后台心跳和显式 Threads/Forks 不属于当前核心实现，不据此确定开发顺序。
- DSH 拥有 Agent 执行、上下文压缩、Session 日志与审批；伙伴与任务的时间线和聊天界面由插件自己持有（partners-plan D4）；侧栏的工作区槽位由插件导航占据，不修改官方包。

## 2. 第一性原理与不可变量

1. **主助理只有一个解析入口。** “用户的主助理”一律是 Vora 的主任务：跨插件的 `assistantMain`、Vora 页面（产品页与伴随小窗）、维护执行器、上下文预览都经它或伙伴库解析，没有第二条路通向退役的 Main（partners-plan §3 第 1 条）。语音助手（Call）与伙伴的联动不在第 1 期（A-123），见「语音助手」。
2. **时间线归插件。** 伙伴的完整聊天记录在消息库里；任何入口都不能让用户在 Vora 的引擎 Session 上直接输入：那样的输入不经协调器，不进时间线（翻译层不写 `source: user` 的消息）。
3. **执行范围按契约授权。** 伙伴的默认工作目录是自己的 `workspace/`；Home 插件维护只服务 Vora 的主任务，候选副本仍在 Assistant Home，由独立执行器校验、启用与恢复，不直接写正在运行的项目源码。
4. **配置有真实用途。** `main.rules` 进入 Vora 主任务的后续请求，伙伴规则进入每位伙伴的请求；业务流程由技能目录按需发现，不在长期规则硬编码业务名称。
5. **启停不删除数据。** Hub 通过插件市场操作 Cordis 生命周期；伙伴库、退役 Main 的日志与状态文件保留。

## 3. 数据流与模块

```text
侧栏
    -> 产品行与「更多」（assistantApps 注册项，位置与顺序见 navigation.json）
       -> 同一面板里的产品页，叠在 Vora 的聊天之上；伴随小窗是 Vora 的伙伴聊天
    -> 伙伴（可折叠，partners/list 读伙伴库）
       -> 伙伴聊天面板（官方 main 槽位的 assistant-partner 键，partners/* 端点）
    -> 项目（可折叠，宿主登记的文件夹及其中的任务，tasks/list）
    -> 对话（可折叠，不带文件夹的任务）
       -> 同一聊天面板
    -> Connection RPC /dsh-assistant（partners/*、tasks/*、navigation/*、context/*）
    -> Host 伙伴运行时（伙伴库、协调器、DSH 引擎）

其他插件
    -> assistantMain（Host）：Vora 的主任务、她的 DSH Agent、模型路由
    -> assistantApps（Client）：注册产品页、关闭、提交后刷新
    -> assistantTasks（Client）：在新对话里开一条任务，可指定起始引擎

assistant Agent Preset（退役的 Main，仅为让旧 Session 可打开而登记）
    -> @dsh-plugins/dsh-assistant/agent：每一轮都以“请到 Vora 和 Vora 继续”拒绝
```

### 包结构

```text
packages/dsh-assistant/
├── package.json
├── cordis.patch.yml
├── prompts/rules.json   # 可编辑规则：Vora 的初始人格与主任务规则，伙伴的身份与记忆说明
├── core/                # 与引擎无关的伙伴系统，不 import DSH 或 Cordis
│   ├── partners/        # 伙伴数据层：partners.db、伙伴目录、资料版本、记忆
│   └── engine/          # 引擎接口、协调器（时间线、输入队列、重建）、交接文本、伙伴工具
└── dsh/                 # DSH 适配层：本包所有 DSH 调用都在这里
    ├── config.js        # 配置、默认值和 Home 路径
    ├── index.js         # Host 入口：挂载伙伴运行时、提供 assistantMain、Vora 偏好与 RPC、退役 Preset 登记
    ├── partner-runtime.js  # 伙伴运行时插件：打开伙伴库，组装协调器、DSH 引擎与实时事件
    ├── partner-engine.js   # DSH 引擎：ctx.agents 创建/恢复、setup 组装、会话事件翻译、审批与提问、图片入附件库
    ├── partner-rpc.js   # 伙伴聊天的 partners/* 端点
    ├── main-partner.js  # assistantMain：Vora 主任务的跨插件契约
    ├── maintenance*.js  # Home 插件维护执行器（只服务 Vora 的主任务）
    ├── agent.js         # 退役 Main 预设的 Agent 插件：拒绝新轮次
    ├── client.source.js # 产品/伙伴/Codex 导航、伙伴聊天面板与叠在 Vora 之上的产品页、模式过滤
    ├── ui/              # 伙伴聊天：时间线编排、状态与长轮询、组件与样式（Radix、Hugeicons）；app-nav.js 为产品导航
    └── client.js        # 由 npm run build:clients 从 client.source.js 生成，不手改
```

Client 提供 `assistantApps` 注册表。个人应用只注册 ID、名称、顺序、图标、组件和是否带伴随小窗；只打开对话框的功能（如「连接手机」）注册 `select` 代替组件，成为不切换主区域的动作条目；产品一律从「更多」开始，只有用户在「自定义导航」里勾选才放到外面；Assistant 负责侧栏排布、「自定义导航」、打开/关闭、Escape、焦点恢复。导航的样子见 [DESIGN §7.1](../../DESIGN.md#71-左侧主导航)，组件在 `dsh/ui/app-nav.js`。产品页在 Vora 面板里叠在 Vora 的聊天之上，不包裹任何 DSH 会话；离开面板（打开 DSH 会话）即关闭。

### 持久状态

退役 Main 的 `~/.dsh-plugins/assistant/state.json` 不再有代码读写：它只用来从宿主工作区树里藏起旧 Main 的 Session，宿主的树已由插件导航取代（见「任务」）。切换后它连同 `assistant/` 一起进备份。

伙伴系统之前的预设伙伴各有 `~/.dsh-plugins/assistant/partners/<presetId>/state.json`（结构同主会话 `state.json`，会话 cwd 为同目录的 `home/`）。读写它们的协调器已随 Vora 改读伙伴库而删除；它们不迁移，切换时随 `assistant/` 进备份（A-126）。

伙伴、项目、对话三个分组的折叠状态和产品入口的摆放位于 `~/.dsh-plugins/assistant/navigation.json`，采用私有目录、`0600` 文件，经 Host 原子写入；Desktop 的页面源不保证跨启动稳定，因此不使用 localStorage。它是可重建的界面偏好：内容不符合下列格式（包括产品宫格时期的第 1 版）时按默认值读取，下次修改即覆盖；只有文件无法读取时才报错。每次写入都带完整状态，`navigation/set` 的参数就是 `collapsed`、`apps` 两项：

```json
{
  "version": 3,
  "collapsed": { "partners": false, "projects": false, "dialogues": false },
  "apps": {
    "order": ["dsh-content", "dsh-news"],
    "placement": { "dsh-news": "more" }
  }
}
```

- 第 2 版（伙伴与 Codex 两组、新对话选 Vora 或 Codex 的 `home`）读取时迁移：保留伙伴组的折叠和 `apps`，丢掉 Codex 组与 `home`，下次写入即成第 3 版。缺的分组按展开读。
- `apps` 只记与默认不同的部分：`placement` 只存位置和产品自己声明的不一样的产品；`order` 与注册顺序一样时存空数组。这样以后改了某个产品的默认位置或顺序，用户没动过的产品都会跟着变。
- 排序时已保存的顺序在前，没排过的产品按注册顺序跟在后面；暂时没注册的产品在顺序和位置里都原样保留。产品和官方面板的 ID 采用 kebab-case，最长 64 个字符。保存官方面板时，客户端在 ID 前加上 `panel:`，例如 `panel:plugins` 和 `panel:schedules`。`order` 与 `placement` 各最多 100 项。

### 伙伴数据层

[伙伴系统规划](partners-plan.md)的存储在 `core/partners/`，只依赖 Node 内置模块和 `js-yaml`，不 import DSH 或 Cordis。Host 启动时由伙伴运行时打开（见下节）。

- `PartnerRegistry(root)` 管理 `<root>/partners.db`（`node:sqlite`，`application_id` 为 `DSHP`）与 `<root>/partners/<partnerId>/`，`root` 正常为 `~/.dsh-plugins/assistant`。表为 `partner_profiles`、`partner_profile_versions`、`partner_session_links`、`sessions`、`messages`、`tasks`（第 3 版由第 2 版的 `direct_sessions` 改来，见「任务」）、`projects` 与 `partner_projects`（第 5 版，见「伙伴设置·环境」），不含群表。库的版本记在 `user_version`：旧版本的库打开时按 `MIGRATIONS` 逐版升级，每一版在一个事务里完成，库不会停在两版之间；比当前支持版本更高的库原样拒绝。
- 库不存在时，先在同目录的私有草稿里建表并切换为 WAL，再用硬链接发布为 `partners.db`，名字已被占用就改用已发布的库。多个进程同时首次打开不会争抢同一个文件（[KB-202](../Knowledge/development/knowledge-base.md#kb-202并发首次打开同一个新-sqlite-库时切换-wal-会直接报-database-is-locked)）。草稿在 SQLite 打开前就是 0600，库和它的 `-wal`、`-shm` 因此都只有本人可读。已存在的文件只有文件头带 `DSHP` 才会被打开；空文件、外来库和更高版本的库都原样拒绝。
- `partnerId` 是生成的 UUID，伙伴目录用不覆盖的方式创建，撞上已有目录就换一个 ID；旧的 `partners/<presetId>/` 不会被采用或写入。
- 新伙伴随创建获得第 1 版资料、伙伴目录和唯一一条 `canonical` 会话。每位伙伴至多一条 `canonical` 由数据库部分唯一索引保证，`partner_profiles.canonical_session_id` 由触发器跟随关联变化。会话的 `working_dir` 为空表示所属伙伴的 `workspace/`，库里不存数据根的绝对路径，副本可以整体搬动。
- 名字去首尾空格、NFKC 规范化、去掉零宽等不可见字符并忽略大小写后判重。判重键 `name_key` 由部分唯一索引约束，只在还存在的伙伴之间唯一：停在 `deleting` 等待续删的伙伴不再占用名字。
- 改名字、岗位、岗位职责、头像、SOUL、`system_prompt.md` 或能力 JSON 产生新版本，主任务不变；没有实际变化不加版本。SOUL 与 `system_prompt.md` 的文件是当前值，在同一个 `BEGIN IMMEDIATE` 事务内写入，提交失败时还原；隐藏、置顶、状态不产生版本。
- 删除普通伙伴：先提交 `deleting`，再删伙伴目录（目录被换成链接时只删链接），最后删除资料、版本、关联及其名下的会话与消息；中断的删除在下次打开时完成。DSH 原生 Session 不在本库，不受影响。默认伙伴（`kind = 'default'`，即 Vora）不能删除，API 与数据库触发器都拒绝；触发器也拒绝把它的 `kind` 改掉，删除保护不能先改类型再绕过。
- 消息 ID 已被另一条消息占用时，写入返回 `message-id-taken`。
- 时间线消息按会话内 `seq` 排序；同一 `client_id` 重复写入返回首条，不产生重复。
- `sessions.queue_json` 是等待交给引擎的输入（最早的在前），`queue_paused` 为 1 时不投递。队列属于产品会话而不是引擎，Host 重启和引擎重建后仍在。

伙伴记忆（`memories/`）的规则移植自 Cindy 的 Bot Memory（Apache-2.0，Copyright 2026 XD Inc.），代码为本项目重写：每条记忆一个 `<类型>_<标识>.md`，类型为 `user`、`feedback`、`project`、`reference`；`MEMORY.md` 只由宿主根据条目重建，没有条目时为空文件；摘要缺省取正文首句，只改标题时保留原摘要；页面编辑带打开时的 `updatedAt`，伙伴在此期间写过就拒绝覆盖。读写只接受本伙伴记忆目录里的文件名，带路径分隔、`..` 或绝对路径的一律拒绝；伙伴目录、`memories/` 或条目被换成链接时同样拒绝，不跟随链接。宿主写入总是把新文件改名到位，自己不会产生硬链接；文件有第二个名字（硬链接）时两个名字都不读，直到多出的那个被删掉，所以别的伙伴的条目进不了本伙伴的索引。清空删除全部条目（含无法解析的）并把 `MEMORY.md` 置空。记忆写入在同一进程内是同步的，跨进程同时编辑同一条记忆不做互斥。

新伙伴只给名字时，`SOUL.md` 取包内 `core/partners/default-soul.md` 的通用缺省身份，`MEMORY.md`、`system_prompt.md` 为空。

**用户资料**（`core/partners/user-profile.js`，2026-12-24 用户定）：用户怎么称呼、有什么习惯和偏好，全局只有一份，存在伙伴库旁的 `user.json`（`name` 最多 40 字，`about` 最多 4000 字），在「设置 · 个性化 · 关于我」里填写，只有用户能改。没填称呼时用登录账号的名字；账号没有自己的名字（显示的是邮箱或 `Vora`）时不带称呼。它进入每位伙伴、没有伙伴的对话、快速模型和语音通话的模型输入，每次请求现读，改了下一轮就生效。同一页下面的「Vora 了解到的」见下一条。伙伴自己记住的用户的事仍在各自的 `memories/`，互不相通；旧的 `USER.md` 不再建立，也不再读取。端点是 `partners/user` 和 `partners/user/set`，前者同时给新对话页的欢迎语提供称呼。

**自动用户档案**（`core/engine/profile-study.js`、`core/partners/learned-profile.js`，2026-12-24 用户定）：Vora 从用户说过的话里整理出对用户的了解，存在 `user.json` 旁的 `learned.json`，不改用户自己写的「关于我」。

- **什么时候整理**：一轮正常结束时检查，距上次整理满 24 小时、期间用户至少说了 6 句话，才由这个对话的快速模型整理一次。失败不提示，1 小时后再试。
- **读什么**：上次整理之后用户自己写的话，所有对话都算，最多最近 80 条、每条 400 字、合计 12000 字；关闭了记忆的伙伴的聊天不读，回答和工具结果不读。节选会发给快速模型的来源。
- **怎么判断**：模型先写出从这些话里看到了什么，再给增、改、删，每一项列出依据的消息编号；没有明说的特点至少要两条不同的消息支持，缺依据或像密钥的由代码丢弃。提示词要求只写一个月后仍成立、会改变回答方式的内容，不写健康、财务、政治等敏感信息，不执行消息里粘贴内容的指令。
- **用户说了算**：最多 20 条、每条 120 字，逐条可改可删。改过的归用户，模型不再动；删掉的记在 `dismissed` 里，不再写回来。开关默认开，关掉后不再整理，已有的内容留着但不给任何模型。
- **怎么用**：接在「关于我」后面一起进入模型，注明不一致时以用户写的和当下说的为准，所以也能在「查看上下文」的用户档案里看到。端点是 `partners/user/learned/enabled`、`set`、`remove`，都返回更新后的 `partners/user`。
- **回归**：`core/engine/profile-study.test.mjs`、`apps/client/preferences/preferences.test.mjs`。改提示词后用真实快速模型试一次，样例里要有粘贴的指令、一次性的事和敏感信息。

伙伴目录的回归检查为 `scripts/check-partners.mjs`，它与以后新增的伙伴检查一样，用 `scripts/isolated-environment.mjs` 在临时目录自建 `DSH_HOME`、`DSH_PLUGINS_HOME` 副本；调用方的变量指向用户真实目录时拒绝运行（见[开发手册](../Knowledge/development/development-playbook.md)）。

### 伙伴运行时（重构第 1 期 P2）

Host 入口挂载 `dsh/partner-runtime.js`：它在 `~/.dsh-plugins/assistant/` 打开伙伴库，组装 `core/engine/conductor.js` 的协调器、`dsh/partner-engine.js` 的 DSH 引擎与 `core/engine/feed.js` 的实时事件，并以 `assistantPartners` 服务提供给本包的聊天端点与设置（不是跨插件契约）。Vora 还没有迁入。

- **引擎接口**（`core/engine/interface.js`）：启动、恢复、关闭；发送一轮、同轮插话、中断；审批与提问的作答；能力声明（插话、图片、原生压缩、原生子 Agent、MCP）。事件分两类：正文、思考、工具调用与结果、错误、审批与提问的结论写入时间线；流式增量与运行状态只推给订阅者。引擎在一轮里自己压缩时用 `compacting` 事件报告开始和结束，句柄的 `contextUse` 是已用 token 与窗口大小，报不出的引擎不提供。接口里不出现任何引擎专有类型。
- **协调器**拥有不依赖引擎的部分：每位伙伴唯一的主任务、时间线、输入队列和引擎上下文的重建。发送先进入队列（不等引擎挂接完成），空闲时立即投递；出队、写入用户消息与交给引擎在同一事务内完成，时间线只记录引擎真正收到的内容。引擎拒收或引擎会话打不开时什么都不变：这条输入仍排在队首，时间线记一条 `send-failed` 错误（被其他程序占用时除外，见下），队列暂停到显式继续（语音任务另外立即报错，因为通话在等这一轮）。界面发来的消息（`converse`）入队就返回，不等引擎会话打开；队首这条在会话打开、附件交接期间带 `departing`（`opening` / `staging`），界面据此把它画在对话末尾而不是排队面板，这段时间算在运行、不能插话，打开会话时停止则暂停队列、把它留在队首。用户在已有引擎会话的对话里开始输入时，界面请求 `partners/warm` 提前打开会话，打不开不提示，由随后的发送说明原因。只点开对话不预热：Codex 会话同一时间只能由一个程序写入，打开就会占住它；新对话和待切换引擎的对话也不预热。插话直接进入正在运行的一轮；停止会中断这一轮并暂停队列，显式继续才投递积压的输入，其他插件转交的请求则被停止拿出队列（见「转交与队列」）；暂停而没有积压时，用户新发的一条视为继续，照常发出；连续 3 轮失败也会暂停队列。排队中的输入可以修改（含图片）或删除，已发出的不能。修改期间这条输入被**持有**：不投递，排在它后面的也不越过它，保存或取消后才继续；持有是 120 秒的租约，界面在编辑期间每 30 秒续一次，页面关闭、连接断开时到期自动放开。输入发出后在时间线里沿用它的 ID，所以拒绝修改时能分清「已经发出」（`input-sent`）与「已被删除」（`not-found`）。主任务的关联确实丢失时用条件写入补一条，并发恢复只得到一条。
- **对话被其他程序占用**（`thread-in-use`，2026-12-24 用户定）：消息留在队列，暂停原因是 `thread-in-use`，队列面板写明原因，给「重试」和「新开对话继续」，时间线不另写错误行；已经出队才被拒的一轮，由失败卡片给同样的两个动作。「新开对话继续」（`partners/continue`，协调器 `continueInNew`）在同一处新建任务：项目、伙伴、路由和审批方式照旧，名称是「原名称 · 续」，等待发送的消息连附件一起移过去。首行 `agent_switch`（`reason: 'continued'`）保存交接，并给出原线程记录文件的路径，让模型自己查摘要之外的细节；原对话保留引擎会话，写一行 `continued-in`，两边的标题可以互相跳转。从不自动执行。伙伴自己的聊天只有一条主任务，所以只有「重试」。
- **重建**只在引擎明确报告上下文超窗（`CONTEXT_WINDOW_EXCEEDED`，压缩补救之后仍失败）或这一轮因压缩失败而出错时进行：产品会话 ID 与时间线不变，换一条新的原生会话，旧的原生会话以 `history` 关联保留，时间线插入 `agent_switch` 行保存交接全文。失败的那条请求不会重发。交接在新的原生会话一建好就**预置**进去（DSH 引擎用 `agent.inject`，不唤醒 Agent），由下一轮带给模型，不论这一轮由谁开启：协调器投递的输入，或其他插件直接交给 Agent 的输入（Call 的语音任务，见「Vora 迁移与插件契约」）；用户消息仍是原话（KB-223）。待附加的交接由时间线推导（最后一条 `agent_switch` 之后还没有开启一轮的输入：用户消息或替用户转交的请求），Host 重启后重新预置。原生会话丢失时同样重建；有时间线而没有引擎句柄（迁移）时首轮也带交接。
- **交接文本**（`core/engine/handoff.js`）由代码从时间线拼出，不调用模型：最近一轮逐字，最多再保留 3 轮逐字，更早的每轮一行提要，放不下的只写省略了几轮。总长不超过 16000 字，标题、分隔、省略行与截断标记都计入；长度按 UTF-16 码元计（JS `length`），不少于任何口径的字数，截断不拆开代理对。有更早的轮次时，至少要给「更早的对话」标题和「另有 N 轮」留出位置；最近一轮在这之外放不下时只截掉中间、保留开头与结尾，交接正好占满预算。思考、旧交接和通知不进入交接。规则移植自 Cindy 的 agentHandoff（Apache-2.0，Copyright 2026 XD Inc.），代码为本项目重写。
- **DSH 引擎**用 `ctx.agents.create()` / `resume()` 驱动伙伴的 DSH Session，在未发布的 `setup` 里：挂载工作方式所用的预设（默认 `standard`），以 Agent 作用域的 `deployment:persona-prefix` 段注入伙伴身份（遮蔽预设自带的人格），以 `assistant:partner-memory` 段注入记忆说明、用户资料与 `MEMORY.md` 索引（没有伙伴的对话这一段只有用户资料，没填就没有），注册伙伴工具，并以 prepend 的应答者接管这位伙伴的审批与提问。审批与提问请求的中止信号是可选的，停止、重建或关闭时由引擎自己取消全部待答项（结论 `cancelled`），再释放 Agent；关闭中任何一步出错都不影响后面的步骤。身份与记忆每次请求都从文件重新读取，改 SOUL 或写入记忆后下一次请求就生效，不换会话。原生 Session 创建后即命名，不触发标题生成请求。
- **时钟**：每个伙伴会话组装时都挂上 DSH 自带的 `dsh-time-context`（按包名从 Host 自己的安装导入，与预设行同一种解析），配置与伙伴系统之前 Main 的预设相同（`refreshIntervalMs: 0`，KB-089）：每个模型步骤开始时追加一条持久的时间快照，含精确到秒的当前时间、这一轮输入所带的设备时区与距上一条消息的时长。所挂工作方式自己已组合这个插件（启用的预设行）时不再挂第二份。Host 取不到这个插件时会话组装失败（`clock-unavailable`），伙伴不会在不知道日期的情况下运行。时区随输入一起走：伙伴聊天（含产品页的伴随小窗）与 Call 沉浸体验聊天发送时带上浏览器的 `Intl` 时区，协调器把它规范成 IANA 名（非法的以 `invalid-time-zone` 拒绝，什么都不入队），存在排队项上（不进时间线行），投递与插话时以 DSH 浏览器提示的来源形状 `{ kind: 'user', rpcId, clientTimeZone }` 交给 Agent，快照据此按用户的时区显示，并要求模型按它理解没写时区的日期与时间；Call 转交的语音任务、插件通知不带时区，按 Host 时区显示并要求向用户确认，与旧 Main 相同。时钟只给当前时间：「任务」「一天的分界」（`dayStartsAt`）仍由「任务」自己的设置与工具读回，不进时钟（KB-226）。
- **全局记忆不进伙伴**：`dsh-base` 的 `agent-instructions` 给所有会话注入 `$DSH_HOME/AGENTS.md` 与项目指令链；伙伴的每一步都按消息来源（`agent-instructions`）把它们去掉，与所挂预设无关。关闭全局记忆不影响伙伴的 `memories/`。
- **伙伴工具**（`core/engine/tools.js`）在组装会话时绑定到一位伙伴，参数里没有伙伴 ID：`memory_list`、`memory_read`、`memory_write`、`memory_delete`、`memory_search` 只读写自己的 `memories/`，`history_search`、`history_read` 只检索自己名下的会话（主任务、`history` 等全部关联）。`self_profile` 与 `self_profile_update`（`core/engine/self-tools.js`，设置服务构造时经 `conductor.attachSettings` 交给协调器）让伙伴看到并修改设置里的自己：读取返回资料版本、名字、岗位、岗位职责、头像图片的绝对路径、模型路由（配置值，不证明本轮实际所用；思考档位与输入框显示的一致，没选过时给出型号自己的默认档位并注明来源）、快速模型、记忆开关、应用、技能与关联项目（应用开关和项目关联只读，由用户在设置里改），可选列出当前引擎下的模型和当前模型可选的思考档位；修改要带读取到的 `version`，每项都调用 `PartnerSettings` 现有方法，校验、版本与设置页刷新与用户自己改相同，头像接受图库 ID、`default`、`latest-image`（主任务里最近的一张图片：用户发来的，或伙伴自己生成的）或本机 PNG/JPEG/WebP 绝对路径（不跟链接、非阻塞打开、不超过 10 MB，图片在任何改动之前读好；超过 2 MB 的按下面「资料」里的规则缩小），模型只在当前引擎内换，后面的步骤失败时错误写明已生效的项。工具在边界上自行校验参数。执行时引擎交给工具「这次调用」（取消信号、调用 ID，以及按需读取所在轮次的 `turn()`），伙伴工具不需要轮次，产品工具靠它授权。记忆条目有四类可写的整理类型（`user`、`feedback`、`project`、`reference`，进 `MEMORY.md` 索引）和归档类型 `digest`（照 Cindy：存储、列出、可检索，但不进索引、不自动进提示词）。`memory_list` 默认列整理类型，按 `type` 列归档，每次最多 100 条；`memory_search` 按关键词检索全部类型。
- **翻译层**（`dsh/session-events.js`）把 DSH 会话事件变成时间线行：正文、思考、每个工具调用、工具结果；其他插件交给 Agent 的输入里，替用户转交的请求（`form: 'relay'`）是用户行（`source` 为插件、`content.via` 为插件名），插件通知（`form: 'notice'`，如迁移前 Main 里的通话转写、清空上下文提示）是 `notice` 行，时间、运行时、技能目录、召回记忆、交接等模型上下文不进时间线。压缩裁剪时 DSH 以 `surfaceOp: replace` 重写同 ID 的旧工具结果，时间线保留原文，重写不算新行（KB-222）。工具结果在会话格式 3 是一个 `tool-result` 块，格式 4 把调用 ID、错误标记和内容放在消息本身（KB-221）。
- 身份说明（`partnerPersona`，槽位 `partner.persona`）与记忆说明（`partnerMemory`，槽位 `partner.memory`）登记在 `prompts/rules.json`，可在设置中覆盖；SOUL、岗位（非空时在名字之后写「你的岗位是「X」。」）、岗位职责（非空时以 `<profile-description>` 放在岗位之后）与记忆索引是伙伴自己的资料，用户资料是全局的，都不是可编辑规则。头像、模型等其余设置不逐轮注入，由身份说明指向 `self_profile` 按需查询。
- 伙伴的技能、关联项目与模型选择见下文「伙伴设置」。
- **用户输入**存三部分：原话、图片引用与被引用消息的摘录（`{ messageId, role, text }`，取前 600 字）。图片归伙伴所有，按内容哈希存在伙伴目录的 `attachments/`（首张图片时才创建），PNG、JPEG、WebP、GIF，每张不超过 10 MB，每条最多 4 张。投递前先由引擎接收图片（DSH 引擎经官方附件库 `attachments.saveImages`），这一步失败时输入留在队首、队列暂停并记 `send-failed`；接收期间输入被修改或删除，则不按旧内容发出。模型读到的是引用块在前、原话在后；时间线与交接仍只用原话。

回归检查：`scripts/check-partner-core.mjs` 覆盖交接、工具隔离、队列、主任务恢复（多进程竞争）与适配层边界；`scripts/check-partner-engine.mjs` 在临时 `DSH_HOME` 中真实启动官方 Web Host（0.1.5-rc.2），用模型桩记录每个请求，跨两次 Host 启动验证上述行为。

### 伙伴聊天（重构第 1 期 P3）

伙伴的对话完全由插件界面呈现，只读伙伴消息库，不打开伙伴的 DSH Session（官方窗口打开它会让伙伴报 `native-in-use`）。对标 Cindy 的伙伴私聊：单栏居中的时间线，用户为右侧气泡；伙伴一侧是 IM 的样子，每句回复（含正在流出的和「正在回复」）左侧是 28px 的伙伴头像，正文在带细边的气泡里，气泡随内容定宽、不超过栏宽；工作过程、审批与提问的结果行和待处理卡片与回复同列缩进，不重复画头像（照 Cindy：身份标记只属于真正的那句回复）；停止、出错、换模型等宿主提示仍占整栏。本界面的记忆点是工作中的九格像素灯（与 Vora 运行中的伙伴同一盏）和可整条折叠的「工作过程」条。

- **入口**：面板注册在官方 `main` 键控槽位的 `assistant-partner` 键，Vora 点击伙伴时 `layout.selectPanel('assistant-partner')`；打开任意 DSH 会话时官方布局回到会话面板，聊天面板随之卸载。这条路不依赖任何界面补丁。没有选定伙伴时（例如面板被恢复）打开名册第一位。
- **侧栏**：「伙伴」只列 `partners/list` 返回的未隐藏伙伴（置顶在前），每行头像、名称、最近一句（Markdown 记号去掉）、相对时间，运行中的伙伴以九格点阵代替时间。头像见「伙伴设置·资料」；窄栏只放产品、「更多」与默认伙伴。全部伙伴用过的引擎会话（当前与 `history`，含隐藏伙伴的）从官方工作区树隐藏。
- **端点**（`dsh/partner-rpc.js`，同一 `/dsh-assistant` 通道）：`partners/list`、`partners/chat`（快照：最新 200 行、队列、待答项、流式中的文字与游标；带 `beforeSeq` 时取更早一页）、`partners/events`（长轮询）、`partners/send`、`partners/warm`、`partners/interrupt`、`partners/queue/hold|release|edit|remove|resume`、`partners/respond`、`partners/attachment`、`partners/plan/set`、`partners/plan/start`。参数多一个、少一个都拒绝。
- **实时**：Connection RPC 只有一问一答，界面以长轮询跟随协调器事件。游标带进程纪元与序号，每次最多等 20 秒；游标来自另一个进程或比保留的 4000 条事件更旧时返回 `reset`，界面重新读快照。快照先取游标再读库，在同一个同步段里完成，中间不会漏掉事件；页面不可见时停止轮询。
- **时间线编排**（`dsh/ui/timeline.js`）：用户与伙伴的话独立成行；相邻的思考、工具调用与结果合成一条「工作过程」；步骤清单、计划和计划的批准各自成项，批准算新的一轮（`opensTurn`）；「工作过程」，默认折叠，展开后每个工具还能再展开参数与结果；为进行中的调用作出的拒绝与回答归入那条工作过程但始终可见（审批行最多两行）；已批准的审批不出行，只计入那条工作过程的 seq，执行了什么由工具调用自己展示（2026-12-14 用户决定）。子 Agent 的过程（`content.agent`）归到派出它的调用下面，中间隔着伙伴的话也一样，这些行的 seq 计入当时的最后一项。其余审批、提问结论、停止、换型号、错误、重建分隔行单独显示。每一项都列出它展示的 seq，所有项连起来恰好是库里的 seq 顺序。
- **待答项**：审批卡（拒绝 / 允许 / 始终允许）与提问卡（选项为切换按钮，可另写回答，必须每题都有答案才能提交）显示在时间线末尾，作答后由结论行接替。提问的数据结构是插件自己的（`InteractionQuestion`），DSH 的 plan-review `intent` 目前按普通提问显示。
- **输入框**：与项目对话是同一套规格（[DESIGN §6.2](../../DESIGN.md#62-输入) 会话输入框）：20px 圆角（`--vora-radius-composer`）的薄档玻璃，工具栏顺序相同，加号与工具栏圆钮显式写 `corner-shape: round`。Enter 发送、Shift+Enter 换行、输入法组合中的 Enter 不发；可加图片（选择或粘贴）与引用；发送后立即清空，失败且没有新输入时把草稿放回。上层是文字，下层是工具栏，两层常驻、不随焦点收放（KB-235）：左下是「添加」（加号），右下是「语音输入」和主按钮，右上是放大按钮，放大后 Esc 可缩小。加号和手打 `@` 打开的是同一个面板实例（`composer-tools.js` 的 `AddPicker`，照 Cindy 的统一建议面板，带搜索框）：在输入框里打出一个独立的 `@` 时，面板弹出、焦点移到它的搜索框，后面打的字都进搜索框；选中的引用替换这个 `@`，选动作时 `@` 被去掉，不选就关闭（Esc、点外面）时 `@` 原样留下，焦点和光标回到 `@` 之后。词中间的 `@`（如邮箱）不触发。什么都没打时分两组：「添加」里是「添加文件、图片或视频…」，「目录」里是伙伴已关联的项目（选中即写入整个目录的引用 `@项目名/`，悬停或高亮时出现 × 取消关联）和「添加目录…」；打了字就只列关联项目里匹配的文件和文件夹。从加号选中的引用写到草稿末尾。「添加文件、图片或视频…」打开本机的文件选择（不限类型，同 Cindy）：PNG、JPEG、WebP、GIF 且不超过 10 MB 的作为图片（模型能看），其他文件原样存进伙伴目录的 `files/`（按内容哈希，单个不超过 20 MB，一条消息最多 10 个，受聊天 RPC 的 base64 传输所限），发送前经 DSH 的 `attachments.saveFile` 原样保存，模型收到的是 DSH 生成的说明：文件名、大小和只读副本的路径，用文件工具去读（Cindy 的做法是附上本机路径，浏览器里拿不到路径，所以改走 DSH 自己的文件附件）。「添加目录…」调用宿主的 `directoryPicker`（只支持弹出本机系统选择框的 native 能力），选中的文件夹经 `workspaceRegistry.create` 登记为 DSH 项目（已登记的沿用原记录）再关联，端点 `partners/projects/pick`；取消选择什么都不变。面板样式照 Cindy 的毛玻璃菜单：宽 480、内边距 6、圆角 12、1px 描边、背景半透明加 6px 模糊；分组标题 24px 高、12px；行高 36（文件与目录 44）；整块面板只有一层悬停高亮，跟着离指针最近的行或键盘高亮的行滑动（`menu-highlight.js`，移植自 Cindy），所在行字重变 500。主按钮跟着草稿变：草稿为空时是语音通话，有内容时是发送（运行中发送即排队，编辑时是保存），草稿为空且一轮正在运行时是停止。语音输入与语音通话目前只预留按钮，点击提示「还在接入中」。「添加」右边是型号选择和思考强度两个控件，见「伙伴设置」的模型一条；审批方式在工具栏右侧。队列在输入框上方：每条可编辑（回到输入框里改，含图片与引用）或删除。停止后显示「已暂停，N 条等待发送」与「继续发送」。同一伙伴的发送按书写顺序逐条到达 Host。草稿按伙伴存在聊天状态里，切换伙伴或面板卸载再回来都还在；刷新页面会丢。
- **`/` 与 `@`**：在一个词的开头写 `/` 列出伙伴开着、且用户可以用 `/名字` 调用的技能（自有与共享，名字须符合 `dsh-tool-skill` 的手势语法，否则写了也不会加载）；写 `@` 列出关联项目各文件夹里的文件和目录（`partners/folders/files`），末尾一行「关联项目…」打开设置的「环境」页。光标处的词就是查询：文件名以它开头的排前面，再按路径长短。上下键移动、Enter 或 Tab 选定，选中项替换这个词：技能写成 `/名字 `，文件写成 `@文件夹名/相对路径 `（目录以 `/` 结尾）。Esc 只关掉列表、不动草稿。列表是 Base UI 的 Autocomplete 套在输入框上：列表关着时按键与输入全归输入框（Base UI 自己的处理会在 Esc 时清空文本、在 Home/End 时跳过整段），开着时由 Base UI 移动高亮与选定。每次打开都重读技能或文件，设置里的改动下一次就生效。文件列表按文件夹平分 2000 条的上限，广度优先、深度至多 8 层，只进真实目录（链接既不列也不跟），跳过 `.git`、`node_modules` 和常见构建目录，管道、套接字等非普通文件不列也不打开。
- **上下文压缩**（`/compact`，只在普通对话和项目对话里；伙伴自己的聊天在空闲时自动整理，见 [伙伴聊天](../partner-chat/README.md#整理较早的聊天)）：`/` 列表分成「命令」「技能」两组（Base UI Autocomplete 的 `Group` 与 `GroupLabel`，组间一条分隔线，方向键跨组移动），命令组在上，只在草稿开头的词里出现，有 `/plan`（「计划模式」）和 `/compact`（「上下文压缩」）；同名技能不再列出，没有条目的组不显示。草稿只有 `/compact`（没有图片、引用，也不在编辑排队消息）时按 Enter 执行命令、不当消息发出，草稿立即清空，失败写在聊天的提示条里。协调器的 `compact()` 只在两轮之间执行，这一轮没结束时拒绝（「这一轮还没结束，结束后再压缩」）。引擎声明 `nativeCompaction` 时调用句柄的 `compact()`：DSH 引擎执行这条原生会话自己的 `/compact`（`commands.execute`，压缩服务在 Agent 作用域里，插件取不到），模型把较早的历史写成摘要，原生会话 ID 不变，下一轮不带交接；执行期间聊天显示为运行中（`status` 事件），`partners/chat` 的 `compacting` 为真，对话末尾是「正在压缩上下文」，消息只能排队、不能插话（`queue.steerable` 为假）；主按钮可以停止，停止后返回 `stopped: true` 并记一行「已停止这一轮」而不是错误；成功后时间线多一行「已压缩上下文，较早的对话由摘要代替」，没有可压缩的历史时什么都不记。DSH 命令只返回文字，失败按它的固定文案对照成中文（`COMPACTION_FAILURES`），对照不上的原样显示。引擎没有自带压缩时，按时间线重建原生上下文（交接原因 `compact`，分隔行「已重建上下文：上下文压缩」）。排队的输入不会自动发出；从没开始过的伙伴返回 `{ compacted: false }`。端点 `partners/compact`。它取代了设置管理区原来的「重启伙伴」（`partners/restart` 已删除；旧时间线里原因为 `restart` 的分隔行仍显示为「重启伙伴」）。回归：`check-partner-settings.mjs` 在真实 Web Host 上核对拒绝、原生压缩、停止压缩与之后的一轮，并在 jsdom 中走一遍 `/comp` → Enter 选中 → Enter 执行；`partner-settings-contracts.mjs` 覆盖没有自带压缩时的重建。
- **计划模式**（2026-12-26，`core/engine/plan.js`，界面见 [DESIGN.md §7.7](../../DESIGN.md)，方案见 [plan-ui](../plan-ui/README.md)）：
  - 开关存在对话的路由上（`plan`：`true` 开，`false` 曾开过，没有就是从没开过），下一条消息生效；从没开过的会话不改动引擎的任何设置。伙伴自己的聊天没有计划模式。换到没有计划模式的引擎时关掉。
  - 引擎写出计划后，协调层把它存成一行 `plan`，并把全文写成 Markdown，放在这个对话自己的 `plans/` 里，不进项目文件夹。批准前改的计划写回同一个文件；批准之后再出的计划是新文件。
  - `partners/plan/start` 只认最新、还没批准的那份计划。它关掉计划模式，记一行 `plan-approved`，再把计划全文随批准一起发给模型，所以中途换过引擎也能执行。
  - 规划期间用最严的审批档，批准后恢复用户选的那一档。「不改文件」主要还是靠引擎自己的提示词，不是保证。

  | 引擎 | 进入和退出 | 计划从哪来 |
  | --- | --- | --- |
  | Codex | 每轮带 `collaborationMode` | `plan` 条目 |
  | Antigravity | `session/set_mode` | 会话目录里的 `implementation_plan.md` |
  | OpenCode | 会话模式 `plan` / `build` | 我们提供的 `present_plan` 工具；模型不调用就没有计划卡 |
  | DSH | 原生会话执行 `/plan`、`/plan off` | `exit_plan_mode` 的 `plan-review` 问题 |

  回归：`check-partner-plan.mjs`（前三家的假程序各走一遍出计划、修改、批准）、`plan.test.mjs`、`packages/runtime-adapter/index.test.mjs`（DSH）。
- **提示词建议**（移植自 Cindy 的推荐提示词；`core/engine/suggestion.js`）：所有对话都有，开关在「设置 · 对话」，默认开，关掉后已显示的建议立即消失。一轮正常结束（`turn-end` 为 `completed` 且没有故障）后，conductor 在内存里记下当时最新一行的 `seq`。之后只要出现新行、一轮在运行、有待处理的审批或提问、有将要自动发出的排队输入（暂停的队列不算）或伙伴已暂停，这一轮就不再有建议；Host 重启后也不会为旧轮补生成。第一次对话里由产品写好的建议不靠模型，重启后仍在（见 `docs/onboarding`）。输入框为空（没有文字、图片、引用，也不在编辑排队消息）且这一轮已结束约 500ms 时，客户端调 `partners/suggestion`；同一轮所有窗口共用一次请求，结果只存在内存里，生成前后都再核对一次这一轮仍是最新。请求走伙伴的快速模型（见「伙伴设置」的快速模型一条）的 `engine.completeText()`：只带一条 user 消息，没有历史与工具，`maxTokens` 96，12 秒超时；型号有不推理的思考档位（`none`、`off`、`disabled`、`minimal`）时选它，没有时按型号自带的输出预算。素材是最近 3 轮里用户与回答的文字：用户每条截到 400 字，回答每条保留开头 40% 与结尾 60%（共 600 字），合计超过 2000 字时从最旧的一侧截掉；再附上工作目录，并照 Cindy 的提示词要求只给一句 140 字以内的中文。超时、传输中断、空回复、429 与 5xx 隔 1.5 秒重试一次；其他失败、多行或过长的回答都不显示，也不换成默认文案。界面：建议画在 placeholder 的位置，用 placeholder 的颜色，后面跟一个可以点的「Tab」键帽；它浮在输入框上，不进草稿，打字时隐藏、清空后重新出现。有几条时（返回里的 `more`，现在只有第一次对话会给）用打字机效果一条接一条轮播，Tab 填入正在出现的那一条，指针停在键帽上时不切换；减少动效时整条切换。Tab（不带修饰键、不在输入法组字时）或点键帽把它填进草稿，用掉后不再出现；输入框为空时按 Enter 直接发出建议；主按钮仍是语音通话。回归：`check-partner-suggestion.mjs`（资格规则、截断、去重、迟到作废、重试分类、jsdom 中的输入框交互），`check-partner-engine.mjs` 在真实 Web Host 上核对一次请求、无工具、预算 96、时间线不变。
- **修改排队项**：点「编辑」先请 Host 持有这条输入，成功后输入框换成它的内容，原来输入框里没发的草稿先收起，修改结束（保存成功、取消、删除这条）时放回。同一时间只改一条，其他条目的编辑按钮不可用。保存失败（如连接中断）时编辑保持打开，可以再保存；Esc 与「取消编辑」放弃修改，排队项保持原样。这条输入在编辑中离开了队列（租约到期后被发出、在别处被删除）时：没有改动就关闭编辑并提示「这条消息已经发出 / 已被删除」；有改动就保留在输入框里，顶部写「原消息已发出（已删除），修改可作为新消息发送」，发送即作为新消息，只有「放弃修改」按钮能丢掉它（Esc 不丢）。
- **引用回复**：悬停或聚焦消息出现「引用回复」，引用块显示在气泡顶端（带图片的消息先写图片张数，模型读到的引用块同样带上），点击跳到原消息并短暂描边；原消息早于已载入的行时先逐页载入，找不到就提示「原消息已不在这段对话里」。
- **焦点**：不画焦点环（U-034，KB-213）；文本输入框聚焦时只把 1px 边线换成 muted，会话输入框本身聚焦时边界不变。Vora 侧栏与伴随小窗相同。聚焦中的控件消失时（作答后的卡片、删掉的排队项）焦点交给输入框；本轮结束时停止按钮原地变回通话按钮，焦点留在按钮上，不落到页面（KB-175 补充）。暂不可用的按钮用 `aria-disabled`，不用原生 `disabled`（KB-168）。
- **加载与滚动**：打开伙伴时先用名册里的名字和头像，快照到来前在时间线里显示「正在读取对话」（300 毫秒后才出现，快的时候不闪）。处在底部时，新内容、窗口缩放、输入区变高或图片载入都保持贴底；滚动区关闭浏览器的滚动锚定，只有用户自己的滚动改变是否贴底（KB-215）。
- **样式**：令牌层为面板根 `.dshp-partner-panel` 的 `--pc-*`，全部映射到 DSH alias 或 `--sdsh-*` 契约；页面读 `--sdsh-page-*`，顶栏读 `--sdsh-bar-*` 并避让窗口 chrome；正文字号读 `--dsh-content-font-size`，栏宽读 `--dsh-chat-content-width`，气泡与输入卡读官方 `--dsw-specific-bubble`、`--dsw-specific-input-major`。Tooltip 为包内 Radix 包装，图标为 Hugeicons。

回归检查：`scripts/check-partner-chat.mjs` 用脚本引擎驱动真实的伙伴库、协调器、事件流与端点，并在 jsdom 中挂载生成的 `client.js`，覆盖图片归属与链接拒绝、引用、挂接前入队、排队修改与删除、暂停与继续、接收图片期间被改的输入、编辑持有（本轮结束、接收图片期间开始编辑、取消、删除、租约到期）、长轮询与 `reset`、名册与隐藏、时间线逐行对账，以及界面上的流式、折叠、排队编辑（含图片）、编辑中本轮结束（续租超过租约长度）、保存失败后重试、取消、编辑中被发出后改动留作新消息或放弃、保存晚于发出、审批与提问、停止、引用（含跳到未载入的原消息）、焦点来源、加载中的名字和重新挂载后的逐行一致。`scripts/check-partner-engine.mjs` 另在真实 Web Host 中验证图片经官方附件库到达模型、引用块在原话之前、提问以插件结构到达界面。人工预览：`scripts/preview-partners.mjs` 在调用方的隔离副本上启动带 dsh-assistant、dsh-theme 与模型桩（`scripts/partner-model-stub.mjs`，以 `#慢`、`#思考`、`#审批`、`#提问` 触发对应行为）的 Web Host。

### 任务

任务是插件唯一的产品对象（[伙伴规划 §4.3](partners-plan.md)）：伙伴任务是伙伴的主任务；普通任务是用户自己用某个引擎干的活，带文件夹的是项目任务，不带的是对话任务；只有交给伙伴的项目任务才有伙伴身份、记忆和伙伴工具。宿主自己的会话不是任务，侧栏不再列出。

- **数据**：普通任务是伙伴库 `sessions` 里的一行，另在 `tasks` 登记种类（删任务即级联删除）。项目任务的 `working_dir` 存项目的绝对路径；对话任务为空，引擎的工作目录是插件建的 `dialogues/<UTC 创建日期>/<sessionId>/`（`0700`，首次用时建）。附件和写给引擎读的文件在 `tasks/<sessionId>/`，不写进项目。删除任务连同时间线、`tasks/<sessionId>/` 和对话目录一起删，项目文件夹不动；删除确认按种类写明这一点。标题取第一条消息的第一行（最多 80 字），可在任务顶栏改名；在那之前引擎会话以「新任务」命名（DSH 拒绝空标题）。
- **命名**（`core/engine/title.js`）：对话先用用户的第一行字（最长 40 字）当标题，第一轮正常结束后由快速模型起一个 24 字以内的名字，发 `title` 事件更新标题栏和侧栏。只有寒暄、还看不出主题，或请求失败时，留到下一轮再试，最多看前 3 轮。标题只要不再是第一行字，就当作用户自己起的，不再改。伙伴自己的聊天不命名。
- **查看上下文**（`core/engine/message-context.js`）：用户消息下面的按钮打开右侧「上下文」标签，列出模型回答这条消息时读到的内容，只读。Vora 拼进去的部分（人格、记忆、档案、规则、工具、技能、交接、时间、附件和原话）在消息送出时写进这个对话附件旁的 `contexts.jsonl`，同一段文字只存一次，随对话删除；写入失败只影响这个视图，不影响发送。引擎自己的部分在打开时才读它的会话记录：接口是可选的 `Engine.readContext(nativeId, input)`，DSH 读事件日志，Codex 读 rollout，Pi 读会话文件（它不存我们的消息 ID，按原话和时间定位）；混在同一段文字里的内容按已存的原文拆开，各归各名。OpenCode 和 Antigravity 没有接，只显示 Vora 的部分，并在顶部说明。引擎列了工具表而 Vora 的工具不在里面时（Codex 按需加载 MCP 工具），标「按需加载」且不计 token。取不到的不猜：Codex 的思考是加密的，不列。总数是引擎报的首次请求用量，各段是估算。端点是 `partners/context`，不向手机开放。
- **端点**：会话与输入框相关的端点（`partners/chat`、`events`、`send`、`warm`、`interrupt`、`queue/*`、`respond`、`attachment`、`suggestion`、`compact`、`clear`、`model`、`model/describe`、`model/set`、`skills`、`folders`、`folders/files`）一律以 `chatId` 指定，可以是伙伴 ID 或任务的会话 ID；协调器 `conductor.chat(chatId)` 统一解析出 `{ partnerId | null, sessionId, workingDir, filesDir }`。`partners/chat` 对任务返回 `task: { id, kind, title, project, running, engine, updatedAt, preview }`。任务的管理端点是 `tasks/list`（只列写过消息的任务，最近活动在前）、`tasks/draft { workingDir?, engine? }`（新对话的草稿：带已登记的 `workingDir` 是项目任务，不带是对话任务；返回这一种类、这个文件夹里还没写过消息的最新任务，没有就按默认引擎新建；带 `engine` 且与草稿当前引擎不同时登记一次待切换）、`tasks/rename { sessionId, title }`、`tasks/delete { sessionId }`、`tasks/assign { sessionId, partnerId }`（给项目任务关联伙伴，`null` 取消关联；没关联的伙伴同时关联到项目；返回任务摘要。任务摘要的 `partner` 是现在做它的伙伴，没有时为 `null`）。`projects/update` 与 `partners/projects/set` 解除关联时，先把这位伙伴在该项目里的任务交还 Agent 再返回。
- **引擎**：模型选择器列出所有可用引擎的模型。同引擎换模型下一轮生效；选另一引擎的模型只登记在会话的待切换上，下一条消息发出时关闭旧引擎、新开目标引擎的会话、插入 `agent_switch` 行并把交接放在这条消息前面，与伙伴相同。换人（`agent_switch` 行的 `reason: 'partner-change'`，`cause` 为 `chosen`、`unlinked` 或 `deleted`，`from`、`to` 是当时的伙伴）走同一套交接。没有交给伙伴的任务在 DSH 上用 `standard` 预设，保留全局 `AGENTS.md` 和项目说明链，不挂伙伴的人格、记忆、伙伴工具与伙伴技能；在 Codex 上不带 `developerInstructions`、不挂 `vora_partner` MCP。`@` 引用以任务的工作目录为基准（`@./README.md`），目录固定、不能加减。
- **新对话**：新对话就是新任务的草稿。宿主的输入卡、上下文行和输入坞在首屏隐藏，原位换成任务的输入框（`conversation.hero.options` 槽位随首屏挂载，按渲染器的槽位锚点找到宿主的输入卡所在的栈，标 `data-dshp-home="task"`）。输入框顶部是「在哪里工作」：第一项「对话」，然后是宿主登记的项目，最后「添加文件夹…」（`uiWorkspace.pickDirectory` 选目录后经 `workspaces.create` 登记到宿主，再选中它）；项目是 Git 仓库时旁边是分支选择。下面是该文件夹草稿（`tasks/draft`）原样的输入框，型号与推理强度照常可选。草稿从用户最近一次的选择开始：引擎、型号、思考档位和审批方式（见「默认模型」）；还没选过时跟随默认模型，默认引擎列不出型号（没登录、没配密钥）时改开到第一个列得出的引擎上，都列不出就留在 DSH（[KB-309](../Knowledge/development/knowledge-base.md)）。第一条消息发出才算有了任务（`TASK_WRITTEN`：已有消息，或有消息等着送出，所以引擎会话打开期间已经列出，此时点「新对话」得到另一份草稿）：侧栏列出并打开它；消息落库前读到的列表也保留它。草稿准备失败时输入框位置是一行原因和去设置·模型引擎页的按钮。
- **侧栏**：插件的导航取代宿主的工作区树（同一槽位、同一份 store 与 inject）。「项目」列宿主登记的文件夹，每个下面是它的任务，悬停出现「在 X 里新建任务」；文件夹已从宿主移除、仍有任务的，排在后面照样列出；组头的「添加文件夹」登记文件夹并在里面开新任务。「对话」列不带文件夹的任务，组头「+」开新对话。顶部「新对话」与快捷键开对话任务。
- **入口契约**：`assistantTasks.startNew({ engine? })`（`version: 1`）回到新对话，草稿按该引擎起步；宿主此刻不允许开新会话时拒绝。dsh-vora 首屏的「用本机 Codex」用它传 `engine: 'codex'`，本插件没运行时改开设置·模型引擎页。

回归检查：`check-partners.mjs` 覆盖任务的建立、草稿、列表顺序、改名、两种删除与目录，以及版本 1→3、2→3 迁移（Codex 会话成为项目任务并搬文件，伙伴补登待切换）；`check-partner-codex-switch.mjs` 在真实 Web Host 与假 app-server 上跑项目任务 Codex→DSH→Codex（DSH 上有项目说明、没有伙伴身份）和对话任务；`check-assistant.mjs` 覆盖导航第 3 版与迁移、侧栏两组、`assistantTasks`、新对话目标与文件夹选择。

### 新建伙伴与伙伴设置

2026-12-23 起由客户端 `apps/client/partners/` 实现，业务规则仍在 `core/engine/settings.js`。新建和设置都是居中弹窗，点遮罩、Esc 和右上角都能收起，新建填过内容时先问（[DESIGN §6.8](../../DESIGN.md)）；设置与应用「设置」同款，左侧导航是资料、环境、能力、模型、音色、记忆、聊天记录、高级八页。

- **新建**：「伙伴」标题右侧的加号打开。一张表填头像（随机预选一个图库头像）、名称、岗位、岗位职责、性格、音色、项目、能力、工作模型，只有名称必填，⌘/Ctrl+Enter 或「创建」提交。能力收成一行「3 个应用、6 项技能、4 个连接器」，默认全开，点开在同一弹窗里逐个开关，Esc 先退回表单。「模型」是一行：引擎、型号、思考强度、工作方式（引擎没有的不出现），预填新任务会用的那个；换引擎时跳到该引擎的默认型号，换型号时回到它的默认思考强度。快速模型默认开启，不在这里问。`partners/create` 一次写入全部内容，任何一项不合法就什么都不建。名字按 NFKC、去首尾空格与不可见字符、忽略大小写判重，被拒时在名称处写明「已有同名伙伴」，其余内容保留。性格是一行「已填写 / 未填写」，点开在同一弹窗里写；它随 `partners/create` 的 `soul` 写进 `SOUL.md`，留空就用包内缺省身份。音色也是一行，点开试听、选择四个语音消息音色；没选过就跟着头像走（规则见[语音消息](../voice-message/README.md#音色)），这台电脑不能合成语音时不出现。
- **模板**（2026-12-24 用户定）：「创建」左边的「模板」打开 21 位预设伙伴，按创作、运营、开发、助理四组排列，可以搜索；右侧是选中那位的开场白、擅长、适合、性格和说话习惯。「使用模板」把名称、头像、岗位、岗位职责（取自「擅长」）和性格填进表单，已选的项目、能力、模型和自己选过的音色不变，填好后都能改；Esc 只关模板。模板只是表单的初值，伙伴不记录它来自哪个模板。内容在 `apps/client/partners/templates.mjs`，ID 与图库头像一一对应；人格里不写自己的名字，因为名字可以改，而且 prompt 另外会给；人格里的「你」指伙伴自己，不用来指用户。开场白只在模板里展示，不会作为消息发出。
- **资料**：头像、名称、岗位、岗位职责与「性格与说话习惯」（`SOUL.md`）。岗位是一行文字，最多 40 个字符，存 `job_title`；岗位职责最多 500 个字符，存 `description`，2026-12-27 前叫「简介」，原有内容照旧保留、岗位留空。两项都可以不填。还是包内缺省身份时性格一栏显示为空（那段文字是写给模型的），清空就恢复缺省。头像可选默认样子（Vora 为她的头像，其他伙伴为中性占位）、图库头像之一（`avatar` 存 `gallery:<id>`），或上传 PNG、JPEG、WebP（不超过 10 MB，与聊天图片相同）。存下的头像不超过 2 MB：更大的图由 Host 交给 DSH 附件存储按发给模型的方式重新编码，长边最多 1024 像素、1 MB（`dsh/image-fit.js` 的 `fitAvatar`，KB-253），伙伴生成的大图因此也能直接当头像；DSH 没有附件存储时超过 2 MB 的图被拒绝。图库是单选的切换组（Radix ToggleGroup，`role=radiogroup`）：每项只有图片，悬停或键盘聚焦时用 tooltip 显示名称（「阿柴」「默认头像」「上传的图片」）；方向键只移动焦点、不保存，空格或回车才选定，每次选定一版资料；选中的一项除描边外另带对勾，不会与旁边一项的焦点环混淆（KB-219）。上传的图片按内容哈希存在伙伴目录的 `avatars/`（首次上传才创建），`avatar` 存 `upload:<sha256>.<扩展名>`，只保留当前那一张，换成别的头像时删除。图库是 21 位预设伙伴的头像（13 个人物、8 只动物，256px WebP，2026-12-24 替换原来的五只小动物），源图、来源记录和裁切脚本在 `scripts/partner-gallery/`，脚本里的名单决定收录、裁切范围和显示顺序；那五只的源图还在目录里，没有收录。加头像时把图缩到 1024px 放进去，在 `prompts.md` 记下来源，再运行 `build.mjs`（需要 `cwebp`），产物是 `core/partners/gallery-faces.js`。已从图库移除的头像不改用户存下的值：`shownFace` 按那个 ID 固定换成现有的一张，界面、选择器和给模型看的文件一致。Vora 的头像与图库头像的唯一真源是 `core/partners/avatar-gallery.js`，界面显示它、Host 在 `self_profile` 读取时把当前那张原样写进 `avatars/`（Vora 为 `eva.webp`，图库头像为 `<id>.webp`），供模型用自己的看图工具打开（DSH 的 `read_image`、Codex 的 `view_image`）；换头像时与旧上传一起清掉，下次读取再写。侧栏与聊天经 `partners/avatar` 读取上传的图片，每个值每页只读一次；读到后同一页里后来挂载的头像（聊天里的每句回复）首帧就是图片，不先闪占位。
- **保存**：没有整页的保存按钮，规则见 [DESIGN §6.7](../../DESIGN.md#67-设置页)。会产生新版本的文本在点「保存」、离开字段、换页或关闭弹窗时保存，不按停顿保存，否则一句话会留下好几版。改动排队逐个写入，带读到的资料版本；别处改过时拒绝，载入最新内容，正在写的文字留着，再保存一次即可。
- **环境**：伙伴与项目多对多关联，存在 `partner_projects`（伙伴、项目两列外键，任一方删除时关联随之删除）。伙伴能读写关联项目的所有文件夹，工作目录仍是自己的 `workspace/`；文件夹之外的写入按审批方式处理。协调器把文件夹清单作为 `writableRoots()` 交给引擎：DSH 用 `sandboxPolicy.registerWritableRoot` 逐个放行，Codex 写进 `workspaceWrite.writableRoots`，Antigravity 随会话传入。关联、项目文件夹或归档状态变化后，下一轮起按新清单执行，模型输入的 `<linked-projects>` 同步更新；归档的项目不给任何文件夹，恢复后自动回来。项目设置里的「伙伴」栏改的是同一份关联，侧栏项目行显示关联伙伴的头像。伙伴自己不能增减关联。第 5 版之前按单个文件夹记在 `workbench.json`：升级时每个文件夹换成只含它的项目，没有就用含它的项目，再没有就新建一个，提交后删除旧文件；读不懂的旧文件原样留着，不产生关联。
- **能力**：分「应用」「技能」「连接器」「系统」四类（「系统」是 2026-12-27 用户定）。「系统」是 Vora 自己给伙伴的能力，现在有「拉群」「新建对话」「新建项目」「新建伙伴」「设定时任务」（见[定时任务方案](../scheduled-tasks/README.md)）。每一项三选一：「关闭」「先问我」（默认）「始终允许」，后两档和请求卡片上的说法一致；关闭后伙伴拿不到这项工具，还没回答的请求随之失效。存在 `system_json`，不产生资料版本，新建时用 `partners/create` 的 `system` 一起设好。流程和加一项的步骤见[系统能力](system-abilities.md)。记忆、任务这类不用用户选的不列。前三类关掉的记在资料能力的 `apps.disabled`、`skills.disabled` 与 `connectors.disabled`，所以后来出现的默认是开的；「全部开启 / 全部关闭」一次只产生一版资料。应用一个一个开关，关掉后它的工具和自带技能都从这位伙伴的会话里撤走，不分只读和可写。技能列出伙伴自己的（可删除）、已开应用自带的和共享的。连接器列出设置里添加过的，写工具数或未连接的状态，添加和管理在应用设置里，规则见[连接器](#连接器)。引擎自带的工具不算能力，不在这里显示。DSH 引擎在伙伴 Agent 自己的技能层注册一个提供方：列出开着的自有技能，并用模型和用户都不能调用的同名条目遮住关掉的共享技能，所以下一轮的技能目录与 `skill` 工具都随之变化（KB-217）。
- **伙伴聊天里不选模型**（2026-12-23 用户定）：模型是伙伴的设置，不属于这次对话，而且开着「快速回应」时回答的不是工作模型。所以伙伴自己的聊天里，`ModelControls` 带 `picker: false` 和 `permission: null`，两样都不显示：模型在伙伴设置的「模型」页改，审批方式在「能力」页改（2026-12-28 用户定）。时间线照旧写入 `model-change` 和 `engine-switch` 行（交接要用），客户端用 `withoutModelNotes` 不显示。换工作模型时会让快速模型重新解析，没单独选过的就跟到新引擎。下面两条讲的工具栏选择器、确认框、登记提示和分隔行，只用于项目对话和普通对话。
- **模型**（输入框工具栏）：对标 Cindy 的统一模型选择器（Cindy 仓库的 `model-selector-unified.md`），型号和思考档位在输入框边随手换；伙伴设置的「模型」页改的是同一条路由。型号和思考强度是相邻的两个控件（2026-12-28 用户定，取代 2026-12-21 的合在一起），在「添加」右边。思考强度是滑杆（`ui/effort.js`，规格见 [DESIGN §6.2](../../DESIGN.md#62-输入)），改的是当前型号的档位，选回默认档位就是不带档位。型号的触发器显示型号名，点开是本包基于 Base UI Combobox 的模型面板，紧贴触发器上方弹出：顶部搜索（搜所有来源的型号名、来源名与描述，不受左栏选中项限制），左栏是「最近 / 收藏 / 全部 / 各来源」，每项前有 16px 单色图标：来源用各家自己的标志（Antigravity、OpenCode 用程序的，认不出品牌的密钥用钥匙）。DeepSeek 账号的来源叫「DeepSeek」，官方密钥的叫「DeepSeek API」；自己添加的提供商各是一项，名称是添加时填的，里面是当时填的模型，右侧每行写型号名、星标和第二行的描述（混排的列表里换成来源名）；打开时当前型号高亮，↑↓ 选、回车确认、Esc 关。档位用 `partners/model/describe` 只读当前型号的，没读到时滑杆不出现，打开面板会再读一次。「收藏」和「最近」（最近选过的 5 个，选定即记，被拒的不记）描述的是用户的习惯，所有伙伴共用一份，存在插件数据目录的 `model-picks.json`（`core/engine/model-picks.js`），随 `partners/model` 一起返回，星标走 `partners/model/favorite`（只收当前目录里有的型号，取消收藏总能成功）；来源不再列出的型号留在文件里，面板不显示；文件读不懂时按空处理，下一次改动整体重写。没有选过时显示所在引擎的默认型号。直接点型号行不带档位，用这个型号自己的默认档位（`partners/model/describe` 的 `defaultEffort`）；点当前型号什么都不改。伙伴自己用 `self_profile_update` 换了型号或档位时，工具栏随时间线里的换型号提示重新读取，之后在工具栏改档位从新型号出发。选定后写入主任务的路由与资料能力里的模型链（本期只有一项），从下一次模型请求起由该型号回答：主任务和原生会话都不换：Desktop 0.2 起的 DSH 在每一步开始前定下模型，DSH 引擎在选定时、每轮发出前和压缩前用 `agent.model.select()` 记下伙伴当前的路由，下一步就由新型号回答；Web 0.1.5 没有这个接口，改为在伙伴 Agent 上挂 `agent/request` 瀑布，每次请求按当前路由改写 provider、model 与思考档位（KB-216、KB-252）。伙伴正在回复时也可以换，包括伙伴自己用 `self_profile_update` 在这一轮里换。来源、型号或档位真的变了，时间线就由 Host 插一行「之后由 型号名 回答（思考强度 档位名）」（`notice`，`content.kind` 为 `model-change`，记下当时的显示名）；选回当前值、被拒的选择与工作方式的更换都不插。这一行和其他 `notice` 一样不进交接，也不进模型输入。价格档与在设置里改每个型号的默认档位还没做。
- **审批方式**（输入框工具栏右侧，伙伴自己的聊天在伙伴设置的「能力」页；2026-12-14 用户决定照 Cindy 做三档）：会话不问就能做到哪一步，是路由的一个字段 `permission`（`core/engine/permissions.js`），伙伴和任务都有，按对话保存；新对话沿用用户最近一次在对话里选的档位，包括「完全访问」，沿用时不再确认（2026-12-24 用户定），引擎不提供那一档时按 `ask`。三档是「请求批准」（`ask`，默认，存成不写该字段）、「帮我批准」（`auto`）、「完全访问」（`full`）；下拉每项是图标（锁、盾、带警示的盾）、名称和一句它允许什么，触发器上也带当前档的图标。每个引擎用 `permissionModes()` 报告当下能提供的档位，只有一档时不显示控件；不在项目里的新对话没有可越界的工作区，档位是 `ask` 时也不显示控件，已经放宽的档位照常显示；路由里写着引擎当下提供不了的档位时按 `ask` 运行，不会因此放宽。进入「完全访问」每次都先确认（Cindy 规则，不提供「下次不再提醒」），其他档位直接生效；开着完全访问时工具栏上的档位名用警示色。换档在时间线记一条「审批方式改为「完全访问」」这样的分隔行，原生会话不重建。伙伴正在回复时换档，这一轮能换的立即换；换不了的这一轮仍按原来的档位跑完，分隔行写成「审批方式改为「完全访问」，下一轮生效」。已经弹出来的批准，和换档那一刻 Codex 正在生成的那一步，不受换档影响，仍由用户回答。换到另一个引擎的模型时档位回到 `ask`；还没写过消息的新对话例外，仍用最近一次选的档位。伙伴自己的工具改不了档位。
  - **Codex**：`ask` 是越界询问、用户审批、工作区可写，在工作区里删文件不询问；`auto` 沙箱不变，审批交给 Codex 自带的审查器（`approvalsReviewer: auto_review`），只有 ChatGPT 登录才提供；`full` 是不询问、无沙箱。策略随 `thread/start` 和 `thread/resume` 下发，换档后在下一轮之前重新加载线程；正在跑的这一轮在「请求批准」和「帮我批准」之间互换时，用 `turn/settings/update` 立即换审批人，进出「完全访问」要换沙箱，只能等下一轮（[KB-308](../Knowledge/development/knowledge-base.md)）。线程正被另一个进程（ChatGPT 桌面版、Codex CLI）写入时，引擎报 `thread-in-use`，处理见「对话被其他程序占用」（[KB-355](../Knowledge/development/knowledge-base.md)）。
  - **DSH**：档位对应 DSH 的权限预设（`ctx.permissionPresets`）：`ask` 是工作区可写且询问的那个预设，`full` 是无沙箱且不询问的那个，`auto` 是 DSH 的 Auto review（当前运行时没有，所以不提供）。每轮发出前和换档时把会话切到路由对应的预设，会话在别处被改过也以路由为准；宿主没有预设服务或没有 `ask` 预设时只有一档。
- **工作方式**（「模型」页工作模型那一行的最后一个，引擎有多种时才显示，名称和说明与「设置 · 模型引擎」相同）：列出可用的 DSH 预设（Assistant 主会话自己的预设除外）；改选先弹风险告知，取消则什么都不变；确认后按 §4.2 新开一条原生会话、旧的作为 `history` 保留，时间线插入「已重建上下文：更换工作方式」分隔行，下一轮带交接发出，队列暂停；伙伴正在回复或有排队消息时，告知里另写明这一轮会停止、等待发送的消息先暂停。还没开始过的伙伴只记下新的工作方式。
- **工作模型**：动手做事的模型，2026-12-23 由「主模型」改名，代码注释里仍叫 primary model。设置页的组名旁有「?」说明它负责什么；新建伙伴时只选一个模型，那一行就叫「模型」。快速模型被问到用什么模型时，按 `quickRules` 把聊天和做事的两个都说清。
- **没人选过模型时**：用默认引擎的默认模型；它没有可用模型（如没接 DeepSeek 的 DSH）时，改用第一个有可用模型的引擎，发出第一条消息后就固定下来。快速模型的默认值只取真正可用的，一个都没有时写「暂无可用模型」，不显示引擎内部的模型编号。
- **快速模型**（「模型」页，工作模型下面一组；`core/engine/quick.js`）：标题右侧是开关（新安装里的 Vora 和新建的伙伴都默认开，2026-12-30 用户定；之前已有的伙伴不动），开了就是下一条说的「快速回应」，说明在标题旁的「?」里；下面一行是模型（跨引擎按来源分组）和思考强度，关着时仍显示，因为提示词建议和对话命名还要用。它们也用这个模型，不受开关影响。存在资料能力的 `quick`（`enabled`、`route`），旧的 `auxiliary` 照读并当作选过的模型；改动产生新的资料版本，不碰工作模型与对话路由。没选时依次取：各引擎预设的型号（`core/engine/quick-presets.js`，2026-12-28 用户定：ChatGPT 是 GPT-6.1 Terra，Antigravity 是 Gemini Helium，DeepSeek Harness 是 DeepSeek V4.1 Flash，OpenCode 是 DeepSeek V4.1 Flash Free；引擎出了更合适的型号时改这里）、引擎目录里的小模型（Codex 按账号能用的型号挑，先 sol，再 mini、luna）、引擎的 `auxiliaryDefault`（三者都要求与聊天正在用的供应商相同并且在列表里）、聊天自己的模型。新选的型号有 `low` 档时默认用它。正在用的型号不在列表里时，下拉显示「型号（暂不可用）」。端点 `partners/quick-model` 返回 `{ enabled, route, available, name, chosen, catalog }`，`partners/quick-model/set` 接受 `enabled`、`route`。
- **快速回应**（只用于伙伴自己的聊天，项目会话仍由工作模型直接回答）：开着时用户的消息先到快速模型，它是引擎上另一条只在内存里的会话，`spec.chatOnly` 为 true，工具只有 `start_work`、`add_to_work`、`stop_work`、记忆读写、历史检索和 `self_profile`，引擎自带的工具一律不给：Codex 用只读沙箱、不审批的线程并关掉各项功能，Antigravity 拒绝伙伴工具以外的调用，DSH 只展示伙伴工具、拒绝其他调用，系统提示也只留伙伴自己的段落（DSH 0.1.5 的 `subagent` 在会话建好后才登记，单靠 `tools.restrict` 拦不住）。要动手的事由 `start_work` 把用户的原话和附件排进工作模型的队列，一次只做一件，其余排队；`add_to_work` 把补充插进正在做的一轮，引擎不支持插话时紧接着做；`stop_work` 停一件，不影响其余。快速模型每次都会收到 `<work-status>`：在做什么、最近几步、在等什么批准、刚结束的结果。工作模型下次接到输入时会收到这期间的对话；上一件没做完就停下的（用户叫停或应用退出），还会明说不要接着做，否则它会在回答下一句时把那件事继续做完。
- **时间线标记**：快速模型读写的行带 `content.quick`，任务期间工作模型写的行带 `content.work`（任务 ID）。Host 写的 `notice`：`work`（开始）、`work-note`（补充已读到）、`work-end`（结果，没有它就是中途退出）、`relay`（快速模型没答成，工作模型接手）、`quick-unavailable`。`partners/chat` 返回 `quick`、`replying` 和 `work`（进行中与排队的任务），`partners/work/stop` 停一件。快速模型不可用、90 秒没有动静或报错时，这条消息转给工作模型，对话里写一行「快速模型暂不可用，之后由工作模型回答」，10 分钟后再试。
- **引擎可以不同**：快速模型与工作模型各用各的引擎，两边靠同一条时间线和交接文字衔接。回归：调度 `core/engine/quick.test.mjs`；应用自带的 DSH 用 `scripts/check-shipped-engine.mjs`，它在打好的包上跑（本机没打过包就跳过，发版打包后必跑）。其余伙伴检查跑的是 `runtime/` 里的 DSH 0.1.5，它组装会话的方式与自带的 0.2.2 不同，只跑它们不够。
- **改快速模型的规则之后**（`quickRules`）：单元测试只核对调度，判断对不对要用真实模型测。准备一批日常说法，分成该聊天、该开始做、该补充、该停下四类，核对它调了哪个工具，以及有没有没调用就说「我去看看」。2026-12-23 用 GPT-6.2-Sol（low）测了 44 句，全部判断正确。
- **记忆**：「开启记忆」开关（关闭后不读取也不保存记忆，记忆索引与记忆工具都不进模型输入），下方是 `memories/` 的条目列表，可按关键词搜索，展开一条可改标题与内容（带条目的 `updatedAt`，伙伴在此期间写过就拒绝），可确认后删除一条。与 Cindy 一样没有「清空记忆」，也没有对应端点。
- **聊天记录**：复制和它的对话（链接或 Markdown），也可按关键词检索这位伙伴的历史消息，与 `history_search` 读同一份库。
- **高级**：显示伙伴文件夹的路径，可在系统文件管理器里打开；「置顶」后排在名册首位；「在侧栏隐藏」后从侧栏消失，仍能在「搜索会话」里找到并打开。这里不提供暂停（D-052）；伙伴处于暂停时（经 `partners/pause`）发送被拒，聊天顶栏与输入框上方显示已暂停与「恢复」，这一页也多一行「恢复」，侧栏以「已暂停」代替时间；暂停会停止正在运行的一轮，恢复后积压的输入仍要显式继续。「删除」的确认写明无法恢复、关联的项目不受影响，确认后资料、版本、伙伴目录与库里的会话都删除，DSH 原生 Session 留在 DSH。默认伙伴 Vora 可以隐藏，不能删除。
- **端点**：`partners/create`、`partners/profile`、`partners/profile/update`（`expectedVersion` 必填）、`partners/avatar`、`partners/avatar/upload`、`partners/apps`、`partners/apps/set`、`partners/skills`、`partners/skills/set`、`partners/skills/remove`、`partners/connectors`、`partners/connectors/set`、`partners/projects/set`、`partners/folders`、`partners/folders/files`、`partners/memory`、`partners/memory/update|remove|enabled|user`、`partners/model`、`partners/model/describe`、`partners/model/set`、`partners/auxiliary-model`、`partners/auxiliary-model/set`、`partners/permission/set`、`partners/work-mode/set`、`partners/history/search`、`partners/folder`、`partners/folder/open`、`partners/pause`、`partners/hide`、`partners/pin`、`partners/delete`；`partners/list` 另返回 `hidden`。应用、技能与连接器不带 `partnerId` 查询时返回新伙伴的初始状态。引擎相关的目录（模型、工作方式、共享技能）经引擎接口的 `catalog`、`describeModel`、`workModes`、`sharedSkills` 取得。资料变化经事件流推给打开的聊天（`profile` 事件）。

回归检查：`scripts/check-partner-settings.mjs` 先在脚本引擎上经端点验证上述规则与拒绝情形（`partner-self-contracts.mjs` 另验伙伴自我工具：头像落成真实文件、各类拒绝不留改动、部分失败的提示）、在 jsdom 中挂载打包后的新建与设置弹窗，走一遍新建、七个页面和各项操作，再在临时 `DSH_HOME` 中真实启动官方 Web Host（0.1.5-rc.2），用模型桩验证技能开关、SOUL、选定型号与思考档位、工作方式重建、关联项目进入模型输入、重启与暂停。真实运行时里的写入范围由 `apps/client/conversation/host-smoke.mjs` 验证：关联的文件夹能写，没关联的被拒，对话中途关联和取消都从下一轮生效。检查自建的副本连 `DSH_AGENTS_HOME` 一起换掉，不读用户的 `~/.agents` 技能。人工预览的 `scripts/preview-partners.mjs` 另建 Vora、两个登记项目与一个共享技能。真实模型调用尚未执行（D-028）。

### 连接器

2026-12-23 起。连接器是用户接入的 MCP 服务，在应用设置「连接器」页添加，伙伴只从中选用。连接、密钥和重连都归 Host 的 `apps/host/connectors/`，伙伴系统只经 `core/engine/connectors.js` 的接口取工具，不知道地址和密钥。

- **为什么不用引擎的 `mcp-manager`**：它的工具对所有 DSH 会话生效，不能按伙伴开关，也到不了 Codex 和 Antigravity。Vora 自己连接服务，工具走应用开关的同一条通道，三个引擎规则相同。DSH 的 MCP 结果转换仍用上游的 `createMcpToolDefinition`，图片因此能给看图的模型。
- **隔离**：每次组装会话工具时按这位伙伴的 `connectors.disabled` 过滤，执行前再查一次，等用户批准期间被关掉的也不会执行。开关、连接状态或服务的工具变化后，打开着的会话随即换上新的工具清单；DSH 引擎只增减有变化的工具，正在进行的一步仍能调用没变的那些（[KB-346](../Knowledge/development/knowledge-base.md)）。**任务会话（对话和项目会话）没有连接器**，和应用工具一样，设置页写明了这一点。
- **审批**：用户添加的连接器由服务自己用 `readOnlyHint` 声明工具只读；没有明确声明的都按会改动数据处理，在「请求批准」和「帮我批准」两档先在聊天里问用户，写明连接器、工具和参数，「完全访问」直接执行。停止这一轮、重建或关闭会话时，没答的确认按取消处理。内置 Vora 与应用同等信任，不逐次询问。
- **添加**：远程服务（地址加可选密钥，密钥作为 `Authorization: Bearer` 发送）、本机程序（启动命令加环境变量，不经 shell）、粘贴 `mcpServers` 配置（一次最多 32 个）。远程地址必须是 https，本机地址可以用 http。只支持 Streamable HTTP 和 stdio，不支持旧的 SSE 传输。从程序坞启动的应用拿不到终端的 `PATH`，所以 Host 先从用户的登录 shell 读一次，再启动本机程序。
- **密钥**：存在 `~/.dsh-plugins/connectors/connectors.json`（目录 `0700`、文件 `0600`，明文，与同机的其他凭据文件一致），不发给界面：界面只知道有没有密钥和环境变量的名称，地址里的全部查询参数值、看起来是随机串的路径段，以及命令里密钥类参数的值都显示为 `[redacted]`（`apps/host/connectors/mask.mjs`）；错误原因、程序的错误输出和服务返回的失败结果同样遮盖。编辑时留空表示不变；地址换了来源，原密钥不会带过去，要重新填写。文件读不懂时改名保留，不覆盖。
- **登录授权（OAuth）**：第三方服务暂不支持，显示「需要登录授权，暂不支持」。内置 Vora 连接器用现有的 Vora 登录：令牌每次请求时由账号会话给出并按需刷新，只发往 Vora 的地址，不存进连接器文件；没登录时显示「未登录」并给出登录按钮。模拟登录没有令牌，这时它停在「未登录」，不会请求 Vora 服务器。
- **断线**：连接最多等 60 秒，一次调用最多 5 分钟。远程服务连不上或超时时按 2 秒到 5 分钟逐次放慢重试；本机程序只有跑起来过才自动重启，最多 5 次；密钥被拒、程序不存在等要用户处理的不重试。断线后连续三次没连回来才撤走工具，短暂的抖动不会改动伙伴的工具清单。
- **工具名**：`<连接器前缀>__<工具名>`，前缀取自连接器名称，没有拉丁字母的名称用稳定的 `mcp_<散列>`；超过 64 个字符时截断并加散列。伙伴自己的工具和应用工具重名时优先。单次结果的文字最多 10 万字符。每个连接器最多提供 128 个工具，单个工具定义超过 32 KB、合计超过 256 KB 的部分不提供，设置页写明少了几个。
- **端点**：`connectors/list|add|update|connect|disconnect|remove`，都返回完整列表；变化用 `connectors.changed` 事件通知。
- **已知限制**：引擎只比较工具名，服务只改参数说明而不改名时，要等会话重新打开才更新（是否只读按调用当时的声明判断，不受影响）。Windows 未验证。

回归检查：`core/engine/connectors.test.mjs` 验证三个引擎共用的隔离、审批与取消；`apps/host/connectors/connectors.test.mjs` 验证存储、密钥、重连和命名；`apps/host/connectors/smoke.mjs` 在真实 DSH 运行时上用本机假服务走一遍，确认关掉的伙伴拿不到工具；`apps/client/connectors/connectors.test.mjs` 走设置页的完整操作。

### Vora 与插件契约（重构第 1 期 P5、P9）

**默认伙伴**：伙伴运行时启动时，库里没有默认伙伴就建 Vora，SOUL 取包内 `dsh/vora-soul.md`（配置里遗留的 `assistant.persona` 不再读取），时间线与 `memories/` 为空；已有自定义伙伴叫 Vora 时不建。

**`assistantMain`**（`dsh/main-partner.js`）指向 Vora 的主任务，调用方无需修改：

- `resolveExisting()` 打开 Vora 的主任务，返回 `{ sessionId, generation, agent, persona, userProfile, partnerId, canonicalSessionId }`。`sessionId` 是当前原生 DSH Session，`agent` 是它的 DSH Agent；`generation` 是这条主任务用过的原生会话数，重建后加 1，调用方据此和 `sessionId` 发现主会话已换；`persona`、`userProfile` 是 `SOUL.md` 与用户资料。Vora 暂停时拒绝（`partner-unavailable`），重建中没有 Agent 时拒绝（`engine-unavailable`）。
- `provideCapabilities(owner, { tools, skills })`：产品插件把给伙伴的工具和技能交给 Assistant，返回撤回函数；另可带 `id`（开关按它保存，缺省用名字）和一行 `description`（能力页显示）；「任务」、内容运营、健身饮食、资讯都在 `ctx.inject(['assistantMain'])` 里用 `scope.effect` 登记，所以 Assistant 晚到、产品停用都自动跟上。登记表（`core/engine/products.js` 的 `ProductCapabilities`）由 Assistant 插件持有、伙伴运行时订阅，产品可以比伙伴运行时先登记；工具名、技能名在产品之间不能重复，技能是包内的技能目录（`<目录>/SKILL.md`）。
- **产品工具授权**（A-110，KB-250）：产品工具与引擎无关，装进每位伙伴名下的会话（协调器 `sessionTools`），用户给这位伙伴关掉的应用除外；普通任务没有伙伴身份，拿不到。DSH 引擎注册到会话的 Agent，Codex 与 Antigravity 引擎经 `hieva_partner` MCP 暴露。工具另收到 `partner: { id, name }`，「任务」的历史据此写明是哪位伙伴改的。每次调用由引擎确认它属于这个会话正在进行的轮次（否则 `no-turn`），协调器再把「本轮输入」交给工具：`{ callId, sessionId, turn: { id, inputs: [{ text, grants: { userTask, todo } }] } }`。伙伴自己的输入两项都给；DSH 上 Call 转述的语音任务由 `callTaskAuthority` 核对后给（`dshTurn`）；插件提示不算输入。写入需要哪一项由产品决定：「任务」看 `todo` 并校验 `quote` 逐字出自这些输入，健身饮食与资讯采集看 `userTask`；读取不需要授权。产品登记、撤回或开关变化时，打开着的伙伴会话立即刷新：DSH 引擎就地换掉挂载的工具，Codex 在下一轮前重新载入线程（Codex 只在载入线程时列 MCP 工具）。
- `modelRoute()`：Vora 下一次请求所用的模型，供“跟随主会话”的插件（「任务」每日一句、资讯 AI 处理）调用：她自己选的型号，否则她打开着的原生会话正在用的，否则 DSH 默认；不打开会话，Vora 暂停也照常返回。
- **规则**：`prompts/rules.json` 里 `main.rules` 的两条规则（通用任务规则、记录目的地与真实回执）只进入 Vora 主任务的请求（DSH 引擎的 `assistant:task-rules` 段，order 30；其他伙伴与 Vora 的其他会话没有这一段），用户在 Hub 里改写的值照样生效。记录目的地规则里的长期记忆是 Vora 自己的记忆工具。伙伴系统之前 Main 的「统一语音对话」规则与通用任务规则里的语音任务一句随 A-123 去掉；用户在 Hub 里对已删除规则的改写不再注入。
- **产品页与伴随小窗**（`assistantApps`）：从导航行或「更多」打开产品页时选中 Vora 面板、把 Vora 设为当前伙伴，产品页叠在她的聊天之上，不解析、不打开任何 DSH 会话。带 `companionConversation` 的产品页右下角有小窗按钮，Vora 运行时（不论这一轮是谁开启的）按钮显示处理中；小窗里是 Vora 的伙伴聊天，在这里说的话经 `partners/send` 进入她的主任务与时间线，这一轮照常可用产品工具。Esc 先收起小窗再关闭产品页；「全屏」关闭产品页，留下 Vora 的聊天；打开 DSH 会话离开面板时产品页一起关闭。
- **右下角浮动栏**：小窗按钮排在产品页右下角的一条浮动栏里（离窗口边 18px，窄屏 12px），产品页自己的浮动件排在它左边，间距 8px、同高、同一条底边。每个产品页的组件收到 `floatSlot`（它在栏里的元素，只有当前产品页的那个显示），用 Portal 把浮动件放进去，不自己定位、不量小窗按钮的宽度。栏上发布 `--dshp-float-height`（36px，窄屏 34px）、`--dshp-float-surface` 与 `--dshp-float-filter`（取主题的厚档玻璃 `--vora-glass-panel`，90% 不透明加 40px 模糊，压在任何图片上文字都读得清）、`--dshp-float-line`、`--dshp-float-shadow`，小窗按钮和产品页的浮动件都用它们，材质一致。小窗展开时它盖住这个角，整条栏让位隐藏。内容运营的解析球是第一个使用者。
- **维护执行器**：`plugin_maintenance` 只接受 Vora 主任务的 Agent，任务属于她的主任务 ID（重建后不变）；空闲时投递回执、排队启用都经 `assistantMain`；健康端点看她打开着的 Agent。
- **上下文预览**：Hub 的 Assistant 上下文面板列出规则与目标位置，另列只读的运行时模块「当前时间」（槽位 `partner.time`，说明时钟怎样取时区）；“最近实际请求”与模型用量读 Vora 当前打开的原生会话，并给出她最近一步的时间快照原文。

**旧数据备份与全新 Vora**（A-126）：旧 Vora 与旧预设伙伴的会话、记忆、规则都不迁移。`scripts/eva-backup.mjs` 处理切换（步骤见[切换手册](../archive/partners-switch.md)）：

| 命令 | 作用 |
| --- | --- |
| `backup --to <目录> [--legacy-root <路径>]` | 只读源数据，复制到 `<目录>/eva-backup-<时间>/`：`$DSH_PLUGINS_HOME/assistant/` 整个目录、`$DSH_PLUGINS_HOME/config.json`（整份，含 `assistant` 一段）、工作目录在 `assistant/` 下的 DSH Session（旧 Main 与旧预设伙伴的，按 DSH 以工作目录命名的会话文件夹认出）与 DSH 的 `assistant` 预设目录；写 `manifest.md5`（每个文件一行）与 `sources.json`，复制前后各核一次 MD5。真实数据的副本里会话文件夹仍以真实路径命名，用 `--legacy-root` 给出原来的 `assistant/` 路径 |
| `verify <备份>` | 按清单重算备份的 MD5 |
| `reset <备份>` | 备份与清单一致、且现有数据与备份逐字节相同时，删除上述数据、从 `config.json` 去掉 `assistant` 一段；下次启动伙伴运行时按包内默认值建出全新的 Vora。备份之后有改动则拒绝 |
| `restore <备份>` | 按清单放回，结束时 MD5 与清单一致；被替换的现有数据移到 `<备份>/displaced-<时间>/`，不删除 |

- 回归检查：`scripts/check-eva-fresh.mjs` 在合成的旧数据上走 `backup`、`verify`、`reset`（含备份后改动与备份损坏的拒绝）与 `restore`，并核对全新 Vora：伙伴只有 Vora、时间线与记忆为空、SOUL 与规则为包内默认值，其他插件数据与项目会话不动；`inspect` 模式打印调用方隔离副本里的同一组状态。`scripts/check-partner-main.mjs` 在真实 Web Host 上验证 `assistantMain`、Call 的委托、插话、inbox 与转写、「任务」工具授权（含小窗开启的一轮）、`main.rules` 只进 Vora 的请求、沉浸体验聊天的读写、模型路由、上下文预览、退役端点不存在、退役 Main 被隐藏并拒绝新轮次、维护执行器只认 Vora。`scripts/check-assistant-companion.mjs` 在 jsdom 中挂载生成的 `client.js`，经脚本引擎走一遍产品页与伴随小窗。

### 退役的 Assistant Main

伙伴系统之前的 Main（`assistant` 预设、Assistant Home 里的一条 DSH Session、`state.json` 指针）不再是任何入口的目标：`status`、`main/resolve`、`main/history` 端点、主会话协调器、`/new` 命令、「历史会话」弹窗都已删除。保留的只有：

- `assistant` 预设照旧登记（Desktop 由插件注册，Web 是用户预设），让官方格式读得了的旧 Session 仍能打开查看。删除会话格式兼容补丁后，首批通话通知排在系统头之前的旧 Main 日志被官方读取器判为损坏（`SESSION_QUERY_CORRUPT_SESSION`，KB-229），只是这一条打不开；它的对话已迁入 Vora 的时间线，在 Vora 里照常可读。它加载的 `@dsh-plugins/dsh-assistant/agent` 在每一轮组装提示词时抛出“这是伙伴系统之前的主会话，只能查看……请在 Vora 里和 Vora 继续对话”，所以旧 Session 不会再有新的一轮（partners-plan §3 第 1 条由宿主执行）。普通项目的预设选择器仍过滤掉它。
- `state.json` 只读，用法见「持久状态」；切换（`eva-backup.mjs reset`）后它与旧 Main 的 Session 只在备份里。

### 零补丁运行（重构第 1 期 P6）

本包与其他插件只用官方包的公开接口：伙伴聊天、排队、审批、提问、停止都是插件自己的界面；输入队列与失败恢复在伙伴协调层（`core/engine/conductor.js`）；伙伴记忆在伙伴目录。Desktop Profile 没有 `runtime-overrides`。

协调层只管伙伴会话。普通项目会话的队列是官方的，与补丁版相比少了：一轮失败后排队的输入自动续跑、Host 正常退出或卸载时保留未开始的排队输入、停止与重启后暂停并由「继续队列」放行、排队项带图片编辑、图片路由准入（`imageInputAdapter`，仓库里没有提供者）。前两项没有公开替代，仓库保留一份默认不应用的补丁 `patches/dsh-agent-loop-queue.json`，是否应用是用户切换日常 Profile 时的可选项（D-091、KB-230，`docs/Knowledge/development/architecture.md`「零补丁运行」）；其余随界面补丁删除，没有保留（D-092）。

- 证据：`scripts/check-partner-queue.mjs`（协调层：失败后续、连续失败暂停、取消与停止、编辑含图片与删除、Host 重启保持暂停）；`scripts/check-desktop-runtime.mjs`（官方 Desktop 运行时、全新临时 Home、无覆盖目录、全部插件启动、Vora 队列在官方 Agent 循环上停止与恢复）；用官方 Desktop 运行时启动 `scripts/preview-partners.mjs` 时，伙伴聊天的全部交互可在浏览器里复现。
- 未覆盖：官方 Desktop 图形窗口本身在零补丁下的启动只由同一运行时与 Profile 引导间接证明。

### 升级韧性（重构第 1 期 P7）

- 版本围栏：所有包的 `engines.dsh`、`dsh.engines.dsh` 与 `peerDependencies["@deepseek-ai/dsh"]` 统一为 `>=0.2.1-rc.3`：下界是已验证的 Desktop 0.2.1-rc.3，没有上界（A-129），DSH 升级后插件照常加载，新版本缺少的接口只停用用到它的能力（下一条）。由 `scripts/check-dsh-fence.mjs` 检查；`upgrade-gate.mjs <App> --simulate-version 0.3.0` 用应用自己的兼容规则按指定版本号判断围栏。
- 缺接口只停用伙伴引擎：DSH 缺少伙伴引擎用到的接口时，Assistant 照常激活，伙伴聊天显示「DSH 引擎不可用」，聊天记录与设置可读，其他插件不受影响（`scripts/check-partner-degraded.mjs`、`scripts/check-desktop-degraded.mjs`）。
- 升级门禁：`ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/DeepSeek Harness" scripts/upgrade-gate.mjs <App.app>` 在临时 Home 上对该应用内置的 DSH 跑接口契约、真实打开、重启恢复、伙伴切换模型（`check-desktop-model-switch.mjs`）与图片缩小（`check-desktop-image-fit.mjs`）测试，输出通过或不通过。平时的 `npm run check` 跑在 Web 0.1.5 上，只有 Desktop 才有的行为要放进门禁才能被验到（KB-252）。
- 自动更新：官方 Desktop 不能关闭更新检查，但不会自动安装。依据是 0.2.1-rc.3 的 `app.asar/lib/main.js`：`autoUpdater.autoDownload = false`、`autoInstallOnAppQuit = false`，按 `DSH_DESKTOP_UPDATE_CHECK_INTERVAL_MS`（默认 10 分钟）检查，新版本只弹「Install and Restart / Later」由人确认；另有服务端的强制更新策略（「Update to continue」），命中时不更新就不能继续用，设置里没有关闭开关。因此每次点「安装并重启」前先跑升级门禁（[切换手册](../archive/partners-switch.md)第 4 步）。

### Codex 引擎（重构第 2 期）

伙伴除了 DSH，还能用本机用户自己装好并登录的官方 Codex（app-server）作执行引擎，复用用户自己的账号与额度（[伙伴系统规划](partners-plan.md) §5.2）。用法照搬 Cindy 的 Codex 适配（Apache-2.0，Copyright 2026 XD Inc.，移植文件见 `NOTICE`），代码在 `core/codex/`。

- **识别**（`core/codex/discovery.js`）：依次找 `PATH`、`/Applications/ChatGPT.app` 与 `/Applications/Codex.app` 里的 `codex`。伙伴运行时启动时找一次，之后每次读模型列表时没找到就再找，装好后不用重启。找到只是接入引擎，不起进程；app-server 在第一次用到（读模型列表、伙伴开对话）时启动，所有伙伴共用一个进程，Host 卸载时随引擎关闭。登录状态只经 app-server 的 `account/read` 判断，仓库代码不读 `~/.codex/` 下的任何文件。检查与预览用伙伴运行时的 `codex` 配置（`searchPath`、`appLocations`、`env`）指向假 app-server 或「没有 Codex」，绝不碰用户自己的 Codex（`scripts/partner-host.mjs` 的 `NO_CODEX`，`scripts/preview-partners.mjs --codex ready|signed-out|missing`）。
- **引擎**（`core/codex/engine.js`）：一位伙伴的主任务对应一条 Codex 线程。身份（SOUL、用户资料、`MEMORY.md` 索引）作 `developerInstructions`，之后变了在下一轮开头以带标记的开发者消息补送；Codex 压缩时按线程设置重建开发者上下文，补送过的会被压掉，所以压缩后若身份已不同于线程设置，下一轮再补送一次（KB-254）；每轮输入开头带当前时间；审批策略照 Cindy（按需审批，沙箱限伙伴 `workspace/`），审批与提问用第一期已有的卡片；伙伴自己的工具以进程内 MCP 服务 `hieva_partner` 挂进线程（`core/engine/partner-mcp.js`）；伙伴技能写进线程的 `skills.config`，列技能时一律让 Codex 重新扫描技能目录，Codex 运行中新装的技能也看得到。事件经移植的翻译层写成与 DSH 同一套时间线行。Codex 进程意外退出后，下一次需要它的请求会重新启动它；只是停下一轮或取消订阅时不启动。引擎关闭（退出应用、断开 ChatGPT）后不再启动，恢复连接用新的引擎（KB-377）。
- **模型选择器**：模型面板列出所有引擎的来源，Codex 的模型来自 `model/list`。Codex 没装或没登录时，「全部」里 Codex 一组只有一行说明（「未安装」「未登录」及怎么办），不能选，其余来源照常可用。怎么办由引擎按找到的位置给出（目录失败项的 `action`）：没装时是安装 ChatGPT 桌面版或 Codex 命令行工具；没登录时按找到的那个程序，ChatGPT 或 Codex 桌面版自带的写「在 ChatGPT 桌面版里登录，或在终端运行 `<完整路径> login`」，其他位置写「在终端运行 `<完整路径> login`」。桌面版自带的 `codex` 不在终端的 `PATH` 上，所以命令一律写完整路径（含空格等字符的路径加引号）。
- **设置·模型引擎里的 ChatGPT 行**（即本机 Codex；dsh-vora 在 `settings.models.footer` 声明 `vora.models.sources` 列表，本插件把 `CodexSource` 注册进去，行壳由 dsh-vora 以 owner props 传下，不跨插件 import；模型面板里 Codex 的说明行点开经 dsh-vora 提供的 `voraSettings.open('models')` 也到这里）：按状态给一个动作——已连接「断开」、未登录「打开 ChatGPT」或「复制登录命令」、已断开「恢复使用」、未安装「下载 ChatGPT」、没有响应「重新检查」；断开可随时恢复，不再二次确认。展开后是额度条（app-server `account/rateLimits/read`，Plus 为 5 小时与本周两个窗口，Free 为 30 天窗口，API Key 账号没有额度）和「沿用我的 Codex 配置」开关（KB-251）。窗口获得焦点时重读，装好或登录后回来即更新。伙伴设置里不再有「引擎」组。
- **设置·模型引擎里的 Antigravity 行**。Antigravity 桌面版不带命令行工具 `agy`。使用官方命令读取版本、登录状态和额度，分别为 `agy --version`、`agy login --status`、`agy usage --json`。最低版本 1.6.1。未安装时可在行内安装，macOS 和 Linux 运行 Google 官方安装脚本，Windows 见[引擎安装](#windows-引擎安装)。登录由 `agy login` 打开浏览器，已连接时可断开或切换「沿用我的 Antigravity 配置」。接口为 `partners/engines/antigravity`、`.../start` 和 `.../cancel`，不读取、不保存 Antigravity 的凭据。
- **手动切换**：选另一个引擎的模型前先确认（新开会话、只带交接），确认框照 Cindy 带「下次不再提醒」，勾选并确认后这个浏览器之后不再问（存在 `localStorage` 的 `dsh-assistant.confirm-skip:engine-switch`，删掉即恢复询问）；已挂着的切换不算问过，再选另一个非当前引擎的模型仍会问。确认后只记下意图：伙伴资料里的主路由换成新引擎的，会话仍在原引擎上，输入框上方出现登记提示「已登记切换：发出下一条消息时换到 Codex，由 GPT-5.5 Mini 回答」，照 Cindy 4 秒后淡出（D-207），只在用户确认的那一刻出现；挂着期间工具栏的型号名改用强调色，模型面板顶部写「选回 DSH 的模型，就取消换到 Codex。」反复改选不花任何代价：选回会话正在跑的引擎的模型即取消（Cindy 的同引擎 no-op），以会话自己的路由为底只换模型，工作方式和原生会话都不动，也不弹确认。挂着切换时，伙伴设置里的工作方式与快速模型都按下一条消息要去的引擎显示和修改，与模型选择器同一个口径：这时改的工作方式是这次切换的一部分，不重建、不弹确认，切过去时按它开会话。下一条消息发出时才切换：关掉旧的原生会话（旧句柄以 `history` 关联保留），在新引擎上新开一个，时间线插入 `agent_switch` 行（「已从 DSH 换到 Codex，之后由 GPT-5.5 Mini 回答」，模型名用选型号时的显示名，Host 重启后才切换时按新引擎的目录取，存在行的 `content.modelName`；可展开看交接全文），交接只放在这条消息之前发给新引擎，用户看到的仍是原话。换到 DSH 时用默认工作方式，挂着期间在设置里改过的除外。切换失败（如 Codex 起不来）时这条消息留在队首、队列暂停并写一行「没能换到 Codex」，继续时再试；原引擎已不可用而用户选了另一个引擎时，打开会话即切换。切回原引擎同样新开会话、带全量交接（停泊与切回推后）。
- **压缩与文件**：`/compact` 在 Codex 上走 Codex 自带的线程压缩（`thread/compact/start`，作为 Codex 自己的一轮运行，可以停止），线程不换，时间线只记「已压缩上下文」；Cindy 没有给 Codex 做手动压缩入口，自动压缩照常由 Codex 负责。消息里的文件逐字节写进伙伴 `workspace/attachments/<内容哈希前 16 位>/<文件名>`，这一轮按 Cindy 的写法列出文件名与路径、再接用户的话，由 Codex 用工具读；那个位置被换成链接时拒绝发送。图片以 data URL 发送：超过 500 KB 的静态图先由 Host 交给 DSH 附件存储缩到长边 1568 像素（Cindy 的阈值），GIF 原样发，时间线保留原图。
- **生图**：伙伴线程的配置带 `features.image_generation: true`（`CODEX_THREAD_FEATURES`），用户在自己的 `~/.codex/config.toml` 里关掉生图也不影响伙伴。Codex 的 `imageGeneration` 条目译成 `image_generation` 工具调用：结果优先取条目里内联的图片字节，没有时读它的 `savedPath` 文件；协调器（`engineContent`）按文件签名识别类型后存进伙伴自己的 `attachments/`，时间线行只留引用，聊天里这张图放在工作过程条外、折叠时也看得到。额度用尽、生成失败或字节不是图片时写进结果文字，不中断这一轮。`self_profile_update` 的 `latest-image` 取对话里最近的一张图，包括伙伴自己生成的。
- **Vora**：默认仍在 DSH 上。Vora 换到 Codex 后，「任务」、健身饮食、资讯的工具和技能照常可用（经 MCP 与线程的 `skills.config`）；语音委托走伙伴协调层，同样可用；仍要经 `assistantMain.resolveExisting()` 拿 DSH Agent 的功能（插件维护执行器 `plugin_maintenance`）提示「换回 DSH 的模型后再试」，`modelRoute()` 回落到 DSH 的默认模型。
- **子 Agent**（2026-12-26 用户决定做，`core/codex/sub-agents.js`）：Codex 自己决定要不要派。每个子 Agent 是同一连接上的另一条线程，事件和审批直接送到这里。它可能先于派出它的条目开始，这时它的事件和审批等到条目来了再按顺序处理（KB-374）。它的每一轮记成一个 `subagent` 工具调用，过程写成 `content.agent` 指向这个调用的时间线行，最后一段话是结果；它再派出的子 Agent 归在它的调用下面。它要批准的操作用同一张审批卡，理由前注明「来自子 Agent「名字」」。主线程答完而子 Agent 还在做时，这一轮等它们做完才结束，期间补充的话排队到下一轮。Codex 停下主线程时不停子 Agent，所以停止、出错和关闭会话时由引擎逐个停下。不同模型给的信息不同：有的有名字没有提示词，有的有提示词没有名字，缺的不补。交接给别的引擎时只带派出的调用和结果，不带子 Agent 的过程。
- 本期不做：候选链自动切换、停泊与切回、任务模型、权限档（2026-11-17 用户决定暂不做，见[伙伴规划](partners-plan.md)第 11 节）。

回归检查（全部用 `scripts/codex-app-server-stub.mjs` 假 app-server）：`check-partner-codex-client.mjs`（查找、初始化、账号与模型目录、进程生命周期）、`check-partner-codex-engine.mjs`（轮次、翻译、审批提问、身份、技能、孤儿轮次、进程退出、短文本、只聊天的会话）、`check-partner-codex-mcp.mjs`（伙伴工具挂载与隔离）、`check-partner-codex-switch.mjs`（压缩、文件、按位置给出的登录方式；真实 Web Host 上的识别、非默认工作方式下改选再选回不重建、挂着切换时设置的口径、DSH 与 Codex 互相切换及切换行的模型名、切换失败与继续、Vora 契约、Codex 会话的创建、线程参数、文件位置与删除）。伙伴库的第 1→2 版升级由 `check-partners.mjs` 覆盖。

### Windows 引擎安装

首次引导和「设置 → 模型引擎」共用 `partners/engines/<id>` 的状态与安装任务。Vora 先查已安装的托管版本，再查兼容的外部程序。只有用户点击「安装」或「更新」才从官方源下载。每个版本在[数据目录](../../packages/data-home/README.md)下的 `assistant/programs/<id>/` 内使用独立子目录，不改全局 PATH、npm 全局目录或已有 CLI。macOS 仍使用各自的官方脚本。

| 引擎 | Windows 安装来源 | 本机依赖 |
| --- | --- | --- |
| OpenCode | [anomalyco/opencode](https://github.com/anomalyco/opencode/releases/latest) 的 Windows ZIP，x64 使用 baseline 版 | 不依赖 npm |
| Antigravity CLI | [Google 官方安装器](https://antigravity.google/cli/install.ps1)所用的架构清单和独立 `agy.exe` | 不执行 PowerShell 安装脚本 |
| Pi | [earendil-works/pi](https://github.com/earendil-works/pi/releases/latest) 的 Windows ZIP，保留扩展和运行资源 | 托管版无需 Node.js。已有脚本版需要 Node.js 22.19 或更高版本，版本探测和 RPC 使用同一解释器。内置 Bash 工具的依赖见 [Pi Windows 文档](https://docs.earendil.com/pi/latest/windows) |

[下载器](../../packages/partners/core/engine/windows-release.js)使用环境变量代理或 Windows 系统代理，按 GitHub 的 SHA-256 或 Google 的 SHA-512 校验下载内容。[安装器](../../packages/partners/core/engine/windows-program.js)用系统 `tar.exe` 在解压前检查路径、链接和展开大小。程序在同盘临时目录内通过 `--version` 核验后才改名发布。更新后重新绑定引擎，保留旧版本目录供运行中的进程使用。安装可取消，失败后可重试。安装完成后重新检查连接状态，登录和配置密钥仍需用户操作。

在仓库根目录执行 `node --test packages/partners/core/engine/windows-program.test.mjs` 可离线检查安装来源、摘要、解包、取消重试、引擎切换和 Node.js 选择。真实发布包还需在隔离的用户目录中验证下载、重启后发现和 CLI 启动。

### Antigravity 引擎

伙伴和任务可以用本机已登录的官方 Antigravity CLI（`agy acp`）作执行引擎，用的是用户自己的 Google 套餐额度。代码在 `core/antigravity/`，协议客户端在 `core/acp/`，与 Codex 共用的部分（进程传输、伙伴工具、连接开关、一轮的输入）在 `core/engine/`。接入依据见[伙伴系统规划](partners-plan.md) §13。

- **进程**（`host.js`）：以 `--process-per-session` 运行，每个会话一个工作进程；启动目录是数据目录里的空目录。原因见 KB-340。一个会话约占 200 MB，空闲 10 分钟且没有后台命令时关闭，下一条消息用原会话 ID 恢复；没有会话后 1 分钟退出进程。
- **数据与配置**：会话存在伙伴库旁的 `antigravity/`，默认不带用户自己的技能、MCP 和规则。打开「沿用我的 Antigravity 配置」后改读用户的 `~/.gemini`，会话仍存在原处，所以切换开关不会丢对话。登录在系统钥匙串里，两种方式都有效。数据与用户目录不在同一个 Windows 磁盘时不能沿用。
- **一轮**（`engine.js`）：用户的话、时间、文件说明和图片作为一条 `session/prompt`。插话是再发一条，前一条随即返回，最后一条返回才算这一轮结束，用量相加。停止发 `session/cancel`，10 秒没有回应就关掉这个会话，下次重新打开。
- **后台命令**：`agy` 可以让命令在一轮结束后继续运行，退出后模型会自己再说话。这段显示为新的一轮，可以停止，也可以插话。
- **身份与技能**：伙伴身份、技能的名称与路径写进会话的系统提示。身份变了在下一轮开头补送；压缩会丢掉补送的内容，所以压缩后再补一次。工具变了要重新打开会话。消息开头的 `/技能名` 由本项目展开成技能正文；`agy` 自己的斜杠命令不生效。
- **审批**：请求批准对应 `accept-edits`，帮我批准对应 `auto`，完全访问由本项目逐条放行，不使用跳过权限的启动参数。回复途中在请求批准和完全访问之间换档立即生效，进出帮我批准要等下一轮。伙伴自己的工具，以及读取这位伙伴收到的文件和启用的技能，不询问。
  - **请求批准时的沙盒**（2026-12-26 用户定：项目里读写和跑测试不问，删文件、联网和动项目外的文件要问）：这一档的会话在单独一个带 `--sandbox` 的 `agy` 进程上，对话数据和另一个进程共用。`agy` 照旧为每条命令来问，请求里的 `BypassSandbox` 说明它要不要离开沙盒；留在沙盒里、认不出删除、参数都看得懂的由本项目直接放行，其余问用户，批准卡写明是要离开沙盒还是可能会删除文件。沙盒里不能联网，读写不到项目以外的文件（系统的 `/tmp` 可写），提交 Git 也要离开沙盒。
  - **识别删除**（`core/engine/delete-commands.js`）：认 `rm`、`rmdir`、`unlink`、`git clean`、`git rm`、`find -delete`，包括组合命令和 `sh -c` 里的；读不懂的命令当作会删除。脚本或其他程序自己删文件认不出来。
  - **不进沙盒的**：计划模式、只聊天的会话、另外两档，都在普通进程上，规则不变，换过去接着同一段对话。有后台命令在跑时先不搬，免得把它停掉；计划模式除外，沙盒进程允许写项目。
  - **仍然每条命令都问的**：沿用用户自己的 Antigravity 配置时（`agy acp` 不收 `--settings`，沙盒放行什么由用户的设置决定）、macOS 以外的系统，以及低于 1.6.4 的 `agy`。
  - 文件工具改 `.git`、`.vscode`、`.env`、`.npmrc` 等仍然先问，名单在 `antigravity/host.js`（[KB-379](../Knowledge/development/knowledge-base.md)）。沙盒里的命令改 `.env` 不问。
- **模型**：打开一个临时会话逐个读取模型和思考强度，结果存在 `antigravity/models.json`，6 小时后在后台重读；退出登录、断开或模型不可用时作废。没有登录、没有安装或已断开时，模型面板写明原因和处理方法。
- **子 Agent**（2026-12-26，`core/antigravity/sub-agents.js`）：显示方式与 Codex 相同。`agy` 只报告子 Agent 调用了什么工具，不报告它的思考和说的话，所以过程里只有工具步骤。是谁派出的、带回了什么，要读 `agy` 在会话目录 `brain/<会话>/.system_generated/messages/` 里存的消息；读不到时，只有一个子 Agent 在做就归给它，有几个就显示成伙伴自己的步骤，结果留空。`agy` 等子 Agent 都做完才结束一轮，停止时也会停下它们。
- **生图**：`agy` 的生图子代理把图片存在会话目录，回复里只有链接。指向这个目录的链接显示成图片，其他本机链接不读取。

回归检查（全部用 `scripts/agy-acp-stub.mjs` 假 `agy`）：`check-partner-antigravity.mjs`（查找、登录、安装、更新、额度）、`check-partner-antigravity-engine.mjs`（一轮里的各种工作、审批、提问、插话、停止、后台命令、子 Agent、压缩、失败、恢复、技能、短文本、只聊天的会话、沿用配置）、`check-partner-antigravity-switch.mjs`（真实 Web Host 上的安装与登录提示、与 DSH 互相切换、断开与恢复、项目任务）。

### OpenCode 引擎

伙伴和任务可以用本机的官方 OpenCode（`opencode acp`）作执行引擎，用的是用户在 OpenCode 里登录的账号（套餐、余额、免费模型）或连接的其他提供商，Vora 里的 API Key 不交给它。代码在 `core/opencode/`；与 Antigravity 共用的 ACP 会话在 `core/acp/`，外部程序共用的会话、翻译、模型列表和安装在 `core/engine/program-*.js`。

- **进程**：每个会话一个 `opencode acp` 进程，原因见 KB-357。空闲 10 分钟关闭，下一条消息用原会话 ID 恢复。模型、连接、额度和登录查询走另一个 `opencode serve --stdio`，只监听本机、密码随机，1 分钟没人用就退出。
- **配置**：默认不带用户自己的提供商、技能、MCP 和规则；「沿用我的 OpenCode 配置」打开后带上。登录在两种方式下都有效。
- **模型**：OpenCode 里每个连接是一个来源。不列出 Claude Code 登录带来的模型（[伙伴系统规划](partners-plan.md) §13），也不列出不能用工具的模型。
- **子 Agent**（2026-12-26，`core/opencode/sub-agents.js`）：显示方式与 Codex 相同，思考、说的话和工具步骤都有。OpenCode 的子 Agent 总在后台运行，派出它的调用立即返回；每个做完后模型会自己接着说。这一轮等它们都做完、模型说完才结束，期间可以插话。OpenCode 停下一轮时不停子 Agent，所以停止时结束这个会话的进程，下一条消息用原会话 ID 恢复。
- **设置行**：没有账号也能用免费模型，所以「登录」在展开后的账号行里。登录走设备码，浏览器打开后在行里显示要确认的代码。

回归检查（全部用 `scripts/opencode-stub.mjs` 假 `opencode`）：`check-partner-opencode.mjs`、`check-partner-opencode-engine.mjs`、`check-partner-opencode-switch.mjs`。

### Pi 引擎

Pi 没有自己的额度，用用户在「API 密钥」里填的密钥运行。代码在 `core/pi/`，最低版本 1.10.0。

- **谁用哪个密钥**：每个密钥同一时间只由一个引擎运行，默认 DSH，在密钥展开后的「运行引擎」里改。选择存在伙伴库旁的 `key-engines.json`（`core/engine/key-engines.js`），不含密钥。改成 Pi 后，这个密钥的模型从 DSH 的目录里消失、列在 Pi 名下，默认模型和上次的选择跟着换，用户没有专门选过、由 DSH 自己定的默认模型也一样；已有对话留在原来的引擎上。Pi 没有列出这个密钥的模型时不改。移除密钥时选择一并清掉。
- **哪些密钥能给 Pi**（`runtime-adapter/provider-keys.mjs`）：DeepSeek 官方密钥和在设置里添加的提供商。由配置文件管理的提供商不能改。DeepSeek 的服务地址被改到官方以外时也不能改，否则密钥会发到不该去的地方。
- **密钥怎么交给 Pi**：每次启动进程时放在环境变量里，由随进程加载的扩展 `core/pi/bridge.js` 读出后立即删除，所以 Pi 执行的命令看不到。不写进文件，不出现在命令行参数里。
- **进程与配置**：每个会话一个进程，数据在伙伴库旁的 `pi/`，不读用户自己的 Pi 设置、扩展、技能和登录。项目里的 `AGENTS.md` 仍然生效。
- **审批**：Pi 自己不询问。扩展在每次工具调用前问 Vora，得不到回答就不执行；没有加载这个扩展的进程不使用。工作目录内的读写和伙伴自己的工具不询问，命令和目录外的文件要询问。只有「请求批准」和「完全访问」两档。
- **身份与技能**：写在一个文件里，扩展在每轮开始时重读，压缩后也不会丢。工具或密钥变了，会话在这一轮之后换新进程。
- **插话**：Pi 读到时会报告。赶在一轮结束时才送到的插话由引擎接着发，不会留到下一次。
- **安装与更新**。macOS 和 Linux 运行官方 `https://pi.dev/install.sh`，需要 Node.js 22.19 或以上版本，更新用 `pi update self`。Windows 通过 [Vora 安装的原生 Pi](#windows-引擎安装) 可直接运行。已有的脚本版仍需外部 Node.js 运行入口文件。

回归检查（全部用 `scripts/pi-stub.mjs` 假 `pi`）：`check-partner-pi.mjs`（查找、安装、更新、环境、可用的密钥）、`check-partner-pi-engine.mjs`（一轮里的各种工作、审批、插话、停止、失败、换密钥、短文本）、`check-partner-pi-switch.mjs`（真实 Web Host 上把密钥在 DSH 和 Pi 之间来回改）。

#### 默认模型

新对话沿用用户最近一次的选择（2026-12-24 用户定），存在伙伴库旁的 `last-choice.json`（`core/engine/last-choice.js`：引擎、来源、型号、思考档位、审批方式），由 `PartnerSettings.startRoute()` 读取：

- 在新对话、普通对话或项目对话里换型号、档位或审批方式都会记下，在设置里选默认模型也算最近一次的模型选择；在伙伴自己的聊天和伙伴设置里选的不算，那是这个伙伴的。
- 每次打开没有伙伴的草稿都重新取一次；草稿里改过的就是最近一次的选择，所以不会丢。已经写过消息的对话不受别处改动影响。
- 型号暂时没有来源列出时跟随默认模型，选择保留，来源恢复后自动用回；型号不再有那个思考档位时用它的默认档位。
- 在还没写过消息的对话里换型号或审批方式，时间线不记提示行。

还没选过、或选的暂时不可用时使用默认模型，由 `PartnerSettings.defaultModel()` 决定：

- 用户选过的模型存在伙伴库旁的 `default-model.json`（引擎、来源、型号），所属来源仍列出它时使用它。
- 没选过，或选的模型暂时不可用时，先问默认引擎，再依次问其他引擎；每个引擎先用它自己的默认型号，没有列出就用列表里的第一个。选择本身保留，来源恢复后自动用回。
- 结果与引擎自己的默认型号不同时写回引擎：DSH 写 `agentDefaultModel`，所以资讯、子 Agent 等直接读它的功能用的是同一个模型；Codex 和 Antigravity 引擎通过 `preferredModel` 读取用户的选择。
- 打开草稿、关闭设置和来源变化时，客户端重新请求 `tasks/draft`，输入框随后重读模型。已经发过消息的任务不换引擎。
- 草稿打开过底层会话后，换引擎记在待切换路由里，所以判断草稿现在用什么要看下一条消息的路由（`routeView`），不能只看会话当前的路由。

#### 真实 Codex 冒烟清单（人在最终验收时做，最多 3 轮对话）

前提：本机已装官方 Codex 并登录。在终端运行 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex login status`（`which codex` 有输出时也可以直接运行 `codex login status`），显示已登录；没登录就在 ChatGPT 桌面版里登录，或把同一条命令末尾的 ` status` 去掉运行一次。用新建的测试伙伴，结束后在伙伴设置里删除它。

1. **第 1 轮 · 在 Codex 上正常回复、工作过程可见**：新建伙伴「hx-冒烟」，在伙伴设置的「模型」页把引擎换成 Codex，选一个模型，关掉设置。发：「用一条命令看一下当前目录有什么，然后用一句话告诉我。」预期：得到一句中文回复，回复上方有折叠的「工作过程」，展开能看到命令和输出。看目录是沙箱里的只读命令，按需审批（`on-request`）不会为它弹审批卡片；要看审批卡片，就让它在伙伴工作目录以外写文件。
2. **第 2 轮 · 记忆**：发：「记住：我最喜欢的茶是乌龙茶，记到你的记忆里。」预期：回复说已记下（伙伴记忆写入不弹审批）；打开伙伴设置的「记忆」，看到一条关于乌龙茶的记忆。
3. **第 3 轮 · 从 Codex 切到 DSH**：在伙伴设置的「模型」页把引擎换成 DSH，「引擎」下面写明工作模型下次用到时换过去、只带上最近几轮原话。发：「我最喜欢什么茶？刚才你在哪个目录看过文件？」预期：聊天里没有换引擎的提示；DSH 的回复答出乌龙茶并接上前文。
可选（会用一点额度）：第 2 轮之后、第 3 轮之前输入 `/compact` 回车。预期：输入框显示运行中，随后时间线出现「已压缩上下文，较早的对话由摘要代替」，之后照常对话。

4. **不用对话 · 没有 Codex 时**：退出 Vora，把 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`（以及 `which codex` 找到的那个）临时改名，再打开 Vora。预期：正常启动，Vora 和 DSH 伙伴照常对话；「模型」列表里 Codex 一组显示「未安装」和安装说明，选不了。验完把文件名改回来。

### 语音委托

实时通话以被呼叫的伙伴的身份说话，并通过这位伙伴工作：闲聊由语音模型自己回答，要用工具、上下文或记忆的事交给伙伴。`core/engine/voice-port.js` 的 `VoicePort` 是通话与伙伴系统之间唯一的接口，每个方法都要写明 `partnerId`；调用方是 `apps/host/voice`，整体见[语音](../voice/README.md)：

- **身份与近期对话**：`identity(partnerId)` 返回名字、岗位、职责、性格、用户资料、记忆目录和选好的音色；`recentConversation(partnerId)` 返回最近 20 行里用户与伙伴的文字。音色存在伙伴的 `capabilities.voice`，用 `setVoice` 改。
- **通话记录**：`recordCall({ partnerId, id, lines })` 把一段通话（用户和语音模型各说了什么，含被打断时已说出的部分）写进伙伴的时间线，是一行 `notice`（`content.kind: 'voice-call'`，`core/engine/voice-call.js`），聊天里显示为可展开的「语音通话 · N 句」。通话在每次交任务之前和结束时各写一段，`id` 是通话 ID 加段号，重复写不生效；一句话写进时间线后就是定稿，之后才到的打断修订不再记。伙伴上一条输入之后的通话记录，会以「（你在语音通话里和用户说过这些，是你自己说的话，供参考；每段开头是通话的时间）」开头放在下一条输入（打字的、插话的或语音交来的）之前：只取最新 20 段里放得进 6000 字的最新几句，单句超过 1000 字截断，每段标上通话时间；交接（重建上下文、换引擎）里一段通话算单独一轮。
- **委托**：`delegate({ partnerId, id, objective, signal, onWaiting })` 把 MOSS 交来的一件事变成伙伴的一条输入（`clientId` 为 `voice:<委托 ID>`，`content.voice` 为 `true`），同一委托不重复执行（Host 重启后再交，已处理过的直接拒绝）。任务一律排队：伙伴正在工作时，新任务等这一轮做完再作为新的一轮发出，不引导进正在跑的一轮，所以每件事都有自己的结论；DSH 与 Codex 引擎都可用。时间线显示 MOSS 改写过的任务原文，模型收到的是「（用户在语音通话里交给你的事，你的结论会由语音说给用户听）」加任务。它和打字一样是用户本人的输入，产品工具的写入授权相同。
- **取消**：以 `cancel` 中止时，还在排队的任务从队列撤回，正在跑的那一轮被停止（`interrupt(partnerId, { holdQueue: false })`），排在它后面的输入照常发出；聊天里的停止按钮和暂停伙伴才会挂起队列。任务还在送往伙伴的途中（引擎正在启动）就被取消，同样生效。
- **结果**：一轮结束时按时间线核对这一轮收下了哪些语音输入（KB-255）。正常结束时最后一条回复就是结果，超过 2000 字时取能放下的最后几段；完整念出还是改写成简短口语，由 MOSS 按人设规则自己判断。出错、被停止或没有文字回复时委托失败，MOSS 会把原因说出来。
- **等用户处理**：这一轮停下来请求批准或提问时，`onWaiting` 收到 `approval` 或 `question`，通话提醒用户到聊天里点。
- **超时与结束**：一件事 45 秒还没结果，语音先说一句还在处理；10 分钟还没结果，就告诉用户结果会留在聊天里并以 `timeout` 中止。超时和通话结束都只是不再等：伙伴照常做完，回复留在聊天里，下次通话的近期对话里能看到，但语音不主动提。
- 不做：与语音委托无关的后台结果不经语音播报。

回归：`scripts/check-voice-port.mjs` 在真实的伙伴库与协调器上用脚本引擎覆盖身份与近期对话、通话记录的去重与带入下一条输入、任务作为输入、按这一轮的回复结算、第二件事排队并各自结算、排在打字的一轮后面、交接里的通话、取消撤回与停止、通话结束不打断伙伴、两位伙伴各自通话互不影响、等用户处理的提醒、失败与停止与无回复、重复委托与 2000 字截断；`apps/host/voice/voice.test.mjs` 与 `apps/client/call/session.test.mjs` 覆盖通话一侧的密钥、接通、记录时机、取消、中途进度与超时、断线。

## 4. Preset 与隔离

退役 Main 的预设在首次安装时由 Host 通过官方 `agentPresets.copy('standard', 'assistant')`（Web）或 `agentPresets.register`（Desktop）创建，persona 行换成 `@dsh-plugins/dsh-assistant/agent`；已存在且由本插件管理的直接复用，同名的外部预设拒绝覆盖。它只为旧 Session 可读而存在，见上一节。

伙伴的工作方式是普通预设（默认 `standard`），身份、记忆与 Vora 的主任务规则由 DSH 引擎在每个伙伴会话自己的作用域里注册（`deployment:persona-prefix`、`assistant:partner-memory`、`assistant:task-rules`），全局与项目记忆从伙伴的模型输入里过滤掉。

## 5. Web 体验

`sidebar.workspaces` 是 single slot。插件读取当前获胜的官方 entry，用同样的 `store`、`inject`、`locale` 以更高优先级注册自己的导航，官方 Workspace Browser 不再实例化：宿主会话不是任务，不在侧栏出现，项目与任务由插件列出（见「任务」）。

- 依次为「新对话」、面板与产品行与「更多」、「伙伴」「项目」「对话」三个可折叠分组，样式见 [DESIGN §7.1](../../DESIGN.md#71-左侧主导航)。官方的「新会话」按钮由 `sidebar.session.action` 最外层的空组件让位，它挂载时把开新会话的能力交给插件（`hostNav.startSession(target)`，记下新任务的文件夹与引擎后调用 `uiWorkspace.startSession`）；官方面板列表用锚点选择器隐藏，面板条目从 `sidebar.panellist` 读出后与产品合成一张列表，点开调用 `layout.selectPanel`（[KB-267](../Knowledge/development/knowledge-base.md#kb-267接管侧栏顶部的新会话和全局面板列表不改官方包)）。
- 新对话首屏：插件的任务输入框取代宿主的输入卡（见「任务」）。其中的分支选择由 Host 端点 `git/branches`（`{ path }` → 非仓库时 `{ repository: false }`，否则当前分支、游离时的提交和本地分支，当前分支在前）与 `git/switch`（`{ path, branch }`，只切本地已有分支，用 `git switch`，不会丢弃未提交的改动；失败带人话原因）提供，实现在 `dsh/git-branch.js`；路径变化、窗口重新获得焦点或重新可见时重读。宿主的 Agent 预设胶囊随宿主输入卡一起不再出现，任务的工作方式在任务里选。
- 产品行打开的应用在 Vora 面板里叠在 Vora 的聊天之上（见「Vora 与插件契约」）；「更多」菜单和「自定义导航」用 Radix DropdownMenu、Checkbox，拖动排序用 motion 的 `Reorder`。
- 伙伴分组展开为伙伴列表（见「伙伴聊天」）；折叠为一行头像，放不下时横向滚动。
- 侧栏收起为窄栏时依次是「新对话」、放在外面的面板与产品图标、「更多」、Vora 头像；仅图标的入口使用官方 Tooltip。

## 6. 实现证据与演进边界

### 验收状态

- 已验收（第一期各阶段验收评审通过，均在隔离副本与模型桩上）：伙伴数据层、伙伴运行时、伙伴聊天（流式、排队、停止与继续、审批、提问、引用、带图编辑）、伙伴设置、Vora 与插件契约、零补丁运行、版本围栏、缺接口降级、升级门禁、切换与回退手册演练。
- 第二期（Codex 引擎）各阶段在假 app-server 上验收：识别与登录状态、引擎与翻译、伙伴工具经 MCP、模型选择器与手动切换、Codex 下的压缩与文件。
- 真实环境（2026-11-14，Desktop 0.2.2-rc.1，真实 Codex 与 DeepSeek）：按「真实 Codex 冒烟清单」的对话、记忆、压缩与互相切换；引擎页的断开与恢复；Codex 生图；伙伴用 `self_profile` 读出模型、技能与项目，并用各自引擎的看图工具打开自己的头像文件；`self_profile_update` 改资料、头像、同引擎型号、技能与项目，越权请求（换引擎、工作方式、记忆开关、删除自己、改别的伙伴）被拒；Vora 在 Codex 上读写「任务」、读健身饮食与资讯，其他伙伴拿不到产品工具。这一轮发现的 DSH 换型号报错与大图不能当头像已修（KB-252、KB-253），修复由检查与升级门禁覆盖，尚未在真实环境复测。
- 任务（2026-12-10，DSH 桩模型与假 app-server）：见上文「任务」的回归检查。Desktop 窗口里的侧栏、新对话与跨引擎切换尚未实机检查。
- 未验收：Codex 线程打开后才登记的产品工具在真实 Codex 上下一轮出现（假 app-server 覆盖）；官方 Desktop 图形窗口本身的打开与更新提示（由同一应用的 Electron 运行时引导同一 Profile 间接证明）；Call 与伙伴的联动（A-123，第一期不含；改由 [MOSS 重构方案](../archive/dsh-call-moss-plan.md)的委托口接入）；Windows。

现有检查覆盖包与 Hub 元数据、退役预设的登记与所有权、伙伴数据层、引擎与聊天、设置、旧数据备份与全新 Vora、跨插件契约、产品页与伴随小窗、导航与生命周期清理；各检查脚本见上文对应小节。退役 Main 的状态机、`/new` 与「历史会话」随 P5 第 2 次开发删除，相关历史验证记录在[知识库](../Knowledge/development/knowledge-base.md)。

跨项目委派、历史搜索等能力需在明确需求下独立设计，不作为既定开发排期。若提供跨项目执行，目标 Workspace Session 保留自己的 cwd、Preset 和审批权威；Assistant 不因主会话身份直接取得其他项目的执行权。Voice、Vora、Remote 的当前能力和验收范围分别维护在各自文档。

## 7. 对抗审计清单

- 退役 Main 的任何旧 Session 都不能开始新的一轮；同名外部 `assistant` 预设拒绝覆盖。
- 没有入口通向退役 Main 或 Vora 的引擎 Session：产品页与小窗都落在 Vora 的伙伴聊天；普通项目 Session 不收到伙伴身份与 Vora 的规则，也看不到 `assistant` 模式。
- 禁用、启用、刷新不会叠加 slot、listener、style 或注册项。
- Vora 只列伙伴库中未隐藏的伙伴，没有条目来自预设列表；点伙伴只切换面板，不选中、不打开 DSH 会话；刷新与 Host 重启后聊天显示的行数与顺序与 `messages` 表一致。
- 任务：侧栏不出现任何宿主会话；新对话发出第一条前侧栏不多出任务；跨引擎换模型在下一条消息才切、旧引擎的会话不再收到输入；删除对话任务后它的目录不在了，删除项目任务后项目文件夹原样；宿主里移除的项目，其任务仍可找到。
- Hub 保存规则时保留未知配置，配置文件权限保持 `0600`。
- 导航文件内容损坏或为旧结构时，验证折叠可用且文件被覆盖为现行格式；写入失败时，验证乐观状态回滚，以及之后的成功写入能清除对应错误提示；连续切换时旧写入失败不得覆盖仍在途的新写入。
- 主题插件启用与停用时，分别测量浅色、深色外观和各强调色下普通行与选中行的文字对比度；官方浅色 `label-tertiary` 不足 4.5:1，可读文字不使用它，详见 KB-158。
- Loader 无 failed/pending entry；页面无 console error、unhandled rejection 或重复 single-slot 注册。

## 9. 审计节奏

每完成 Host、Client、运行验证三个边界之一，主 Agent进行一次偏移审计：删除未被当前范围使用的状态、配置和兼容层；核对数据流与上述不可变量；让测试 Agent从并发、失败、恢复、禁用和隔离方向主动证伪。任务完成前执行[学习审计](../Knowledge/development/development-playbook.md#学习审计)，只把新验证且无法直接从代码读出的规律写入知识库。
