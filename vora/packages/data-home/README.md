# 数据目录

用户的数据都放在 `~/.vora-agent/data`。代码里只有 `packages/data-home/index.mjs` 决定这个位置，其他包从它取，不自己拼路径。

| 目录或文件 | 内容 | 谁在用 |
|---|---|---|
| `assistant/` | 伙伴、对话、任务、群聊（`partners.db`），伙伴自己的文件夹和附件 | `packages/partners` |
| `vora/` | 登录信息和设备编号 | `packages/account` |
| `theme/` | 外观设置和上传的壁纸 | `packages/theme` |
| `connectors/` | 连接器 | `apps/host/connectors` |
| `content/` | 内容运营的下载记录 | `packages/app-content` |
| `win-aigc/` | 本地生成的队列、成品和运行环境 | `packages/app-win-aigc` |
| `skill-map/` | 技能地图的标记和扫描缓存 | `packages/app-skill-map` |
| `config.json` | 伙伴规则等设置 | `packages/partners`、`apps/host/hub.mjs` |

`VORA_DATA_HOME` 可以指定另一个绝对路径，测试和开发版用它把数据隔开；写成空值或相对路径会直接报错。

## 从旧位置搬过来

0.1.13 及以前，数据在 `~/.dsh-plugins`，外观设置单独在 `~/.vora-agent/plugins/theme`。桌面应用启动时，在打开任何数据之前由 `packages/migration/data-home.mjs` 搬家：

- 整个目录改名过来，不复制、不改内容。改名要么成功要么没发生，不会只搬一半。
- 搬不动时（文件被占用、不在同一块磁盘），这次照常用旧位置，下次启动再试。
- 旧位置是一个链接时不搬，一直用链接指向的地方。
- 新位置已经有数据时用新位置，旧目录原样留着。
- 用环境变量指定过 `DSH_HOME` 或 `VORA_DATA_HOME` 时不搬。

以前的消息里写着旧位置的文件，点开时会到新位置去找（`movedPath`），消息内容不改。
