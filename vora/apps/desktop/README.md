# Vora Desktop

Electron 从 `resources/app/apps/desktop/main.mjs` 启动。客户端目录为 `resources/app/apps/client`。主进程读取 `resources/app/icon.png` 和 `resources/runtime`。普通验证模式使用 `~/.vora-agent-independent`。测试模式要求 `VORA_DESKTOP_TEST` 指向空目录的绝对路径。复测可以使用同一个带有测试标记的目录。

```text
Vora Client -> preload.cjs -> bridge.mjs -> supervisor.mjs -> Host
                                     |
                                     +-> runtime-adapter -> file grants
```

应用菜单提供新建对话、设置、缩放、关闭与退出。关闭窗口后，用户可通过托盘和应用菜单恢复窗口。退出时主进程中断请求并等待 Host 关闭。系统安装器负责产品协议注册。桌面进程接受已送达的 `vora-agent://open` 与旧 `dsh://open`。两种链接均允许末尾斜线。

## 页面接口

`window.vora.request(operation, payload, id?)` 返回 Promise。失败时页面读取错误消息中的稳定代码。跨进程传输排除原始异常信息。可选的请求标识供 `desktop/cancel` 使用。业务去重使用业务请求自己的 `clientId`。

| 操作 | 参数 | 返回 |
| --- | --- | --- |
| `desktop/pickDirectory` | `{}` | `{projectId}` 或取消时的 `null` |
| `desktop/pickFiles` | `{}` | `{fileId,name,size}` 数组，取消时为空 |
| `desktop/cancel` | `{id}` | 是否找到待处理请求 |
| `files/*` | [客户端 API](../../packages/client-api/index.mjs)规定的参数 | [窗口授权](../../packages/runtime-adapter/index.mjs)限定的结果 |

`window.vora.subscribe(listener)` 返回取消订阅函数。主进程转发 Host 事件、菜单命令 `desktop.command` 和打开请求 `desktop.link`。原生拖放产生 `desktop.files` 或 `desktop.error`。页面通过 `/media/<fileId>` 读取授权媒体。授权在桌面退出时失效。

## 自检

1. 从仓库根目录运行 `node --test vora/apps/desktop/desktop.test.mjs vora/apps/desktop/native-test.test.mjs`。
2. macOS 在签名前编译测试专用模块。将下方的 `NODE_HEADERS` 指向 Node 的头文件目录，`APP` 指向已打包应用的 `Contents/Resources/app`。Windows 通过独立 Node 进程加载运行时自带的 Koffi。启动脚本须把 Node 可执行文件的绝对路径传入 `VORA_NODE_BINARY`。
3. 使用 `VORA_NATIVE_CI=1 node vora/independent/desktop-test.mjs <安装目录>` 启动隔离验收。Windows 在启动前设置同名环境变量。
4. 检查退出码和脚本输出。应用将已通过的检查与最后阶段写入测试目录中的 `desktop.json`。启动脚本读取报告后清理临时目录。应用自检超时为 90 秒，关闭流程最多额外等待 8 秒。

```sh
clang -fobjc-arc -bundle -undefined dynamic_lookup -framework AppKit -I "$NODE_HEADERS" vora/apps/desktop/native-test.m -o "$APP/apps/desktop/native-test.node"
```

默认自检覆盖页面、主进程、托盘、权限、窗口移动、媒体范围请求与播放、传输取消、窗口隔离、任务发送、审批、停止、Host 崩溃恢复和重复请求。测试以 `vora-agent://open` 参数再次启动同一应用，验证主窗口响应单实例回调。安装器注册、系统协议派发和真实鼠标拖放仍需独立验收。

启用 `VORA_NATIVE_CI=1` 后，测试向本应用定向发送设置快捷键，检查渲染层收到命令。原生文件面板测试检查真实打开、取消和空结果。macOS 的系统面板在程序调用确认操作时抛出异常。成功选择文件的测试使用固定样本替代系统对话框返回值。真实用户确认选择文件仍需手动验证。

2026-12-17 在 macOS arm64 的独立安装副本执行 17 项自检，全部通过。Windows 原生测试结果以 Windows 验收记录为准。
