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
- [Home.jsx](Home.jsx)：新建画布。预览卡读取选中项目上次打开的画布的最新结果，[stage.mjs](stage.mjs) 决定三张图怎么摆，有结果在生成时每 10 秒重读。
- [Assets.jsx](Assets.jsx)：资产。[library.mjs](library.mjs) 管分页，也把文件、主体图片换成统一的卡片数据；[Tile.jsx](Tile.jsx) 和 [Viewer.jsx](Viewer.jsx) 是资产与精选共用的卡片和查看器。文件夹树在 [Folders.jsx](Folders.jsx)，每个文件夹第一次展开时才读取，之后由 `createFolderLists` 保留。
- [Featured.jsx](Featured.jsx)：精选。打开过后留在其他页面后面，回来时筛选和滚动位置不变，换账号时重建。[cases.mjs](cases.mjs) 是它的纯函数：卡片裁切、瀑布流分列（新读到的不会挪动已排好的）、提示词里的 `{{可替换}}`，以及做同款怎样改草稿。
- [handover.mjs](handover.mjs)：把新画布交给伙伴。先建画布，再给伙伴发一条消息，消息末尾写明画布名称和网址，伙伴的 Vora 连接器据此找到它；对话里这一行显示成可点的画布标签。消息没发出时保留输入，重试用同一张画布。伙伴只排好画布，生成仍由用户在画布上确认。
- [Picture.jsx](Picture.jsx)：云端图片。视频没有缩略图，显示首帧。加载动效在 [picture.css](picture.css)：点阵扫光，图片解码完再显影，同一张图只显影一次；列表还在读取时，占位用同一套点阵（`canvas-field`）。读取失败时先显示占位，由 [recover.mjs](recover.mjs) 在 2、8、30 秒后再问，文件不存在就不再问。

「打开画布」集中在 `useActions` 的 `open`，目前在浏览器里打开网页端的画布。

## 验证

```sh
node --test vora/apps/client/canvas/*.test.mjs
```
