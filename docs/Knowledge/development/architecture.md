# DSH 技术架构

Vora Agent 怎么用 DeepSeek Harness（DSH）。进程、通信和安装包见[独立客户端架构](../architecture/independent-client.md)，伙伴怎么运作见[伙伴](../../features/assistant.md)，踩过的坑见[知识库的 DSH 一类](knowledge-base.md#dsh-引擎)。

## 关系

DSH 是外部的执行引擎，不是 Vora 的代码。

- 仓库里没有 DSH 源码。打包时按 [runtime-lock.json](../../../independent/runtime-lock.json) 锁定的提交下载和编译，不改上游源码，升级见[跟进上游](../../upstream-sync.md)。
- 安装包里没有 DSH 的官方界面。界面、账号、伙伴和各个产品都是 Vora 自己的模块，不做成 DSH 插件。
- DSH 插件只有一种：用户自己从本地目录安装的扩展，见[插件管理](../../../apps/client/plugins/README.md)。
- 只有 `apps/host` 和 `packages/runtime-adapter` 可以碰 DSH 的接口。自带产品（`packages/app-*`）引用了 DSH，[check-app-boundary.mjs](../../../independent/check-app-boundary.mjs) 会在推送前拦下。

## 怎么启动

桌面主进程启动 Host 子进程，[child.mjs](../../../apps/host/child.mjs) 校验文件后调用运行时里的 [boot.mjs](../../../independent/boot.mjs)：

1. 数据目录是 `start({ home })` 给的绝对路径，DSH 的 `DSH_HOME` 指向它，和用户自己装的 DSH（`~/.dsh`）互不影响。
2. 在 `profiles/vora-desktop` 里建立 Profile。基础层是 DSH 的基础包加 `@vora/host`，后者只有配置和四套预设，由 [generate.mjs](../../../independent/profile/generate.mjs) 生成。
3. 用户装的扩展排在基础层后面，由 [extension-policy.mjs](../../../independent/extension-policy.mjs) 核对。装了起不来的扩展，下次启动不再加载。
4. 服务只监听 `127.0.0.1` 的随机端口。DSH 的会话日志上传和反馈上传固定关闭。

生成的 Profile 文件不手改。用户要改引擎配置，改 `profiles/vora-desktop/cordis.patch.yml`，重启后生效。同一个 `id` 的补丁会替换整份 `config`，不是逐项合并，要保留的字段得重新写上。

## 怎么接成伙伴的引擎

伙伴系统不直接认识 DSH。它只认 [interface.js](../../../packages/partners/core/engine/interface.js) 里的引擎接口，DSH、Codex、OpenCode、Antigravity 和 Pi 各自把自己的事件翻译成这套事件。DSH 这一份在 [dsh-engine.mjs](../../../packages/runtime-adapter/dsh-engine.mjs)。

- **一个会话对应一个 DSH Agent**，由适配器通过 `ctx.agents` 新建或恢复。预设、身份、记忆、工具和技能都在 Agent 公布之前装好。自己创建的 Agent 不会自动挂预设（[KB-204](knowledge-base.md#kb-204自己-ctxagentscreate-的-dsh-agent-不会自动挂预设工具会是空的)）。
- **聊天记录归 Vora**，存在伙伴自己的消息库里。DSH 会话只是引擎手里的一份，可以换掉。
- **排队归 Vora**。一轮只从伙伴自己的队列开始，DSH 的收件箱不用来排队（[KB-227](knowledge-base.md#kb-227输入队列归伙伴协调层每一轮只从伙伴自己的队列开启)）。
- **审批和提问由 Vora 的卡片回答**。应答者要排在 DSH 自带的前面（[KB-205](knowledge-base.md#kb-205dsh-agent-作用域的审批与提问应答者必须-prepend)），请求不一定带中止信号，停止时要自己结束（[KB-208](knowledge-base.md#kb-208dsh-的审批与提问可能不带中止信号应答者要自己结束待答项)）。
- **缺接口就停用引擎**。`DSH_ENGINE_INTERFACES` 列出用到的服务和方法。少了任何一个，伙伴的资料、记录和设置照常，只是不能对话，并写明缺什么。用到新的 DSH 接口时要加进这张表。

Host 的其他功能也用 DSH 的服务：工作区登记、终端、定时任务、后台作业、MCP 和模型配置，都在 `apps/host` 里经 `ctx.get('服务名')` 取得。

## 会话日志和模型读到的内容

两者不是一回事，排查「模型为什么这么答」时要分清。

- DSH 会话是只增不改的事件日志。模型读到的是从日志算出来的一份有序消息：`surfaceOp: 'append'` 追加一条，带 `startSeq`、`endSeq` 的替换会盖住一段旧消息，但旧事件还在日志里。压缩上下文就是这样做的。
- 看模型某一次实际读到什么，用开发者工具的[上下文](../../features/developer-tools.md)，实现在 [dsh-context.mjs](../../../packages/runtime-adapter/dsh-context.mjs)。界面上显示或隐藏了什么，都不能当作证据。
- 不要往 DSH 会话里写自定义事件，整个会话以后会读不出来（[KB-053](knowledge-base.md#kb-053往-dsh-会话里追加自定义事件会让整个会话以后读不出来)）。
- 图片和文件先交给 DSH 的附件服务校验，再进会话。会话里只记引用，不记本机路径、临时地址或 base64。校验不通过时输入还留在队列里，没有东西发给模型。

## 去哪里查接口

以锁定版本的源码和实际运行为准，不看网上的最新文档，也不看本机全局安装的 `dsh`。

| 要找什么 | 位置 |
| --- | --- |
| 源码、类型和各包说明 | `.build/independent/<平台>/engine/packages/`，打过一次包就有 |
| 实际装进应用的文件 | `.build/independent/<平台>/runtime/` |
| 锁定的版本和采纳记录 | [runtime-lock.json](../../../independent/runtime-lock.json)、[upstream-decisions.json](../../../independent/upstream-decisions.json) |

仓库里同时有两个 DSH 版本：应用用锁定的那个，`npm run check` 里的大部分检查跑在 `runtime/package.json` 固定的旧版本上。两边组装会话的方式不同，所以改了引擎适配要另跑 [check-shipped-engine.mjs](../../../scripts/check-shipped-engine.mjs)，它用打包好的运行时。
