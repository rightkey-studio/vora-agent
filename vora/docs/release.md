# 发布 Vora Agent 新版本

本文是发版的执行手册：本机定版本并推送 tag，GitHub Actions（`.github/workflows/vora-release.yml`）检查、打包并发布为 GitHub 预发布版本，推进更新源，最后装到本机验收。版本号、更新源和安装包命名的设计见[发行](distribution.md)，插件热更新与更新日志见[更新与更新日志](dsh-plugin/updates.md)，合并上游后的验收项见[跟进上游](upstream-sync.md#合并前的真机验收)。脚本或工作流的行为与本文不一致时以它们为准，并在同一次改动里更新本文。

## 分工

- **本机只做开发**：迭代功能、修 bug、跑检查，用[开发版](Knowledge/development/development-playbook.md#vora-agent-开发版)直接从源码运行验证。本机不打包、不上传发布文件。2026-12-09 起本机经代理（Shadowrocket TUN）往 GitHub 上传时，持续约 10 秒以上的连接会被断开，几十 MB 的文件传不上去；在 CI 里打包和上传都在 GitHub 自己的网络里完成。
- **CI 负责发版**：推送 `v<版本>` tag 触发工作流。检查跑在 macOS runner 上（插件检查要编译运行 macOS 原生组件）；安装包发布打 `mac-arm64` 与 `win-x64`（2026-12-15 起加回 Windows；`mac-x64` 在 `package.mjs` 里仍可用，恢复时在工作流的打包矩阵里加回），插件发布只打插件包。任何一个任务失败都不会发布。
- **少发版**：功能攒够、本机验证过再发。仓库 2026-12-10 起公开，托管 runner 不计额度；之前私有时组织的 Free 套餐额度被 macOS 的 10 倍计时耗尽，发布任务直接被拒，改回私有会重现这个问题。
- 安装包未签名（ad-hoc）。macOS 上的应用内更新不可用（[KB-278](Knowledge/development/knowledge-base.md#kb-278未签名-macos-构建的应用内更新卡在正在准备重启)）：0.1.8 起的安装包点「下载更新」会打开该版本的发布页，用户下载新 DMG 覆盖安装，profile 与数据保留。所以要求 Mac 换安装包的代价很高，`shell` 只在外壳真有改动时才提高（见下节）。

## 两种发布

`vora/release.json` 里两个字段各管一件事，分开决定：

- `installers`：这一版打不打安装包。`true` 是**安装包发布**，打包矩阵里的每个安装包目标和插件包一起发布；`false` 是**插件发布**，只打插件包。
- `shell`：这套插件最低要求的安装包版本。已安装 `shell` 及以后版本的用户会在后台下载插件，点「重启生效」或下次打开时换上；更旧的必须换安装包。

`shell` 只在外壳真有改动时才提高到 `version`：外壳、dsh 运行时、预装名单或插件依赖变了（自 `v<上一版的 shell>` 起 `vora/` 与 `.github/` 之外有改动，或插件依赖变了）。提高时 `installers` 必须为 `true`。其他情况都保持上一版的 `shell`，即使要打安装包，例如只为补出某个平台的安装包：这样已安装的各平台用户仍然热更新，不会全部被要求换安装包（0.1.7 只为补 Windows 安装包提高了 `shell`，所有 Mac 用户因此收不到热更新）。

`node vora/scripts/plugin-release.mjs check` 执行这两条规则并输出发布种类，CI 的检查任务也先跑它：`shell` 低于 `version` 但外壳有改动，或 `shell` 提高了却没有外壳改动，都会失败并说明原因。

需要旧版本立刻停用（例如后端接口不再兼容）时，把 `release.json` 的 `required` 设为 `true`：旧安装包会被挡住，直到用户换上新版本。

## 1. 前置条件

```sh
cd ~/github/vora-agent
git switch main && git fetch origin && git status -sb   # 必须是 "## main...origin/main"，下面没有任何文件
node --version                                          # 与 vora/.node-version 一致（26.9.0）
gh auth status                                          # 账号对 rightkey-studio/vora-agent 有 contents: write
gh api repos/rightkey-studio/vora-agent/actions/permissions -q .enabled   # true
```

工作区必须干净（[KB-274](Knowledge/development/knowledge-base.md#kb-274把插件预装进-desktop-运行时要过的三道上游检查)）：CI 打包的是 tag 指向的提交，本机未提交的改动不会进安装包。上游的工作流在本仓库被 `vora-disable-upstream-workflows.yml` 关掉，只有 `vora-*` 工作流会运行。

## 2. 发布前检查

CI 的检查任务会再跑一遍，本机先跑是为了不让一次推送白白消耗 runner：

```sh
node vora/scripts/check-upstream-changes.mjs
npm run build:clients --prefix vora && git status --short   # 不能出现改动：客户端产物必须已经提交
npm ci --prefix vora/runtime
DSH_RUNTIME_ROOT=$(realpath vora/runtime/node_modules/@deepseek-ai/dsh) npm run check --prefix vora
```

插件检查跑在 `vora/runtime` 固定的全新官方运行时上，不用本机长期使用、可能打过补丁的运行时（[KB-276](Knowledge/development/knowledge-base.md#kb-276插件检查在-voraruntime-固定的官方-web-dsh-上跑)）。任何一项不通过就停下修复，不发版。

## 3. 定版本并推送 tag

改 `vora/release.json` 的 `version`，按上节设 `installers`，只有外壳有改动时才把 `shell` 改成同一个版本，否则保持不动（`upstream` 只由上游同步改写）；先跑 `node vora/scripts/plugin-release.mjs check` 确认；按 [changelog/README.md](../packages/dsh-hub/changelog/README.md) 新增 `vora/packages/dsh-hub/changelog/<版本>.md`。提交、打 tag 并推送；推送是对外动作，先向用户确认，用户明确要求发版时视为已确认：

```sh
node vora/scripts/changelog.mjs check
git add vora/release.json vora/packages/dsh-hub/changelog && git commit -m "chore(release): <版本>"
git tag v<版本>
git push origin main v<版本>
```

工作流先核对 tag 与 `release.json` 的版本一致，不一致就失败。

## 4. 盯 CI

```sh
gh run list -R rightkey-studio/vora-agent -w "Vora · Release" -L 3
gh run watch <run-id> -R rightkey-studio/vora-agent --exit-status
gh run view <run-id> -R rightkey-studio/vora-agent --log-failed   # 失败时看出错的步骤
```

检查约 5 分钟，mac-arm64 打包约 25 分钟（Intel 的 mac-x64 约 40 分钟）；每个打包任务打完就把自己的文件传到检查任务开好的草稿 release，发布任务只核对、合并更新源并转正。打包失败时看任务日志里的 `Package` 步骤，必要时下载 `packaging-logs-<目标>` 产物（artifact 存储配额满时这一步会失败，不影响结果），看每一步的 `events.jsonl`：`ASAR integrity verification failed` 按 KB-274 对比 ASAR 与 `dsh/desktop-runtime.json` 的 `files`；插件静默不加载、界面只有官方外观按 [KB-277](Knowledge/development/knowledge-base.md#kb-277desktop-预装插件要进运行时解析表否则静默不加载) 诊断。

修复要提交成新的提交，版本号不变，再把 tag 移到新提交（改远端 tag 同样先向用户确认）：

```sh
git tag -d v<版本> && git push origin :refs/tags/v<版本>
gh release delete v<版本> -R rightkey-studio/vora-agent -y   # 检查通过后就有草稿；草稿要和新提交一起重建
git tag v<版本> && git push origin v<版本>
```

任务注解是 `The job was not acquired by Runner of type hosted` 时，是 GitHub 托管 runner 容量不足（2026-12-15 的 macOS arm64 排队 15 分钟后被取消），代码没问题：发布任务会跳过，直接 `gh run rerun <run-id>` 重跑整个运行，tag 不动。

上传中途失败（连接被重置之类）时直接在 Actions 页面重跑失败的任务：`stage` 复用草稿，跳过已完整上传的文件，替换残缺的；`finish` 发现缺文件或大小不符就停在草稿，不会发布。

## 5. 装到本机验收

发布完成后从版本 release 下载 `mac-arm64` 的 DMG，先从菜单退出 Vora Agent（关窗口不够），再覆盖安装：

```sh
osascript -e 'quit app "Vora Agent"'; pgrep -fl "Vora Agent"    # 没有输出才继续
gh release download v<版本> -R rightkey-studio/vora-agent -p '*mac-arm64-unsigned.dmg' -D /tmp/vora-release --clobber
MOUNT=$(hdiutil attach -nobrowse /tmp/vora-release/vora-agent-<版本>-mac-arm64-unsigned.dmg | awk -F'\t' '/\/Volumes\//{print $NF}')
rm -rf "/Applications/Vora Agent.app" && ditto "$MOUNT/Vora Agent.app" "/Applications/Vora Agent.app"
hdiutil detach "$MOUNT"
open -a "/Applications/Vora Agent.app"
```

始终从 `/Applications` 运行，不要直接打开挂载的 DMG 里的应用。验收分两部分：

- **已有数据**：本机 `~/.vora-agent` 的 profile 照常打开，会话与设置都在，设置「更新」里的当前版本是新版本。
- **全新目录**：按 [KB-279](Knowledge/development/knowledge-base.md#kb-279desktop-原生欢迎窗会挡住-vora-登录舞台) 的方法，`HOME` 与 `--user-data-dir` 都指向空的临时目录启动安装版，首屏是 Vora 登录舞台，全部预装插件都已加载。

**插件发布**：已装 `shell` 版本安装包的 Vora Agent 会在启动 15 秒后自己发现新版本；在设置「更新」里点「检查更新」可以立刻检查。确认出现「已就绪」，点「重启生效」后当前版本变成新版本，各插件照常加载，并弹出一次「Vora Agent 更新了」。要在发布前验证插件包，可以用本地镜像：用 `gh release download` 把插件包和 `plugins.json` 下到一个目录，把 `plugins.json` 里的地址改成镜像地址，用 `python3 -m http.server` 托管，再以 `VORA_AGENT_UPDATE_FEED_URL=http://127.0.0.1:<端口>/` 启动安装版。

再按[合并前的真机验收](upstream-sync.md#合并前的真机验收)逐项核对本次改动涉及的部分。验收发现问题时，修复后发下一个版本；已经发布的版本号不复用。

## 6. 发布后核对

```sh
gh release view v<版本> -R rightkey-studio/vora-agent --json isPrerelease,assets -q '.isPrerelease, (.assets[].name)'
gh release download update-feed -R rightkey-studio/vora-agent -p plugins.json -O - | head -4      # version 是新版本
gh release download update-feed -R rightkey-studio/vora-agent -p nightly-mac.yml -O - | head -3   # 安装包发布：version 是新版本
gh release download update-feed -R rightkey-studio/vora-agent -p nightly.yml -O - | head -3       # 安装包发布：Windows 的也是新版本
git status -sb                                                                                    # 仍是 "## main...origin/main"
```

版本 release 是预发布，有 8 个插件包；安装包发布另有每个目标的安装包、更新压缩包和 blockmap。`update-feed` 的 `plugins.json` 指向新版本，安装包发布的 `nightly-mac.yml` 与 Windows 的 `nightly.yml` 也是新版本。

## 本机打包

`node vora/scripts/package.mjs <mac-arm64|plugins>` 在本机仍然可用，只用于排查打包问题，或在 CI 之前确认插件发布的条件（`plugins` 几十秒）。本机打出的文件不上传：发布只走 CI，保证发布的产物来自 tag 指向的提交和干净的构建环境。

## 已知缺口

- **应用内更新不可用**：见「分工」。签名由用户决定。
- **插件热更新已在线上实测**（2026-12-14，0.1.3 → 0.1.4）：每次插件发布仍要整包重下全部插件，约 72 MB，其中 `dsh-call` 约 53 MB；按内容摘要跳过没变的插件是待做的优化。仓库是公开的，提交前确认没有密钥、本机路径、内部地址和不能公开的参考资料。
- **第一个能热更新的版本必须是安装包**：启动时替换和「重启生效」都在外壳里，0.1.2 及以前的安装包不会应用插件更新。
- **不发 Intel Mac**：三个目标都在 CI 上打成过（`win-x64` 首次是 2026-12-10 的 0.1.3），但托管的 Intel runner 慢，`mac-x64` 的打包冒烟测试会在 LibreOffice 单次转换的 60 秒上限、或 `prepare:dsh` 处超时，0.1.3 因此卡在草稿。恢复 `mac-x64` 前先解决这个超时。任何目标失败，整个版本都不发布。
