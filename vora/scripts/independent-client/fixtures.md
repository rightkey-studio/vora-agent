# M0 伙伴和任务样本

在仓库根目录使用项目支持的 Node.js 版本运行检查。macOS 已使用 Node.js 26.0.0 验证。伙伴 MCP 需要在 `127.0.0.1` 上监听临时端口。脚本通过标准输入和标准输出连接仓库内的 [Codex 模拟服务](../codex-app-server-stub.mjs)。检查无需账户、API 密钥和 Codex 可执行文件。

```sh
node vora/scripts/independent-client/fixtures.mjs
```

脚本在临时目录中设置 HOME、USERPROFILE、CODEX_HOME 和 DSH 数据目录。它使用当前分支的 PartnerRegistry、PartnerConductor 和 CodexEngine 创建合成数据。默认运行结束后清理临时目录。加上 `--keep` 可在成功后保留样本。标准输出的 `root` 指向保留目录。

```text
root/
  original/assistant/    原始数据库、伙伴资料、记忆和附件
  restored/assistant/    继续项目任务后的副本
  project/               两份数据库引用的同一个临时项目目录
  manifest.json          继续任务前的记录和 SHA-256 校验值
```

后续测试可以复制 `original/` 作为隔离环境的 DSH_PLUGINS_HOME。保留 `project/` 的绝对路径。项目文件备份和路径迁移需要单独验证。样本使用运行时生成的标识符和时间，各次运行的校验值仅适用于各自的副本。

| 对象 | 验收内容 |
| --- | --- |
| 长期伙伴 | 1 名伙伴、1 条记忆、1 个主会话、4 条消息、1 张 PNG 图片 |
| 普通对话 | 1 个对话任务、2 条消息 |
| 项目任务 | 1 个项目任务、2 条消息、1 条压缩记录、1 个 Markdown 附件 |
| Codex | 3 个独立线程标识符，副本通过 thread/resume 继续原项目线程 |

脚本关闭数据库，复制插件目录，再移走原目录。它通过旧版业务接口读取副本，比较伙伴资料、会话、消息和附件的校验值。它继续项目任务，重新打开副本并检查新增的提问和答复。最后它重新读取原始数据并检查校验值。

模拟服务只验证 Codex 请求和 Vora 业务记录。真实 Codex 账户的线程内容、模型压缩质量、原生 DSH Session 和客户端交互需要单独验收。Windows 尚未实机验证。[PartnerRegistry.createTask](../../packages/dsh-assistant/core/partners/registry.js) 要求项目路径以 `/` 开头，Windows 盘符路径会触发错误。
