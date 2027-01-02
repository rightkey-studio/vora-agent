# Vora 账号

这份文档讲登录怎么运作：令牌放在哪、访客和登录怎么切换、登录页的代码怎么进到客户端。面向要改 `packages/account` 和登录页的人。

相关内容在别处维护，这里不重复：

| 想看什么 | 去哪里 |
| --- | --- |
| 为什么以 Vora 账号为主、为什么可以不登录 | [系统架构 §2.1](../Knowledge/architecture/system-architecture.md#21-账号vora-登录为主) |
| 登录页、左下角账户入口和账户菜单的样子 | [DESIGN.md](../../DESIGN.md) §7.1、§11 |
| 第一次打开时，登录排在哪一步 | [新手引导](../onboarding/README.md) |
| 界面令牌怎么保存和使用 | [画布的云端数据](../../apps/desktop/canvas/README.md)、[Vora 移动端](../../apps/desktop/remote/README.md)、本文「Vora 模型」 |
| 后端接口 | micro-service 仓库的 `docs/frontend-api/agent-client.md` |

## 基本规则

Vora Agent 是 Vora 的官方客户端，`client_id` 固定为 `vora-agent`。一台电脑是一条授权，在网页端「已连接的 Agent」里占一行，可以单独断开。

1. 登录状态只以 Host 里的 `VoraSession` 为准。页面只拿到状态、账户和积分，拿不到令牌。
2. 登录页不是权限边界。访客本来就能用不需要账号的功能；需要账号的，没有令牌就调不通，服务端也会拒绝。
3. 只有 Vora 明确拒绝时才退回未登录。断网或 Vora 没有响应，都保持登录。
4. 付款、API Key 管理和注销账号在网页里做，客户端不处理。

## 两对令牌

登录时一次换到两对令牌，用途不同，不能混用：

| | MCP 令牌 | 界面令牌 |
| --- | --- | --- |
| 代表谁 | 这台电脑上的 Agent | 坐在电脑前的人 |
| 能做什么 | Vora MCP，读账户和积分，查 Vora 模型和用量 | 画布、素材、手机连接和 Vora 模型的对话，能花积分、删除和公开 |
| 放在哪 | Host，`vora/session.json` | 桌面主进程，用系统加密后保存 |
| 谁在用 | 账号会话、内置的 Vora 连接器、Vora 模型的列表 | 画布、Vora 移动端、Vora 模型的转发 |

分开是因为本机 Agent 在 Host 下面运行，能读到 Host 保存的东西。能花钱和删除的令牌不能放在那里：Host 只在登录那一刻经手，转给桌面主进程，自己不保存也不使用。

界面令牌只在登录时签发，用 MCP 令牌换不来。在有它之前就登录的电脑，要重新登录一次才能用画布。接口认哪一种令牌，核对方法见 [KB-401](../Knowledge/development/knowledge-base.md#kb-401替身会盖住权限问题花积分的接口要用一定被拒绝的请求核对)。

## 代码在哪

| 位置 | 内容 |
| --- | --- |
| [session.js](../../packages/account/session.js) | 登录状态：保存、刷新、核对、访客、退出 |
| [vora-provider.js](../../packages/account/vora-provider.js) | 和 Vora 通信：验证码登录、浏览器登录、读账户、刷新和吊销 |
| [rpc.js](../../packages/account/rpc.js)、[errors.js](../../packages/account/errors.js) | 页面能调的操作，和能给用户看的失败原因 |
| [files.js](../../packages/account/files.js) | 写私有小文件：临时文件加改名，被占用时短重试。界面令牌也用它 |
| [config.js](../../packages/account/config.js)、[device.js](../../packages/account/device.js) | 连哪个 Vora，和这台电脑的编号与名字 |
| [session-store.js](../../packages/account/session-store.js) | 页面里的登录状态，登录页、侧栏、设置和画布共用一份 |
| [client.source.js](../../packages/account/client.source.js)、[stage.js](../../packages/account/stage.js)、[words.js](../../packages/account/words.js) | 登录页和设置里的账户行，样式与中英文文案 |
| [apps/client/account](../../apps/client/account) | 把上面的组件接进客户端，以及左下角的账户入口和菜单 |
| [account-avatars.mjs](../../apps/host/account-avatars.mjs) | 头像由 Host 下载，页面只拿到一个临时编号，拿不到带签名的地址 |
| [token.mjs](../../apps/desktop/canvas/token.mjs) | 界面令牌 |

本机文件都在[数据目录](../../packages/data-home/README.md)的 `vora/` 下：

| 文件 | 内容 |
| --- | --- |
| `session.json` | 账户、积分和 MCP 令牌。读不懂的、或来自模拟登录的记录，按未登录处理。暂时读不出来时保留文件，登录页写明原因，下次读取登录状态时再试 |
| `device.json` | 这台电脑的随机编号。第一次登录时生成，只在登录时读。退出登录不删，再登录还是网页端的同一行。读不出来时登录报错、不换编号；内容损坏时旧文件改名为 `device.json.unreadable-<时间>` 留下，再生成新编号 |
| `guest.json` | 有它表示用户选了「暂不登录」。登录或退出时删掉 |
| `login-methods.json` | 上次读到的登录方式，下次打开先用它画登录页，再在后台更新 |

## 登录

页面经 `account/session/*` 调用 Host：`get`、`send-code`、`sign-in`、`skip`、`cancel`、`reopen`、`sign-out`。每个操作只收自己的字段。新增操作要同时改 `rpc.js` 和[客户端操作清单](../../packages/client-api/index.mjs)。

- **邮箱验证码**：在应用里输入，满 6 位直接登录。
- **浏览器登录**：用 PKCE，回调到 `127.0.0.1` 的随机端口，核对 `state` 和 `iss`。Google、GitHub 等在 Vora 的网页上选，登录页只放一个「在浏览器中登录」。
  - 等用户操作可能要几分钟，所以在后台等，最多 10 分钟。`sign-in` 立刻返回，页面每 1.5 秒读一次结果。
  - 结果页由本机直接返回，写「请返回 Vora Agent」，不跳回网页。Host 启动时带的 `VORA_LOCAL_AUTH_COMPLETION=1` 就是为此：网页那一页会调用 `dsh://`，打开的是官方的 DSH，不是 Vora Agent。
  - 换到令牌之后才显示授权成功。
- **用户协议**：两种方式都要先勾选，「暂不登录」不用。同意过一次记在本机。
- **失败原因**：能照着做的原因写在 `errors.js`，并注明属于哪个输入框；其余只进 Host 日志。英文界面按错误码取文案，所以新增错误码要同时改 `errors.js` 和 `words.js`。

## 保持登录和退出

- MCP 令牌到期前 1 分钟刷新。同时有几处要用，只刷新一次。
- 两种令牌刷新后都先写盘再使用。写不进去时这次请求失败，下次仍用旧的刷新令牌去换，原因见 [KB-042](../Knowledge/development/knowledge-base.md#kb-042授权文件读不出来不能当成内容损坏来恢复)。
- 窗口重新获得焦点时，页面重新读登录状态。Host 每分钟最多回 Vora 核对一次，顺带更新名字、头像和积分，页面最多等 2 秒。
- 刚花过积分或刚充值，用 `get` 的 `fresh` 立即重读，否则会拿到一分钟内的旧余额。
- 在网页端断开这台电脑，或刷新令牌被拒，才退回登录页，写「登录已失效」。
- 退出时先清掉本机记录，再通知 Vora 吊销，两对令牌一起失效。断网时退出，本机照样退出，但网页端那一行还在，要去网页上断开。

## Vora 模型

内测中：只有后端白名单里的账号能用，有每日上限，不扣积分。由 DeepSeek Harness 运行，出现在它的模型列表里，来源名是 Vora。

```text
DeepSeek Harness -> 127.0.0.1（models-relay.mjs，换成界面令牌）-> Vora 的 llm 服务
Host（vora-models.mjs）-> 用 MCP 令牌查能用哪些模型、今天用了多少
```

1. 引擎只拿到本机地址和一个随应用启动更换的密钥，拿不到界面令牌。本机的其他程序在应用运行时也能用这个密钥，所以上限由服务端保证。
2. 模型的思考强度、上下文长度、输出上限和能否看图都来自后端，客户端不写死。来源只注册在内存里，不写进用户的引擎配置。
3. 上次的列表存在数据目录的 `vora-models.json`，断网时先用它；换账号或退出就作废。
4. 只有桌面应用有转发，单独运行 Host 或用模拟登录时没有这个来源。
5. 系统没给钥匙串时，这次对话报错，页面弹出钥匙串说明。登录时还没有界面令牌的电脑，设置里写「要登录」。

后端接口见 micro-service 仓库的 `docs/vora/agent-models-plan.md`。

## 访客

- 「暂不登录」记在 Host，以后打开不再拦。退出登录会重新询问，不会自动变回访客。
- 访客点到需要账号的功能，调用 `session.requestSignIn()`，登录页叠在当前界面上，可以关掉。关掉仍是访客，正在等的浏览器登录也一起取消。
- 第一次打开时，新手引导用 `session.hold()` 让登录页先不出现，选了画布再用 `session.requestFor('canvas')` 叫出来。

## 登录页的注意事项

- **改 `client.source.js`、`hero-start.js`、`avatar.js` 和 `deepseek-account.js` 前先看 [build.mjs](../../apps/client/account/build.mjs)**。客户端不是直接引用这几个文件，而是构建时按固定的文字截取其中几段，再替换少量代码。改了被当作标记的那一行，构建会报 `Vora account component changed at …`。没被截取的部分不会进客户端。
- 已登录的人打开应用，看到的是窗口外壳的加载画面（`StartupShell`），不是登录页。只有需要登录时才出现登录页。
- 登录页挂在 `body` 下盖住全屏，用 `window` 上捕获阶段的监听拦住按键和焦点，不改其他节点的 `inert`。开始淡出时就不再是弹窗，原因见 [KB-338](../Knowledge/development/knowledge-base.md#kb-338淡出中的登录舞台仍算弹窗焦点会丢在-body)。
- 要在登录页离开之后才聚焦或开弹窗的界面，用 [gate.mjs](../../apps/client/gate.mjs) 的 `useGateClear`。
- 头像缺失先看 [KB-320](../Knowledge/development/knowledge-base.md#kb-320账号头像缺失代理-fake-ip-和不带类型的图片)。

Vora 账号和 DeepSeek 账号是两回事。后者只是一种模型来源，在设置的「模型引擎」里登录。

## 本机开发

| 环境变量 | 作用 |
| --- | --- |
| `DSH_VORA_ORIGIN` | 连哪个 Vora，默认线上。只接受 https，或本机的 http，例如 `http://127.0.0.1:5392` |
| `DSH_VORA_PROVIDER=mock` | 模拟登录，任何验证码都能过，不连 Vora。没有令牌，画布和连接器用不了 |

连本机后端时，用 `VORA_DEV_HOME` 另开一份数据目录。登录记录不分来源，拿线上的令牌去问本机后端会被拒绝，原来的登录随即被清掉。

## 检查

```sh
node scripts/check-vora.mjs
node --test apps/client/account/account.test.mjs apps/host/account-avatars.test.mjs apps/desktop/canvas/token.test.mjs
```

`check-vora.mjs` 用假的 Vora 覆盖两种登录、刷新、断开、吊销、访客、操作的参数边界和页面里的登录状态，不需要账号和网络。登录页的样子和真实的浏览器授权要在应用里看。
