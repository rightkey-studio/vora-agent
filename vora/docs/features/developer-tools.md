# 上下文与开发者工具

回答两个问题：发给模型的到底是什么，占了多少；应用里各样东西由什么组成，在哪里改。设计取舍见[设计稿](../context-inspector/README.md)。

| 入口 | 看什么 | 代码 |
| --- | --- | --- |
| 对话右侧的「上下文」标签页 | 这段对话的用量和结构 | `apps/client/context`、`apps/client/workspace/Context.jsx` |
| 「更多」里的「开发者工具」 | 总览、伙伴、项目、群聊、技能、提示词 | `apps/client/developer` |

两处共用一套树、正文和编辑框（`Tree.jsx`、`Words.jsx`）。一行是什么、能不能改、存到哪里，由数据决定（`context/parts.mjs`、`context/sources.mjs`、`developer/trees.mjs`），组件不认得具体内容。

## 数据

- **每条消息的用量和内容**：`packages/partners/core/engine/message-context.js` 和 `usage-log.js`，存在各对话自己的目录里（`contexts.jsonl`、`usage.jsonl`），清空对话时一起删。引擎有自己的记录时，以前的对话按它补回（Codex）。
- **模型读了什么**不只来自用户消息：快速模型交办的事、群里派的活、伙伴新开的对话、定时任务和批准的计划也各开一轮，在时间线里是 `notice`。新增一种由宿主开启的轮次时，把它的 `kind` 加进 `message-context.js` 的 `OPENING`。
- **总览**：`partners/context/latest` 一次给出所有对话最近一次的用量。没有记录的旧对话逐个补读，最多 30 段。同一个结果的 `today` 是今天每个小时的 tokens，画成「今天的用量」：平时写今天的合计，指到哪一小时写哪一小时的，还没到的钟点不画。只有带 `input` 的用量记录算得进去，OpenCode 和 Antigravity 的 ACP 只报已用多少，没有算。「系统上下文」取每位伙伴最近一段对话的前四类，不算群聊。
- **应用自带的提示词**：各模块在自己的位置登记（`packages/partners/core/prompts`），改写存在 `prompt-edits.json`，和应用版本绑定，更新后失效。

## 技能

`packages/app-skills` 扫描这些文件夹：各 AI 工具的全局技能目录、每位伙伴自己的、Vora 里各项目文件夹中的，以及应用自带的。扫描在 worker 里做，不写文件，不运行技能里的任何东西。

- 三种问题：同名但内容不同、没有说明、链接失效。
- 正文可以改，写回原文件；存之前核对读到时的版本，别处改过就拒绝。只能写扫描到的 `SKILL.md`。应用自带的只能看。
- 「谁能用」由各伙伴当前引擎给出的技能列表汇总，按文件路径对应。引擎不给路径（OpenCode、Antigravity CLI）时按名字对应，同名有几份不同的就不对应。
- 没有安装、卸载、更新和回收站。旧版留在 `~/.vora-agent/data/skill-map` 的数据不再读写，也不删除。

开着「技能」的伙伴有两个只读工具：`local_skills_search` 和 `local_skills_get`。它在伙伴能力里的 ID 仍是 `skill-map`，以前的开关继续有效。

## 边界

- 引擎自己的提示词、工具说明只能看。
- 群目标规则和拼在消息里的零散短句没有单独登记，在「结构」里能看到，不能改。
- 「改过的文件」只有 DeepSeek Harness 有记录，没有时不显示这一栏。

## 验证

```bash
node --test apps/client/context/parts.test.mjs apps/client/developer/trees.test.mjs packages/app-skills/skills.test.mjs packages/partners/core/engine/message-context.test.mjs packages/partners/core/engine/usage-log.test.mjs
```
