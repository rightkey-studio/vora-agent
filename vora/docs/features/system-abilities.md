# 系统能力：接口约定

伙伴可以用 Vora 自己的能力：拉群、新建对话、新建项目、新建伙伴、设定时任务。每一项在伙伴设置「能力 · 系统」里三选一：「关闭」「先问我」（默认）「总是允许」。产品规则见[群聊方案的「伙伴自己拉群」](../group-chat/README.md#伙伴自己拉群)、[伙伴自己新开的对话](../conversation-share/README.md#伙伴自己新开的对话)和[定时任务方案](../scheduled-tasks/README.md)，本文只写数据、接口和工具。

## 流程

伙伴调用工具，宿主查这位伙伴的选择：

- 「关闭」：伙伴拿不到这项工具，还没回答的请求随之失效。
- 「总是允许」：直接做。
- 「先问我」：记下请求，伙伴结束这一轮。用户在请求卡片上选「拒绝」「允许」「总是允许」，宿主执行后把结果作为一条输入送回原来的会话。

界限由宿主检查，不靠提示词。用户点头只认 `partners/request/answer`。被拒绝以后，用户没有再说话之前再次调用同一项能力，直接返回上次的拒绝。新建对话、项目和伙伴还有三条：做群里交办的工作时不能用，这一轮要有用户自己说的话或者刚点的「允许」，一次只等一个请求。用户一次交代了几样（建三位伙伴再拉群），每点一次「允许」，伙伴接着提下一样，不用用户再发话；点「拒绝」、请求作废都不算。

## 接口

| 在哪 | 内容 |
| --- | --- |
| `partners/chat` 与它的事件 `requests` | `requests: SystemRequest[]`，这段对话里还没回答的请求 |
| 群工作的 `attention` | `requests: SystemRequest[]` |
| `partners/request/answer` | `requestId`、`decision: 'once' \| 'always' \| 'refuse'`、可选 `folders`，返回 `{ state, made }`；已经处理过的返回当时的结果。`folders` 只有新建项目能带，要先经 `desktop/addProject` 由用户选过，否则 `access-denied` |
| `partners/profile`、`partners/profile/update`、`partners/create` | `system`：每一项能力对应 `'off' \| 'ask' \| 'always'`；改的时候只写要改的项 |
| 会话消息 `request-answer` | `role: 'notice'`，请求的结果：`ability`、`state`（`granted`、`refused`、`void`）、`made`（没有做成是 `null`）、`name`；`text` 是给伙伴看的 |
| 会话消息 `conversation-opened` | `role: 'notice'`，伙伴新开的对话里的第一条：`title`、`goal`、`by`、`from`、`said`（用户的原话）；不算用户说的话，不能改也不能重发 |
| 名单和项目会话的 `waiting` | 有请求在等时是 `'approval'` |

`SystemRequest` 每项能力的字段写在 [client-api](../../packages/client-api/index.d.mts) 里。

## 伙伴的工具

| 工具 | 做什么 |
| --- | --- |
| `group_open` | 拉群，或往自己拉的群里加人。可选 `project`：写自己关联的项目名，没有关联的返回 `no-project`；不写时用这段对话的项目，再没有而伙伴只关联了一个项目、用户的原话又提到它，就用那一个。这段对话里已经拉过群，返回 `group-exists` 和群名 |
| `conversation_open` | 在自己关联的项目里新建一个由自己做的对话。没有关联项目，或者本对话就是这样开出来的，都没有这个工具。同一个项目里已有同名的，返回 `conversation-exists` 和它的链接 |
| `project_create` | 新建项目，可选一起关联的伙伴，自己自动关联。没有文件夹参数：伙伴能读写关联项目的文件夹，所以只有用户能选。已有同名项目返回 `project-exists` |
| `partner_create` | 新建伙伴，写名字、岗位、职责、性格、头像、音色、原因，可选项目（只能是自己关联的）。头像从图库里选，参数说明里写了每张的样子，选了别人在用的返回 `avatar-taken` 并列出还空着的；音色要和头像的性别一致，由提出新建的伙伴判断；新伙伴的系统能力都是「先问我」，模型用默认的。重名返回 `duplicate-name` |
| `scheduled_task_create`、`scheduled_task_change` | 设、改、暂停、恢复和删除定时任务，规则见[定时任务方案](../scheduled-tasks/README.md) |

## 加一项能力

统一流程在 `packages/partners/core/system/requests.js`，共用的查名字、取用户原话在同目录的 `matter.js`，长度上限在 `limits.js`。拉群是 `core/groups/opening.js`，新建对话是 `core/conversations/opening.js`，新建项目和伙伴是 `core/partners/making.js`，定时任务是 `core/schedules/setting.js`。

1. 在 `core/partners/abilities.js` 登记名字。
2. 向 `SystemRequests.provide` 提供做法。
3. 在 `apps/client/partners/parts.jsx` 的 `SYSTEM` 加一行。
4. 在 `apps/client/groups/Requests.jsx` 加一张卡片。
5. 在 `apps/client/locale.mjs` 的 `group.abilities` 加中英文文案。

漏了界面那三处，`capabilities.test.mjs` 会报错。
