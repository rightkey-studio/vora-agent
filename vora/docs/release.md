# 发布 Vora Agent 新版本

本文是发版的执行手册：本机定版本并推送 tag，GitHub Actions（`.github/workflows/vora-release.yml`）检查、打包并发布为 GitHub 预发布版本，推进更新源，最后装到本机验收。版本号、更新源和安装包命名的设计见[发行](distribution.md)，版本规则与更新日志见[更新与更新日志](features/updates.md)，合并上游后的验收项见[跟进上游](upstream-sync.md#合并前的真机验收)。脚本或工作流的行为与本文不一致时以它们为准，并在同一次改动里更新本文。

## 分工

- **本机只做开发**：迭代功能、修 bug、跑检查，用[开发版](Knowledge/development/development-playbook.md#vora-agent-开发版)直接从源码运行验证。本机不打包、不上传发布文件。2026-12-09 起本机经代理（Shadowrocket TUN）往 GitHub 上传时，持续约 10 秒以上的连接会被断开，几十 MB 的文件传不上去；在 CI 里打包和上传都在 GitHub 自己的网络里完成。
- **CI 负责发版**：推送 `v<版本>` tag 触发工作流。检查跑在 macOS runner 上（插件检查要编译运行 macOS 原生组件）；打哪些目标由工作流的打包矩阵决定，0.1.9～0.1.13 只打 `mac-arm64`，0.1.14 起加回 `win-x64`（测试版）；`mac-x64` 在 `package.mjs` 里仍可用，恢复时在矩阵里加回。矩阵里任何一个任务失败都不会发布。没有打的平台，`update-feed` 上的文件保持原样，已安装的应用停在原来的版本。
- **少发版**：功能攒够、本机验证过再发。仓库 2026-12-10 起公开，托管 runner 不计额度；之前私有时组织的 Free 套餐额度被 macOS 的 10 倍计时耗尽，发布任务直接被拒，改回私有会重现这个问题。
- Mac 安装包默认未签名（ad-hoc）。证书配好并打开仓库变量 `VORA_SIGNED_RELEASES` 后，推送 tag 打出的 Mac 包都经过签名和公证，步骤见 [Mac 签名与公证](mac-signing.md)。0.1.8 及以前的 macOS 安装包不能在应用内更新（[KB-278](Knowledge/development/knowledge-base.md#kb-278未签名-macos-构建的应用内更新卡在正在准备重启)）：点「下载更新」会打开该版本的发布页，用户下载新 DMG 覆盖安装，profile 与数据保留。0.1.9 和 0.1.10 也一样，只给「下载安装包」（2026-12-25 用 0.1.9 → 0.1.10 实测）。之后的版本在应用内自动下载和替换，用户从 0.1.10 或更早的版本升级时要再手动装最后一次。

## 更新清单的签名密钥（只做一次）

应用只跟随用我们的密钥签过名的更新清单。第一次发版前由有仓库管理权限的人运行一次：

```sh
node vora/scripts/update-signing-key.mjs
```

它把私钥存进仓库密钥 `VORA_UPDATE_SIGNING_KEY` 和本机备份，把公钥写进 `vora/independent/brand.mjs`；提交公钥，备份转存到密码管理器。公钥为空时 `release-rules.mjs check` 拒绝发版；工作流在打包前先试签一次，密钥缺失或对不上就停下。

## 版本与最低可用版本

`vora/release.json` 只有四个字段：`version`、`minimumVersion`、`onboardingVersion` 和 `upstream`（只由上游同步改写）。每次发版都打工作流矩阵里的全部安装包目标，不再区分插件发布和安装包发布。

`minimumVersion` 是还能继续使用的最旧版本，低于它的安装副本打开后先更新。默认沿用上一版的值；只在后端接口不再兼容、需要立即修补的安全问题或旧版本会损坏数据时提高，并在这一版更新日志的头部写一行 `minimumVersionReason: <原因>`，原因会写进 GitHub 发布说明。`node vora/scripts/release-rules.mjs check` 执行这些规则，CI 的检查任务也先跑它：缺失、格式不对、高于 `version`、低于上一个 `v*` tag 的值，或提高了却没写原因，都会失败并说明原因。

### 让所有用户重走引导

`onboardingVersion` 是最近一次要求所有用户重走新手引导的版本，默认沿用上一版的值，更新的人直接进主界面。

用户要求这一版重走时，把它改成和 `version` 一样。更新后第一次打开，所有人都要重新走完问卷、选模式、接引擎和全屏引导，走完才能继续用；范围和细节见[更新后重走引导](onboarding/README.md#更新后重走引导)。它会打断每一个用户，只有用户明确要求才改，改之前复述影响范围。下一版不用改回来，原样沿用就不会再触发。

`release-rules.mjs check` 只接受上一版的值或这一版的版本号，打开时输出「everybody goes through the first-run pages again」。

## 发版前先问用户

2026-12-29 用户定：每次发版，在改版本号之前把下面几件事一起问一遍，得到答复再往下走。用户说这一版不做的，照常发版。

1. **亮点动画录了没有。** 更新卡片顶部要有动画展示这一版的变化（0.1.12、0.1.13 都没有录）。问录哪一个变化，按 [changelog/README.md](../packages/changelog/README.md#亮点动画) 录好再发。
2. **更新后的引导讲什么。** 问这一版讲哪几样、哪一样做成演示，按[更新后的引导](whats-new/README.md#以后每次发版)换掉上一份；只有小修小补时不换，保留的那一份不会再出现。
3. **更新卡片要不要放大。** 用户觉得现在的 320px 太小，尺寸和版式还没定，先出设计稿。做完后删掉这一条。
4. **要不要让所有用户重走新手引导。** 默认不重走；要的话按[上一节](#让所有用户重走引导)改 `onboardingVersion`。
5. **旧素材清了没有。** 本机只留当前版本的展示素材，规则见[展示素材只留一份](Knowledge/development/independent-client-updates.md#展示素材只留一份)。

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

CI 的机器没有装 `uv`，本地 AI 创作的检查在那里改用脚本自带的模拟核心；本机装了 `uv` 时跑的是真实核心，发现不了模拟核心的问题（0.1.15 因此第一次没过）。本机再用一个只有 `node` 的目录跑一次：

```sh
mkdir -p /tmp/vora-node && ln -sf "$(node -p process.execPath)" /tmp/vora-node/node
(cd vora && PATH=/tmp/vora-node:/usr/bin:/bin node scripts/check-win-aigc.mjs)
```

## 3. 定版本并推送 tag

改 `vora/release.json` 的 `version`，`minimumVersion` 和 `onboardingVersion` 按上节保持或提高（`upstream` 只由上游同步改写）；先跑 `node vora/scripts/release-rules.mjs check` 确认；按 [changelog/README.md](../packages/changelog/README.md) 新增 `vora/packages/changelog/entries/<版本>.md`。提交、打 tag 并推送；推送是对外动作，先向用户确认，用户明确要求发版时视为已确认：

```sh
node vora/scripts/changelog.mjs check
git add vora/release.json vora/packages/changelog && git commit -m "chore(release): <版本>"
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

检查约 5 分钟，mac-arm64 打包约 25 分钟（Intel 的 mac-x64 约 40 分钟）；每个打包任务打完就把自己的文件传到检查任务开好的草稿 release，发布任务只核对、改写更新清单与渠道文件并转正。打包失败时看任务日志里的 `Package` 步骤，必要时下载 `packaging-logs-<目标>` 产物（artifact 存储配额满时这一步会失败，不影响结果），看每一步的 `events.jsonl`：`ASAR integrity verification failed` 按 KB-274 对比 ASAR 与 `dsh/desktop-runtime.json` 的 `files`；插件静默不加载、界面只有官方外观按 [KB-277](Knowledge/development/knowledge-base.md#kb-277desktop-预装插件要进运行时解析表否则静默不加载) 诊断。

修复要提交成新的提交，版本号不变，再把 tag 移到新提交（改远端 tag 同样先向用户确认）：

```sh
git tag -d v<版本> && git push origin :refs/tags/v<版本>
gh release delete v<版本> -R rightkey-studio/vora-agent -y   # 检查通过后就有草稿；草稿要和新提交一起重建
git tag v<版本> && git push origin v<版本>
```

任务注解是 `The job was not acquired by Runner of type hosted` 时，是 GitHub 托管 runner 容量不足（2026-12-15 的 macOS arm64 排队 15 分钟后被取消），代码没问题：发布任务会跳过，直接 `gh run rerun <run-id>` 重跑整个运行，tag 不动。

检查和打包任务跑在 WarpBuild 的付费机器上，平时几秒就开始。一直停在 `queued` 时，先让用户看 WarpBuild 账户的余额；2026-12-30 充值后，排队的任务自己开始了，不用重跑。

上传中途失败（连接被重置之类）时直接在 Actions 页面重跑失败的任务：`stage` 复用草稿，跳过已完整上传的文件，替换残缺的；`finish` 发现缺文件或大小不符就停在草稿，不会发布。

## 5. 装到本机验收

发布完成后从版本 release 下载 `mac-arm64` 的 DMG，先从菜单退出 Vora Agent（关窗口不够），再覆盖安装：

```sh
osascript -e 'quit app "Vora Agent"'; pgrep -fl "Vora Agent"    # 没有输出才继续
gh release download v<版本> -R rightkey-studio/vora-agent -p '*mac-arm64*.dmg' -D /tmp/vora-release --clobber
MOUNT=$(hdiutil attach -nobrowse /tmp/vora-release/vora-agent-<版本>-mac-arm64*.dmg | awk -F'\t' '/\/Volumes\//{print $NF}')
rm -rf "/Applications/Vora Agent.app" && ditto "$MOUNT/Vora Agent.app" "/Applications/Vora Agent.app"
hdiutil detach "$MOUNT"
open -a "/Applications/Vora Agent.app"
```

始终从 `/Applications` 运行，不要直接打开挂载的 DMG 里的应用。验收分两部分：

- **已有数据**：本机 `~/.vora-agent` 的 profile 照常打开，会话与设置都在，设置「更新」里的当前版本是新版本。
- **全新目录**：按 [KB-279](Knowledge/development/knowledge-base.md#kb-279desktop-原生欢迎窗会挡住-vora-登录舞台) 的方法，`HOME` 与 `--user-data-dir` 都指向空的临时目录启动安装版，首屏是 Vora 登录舞台，全部预装插件都已加载。

**应用内更新**：已装上一个独立客户端版本的 Vora Agent 会在窗口打开 10 秒后自己发现新版本。它在后台下载，下载好后右下角弹出更新卡片，点「立即重启」后整个应用换成新版本。0.1.10 及以前的未签名 Mac 版只提示「下载安装包」，覆盖安装即可。要在推进更新源前验证，可以用本地镜像：用 `gh release download` 把更新包、安装包和本平台的 `manifest-<平台>-<架构>.json` 下到一个目录，把清单里的地址改成镜像地址（改过的清单要重新签名，测试副本换成测试公钥，做法见更新机制方案第 4 步的走查），用 `python3 -m http.server` 托管，再以 `VORA_AGENT_UPDATE_FEED_URL=http://127.0.0.1:<端口>/` 启动安装版。

再按[合并前的真机验收](upstream-sync.md#合并前的真机验收)逐项核对本次改动涉及的部分。验收发现问题时，修复后发下一个版本；已经发布的版本号不复用。

## 6. 发布后核对

```sh
gh release view v<版本> -R rightkey-studio/vora-agent --json isPrerelease,assets -q '.isPrerelease, (.assets[].name)'
gh release download update-feed -R rightkey-studio/vora-agent -p manifest-darwin-arm64.json -O - | head -3   # version 是新版本
gh release download update-feed -R rightkey-studio/vora-agent -p manifest-win32-x64.json -O - | head -3      # 打了 Windows 时才有，也是新版本
gh release download update-feed -R rightkey-studio/vora-agent -p nightly-mac.yml -O - | head -3              # 给 0.1.8 及以前的旧版本
git status -sb                                                                                               # 仍是 "## main...origin/main"
```

版本 release 是预发布，有这次每个目标的安装包、更新压缩包、blockmap 和校验和。`update-feed` 里这次打了的平台和架构各有一份 `manifest-<平台>-<架构>.json`，指向新版本；对应的 `nightly-mac.yml`（macOS）与 `nightly.yml`（Windows）也是新版本，只给 0.1.8 及以前的安装包用。没打的平台保持上一次的内容：0.1.9 没有 Windows，`nightly.yml` 仍是 0.1.8，也没有 `manifest-win32-x64.json`。

## 本机打包

`node vora/scripts/package.mjs mac-arm64` 在本机仍然可用，只用于排查打包问题。本机打出的文件不上传：发布只走 CI，保证发布的产物来自 tag 指向的提交和干净的构建环境。

## 已知缺口

- **未签名 Mac 版的自动更新还没在普通用户的 Mac 上测过**：开发机的 Gatekeeper 是关的，在它上面 0.1.11 → 0.1.12、0.1.12 → 0.1.13 都更新成功（2026-12-29 核对更新记录）。给团队以外的人用之前，仍要在一台没关 Gatekeeper 的 Mac 上从安装走到更新完成。仓库是公开的，提交前确认没有密钥、本机路径、内部地址和不能公开的参考资料。
- **发布前没有自动的升级演练**：更新方案要求推进 `update-feed` 前用上一个正式版实际跑一遍「下载、替换、启动、回退」，发布脚本还没做；目前靠第 5 步的人工验收。
- **清单签名密钥只能有一把**：私钥在仓库密钥 `VORA_UPDATE_SIGNING_KEY` 和生成它的电脑的 `~/.config/vora-agent/update-signing-key.pem`。两处都丢了，已安装的应用就再也收不到更新，只能手动重装。
- **Windows 是测试版**：0.1.14 起随 Mac 一起发，安装包未签名，可能出现 SmartScreen 提示。0.1.14 及以前的独立客户端仍需手动覆盖安装一次，含更新助手的版本支持[重启更新](Knowledge/development/independent-client-updates.md#windows-替换流程)。Windows 上用隔离的 NSIS 测试包验证了静默覆盖和自动启动，尚未用两个正式发布的独立客户端版本走完升级流程。`Vora independent Host` 工作流里的 Windows 任务不挡发版。
- **校验和文件只留一个平台的**：两个打包任务都上传同名的 `SHA256SUMS.txt` 和 `checksums.json`，后完成的盖掉先完成的，0.1.14 里只有 Windows 的。GitHub 发布页每个文件自带的 SHA-256 是全的，更新清单里的也不受影响。
- **Windows 打包失败时会卡在上传诊断文件**：`packaging-logs-win-x64` 要传整个构建目录，2026-12-29 传了近半小时没完。看到失败就取消这次运行，日志随即可读。
- **不发 Intel Mac**：三个目标都在 CI 上打成过（`win-x64` 首次是 2026-12-10 的 0.1.3），但托管的 Intel runner 慢，`mac-x64` 的打包冒烟测试会在 LibreOffice 单次转换的 60 秒上限、或 `prepare:dsh` 处超时，0.1.3 因此卡在草稿。恢复 `mac-x64` 前先解决这个超时。任何目标失败，整个版本都不发布。
