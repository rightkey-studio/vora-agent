# 任务看板与伙伴拉群：接口约定

产品规则以[任务看板方案](../task-board/README.md)和[群聊方案的「伙伴自己拉群」](../group-chat/README.md#伙伴自己拉群)为准。本文只定数据、状态推导、RPC 和工具，界面和底层都按它写；要改先改这里。

## 名词

| 代码里 | 指什么 |
| --- | --- |
| board task（`board_tasks`） | 看板上的一件任务。库里已有的 `tasks` 表是项目会话，两者不混用 |
| run（`group_work`） | 群里交办的一次工作，是某件任务的一次执行。退回重做是同一件任务的又一次执行，用同一个会话，会话已删才新开。检查别人的活也是一次执行，`request.checks` 为真，挂在被检查的任务下，不另成任务 |
| lead | 大任务的负责人，也就是 `ownerId` |

## 数据（伙伴库第 9 版，只升这一次）

- `partner_profiles.can_open_groups`：「可以拉群」，默认 0，旧伙伴也是 0。不进资料版本，伙伴的任何工具都改不了它，只有 `partners/profile/update` 和拉群请求选「总是允许」能改。单独改它时不检查、也不增加资料版本。
- `group_requests`：拉群或往群里加人的请求。记是谁、在哪个会话提的、想拉谁和各自分工、群名、目标、原因、用户原话的消息编号、状态（`open`、`granted`、`refused`、`void`）、建成的群。同一个会话最多一条 `open`，由唯一索引保证；会话或伙伴删除时一起删，伙伴暂停、群被删、那件群工作结束时转为 `void`。想拉的人都暂停或删除了，也转为 `void`，并告诉提请求的会话；只少了几位，就拉剩下的。同一个会话里换了人或目标再提一次，旧的转为 `void`，出一条新编号的请求，用户不会同意到没看过的内容。
- `board_tasks`：`parent_id`（最多两级，触发器拦第三级）、`kind`（`task`、`bug`）、`title`、`goal`、`steps`（怎么复现）、`raised_by`、`owner_kind`（`partner`、`user`、空）、`owner_id`、`owner_name`（伙伴删除后，已关闭的任务靠它显示名字；没关闭的清空负责人）、`assigned_by`（空是用户；等于负责人自己的，是它给自己留的那部分，做完就关闭）、`project_id`、`group_id`（一个群最多属于一件大任务）、`session_id`、`due_at`、`source_json`、`candidate`、`position`、`returns`、`delivered_at`、`result_json`、`closed`（空、`done`、`dropped`）、`closed_at`。**没有状态列。**
- `group_work.task_id`：这次执行属于哪件任务。群里开始的每件工作都有任务；群有大任务时挂在它下面。
- `board_plans`：对话里的计划卡片。同一个会话最多一张 `open`，伙伴再提一次就替换它。

## 状态怎么推导

由上到下，第一条成立的就是：

| 列 | 条件 |
| --- | --- |
| `done` | `closed` 不为空 |
| `confirm` | 有拉群请求、批准、提问、计划或停住的队列在等用户；群停下来问要不要继续；Bug 退回到上限；做完了且由用户派出；中断了没人接着做 |
| `doing` | 会话正在做或排着队；在等别的伙伴；做完了等派活的伙伴看；大任务有小任务开过工 |
| `todo` | 其余 |

小任务里有要用户确认的，它自己和所属大任务都算 `confirm`，大任务的 `ask` 写明是哪一件。界面不自己推导，只用 `column`。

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
    taskId: string, title: string, returns: number } | null,  // 只在 confirm 有；后三项说的是要确认的那一件，可能是大任务下的小任务
  result: { text: string, files?: object[] } | null,
  children: { done: number, total: number } | null,          // 大任务才有
  source: { text: string, links: string[] } | null,
  createdAt: number, updatedAt: number, closedAt: number | null,
}
```

`text` 是伙伴或模型写的原文；固定说法由界面按 `kind` 走中英文文案。

## RPC

看板（都是用户的操作）：

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `board/list` | 无 | `{ tasks, cursor }`，不含候选 |
| `board/events` | `cursor` | 长轮询，和 `groups/events` 同一套；事件 `{ type: 'task', task }`、`{ type: 'removed', taskId }` |
| `board/add` | `title`、`projectId?`、`dueAt?` | 任务，进 `todo` 最前面，没有负责人 |
| `board/update` | `taskId`、`title?`、`goal?`、`owner?`、`projectId?`、`dueAt?` | 任务。开工后不能换负责人，返回 `already-started` |
| `board/move` | `taskId`、`beforeId`（空是最后） | 任务，只在同一列、同一层里排先后 |
| `board/open` | `taskId` | `{ kind: 'group', groupId }` 或 `{ kind: 'chat', chatId, draft }`；没开工时 `draft` 是写好的任务，没有负责人的打开 Vora |
| `board/start` | `taskId` | 同 `board/open`，并把任务直接发出去；重复调用只开工一次 |
| `board/accept` | `taskId` | 通过；用户自己的事打勾也用它 |
| `board/return` | `taskId`、`text` | 退回，话送进原来的群或会话 |
| `board/carry-on` | `taskId` | Bug 退回到上限后让它接着改，重新数 |
| `board/drop`、`board/reopen`、`board/delete` | `taskId` | 不做、重新打开、删除 |
| `board/plan/start` | `planId`、`rows: [{ id, on, owner }]` | `{ started }`，勾上的一起派出去；点两次只派一次 |
| `board/plan/dismiss` | `planId` | 收起卡片 |

项目关着、伙伴已删这类失败沿用现有错误码。

已有接口上加的：

| 在哪 | 加什么 |
| --- | --- |
| `partners/send` | 可选 `taskId`：这句话就是开工，或是对这件任务说的 |
| `partners/chat` 与它的事件 | `requests: GroupRequest[]`（事件 `requests`）、`boardTask: BoardTask \| null`（这段对话正在做或等确认的那件，事件 `board-task`；`task` 已经是项目会话本身）、`taskPlan`（事件 `task-plan`） |
| `partners/profile`、`partners/profile/update` | `canOpenGroups: boolean` |
| `partners/group-request/answer` | `requestId`、`decision: 'once' \| 'always' \| 'refuse'`，返回 `{ groupId }`；已经处理过的返回当时的结果 |
| 群对象（列表、快照、`group` 事件） | `goal: { taskId, text, done, total } \| null`，没有目标是 `null`；`openedBy: string \| null` |
| 群工作的 `attention` | `requests: GroupRequest[]` |
| `groups/open` 与它的事件 | `task: BoardTask \| null`（事件 `task`）：大任务等确认时，输入框上方用它出「通过、退回」 |
| 群消息 | `content.kind: 'opened'`，`by` 是拉群的伙伴、`members` 是一起进来的；`content.kind: 'brief'`，`said: { id, text }[]` 是用户原来交代这件事的几句。只带文字，附件不带 |
| 会话消息 | `content.kind: 'group-answer'`（`role: 'notice'`，`source: 'host'`）：拉群请求的结果，`state` 是 `granted`、`refused`、`void`，`groupId`、`name`；`text` 是给伙伴看的，界面按 `state` 走文案。进私聊时带 `work`，和 `group-work` 一样是要求不是步骤，要始终显示 |
| 名单和项目会话的 `waiting` | 有拉群请求时也是 `'approval'` |

```ts
type GroupRequest = { id: string, partnerId: string, chatId: string, groupId: string | null, name: string, goal: string, reason: string,
  members: { id: string, name: string, duty: string }[], createdAt: number }   // groupId 不为空是往这个群里加人
type TaskPlan = { id: string, title: string, rows: { id: string, title: string, goal: string, owner: BoardTask['owner'], on: boolean, candidate: boolean }[] }
```

## 伙伴的工具

| 工具 | 做什么 |
| --- | --- |
| `group_open` | 拉群或往这件任务的群里加人。没有权限时由宿主记下请求并让伙伴结束这一轮，结果由宿主作为一条输入送回来 |
| `task_view` | 看任务和候选 |
| `task_create` | 新建、提 Bug、留候选；要派出去的大事出计划卡片，用户点了才建 |
| `task_update` | 改标题、补复现步骤、换自己派出去的小任务的负责人、移出大任务 |
| `task_deliver` | 交结论，或对自己派出、自己提的那件说通过、退回 |

群里说话的快速模型用另一组工具，只在有目标的群里出现：

| 工具 | 做什么 |
| --- | --- |
| `review_work` | 对 `<to-review>` 里的一件说通过或没通过。没通过的由宿主 @ 做的人、送回原会话并记一次退回，模型不用再派 |
| `start_work` 的 `checks` | 必填：检查第几件，不是检查就填 0 |
| `continue_work` | 除了接着做在等人的工作，也能接着做自己做过的；由别的伙伴引起的算一次退回 |

派活的人读了交付，没有退回、没有 @ 做的人、也没有开始检查，就算通过。没有目标的群，提示词、工具和行为都和原来一样，只是每件工作在库里自动成为一件任务。

用户点头只认 RPC。伙伴在同一个会话里被拒绝后，用户没有再说话之前再次调用 `group_open` 直接返回上次的拒绝。

常量集中在 `core/board/limits.js`。`RETURNS_MAX = 3`：任何一件任务（不只 Bug）第 3 次被退回时，宿主不再开工，把群的 `halt` 设成 `asking`。用户点继续（`groups/continue`）就清零并自动接着改；用户在群里说了话也重新数。

拉群的流程在 `core/groups/opening.js`，群里的目标、退回和续聊在 `core/groups/coordinator.js`，任务表在 `core/board/store.js`。
