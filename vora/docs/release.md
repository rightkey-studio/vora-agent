# 发布 Vora Agent 新版本

本文是发版的执行手册：在本机打出 macOS arm64 安装包、装到本机验收、发布为 GitHub 预发布版本并推进更新源。版本号、更新源和安装包命名的设计见[发行](distribution.md)，合并上游后的验收项见[跟进上游](upstream-sync.md#合并前的真机验收)。脚本行为与本文不一致时以脚本为准，并在同一次改动里更新本文。

## 适用范围

- **本机发布是目前唯一实际可用的路径。** 仓库的 GitHub Actions 处于关闭状态，`vora-release.yml` 从未运行过；0.1.0 到 0.1.2 都按本文在本机发布。Actions 打开之后，推送 `v<版本>` tag 会由 CI 构建三个平台并发布，那时本文的第 3、5 步由 CI 代替。
- 本机只打 `mac-arm64`。`mac-x64` 与 `win-x64` 要在对应平台的 CI 机器上打，本机发布的版本只有 Apple 芯片的 Mac 安装包。
- 安装包未签名（ad-hoc）。macOS 上的应用内更新不可用（[KB-278](Knowledge/development/knowledge-base.md#kb-278未签名-macos-构建的应用内更新卡在正在准备重启)），私有仓库的更新源也不能匿名下载。本机和用户升级都靠下载新 DMG 覆盖安装，profile 与数据保留。

## 两种发布

`vora/release.json` 的 `shell` 决定发布哪一种（设计见[更新与更新日志](dsh-plugin/updates.md)）：

- **安装包发布**：`shell` 等于 `version`。外壳、dsh 运行时、预装名单或插件依赖有任何变化都必须发这种。按第 3～6 步打 `mac-arm64`，插件也一起发布。
- **插件发布**：`shell` 小于 `version`，只改了插件代码。已安装 `shell` 及以后版本的用户会在后台下载，点「重启生效」或下次打开时换上。打包换成 `package.mjs plugins`（几十秒），第 4 步改为本地镜像验收，其余步骤相同。脚本会拒绝不符合条件的插件发布并说明原因。

需要旧版本立刻停用（例如后端接口不再兼容）时，把 `release.json` 的 `required` 设为 `true`：旧安装包会被挡住，直到用户换上新版本。



```sh
cd ~/github/vora-agent
git switch main && git fetch origin && git status -sb   # 必须是 "## main...origin/main"，下面没有任何文件
node --version                                          # 与 vora/.node-version 一致（26.9.0）
gh auth status                                          # 账号对 rightkey-studio/vora-agent 有 contents: write
```

工作区必须干净（[KB-274](Knowledge/development/knowledge-base.md#kb-274把插件预装进-desktop-运行时要过的三道上游检查)）：上游打包会前后比较 git 是否有未提交改动，不一致就中止；`npm pack` 会把插件目录里未被忽略的本地文件一起打进安装包。有未提交改动时先提交或另存，不要带着改动打包。

## 2. 发布前检查

```sh
node vora/scripts/check-upstream-changes.mjs
npm run build:clients --prefix vora && git status --short   # 不能出现改动：客户端产物必须已经提交
npm ci --prefix vora/runtime
DSH_RUNTIME_ROOT=$(realpath vora/runtime/node_modules/@deepseek-ai/dsh) npm run check --prefix vora
```

插件检查跑在 `vora/runtime` 固定的全新官方运行时上，不用本机长期使用、可能打过补丁的运行时（[KB-276](Knowledge/development/knowledge-base.md#kb-276插件检查在-voraruntime-固定的官方-web-dsh-上跑)）。任何一项不通过就停下修复，不发版。

## 3. 定版本并打包

改 `vora/release.json` 的 `version`，安装包发布同时把 `shell` 改成同一个版本，插件发布保持 `shell` 不动（`upstream` 只由上游同步改写）；按 [changelog/README.md](../packages/dsh-hub/changelog/README.md) 新增 `vora/packages/dsh-hub/changelog/<版本>.md`，提交并在本地打 tag：

```sh
node vora/scripts/changelog.mjs check
git add vora/release.json vora/packages/dsh-hub/changelog && git commit -m "chore(release): <版本>"
git tag v<版本>
node vora/scripts/package.mjs mac-arm64   # 插件发布用 package.mjs plugins
```

`package.mjs` 先核对更新日志，没有当前版本的条目就拒绝。打包约 10–15 分钟，产物在 `vora/.build/artifacts/mac-arm64/`：`vora-agent-<版本>-mac-arm64-unsigned.dmg`、同名 `.zip` 与 `.zip.blockmap`、`nightly-mac.yml`。脚本会先清空这个目录，再只拷贝当前版本的文件。两种发布都会把盖上产品版本号的预装插件放进 `vora/.build/artifacts/plugins/`。插件发布打包前还要过 `checkPluginsOnly`：`v<shell>` 这个 tag 必须存在，自那之后 `vora/` 之外没有改动，预装插件的依赖声明也没变。

失败时看 `apps/desktop/.desktop-build/packaging-runs/<时间>/events.jsonl` 里每一步的证据。`ASAR integrity verification failed` 按 KB-274 对比 ASAR 与 `dsh/desktop-runtime.json` 的 `files`；插件静默不加载、界面只有官方外观按 [KB-277](Knowledge/development/knowledge-base.md#kb-277desktop-预装插件要进运行时解析表否则静默不加载) 诊断。修复要提交成新的提交：删掉本地 tag（`git tag -d v<版本>`），修复后从第 2 步重来，版本号不变。

## 4. 装到本机验收

先从菜单退出 Vora Agent（关窗口不够），再覆盖安装：

```sh
osascript -e 'quit app "Vora Agent"'; pgrep -fl "Vora Agent"    # 没有输出才继续
DMG=vora/.build/artifacts/mac-arm64/vora-agent-<版本>-mac-arm64-unsigned.dmg
MOUNT=$(hdiutil attach -nobrowse "$DMG" | awk -F'\t' '/\/Volumes\//{print $NF}')
rm -rf "/Applications/Vora Agent.app" && ditto "$MOUNT/Vora Agent.app" "/Applications/Vora Agent.app"
hdiutil detach "$MOUNT"
/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "/Applications/Vora Agent.app/Contents/Info.plist"
open -a "/Applications/Vora Agent.app"
```

始终从 `/Applications` 运行，不要直接打开挂载的 DMG 里的应用：DMG 卷是只读的，卸载后正在运行的应用会失去文件。用 `pgrep -fl "Vora Agent"` 确认进程路径以 `/Applications/` 开头，并卸载所有旧版本的 `/Volumes/Vora Agent *` 卷。

验收分两部分：

- **已有数据**：本机 `~/.vora-agent` 的 profile 照常打开，会话与设置都在，关于窗口的版本号是新版本。
- **全新目录**：按 [KB-279](Knowledge/development/knowledge-base.md#kb-279desktop-原生欢迎窗会挡住-vora-登录舞台) 的方法，`HOME` 与 `--user-data-dir` 都指向空的临时目录启动安装版，首屏是 Vora 登录舞台，全部预装插件都已加载。

再按[合并前的真机验收](upstream-sync.md#合并前的真机验收)逐项核对本次改动涉及的部分。验收不通过回到第 3 步修复。

**插件发布的验收**改为本地镜像。用本机 `python3 -m http.server` 托管 `vora/.build/artifacts/plugins/` 的 tarball 和一份 `plugins.json`（可从 `publish-release.mjs --dry-run` 写出的 `vora/.build/feed/plugins.json` 改 URL 得到）。然后按全新目录的方法启动 `/Applications` 里的安装版，加上 `VORA_AGENT_UPDATE_FEED_URL=http://127.0.0.1:<端口>/`。确认设置「更新」里出现「已下载，重启后生效」，点「重启生效」后当前版本变成新版本，各插件照常加载。

## 5. 发布

推送和发布都是对外动作，先向用户确认，用户明确要求发版时视为已确认。先推提交和 tag，发布脚本会把版本 release 固定在当前提交上，这个提交必须已经在远端：

```sh
git push origin main v<版本>
node vora/scripts/publish-release.mjs --dry-run   # 核对资产数量和渠道文件
node vora/scripts/publish-release.mjs
```

发布说明的开头是这个版本的更新日志。脚本先建草稿、逐个上传并重试，最后才公开，再覆盖滚动的 `update-feed` 发布里的 `plugins.json`，安装包发布还有 `nightly-mac.yml`。中途失败直接重跑：已经完整上传的文件会跳过，残缺的会替换。

## 6. 发布后核对

```sh
gh release view v<版本> -R rightkey-studio/vora-agent --json isPrerelease,assets -q '.isPrerelease, (.assets[].name)'
gh release download update-feed -R rightkey-studio/vora-agent -p nightly-mac.yml -O - | head -3   # version 是新版本
git status -sb                                                                                    # 仍是 "## main...origin/main"
```

`gh release download update-feed -R rightkey-studio/vora-agent -p plugins.json -O - | head -4` 的 `version` 也是新版本。版本 release 有 8 个插件 tarball；安装包发布另有 dmg、zip、blockmap 三个文件。都是预发布；`nightly-mac.yml` 的 `version` 是新版本；本地与远端一致。

## 已知缺口

- **应用内更新不可用**：见「适用范围」。签名与仓库公开都由用户决定。
- **插件热更新要等仓库公开**：私有仓库的 release 不能匿名下载，客户端检查会显示「暂时连不上更新服务器」。公开前先审一遍仓库，确认没有密钥、本机路径、内部地址和不能公开的参考资料。
- **第一个能热更新的版本必须是安装包**：启动时替换和「重启生效」都在外壳里，0.1.2 及以前的安装包不会应用插件更新。
