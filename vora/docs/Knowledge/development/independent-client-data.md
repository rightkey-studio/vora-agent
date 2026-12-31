# 独立客户端的数据基线

[迁移计划 M0](independent-client-migration.md) 以 0.1.7 为生产基准。本页记录迁移分支源码、离线样本和后续验收要求。实际发行包仍需在 macOS 和 Windows 的隔离系统账户内复核。

## 安装身份与系统权限

| 对象 | 现有依据 | 迁移责任与验收 |
| --- | --- | --- |
| 应用身份 | [品牌常量](../../../../apps/desktop/src/product-brand.ts)和[打包环境](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/scripts/desktop-package-environment.mjs)指定 `studio.rightkey.vora-agent`、`Vora Agent`、包名 `vora-agent` | Desktop 保留应用 ID、产品名、签名身份和更新缓存名称。M6 核对两个平台的安装记录、实际数据路径、单实例和覆盖升级 |
| 外部 URL | [安装器](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/scripts/electron-builder-config.mjs)声明 `vora-agent`。[主进程](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/src/main.ts)还注册 `dsh`，只处理 `dsh://open` 及尾斜线形式 | M2 明确旧链接兼容策略。建议产品注册 `vora-agent://open`，保留处理已送达的旧打开请求。禁止自动抢占其他应用的协议。M6 检查冷启动、已有窗口、共存、卸载和无效参数 |
| 内部页面 | 主进程使用 `dsh-app://app` 及 `dsh-app://shell`。页面源参与请求校验及浏览器数据隔离 | Desktop 通过可信旧源读取允许迁移的设置。新源独立校验 IPC、网络来源和导航。禁止向远程页面暴露迁移入口 |
| 系统授权 | [麦克风权限](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/src/microphone-permissions.ts)、系统目录选择、电脑操作辅助程序各有权限范围 | Desktop 按功能验证授权、拒绝、撤销和重启。macOS 核对签名、辅助功能、录屏和麦克风。Windows 核对用户身份、目录访问和隐私设置。禁止将旧授权标记用作系统授权 |
| 引擎密钥 | [本地凭据提供方](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/credentials/credentials-local/src/index.ts)依次读取 `$DSH_HOME/.credentials.yaml`、继承环境、启动目录的 `.env`、`$DSH_HOME/.env` | Host 保留引用、优先级与文件权限。启动目录变化需报告引用失效。禁止收集环境变量值、将凭据展开到设置或发给页面 |
| 系统密钥与账户 | [账户记录](../../../packages/dsh-vora/dsh/session.js)由 Host 管理。上述引擎提供方采用文件存储。发行签名的钥匙串与 DPAPI 由发行流程管理 | M6 使用测试身份验证同一系统账户能读取原有加密浏览器数据。拒绝钥匙串访问、解密失败或更换系统账户时保留原文件，要求重新授权。禁止导出系统密钥、复制签名凭据或记录令牌 |

## 目录和配置映射

`H` 表示 [Desktop 配置的 DSH_HOME](../../../../apps/desktop/src/product-environment.ts)，默认 `~/.vora-agent`。`P` 表示[插件根目录](../../../packages/dsh-vora/dsh/paths.js)，由绝对路径 `DSH_PLUGINS_HOME` 指定，默认 `~/.dsh-plugins`。`U` 表示 Electron 的 `app.getPath('userData')`。迁移程序分别解析各个目录，记录覆盖来源、真实路径和所属系统账户。测试必须同时隔离三个目录和系统账户。

```text
U --> Desktop settings, keybindings, browser storage
H --> Profile --> plugins, patches, credentials references
  --> sessions, attachments, storages, credentials
P --> Vora plugin stores --> workspace / Downloads references
OS --> permissions, browser encryption, WebKit stores
```

| 原始位置 | 新版所有者与恢复规则 |
| --- | --- |
| `U/desktop/settings.json`、`U/keybindings.json`、`U/desktop/locale-cache`、`U/background-close-confirmed` | Desktop 分字段读取更新渠道、弹窗选项、快捷键和关闭提示。重新生成语言缓存。保留未知字段。快捷键冲突列出原命令、平台和目标命令，等待用户处理 |
| `U/plugin-operations`、`H/vora-updates` | Desktop 核对进行中的插件操作和更新版本。未完成操作先由对应版本恢复。禁止将暂存包当作已安装插件 |
| `H/profiles/desktop`、`H/profiles/<name>` | Host 读取[有序插件清单与补丁](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/boot/app-boot/src/profile.ts)。保存 `package.json`、`cordis.patch.yml`、`compatibility.json`、包管理器配置、锁文件和依赖来源。逐项区分预装、用户扩展、用户修改和外部链接 |
| `H/settings.yaml`、用户补丁与启动时的 `--patch` | Host 识别[历史设置迁移](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/settings/settings/src/index.ts)。按插件条目 ID 和字段映射。保留原始补丁、顺序、禁用状态与作用域。记录启动参数来源。禁止将临时参数写回永久配置 |
| `H/sessions`、`H/attachments/v1`、`H/storages`、`H/.anonymous-user-id` | Host 保持[会话和存储目录](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/bundle/base/cordis.patch.yml)及[附件引用](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/attachment/attachment-local/src/index.ts)。恢复时核对会话、工作区、附件和任务关联。只重建明确可再生的缓存 |
| `P/config.json`、`P/vora/` | 各插件只更新自己的配置字段。账户模块保留 `session.json`、`device.json`、`guest.json`、`login-methods.json`。按提供方和格式验证登录。失效记录交给账户模块处理 |
| `P/assistant/`、`P/workbench/workbench.sqlite`、`P/news/news.sqlite` | 伙伴模块保留导航、工作目录与原会话关联。[资讯](../../../packages/dsh-news/dsh/store.js)检查 SQLite 应用 ID、版本和外键，保留文章来源及阅读状态。旧任务看板的 `workbench.sqlite` 不打开，原样复制 |
| `P/content/`、`~/Downloads` | 内容模块保留平台子目录、[解析记录和媒体](../../../packages/dsh-content/resolver/cmd/content-parse/store.go)及[下载台账](../../../packages/dsh-content/dsh/parse-service.js)。下载路径仅指向授权下载目录。移动或缺失时提示重新定位。旧 `P/inspiration` 和新目录同时存在时按[原规则](../../../packages/dsh-content/dsh/config.js)停止迁移 |
| `P/hub/updates.json`、`P/theme/wallpapers`、`P/dsh-call/` 及其他扩展目录 | 更新模块核验版本。主题模块核对壁纸文件。保留通话、技能和其他扩展数据，按实际安装清单归属。未知目录原样备份并记录 |

迁移程序对自定义 Profile 采用静态清点。记录插件版本、清单顺序、补丁引用、外部路径与解析结果。禁止在清点时执行配置表达式或安装脚本。新 Host 单独创建受管 Profile。其他 Profile 保留原名和内容。用户扩展通过运行时兼容检查后才能启用。依赖官方页面、缺少原生模块、存在同名版本冲突或引用失效时，明确列出受影响的功能并暂停对应 Profile 的切换。

## 浏览器存储分区与偏好

| 来源 | 恢复规则 |
| --- | --- |
| Electron 默认分区中的应用页面 | 按旧源、键名和版本读取。保留工作区及会话后缀。仅迁移已识别字段。禁止整目录导入 Chromium 数据库 |
| [侧栏浏览器](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/src/browser-guests.ts) | 每个工作区使用临时 `dsh-sidebar-browser-<UUID>` 分区。恢复页面列表时重新建立隔离分区。禁止将临时 Cookie 写入持久分区 |
| [平台窗口](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/src/platform-view.ts) | 匿名窗口使用临时分区。已识别账户按来源和用户 ID 的 JSON 数组计算 SHA-256，使用 `persist:dsh-platform-<摘要>`。沿用窗口启动时的认证清理程序。跨账户切换验证隔离 |
| [内容连接窗口](../../../packages/dsh-content/dsh/social-browser.js) | macOS 按平台使用 `~/Library/WebKit/<binary>/WebsiteDataStore/<id>`。单独隔离系统账户。验证旧连接、重新登录和退出清理。Windows 需单独确认连接方式和支持范围 |
| [工作区偏好](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/client/ui-workspace/src/client/stores.ts)与输入 | 将 `dsh.workspace.view.v5`、`dsh.sessions.current`、`dsh.user-questions.drafts.v1` 映射到导航、当前会话和问题草稿。先校验目标对象归属。无法关联的草稿保留待恢复 |
| 侧栏与自动化 | 将 `dsh.sidebar-right.v1`、`dsh.sidebar-browser.v1`、`dsh.sidebar-files.workspace-search.v1` 映射到面板、浏览器和文件搜索。将 `dsh.schedule.recent-time-zones.v1`、`dsh.schedule.task-tab.v1.*` 映射到时区与任务页签。禁止因此重复注册任务 |
| 工具与扩展 | 轨迹时长和折行读取 `dsh.trajectory.duration`、`dsh.trajectory.jsonStringWrapping`。读取 `dsh.open-in-app.choice`、`dsh.plugin-manager.install-registry` 前检查应用及来源。Web 的 `dsh.keybindings.v1` 保留在原站点。桌面使用文件快捷键 |
| 产品页面 | 迁移 `dsh-vora.home-suggestions.hidden`、`vora-agent.update-card.dismissed`、`dsh-workbench:view`、`dsh-skill-map:prefs`。核对版本与空间 ID。单独验证 `dsh-vora.consent` 和 `dsh-assistant.confirm-skip:*` 的适用范围。范围变化时重新确认 |
| 资讯和通话 | [资讯](../../../packages/dsh-news/client/lib/local-state.ts)的收藏和已读使用 Host 记录。检查 `dsh-news-theme`、`dsh-news-changelog-seen-version` 和反馈草稿。会话缓存随页面重建。按[通话设置导入规则](../../../packages/dsh-call/dsh/presentation-remote.js)检查 `eva-immersive-view-v1`、`dsh-call-position`、`dsh-call-character-scale` |

## 冲突处理与恢复验收

```text
停止写入 --> 清点与备份 --> 副本转换 --> 校验和试运行 --> 切换
                   |              |              |
                   +--------------+--------------+--> 失败或取消时保留原目录
```

1. Desktop 停止两个版本的 Host、插件子进程和页面写入。获取独占锁。检查剩余空间、链接、目录重叠、权限和待完成的更新。遇到未确认归属时停止。
2. 迁移程序创建受限备份。保留原权限、文件摘要和对象关系。关闭 SQLite 后备份数据库及剩余日志文件。单独登记工作区、下载目录及外部插件。禁止递归复制未授权路径。
3. 在副本上按来源版本转换。相同值可复用。目标已有不同值时保留双方并报告冲突。禁止根据时间戳直接覆盖。损坏、格式过新、缺少关联或权限不足时停止切换。
4. 校验摘要、数据库完整性、对象数量、引用和继续操作。逐个记录各目录的切换状态。验证每个切换步骤都能在取消或中断后恢复。完成后才允许新版写入。
5. 失败时关闭新版并按记录恢复整组目录。已有新版写入时先保存增量。旧版仅打开匹配的备份。禁止用旧版读取已升级的数据格式。

## M0 离线样本

在仓库根目录执行 `node vora/scripts/independent-client/data-baseline.mjs`。[校验脚本](../../../scripts/independent-client/data-baseline.mjs)将主目录、插件根目录和下载目录放入临时目录。Node 权限限制测试子进程的写入。脚本关闭存储后复制数据，将原目录移开，再从备份恢复。每次输出每个文件的完整 SHA-256。数据库 ID 和下载绝对路径随运行变化，按同一次运行的备份核验。

| 样本 | 恢复操作和验收证据 |
| --- | --- |
| 空白、访客和模拟登录各 1 份 | 空白目录为空，访客标记可读取，访客可登录并重新打开。模拟账号为 `mock-local`。公开视图不含凭据。访客文件 SHA-256 为 `31d3e8b8ec22df0d60a958fe0cd41f617a5c6540a1addf02d36f18ffb1185c03` |
| 资讯来源 18 个、文章 1 篇 | 核对文章内容及来源关联，检查外键和来源数量 |
| 解析记录、媒体文件、下载文件各 1 份 | 通过记录 ID 和资源 URL 关联文件。恢复后核对下载台账及显示路径。拒绝越界路径，识别被修改的台账。原媒体及下载副本 SHA-256 均为 `431ced6916a2a21a156e38701afe55bbd7f88969fbbfc56d7fe099d47f265460` |

2026-12-17 在 macOS 使用 Node 26.0.0 通过源码级校验。Node 权限模式禁止 `fsyncSync`，测试子进程模拟该调用。解析服务使用离线日志和媒体响应。系统文件管理器使用替代回调。断电恢复、真实授权、Go 解析进程、旧版安装包及 Windows 仍需独立验收。
