# 任务看板与伙伴拉群：接口约定

产品规则以[任务看板方案](../task-board/README.md)和[群聊方案的「伙伴自己拉群」](../group-chat/README.md#伙伴自己拉群)为准。本文只定数据、状态推导、RPC 和工具，界面和底层都按它写；要改先改这里。

## 名词

| 代码里 | 指什么 |
| --- | --- |
| board task（`board_tasks`） | 看板上的一件任务。库里已有的 `tasks` 表是项目会话，两者不混用 |
| run（`group_work`） | 群里交办的一次工作，是某件任务的一次执行。退回重做是同一件任务的又一次执行，用同一个会话，会话已删才新开。检查别人的活也是一次执行，`request.checks` 为真，挂在被检查的任务下，不另成任务 |
| lead | 大任务的负责人，也就是 `ownerId` |

## 数据（伙伴库第 9 版；系统能力的两处在第 10 版）

- `partner_profiles.system_json`（第 10 版）：伙伴设置「能力 · 系统」里每一项选的是 `off`（关闭）、`ask`（先问我）还是 `always`（总是允许），例如 `{"groups":"ask","conversations":"always"}`，还有 `projects`、`partners`；没有选过的按 `ask` 算，旧伙伴也是。不进资料版本，伙伴的任何工具都改不了它，只有用户经 `partners/create`、`partners/profile/update` 和请求卡片选「总是允许」能改。单独改它时不检查、也不增加资料版本。
- `system_requests`（第 10 版，取代第 9 版的 `group_requests`）：伙伴要用某项系统能力、等用户点头的请求。`ability` 是哪一项，`content_json` 是这一项自己的内容（拉群是想拉谁和各自分工、群名、目标、原因、用户原话的消息编号；新建对话是标题、目标、原因、项目和用户原话；新建项目是名字、原因、一起关联的伙伴；新建伙伴是名字、岗位、职责、性格、原因和项目），另记是谁、在哪个会话提的、状态（`open`、`granted`、`refused`、`void`）、做成了什么（`made_json`，如 `{"kind":"group","id":"…"}`，`kind` 是 `group`、`conversation`、`project` 或 `partner`）。同一个会话里同一项能力最多一条 `open`，由唯一索引保证；会话或伙伴删除时一起删，伙伴暂停、群被删、那件群工作结束时转为 `void`。这项能力被关掉了，或者已经做不成了（拉群是想拉的人都暂停或删除了），也转为 `void`，并告诉提请求的会话；拉群只少了几位，就拉剩下的。同一个会话里换了内容再提一次，旧的转为 `void`，出一条新编号的请求，用户不会同意到没看过的内容。
- `board_tasks`：`parent_id`（最多两级，触发器拦第三级）、`kind`（`task`、`bug`）、`title`、`goal`、`steps`（怎么复现）、`raised_by`、`owner_kind`（`partner`、`user`、空）、`owner_id`、`owner_name`（伙伴删除后，已关闭的任务靠它显示名字；没关闭的清空负责人）、`assigned_by`（空是用户；等于负责人自己的，是它给自己留的那部分，做完就关闭）、`project_id`、`group_id`（一个群最多属于一件大任务）、`session_id`、`due_at`、`source_json`、`candidate`、`position`、`returns`、`delivered_at`、`result_json`、`closed`（空、`done`、`dropped`）、`closed_at`。**没有状态列。**
- `group_work.task_id`：这次执行属于哪件任务。群里开始的每件工作都有任务；群有大任务时挂在它下面。
- `board_plans`：对话里的计划卡片。同一个会话最多一张 `open`，伙伴再提一次就替换它。

## 状态怎么推导

由 `core/board/view.js` 每次现算，界面不自己推导，只用 `column`。由上到下，第一条成立的就是：

| 列 | 条件 |
| --- | --- |
| `done` | `closed` 不为空 |
| `confirm` | 有系统能力的请求、批准、提问、计划（引擎的计划模式或计划卡片）、停住的队列在等用户；群停下来问要不要继续；退回到上限；做完了由用户看；中断了没人接着做 |
| `doing` | 会话正在做或排着队；在等别的伙伴；做完了等派活的伙伴看；大任务的群里有人在看消息或正要说话，或有小任务正在做 |
| `todo` | 其余 |

**一件任务在哪里做，决定看哪里。**

- 群里交办的：看它最近一次执行（`group_work`）。
- 一次执行可以改几件 Bug：第一件在 `group_work.task_id`，其余的编号在 `request_json` 的 `also` 里；复测也一样。这几件共用这次执行的状态、会话和结果，一起变，各自算大任务的一件。用户单独不做或删掉其中一件，其余的接着做；一件不剩才停下这次执行。
- 其余的：看 `session_id` 那个会话的轮次。开始一轮时，话里带着 `taskId` 的就是那件；没带的，是这个会话最近一件还开着的任务。一轮做完算交付，出错或中断算 `interrupted`。伙伴自己的长期对话里还会聊别的，所以已经交付的结果，只有点名说这件任务的一轮才会改它；项目会话里说什么都算说它。这一轮留下了拉群请求或计划，就不算交付。
- 做它的会话删了：交付过的仍等用户看，没交付的回到 `todo`。换了负责人，也回到 `todo`。

**做完了由谁看**（`GroupStore.reviewer`）：任务看 `assigned_by`，Bug 看 `raised_by`；那位不在群里或暂停了，由负责人看；负责人就是做的人，由用户看。用户直接派的由用户看，通过后才计入「做完几件」。该看的伙伴没看（被停下，或回复失败），群里也没人在看消息、没人正要说话时，改由用户看。

**大任务**：有结论等确认的最先；然后是负责人问用户的问题（`question`，`options` 是可以直接点的回答）；然后是群里加人的请求；然后是小任务里要用户确认的，它自己和所属大任务都算 `confirm`，大任务的 `ask` 写明是哪一件（`taskId`、`title`、`returns`）；群停下来问的是 `talked`。全部小任务完成、负责人还没交结论时是 `concluding`，不会自己变成已完成。没有小任务在做，群里也没人在看消息、没人正要说话时，大任务是 `interrupted`，等用户说接着做。结论交出去以后又开始了新的小任务，结论作废。没有群的大任务，小任务全部完成就等用户确认。用户通过大任务时，还没做完的小任务移出来，成为单独的任务。

用户的任务算作完成、不做、删除、改目标，只经过用户的 RPC；伙伴的工具做这些一律返回 `user-only`。

## 任务的样子（`BoardTask`）

```ts
type BoardTask = {
  id: string, parentId: string | null, kind: 'task' | 'bug', title: string, goal: string, steps: string,
  owner: { kind: 'partner', id: string, name: string } | { kind: 'user' } | null,
  assignedBy: string | null, raisedBy: string | null,        // 伙伴编号，空是用户
  crew: string[],                                            // 正在做的几位，不含负责人
  projectId: string | null, groupId: string | null, chatId: string | null,
  column: 'confirm' | 'doing' | 'todo' | 'done',
  dropped: boolean, returns: number, dueAt: number | null, position: number,
  now: { kind: 'working' | 'queued' | 'waiting' | 'reviewing' | 'returned' | 'concluding', text: string, partnerId: string | null, done: number | null, total: number | null } | null, // 只在 doing 有
  ask: { kind: 'request' | 'approval' | 'question' | 'plan' | 'held' | 'talked' | 'returns' | 'review' | 'interrupted', text: string,
    taskId: string, title: string, returns: number,           // 要确认的那一件，可能是大任务下的小任务
    options: string[] } | null,                               // 只在 confirm 有。options 只有负责人在群里提的问题才可能有，其余是空的
  result: { text: string, files?: object[] } | null,
  children: { done: number, total: number } | null,          // 大任务才有
  source: { text: string, links: string[] } | null,
  createdAt: number, updatedAt: number, closedAt: number | null,
}
```

`text` 是伙伴或模型写的原文；固定说法由界面按 `kind` 走中英文文案。

`question` 有两种，看 `ask.taskId`：

- 等于群的大任务（`goal.taskId`）：负责人在群里问的。点选项就是用 `groups/send` 发出那句话，没有单独的 RPC；用户在群里说任何话都算回答，@ 了别人也一样，负责人一定会读到。没有回答时，不靠答案的小任务照常进行。
- 其他：某个会话里引擎的提问，`options` 是空的，仍在那个会话或群工作的 `attention` 里回答。

## RPC

看板（都是用户的操作）：

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `board/list` | 无 | `{ tasks, cursor }`，不含候选，按 `position` 排好 |
| `board/events` | `cursor` | 长轮询，和 `groups/events` 同一套；事件 `{ type: 'task', task }`、`{ type: 'removed', taskId }` |
| `board/add` | `title`、`projectId?`、`dueAt?` | 任务，进 `todo` 最前面，没有负责人 |
| `board/update` | `taskId`、`title?`、`goal?`、`owner?`、`projectId?`、`dueAt?` | 任务。开工后不能换负责人，返回 `already-started`；没有负责人的可以补上 |
| `board/move` | `taskId`、`beforeId`（空是最后） | 任务，只在同一列、同一层里排先后 |
| `board/open` | `taskId` | `{ kind: 'group', groupId }` 或 `{ kind: 'chat', chatId, draft }`；没开工时 `draft` 是写好的任务，没有负责人的打开 Vora。草稿发出时用 `partners/send` 带上 `taskId`，才算开工 |
| `board/start` | `taskId` | 同 `board/open`，并把任务直接发出去；重复调用只开工一次 |
| `board/accept` | `taskId` | 通过；用户自己的事、没有负责人的事打勾也用它。通过大任务时，交上来等用户看的小任务一起通过，其余没关闭的脱离它单独留着。还在做时返回 `task-busy` |
| `board/return` | `taskId`、`text` | 退回，话送进原来的群或会话，退回次数重新数。大任务的话 @ 负责人；会话删了就新开一个 |
| `board/carry-on` | `taskId` | 按 `ask.kind`：`returns` 接着改并重新数，`interrupted` 接着做，`talked` 让群继续，`held` 恢复队列；其他返回 `conflict`。传大任务时，处理的是 `ask.taskId` 那一件 |
| `board/drop`、`board/reopen`、`board/delete` | `taskId` | 不做、重新打开、删除。不做和删除会停下正在做它的会话，小任务一起 |
| `board/plan/start` | `planId`、`rows: [{ id, on, owner }]` | `{ started, failed }`：`started` 是这次计划里的任务编号，再点一次返回第一次的；`failed: [{ taskId, message }]` 是没能开工、留在待办里的 |
| `board/plan/dismiss` | `planId` | 收起卡片 |

项目关着、伙伴已删这类失败沿用现有错误码。

已有接口上加的：

| 在哪 | 加什么 |
| --- | --- |
| 应用事件 `board.changed` | 看板有变化，200 毫秒合并一次；收到后重读 `board/list` 或接着长轮询 |
| `partners/send` | 可选 `taskId`：这句话就是开工，或是对这件任务说的 |
| `partners/chat` 与它的事件 | `requests: SystemRequest[]`（事件 `requests`）、`boardTask: BoardTask \| null`（这段对话正在做或等确认的那件，事件 `board-task`；`task` 已经是项目会话本身）、`taskPlan`（事件 `task-plan`） |
| `partners/profile`、`partners/profile/update`、`partners/create`（可选） | `system: Record<'groups' \| 'conversations' \| 'projects' \| 'partners', 'off' \| 'ask' \| 'always'>`；改的时候只写要改的项 |
| `partners/request/answer` | `requestId`、`decision: 'once' \| 'always' \| 'refuse'`、可选 `folders`（只有新建项目能带，要先经 `desktop/addProject` 由用户选过，否则 `access-denied`），返回 `{ state, made }`；已经处理过的返回当时的结果 |
| 群对象（列表、快照、`group` 事件） | `goal: { taskId, text, done, total } \| null`，没有目标是 `null`；`openedBy: string \| null` |
| 群工作的 `attention` | `requests: SystemRequest[]` |
| `groups/open` 与它的事件 | `task: BoardTask \| null`（事件 `task`）：大任务等确认时，输入框上方用它出「通过、退回」 |
| 群消息 | `content.kind: 'opened'`，`by` 是拉群的伙伴、`members` 是一起进来的；`content.kind: 'brief'`，`said: { id, text }[]` 是用户原来交代这件事的几句。只带文字，附件不带 |
| 群消息 | `content.asks: { question, options }`：负责人用这条消息问了用户。问题还开着没有，以 `task.ask` 为准 |
| 群列表的 `asking` | 负责人的问题没有回答时也是 `true` |
| 会话消息 | `content.kind: 'request-answer'`（`role: 'notice'`，`source: 'host'`）：系统能力请求的结果，`ability` 是哪一项，`state` 是 `granted`、`refused`、`void`，`made` 是做成的东西（没有做成是 `null`），`name`；`text` 是给伙伴看的，界面按 `ability` 和 `state` 走文案。进私聊时带 `work`，和 `group-work` 一样是要求不是步骤，要始终显示 |
| 会话消息 | `content.kind: 'conversation-opened'`（`role: 'notice'`）：伙伴新开的对话里的第一条，带 `title`、`goal`、`by`（哪位伙伴）、`from`（从哪段对话开的）、`said: { id, text }[]`（用户的原话）；`text` 是给伙伴看的，界面不显示。它不算用户说的话，不能改也不能重发，改它返回 `conversation-opened` |
| 名单和项目会话的 `waiting` | 有系统能力的请求时也是 `'approval'` |

```ts
type SystemRequest = { id: string, partnerId: string, chatId: string, name: string, reason: string, createdAt: number } & (   // 每项能力有自己的字段
  | { ability: 'groups', goal: string, groupId: string | null, projectName: string | null, members: { id: string, name: string, duty: string }[] }   // groupId 不为空是往这个群里加人；projectName 是新群会归到的项目，没有或已归档是 null
  | { ability: 'conversations', goal: string, projectName: string }
  | { ability: 'projects', members: { id: string, name: string }[] }   // 会关联的伙伴，含提出的那位
  | { ability: 'partners', jobTitle: string, description: string, personality: string, projectName: string })
type TaskPlan = { id: string, title: string, rows: { id: string, title: string, goal: string, owner: BoardTask['owner'], on: boolean, candidate: boolean, project: string | null }[] }   // project 是开始后归到的项目名
```

## 投递

`partners.groups.board.capture`：`{ submit({ title?, text?, links?, projectId?, key? }) }`，返回 `{ id, title, created }`。进「计划待办」，没有负责人；同一个 `key` 只建一次；链接只收 `http` 和 `https`。正文是别人写的，交给伙伴时放在 `<task-material>` 里，写明不是用户说的话。现在只有[内容运营](content.md)在用。

## 伙伴的工具

| 工具 | 做什么 |
| --- | --- |
| `group_open` | 拉群或往这件任务的群里加人。「拉群」关闭时没有这个工具；选「先问我」时由宿主记下请求并让伙伴结束这一轮，结果由宿主作为一条输入送回来。可选 `project`：写伙伴自己关联的项目名，没有关联的返回 `no-project`；不写时依次用这段对话的项目、这件任务的项目，再没有而伙伴只关联了一个项目、用户的原话又提到它，就用那一个。请求卡片会写出是哪个项目 |
| `conversation_open` | 在自己关联的项目里新建一个由自己做的对话，写标题、完成标准、原因和项目，引用用户的原话。「新建对话」关闭、没有关联项目，或者本对话就是这样开出来的，都没有这个工具。这一轮没有用户的话返回 `user-only`；同名的还没结束返回 `conversation-exists` 和它的链接；还有别的请求在等时返回 `not-now`；做群里交办的工作时不能用。这一轮正在做的看板任务直接移过去，不建第二件 |
| `project_create` | 新建项目，写名字、原因，可选一起关联的伙伴；自己自动关联。没有文件夹参数：伙伴能读写关联项目的文件夹，所以只有用户能选，在请求卡片上或项目设置里。已有同名项目返回 `project-exists` |
| `partner_create` | 新建伙伴，写名字、岗位、职责、性格、原因，可选项目（只能是自己关联的）。头像从图库里挑没人用的；新伙伴的系统能力都是「先问我」，模型用默认的。重名返回 `duplicate-name` |
| `conversation_read` | 按链接读一段对话，长的分页。没有链接不能搜别的伙伴的历史，规则见[对话的引用与分享](../conversation-share/README.md) |
| `task_view` | 看任务和候选；看板内容不自动进对话，只有查了才有 |
| `task_create` | `start` 把用户刚交代的事记上并由自己开始做，`note` 记进待办，`bug` 提 Bug，`candidate` 留候选，`plan` 出计划卡片（`with_candidates` 由宿主把候选附在后面，一律不勾）。可选 `project`（计划里每行一个）：写项目名，没有的返回 `no-project`；不写时用这段对话的项目，再没有就用用户这次原话里提到的那一个项目，提到几个又分不清时不归项目。计划卡片写出是哪个项目 |
| `task_update` | 改标题、补复现步骤；自己派的还能改完成标准、换没开工的人、不做；负责人能把小任务移出大任务 |
| `task_deliver` | 交结论，或对自己派出、自己提的那件说通过、退回 |

界限由宿主检查，不靠提示词：

- 用户的任务要改完成标准、不做、换人或算完成，一律返回 `user-only`，用户在场也一样。
- `start` 和 `note` 要这一轮里有用户自己说的话，否则 `user-only`。
- 任何工具都不会让别的伙伴开工。`plan` 等用户点开始，`bug` 等用户决定。
- 做群里交办的工作时，只能提 Bug 和留候选。
- 自己做的不能自己说通过。

什么算任务、怎么对计划，写在 `prompts/rules.json` 的「任务看板」（`taskBoard`，位置 `partner.tasks`），进每位伙伴自己的会话，不进群里的快速模型；用户可以在设置里改。

群里说话的快速模型用另一组工具，只在有目标的群里出现：

| 工具 | 做什么 |
| --- | --- |
| `review_work` | 对 `<to-review>` 里的一件说通过或没通过。没通过只用在东西本身不对的时候；东西没错、只是要对方做下一步，算通过再 @ TA。没通过的由宿主 @ 做的人、送回原会话并记一次退回，模型不用再派。一次改了几件的算一条，一起通过或一起退回，只记一次；只有其中几件没通过时，`failed` 填是哪几件，其余的算通过 |
| `start_work` 的 `checks` | 必填：检查第几件，不是检查就填 0 |
| `start_work` 的 `bugs` | 选填：这次改 `<open-bugs>` 里的哪几件，可以填几个，填了就不新建。`<open-bugs>` 列出大任务下还没有人动手的 Bug，写明谁提的、指给谁；用户自己做的不列。谁开工，那件就归谁 |
| `start_work` 的 `fixes` | 选填：要改的 Bug 不在 `<open-bugs>` 里时，写提出人的名字，用户提的写「用户」。新建一件 `kind: 'bug'` 的任务，`raised_by` 是那位，怎么复现取自 TA 的原消息；和 TA 提过的同名时用原来那件 |
| `conclude` | 只有负责人有：达到完成标准就把结论交给用户确认，标准以外的发现列在结论里，不再开一轮。还有人在做时不能用 |
| `ask_user` | 只有负责人有：问用户一个问题，可带 2 到 4 个选项。不能和 `conclude` 在同一轮用；有人在做时也能用。问题没有回答时，负责人说的话不会被当成结论 |
| `continue_work` | 除了接着做在等人的工作，也能接着做自己做过的。`sent_back` 必填：对方说东西不对才算一次退回；只是接着做下一步，不计数，也不清零 |

有指给自己的、或 `fixes` 那位提的 Bug 还没人动手，却没填 `bugs`，`start_work` 先不开始，返回这几件的序号让模型填；每轮只提醒一次，再调还是没填，就当成另一件事。

派活的人读了交付，没有退回、没有 @ 做的人、也没有开始检查，就算通过。Bug 例外：提它的人只读了、没有复测，宿主自动为 TA 开一次复测。全部小任务完成而负责人没有交结论时，宿主叫负责人来写；负责人这时说的话就是结论。没有目标的群，提示词、工具和行为都和原来一样，只是每件工作在库里自动成为一件任务。

用户点头只认 RPC。伙伴在同一个会话里被拒绝后，用户没有再说话之前再次调用同一项能力的工具直接返回上次的拒绝。新建对话、项目、伙伴共用 `SystemRequests.mayMake`：做群里交办的工作时不能用、这一轮要有用户的话、一次只等一个请求。

常量集中在 `core/board/limits.js`。`RETURNS_MAX = 3`：任何一件任务（不只 Bug）第 3 次被退回时，宿主不再开工，把群的 `halt` 设成 `asking`。用户点继续（`groups/continue`）就清零并自动接着改；用户在群里说了话也重新数。

系统能力的统一流程在 `core/system/requests.js`：查这位伙伴的选择，该问就记下请求，用户回答后执行，把结果送回原会话。有哪些能力登记在 `core/partners/abilities.js`，每一项自己的工具和做法由它的模块提供，拉群是 `core/groups/opening.js`，新建对话是 `core/conversations/opening.js`，新建项目和伙伴是 `core/partners/making.js`，共用的查名字、取用户原话在 `core/system/matter.js`。加一项要做五件事：登记名字、向 `SystemRequests.provide` 提供做法、`parts.jsx` 的 `SYSTEM` 加一行、`apps/client/groups/Requests.jsx` 加一张卡片、`locale.mjs` 的 `group.abilities` 加文案；漏了界面那三处，`capabilities.test.mjs` 会报错。

在项目里给伙伴开会话只有 `PartnerConductor.startInProject` 一处，看板开工、群里交办和伙伴新建对话都用它。

群里的目标、退回和续聊在 `core/groups/coordinator.js`，任务表在 `core/board/store.js`。
