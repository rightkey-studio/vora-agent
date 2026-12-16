# 更新与更新日志

Vora Agent 的版本分两层：插件随时热更新，外壳和 DSH 运行时变化时换安装包。更新日志描述每个版本给用户带来了什么，两种更新都写。本文是这套机制的设计与实现真源；安装包的发布步骤见[发布手册](../release.md)，安装包更新源的设计见[发行](../distribution.md)。

## 1. 已定决策（2026-12-09）

| 问题 | 决定 |
| --- | --- |
| 热更新范围 | 只更新 `vora/packages` 下随产品预装的插件。Electron 外壳与 `app.asar/dsh` 运行时变化只能换安装包 |
| 更新包存放 | GitHub Release。`rightkey-studio/vora-agent` 2026-12-10 起公开，匿名可下载 |
| 热更新生效 | 后台下载并校验，完成后提示「重启生效」，由用户决定何时重启，不打断进行中的对话与语音 |
| 换包策略 | 默认是可以关闭的「发现新版本」提示。新插件依赖新外壳时，不推给旧外壳，并提示换包；只有发布时标了 `required` 的版本才挡住使用 |
| 更新日志入口 | 版本变化后首次打开时弹一次；设置里能看全部历史 |
| 归属 | `dsh-hub`（平台底座扩展，负责插件的发现、启停与配置） |

## 2. 版本模型

- **产品版本**：`vora/release.json` 的 `version`，用户看到的唯一版本号，也是更新日志的版本号。安装包发布和插件热更新发布都递增它。
- **外壳版本**：安装包的版本，即打包时的产品版本，`app.getVersion()` 返回它；Desktop 通过环境变量 `VORA_AGENT_SHELL_VERSION` 交给 Host。
- **插件集版本**：预装插件作为一个整体发布。打包插件时把产品版本盖进每个插件 tarball 的 `package.json`（仓库里的插件版本号不代表发布版本），所以 `dsh-hub` 自己的版本就是正在运行的插件集版本。
- **当前版本** = 插件集版本与外壳版本中较大的那个，界面和更新日志都按它显示。

`release.json` 另有 `shell` 和 `installers` 两个字段。`shell` 是本次插件集要求的最低外壳版本，只在外壳或运行时有改动（上游同步、`apps/` 与 `packages/` 下的上游代码、预装名单、插件依赖）时提高到 `version`；`installers` 决定这一版打不打安装包。两者分开：打安装包不等于提高 `shell`，只为补某个平台的安装包时 `shell` 保持不变，已安装的各平台仍热更新。规则由 `plugin-release.mjs check` 执行，见[发布手册](../release.md#两种发布)。

## 3. 插件发布与更新源

`release.json` 的 `installers` 为 `true` 时是安装包发布（`package.mjs mac-arm64` 等），`false` 时是插件发布（`package.mjs plugins`）。两种发布都把预装插件打进 `vora/.build/artifacts/plugins/`，发布时传到版本 release，并覆盖 `update-feed` 发布里的 `plugins.json`：

```json
{
  "version": "0.1.3",
  "shell": "0.1.2",
  "required": false,
  "plugins": [
    { "name": "@dsh-plugins/dsh-hub", "url": "https://…/v0.1.3/dsh-plugins-dsh-hub-0.1.3.tgz", "sha256": "…", "size": 109325 }
  ]
}
```

- `plugins` 列出全部预装插件，整体替换，不做单包增量：插件之间的契约按同一提交验证过，混装没有验证过。全套约 60 MB，其中 `dsh-call` 的语音素材占 55 MB。
- `required` 来自 `release.json`，只在旧版本无法继续使用（例如后端接口不再兼容）时手动标记。
- 插件发布不改的东西由 `plugin-release.mjs` 的 `checkPluginsOnly` 在打包前拦下：自 `v<shell>` 起 `vora/` 与 `.github/` 之外有改动（外壳、dsh 运行时、预装名单；`.github/` 只驱动 CI，不进安装包），或任何预装插件的 `dependencies`、`optionalDependencies`、`peerDependencies` 变了，都必须发安装包。热更新只换插件自己的文件，依赖仍从安装包解析。
- 插件的 `cordis.patch.yml` 和 `package.json` 里的 `dsh.bundle` 仍从安装包那份读（见第 4 节），插件发布不能改它们；目前这条没有脚本检查，改了也不会生效。
- `VORA_AGENT_UPDATE_FEED_URL` 同时改写安装包与插件的更新源，用于本地镜像验证。

## 4. 客户端行为

Desktop 通过环境变量把三样东西交给 Host：`VORA_AGENT_SHELL_VERSION`（外壳版本）、`VORA_AGENT_FEED_URL`（生效的更新源）、`VORA_AGENT_PLUGIN_STAGING`（暂存目录，`$DSH_HOME/vora-updates`）。缺任何一个（Web、CLI）时热更新关闭。

Hub（`dsh-hub/dsh/plugin-updates.js`）在 Host 启动 15 秒后检查一次，之后每 6 小时一次；设置里「检查更新」立刻检查。同一时间只有一次检查。

1. 读 `plugins.json` 并逐字段校验；`version` 不大于当前版本就是「已是最新」。
2. `shell` 大于外壳版本：不下载，状态为 `installer`。普通情况下由 Desktop 自己的安装包更新提示负责，未签名的 macOS 安装包点下载时打开该版本的发布页（`VORA-PATCH(manual-installer)`）；`required` 时 Hub 弹出关不掉的窗口，按钮打开 Desktop 的安装包更新（`dshDesktop.updates.open()`）。
3. 否则先清掉上次崩溃或退出时留下的 `incoming-*`，再逐个下载到 `vora-updates/incoming-<随机>/`。下载走 `node:http(s)` 流，跟随发布资产的重定向，不允许从 https 降到 http，30 秒没有数据就放弃；不用 `fetch`（[KB-282](../Knowledge/development/knowledge-base.md#kb-282host-里用-fetch-下载大文件会让-host-崩溃)）。边下边算 SHA-256，大小或摘要不符就整体放弃并删除。用系统 `tar` 解开，核对包名和版本后写 `update.json`，再整体改名为 `vora-updates/staged/`。已经暂存了同一版本时不重复下载。
4. 暂存好后在左下角账号行上方弹出更新卡片（版本号、新版本第一个主题、「详情」「重启生效」），浮在账号行之上，不挤占账号行；关掉只对这个版本生效。`required` 时改为关不掉的窗口。「重启生效」调用 `dshDesktop.relaunch()`（`VORA-PATCH(plugin-updates)`），重启应用与 Host。安装包更新（`dshDesktop.updates`）也走这张卡片：可下载时显示「下载安装包」，下载中显示进度，失败显示「重试」；上游设置入口旁的更新提示和「更新渠道」行不再显示（`VORA-PATCH(update-card)`）。`plugins.json` 带上新版本的更新日志条目（`changelog` 字段，Hub 用同一套规则校验），卡片的「详情」因此能在装上之前打开新版本的更新公告。

**为什么在下次启动时才替换**：Host 启动时算一次模块解析表，运行中不能改一个包解析到的目录。所以 Desktop 主进程在拉起 Host 之前（`product-plugin-updates.ts`）把 `staged/` 里的每个插件改名进 profile 的 `node_modules/@dsh-plugins/<名>`，全部成功才算数，任何一步失败就把已经挪动的目录全部挪回。不重启也没关系，下次正常打开时同样生效。

**为什么不用官方插件管理器**：`pluginManager.installBundle` 走 `pnpm add`，会从 npm 重新拉取插件的全部依赖（`dsh-call` 有几百 MB 原生依赖），还要批准安装脚本。实体目录的做法依赖 `VORA-PATCH(preinstall)`：profile 里有同名包时，插件代码从 profile 加载，它的裸导入仍按安装包那份的声明解析到 `app.asar/dsh/node_modules`（[KB-281](../Knowledge/development/knowledge-base.md#kb-281插件热更新只换代码依赖留在安装包里)）。

**回到预装版本**：Desktop 启动时，profile 里 `dsh-hub` 副本的版本不比外壳新（用户覆盖安装了更新的安装包），就把全部预装插件的 profile 副本移走，回到安装包里的版本。用户通过插件管理器自己装的同名包（写在 profile 的 `dependencies` 里）不碰。

## 5. 更新日志

每个产品版本一个文件 `vora/packages/dsh-hub/changelog/<版本>.md`，格式和写作规则见 [changelog/README.md](../../packages/dsh-hub/changelog/README.md)。条目放在 Hub 包里而不是打包时拷进去：打包期间不能改工作区（[KB-274](../Knowledge/development/knowledge-base.md#kb-274把插件预装进-desktop-运行时要过的三道上游检查)）。

- 发布前 `node vora/scripts/changelog.mjs check` 必须通过：当前产品版本有条目，格式正确，版本号比已有条目都大。打包与发布脚本都先跑它。
- 条目随 `dsh-hub` 一起打包，热更新也会带来新的更新日志；GitHub 发布说明的正文也用当前版本这一条。
- Hub 在插件数据目录的 `hub/updates.json` 记住上次展示过的版本。首次启动只记录、不弹；之后运行版本比记录新时，弹一次「更新公告」：标题居中，右上角切换版本，默认显示最新一条未看的版本，底部「我知道了」，关闭（按钮或 Esc，点遮罩不关）即记为已看。记录只前进不后退，损坏按首次启动处理。设置里「更新日志」一栏显示当前版本、更新状态和全部条目。
- 读写走 Host 路由 `/dsh-plugins/hub/updates`：GET 返回 `{current, shell, plugins, entries, unseen, update}`（`update` 是热更新状态），POST `{action:'seen', version}` 或 `{action:'check'}`，只接受可信来源。
- 登录舞台（dsh-vora）盖住整个窗口时不弹：舞台在屏期间 `<html>` 带 `data-vora-gate`，首帧遮罩的 id 是 `vora-gate-boot`；Hub 等两者都消失才打开弹窗，否则模态会抢走登录按钮的指针和焦点。

## 6. 实现状态

| 项 | 状态 |
| --- | --- |
| 更新日志格式、校验与发布脚本接入 | 已完成（`check-hub` 覆盖解析与记录规则） |
| Hub 更新日志界面 | 已完成，Web 隔离实例里验过弹窗时机、亮暗两色和关闭记录；设置栏在 0.1.2 安装版里实测 |
| 插件发布与 `plugins.json` | 已完成：0.1.4（2026-12-14）是第一个真实的插件发布，CI 只打插件包并把 `update-feed` 的 `plugins.json` 推进到 0.1.4 |
| Hub 检查、下载、暂存与重启生效 | 已完成（`check-hub` 覆盖校验、失败清理与并发） |
| 换包提示与 `required` | 已完成，`required` 的两种窗口没有实机看过 |
| 端到端验证 | 2026-12-14 在线上跑通：已装的 0.1.3 安装版在设置里「检查更新」，从 `update-feed` 下载并暂存 0.1.4，「重启生效」后 profile 里 8 个插件都是 0.1.4、暂存目录清空，内容解析服务从 profile 里的插件目录启动。2026-12-09 曾用 0.1.2 安装版加本地镜像验过下载与暂存 |
