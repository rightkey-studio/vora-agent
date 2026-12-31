# 归档

已经删除或被替换的功能的说明，只作查历史用，不是现在的行为，也不再更新。文中指向 `packages/dsh-*` 和 `apps/eva-android` 的链接已经失效，代码用 `git log -- vora/<目录>` 找。

| 内容 | 文档 | 现在 |
| --- | --- | --- |
| 旧语音插件 `dsh-call` | [架构与配置](dsh-call.md)、[能力边界](dsh-call-capabilities.md)、[本地线路](dsh-call-local-plan.md)、[MOSS-Live 方案](dsh-call-moss-plan.md)与[交接](dsh-call-moss-handoff.md)、[角色与窗口](dsh-call-visual.md)、[交互预览](voice-ui-demo.md) | [语音](../voice/README.md)、[语音消息](../voice-message/README.md)、[桌面伙伴](../desktop-companion/README.md) |
| 旧远程插件 `dsh-remote` | [Web 契约](dsh-remote.md)、[官方中转与认证](remote-relay-plan.md)、[移动认证](remote-mobile-protocol.md)、[AI Passport](ai-passport-remote.md) | [手机连接](../../apps/desktop/remote/README.md) |
| 旧 Android 应用 `apps/eva-android` | [方案](eva-mobile-plan.md)、[任务与验收](eva-mobile-delivery-plan.md)、[本地语音与角色](eva-mobile-local.md) | 私有仓库 `vora-mobile` |
| 插件管理 `dsh-hub` | [Hub](hub.md) | [插件管理](../../apps/client/plugins/README.md) |
| 资讯 `dsh-news` | [资讯热点](news.md) | 不再提供 |
| 健身饮食 `dsh-health` | [研发方案](health-plan.md) | 不再提供 |
| 家庭控制 `dsh-home` | 没有单独的文档，说明随代码删除 | 不再提供 |
| 任务看板 | [方案](task-board/README.md)、[接口约定](task-board-api.md) | 不再提供，原因见[群聊派活重做方案](../group-rework/README.md#一砍掉任务看板已定) |
| 更早的任务看板 `dsh-workbench` | [留下了什么](workbench.md) | 不再提供 |
| 切换到伙伴系统、换外壳 | [切换与回退](partners-switch.md)、[外壳与登录交接](vora-agent-shell-handoff.md) | 已完成 |

用户电脑上由这些功能写下的数据原样保留在[数据目录](../../packages/data-home/README.md)里，应用不打开、不修改、不删除。
