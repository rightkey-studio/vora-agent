# Vora Agent 发行：仓库、品牌、版本与更新

本文记录当前发行方式。独立客户端改造的安装包、运行时与旧数据切换条件见[迁移计划 M6](Knowledge/development/independent-client-migration.md#m6-用户数据迁移安装与发行切换)。

本文是 Vora Agent 仓库结构、换品牌边界、版本号和更新发布的真源。合并上游的操作步骤见[跟进上游](upstream-sync.md)，每一处上游改动见 [UPSTREAM_CHANGES.md](../UPSTREAM_CHANGES.md)。

## 1. 不变量

1. **上游合并要便宜**。上游文件尽量不碰，必须碰的改动集中、登记、可由 `check-upstream-changes.mjs` 机器核对。
2. **与官方 DeepSeek Harness 共存**。应用 ID、用户数据目录、Harness 主目录、URL 协议、安装包名和更新源全部分开，两个应用装在同一台电脑上互不影响。
3. **外壳和运行时一起发版**。上游的 Electron 外壳与 `app.asar/dsh` 运行时在同一个安装包和更新包里，沿用不拆。
4. **只改用户看得见的品牌**。`@deepseek-ai/*` 包名、`DSH_*` 环境变量、内部 ID 不动。
5. **许可与商标**。上游 MIT（Copyright DeepSeek），根目录 `LICENSE` 与 `THIRD_PARTY_NOTICES.md` 原样保留。按上游 BRAND_GUIDELINES，可以说明「基于 DeepSeek Harness 构建」，但不用它的名称和鲸鱼标识作为我们的产品，不暗示官方背书。

## 2. 仓库

`rightkey-studio/vora-agent`（2026-12-10 起公开）是上游仓库的完整拷贝，不是 GitHub 的 fork。上游 remote 只用于拉取，push 地址禁用。

- `vora/`：产品工作区（原 dsh-plugins，2026-12-08 不带历史迁入，旧历史留在本地的 dsh-plugins 仓库）、文档、品牌素材、打包与发布脚本、`release.json`。它是独立的 npm 工程，Node 版本见 `.node-version`；上游 pnpm workspace 不包含它。
- `.github/README.md` 是仓库首页，`.github/README.en.md` 是它的英文版，两份同步修改；配图在 `vora/brand/readme/`。`.github/workflows/vora-*.yml` 是我们的工作流；上游工作流文件保留，由 `vora-disable-upstream-workflows.yml` 在仓库里停用，Dependabot 配置已删除。
- 迁入时排除：`.harness/`、Eva 官网 `apps/eva-site/`（含鲸鱼素材，官网不在本仓库范围）、`references/cindy` 与 `references/dsh-remote-web-ui` 两份上游快照、含鲸鱼标识与来源不明参考图的 `references/research/eva-pet-study`、`eva-site-accent`、`eva-site-cindy`。本机路径和用户名已从迁入内容中去掉。

## 3. 换品牌

`apps/desktop/src/product-brand.ts` 是所有产品身份的唯一来源，主进程和打包脚本都读它：

| 项目 | Vora Agent | 官方 DSH |
| --- | --- | --- |
| 产品名 | Vora Agent | DeepSeek Harness |
| 应用 ID | `studio.rightkey.vora-agent`（发布后不可改） | `com.deepseek.harness` |
| 用户数据 | `~/Library/Application Support/Vora Agent` | `…/@deepseek-ai/dsh-desktop` |
| Harness 主目录 | `~/.vora-agent`（未设 `DSH_HOME` 时） | `~/.dsh` |
| URL 协议 | `vora-agent://` | `dsh://` |
| 安装包 | `vora-agent-<版本>-<平台>…` | `deepseek-harness-…` |

外壳文案在 8 种语言的字典里统一把产品名替换掉，不逐条改译文。关于面板和关于对话框加一行「基于 DeepSeek Harness <dsh 版本> 构建 · 部分设计参考 Cindy」。应用图标与托盘图标由 `vora/scripts/render-brand-assets.mjs` 生成，来源是 `vora/brand/` 里的两张头像。

新建的 profile 在上游 Web 模板之后启用首发预装插件（名单见[系统架构 §1](Knowledge/architecture/system-architecture.md#1-插件分层与交付)）。插件以 tarball 进入运行时包集合，随安装包离线安装；预装插件依赖的安装脚本由 `PRODUCT_RUNTIME_BUILD_DECISIONS` 逐个决定，pnpm 拒绝任何未登记的脚本。插件的 `dependencies` 只能放服务端代码真正 import 的包：客户端由 `build:clients` 打包进 `dsh/client.js`，只给客户端用的库放 `devDependencies`，否则会被装进运行时。

不接 DeepSeek 的强制更新策略服务。上游的终端命令（macOS 的 `/usr/local/bin/dsh`）仍由用户在应用里主动安装，与官方 DSH 争用同一个命令，首版是否保留、改用什么名字尚未决定。

## 4. 版本

- 产品版本在 `vora/release.json` 的 `version`，从 `0.1.0` 开始，用于安装包、`app.getVersion()` 和更新清单。
- `minimumVersion` 是还能继续使用的最旧版本，规则见[更新与更新日志](features/updates.md#1-版本)。预装插件打包时都盖上产品版本号。
- `onboardingVersion` 是最近一次让所有用户重走新手引导的版本，规则见[发布手册](release.md#让所有用户重走引导)。
- `release.json` 的 `upstream` 记录所基于的上游 tag 与 commit，只由上游同步改写。`app.asar/dsh` 里的运行时和外壳 `package.json` 保持上游版本号；上游的「构建版本必须延伸 dsh 版本」校验对产品版本放行。
- 只跟上游的 rc 与正式版 tag。

## 5. 更新日志

每个版本一条给用户看的更新日志，放在 `vora/packages/changelog/entries/`，随应用一起打包：应用里更新后弹一次，设置里能看全部；GitHub 发布说明也以它开头。格式见 [changelog/README.md](../packages/changelog/README.md)，机制见[更新与更新日志](features/updates.md)。发布说明下方接着写所基于的上游 tag 与 commit、未签名安装提示，再附 GitHub generate-notes 按 PR 生成的变更（`.github/release.yml` 分组，PR 标题用约定式前缀加中文，`vora-pr-title.yml` 检查并打标签）。

## 6. 打包与发布

- `node vora/scripts/package.mjs <mac-arm64|mac-x64|win-x64>` 用 Vora 自己依赖的 electron-builder 打包，默认未签名；`--signed` 用 Developer ID 证书签名并提交 Apple 公证，见 [Mac 签名与公证](mac-signing.md)。
- 发版只走 GitHub Actions：推送 `v<版本>` tag 后，`vora-release.yml` 先在 macOS runner 上跑检查，再打矩阵里的全部安装包目标（0.1.14 起是 `mac-arm64` 和 `win-x64`，见[发布手册](release.md#分工)），每个打包任务直接把自己的文件传到草稿 release（`publish-release.mjs stage`），最后由 `publish-release.mjs finish` 核对文件、改写更新清单与渠道文件并转为预发布版本。不经过 workflow artifact：一个安装包就占满私有仓库的 artifact 存储配额。本机只做开发和验证，不打包上传，步骤见[发布手册](release.md)。
- 更新源地址 `https://github.com/rightkey-studio/vora-agent/releases/download/update-feed/`。滚动的 `update-feed` 发布里，每个发过的平台和架构一份 JSON 清单 `manifest-<平台>-<架构>.json`（`version`、`minimumVersion`、`releasedAt`、整包更新用的 `package`、手动安装用的 `installer`、最近的更新日志 `changes`、亮点动画 `media` 和签名 `signature`），由独立客户端的 `apps/desktop/updater.mjs` 读取；字段与校验在 `apps/desktop/update-manifest.mjs`。同一处还放 electron-updater 的 `nightly-mac.yml`（两种 Mac 架构合并）和 `nightly.yml`，只给 0.1.8 及以前的安装包升级到独立客户端用。条目都用绝对地址指向对应版本发布里的文件。不依赖 GitHub API 的「最新版本」语义和速率限制，更新源也能整体换到别的存储。
- 所有构建都带更新源，包括未签名构建。`VORA_AGENT_UPDATE_FEED_URL` 只用于对本地镜像验证更新。

### 更新的已知限制

- **曾是私有仓库**：私有时发布附件不能匿名下载，已安装的应用请求渠道文件得到 404（2026-12-09 用 0.1.0 实测）。2026-12-10 公开后附件可匿名下载；0.1.10 及以前的 macOS 版仍因未签名不能在应用内更新（KB-278）。
- **macOS 未签名**：ad-hoc 签名的指定要求（designated requirement）是旧应用自己的 cdhash，新版本不可能满足，Squirrel.Mac 不会接受。2026-12-09 用本地镜像实测 0.1.0 → 0.1.1：检测到新版本、点「新版本」后完整下载到 `~/Library/Caches/vora-agent-updater/pending/`，之后停在「正在准备重启…」，不报错也不重启。未签名的 Mac 用户只能下载新 DMG 覆盖安装（已验证可用，profile 与数据保留）。0.1.8 起，未签名的 macOS 安装包点「下载更新」直接打开该版本的发布页，不再进入必定失败的应用内安装（`VORA-PATCH(manual-installer)`，打包时写入 `voraUnsigned`）；更早的安装包仍会卡住，只能手动下载 DMG。0.1.10 之后的独立客户端用自己的脚本替换，不经过 Squirrel，未签名也在应用内更新，见[更新机制方案](Knowledge/development/independent-client-updates.md)。Windows 未签名可以更新，会有 SmartScreen 提示，尚未实测。
