# Vora 客户端操作

[请求与结果类型](index.d.mts)描述渲染进程可以调用的业务操作。[校验器](index.mjs)拒绝未知操作、额外字段及无效参数。主进程和 Host 各自在接收端执行校验。窗口身份、项目归属及审批有效性由对应服务检查。具体业务插件返回的扩展字段由插件维护。

```js
const client = createClient(transport)
const status = await client.request('partners/status', { chatId, clientId }, { signal, timeoutMs: 5000 })
```

transport 接收操作名、参数和包含 signal 的对象。默认期限为 30 秒。取消与超时会中止传输。已提交的操作可能已经生效。发送中断后用原 chatId 和 clientId 查询状态。收到 unknown-outcome 时禁止自动重发。事件游标包含 epoch 和 seq。收到 reset 时重新请求 partners/chat。`partners/chat` 的 `limit` 是每页条数，最大 200，也是默认值。`partners/respond` 的 `by` 是回答来自哪台手机，由[Vora 移动端](../../apps/desktop/remote/README.md)填写，本机回答不带。伙伴列表里的内容有变化时，Host 发出 `partners.changed`。

群聊的操作以 `groups/` 开头。先用 `groups/open` 读群的现状，再用返回的 `cursor` 循环请求 `groups/events`。收到 reset 时重新请求 `groups/open`。`groups/send` 带同一个 clientId 重发不会重复发送，可以在结果未知时直接重试。群里的工作需要用户处理时，`attention` 写明在哪个会话（`chatId`）里等什么。批准和提问用 `partners/respond` 回答，计划用 `partners/plan/start` 批准，停住的队列用 `partners/queue/resume` 继续。群里有变化时，Host 发出带 `groupId` 和 `kind` 的 `group-changed`。群列表的内容可能有变化时，Host 发出 `groups.changed`。

在仓库根目录运行 `node --test vora/packages/client-api/index.test.mjs`。测试逐项验证模拟传输成功、非法输入、取消和超时。

Vora 账号的 `avatar` 和 DeepSeek 资料的 `avatarUrl` 保存 Host 当前签发的图片标识或 `null`。`account/avatar` 接受该标识，返回 PNG 数据地址或 `null`。账号退出、图片变更或 Host 关闭时，旧标识失效。

`navigation/get` 读取当前数据目录的分组折叠、排序和显示位置。`navigation/set` 接受完整偏好。每个入口标识以小写字母开头，最多 64 个字符。位置为 `top`、`more` 或 `hidden`。旧版面板前缀仅用于迁移。

[工作区参数](workspace.mjs)区分已登记目录、相对文件路径和短期文件授权。[回答文件参数](reply-files.mjs)只接受消息里的原文地址或附件标识。[网址规则](addresses.mjs)区分公网、本机和可交给系统浏览器的地址。[自动化参数](automation.mjs)约束调度、作业和任务进度操作。反馈使用 chatId 和 seq 定位助手消息。MCP 查询只返回状态和工具名。服务端根据当前会话检查可见范围。

语音的操作以 `voice/` 开头，[参数](voice.mjs)和[结果](voice.d.mts)单独成文件。密钥只能写入，读不回来。`voice/call/delegate` 立即返回，事情的进展和结果由 Host 用 `voice.task` 事件推给页面。`voice/settings/set` 除了保存，还返回让正在进行的通话跟上所需的 MOSS 事件，由页面发出。`voice/call/log` 追加通话记录，挂断后也能写最后几条。`voice/dictation/*` 把麦克风的声音按顺序交给本机识别，识别中的字由 `voice.dictation` 事件推给页面，`finish` 返回定稿；`voice/model*` 查看、下载和删除识别模型，进度由 `voice.model` 事件推送。规则见[语音](../../docs/voice/README.md)。
