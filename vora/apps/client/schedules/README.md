# 定时任务界面

规则和取舍见[定时任务方案](../../../docs/scheduled-tasks/README.md)。到点执行在 `packages/partners/core/schedules/`，这里只负责显示和操作。

| 文件 | 内容 |
|---|---|
| `words.mjs` | 全部中英文文案；时间、周期怎么说；分组；把 DSH 的旧任务读成同样的字段；哪一段对话末尾要显示「没做成」 |
| `store.mjs` | 整个应用共用的一份任务列表（`follow.mjs` 跟随 Host 的变化），以及开关、改时间、立即执行、删除、撤销；`writeWords` 把开头写进某段对话的输入框 |
| `List.jsx` | 列表。`Beside` 是对话右侧工作区的标签，`Page` 是「更多」里的整页，两者用同一个列表 |
| `Told.jsx` | 对话里的部分：代替时间的那一行、「没做成 · 重试」、标题栏的时钟按钮。`showTask(id)` 在右侧打开列表并展开这个任务 |

- 任务有两个来源，合成一份列表：Vora 的（`schedules/*`，新任务都在这里）和 DSH 以前留下的（`automation/*`，行上带 `dsh`）。DSH 的不推送变化，列表可见时才定时重读；它没有「改内容」，删除不能撤销，所以先确认。
- 新建和改内容都没有表单：把开头写进输入框，由用户说完。用户已经打了字时保留，写在后面。整页里没有当前对话，用 Vora 的对话。
- 请求卡片在 `groups/Requests.jsx`，能力设置在 `partners/parts.jsx` 的 `SYSTEM`。
- 测试：`node --test apps/client/schedules/schedules.test.mjs`；时间行和重试的位置在 `talk/rows.test.mjs`。
