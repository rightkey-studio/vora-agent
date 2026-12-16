# 工作区

[Workspace](Workspace.jsx) 由桌面外壳持续挂载。外壳传入 `lang`、`visible`、`initialWorkspaceId`、`notify`、`onOpenTask(chatId)` 和 `onProjectsChange()`。切换页面保留当前工具和未保存文本。切换项目时，编辑器先要求用户确认放弃修改。移除项目保留目录、会话和草稿。重新添加原目录即可恢复访问。

```text
Workspace --> Files    --> desktop bridge --> project-files
          --> Terminal --> supervisor     --> DSH terminalController
          --> Browser  --> desktop bridge --> WebContentsView
          --> Projects --> supervisor     --> DSH workspaceRegistry
```

1. 开始页提供工作区文件、新建终端、浏览器和更多工具。工具栏可以切换已登记项目。项目根目录含 Git 仓库时，工具栏列出本地分支。切换前请保存当前编辑。
2. 文件树观察已展开目录。打开普通 UTF-8 文本后，可使用保存按钮或 Cmd/Ctrl+S 保存。遇到外部修改时，复制需要保留的内容，重新加载文件，再合并修改。面板支持图片、音频和视频预览。PDF 与常用办公文档通过系统应用打开。
3. 新建终端使用当前目录的 DSH 任务。调整面板大小会改变真实终端行列数。隐藏面板后，终端继续接收输出。中断按钮向前台命令发送 Ctrl+C。关闭终端、移除项目或退出应用时，宿主释放终端。
4. 网页预览使用独立的临时浏览会话。用户关闭面板、切换项目或切换工具时，桌面进程关闭网页。输入的本机开发地址只允许同源请求。浏览器策略见[桌面说明](../../desktop/README.md)。

## 原版参照及主动改动

原版参照为右侧开始页、文件、终端和浏览器。沿用 Vora 的字体、主题、动画、菜单、输入框和按钮。复用自研 `dsh-assistant/dsh/git-branch.js`。旧版 DSH 页面由独立 React 组件替代。

- 文件、终端和浏览器使用固定页签。窄面板在文件树与编辑器间切换。宽面板并排显示两者。
- 终端使用屏幕文本与独立命令输入框。每个挂载的项目面板可打开一个终端。此界面尚未实现全屏交互式终端程序的逐键输入。
- 浏览器每次打开地址时创建新的临时会话。历史导航限当前会话。浏览器的公网 HTTP 和本机请求策略收紧，详情见桌面说明。
