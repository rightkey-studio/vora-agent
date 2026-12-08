# 官方 Desktop 与自研插件衔接调查

核验日期：2026-10-01。范围：本机官方 Desktop `0.2.0-rc.2` 与原 Web `0.1.5-rc.2`；初次调查记录保留迁移前证据；随后已按用户授权执行迁移，结果见文末。未执行真实麦克风、云端语音或设备控制验收。

## 迁移前的结论与证据

官方 Desktop 是 Electron 对完整 Web 应用的封装，不是另一套插件 SDK。共享历史数据与共享插件安装是两个边界；当前插件消失首先由独立 Profile 没有安装插件解释，随后还有实际运行时适配工作。

| 项目 | 原 Web | 官方 Desktop |
|---|---|---|
| DSH | `0.1.5-rc.2` | `0.2.0-rc.2` |
| Host Node | `26.9.0` | Electron `44.0.0` 的 `24.18.1` |
| Profile | `~/.dsh/profiles/web` | `~/.dsh/profiles/desktop` |
| 自研插件 | 13 个 dependency 和 bundle | 0 个 |
| 其他安装依赖 | `dshmarket`、OpenViking `0.2.1` | 无 |
| 页面 origin / 默认 Host 端口 | HTTP / `3080` | `dsh-app://app` / `19387`，可配置 |
| 核心执行依赖 | 固定 RC.2 安装 | 应用内签名 ASAR 运行时 |

证据来自实际进程启动参数、两个 Profile 的 manifest、应用 Info.plist、应用内 `desktop-runtime.json` 和已打包官方实现。Desktop 当前从下载镜像启动；正式迁移应先完成应用安装，避免持久命令指向可卸载镜像。两种 Host 当前并存，但 Desktop 尚未加载自研插件。

## 迁移前已确认的适配点

1. **安装与启用独立。** Desktop manifest 只有 `dsh-base`、`dsh-web-app`；不自动继承 Web dependencies、bundles、patch 和启停。官方支持应用内插件管理，以及随应用交付的 `resources/runtime/cli/bin/dsh`；CLI 管理 Desktop Profile 前必须完整退出应用。旧 npm CLI 不负责修改它。
2. **Client 平台继续是 web。** 打包 `dsh-client-modules` 仍接受 `decl.platform === 'web'`。无需改成 `desktop` 或复制一套页面。模块加载成功、slot 可用和用户交互仍需分别验证。
3. **元数据检查不能替代版本验收。** 13 个包目前都写了 `dsh.engines.dsh: 0.1.5-rc.2`，但没有 DSH peer。直接调用已打包官方 `evaluatePluginCompatibility()`，13 个包均未被拒绝；负对照的精确 DSH peer `0.1.5-rc.2` 则被拒绝，只有 `dsh.engines` 的对照仍通过。官方检查依据是 DSH `peerDependencies`，不能将“安装允许”解释成“支持新 Host”。OpenViking `0.2.1` 的 peer 也没有拒绝这个 prerelease，未验证其挂载、Hook 与记忆全链路。
4. **自定义 Host 扩展没有迁入。** 当前补丁清单针对 `0.1.5-rc.2`；已打包新 Agent 实现没有 `resumeQueued`、`queueRecovery`、`imageInputAdapter`。Call 对缺少恢复方法返回 unavailable；Vision 虽然提供 adapter，新 Host 不会因此自动执行旧补丁中的调用。应按新版公共扩展点重新验证，不能对签名 ASAR 直接套旧补丁或仅改版本围栏。
5. **Remote 有两个已复现的地址/身份问题。** 在 Desktop Electron Node mode 中，当前 `detectDshVersion()` 对实际 Desktop Host 入口返回 undefined；它只寻找名为 `@deepseek-ai/dsh` 的祖先清单，Desktop 外层实际为 `@deepseek-ai/dsh-desktop-runtime`。此外当前支持集合仅含旧版本。Client 的端口公式在 `dsh-app://app/` 上产生 `http://127.0.0.1:80`，与默认 Host `19387` 不符，应从 Host 获取实际回源地址。
6. **Assistant 维护功能写死旧运行时。** `maintenance-runner.js` 要求显式 `DSH_RUNTIME_ROOT`，且只接受 `@deepseek-ai/dsh`、`0.1.5-rc.2`。该能力需要独立迁移；不是普通 Assistant 页面已经被证明无法加载。
7. **原生运行条件需实测。** 本轮在 Desktop 自带 Node 中用内存数据库执行 SQL 成功，不能把 Node 版本差异直接判断为 SQLite 不可用。Call 的 ONNX/唤醒子进程、Swift 音频桥，以及音乐/抖音的辅助功能和屏幕录制授权仍未在 Desktop 验收。原终端的权限不代表桌面应用获得同一授权。

隔离探针退出码为 0，并包含错误 peer 与 engine-only 负对照。Electron 输出一次非致命 codesign 诊断，Remote import 输出一次弃用提示；它们未阻止探针，不构成设备授权或完整启动的证明。探针不调用插件 apply，不创建业务数据库，不执行设备动作。

## 调查阶段提出的迁移路径

1. 以桌面内置 `0.2.0-rc.2` 为目标，建立独立 `DSH_HOME`、`DSH_PLUGINS_HOME` 的验收环境，核对公共 API、源码 link 解析、Client external 与 slot。保留原 Web 环境可用。
2. 保留同一套插件源码，适配实际 Host 版本来源、Host 地址和公共扩展点；盘点旧源码补丁中哪些已被官方能力替代，哪些仍缺少公开契约。不能把安装声明改为更宽范围后跳过行为验证。
3. 分别验证基础注册与页面、Assistant 主会话、产品记录读取/写入/恢复，随后验证 Vision、Call、Live2D 及控制插件。Remote 单独验证认证拒绝、配对、代理、WebSocket、吊销和关闭；未通过前保持其版本围栏。
4. 完成验收后用桌面自带 CLI 向 Desktop Profile 安装已验证插件。应用安装在默认位置时，命令形式如下；这是后续安装入口，不代表本轮已经执行：

   ```sh
   "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add /absolute/path/to/plugin
   ```

5. 正式切换前核对 `~/.dsh-plugins` 中已有配置、数据库和主会话身份，保持每个插件的数据所有权，不重新导入历史或生成另一份业务账本。先确认格式兼容和后台任务，再由目标 Host 接管；两套 Host 同时写共享数据需额外验证，独立 Profile 不提供这项保障。

“无缝”的可达目标是既有页面、身份、数据和操作习惯延续，同时安装与执行依赖遵守桌面边界。当前证据不能承诺 13 个插件原样安装后全部工作。

## 迁移执行结果

- 官方应用已安装到 `/Applications/DeepSeek Harness.app`；签名验证通过，安装后的 ASAR 与官方下载一致。原 Web 停止，保留停机数据备份；Desktop 通过官方 CLI 安装 12 个自研插件，Remote 延后。
- 同一套源码适配了 RPC 所有权、原生预设 registry、Session projection、V4 消息来源和新版导航。原 Web 的队列恢复、Vision 图片编辑、通话呈现及语音问题载体能力按新原生代码重新移植；兼容包完整复制到 Desktop Profile，由逐文件 SHA-256 管理，未修改签名应用。
- 真实历史暴露了 Call 被动通知位于系统头之前的旧数据形态。只读迁移预览成功后，实际打开又暴露独立 Worker 校验；已同时处理主线程/Worker，并保留普通消息和未知来源拒绝。两条历史在隔离副本实际打开、发布 V4，消息 ID/顺序/文字保真；Call 的 13 通话、57 任务、1 通知按稳定身份完成引用核对。
- 正式原生桌面已显示运行中插件、打开原 Main 正文，并读取原有健身饮食、工作台及资讯列表/详情。主会话绑定与配置未变；SQLite 完整性和外键检查通过，原有业务记录保持。启动后的资讯调度状态、月报及详情阅读时间正常更新；Call 已结束记录按既有保留期限清理，迁移前完整账本仍在停机备份中。隔离真实 Client 的队列编辑/删除与 Host inbox 回读一致，消息 ID 保留。严格图片 admission、损坏图片拒绝、过期 CAS、停止保留及并发恢复已通过官方运行时检查。
- Home 维护流程使用原生重启等待与新 Host 核验；Web/桌面隔离、启用与恢复检查通过。OpenViking 保留旧配置并迁入来源兼容安装，服务健康与新会话自动调用仍是不同验收层级。
- 边界：Home 正式只读状态报告 `vm_missing`，不能宣称设备控制成功。真实云端语音与音乐/抖音系统授权控制、OpenViking 新会话自动记忆仍需对应业务实测。Remote 未迁移。

已采纳的稳定契约独立维护在[开发手册](../../docs/Knowledge/development/development-playbook.md#desktop-迁移与回退)及[KB-109](../../docs/Knowledge/development/knowledge-base.md#kb-109desktop-迁移需分别处理-profile公共契约和历史校验)，不依赖本调研作为执行规则。

## 官方来源

- [Desktop 固定版本文档](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/apps/desktop/README.md)：Web 外壳、Profile 所有权、内置 CLI、启动环境和权限。
- [0.2.0-rc.2 发布说明](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.0-rc.2)：桌面内置 dsh 命令，以及 GUI 启动时读取登录 shell 环境的修复。
- [App boot](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/boot/app-boot/README.zh.md)：Profile、运行时解析与兼容检查。
- [Plugin Manager](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.0-rc.2/packages/boot/plugin-manager/README.zh.md)：安装前检查、版本豁免和 Profile 管理。

社区桌面包装器与早期版本的故障帖子仅用于定位线索；结论以当前应用和固定官方版本为准，不把旧版本重写共享依赖的报告推广到本机版本。
