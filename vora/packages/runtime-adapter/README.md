# 文件和终端适配

每个桌面窗口持有一个 [createWorkspace](index.mjs) 实例。主进程仅对系统选择器和可信拖放返回的路径调用 grantDirectory 和 grantFile。页面持有的 projectId、fileId 只在该窗口有效。关闭窗口时调用 close，释放授权并中断传输。

```text
grantFile      -> fileId    -> files/read | media
grantDirectory -> projectId -> files/list
projectId + fileId + name   -> files/upload
projectId + name            -> files/download -> fileId
```

文件服务限制到项目根目录中的普通文件。上传使用流式复制，完成后通过硬链接发布新文件。目标卷需要支持硬链接。重名、链接或非法文件名会使操作失败。下载返回文件授权。files/read 每次最多读取 1 MiB。media 支持单个字节范围、后缀和完整请求。范围无效时返回 416。

Host 通过 [createTerminalService](terminal.mjs) 调用 DSH terminalController.openForAgent。ownerFor 逐次核对任务、工作区和 Agent。终端使用该会话的沙箱策略。terminal/read 返回最新屏幕，最多 500 行和 256 KiB。传入 after 可等待 revision 更新。取消等待保留终端。terminal/close 和服务关闭负责释放终端。

在仓库根目录运行 `node --test vora/packages/runtime-adapter/index.test.mjs`。测试使用临时目录、真实文件和模拟终端句柄。真实终端与 Windows 文件系统需要分别验收。
