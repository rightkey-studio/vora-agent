# 画布的云端数据

画布模式的项目、画布和资产都在 Vora 云端，本机不保存副本。页面通过 [canvas 操作](../../../packages/client-api/canvas.mjs)读取，类型见 [canvas.d.mts](../../../packages/client-api/canvas.d.mts)。

```text
页面 -> canvas/* -> index.mjs（挑选字段） -> vora.mjs（带界面令牌请求 Vora）
<img src="/canvas-media/..."> -> app-media.mjs -> pictures.mjs（签名、读取） -> 云端存储
登录 -> Host 换到两对令牌 -> 界面令牌经 IPC 交给 token.mjs，Host 只留 MCP 令牌
```

1. 这里运行在桌面主进程，不在 Host：本机 Agent 在 Host 下面运行，能拿到 Host 保存的 MCP 令牌，界面令牌却能花积分和删除。[token.mjs](token.mjs) 用系统钥匙串（Electron `safeStorage`）加密保存并负责刷新；系统加密不可用时只留在内存，退出后需要重新登录。登录时 Host 会短暂经手，不保存也不使用。
2. [vora.mjs](vora.mjs) 是唯一带令牌请求 Vora 的地方。令牌只发给 Vora，不发给存储，不进入结果、错误或日志。界面令牌只在登录那一刻签发，之前已登录的电脑要重新登录一次。
3. 页面拿到的是文件身份 `{ kind, id, file }`，用 `pictureSource` 换成固定的同源地址，CSP 保持 `img-src 'self'`。签名地址只留在 [pictures.mjs](pictures.mjs)，剩余有效期不足一分钟时重新签发。换账号或退出后，之前签的地址全部作废。
4. 页面不能指定网址。主进程只读取 Vora 为当前账号签发的地址，拒绝跳转，只接受图片、视频和音频。
5. 同一帧里的图片合成一次签发请求，每次最多 100 个。画布预览自带的签名地址直接使用。
6. 连接中断、存储繁忙这类瞬时失败会再试两次，仍失败时返回 503 并在日志里记下原因（不含地址）；文件不存在返回 404，不重试。自定义协议没有浏览器的 HTTP 缓存，所以缩略图在内存里保留最多 64 MB，换账号时清空；原文件和视频不保留。
7. 新建项目会同时建好第一张画布。重试时使用同一个 `clientToken`，不会多建。
8. 资产按页读取，每页 60 个。文件和主体可以按名称、类型查找；文件夹内的列表后端不支持查找，页面也不提供。文字正文和主体里的图片在打开时才读。
9. 首页选作参考的文件不上传、不复制，只把名称和伙伴用 Vora 工具能认出的标识写进消息，写法见 [handover.mjs](../../client/canvas/handover.mjs)。
10. 精选的作品按页读取，一次带回全部文件和中英提示词，缺一种语言时用另一种。它们的文件（`kind` 为 `case`）由 `/case-files/access-urls` 签发，与用户自己的文件分开请求。没有文件的作品不返回；标为 18+ 的不请求，后端默认不给。点赞和收藏是这里对精选仅有的写操作。

错误码：`signed-out` 需要重新登录，`locked` 是系统没有给出钥匙串里的密钥（令牌还在，重新打开应用后会再问，见 [KB-353](../../../docs/Knowledge/development/knowledge-base.md)），`offline` 连不上网络，`vora-unavailable` 是 Vora 没有正常响应。

令牌有花积分、删除和对外公开的权限，这里没有做这些操作。

画布模式还在开发，只有 `VORA_CANVAS=1` 的构建带它：`buildClient` 会在页面目录写入 `canvas-mode`，主进程见到它才开放 `canvas/*`。正式构建没有这个标记，也没有画布的页面代码。界面令牌不看这个标记，每个构建登录时都申请，因为[手机连接](../remote/README.md)也用它。

## 验证

```sh
node --test vora/apps/desktop/canvas/canvas.test.mjs vora/apps/desktop/canvas/token.test.mjs
```

连本机后端开发时，启动客户端前设置 `VORA_CANVAS=1` 和 `DSH_VORA_ORIGIN=http://127.0.0.1:5392`。
