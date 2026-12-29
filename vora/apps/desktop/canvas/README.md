# 画布的云端数据

画布模式的项目、画布和资产都在 Vora 云端，本机不保存副本。页面通过 [canvas 操作](../../../packages/client-api/canvas.mjs)读取，类型见 [canvas.d.mts](../../../packages/client-api/canvas.d.mts)。

```text
页面 -> canvas/* -> index.mjs（挑选字段） -> vora.mjs（带界面令牌请求 Vora）
<img src="/canvas-media/..."> -> app-media.mjs -> pictures.mjs（签名、读取） -> 云端存储
画布的事件流 -> stream.mjs -> `canvas.board` 事件 -> 页面
登录 -> Host 换到两对令牌 -> 界面令牌经 IPC 交给 token.mjs，Host 只留 MCP 令牌
```

1. 这里运行在桌面主进程，不在 Host：本机 Agent 在 Host 下面运行，能拿到 Host 保存的 MCP 令牌，界面令牌却能花积分和删除。[token.mjs](token.mjs) 用系统钥匙串加密保存并负责刷新，macOS 弹窗之前先由 [keychain.mjs](../keychain.mjs) 说明用途；系统加密不可用时只留在内存，退出后需要重新登录。登录时 Host 会短暂经手，不保存也不使用。
2. [vora.mjs](vora.mjs) 是唯一带令牌请求 Vora 的地方。令牌只发给 Vora，不发给存储，不进入结果、错误或日志。界面令牌只在登录那一刻签发，之前已登录的电脑要重新登录一次。
3. 页面拿到的是文件身份 `{ kind, id, file }`，用 `pictureSource` 换成固定的同源地址，CSP 保持 `img-src 'self'`。签名地址只留在 [pictures.mjs](pictures.mjs)，剩余有效期不足一分钟时重新签发。换账号或退出后，之前签的地址全部作废。
4. 页面不能指定网址。主进程只读取 Vora 为当前账号签发的地址，拒绝跳转，只接受图片、视频和音频。
5. 同一帧里的图片合成一次签发请求，每次最多 100 个。画布预览自带的签名地址直接使用。
6. 连接中断、存储繁忙这类瞬时失败会再试两次，仍失败时返回 503 并在日志里记下原因（不含地址）；文件不存在返回 404，不重试。自定义协议没有浏览器的 HTTP 缓存，所以缩略图在内存里保留最多 64 MB，并由 [thumbnails.mjs](thumbnails.mjs) 存一份到本机；换账号或退出登录时都清空，原文件和视频不保留。同时读取的数量有上限，避免触发云端存储的限流。
7. 新建项目会同时建好第一张画布。重试时使用同一个 `clientToken`，不会多建。
8. 资产按页读取，每页 60 个。文件和主体可以按名称、类型查找；文件夹内的列表后端不支持查找，页面也不提供。文字正文和主体里的图片在打开时才读。
9. 首页选作参考的文件不上传、不复制，只把名称和伙伴用 Vora 工具能认出的标识写进消息，写法见 [handover.mjs](../../client/canvas/handover.mjs)。
10. 精选的作品按页读取，一次带回全部文件和中英提示词，缺一种语言时用另一种。它们的文件（`kind` 为 `case`）由 `/case-files/access-urls` 签发，与用户自己的文件分开请求。没有文件的作品不返回；标为 18+ 的不请求，后端默认不给。点赞和收藏是这里对精选仅有的写操作。
11. 打开的画布由 [board.mjs](board.mjs) 读写。节点和连线按存储的样子交给页面，不认识的类型和字段也在内，这样页面写回时不会丢。写入只提交改过的操作，由 Vora 排版本号。
12. 花积分的请求只有 [generate.mjs](generate.mjs) 里的发起生成和单张重试，只在用户点击时由页面发出，带页面给的 `clientToken`。后端拒绝时，只把原因换成固定的几种（积分不足、需要会员、参考图不合要求等）交给页面，后端的原文不外传；说不清有没有收下的（超时、断网、5xx）按失败抛出，由页面用同一个 `clientToken` 再问。
13. 一个窗口同时只跟随一张画布。事件流断开后从收到的最后一个版本接着读；画布被删除或没有权限时发 `ended`，不再重连。版本是否连续由页面判断，缺了就重读整张。
14. 退出应用前，主进程发 `leaving`，等页面把没提交的改动写完并回 `canvas/board/settled`，最多等 3 秒。没打开过画布时不等。

错误码：`signed-out` 需要重新登录，`locked` 是系统没有给出钥匙串里的密钥（令牌还在。用户还没同意时给「授权」，在系统弹窗里拒绝过则要重新打开应用，见 [KB-353](../../../docs/Knowledge/development/knowledge-base.md)），`offline` 连不上网络，`vora-unavailable` 是 Vora 没有正常响应。

令牌有花积分、删除和对外公开的权限。这里只用它花积分（第 12 条），没有做永久删除和对外公开。界面令牌只能调后端名单里的画布接口，账户接口（含积分余额）只认 Host 的 MCP 令牌，见 [KB-399](../../../docs/Knowledge/development/knowledge-base.md)。删除画布里的节点是对画布的修改，可以撤销。

登录时签发的界面令牌也供[Vora 移动端](../remote/README.md)使用。

## 验证

```sh
node --test vora/apps/desktop/canvas/*.test.mjs
```

连本机后端开发时，启动客户端前设置 `DSH_VORA_ORIGIN=http://127.0.0.1:5392`，并用 `VORA_DEV_HOME` 另开一份数据目录：换了来源，原来的登录会失效。
