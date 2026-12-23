# 画布模式

左上角「画布 / 工作」切换两套导航。画布侧的项目、画布和资产都在 Vora 云端，由[桌面主进程](../../desktop/canvas/README.md)读取，界面不保存副本。无限画布本身不在这个仓库。

## 开发开关

```sh
VORA_CANVAS=1 DSH_VORA_ORIGIN=http://127.0.0.1:5392 npm run dev:mac
```

外壳引用 `vora-canvas`，[build.mjs](build.mjs) 把它解析到 [index.jsx](index.jsx)，没有开关时解析到空模块 [off.mjs](off.mjs)。所以正式构建不含这里的页面代码，`desk` 为 `null`，「工作」侧保持原样。第一次打开后需要重新登录一次，因为界面令牌只在登录时签发。

## 结构

- [index.jsx](index.jsx)：模式切换、侧栏和页面外壳。`useDesk` 记住当前模式、画布侧的页面，以及工作侧上次的页面和对话。伙伴页不属于任何一侧，不会被记成工作侧的页面。
- [store.mjs](store.mjs)：账号的云端项目。换账号时清空；本机改动之前发出的列表请求作废并重读；新建失败后重试用同一个 `clientToken`，不会多建。窗口重新激活时刷新，刷新失败保留已有内容。
- [AllProjects.jsx](AllProjects.jsx)：全部项目。
- [Picture.jsx](Picture.jsx)：云端图片。视频没有缩略图，显示首帧。读取失败时先显示占位，由 [recover.mjs](recover.mjs) 在 2、8、30 秒后再问，文件不存在就不再问。

「打开画布」集中在 `useActions` 的 `open`，目前在浏览器里打开网页端的画布。

## 验证

```sh
node --test vora/apps/client/canvas/store.test.mjs vora/apps/client/canvas/recover.test.mjs
```
