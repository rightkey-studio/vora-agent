# 画布的云端数据

画布模式的项目、画布和资产都在 Vora 云端，本机不保存副本。页面通过 [canvas 操作](../../../packages/client-api/canvas.mjs)读取，类型见 [canvas.d.mts](../../../packages/client-api/canvas.d.mts)。

```text
页面 -> canvas/* -> index.mjs（挑选字段） -> vora.mjs（带登录令牌请求 Vora）
<img src="/canvas-media/..."> -> app-media.mjs -> pictures.mjs（签名、读取） -> 云端存储
```

1. [vora.mjs](vora.mjs) 是唯一取令牌的地方。以后改用别的令牌，只改 `credential`。令牌只发给 Vora，不发给存储，不进入结果、错误或日志。
2. 页面拿到的是文件身份 `{ kind, id, file }`，用 `pictureSource` 换成固定的同源地址，CSP 保持 `img-src 'self'`。签名地址只留在 [pictures.mjs](pictures.mjs)，剩余有效期不足一分钟时重新签发。换账号或退出后，之前签的地址全部作废。
3. 页面不能指定网址。Host 只读取 Vora 为当前账号签发的地址，拒绝跳转，只接受图片、视频和音频。
4. 同一帧里的图片合成一次签发请求，每次最多 100 个。画布预览自带的签名地址直接使用。
5. 新建项目会同时建好第一张画布。重试时使用同一个 `clientToken`，不会多建。

错误码：`signed-out` 需要重新登录，`offline` 连不上网络，`vora-unavailable` 是 Vora 没有正常响应。

这里没有花积分、删除和对外公开的操作，客户端令牌也没有这些权限，见后端的客户端登录文档。

## 验证

```sh
node --test vora/apps/host/canvas/canvas.test.mjs
```

连本机后端开发时，启动客户端前设置 `DSH_VORA_ORIGIN=http://127.0.0.1:5392`。
