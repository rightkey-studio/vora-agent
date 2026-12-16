# Vora 任务窗口

M2 的本地入口为 [index.html](index.html)。[桌面主进程](../desktop/README.md)提供资源和受限通信。任务页通过 `window.vora` 创建任务、订阅消息变化、发送、审批、停止和查询发送结果。

页面保存当前会话 ID、最近一次发送 ID 和未同步草稿。Host 保存带版本的草稿和已接收的消息。连接恢复时页面重新读取快照。发送结果未知时保留请求 ID，并允许用户查询状态。任务页与[桌面自检](../desktop/self-test.mjs)一起验证。
