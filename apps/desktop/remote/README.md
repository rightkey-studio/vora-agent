# Vora 移动端

在手机上登录同一个 Vora 账号，就能使用这台电脑上的伙伴。默认关闭，由用户在左侧导航或设置的「Vora 移动端」里打开。

```text
手机 <-> Vora 远程服务（只转发密文） <-> index.mjs（界面令牌、连接、设置） -> offer.mjs（允许的操作） -> Host
介绍页、设置页 -> desktop/remote/* -> index.mjs
```

1. 连接在桌面主进程，不在 Host。它用界面令牌连接，不用 MCP 令牌：本机 Agent 能读到 Host 保存的 MCP 令牌。令牌的保存和刷新见[画布的云端数据](../canvas/README.md)。界面令牌只在登录时签发，之前已登录的电脑要重新登录一次。
2. 设备私钥由 [device-key.mjs](device-key.mjs) 用系统钥匙串加密保存，macOS 弹窗之前先由 [keychain.mjs](../keychain.mjs) 说明用途。只有文件不存在时才直接生成。读写出错时保留原文件，状态变为 `key-unavailable`，用户可以重试，重新打开应用也会再读一次。内容损坏或解不开时，旧文件改名为 `remote-device.json.unreadable-<时间>` 留在原处，再生成新私钥，手机会把这台电脑看成新的一台；解密接口不说明原因，分不清是文件损坏还是系统密钥换了。加密、断线重连和续接在 [remote-link](../../../packages/remote-link/README.md)，远程服务看不到内容。
3. 手机能做的事全部写在 [offer.mjs](offer.mjs)：用 `account/me` 读用户自己的名字和头像（手机的登录凭证只能连电脑，读不了 Vora 的账号接口），伙伴列表，以及伙伴主对话的收发、排队、停止、审批、切换模型和审批方式。回答里用地址写出的图片用 `partners/picture` 读：手机只报消息 ID 和原文地址，由 Host 找到文件，只给 PNG、JPEG、WebP 和 GIF。[pictures.mjs](pictures.mjs) 按手机的要求给：`small` 是最长边 960 像素的副本（200 KB 以内的直接给原图），`from` 是原图从这个位置起的一段，带总大小、下一段的位置和文件的版本标记，手机拼起来并显示进度；超过 20 MB 时改给最长边 3072 像素的副本。都不带的是旧版手机，一次给整张，超过 5.5 MB 不给。对话里存的图片也用它读，传 `image` 代替地址。缩小由 Host 的 [small-pictures.mjs](../../host/small-pictures.mjs) 做。语音消息的声音用 `partners/voice` 读（[small.mjs](../../host/voice/small.mjs) 先压缩），听过后用 `partners/voice/heard` 标记。群聊有列表、对话、发消息、停止、继续和谁来回答，图片用 `groups/picture` 读，`small` 和 `from` 相同。群里交办的活在子会话里做，`partners/chat` 能打开它，伙伴的 `errands` 列出有哪些；也能用 `groups/work` 只看一件活的过程，用 `groups/respond` 回答它的审批和提问。伙伴等用户决定的其余事情也能在手机上定：想拉群、建项目这类请求用 `partners/decide`，群里的计划用 `groups/plan/start` 开始执行（`groups/plan` 只给旧版手机读全文，新版的全文随群一起给），子会话里的用 `partners/plan/start`。每次都先核对这件事确实在那段对话或那个群里等着，对不上就回 `not-found`，用 `groups/work/resume` 让停住的活继续：手机只报群和活的编号，活在哪段对话里做由电脑去查。第一次点开新伙伴时用 `partners/greet` 请 TA 打招呼，电脑和手机同时点开也只说一次。建群、改成员、改目标和解散不开放。引擎安装、插件、连接器、模型密钥、终端、项目文件、账号和设置都不在其中。新增操作要在这里写出名字，对话编号必须属于某位伙伴，或者是群里交办的子会话。
4. [slim.mjs](slim.mjs) 给手机精简对话：工具参数和结果超过 2048 个字符的部分截断并标上 `cut: true`，手机用 `partners/message` 读完整内容。步骤清单不截断。群里一件活的过程只含它自己的步骤，不含同一段对话里的其他内容。群里的一件活不带交办的原话和结果全文，只用 `again` 标出是不是接着做，用 `result` 标出「没人说做成」（`unsure`）和「卡住了」（`stuck`）。首次给最近 30 条，往前翻每页最多 50 条。流式文字按 60 毫秒合并一次。
5. 手机断线后带着游标续接，漏掉的事件补发；游标太旧或 Host 换了一轮时重发快照。语音合成的进度和是否听过不在 Host 的对话事件里，由 `offer.mjs` 从 `voice.message` 事件补成 `voices`，续接时把最近一页的状态再报一遍。快照里的 `sounds: true` 告诉手机这台电脑能给声音，旧版没有，手机就显示文字；`pictures: true` 告诉手机对话里存的图片也能缩小和分段取，旧版没有，手机就一次取整张；`cards: true` 告诉手机上一条里的这些决定都能在手机上做，旧版没有，手机就写「请在电脑上处理」。群用 `groups`（列表）和 `group`（一个群）两个主题，规则相同；旧版电脑没有这两个主题，手机就只显示伙伴。
6. 审批和提问两端都能回答，先到的生效，后到的收到 `not-found`，另一端从事件里得知已处理。手机回答的记录带 `by`，值是手机名，由这里填写，手机自己传的不算。
7. 关掉开关、退出账号和睡眠前都会告诉手机原因再断开。唤醒后立即重连。有的系统睡眠前不发通知，所以唤醒时还会丢弃旧连接。
8. [power.mjs](power.mjs) 管保持唤醒和登录自启。保持唤醒只在总开关打开时生效，合上盖子后系统仍会睡眠。自启时只在后台运行，不弹窗口。
9. [android.mjs](android.mjs) 查现在能下载的安卓版，给介绍页用。它读官网的 `/agent/releases.json`（官网替大家取的 GitHub 发布列表），取最新一个传完了安装包的 `mobile-v*`，不带任何登录信息；没有就返回 `null`。

`state` 的取值：

| 值 | 含义 |
| --- | --- |
| `off`、`connecting`、`online`、`waiting` | 关闭、连接中、在线、等待重试 |
| `offline` | 连续两次连不上，仍在自动重试 |
| `sign-in` | 没有登录、没有界面令牌，或这台电脑已被移除 |
| `locked` | 没有拿到钥匙串里的密钥：用户还没同意时给「授权」，在系统弹窗里拒绝过则要重新打开应用 |
| `key-unavailable` | 设备私钥的文件读不出来或写不进去，给「重试」 |
| `replaced`、`outdated`、`failed` | 同一设备在别处连接、版本太旧、协议错误，都不会自动重试 |

## 验证

```sh
node --test apps/desktop/remote/remote.test.mjs apps/client/remote/remote.test.mjs
node apps/desktop/remote/e2e.mjs '<Vora Agent.app>' --shots <目录>
```

第二条用打包好的应用、本地远程服务和模拟手机走完整流程，需要的本地服务写在 [e2e.mjs](e2e.mjs) 开头。它使用单独的数据目录和模拟钥匙串，不发邮件，结束时删除测试用户。

2026-12-24 在 macOS arm64 上 12 项全部通过。睡眠和断网用模拟事件与切断连接代替。真实睡眠、真实的登录自启、Windows、真机和整夜常驻都没有验证。
