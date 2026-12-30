# Vora Desktop

Windows 原生窗口底色和标题栏符号使用当前明暗模式的默认 shell 与 ink。页面加载后由主窗口通知主进程切换模式。自定义配色保留在客户端。

旧数据迁移仍在 Electron 就绪前完成。主窗口的[启动页](../client/startup.html)与更新恢复、钥匙串检查和 Host 初始化并行。手动启动在启动页加载完成时显示窗口，系统登录启动保持隐藏。重复打开可唤起窗口，打开会话的链接等业务页面加载完再交付。只有业务页面的主框架能取得 `window.vora`，启动页只接收校验完成通知。

Electron 从 `resources/app/apps/desktop/main.mjs` 启动。客户端目录为 `resources/app/apps/client`。主进程读取 `resources/app/icon.png` 和 `resources/runtime`。普通验证模式使用 `~/.vora-agent-independent`。测试模式要求 `VORA_DESKTOP_TEST` 指向空目录的绝对路径。复测可以使用同一个带有测试标记的目录。

```text
Vora Client -> preload.cjs -> bridge.mjs -> supervisor.mjs -> Host
                                     |
                                     +-> runtime-adapter -> file grants
```

应用菜单提供新建对话、设置、缩放、关闭与退出。关闭窗口后，用户可通过托盘和应用菜单恢复窗口。退出时主进程中断请求并等待 Host 关闭。系统安装器负责产品协议注册。桌面进程接受已送达的 `vora-agent://open` 与旧 `dsh://open`。两种链接均允许末尾斜线。

## 登录返回与页面恢复

Vora 在本机回环地址显示授权结果。DeepSeek 使用浏览器完成页。主进程根据本窗口的授权请求和后续账号状态恢复窗口焦点。普通账号刷新、取消和退出保持当前焦点。详见[授权完成处理](authorization.mjs)。

每次启动允许主窗口从渲染进程异常退出中自动恢复一次。主进程复用现有 Host 并重新加载本地入口。页面从 Host 恢复已保存文字。尚未保存的文字和临时附件可能丢失。再次发生异常时应用提示错误并关闭。桌面数据目录的 `renderer-exit.json` 只保留最近一次退出时间、原因、退出码和此前是否已自动恢复。

## 页面接口

`window.vora.request(operation, payload, id?)` 返回 Promise。失败时页面读取拒绝对象的 `code`。其 `message` 字段携带同一个稳定代码。跨进程传输排除原始异常信息。可选的请求标识供 `desktop/cancel` 使用。业务去重使用业务请求自己的 `clientId`。

| 操作 | 参数 | 返回 |
| --- | --- | --- |
| `desktop/openSettingsDocument` | `{}` | 系统文本编辑器接受请求后返回 `{opened:true}` |
| `desktop/region` | `{}` | 网络出口所在地区的两位代码，如 `CN`；识别不到时为 `null` |
| `desktop/pickDirectory` | `{}` | `{projectId}` 或取消时的 `null` |
| `desktop/pickFiles` | `{}` | `{fileId,name,size}` 数组，取消时为空 |
| `desktop/addProject` | `{}` | 由系统选择器授权后登记的项目。取消时返回 `null` |
| `files/saveAs` | `{fileId}` | 系统另存为对话框返回目标路径后，流式复制到新文件。取消时返回 `null`，同名文件保留 |
| `project-files/*` | `{workspaceId,path}` 等 | 见[项目文件服务](../../packages/runtime-adapter/README.md) |
| `reply-files/*` | `{chatId,messageId,href}` 或 `{chatId,image}` | 见[回答里的文件](../../packages/runtime-adapter/README.md#回答里的文件) |
| `desktop/terminal/open` | `{projectId,cols,rows}` | 返回当前窗口的终端 ID。无项目时传 `null` |
| `desktop/terminal/read` | `{id}` | 等待输出或退出，返回 `{data,ended}` |
| `desktop/terminal/write`、`resize`、`close` | `{id,data}`、`{id,cols,rows}`、`{id}` | 写入键盘数据、调整行列、关闭终端 |
| `desktop/update/status` | `{}` | 整包更新的当前视图，测试模式下为 `null` |
| `desktop/update/check` | `{}` | 立即检查并在后台下载，返回新视图 |
| `desktop/update/install` | `{}` | 没有任务在运行时交给替换脚本并退出；有任务时返回 `deferred: true` 的视图 |
| `desktop/update/installer` | `{}` | 用系统浏览器打开该版本的发布页 |
| `desktop/remote/get`、`set`、`retry`、`android`、`devices`、`remove`、`login-settings` | `set` 传要改的开关，`remove` 传 `{id}`，其余 `{}` | 见[Vora 移动端](remote/README.md) |
| `desktop/keychain/get`、`allow` | `{}` | 系统钥匙串的授权状态 `{state}`；`allow` 才让 macOS 弹窗，见 [keychain.mjs](keychain.mjs)。用途说明由[界面](../client/keychain/store.mjs)决定何时显示 |
| `desktop/companion/get`、`set` | `set` 传要改的几项：`enabled`、`outfit`、`accessory`、`scale`（50～200）、`follow` | 桌面伙伴现在的设置，见[桌面伙伴](../../docs/desktop-companion/README.md) |
| `desktop/companion/sight` | `chatIds`：页面上现在看得到的对话 | `true`；主窗口在最前面时，桌面伙伴不提醒其中 Vora 的消息 |
| `desktop/companion/sound` | `id`，以及 `playing` 和 `at`（0～1）、`done` 或 `error` 之一 | `true`；桌面伙伴请求播放的语音放到了哪里 |
| `desktop/cancel` | `{id}` | 是否找到待处理请求 |
| `files/*` | [客户端 API](../../packages/client-api/index.mjs)规定的参数 | [窗口授权](../../packages/runtime-adapter/index.mjs)限定的结果 |

`window.vora.subscribe(listener)` 返回取消订阅函数。主进程转发 Host 事件、菜单命令 `desktop.command`、打开请求 `desktop.link` 、更新视图 `desktop.update` 、Vora 移动端的状态 `desktop.remote` 、桌面伙伴的设置 `desktop.companion` 和她请求播放的语音 `desktop.companion.play`。原生拖放产生 `desktop.files` 或 `desktop.error`。页面通过 `/media/<fileId>` 读取授权媒体。授权在桌面退出时失效。

## 整包更新

[更新调度](update-service.mjs)在窗口打开 10 秒后检查一次，之后每 10 分钟一次；上次已知当前版本低于 `minimumVersion` 时立即检查。发现新版本就在后台下载，下载中出现更新的版本时中断并改下新版。上次运行下载好、还没装过的版本，下次启动在打开窗口前装上；装过没成功的不再在启动时重试，等用户点「立即重启」。伙伴或任务的 `running` 为真时不重启，视图带 `deferred`，任务结束后提示自动消失。

macOS 由 [mac-install.mjs](mac-install.mjs) 替换应用包。替换前先运行一次新版本的空进程，让系统在旧窗口还开着时扫描完新文件，换上后立即出现窗口。Windows 当前用户安装版由 [windows-install.mjs](windows-install.mjs) 启动独立助手，收到接手确认后退出。开发版和解压目录仍需手动安装。完整流程见[独立客户端更新机制](../../docs/Knowledge/development/independent-client-updates.md)。

## 工作区终端

[本机终端](user-terminal.mjs)只接受受信任的主窗口页面请求。主进程从已登记项目读取首个目录，没有项目或目录时采用系统主目录。页面不能指定启动路径和程序。桌面端使用运行时附带的 node-pty 启动用户登录 Shell，Windows 使用 PowerShell。命令拥有当前系统用户权限。Agent 工具继续使用独立的 DSH 终端和权限策略。

xterm.js 解析完上一批数据再请求下一批。积压达到 262144 个 UTF-16 码元时暂停读取 PTY，取走数据后恢复。关闭标签或窗口、渲染进程退出、项目归档或删除、主目录更换都会释放对应终端。

## 工作区网页预览

[网页预览](preview.mjs) 为每个新地址创建独立内存分区和 WebContentsView。主进程限制视图范围。客户网页无法取得 Vora 的 preload、Node 权限、设备权限、下载或弹窗。用户点击后一秒内网页请求的新窗口，以 `preview.open` 事件交给工作区新建标签；公网网页只能打开别的公网网页。每个网页由独立 ID 持有。窗口只挂载可见标签的视图，切换标签、弹出对话框或收起工作区时移除视图并保留网页。关闭标签释放对应网页，窗口关闭时释放所有网页。

原版浏览器允许 HTTP(S)。独立客户端将公网地址限制为默认端口的 HTTPS 域名。用户明确输入 `localhost`、`127.0.0.1`、`[::1]` 时，浏览器允许指定的 HTTP(S) 地址。Host 排除自身监听端口。本机页面的请求和跳转必须保持原协议、主机和端口。交给系统浏览器的地址只要求是不含账号密码的 HTTP(S)。

[本机 HTML 文件](local-page.mjs) 用 `vora-page://` 在同样隔离的视图里运行。它只能读取所在项目文件夹里的文件，项目外的 HTML 只能读取自己所在的文件夹；密钥文件、隐藏目录、符号链接指向的外部位置都会被拒绝。网络上只能加载文件里列出的公共脚本库和字体站点，其他请求一律拒绝，防止页面把本机内容发出去。WebRTC 和 DNS 预解析不经过请求过滤，由 [main.mjs](main.mjs) 的两个 Chromium 开关和每个响应的 `Connection-Allowlist` 限制。升级 Electron 后要重新确认这两处仍然有效。页面打开外部链接时，源文件里原样写着的地址直接打开；脚本拼出来的地址只填进新标签的地址栏，由用户查看后再打开。

## 自检

1. 从仓库根目录运行 `node --test vora/apps/desktop/*.test.mjs`。
2. macOS 在签名前编译测试专用模块。将下方的 `NODE_HEADERS` 指向 Node 的头文件目录，`APP` 指向已打包应用的 `Contents/Resources/app`。Windows 通过独立 Node 进程加载运行时自带的 Koffi。启动脚本须把 Node 可执行文件的绝对路径传入 `VORA_NODE_BINARY`。
3. 使用 `VORA_NATIVE_CI=1 node vora/independent/desktop-test.mjs <安装目录>` 启动隔离验收。Windows 在启动前设置同名环境变量。
4. 检查退出码和脚本输出。测试目录中的 `desktop.json` 记录通过的检查、最后阶段和 `startupMs`。各时间从进程启动起算，单位毫秒。`feedback` 是显示启动页，`verified` 是 Host 完成校验并加载服务定义，`hostReady` 是可接受请求，`client` 是业务页面加载完成。启动脚本读取报告后清理临时目录。应用自检超时为 90 秒，关闭流程最多额外等待 8 秒。

```sh
clang -fobjc-arc -bundle -undefined dynamic_lookup -framework AppKit -I "$NODE_HEADERS" vora/apps/desktop/native-test.m -o "$APP/apps/desktop/native-test.node"
```

自检通过调试协议让页面始终视为有焦点，运行期间其他应用抢到前台不影响按键。等待超时时，报告的 `waiting` 字段记录没有等到的条件。发送任务前，`model-select` 选定离线模型，全新目录没有可用模型时发送按钮不可用。

快捷键速查面板打开期间，预加载脚本会拦截应用菜单的新建对话和设置命令。自检使用原生按键打开面板，并验证命令不会穿过面板。

默认自检覆盖页面、主进程、托盘、权限、窗口移动、媒体范围请求与播放、传输取消、窗口隔离、任务发送、审批、停止、Host 崩溃恢复和重复请求。测试以 `vora-agent://open` 参数再次启动同一应用，验证主窗口响应单实例回调。安装器注册、系统协议派发和真实鼠标拖放仍需独立验收。

启用 `VORA_NATIVE_CI=1` 后，测试向本应用定向发送设置快捷键，检查渲染层收到命令。原生文件面板测试检查真实打开、取消和空结果。macOS 的系统面板在程序调用确认操作时抛出异常。成功选择文件的测试使用固定样本替代系统对话框返回值。真实用户确认选择文件仍需手动验证。

2026-12-22 在 macOS arm64 的打包应用执行 28 项自检，全部通过。键盘测试逐次检查新对话和伙伴页的合成文字、提交结果、焦点和已保存草稿。恢复测试分别中断 Host 与渲染进程，并检查重启后输入框重新获得焦点。Windows 原生测试结果以 Windows 验收记录为准。

工作区自检通过临时目录和本机回环服务器验证项目登记、文本编辑、外部变更、终端中断、网页隔离与释放、移除项目后的文件保留。固定样本提供选择目录的返回值。

[语音自检](voice-test.mjs) 拦截麦克风请求，验证任务与伙伴的语音提示、输入焦点及草稿保存。测试要求麦克风调用次数为零。
