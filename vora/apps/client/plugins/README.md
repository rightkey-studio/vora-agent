# 插件管理与扩展兼容清单

独立客户端复用 Vora Hub 的分组、卡片、表单、页签文案、上下文预览和动效。插件页和设置页共用 [Hub 表单构建器](../preferences/build.mjs)。应用沿用 [Hub 的配置服务](../../../packages/dsh-hub/dsh/index.js)。Hub 校验字段和版本。密钥字段只返回是否已经设置。

原版插件卡片保留自动保存、字段验证、恢复默认值和冲突提示。DSH 内置页签显示当前引擎组件的实际状态，支持按名称筛选。独立版新增本地安装入口、兼容性提示和卸载确认。启停结果需要重启时，页面显示提示。用户退出并重新打开应用后，插件页重新读取 Host 状态。

## 安装及恢复

1. 打开设置中的插件页，选择“安装本地插件”。选择可信插件的解包目录。
2. 桌面进程请求 Host 读取清单和计算 SHA-256。检查通过后，系统对话框列出目录、包名、版本和摘要。取消会结束本次操作。
3. 确认来源后选择“信任并安装”。本地插件拥有当前用户的文件、网络和命令执行权限。摘要只用于核对内容。用户需要自行确认发布者身份。
4. 客户端重新读取包并核对摘要。Host 将已核对的文件复制到用户 Profile，记录批准清单，再请求引擎加载插件。
5. 卸载前停用插件。如界面提示重启，请退出并重新打开应用。卸载只移除本地插件的代码和批准记录。重新安装兼容版本后可以继续使用原有数据。

```text
系统目录对话框 → Host 静态检查 → 系统信任对话框 → 校验副本
                                                     |
                                                     v
插件页 ← 当前运行状态 ← DSH pluginManager ← 本地批准清单
```

[桌面进程](../../desktop/plugin-install.mjs)独占检查路径和批准调用。[Host](../../host/plugins/index.mjs)通过 `setBundleEnabled` 管理附加层，通过 `setPluginEnabled` 管理预装插件。静态安装流程只复制本地完整包。应用不会运行安装脚本或下载依赖。应用支持同名包卸载后重新安装。直接重复安装会保留原有版本。

[启动校验](../../../independent/extension-policy.mjs)保留固定的引擎和预装层顺序。附加层必须匹配 `<home>/profiles/vora-desktop/package.json` 的 `voraApproved` 记录。启动前会核对每个已批准目录的文件摘要、版本、包名、入口和平台。发现额外包、符号链接或摘要变化时，Host 会停止启动。可从可信备份恢复对应版本的完整包和 Profile 后重试。

即时加载失败时，安装器恢复原清单并移除失败副本。首次启动或重新启用时，Host 标记正在验证的附加层。启动中断后，下一次打开应用会停用这一批尚未完成验证的附加层。已有正常运行记录的插件、预装层和配置继续保留。插件页显示启动中断或激活失败，用户可以重新启用或卸载。

## 兼容范围

当前运行时使用 DSH `0.2.2-rc.5`。本地插件需要声明 `engines.dsh`，范围必须包含当前版本。可选的 Node 版本和平台要求也需要满足。插件使用 `@dsh-plugins/` 作用域、ESM 入口、`./package.json` 导出和 `dsh.meta.id`。每个插件的 `cordis.patch.yml` 只插入自身，入口 ID 等于包名去掉作用域的部分。文件总量限制为 16 MiB，单个文件限制为 4 MiB。

| 类型 | 独立版支持范围 |
| --- | --- |
| 纯 Host 扩展 | 支持自带全部业务代码的本地包。支持兼容 DSH 的同级依赖声明、工具注册和 Hub 声明式配置。 |
| Vora 已适配页面 | 八个预装包的 Host 代码随运行时发布。页面在独立客户端构建时注册。工作台、内容运营、资讯和通话支持启停。Hub、助手、主题和账户组件由应用管理。 |
| 旧版客户端扩展 | 安装前检查客户端导出、页面资源和官方界面依赖。旧版页面需要迁移到 Vora 的客户端注册接口。用户不能通过安装本地包动态加载页面代码。 |

六个非预装源码包均为 `0.1.0`，声明 `engines.dsh >=0.2.1-rc.3`。下表记录清单和文件检查结果。检查过程没有运行这些扩展。数据路径相对于 `DSH_PLUGINS_HOME`。旧版数据保留在原目录，独立测试使用隔离目录。恢复旧功能时，可在原安装中使用原 Profile，或在数据迁移验收后安装相应兼容包。

| 编号与包 | 可用功能与限制 | 数据保留与恢复 |
| --- | --- | --- |
| E01 [dsh-health](../../../packages/dsh-health/) | 包含旧版客户端。训练和饮食页面暂不可用。 | 保留 `health/health.sqlite`。兼容页面需要继续读取原数据库。 |
| E02 [dsh-home](../../../packages/dsh-home/) | 通过纯 Host 静态检查。提供 Home Assistant 工具和 Hub 配置。设备连接与授权需要单独验证。 | 保留 `config.json` 的 home 配置和 `home/` 目录。恢复后检查服务地址及凭据。 |
| E03 [dsh-skill-map](../../../packages/dsh-skill-map/) | 包含旧版客户端。关系图和该扩展的技能安装功能暂不可用。 | 保留 `skill-map/` 和各 Agent 技能目录。恢复后重新扫描。 |
| E04 [dsh-remote](../../../packages/dsh-remote/) | 依赖官方侧栏。手机配对和远程会话暂不可用。 | 保留 `dsh-remote/mobile/` 的身份数据库。恢复后检查配对和撤销状态。 |
| E05 [dsh-agent-desktop](../../../packages/dsh-agent-desktop/) | 依赖旧版插槽和连接服务。macOS 桌面控制扩展暂不可用。 | 保留 `agent-desktop/`。恢复后检查系统权限。 |
| E06 [dsh-win-aigc](../../../packages/dsh-win-aigc/) | 声明了旧版客户端空入口。Windows 本地生成工具和资源设置暂不可用。 | 保留 `win-aigc/`、`config.json` 和已有 `assetsDir`。恢复后检查 NVIDIA、ComfyUI、Tela 和资源目录。 |

## 验证

```sh
node --test vora/apps/client/plugins/plugins.test.mjs
node vora/apps/host/plugins/policy-smoke.mjs <runtime>
node vora/apps/host/plugins/smoke.mjs <runtime>
```

页面测试使用 jsdom 和模拟桌面接口。静态测试核对六个非预装包和启动校验。集成测试创建临时目录、独立 Host 和本地测试插件。测试替代原生目录选择和信任对话框的返回值。测试核对配置冲突、密钥遮蔽、启停、重启、故障恢复、卸载及重新安装。
