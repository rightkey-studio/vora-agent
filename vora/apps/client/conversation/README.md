# 伙伴与任务

[Task.jsx](../Task.jsx) 在完整页面、伴随面板和分栏工作区之间保留同一个输入框。侧栏传入新的 `target` 对象。`{chatId}` 打开对话，`{createPartner: true}` 创建伙伴，`{managePartner: id, page}` 打开伙伴设置。设置默认显示「资料」页，`page` 可以直接指定其他页，如 `environment`、`memory` 或 `history`。

[会话控制器](session.mjs) 用 Host 返回的会话 ID 保存文字草稿。成功发送后清除当前草稿。Host 收下消息就算发送成功，不等引擎会话打开。每次打开对话后第一次输入文字时请求 `partners/warm`，让已有的引擎会话提前打开。发送没有得到明确答复时记录原始请求 ID，并立即向 Host 查询，连接断开时改在重新连接后查询；查询期间输入框锁定。Host 没有这条消息就是未送达，输入框解锁并保留文字、附件和引用，由用户重新发送。对话正被 ChatGPT 或 Codex 使用时，队列面板给「重试」和「新开对话继续」；后者调用 `partners/continue` 并打开新对话，原对话的草稿留在原处。切换会话时，新会话读完才显示（`onOpen`），读不出来时回到原来的会话并说明原因；切换会话保留未发送附件和引用。退出应用会释放这些临时附件和引用。已发送消息中的附件由对应伙伴或任务保存。用户在编辑排队消息期间继续使用原有的保留期限和续期机制。

输入框沿用原版的中文输入法处理。输入法确认候选字时，回车键只确认候选字。自动保存成功时，输入框保持原位。保存失败或版本冲突时，输入框保留文字并显示错误。切换会话前，客户端等待 Host 保存最新文字。Host 重连后，客户端恢复当前会话尚未同步的文字。

在群旁边或小窗里看的会话也是 Task，传 `preview`。[Preview.jsx](Preview.jsx) 让每个会话只画一份，放在自己的元素里，谁最后要就移到谁那里，因此文字、附件和滚动位置不丢。这样的视图只跟一个会话，不改当前打开的会话，元素上也没有固定 ID；要打开别的会话时交给主页面。没发送的附件只在页面里，视图关闭时由 `leftOver` 留给下一个打开同一会话的视图。

伙伴自己的聊天由 [Talk.jsx](../talk/Talk.jsx) 显示，消息从[发件箱](../talk/outbox.mjs)送出，规则见[伙伴聊天](../../../docs/partner-chat/README.md)。项目对话和普通对话仍用 [Timeline.jsx](Timeline.jsx) 和控制器的 `send`。

## 自研代码复用与差异

- 直接使用原版 PartnerAvatar、ModelControls、SuggestingInput、AddPicker、createChatStore 和 buildTimeline。新建伙伴和伙伴设置在 [partners](../partners)，规则见 [Assistant](../../../docs/features/assistant.md#新建伙伴与伙伴设置)。队列和工具详情保留原组件的中文文案。英文界面下这些组件仍显示中文。
- 模型按钮和下拉列表共用 [ModelLogo](../../../packages/partners/ui/icons.js)。优先按模型 ID 和显示名称识别厂商，最后匹配来源 ID，避免把同一来源的不同模型都标成同一厂商。窄栏中多个选择器共用一行，与添加、语音和发送按钮分开。
- [Cards.mjs](Cards.mjs) 和 [conversation.css](conversation.css) 提取自 Vora Assistant 的 chat.js、chat-styles.js、settings-styles.js。颜色、字号和浮层改为读取独立客户端变量。审批和提问沿用原时间线位置。消息、工作过程和操作按钮的样式按 [DESIGN.md §7.7](../../../DESIGN.md)，文字、合并规则和耗时由 [work-text.mjs](work-text.mjs) 生成。耗时取该步骤最后一条记录与它前一条记录的时间差。工具步骤保留调用参数、执行结果和计划，思考步骤可以展开原文。已知的 `turn-failed` 错误码经 [turn-failure.mjs](turn-failure.mjs) 展示为带恢复动作（换个模型、去设置、去登录）的引导卡片，同时弱化保留原始报错细节。
- 批准、计划和提问共用 [Ask.jsx](Ask.jsx) 的外框，文字在 [ask-words.mjs](ask-words.mjs)。[asks.mjs](asks.mjs) 让刚处理完的卡片留在原处约 1.1 秒说明结果，之后由时间线里的一行接替。一次调用要做什么、「始终允许」管到哪里，由主机和页面共用的 [wants.js](../../../packages/partners/core/engine/wants.js) 判断；允许过的记在对话文件夹的 `allowed.json`（[allowances.js](../../../packages/partners/core/engine/allowances.js)），由宿主统一比对，不用各引擎自己的「记住」。
- 回答下面的来源由 [sources.mjs](sources.mjs) 从这一轮的步骤算出，[Sources.jsx](Sources.jsx) 显示。群聊消息带不到步骤，所以那里没有。
- [Approval.jsx](Approval.jsx) 只为待处理的宿主审批显示[安装确认卡](../win-aigc/InstallCard.jsx)。允许后由 [Decision.jsx](Decision.jsx) 在原会话显示只读进度。
- 使用 react-markdown 和 remark-gfm 渲染 Markdown。回答里的文件和网页由 [ReplyFile.jsx](ReplyFile.jsx) 显示，打开方式见 [DESIGN.md](../../../DESIGN.md) §7.7。页面只提交消息 ID 和回答里的原文地址，由 Host 找到文件，见[文件适配](../../../packages/runtime-adapter/README.md#回答里的文件)。哪些文件直接显示、哪些链接重复，由 [pictures.mjs](pictures.mjs) 决定，它不依赖 Markdown 库：网页用 [files.mjs](files.mjs) 把 react-markdown 的树交给它，气泡拆分直接读文字，手机带着同一个文件读自己的树。改规则只改这一处，再让手机重新复制。消息内文本附件预览最多读取开头约 64 KiB 的文字。二进制附件显示文件名和提示。
- 伙伴开着「快速回应」时，[Work.jsx](Work.jsx) 在输入框上方显示任务条，并把做完或停下的任务显示成一条结果消息。[work-rows.mjs](work-rows.mjs) 按 `content.work` 把工作模型写的行归到各自的任务。界面规则见 [DESIGN.md §7.7](../../../DESIGN.md)，调度见 [Assistant](../../../docs/features/assistant.md#新建伙伴与伙伴设置)。
- 子 Agent 做的事由 buildTimeline 归到派出它的那一步（`step.children`），[Cards.mjs](Cards.mjs) 展开这一步时列出。Codex、OpenCode 和 Antigravity 会写这些行，其中 Antigravity 只有工具步骤；DSH 的子 Agent 只显示交代和结果。
- agent 自己列的步骤由 [step-list.mjs](step-list.mjs) 读取，[Steps.mjs](Steps.mjs) 显示在这一轮第一次列出的位置。Codex、OpenCode 和 Antigravity 的翻译层都写成 `update_plan`，DSH 用自己的 `todo_write`，Pi 没有清单。Codex 和 OpenCode 默认不给模型清单工具，分别由 [engine.js](../../../packages/partners/core/codex/engine.js) 的 `tools.update_plan` 和 [cli.js](../../../packages/partners/core/opencode/cli.js) 的 `experimental.todo` 打开。打开对话时只读最近 200 条记录，清单在更早的位置时，要等 agent 下一次更新才显示。界面规则见 [DESIGN.md §7.7](../../../DESIGN.md)。
- 计划模式的计划卡和输入框里的标记在 [Plan.jsx](Plan.jsx)。标记由 `Composer` 的 `token` 放在第一行开头，文字用首行缩进让出位置。[plan-state.mjs](plan-state.mjs) 从时间线算出哪份计划还没开始、哪份已开始执行或已修改。输入或粘贴 `/plan ` 时，后面的内容留作草稿；换引擎前留下的 `/plan 内容` 由 [session.mjs](session.mjs) 的 `planFor` 打开计划模式后发送。机制见 [Assistant](../../../docs/features/assistant.md)，界面规则见 [DESIGN.md §7.7](../../../DESIGN.md)。
- 右上角增加工作区入口和任务操作菜单。伴随面板保留原有返回操作。运行期间输入的新消息一律先排队。工作会话里，排队中的消息可点「立即发送」单独送进正在运行的一轮；伙伴聊天里没有这个按钮，消息按顺序回答。图片、文件和引用一起送达，其余消息顺序不变。模型读到之前，这条消息在对话末尾标「等待读取」，不能再编辑或删除；一轮结束时仍未读到，它回到队列原来的位置。队列暂停、正在编辑或当前引擎不支持时不显示「立即发送」。缺少 Codex 时可复制安装地址，安装后重新检查。语音按钮沿用原版接入提示。

## 验证

从仓库根目录运行。第二条命令需要已构建的独立运行时。

```sh
node --test vora/apps/client/conversation/conversation.test.mjs vora/apps/client/conversation/draft-input.test.mjs vora/packages/client-api/index.test.mjs
node vora/apps/client/conversation/host-smoke.mjs <runtime>
```

[单元测试](conversation.test.mjs) 验证队列租期、草稿隔离、快速切换与重连、重复事件替换、文件路径与未知结果恢复。[输入测试](draft-input.test.mjs) 在 jsdom 中使用任务页和伙伴页的实际组件（不在项目里的任务不显示审批方式，伙伴显示），验证连续键入、中文输入法事件和保存冲突。[Host 验证](host-smoke.mjs) 仅使用临时目录、离线 DSH 模型和脚本模拟的 Codex。验证包含两个伙伴、两个项目、普通对话、关联项目的写入范围、附件隔离、引用、记忆、排队编辑和移除。测试在 Codex 压缩后重启进程，继续原会话，再切回 DSH，检查交接摘要、插话去重和停止，以及停止时未读的插话留在队列里、恢复后只发送一次。真实提供方和桌面截图由迁移计划单独验收。

## 语音按钮

麦克风按钮 [VoiceButton](VoiceButton.jsx) 开始听时，声波占满工具栏的一行，按钮变成停止，识别中的字由 [Composer](../../../packages/ui/README.md) 灰色显示在光标处，不进草稿；结束后定稿插到光标处，不发送。录音和两种识别方式（本机、MOSS）在 [dictation.mjs](dictation.mjs)。按钮的 `key` 是草稿所属的对话，切换对话会放弃没写完的一段，不会写进另一个对话。没下载模型或没有 MOSS 密钥时，当场弹出对应的窗口。规则见[语音](../../../docs/voice/README.md)。

## H11 工具详情与敏感值

展开工作过程，再选择工具。失败和未完成的步骤在行尾注明。未知工具直接显示原始工具名称。详情增加引擎、消息序号和时间，方便核对调用及返回顺序。

[显示规则](../../../packages/client-api/tool-details.mjs)处理 Host 即将返回的工具行、思考、错误、审批理由和实时事件。客户端在生成卡片前也应用这些规则。工具详情识别结构化凭据字段、常见密钥和令牌、认证头、地址密码、私钥及部分命令参数。匹配的值显示为 `[redacted]`。已发送的用户消息在页面上默认遮盖匹配值，用户可以按消息切换显示。原始数据库和模型输入保留原文。自定义格式、未标记的短字符串和附件内容可能包含无法识别的敏感值。

从根目录执行 `node --test vora/apps/client/conversation/tool-details.test.mjs`。[测试](tool-details.test.mjs)将模拟 DSH 事件通过现有的 `eventRows` 写入临时伙伴数据库。关闭并重新打开数据库后，测试在 jsdom 中展开实际工具卡片，检查成功、失败、未知工具、敏感值遮盖和结果重写去重。实时事件另行检查游标与原始数据保持不变。
