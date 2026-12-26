# 上下文模块开发规范

本规范是项目自有契约，不是 DSH 或模型供应商的官方分类标准。适用于上下文规则的新增、修改、配置编辑、预览和发送。模型、工具权限及协议适配由原责任插件管理。

## 唯一声明来源

可编辑的默认文本只在所属插件的 `prompts/rules.json` 声明一次。`package.json` 中标记 `contextRule` 的设置字段由构建生成，不手工维护第二份名称、位置、长度或默认文本；其他普通配置字段仍手工维护。

插件元数据声明 `contextSchemaVersion: 1`、`contextRulesFile: "prompts/rules.json"` 以及原有 `contextRpc`。当前接入 Assistant（含伙伴）、Call 与资讯热点；插件之间不 import，也不引入共享运行包。仓库构建工具负责统一声明校验，各插件包携带自己的运行实现和生成元数据，能够独立安装。

## 稳定标识、类型与分类

- `key` 是插件内唯一、稳定的模块 ID，也沿用为配置键；只能使用字母开头的英文数字组合。改中文名不改 key；修改已有 key 必须同时设计配置迁移。身份键、凭据键、运行时 ID 和已有普通配置键不能被新增规则占用。
- `label` 是面向用户的分类名称，例如“对话路由”。业务名称不进入公共枚举，可由插件扩展；名称不决定模型权限或注入位置。
- `type` 表达数据性质：`rule`（可编辑规则）、`inherited`（继承资料）、`runtime`（历史、任务、能力状态等运行数据）、`tools`（实际工具契约）。当前文本目录只接受 `rule`；其余类型由具备真实数据源的运行适配器构造，不能借文本目录伪造。
- `slot` 是程序识别的注入位置。必须选择已实现的位置；不能填写任意供应商字段字符串，不能用分类名称推断位置。

每个最终展示模块携带 `id`、`type`、`slot`、`category`、`owner`、`source`、`target`、`field`、`editable` 和 `text`。规则另有内容版本，发送快照有整体版本及发送/确认状态。运行时历史、工具声明不必伪造一个可保存的配置键。跨插件展示时，身份由 owner 与 id 共同确定。

## 已支持的文本位置

| slot | 所属插件 | 实际注入位置 | 约束 |
|---|---|---|---|
| `main.rules` | assistant | Vora 主任务（默认伙伴的 `canonical` 会话）DSH 会话 `system` 的 `assistant:task-rules` 段，order 30；其他伙伴会话的这一段只有 `partner.tasks`，没有伙伴的会话为空 | 可增加多个模块；每项上限 6,000 字符 |
| `partner.persona` | assistant | 伙伴 DSH 会话 `system` 的 `deployment:persona-prefix` 段（Agent 作用域），后接伙伴名字与 `SOUL.md`；交给伙伴的项目任务同样注入 | 仅 `partnerPersona`；上限 1,000 字符 |
| `partner.memory` | assistant | 伙伴 DSH 会话 `system` 的 `assistant:partner-memory` 段，后接用户资料（全局一份）、`MEMORY.md` 索引（只有整理类型的记忆，归档记忆 `digest` 不进）与关联项目列表（有已关联且 DSH 仍登记的项目时）；交给伙伴的项目任务不列关联项目，只写这个任务的项目 | 仅 `partnerMemory`；上限 3,000 字符 |
| `partner.tasks` | assistant | 每位伙伴自己的会话，与 `main.rules` 同一段，排在它前面；群里的快速模型和没有伙伴的会话没有 | 仅 `taskBoard`；上限 3,000 字符 |
| `voice.localInstructions` | dsh-call | 本地小模型的 `messages.system` | 仅本地线路；上限 6,000 字符 |
| `voice.instructions` | dsh-call | `session.instructions` | 可增加多个模块；每项上限 6,000 字符 |
| `voice.persona` | dsh-call | MOSS-Live 的 `session.persona.prompt`，接在继承的 Vora 人格之后 | 仅 MOSS 线路；每项上限 2,000 字符；人格与全部模块合计不得超过服务的 8,000 字上限，超出时拒绝建立对话并提示精简 |
| `news.pipeline` | dsh-news | 按阶段组装的 `system` / `messages` | 每项上限 20,000 字符；模板变量和片段引用经过校验，不常驻注入 Main |

`main.*` 原本注入伙伴系统之前的 Assistant Main；Main 退役后，用户的主助理是 Vora 的主任务，同样的键与配置值改由伙伴的 DSH 引擎送达，用户改写过的规则不需迁移。Main/Call 同一位置的模块遵循文件数组顺序，正文用换行连接。伙伴的 SOUL、记忆索引与关联项目（`workbench.json`）是各伙伴自己的资料，用户资料全局一份，都由伙伴运行时每次请求现读，不是可编辑规则，也不进入 `rules.json`。Vora 的语音通话记录（`voice-call` 行）与语音任务的标记由协调器在投递输入时放在输入正文前（`core/engine/voice-call.js`、`conductor.js` 的 `voiceText`），是由真实通话构造的运行时数据，没有可编辑正文，也不进 `rules.json`。伙伴的时钟（`partner.time`）是运行时模块：DSH 引擎给每个伙伴会话挂 DSH 自带的 `dsh-time-context`，每个模型步骤追加一条当前时间快照，时区取自这一轮输入所带的浏览器时区；它由真实时钟与输入构造，没有可编辑正文，所以不在 `rules.json` 登记，Assistant 的预览只读展示它的说明与最近一步的原文。资讯处理按声明的阶段和片段组装，只发送该阶段所需规则，实际请求保存在调用回执中。Call 保留既有顺序：继承人格及可用的绑定资料、用户补充指令、包内规则、能力状态和任务快照。新增规则默认在规则区域中排序，不会插入工具参数、历史正文或鉴权字段。

MOSS 线路通过 `composeMossContext` 组装：继承人格与 `voice.persona` 规则进入人设提示词，继承的用户资料与补充提示词进入 `session.instructions`，其后是 Vora 文字聊天的近期对话（只读的 `voice.history` 运行时模块，由 `assistantVoice` 在建立连接时提供，只占剩下的额度），控制工具进入 `session.tools`；`context/preview` 展示同一份模块，服务确认会话配置后才记为已确认。

本地线路通过 `composeLocalContext` 组装独立规则、继承人格、有界历史和工具契约。`context/preview` 按所选线路展示实际模块；Provider 保留已发送快照。豆包组装器仅使用 `voice.instructions`，本地规则不会进入豆包请求。

只读位置包括 `voice.tools`、`voice.history`、`main.tools`、`main.systemSnapshot`、`partner.time`；运行时能力和任务模块使用 `voice.instructions`。它们不能作为普通文本规则的 slot。新增供应商字段、动态数据源或不同生效时机时，先实现发送适配器和只读预览，再扩展契约校验与边界测试；不能只增加一个字符串后宣称已经接入。

## 新增普通规则

1. 选择责任插件和已支持的 slot，确认这段内容确实需要常驻。设备/应用的长操作流程优先保留在所属插件 skill，按需加载。
2. 在该插件 `prompts/rules.json` 的对应位置增加一项。例如增加普通语音规则：

   ```json
   {
     "key": "ruleTerminology",
     "label": "术语表达",
     "type": "rule",
     "slot": "voice.instructions",
     "maxLength": 1000,
     "text": "解释术语时先使用日常语言，再在需要时补充专业名称。",
     "group": "语音规则文本"
   }
   ```

   Vora 主任务的普通规则使用 `main.rules`。`group`、`description` 仅影响设置展示，可省略；`enabledBy` 仅可引用 Call 已有的布尔设置，例如唱歌规则引用 `enableMusic`。`visibleWhen: { key, in | notIn }` 只控制设置页是否显示该规则，须引用同插件已有 select 的有效取值，例如本地对话规则仅在 `voiceRoute` 为 `local` 时显示；它不改变注入条件。不支持表达式、脚本或任意配置路径。

3. 执行 `npm run build:clients`，生成对应设置字段和客户端，再执行 `npm run check:context` 及 `npm run check`。不要手改生成的 `contextRule` 字段或绕过失败检查。
4. 检查新增字段、默认/用户覆盖、恢复默认和目标模块预览。核对该文本只出现在指定位置，继承项没有变成第二份可编辑副本，凭据没有进入模块。
5. 模块结构变化需重新加载插件/Host 并刷新页面；需重启时等待通话结束且 Vora 的主任务空闲。核对后续真实发送与服务端确认，保留“预览、已发送、已确认”的区别。

这条路径无需在 Hub 增加分类判断，也无需为每个普通 Assistant/Call 规则追加发送分支。构建生成的配置字段仍使用现有配置存储、保存校验和并发版本检查。

## 修改、重载与失败处理

只修改现有模块的 `text`，运行时重新读取文件；已有用户覆盖优先，恢复默认才使用新的包内正文。名称、位置、条件、长度、顺序、新增/移除模块属于结构变更，必须构建并重新加载。不能把“文件已改”当作当前通话已生效。

默认正文必须非空、无非法控制字符且不超过该项限制；配置中的空白值表示恢复默认。构建拒绝未知字段/版本/位置、跨插件位置、重复键、配置冲突、缺失身份模块、无效条件及非法文本。Assistant 运行实例只采纳完整通过校验的目录；无效热更新保留上一份有效规则并记录错误，严格预览和 Hub 仍报错，不把候选展示为已生效。冷启动没有有效基线时必须失败；恢复为与已加载声明兼容的正文后可以继续热更新，结构变化仍需构建和重载。Call 继续严格拒绝声明不一致。

Vora 可开发自身修复，但结构修改必须先在隔离候选中完成构建、调用方调整和验证，由外部执行端在空闲边界部署重载。当前自动维护执行器只支持 Home，不涵盖 Assistant 自身及其他插件。不可用提权直接改写运行源码；不能依赖下一次模型请求完成补救构建。Assistant 已移除本地 userProfile 模块及注入，用户资料由记忆提供方负责；旧配置中的同名键不再参与组装，也不自动迁入其他数据所有者。

Call 继续在当前对话空档串行更新并等待 ACK；`main.rules` 用于 Vora 主任务的后续请求。改变位置不能隐式改变执行权限、复用旧云端 Session、清空历史或中断通话。发送及用量口径见[上下文治理](../architecture/context-governance.md)。

## 回归要求

`check-context-modules.mjs` 在隔离包中只增加一条声明，实际生成字段并调用 Assistant/Call 组装器，验证默认文本、覆盖值、顺序和目标位置；同时挑战重复/保留 ID、拼错位置、跨模型位置、无效布尔条件、凭据键、未知字段和结构版本。`check-context-governance.mjs` 继续覆盖预览与发送、配置并发、文本重载、更新确认及用量边界。

新增位置必须补充真实发送边界的测试；动态数据应额外覆盖空值、离线、过期和取消。测试模板或模型模拟不能替代新的协议确认或真人语音验收。只调整分类元数据且发送正文不变时，无需为此操作真实设备。
