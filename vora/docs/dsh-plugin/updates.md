# 更新与更新日志

Vora Agent 只有一种更新：每个版本都发安装包和整包更新包（发哪些平台见[发布手册](../release.md#分工)，0.1.9 起暂时只有 Apple 芯片的 Mac），已安装的应用在后台下载，下载好后在右下角弹出更新卡片，用户选「立即重启」或「稍后」，重启后整个应用换成新版本。预装插件随应用一起更新，没有单独的插件热更新（2026-12-18 退役）。更新日志描述每个版本给用户带来了什么。本文管版本号和更新日志；整包更新的检查、下载、替换和强制更新见[独立客户端更新机制方案](../Knowledge/development/independent-client-updates.md)，发布步骤见[发布手册](../release.md)，更新源的设计见[发行](../distribution.md)。

## 1. 版本

- **产品版本**：`vora/release.json` 的 `version`，用户看到的唯一版本号，也是安装包、`app.getVersion()` 和更新日志的版本号。每次发版都递增。
- **最低可用版本**：`release.json` 的 `minimumVersion`。低于它的版本必须先更新才能继续用。默认沿用上一版的值，只在后端接口不再兼容、需要立即修补的安全问题或旧版本会损坏数据时提高，提高时在这一版更新日志的头部写 `minimumVersionReason`。`node vora/scripts/release-rules.mjs check` 拒绝缺失、格式不对、高于 `version`、低于上一版的值，也拒绝没写原因的提高。
- 预装插件打包时都盖上产品版本号，仓库里插件 `package.json` 的版本号不代表发布版本。

## 2. 更新日志

每个产品版本一个文件 `vora/packages/dsh-hub/changelog/<版本>.md`，格式和写作规则见 [changelog/README.md](../../packages/dsh-hub/changelog/README.md)。条目放在 Hub 包里而不是打包时拷进去：打包期间不能改工作区（[KB-274](../Knowledge/development/knowledge-base.md#kb-274把插件预装进-desktop-运行时要过的三道上游检查)）。

- 发布前 `node vora/scripts/changelog.mjs check` 必须通过：当前产品版本有条目，格式正确，版本号比已有条目都大。打包与发布脚本都先跑它。GitHub 发布说明的正文也用当前版本这一条。
- 每一版可以配一段亮点动画 `changelog/media/<版本>.mp4`（或 `.webp`），显示在更新卡片顶部，要求见 changelog/README.md。最近 5 条日志和动画随更新清单下发，用户在更新前就能看到。动画不打进安装包。
- 独立客户端的更新公告、更新卡片和设置里的「更新日志」在 `apps/client/updates/` 与 `apps/client/preferences/`，读 Host 的 `preferences/changes`（`apps/host/preferences.mjs`）。首次打开新版本时弹一次更新公告，已读版本记在页面存储里。
- 旧版插件界面（`dsh-hub/dsh/updates-client.js`）走 Host 路由 `/dsh-plugins/hub/updates`：GET 返回 `{current, entries, unseen}`，POST `{action:'seen', version}` 记下已读，只接受可信来源。已读版本记在插件数据目录的 `hub/updates.json`，首次启动只记录、不弹，之后运行版本比记录新时弹一次；记录只前进不后退，损坏按首次启动处理。登录舞台（dsh-vora）盖住整个窗口时不弹：舞台在屏期间 `<html>` 带 `data-vora-gate`，首帧遮罩的 id 是 `vora-gate-boot`，两者都消失才打开弹窗。
- 独立客户端从 `updates-client.js` 里取 `UPDATES_CSS`、`ChangelogList` 和 `compareVersions` 复用（`apps/client/preferences/build.mjs` 的 `vora-preferences:changes`），改这几处时两边一起验证。

## 3. 历史

- 2026-12-09 至 2026-12-18 有过插件热更新：`plugins.json` 列出全部预装插件，Hub 后台下载暂存，Desktop 启动前换进 profile；`release.json` 用 `shell`、`installers`、`required` 区分「插件发布」和「安装包发布」。0.1.4 是第一个真实的插件发布。M8 之后界面、Host 和工作台都在 `app.asar` 里，热更新只剩约 3.5 MB 的插件，维护两套替换流程不再划算，随独立客户端退役。
- 0.1.8 及以前的安装包只认 electron-updater 的渠道文件，发布脚本因此继续往 `update-feed` 写 `nightly-mac.yml` 和 `nightly.yml`，让它们能升级到独立客户端；独立客户端只读 JSON 清单。
