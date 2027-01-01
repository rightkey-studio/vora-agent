# Vora Agent 独立客户端架构

应用由哪几个进程组成、各管什么、怎么通信。职责和数据归属见[系统架构](system-architecture.md)，引擎怎么接见 [DSH 技术架构](../development/architecture.md)。

## 进程

```text
桌面主进程（Electron）  apps/desktop
  |-- 界面（渲染进程）   apps/client      只能用 preload 给的 window.vora
  |-- 桌面伙伴的窗口
  |
  | 私有的进程通信通道
  |
本地服务（Host 子进程）  apps/host
  |-- 账号、伙伴、内容运营、本地生成……   packages/*
  |-- 引擎适配                            packages/runtime-adapter
        |-- DSH（同一进程）
        |-- Codex、OpenCode、Antigravity、Pi（用户本机的程序，各自的子进程）
```

- **桌面主进程**管窗口、系统授权、文件选择、更新，以及启动和关闭 Host。
- **界面**只负责显示和操作。页面不能直接访问网络地址、文件系统和原始进程通信，能做的事都登记在 [packages/client-api](../../../packages/client-api/README.md)。
- **Host** 保存数据、校验请求、运行伙伴。密钥只在这里。
- 一个数据目录同时只能有一个 Host。开第二个会收到 `home-in-use`。

## 一次请求

```text
界面 -> preload -> 主进程核对来源窗口 -> Host 校验名称和参数 -> 对应的模块
```

1. **两头都校验**。主进程和 Host 各自拒绝未登记的操作、多余的字段和不合格的参数。
2. **写入可以重发**。发消息带 `clientId`，重复的只算一次。结果不明时先查原来那条的状态，不自动重发，避免重复执行或重复扣费。
3. **变化用事件推**。事件带序号，界面发现缺了就重新读一份完整的。
4. **错误只传代码**。原始异常只写进 Host 的日志。

细节见 [Host](../../../apps/host/README.md) 和[桌面外壳](../../../apps/desktop/README.md)。

## 启动、断开和退出

- **启动**：先显示窗口外壳，Host 同时校验运行时文件再载入引擎。扩展或引擎有问题时写明是哪一个。
- **断开**：Host 意外退出时，主进程最多自动重启三次。界面保留草稿，恢复后重新读取。版本不符或文件校验失败时不重试。
- **退出和更新**：停止接收新请求，等保存完成再关。有任务在跑时不重启安装更新。关窗口不等于退出，任务继续。

## 客户端设计系统

界面组件统一来自 `packages/ui`、`packages/icons` 和 `packages/design-tokens`，规则见 [DESIGN.md](../../../DESIGN.md)。

- 菜单、弹窗和提示的定位、焦点和键盘操作由共用组件负责，页面不自己实现。
- 整个应用只有一份 React 和一个主题来源，字号、字体和减少动态效果对所有浮层一起生效。
- 不使用 DSH 官方界面的包、插槽和样式变量。

页面用稳定的 `id` 登记到[页面注册表](../../../packages/plugin-sdk/README.md)。导航顺序、是否显示和当前打开哪一页分开保存。切换页面保留草稿、选择和滚动位置，后台任务由 Host 继续。

## 版本和数据

| 记录 | 管什么 |
| --- | --- |
| [release.json](../../../release.json) | 产品版本、最低可用版本、用的哪一版引擎 |
| [runtime-lock.json](../../../independent/runtime-lock.json) | 引擎的提交、依赖、预设、原生模块和能读写的数据格式 |
| 各数据库自己的版本号 | 伙伴、内容运营、本地生成等各自升级 |

- 每次更新都换整个应用，机制见[更新机制](../development/independent-client-updates.md)。
- 升级引擎要先确认旧会话有完整的转换路径，缺一段就不升，见[跟进上游](../../upstream-sync.md)。
- 界面不直接使用 DSH 的事件结构，由 `packages/runtime-adapter` 转换后再交出来，换引擎时页面不用改。

安装包怎么构建和检查见 [independent](../../../independent/README.md)。
