# 画布模式

左上角「画布 / 工作」切换两套导航。画布侧的项目、画布和资产都在 Vora 云端，由[桌面主进程](../../desktop/canvas/README.md)读取，界面不保存副本。画布本身在 [board/](board/)，设计和分批见[画布设计说明](../../../docs/canvas/README.md)。点画布在客户端里打开，右键菜单里可以改去网页版。

## 结构

- [index.jsx](index.jsx)：模式切换、侧栏和页面外壳。`useDesk` 记住当前模式、画布侧的页面，以及工作侧上次的页面和对话。伙伴页不属于任何一侧，不会被记成工作侧的页面。
- [store.mjs](store.mjs)：账号的云端项目。换账号时清空；本机改动之前发出的列表请求作废并重读；新建失败后重试用同一个 `clientToken`，不会多建。窗口重新激活时刷新，刷新失败保留已有内容。
- [AllProjects.jsx](AllProjects.jsx)：全部项目。
- [Home.jsx](Home.jsx)：新建画布。预览卡读取选中项目上次打开的画布的最新结果，[stage.mjs](stage.mjs) 决定三张图怎么摆，有结果在生成时每 10 秒重读。
- [Assets.jsx](Assets.jsx)：资产。[library.mjs](library.mjs) 管分页，也把文件、主体图片换成统一的卡片数据；[Tile.jsx](Tile.jsx) 和 [Viewer.jsx](Viewer.jsx) 是资产与精选共用的卡片和查看器。文件夹树在 [Folders.jsx](Folders.jsx)，每个文件夹第一次展开时才读取，之后由 `createFolderLists` 保留。
- [Featured.jsx](Featured.jsx)：精选。打开过后留在其他页面后面，回来时筛选和滚动位置不变，换账号时重建。[cases.mjs](cases.mjs) 是它的纯函数：卡片裁切、瀑布流分列（新读到的不会挪动已排好的）、提示词里的 `{{可替换}}`，以及做同款怎样改草稿。
- [handover.mjs](handover.mjs)：把新画布交给伙伴。先建画布，再给伙伴发一条消息，消息末尾写明画布名称和网址，伙伴的 Vora 连接器据此找到它；对话里这一行显示成可点的画布标签。消息没发出时保留输入，重试用同一张画布。伙伴只排好画布，生成仍由用户在画布上确认。
- [Picture.jsx](Picture.jsx)：云端图片。视频没有缩略图，显示首帧。加载动效在 [picture.css](picture.css)：点阵扫光，图片解码完再显影，同一张图只显影一次；列表还在读取时，占位用同一套点阵（`canvas-field`）。读取失败时先显示占位，由 [recover.mjs](recover.mjs) 在 2、8、30 秒后再问，文件不存在就不再问。

「打开画布」集中在 `useActions` 的 `open`；`openWeb` 才去系统浏览器。对话里的画布标签发 `vora:open-canvas` 事件，由 [main.jsx](../main.jsx) 打开画布并保留这段对话。

## 和对话、资产的配合

- 画布旁边的对话由 [main.jsx](../main.jsx) 的 `openCanvasChat` 打开，画布为主、对话在旁边的布局在 [lead.css](../lead.css)，本地 AI 创作也用它。用的是伙伴自己的聊天，`canvasChat:<画布>` 记住每张画布上次是谁。自动带出的对话不抢光标（`calm`）。
- [about.mjs](about.mjs) 决定下一条消息要不要写明画布：这段对话最近提到的已经是这张画布时不再写，用户移除后也不写。写法和 [handover.mjs](handover.mjs) 相同。
- [carry.mjs](carry.mjs) 接住从资产拖出或点「放到画布」的东西，换成画布节点。主体换成它的图片，按图片背后的文件存；文字先读正文。落点和高亮在 [Flow.jsx](board/Flow.jsx)。
- 标题栏右侧在 [Band.jsx](board/Band.jsx)；分享由 [share.mjs](board/share.mjs) 逐次提交，连续改动时最后的样子会留下。
- 去别的页面再回来，画布的位置由 `vora-canvas-view:<画布>` 恢复，选中由 [Board.jsx](board/Board.jsx) 的 `picked` 恢复。

## 画布

```text
Board.jsx（页面、画布名、询问） -> Flow.jsx（React Flow：拖动、连线、滚轮、菜单、快捷键）
  -> actions.mjs（用户做的事，每件是一步撤销） -> document.mjs（节点、连线、保存、撤销、别人的改动） -> canvas/board/*
```

- [document.mjs](board/document.mjs) 不依赖 React。拖动中只调用 `show`，松手才用 `setNodes` 记录并排队保存；打开时编组自动贴合这类调整用 `adjust`，会保存，但不算用户的一步。
- [model/](board/model/) 是从网页版搬来的计算，连同测试。改了存储格式或提交规则时，两边都要改。
- 生成：[generate/Panel.jsx](board/generate/Panel.jsx)（输入面板）-> [generator.mjs](board/generator.mjs)（发出、重试、余额、报价） -> `canvas/board/generate`。能不能发由 [submission.mjs](board/model/submission.mjs) 先在页面里判断，后端再判断一次。
- 视频的规则在 [video.mjs](board/model/video.mjs)：每种模式收哪些素材、各能放几个、参数怎么收窄。连线上存 `mode` 和 `slot`，只有当前模式的连线会发出去，其他模式的留着不删。没改过的参数不发给后端，由后端用默认值，和网页版一致。
- 一次点击只算一次生成：`generator.mjs` 按「节点 + 内容」记住 `clientToken`，存在 localStorage 里一天。结果不明（断网、超时）时沿用同一个，明确拒绝或成功后才换。改这里时必须保住这一条，否则会重复扣积分。
- 图片工具：[generate/ToolPanel.jsx](board/generate/ToolPanel.jsx) -> 同一个 `generator.mjs` -> `canvas/board/tool-run`，和生成共用一套防重复提交。参数名、取值和是否开放由后端给，[tools.mjs](board/model/tools.mjs) 只管哪些要显示、怎么收窄。
- 批量：[Batch.jsx](board/Batch.jsx) 显示数量和总价，`generator.mjs` 的 `batchOf` 分出能生成的和不能生成的，`generateAll` 同时发 3 个，每个节点仍各用自己的 `clientToken`。相同设置只问一次价。
- 裁剪和切分：[cut.mjs](board/cut.mjs) 在页面里切图，再走上传；存储放不下时一块都不保存。来源记在节点的 `origin` 里，虚线由它画出，不是连线。正在裁剪时在 `.board-frame` 上标 `data-cutting`。
- 余额由外层 `index.jsx` 从账号会话读（`session.refreshCredits`），不走画布的接口：界面令牌读余额会被拒绝。
- 提示词编辑器 [generate/prompt.mjs](board/generate/prompt.mjs) 直接读写 `contenteditable`；引用是不可编辑的小块，对应一条连线，删掉连线后显示「已断开的引用」。
- 生成节点和本地 AI 创作共用 [generate/Popup.jsx](board/generate/Popup.jsx) 的厚档玻璃弹层。弹层基于 Radix Popover，挂到页面根节点，跟随按钮移动，打开时按上下空间选边，左右不出窗口，搜索栏和导入按钮留在滚动列表外。
- 生成记录 [generate/Records.jsx](board/generate/Records.jsx) 画在画布里、随画布缩放，和输入面板不同时出现。
- 本机文件：[uploads.mjs](board/uploads.mjs) 先放节点再上传，同时传 3 个。上传中的节点只在这台电脑上（`data.upload`），不会存出去，传完换成 `data.asset` 才保存。最后一步没有回应时，重试只再问一次，不重传。
- 离开画布时，还在上传或生成的那张留在 [Board.jsx](board/Board.jsx) 的 `left` 里继续，回来接着显示；全部结束后才真正关闭。退出应用不等上传，由主进程先问用户。
- 下载在 [transfers.mjs](board/transfers.mjs)，收藏和文件夹在 [materials.mjs](board/materials.mjs)，界面都在 [Files.jsx](board/Files.jsx)。
- 复制单张图片时，先写节点名称，再由主进程把图片补进剪贴板，别的应用可以直接粘贴图片。粘贴时先认画布自己的内容，再认文件，最后是文字。
- 界面自己的状态（工具、菜单、正在改名的节点）放在 [store.mjs](board/store.mjs)，组件只订阅用到的部分。节点内容只在数据、选中和尺寸变化时重画。
- [near.mjs](board/near.mjs) 只让视野附近的连线进入 React Flow。每一步拖动都会通知所有画出来的连线，1,428 条全画时拖动约 50 帧，这样之后约 80 帧。
- 画布里不用 `:has()` 判断节点或端口的状态，改成在 `.board-frame` 或组件上打标记，否则拖动的每一步都会重算全部端口的样式（[KB-405](../../../docs/Knowledge/development/knowledge-base.md#kb-405画布里的-has-会让拖动变慢性能要用客户端的全部样式量)）。
- 连线的端点由端口位置直接推算（`PORT_REACH`），改端口的命中范围时要一起改。

[本地 AI 创作](../win-aigc/) 与画布共用弹出菜单、比例选择、图片位、提示、图片显影和全屏查看器。画布侧由 `References`、`Adder` 和 `Picture` 提供画布操作与云端地址，通用的 `ReferenceRow`、`ReferenceButton` 和 `MediaPicture` 通过参数接收数据、预览组件和回调。

## 验证

```sh
node --test --test-concurrency=1 "apps/client/canvas/**/*.test.mjs"
```
