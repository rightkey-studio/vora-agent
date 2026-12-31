# 官方资料索引

## 已核验的运行环境

2026-10-18 本机核验：

| 入口 | DSH / Node | Profile | 安装包来源 |
|---|---|---|---|
| 原 Web Host | `0.1.5-rc.2` / `26.9.0` | `~/.dsh/profiles/web` | `/opt/homebrew/bin/dsh` 的 realpath 指向固定 RC.2 安装 |
| 官方 Desktop | `0.2.1-rc.3` / `24.21.0` | `~/.dsh/profiles/desktop` | 应用 `Contents/Resources/app.asar/dsh`，由 Electron `44.7.0` Node mode 执行 |

版本表是核验快照，不代表后续启动必然沿用这些版本。先确认实际进程入口、应用版本、Profile 和运行时描述符；PATH 中的 `dsh --version` 只能说明该 CLI 的版本。下列本地文件与目标安装同版时，比网络上的滚动文档更适合解释当前行为。

| 主题 | 官方资料 | 用途 |
|---|---|---|
| Profile 与 bundle 层 | `@deepseek-ai/dsh/README.zh.md`、`dsh-app-boot/README.zh.md` | bundle 顺序、patch 优先级、Profile 解析 |
| 官方桌面端 | [固定版本 Desktop 文档](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/apps/desktop/README.md) | 独立 Desktop Profile、内置 CLI、签名运行时、客户端转发与原生权限 |
| 插件版本检查 | [固定版本 App boot](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/boot/app-boot/README.zh.md)、[Plugin Manager](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/boot/plugin-manager/README.zh.md) | `engines.dsh` 优先裁决、DSH peer 范围、安装/启动检查与精确版本豁免 |
| 浏览器模块 | `dsh-client-modules/README.zh.md` | `window.__ModuleLoader__`、lazy CJS、external 图 |
| 动态客户端插件 | `dsh-cordis-client-runner/README.zh.md` | `inject` 白名单、slot shadow priority、fiber 清理 |
| 应用布局与全尺寸界面 | `dsh-client-ui-layout/README.zh.md`、`lib/types/client/index.d.ts`、`dsh-client-ui-conversation/lib/types/client/contract/slots.d.ts` | `conversation` single 中心栏、session-scope `conversation.view` 与全尺寸界面接入边界 |
| 对话槽位类型 | `dsh-client-ui-conversation/lib/types/client/contract/slots.d.ts` | slot 名称、props 和 single/list 形态 |
| 官方附件 UI | `dsh-client-ui-attachment/README.zh.md` 与 `lib/client.js` | 64px rail、历史图片、灯箱、slot 注册方式 |
| 持久附件 | `dsh-attachment/README.zh.md` 与 `lib/types` | `saveImages`、准入、`ImageAttachmentRef` |
| 会话与 surface | `dsh-session/README.zh.md` 与 `lib/types` | append-only transcript、`surfaceOp`、`deriveMessages()` |
| Agent 扩展点 | `dsh-agent/README.zh.md` 与 `lib/types` | `agent/pre-step`、inbox、消息注入 |
| 命令注册与生命周期 | `dsh-commands/README.zh.md` 与 `lib/types` | Agent 作用域命令、无输入 descriptor、`command/run` / `command/done` |
| Slash 菜单适配 | `dsh-client-ui-commands/lib/client.js` | 无参数 Host 命令选中即消费 token 并 detached execute |
| 命令行渲染槽 | `dsh-client-ui-conversation/lib/types/client/contract/slots.d.ts` | keyed `conversation.chat.commandview` 与持久命令节点 |

Web 依赖的真源由实际 CLI/Profile 链接解析；不能继续假设旧的 Homebrew 全局目录是正在运行的 Host。Desktop 官方包位于应用内的 `Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/<package>`；ASAR 是 Electron 的虚拟文件目录，普通系统 Node/文件工具未必能直接访问。

## 核验方法

```sh
dsh --version
dsh --profile web --dump-config
readlink /opt/homebrew/bin/dsh
```

`dsh --profile web --dump-config` 用于确认最终组合树，不要把自动生成的 `~/.dsh/profiles/web/cordis.yml` 当作编辑入口。Profile 的 `cordis.patch.yml` 和 bundle 层才是源配置。

Desktop `0.2.1-rc.3` 与 CLI 共享 `$DSH_HOME` 下支持的产品数据，但安装包、启停、锁文件和 `node_modules` 分开。使用应用内的 `Contents/Resources/runtime/cli/bin/dsh plugin --profile desktop ...` 管理桌面插件；普通 Host 启动参数（如 `--profile desktop --dump-config`）会被 CLI 拒绝并交由 Electron 应用独占管理。命令行管理前先完整退出 Desktop，完成后再启动。npm 安装的旧 CLI 不负责修改 Desktop Profile。`dsh.client.platform: web` 在 Desktop 中仍有效，不应改成 `desktop`。诊断规则见 [KB-109](knowledge-base.md#kb-109desktop-迁移需分别处理-profile公共契约和历史校验)。

## 版本升级审计

升级 DSH 后依次核验：

1. `package.json` 中 `dsh.bundle`、`dsh.client` 与 Profile manifest 是否仍同形。
2. 客户端模块是否仍为 lazy CJS，external 提供者和 slot 契约是否变化。
3. single slot 的 priority 规则与官方注册优先级是否变化。
4. `Session.append()`、`surfaceOp`、`sourceEventSeqs` 和 transcript 投影是否变化。
5. `ctx.attachments` 的准入类型、上限、存储和授权读取是否变化。
6. 无 input descriptor 的 Host 命令是否仍由 Slash 菜单选中即执行，`conversation.chat.commandview` 是否仍按命令名 keyed dispatch。
7. 运行本仓库静态检查及浏览器端正常、刷新、禁用、纯文本模型回归。

`0.1.1-rc.2` → `0.1.2-alpha.3` 已核验的契约漂移：

- `pluginInventory.list()` 从同步变为异步 Remote；Loader bundle 条目挂在 `include` 组下，条目 id 带 `include:` 前缀，`moduleName` 仍是 npm 包名（参见 KB-047）。
- `dsh-client-connection` 移除了 `PRIVILEGED_METHODS` 按方法特权表，改为载体级浏览器信任围栏（Host/Sec-Fetch/Origin）加进程令牌换 cookie 的浏览器认证；`/api` RPC 与 index 需要认证，插件自注册路由不在该门内。依赖旧特权表镜像的插件（dsh-remote）改为维护自己的远程拒绝策略。
- `dsh-host-apiproxy` 被移除；会话与工作区的 Host 侧 API 改由 `sessionController`、`workspaceController` 等 TypertRemoteService 直接提供。

## `0.1.5-rc.2` 升级前契约核验

以下结论来自官方 `dsh-v0.1.5-rc.2` 标签源码、隔离安装包和本项目调用点验证。旧历史转换仍被官方迁移器拒绝；经用户选择，本机升级采用归档历史、正常新建 Main 的路径。主环境于 2026-09-23 切换至固定 RC.2；未完成的人工实机验收仍须单独记录，不能由版本或构建结果代替。

候选固定使用 Node `26.9.0`；Node `26.0.0` 的 fetch 与目标依赖在 HTTP/2 响应头处理上不兼容。显式路径、代理环境、封存和回退要求见 [RC.2 发布与恢复流程](upgrade-rc2.md)。

- Session 历史读取改用 `snapshotEvents()` 等接口，不能继续访问 `session.events`；`sessionController.inspect()` 返回的快照仍有 `events`，两种对象不能混淆。
- Surface 替换端点为 `startSeq/endSeq`，V3 系统头节点不能被普通用户消息替换；Assistant `/new` 不能只改字段名后继续替换整个 surface。
- V2→V3 会插入系统事件并重排序号；官方只迁移其审计范围内的引用，不会同步迁移插件独立账本中的事件位置。
- 三组本地宿主补丁按旧版与哈希锁定，必须重新检查新版契约及上游等价行为，不能取消版本围栏后强行应用。
- 回归须使用目标版真实 Session/Inbox、隔离的 Profile 和数据副本；旧版宿主或旧形状 mock 通过不能证明新版兼容。详细证据与边界见 [KB-092](knowledge-base.md#kb-092升级宿主须同时迁移会话契约与插件账本)。

源码入口：[Session](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.1.5-rc.2/packages/core/session/src/index.ts)、[Surface](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.1.5-rc.2/packages/core/session/src/surface.ts)、[V2→V3 迁移](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.1.5-rc.2/packages/session/session-format-v2-to-v3/README.zh.md)。

迁移拒绝须对照固定标签的 [V0 source 校验](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.1.5-rc.2/packages/session/session-format-v0-to-v1/src/payload-validation.ts) 与 [描述符校验](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.1.5-rc.2/packages/session/session-format-v0-to-v1/src/validation.ts)。官方仓库的 [Discussion #6045](https://github.com/deepseek-ai/deepseek-harness/discussions/6045) 记录了相同 v2 子代理拒绝症状；讨论不是已修复或发布的证明。可复用验证结论见 [KB-092](knowledge-base.md#kb-092升级宿主须同时迁移会话契约与插件账本)。

## Home Assistant 空调

- [ClimateEntity](https://developers.home-assistant.io/docs/core/entity/climate/) 与 [Climate actions](https://www.home-assistant.io/integrations/climate/)：能力位、模式和标准服务。
- [Xiaomi Home v0.4.7 climate.py](https://github.com/XiaoMi/ha_xiaomi_home/blob/v0.4.7/custom_components/xiaomi_home/climate.py)：模式开启行为、温度服务忽略模式参数、风速与扫风映射。
- [HA Core 2026.9.1 climate 实现](https://github.com/home-assistant/core/blob/2026.9.1/homeassistant/components/climate/__init__.py)：系统单位下的状态与范围换算、原始温度步长、调温服务的单位转换。集成版本升级后应重新核对（KB-069）。
