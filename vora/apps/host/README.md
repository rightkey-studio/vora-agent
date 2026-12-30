# Vora 桌面 Host 通信

[桌面主进程](../desktop/README.md)通过 [supervisor.mjs](supervisor.mjs) 启动独立 Host。主进程向子进程授予一个私有进程通信通道。页面只能通过 preload 请求[客户端 API](../../packages/client-api/README.md)中的操作。Host 对每次业务请求再次校验名称和参数。

[账号头像](account-avatars.mjs)只在 Host 内保存账号资料中的签名地址。Host 只请求使用默认端口的公网 HTTPS 域名，拒绝重定向。下载上限为 2 MiB，解码上限为 16777216 像素。Host 将 JPEG、PNG、WebP 和 GIF 转成最长边 192 像素的 PNG。读取失败时组件显示姓名首字母。

窗口负责跟踪 DeepSeek 授权。切换设置页或关闭设置保留正在进行的授权。授权完成时，窗口刷新对话输入框的模型列表。DeepSeek 退出或凭据失效后，Host 立即撤销头像标识，并发送 `deepseek.signed-out`。窗口清除账号资料和余额。

```text
window.vora -> main frame check -> supervisor -> child
                                                  |
                             Vora services <--- DSH Profile
                                    |
                             terminal + session
```

1. 子进程校验 [protocol.json](protocol.json)、目标平台、引擎提交及安装文件摘要。读取桌面包内的服务定义与[逐文件校验](runtime-check.mjs)并行，校验通过后才导入引擎。Windows 上未指定 `UV_THREADPOOL_SIZE` 时，Host 让文件系统线程池匹配校验并发数，启动的外部程序保留用户原有环境。Host 使用独占 SQLite 事务持有数据目录。在同一目录中启动另一个 Host 会收到 `home-in-use`。
2. [入口](child.mjs)检查预装插件状态。主进程收到匹配的启动标识和协议版本后发布就绪事件。每次重新启动产生新的实例标识。
3. [业务服务](service.mjs)使用伙伴服务、DSH 控制器和经认证的回环请求。认证信息只存在于 Host 子进程。进程间错误只传递公开错误码。终端要求当前任务和工作区同时匹配。[文件授权](../../packages/runtime-adapter/README.md)归桌面窗口管理。
4. [持久化模块](state.mjs)把草稿版本和发送请求摘要写入 `vora-client-v1.sqlite`。每次发送先登记会话与请求 ID。重复 ID 的内容须一致。结果未知时调用 `partners/status` 读取原消息或队列；仍在途中的发送先等它结束再回答，所以返回 `unknown` 就表示这条消息没有进入对话。恢复连接后重新读取快照。客户端禁止自动重发。
5. 业务服务就绪、接受第一个请求之前，恢复群聊里没做完的事。群聊先于各引擎关闭。
6. 关闭期间拒绝新请求。子进程取消待完成的操作，关闭终端和状态库，然后关闭 Profile。异常断开时，主进程最多自动重启三次；稳定运行一段时间后，次数重新计算。明确的版本错误或文件校验失败会终止启动。

[语音模块](voice/index.mjs)用用户的 MOSS 密钥请求转写、音色和通话凭据，密钥存在 DSH 凭据库的 `VORA_MOSS_API_KEY`，不下发给页面。通话设置存在 Host 目录的 `voice-call.json`，每通电话的记录存在 `voice-calls/`，留最近 30 通。语音输入默认在本机识别：[model.mjs](voice/model.mjs) 下载并校验模型，存在 Host 目录的 `speech/`；[dictation.mjs](voice/dictation.mjs) 把声音交给 [`packages/speech`](../../packages/speech/README.md) 的识别进程。同时只有一通电话；交给伙伴的事与请求分开运行，不受请求期限限制。规则见[语音](../../docs/voice/README.md)。

## 验证

在项目根目录把 RUNTIME 替换为[独立 Host](../../independent/README.md)的绝对路径。测试使用临时目录、固定响应模型和模拟账号。终端测试在本机新建临时工作区，执行输出固定文本的命令。

```sh
node --test vora/apps/host/protocol.test.mjs
node vora/apps/host/service-smoke.mjs RUNTIME
node vora/apps/host/integration.mjs RUNTIME
```

首次读取导航偏好时，Host 从当前独立数据目录的 `plugins/assistant/navigation.json` 读取版本 2 或 3。Host 把结果存入 `vora-client-v1.sqlite`，保留原文件。标识冲突、格式错误和未知版本会中止导入。旧版用户目录的复制与切换由迁移计划 M6 管理。

[工具服务](tools.mjs)根据当前会话读取 MCP 工具。它用助手消息序号查找底层事件，再由 messageFeedback 保存评价。Codex 评价只保存在独立客户端数据库。写入请求携带已读版本。相同评价的重复提交返回现值。[自动化服务](automation/README.md)管理执行记录、调度与工作流。验证步骤见[独立运行时](../../independent/README.md)。

## 产品服务

[客户端操作清单](../../packages/client-api/index.mjs)限制可用方法和参数。Host 进程内直接调用 Vora 自带 App（`packages/app-content`、`packages/app-win-aigc`）及同进程服务（`voraAccount`、`voraHub`、`assistantContext`、`callContext`），不经过回环 HTTP。媒体读取使用[受限媒体接口](content/README.md)，内容运营和[本地生成](win-aigc/index.mjs)共用 [media.mjs](media.mjs) 的分块流。桌面主进程里的[画布云端数据](../desktop/canvas/README.md)也用这条流读取图片和视频。插件安装由[桌面确认](../desktop/plugin-install.mjs)绑定目录和摘要。

[模型与预设](preferences.mjs)保留设置修订号。新增供应商限制为 HTTPS，密钥名称由 Host 生成。用户选为默认模型的供应商，移除前须先选择其他默认模型。默认模型由[伙伴设置](../../packages/partners/core/engine/settings.js)决定，规则见[默认模型](../../docs/features/assistant.md#默认模型)。账号头像下载失败时，原因写进 Host 日志，不含地址。默认预设用于后续新建任务。已打开的任务保留已有选择。

[执行设置](execution/index.mjs)使用各自的修订号。权限默认值在新原生会话生效。已有伙伴和任务保留独立审批。并发限制在下次派发时生效。深度与容量在后续委派时生效。子 Agent 的模型范围由新会话读取。网页、日志和命令配置在下一次相应操作生效。
