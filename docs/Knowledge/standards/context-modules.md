# 上下文模块开发规范

发给模型的文字从哪里来、写在哪里、怎么改。适用于新增、修改伙伴规则和其他会进入模型请求的内容。看某一次实际发了什么，用[上下文与开发者工具](../../features/developer-tools.md)。

## 先分清是哪一种

| 种类 | 例子 | 写在哪里 | 用户能改吗 |
| --- | --- | --- | --- |
| 规则 | 伙伴的身份与边界、怎么记忆、做事方法 | [packages/partners/prompts/rules.json](../../../packages/partners/prompts/rules.json) | 能，在「个性化」里 |
| 应用自带的提示词 | 快速模型怎么说话、群里怎么发言 | 各功能自己的代码里，用 [prompts](../../../packages/partners/core/prompts) 登记 | 能，在开发者工具里，应用更新后失效 |
| 用户和伙伴的资料 | 性格、记忆索引、用户资料、关联项目 | 伙伴自己的文件夹和数据库 | 能，在各自的设置里 |
| 运行时内容 | 当前时间、开着的应用、正在做的事 | 由代码按真实状态现拼 | 不能 |
| 工具声明 | 工具的名字、说明和参数 | 登记工具的代码 | 不能 |

后两种不能写成规则，也不能做成可编辑的文字。能写成技能、按需加载的长流程，不放进常驻的规则。

## 规则

`rules.json` 是默认文字的唯一来源。设置页用的字段由构建写进 `packages/partners/package.json`，带 `contextRule` 的字段不手改。

```json
{
  "key": "ruleTerminology",
  "label": "术语表达",
  "type": "rule",
  "slot": "main.rules",
  "maxLength": 1000,
  "text": "解释术语时先用日常语言，需要时再补充专业名称。",
  "group": "Vora"
}
```

- `key` 也是保存用户改写的键，定了就不改。要改就得同时迁移已保存的设置。
- `label`、`group`、`description` 只影响设置页的显示。
- `slot` 决定进入模型请求的哪个位置，只能选下面三个，不能用名称代替：

| slot | 谁会收到 | 上限 |
| --- | --- | --- |
| `partner.persona` | 所有伙伴，只有 `partnerPersona` 一条 | 1,000 字 |
| `partner.memory` | 所有伙伴，只有 `partnerMemory` 一条 | 3,000 字 |
| `main.rules` | 只有 Vora 自己的主对话，可以有多条，按文件里的顺序拼接 | 每条 6,000 字 |

三个位置在每种引擎上都有效。拼接在 [prompt.js](../../../packages/partners/core/engine/prompt.js)，各引擎只负责送到模型。

### 新增或修改

1. 在 `rules.json` 里加一条或改文字。
2. 运行 `npm run build:clients` 生成设置字段，再运行 `npm run check:context`。
3. 在开发版里打开「上下文」，确认这段文字只出现在该出现的对话里，用户改写和恢复默认都生效。

### 生效和出错

- 规则每次请求都现读。只改文字不用重启，下一次请求就用新的；增删条目或改了名称、位置、长度，要重新构建并重启。
- 用户改写过的优先。清空保存就恢复默认。
- 运行中读到不合格的文件时，继续用上一份合格的，并记一条错误；启动时就不合格则直接报错，不用猜测的内容代替。
- 保存时核对版本，别处改过就报冲突。

## 新增一个位置

现有三个位置不够时才加。要同时做完：

1. 在 [build-context-modules.mjs](../../../scripts/build-context-modules.mjs) 和 [context.js](../../../packages/partners/context.js) 里登记位置。
2. 在 `prompt.js` 里拼进去，并确认每种引擎都送到。
3. 在「上下文」里能看到它，名称和说明写在 [words.mjs](../../../apps/client/context/words.mjs)。
4. 加检查：默认值、用户改写、位置对不对、为空时怎么办。

不按业务名称另加拼接分支。只在文件里多写一个位置名，不算接好。

## 检查

`npm run check:context` 在临时目录里加一条规则，核对生成的字段、默认值、用户改写和位置，并确认重复的键、错误的位置、非法文字和不完整的文件会被拒绝。它不证明模型会照着做，提示词的效果要用真实模型试（[KB-410](../development/knowledge-base.md#kb-410给伙伴的提示词要用真实模型演一遍假引擎测不出它怎么理解)）。
