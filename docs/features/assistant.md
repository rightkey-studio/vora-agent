# 伙伴

这份文档讲伙伴系统现在怎么运作：数据放在哪、消息怎么送到引擎、五个引擎各有什么不同、改动后跑哪些检查。面向要改 `packages/partners` 和 `packages/runtime-adapter` 的人。

相关内容在别处维护，这里不重复：

| 想看什么 | 去哪里 |
| --- | --- |
| 为什么这样设计、已经拍板的决定 | [伙伴系统规划](partners-plan.md) |
| 私聊界面、清空聊天、空闲时整理上下文 | [伙伴聊天](../partner-chat/README.md) |
| 群聊、群里派活 | [群聊设计方案](../group-chat/README.md)、[群聊派活重做](../group-rework/README.md) |
| 拉群、新建对话这类要用户点头的能力 | [系统能力](system-abilities.md)、[定时任务](../scheduled-tasks/README.md) |
| 计划模式 | [计划模式方案](../plan-ui/README.md) |
| 语音消息、实时通话 | [语音消息](../voice-message/README.md)、[语音](../voice/README.md) |
| 控件的样子和交互 | [DESIGN.md](../../DESIGN.md) |

## 基本概念

- **伙伴**：有名字、岗位、性格、记忆和自己文件夹的长期助手。Vora 是默认伙伴，可以隐藏，不能删除。
- **伙伴的聊天**：每位伙伴只有一段，跨天、重启、换模型都接着聊。代码里叫 `canonical` 会话。
- **对话和项目对话**：用户开的一次性会话，代码里叫 task。项目对话属于一个项目，可以交给某位伙伴做；没交给伙伴的由普通 Agent 做，没有伙伴的身份、记忆和工具。
- **引擎**：真正运行模型的程序，有 DeepSeek Harness（DSH）、Codex、Antigravity、OpenCode 和 Pi。

五条不能破坏的规则：

1. 聊天记录归 Vora，存在自己的库里。引擎的会话只是一个可以随时换掉的句柄。
2. 用户的话只能经协调器送给引擎，不能绕过它直接写进引擎会话，否则不会出现在聊天里。
3. 伙伴的工具创建时就绑定了这位伙伴，参数里没有伙伴 ID，所以模型碰不到别的伙伴的记忆和历史。
4. 工具能不能用、要不要问用户，由宿主检查，不靠提示词。
5. `core/` 不依赖任何一个引擎的类型。DSH 的调用都在 `packages/runtime-adapter`。

## 代码在哪

| 位置 | 内容 |
| --- | --- |
| [runtime.mjs](../../packages/partners/runtime.mjs) | 组装整个伙伴系统：打开库、接上引擎、启动各项服务 |
| [partner-rpc.js](../../packages/partners/partner-rpc.js) | 界面调用的端点。多传或少传参数都拒绝 |
| [prompts/rules.json](../../packages/partners/prompts/rules.json) | 用户能改的规则，见[上下文模块规范](../Knowledge/standards/context-modules.md) |
| [core/partners](../../packages/partners/core/partners) | 数据：库、伙伴文件夹、记忆、头像、技能、用户资料 |
| [core/engine](../../packages/partners/core/engine) | 引擎接口、协调器、设置、快速模型、交接、工具 |
| `core/codex`、`core/antigravity`、`core/opencode`、`core/pi` | 四个外部引擎。Antigravity 和 OpenCode 共用 `core/acp` |
| [core/groups](../../packages/partners/core/groups)、`core/schedules`、`core/system` | 群聊、定时任务、系统能力 |
| [partners-host.mjs](../../packages/runtime-adapter/partners-host.mjs)、[dsh-engine.mjs](../../packages/runtime-adapter/dsh-engine.mjs) | 把伙伴系统装进 Host，并接上 DSH |
| [apps/client/partners](../../apps/client/partners)、[apps/client/talk](../../apps/client/talk)、[apps/client/conversation](../../apps/client/conversation) | 新建和设置、伙伴聊天、普通对话 |

## 数据

都在[数据目录](../../packages/data-home/README.md)的 `assistant/` 下：

| 文件 | 内容 |
| --- | --- |
| `partners.db` | 伙伴、会话、消息、项目、群聊、请求和定时任务 |
| `partners/<伙伴 ID>/` | `SOUL.md`（性格）、`system_prompt.md`、`memories/`、`skills/`、`workspace/`（默认工作目录）、附件和上传的头像 |
| `tasks/<会话 ID>/`、`dialogues/` | 对话的附件和计划，以及不带项目的对话的工作目录 |
| `user.json`、`learned.json` | 用户自己写的资料，和 Vora 整理出来的了解 |
| `default-model.json`、`last-choice.json`、`model-picks.json` | 默认模型、最近一次的选择、收藏和最近用过的模型 |
| `key-engines.json`、`<引擎>-connection.json` | 哪个密钥交给哪个引擎、引擎是否断开、是否沿用用户自己的配置。都不含密钥 |
| `antigravity/`、`opencode/`、`pi/` | 这几个引擎自己的会话和模型缓存 |

### 库

- 库的版本记在 `user_version`。旧库打开时逐版升级，每版一个事务；版本比当前支持的高就拒绝打开。
- 只打开文件头带 `DSHP` 标记的库，空文件和别的库都拒绝。新库先在私有草稿里建好再发布，几个进程同时首次打开也不会抢（[KB-202](../Knowledge/development/knowledge-base.md#kb-202几个进程同时首次打开新-sqlite-库切换-wal-会直接报-database-is-locked)）。
- 名字去空格、统一全半角、忽略大小写后判重。
- 改名字、岗位、职责、头像、性格或能力会产生一版新资料；隐藏、置顶、状态和系统能力不会。写入要带上读到的版本，别处改过就拒绝。
- 删除伙伴先标成 `deleting`，再删文件夹和记录，中途退出下次打开时接着删。引擎自己存的会话文件不删。
- 排队的消息存在会话里，重启和换引擎都不丢。

### 记忆

规则移植自 Cindy 的 Bot Memory（Apache-2.0），代码为本项目重写。

- 每条记忆一个 `<类型>_<标识>.md`。`user`、`feedback`、`project`、`reference` 四类进 `MEMORY.md` 索引，索引会放进提示词；`digest` 是归档，只能检索。
- `MEMORY.md` 由宿主根据条目重建，不手写。
- 用户在页面上编辑时，伙伴刚好改过同一条就拒绝覆盖。
- 只读写本伙伴 `memories/` 里的普通文件，路径穿越、符号链接和硬链接都拒绝。
- 关闭记忆后，索引和记忆工具都不给模型。

### 用户资料

- **关于我**（[user-profile.js](../../packages/partners/core/partners/user-profile.js)）：称呼最多 40 字，介绍最多 4000 字，所有伙伴和对话共用。介绍只有用户能改；伙伴只能用 `user_name_set` 记下用户说过的称呼。没填称呼时用账号的名字。
- **Vora 了解到的**（[profile-study.js](../../packages/partners/core/engine/profile-study.js)）：从用户说过的话里整理，不改「关于我」。
  - 距上次满 24 小时，且用户至少说了 6 句，才整理一次；失败 1 小时后再试。
  - 只读用户自己写的话，不读回答和工具结果，也不读关闭了记忆的伙伴的聊天。内容会发给快速模型的来源。
  - 最多 20 条，逐条可改可删。改过的归用户，模型不再动；删掉的不再写回来。
  - 关掉后不再整理，已有内容也不给模型。
  - 改提示词后要用真实模型试一次，样例里要有粘贴的指令、一次性的事和敏感信息。

## 一条消息怎么走

```text
界面 -> partners/send -> 协调器（写进队列） -> 引擎 -> 事件 -> 时间线 -> 界面
```

协调器是 [conductor.js](../../packages/partners/core/engine/conductor.js)，引擎接口的完整定义在 [interface.js](../../packages/partners/core/engine/interface.js)。

### 发送和队列

- 消息先进队列再打开引擎会话，所以打开得慢或失败都不会丢。
- 出队、写进时间线、交给引擎是一个事务，时间线里只有引擎真正收到的内容。
- 送不出去时，消息留在队首，队列暂停，时间线写明原因，用户点继续才再试。连续 3 轮失败、用户点停止、应用重启后也会暂停。群里交办的活和定时任务例外：送不出去就算失败，告诉交办的一方，不占着队列。
- 排队的消息可以改和删。编辑时这条先被扣住，后面的也不越过它；扣住 120 秒没有续期就放开。
- 用户开始打字时，界面用 `partners/warm` 提前打开已有的引擎会话。只点开对话不预热，因为 Codex 的会话同一时间只能由一个程序写入。

**插话**：引擎支持时，消息可以送进正在跑的这一轮。模型真正读到之前，它仍留在队列里；这一轮没读到就按普通消息接着发，不会丢，也不会发两次。

**对话被别的程序占用**（`thread-in-use`）：队列暂停，用户可以重试，也可以「新开对话继续」。后者在同一个项目里新建对话，把等待的消息和附件搬过去，并附上交接。伙伴自己的聊天只能重试。

### 每轮给模型什么

[prompt.js](../../packages/partners/core/engine/prompt.js) 每次请求都现读，所以改了性格或记忆，下一次请求就生效，不用换会话。

| 内容 | 伙伴的聊天 | 交给伙伴的项目对话 | 没有伙伴的对话 |
| --- | --- | --- | --- |
| 身份、名字、岗位、职责、性格 | 有 | 有 | 无 |
| 记忆说明和索引 | 有 | 有 | 无 |
| 用户资料 | 有 | 有 | 有 |
| 关联项目的文件夹 | 全部 | 只有这个项目 | 只有这个项目（如果有） |
| Vora 的做事规则（`main.rules`） | 只有 Vora | 无 | 无 |
| 开着的应用（`<apps>`） | 有 | 有 | 无 |
| 当前时间 | 有 | 有 | 有 |

- 表里是工作模型收到的。快速模型不带做事规则和 `<apps>`，换成它自己的规则，里面只写应用的名字和说明，不写工具名。
- 时间按发消息那台设备的时区显示；没带时区时用宿主的时区，并要求模型向用户确认。
- 在 DSH 上，伙伴的聊天不带全局 `AGENTS.md` 和项目说明；项目对话保留。
- **查看上下文**：[message-context.js](../../packages/partners/core/engine/message-context.js) 在发送时把 Vora 拼进去的部分写进 `contexts.jsonl`，引擎自己的部分在用户打开时才读。写入失败不影响发送。拿不到的内容不猜。

### 换引擎和重建

以下情况会换一条新的引擎会话：上下文超出窗口或压缩失败、引擎里找不到原会话、换引擎、换工作方式、项目文件夹变了、换人接手。聊天记录、会话 ID 和队列都不变。

- 换引擎只先登记，发出下一条消息时才真的换，所以来回改选没有代价。换失败时消息留在队首。
- 新会话会带一份**交接**（[handoff.js](../../packages/partners/core/engine/handoff.js)）：由代码从聊天记录拼出，不调用模型。最近几轮逐字，更早的每轮一行，总长不超过 16000 字。规则移植自 Cindy（Apache-2.0）。
- 交接只给模型看，用户看到的仍是原话。

### 审批方式

会话不问用户就能做到哪一步，有三档（[permissions.js](../../packages/partners/core/engine/permissions.js)），按对话保存：

| 档位 | 含义 |
| --- | --- |
| 请求批准（`ask`，默认） | 工作目录里可以读写，越界的事先问用户 |
| 帮我批准（`auto`） | 由引擎自带的审查代替用户判断 |
| 完全访问（`full`） | 不问，也没有沙箱 |

- 引擎提供不了的档位按 `ask` 运行，不会因此放宽。进入完全访问每次都要用户确认，伙伴自己改不了档位。
- 正在跑的一轮能换就立即换，换不了的下一轮生效。换到另一个引擎时回到 `ask`，还没发过消息的新对话除外。
- **始终允许**只在当前对话里有效，记在这段对话的 `allowed.json`，只存摘要，不存命令原文，用户可以收回。界面说明它覆盖的范围。计划模式里不生效。
- 停止、重建或关闭会话时，没回答的审批按取消处理。

### 用快速模型做的小事

提示词建议、对话命名、整理用户资料都走快速模型的一次性请求，没有历史和工具。

- **提示词建议**（[suggestion.js](../../packages/partners/core/engine/suggestion.js)）：一轮正常结束、没有别的事在等时，给一句 140 字以内的建议。只存在内存里，12 秒没有结果就不显示，也不用默认文案顶替。
- **对话命名**（[title.js](../../packages/partners/core/engine/title.js)）：先用用户的第一行字，第一轮结束后换成 24 字以内的名字，最多看前 3 轮。用户改过的不再动。

## 新建伙伴与伙伴设置

界面在 `apps/client/partners`，规则在 [settings.js](../../packages/partners/core/engine/settings.js)。

- **新建**：只有名称必填。`partners/create` 一次写入全部内容，任何一项不合法就什么都不建。头像只能先选图库里的，建好后才能上传。
- **模板**：21 位预设伙伴，只是表单的初值，伙伴不记录来自哪个模板。内容在 [templates.mjs](../../apps/client/partners/templates.mjs)，ID 与图库头像一一对应。写人格时不写名字，因为名字可以改；「你」指伙伴，不指用户。
- **设置**有资料、环境、能力、模型、音色、记忆、聊天记录、高级八页。模型和音色的规则见[伙伴设置：模型和音色](../partner-model/README.md)。
- **头像**：图库头像存 `gallery:<ID>`，上传的存 `upload:<摘要>.<扩展名>`。上传限 10 MB，超过 2 MB 的由宿主缩小。加图库头像：把图放进 `scripts/partner-gallery/`，在 `prompts.md` 记下来源，再运行 `build.mjs`。
- **环境**：伙伴和项目多对多关联。伙伴能读写关联项目的所有文件夹，工作目录仍是自己的 `workspace/`。改动从下一轮生效，归档的项目不给文件夹。

### 能力

分应用、技能、连接器、系统四类。前三类记的是关掉的，所以以后新增的默认是开的。

- **应用**：Vora 自带的产品，用 `provideCapabilities(名称, { id, description, tools, skills })` 登记工具和技能（见 [products.js](../../packages/partners/core/engine/products.js)）。不同应用的工具名和技能名不能重复。伙伴靠 `description` 判断一件事该用哪个应用，用户不用点名，所以要写清能做什么；它和工具名一起写进 `<apps>`，因为有的引擎不把工具说明直接给模型看（[KB-431](../Knowledge/development/knowledge-base.md#kb-431codex-不会主动告诉模型有哪些应用工具)）。关掉后工具和技能一起撤走，执行前还会再查一次。
- **应用工具的授权**：工具只能在会话正在进行的一轮里调用，并会收到这一轮的输入和每条输入的授权。用户自己的话给授权，别的伙伴说的话不给。写入需要什么授权由应用决定。
- **技能**：伙伴自己的、应用自带的和引擎里共享的。伙伴可以用 `skill_save` 把学会的做法存成自己的技能。
- **系统**：拉群、新建对话、新建项目、新建伙伴、设定时任务，各有「关闭」「先问我」「始终允许」三档，见[系统能力](system-abilities.md)。

伙伴自带的工具有记忆读写、历史检索（`history_search`、`history_read`）、读别人给的对话链接（`conversation_read`），以及查看和修改自己的设置（`self_profile`、`self_profile_update`）。伙伴只能在当前引擎里给自己换模型，不能改审批方式、应用开关和关联项目。

### 快速模型和工作模型

工作模型动手做事，快速模型先和用户说话（[quick.js](../../packages/partners/core/engine/quick.js)）。只用于伙伴自己的聊天。新建的伙伴默认开启，可以关掉。

- 快速模型只能说话、发语音、读写记忆、查历史和看自己的设置，看不到文件，也不能执行命令。
- 要动手的事用 `start_work` 交给工作模型，交过去的是用户的原话和附件，不是快速模型的转述。一次只做一件，其余排队。补充用 `add_to_work`，停下用 `stop_work`。
- 快速模型每次都会收到 `<work-status>`，写着在做什么、在等什么、刚做完什么。
- 它 90 秒没动静或报错时，由工作模型接手回答，10 分钟后再试。
- 时间线里，`content.quick` 标出快速模型读写的行，`content.work` 标出某件事的步骤。
- 没单独选过时依次取：[quick-presets.js](../../packages/partners/core/engine/quick-presets.js) 里给这个引擎预设的型号、引擎列出的小模型、聊天自己的模型。引擎出了更合适的型号就改预设。
- 改了快速模型的规则（`quickRules`），要用真实模型测一批日常说法，核对该聊天、该开始做、该补充、该停下是否都判断对，以及有没有没调用工具就说「我去看看」。单元测试只核对调度。

### 默认模型

新对话沿用用户最近一次的选择，包括模型、思考强度和审批方式（`startRoute()`）。

- 在对话里换模型或审批方式、在设置里选默认模型，都算最近一次。在伙伴的聊天和设置里选的不算。
- 选过的模型暂时用不了时跟随默认模型，选择保留，来源恢复后自动用回。
- 默认模型由 `defaultModel()` 决定：用户选过且能用就用它；否则先问 DSH，再依次问其他引擎，取第一个有可用模型的。所以没登录 DeepSeek 的用户不会拿到一个用不了的模型（[KB-326](../Knowledge/development/knowledge-base.md#kb-326没有密钥时-dsh-仍上报默认模型-deepseek-official)）。

## 连接器

连接器是用户接入的 MCP 服务，在应用设置里添加，伙伴从中选用。连接、密钥和重连归 [apps/host/connectors](../../apps/host/connectors)，伙伴系统只拿到工具，不知道地址和密钥。

不用 DSH 自带的 MCP 管理，因为它对所有会话生效，不能按伙伴开关，也到不了其他引擎。

- **谁能用**：伙伴的聊天和交给伙伴的项目对话。没有伙伴的对话用不了。
- **审批**：服务没有明确声明只读的工具，都先问用户，完全访问除外。内置的 Vora 连接器不逐次询问。
- **接入方式**：远程服务（Streamable HTTP）、本机程序（stdio）、粘贴 `mcpServers` 配置。远程地址必须是 https，本机可以用 http。不支持旧的 SSE。
- **密钥**：明文存在数据目录的 `connectors/connectors.json`，文件只有本人可读。界面只知道有没有密钥；地址、命令和错误信息里像密钥的内容显示为 `[redacted]`。改了地址的来源，要重新填密钥。
- **登录授权（OAuth）**：第三方服务暂不支持。内置的 Vora 连接器用现有的 Vora 登录，令牌只发往 Vora 的地址，不存进文件。
- **断线**：远程服务按 2 秒到 5 分钟逐次放慢重试；本机程序跑起来过才自动重启，最多 5 次。连续三次没连回来才撤走工具。
- **上限**：连接最多等 60 秒，一次调用最多 5 分钟；每个连接器最多 128 个工具，单次结果最多 10 万字符。
- **已知限制**：服务只改工具的参数说明而不改名时，要重新打开会话才更新。Windows 未验证。

## 引擎

每个引擎实现同一套接口。能力不同时，界面看的是引擎的声明，不按名字判断：

| 引擎 | 谁提供程序 | 用谁的额度 | 子 Agent | 计划模式 | 帮我批准 |
| --- | --- | --- | --- | --- | --- |
| DeepSeek Harness | 随应用安装 | DeepSeek 账号或用户填的密钥 | 有 | 有 | 有 Auto review 时才有 |
| Codex | 用户安装 | 用户的 ChatGPT 账号 | 有 | 有 | ChatGPT 登录时有 |
| Antigravity | 用户安装 | 用户的 Google 套餐 | 有 | 有 | 有 |
| OpenCode | 用户安装 | 用户在 OpenCode 里的账号或免费模型 | 有 | 有 | 无 |
| Pi | 用户安装 | 用户在 Vora 里填的密钥 | 无 | 无 | 无 |

后四个外部引擎共同的规则：

- 启动时查找程序，没找到时每次读模型列表再找一次，装好后不用重启。找到不等于启动，用到时才起进程。
- 登录由程序自己完成，Vora 只问它的状态，不读也不保存它的凭据。
- 断开后不会自动接回来，要用户在设置的「模型引擎」里恢复。
- 默认不带用户自己的插件、技能和 MCP，打开「沿用我的配置」才带上。Pi 没有这个开关，始终不带。
- 伙伴的工具通过进程内的 MCP 服务 `vora_partner` 提供（[partner-mcp.js](../../packages/partners/core/engine/partner-mcp.js)）。
- 空闲 10 分钟关闭会话进程，下一条消息用原会话恢复。Codex 例外，所有对话共用一个进程。
- 超过 500 KB 的静态图先缩到长边 1568 像素再发，聊天里保留原图。

子 Agent 的过程写成 `content.agent` 指向派出它的那次调用，交接时只带结果。

### DeepSeek Harness 引擎

代码在 [dsh-engine.mjs](../../packages/runtime-adapter/dsh-engine.mjs)。每段会话是一个 DSH Agent，创建时装上工作方式、身份、记忆、工具和审批。

- 选了新模型，下一步就由它回答，不用重建会话（KB-252）。
- 关掉的共享技能用同名的不可用条目遮住（KB-217）。
- DSH 自带的定时任务工具被去掉，统一用 Vora 的。
- 同一个 DSH 会话被别处打开时，伙伴报 `native-in-use`，不抢。
- DSH 缺少需要的接口时，只停用这个引擎：聊天记录和设置照常能看，其他引擎照常能用。需要的接口列在 `DSH_ENGINE_INTERFACES`。

### Codex 引擎

代码在 `core/codex/`，用法移植自 Cindy（Apache-2.0，见 `NOTICE`）。

- **查找**：先找 `PATH`，再找 ChatGPT 和 Codex 桌面版自带的程序。Windows 另查 `%LOCALAPPDATA%` 和 npm 目录，只用 `.exe`。
- **身份**：放在线程的 `developerInstructions`。变了就在下一轮开头补送；Codex 压缩会丢掉补送的内容，所以压缩后再补一次（KB-254）。
- **审批**：在请求批准和帮我批准之间换，立即生效；进出完全访问要换沙箱，等下一轮（KB-308）。
- **占用**：线程正被 ChatGPT 桌面版或 Codex 命令行写入时，报 `thread-in-use`（KB-355）。
- **子 Agent**：Codex 停下主线程时不停子 Agent，由引擎逐个停下。它可能比派出它的条目先到，事件要先存着（KB-374）。
- **生图**：始终为伙伴打开，不受用户自己的 Codex 配置影响。
- **退出**：进程意外退出后，下一次请求重新启动。停止一轮不会为此启动它（KB-377）。

### Antigravity 引擎

用本机的 `agy acp`，最低 1.6.1。代码在 `core/antigravity/`，接入依据见[规划 §13](partners-plan.md)。

- **进程**：每个会话一个工作进程，约占 200 MB（KB-340）。启动目录是数据目录里的空目录。
- **后台命令**：命令可以在一轮结束后继续跑，跑完模型会自己再说话，显示为新的一轮。
- **沙盒**：macOS 上 1.6.4 及以上，「请求批准」档在带沙盒的进程里运行。留在沙盒里、认不出删除的命令直接放行，其余问用户。
  - 识别删除靠 [delete-commands.js](../../packages/partners/core/engine/delete-commands.js)，读不懂的命令当作会删除。脚本或别的程序自己删文件认不出来。
  - 改 `.git`、`.env` 这类文件仍然先问（KB-379），但沙盒里的命令改它们不问。
  - 沿用用户配置、其他系统或旧版本时没有沙盒，每条命令都问。
- **完全访问**：由 Vora 逐条放行，不用跳过权限的启动参数。
- **子 Agent**：只报告工具步骤，不报告思考和说的话。
- **沿用配置**：Windows 上数据和用户目录不在同一个磁盘时不能沿用。

### OpenCode 引擎

用本机的 `opencode acp`，最低 2.6.7。代码在 `core/opencode/`。

- **进程**：每个会话一个（KB-357）。模型、额度和登录另走一个只监听本机、密码随机的服务，1 分钟没人用就退出。
- **模型**：没有账号也能用免费模型。不列出 Claude Code 登录带来的模型（[规划 §13](partners-plan.md)），也不列出不能用工具的模型。
- **子 Agent**：总在后台运行，这一轮等它们都做完才结束。OpenCode 停下一轮时不停它们，所以停止时结束整个进程，再用原会话恢复。
- **计划**：靠 Vora 提供的 `present_plan` 工具，模型不调用就没有计划卡。

### Pi 引擎

用用户在 Vora 里填的密钥运行，最低 1.10.0。代码在 `core/pi/`。

- **密钥归谁**：每个密钥同一时间只由一个引擎运行，默认 DSH，在密钥的「运行引擎」里改。改了以后，默认模型和最近的选择跟着走，已有对话留在原来的引擎。
- **能交给 Pi 的密钥**：DeepSeek 官方密钥和在设置里添加的提供商。DeepSeek 的地址被改成别处时不能交，免得密钥发错地方。
- **密钥怎么传**：启动时放在环境变量里，由扩展 [bridge.js](../../packages/partners/core/pi/bridge.js) 读出后立即删除，Pi 执行的命令看不到。不写文件，不进命令行参数。
- **审批**：Pi 自己不问，由这个扩展在每次调用工具前问 Vora，得不到回答就不执行。没加载扩展的进程不使用。

### Windows 引擎安装

首次引导和「设置 → 模型引擎」共用同一套安装任务。只有用户点「安装」或「更新」才下载，装在数据目录的 `assistant/programs/<引擎>/`，每个版本一个文件夹，不改 PATH 和已有的程序。macOS 用各家的官方脚本。

| 引擎 | 安装来源 | 说明 |
| --- | --- | --- |
| OpenCode | [GitHub 发布](https://github.com/anomalyco/opencode/releases/latest)的 Windows ZIP | x64 用 baseline 版 |
| Antigravity | [Google 官方安装器](https://antigravity.google/cli/install.ps1)使用的清单和 `agy.exe` | 不执行 PowerShell 脚本 |
| Pi | [GitHub 发布](https://github.com/earendil-works/pi/releases/latest)的 Windows ZIP | 不需要 Node.js；用户自己装的脚本版需要 22.19 以上 |

- [下载器](../../packages/partners/core/engine/windows-release.js)走环境变量或系统代理，按官方给的摘要校验。
- [安装器](../../packages/partners/core/engine/windows-program.js)解压前检查路径、链接和展开大小，运行 `--version` 成功后才改名启用。
- 更新后保留旧版本的文件夹，正在运行的进程还要用。

## 语音委托

实时通话用被呼叫的伙伴的身份说话，闲聊由语音模型自己答，要查、要做的事交给伙伴。[voice-port.js](../../packages/partners/core/engine/voice-port.js) 是通话和伙伴系统之间唯一的接口，每个方法都要写明 `partnerId`。通话本身见[语音](../voice/README.md)。

- **交任务**：`delegate()` 把一件事变成伙伴的一条输入，和用户打字的授权相同。同一件事重复交不会重复做。任务总是排队，不插进正在跑的一轮，所以每件事都有自己的结论。
- **结果**：正常结束时，最后一条回复就是结果，超过 2000 字取末尾几段。出错、被停止或没有文字回复算失败。
- **取消**：还在排队的撤回，正在做的停下，后面排队的照常继续。
- **等用户**：伙伴停下来等批准或提问时，通话会提醒用户去聊天里处理。
- **通话记录**：`recordCall()` 把说过的话写进伙伴的时间线，并带进下一条输入，伙伴因此知道通话里说了什么。
- 通话结束或等太久，只是不再等结果。伙伴照常做完，回复留在聊天里。

## 检查

日常只跑和改动有关的。假程序都不碰用户自己装的引擎，检查使用临时数据目录。

| 改了什么 | 跑什么 |
| --- | --- |
| 协调器、工具、交接 | `node --test "packages/partners/**/*.test.mjs"`、`scripts/check-partner-core.mjs`、`scripts/check-partner-queue.mjs` |
| 库、伙伴文件夹、记忆 | `scripts/check-partners.mjs` |
| 端点和聊天数据 | `scripts/check-partner-chat.mjs` |
| 设置、能力、模型选择 | `scripts/check-partner-settings.mjs`、`scripts/check-partner-avatar-fit.mjs` |
| DSH 引擎 | `node --test packages/runtime-adapter/index.test.mjs`、`scripts/check-partner-engine.mjs`、`scripts/check-partner-degraded.mjs` |
| Codex | `scripts/check-partner-codex-client.mjs`、`-engine`、`-mcp`、`-switch` |
| Antigravity、OpenCode、Pi | `scripts/check-partner-<引擎>.mjs`，以及同名的 `-engine`、`-switch` |
| 快速模型、提示词建议、计划模式 | `quick.test.mjs`、`scripts/check-partner-suggestion.mjs`、`scripts/check-partner-plan.mjs` |
| 连接器 | `node --test apps/host/connectors/connectors.test.mjs packages/partners/core/engine/connectors.test.mjs` |
| 语音委托 | `scripts/check-voice-port.mjs` |
| Windows 安装 | `node --test packages/partners/core/engine/windows-program.test.mjs` |

`check-shipped-engine.mjs` 用打好的包里的 DSH 跑，没打过包就跳过，发版打包后必跑。其他检查里的 DSH 是较旧的 Web 版，两者组装会话的方式不同，只跑它们不够。

真实账号要人来试，用一位新建的测试伙伴，试完删除：

1. 让它执行一条只读命令，能看到过程和回复。
2. 让它记住一件事，「记忆」页里出现这一条。
3. 换到另一个引擎，问它刚才记住的事和前面做过什么，能接上。
4. 让它在工作目录以外写文件，会出现审批卡。
