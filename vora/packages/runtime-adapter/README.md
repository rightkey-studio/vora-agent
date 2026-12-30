# 文件和终端适配

每个桌面窗口持有一个 [createWorkspace](index.mjs) 实例。主进程对系统选择器、可信拖放和已登记项目内通过检查的路径调用 grantDirectory 和 grantFile。页面持有的 projectId、fileId 只在该窗口有效。关闭窗口时调用 close，释放授权并中断传输。

```text
grantFile      -> fileId    -> files/read | media
grantDirectory -> projectId -> files/list
projectId + fileId + name   -> files/upload
projectId + name            -> files/download -> fileId
```

files/* 服务处理授权目录根层的普通文件。上传使用流式复制，完成后通过硬链接发布新文件。目标卷需要支持硬链接。重名、链接或非法文件名会使操作失败。下载返回文件授权。files/read 每次最多读取 1 MiB。media 支持单个字节范围、后缀和完整请求。范围无效时返回 416。

媒体响应由 [toWebStream](../client-api/web-stream.mjs) 从 Node 流转换：按需读取，取消响应即销毁来源。页面随时可能放弃读取，因此媒体流不使用 `Readable.toWeb`。

用户在工作区手动打开的标签使用[桌面终端](../../apps/desktop/README.md#工作区终端)。Host 通过 [createTerminalService](terminal.mjs) 调用 DSH terminalController.openForAgent。ownerFor 逐次核对任务、工作区和 Agent。POSIX 终端沿用该会话的沙箱策略；Windows 交互终端以 `danger-full-access` 启动以避开上游 `dsh-v0.2.2-rc.5` 的 `sandbox-windows-acl` 继承 `IGNORE_CTRL_C` 导致 ConPTY Ctrl-C 失效的问题（Agent 工具调用仍受沙箱约束）。terminal/read 返回最新屏幕，最多 500 行和 256 KiB。传入 after 可等待 revision 更新。取消等待保留终端。terminal/close 和服务关闭负责释放终端。

## 项目文件与终端

[项目文件服务](project-files.mjs) 使用当前窗口的授权。桌面进程逐次查询 Host 中的项目路径。页面只能提交工作区标识和以斜线分隔的相对路径。服务逐层校验目录，拒绝符号链接、硬链接、路径穿越、常见密钥文件和凭据目录。

| 操作 | 行为 |
| --- | --- |
| `project-files/tree`、`project-files/watch` | 列出指定目录，等待一次变更通知。原生监控不可用时定期刷新。 |
| `project-files/preview`、`project-files/save` | 预览授权媒体或最多 1 MiB 的 UTF-8 文本。保存前核对旧版本、项目授权与写入权限。通过同目录临时文件和重命名发布。 |
| `project-files/grant`、`project-files/release` | 创建或释放单个项目文件的窗口授权。移除项目会撤销关联授权。 |
| `project-files/open`、`project-files/reveal` | 请求系统应用打开允许的媒体与文档，或在文件管理器中定位文件。仅 `reveal` 接受空路径来定位已登记的项目根目录。 |

## 回答里的文件

[回答文件服务](reply-files.mjs) 打开回答提到的文件，包括项目以外的。页面提交对话、消息和回答里的原文地址，每次操作都由 Host 的 [reply-files.mjs](../../apps/host/reply-files.mjs) 重新核对这条消息确实写了这个地址，再给出路径。路径只到桌面进程，页面不能请求 `reply-files/locate`，也不能请求给手机缩小图片的 `reply-files/shrink`。常见密钥文件和凭据目录仍被拒绝。

| 操作 | 行为 |
| --- | --- |
| `reply-files/look` | 返回文件名、种类、行号和所在项目。图片、视频和音频同时返回窗口授权。文件不存在、受保护都是正常结果，不报错。 |
| `reply-files/read` | 读取最多 1 MiB 的 UTF-8 文本，只读。项目里的文件改用 `project-files/*` 编辑。 |
| `reply-files/open`、`reply-files/reveal`、`reply-files/save` | 用系统应用打开媒体与文档，在文件管理器中显示，另存到用户选择的位置。 |

回答完成时，Host 把其中项目以外的图片和视频复制一份，随对话附件保存，单个上限 200 MB。原文件被系统清理后仍能查看。

DSH 工具返回的图片只是附件引用。[dsh-engine.mjs](dsh-engine.mjs) 用 `attachments.imageHostPath` 换成本机路径，由 Conductor 存进对话附件；`read_image` 和 `office_render` 是模型在看已有文件，不存。

[项目服务](projects.mjs) 通过 workspaceRegistry 创建和移除登记。Git 操作仅作用于已登记的仓库根目录。它复用运行时预装的自研分支操作。移除项目时，服务关闭对应终端并拒绝正在启动的终端。

`terminal/resize` 通过 DSH 的公开 attach 方法发送单条尺寸调整命令。收到提供方确认后，适配器释放临时输入通道并保留终端进程。

在仓库根目录运行 `node --test vora/packages/runtime-adapter/*.test.mjs`。使用 `node vora/packages/runtime-adapter/project-smoke.mjs <runtime>` 验证两个实际项目、Git 分支、终端运行和中断、移除与恢复。脚本使用临时目录，要求本机有 Git 和对应平台的完整独立运行时。
