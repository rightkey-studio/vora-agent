# 跟进 DeepSeek Harness 上游

Vora Agent 是 DeepSeek Harness（DSH）的分叉。上游文件保持原样，改动只出现在 `vora/` 和登记过的 `VORA-PATCH` 位置（[UPSTREAM_CHANGES.md](../UPSTREAM_CHANGES.md)），所以合并上游新版本时冲突只应出现在登记表列出的文件里。

## 跟哪些版本

只跟 rc 和正式版 tag（`dsh-v<主>.<次>.<修订>` 与 `-rc.<n>`），不跟 alpha、beta 和 main 上的提交。`vora/release.json` 的 `upstream` 记录当前基于的 tag 与 commit，`node vora/scripts/upstream-next-tag.mjs` 打印下一个应合并的 tag（已是最新时 `tag=` 为空）。

## 自动流程

1. [vora-upstream-sync](../../.github/workflows/vora-upstream-sync.yml) 每天检查一次，也可手动指定 tag 运行。有新 tag 时在 `sync/<tag>` 分支上合并，更新 `vora/release.json`，开 PR。
2. 合并有冲突时不开 PR，改开一个 issue 列出冲突文件，按下面的「手动合并」处理。
3. [vora-upstream-gate](../../.github/workflows/vora-upstream-gate.yml) 在 PR 上检查：改动登记完整、主进程类型检查通过、插件检查通过、macOS 应用能带着预装插件组装出来。
4. PR 用 merge commit 合并，不要 squash：下次同步需要上游提交作为父提交，否则会重复冲突。

## 手动合并

```bash
git remote add upstream https://github.com/deepseek-ai/deepseek-harness.git
git remote set-url --push upstream DISABLED
git fetch upstream --tags
git switch -c sync/<tag>
git merge --no-ff <tag>
```

逐个解决冲突，原则是：

- 上游的改动全部保留，再把登记表里对应 id 的改动重新放回去，标记和登记不变。
- 冲突落在登记表以外的文件，说明有未登记的改动，先查清来源再处理。
- 图标与安装器图片（登记 id `icons`）取我们的版本，再运行 `node vora/scripts/render-brand-assets.mjs` 重新生成。
- 上游改了预装、版本、打包配置相关的接口时，优先调整 `product-brand.ts` 等我们自己的文件去适配，不扩大对上游文件的改动。
- 原生欢迎窗（登记 id `native-welcome`）已整体删除，见下一节。

### 原生欢迎窗

上游 Desktop 在既没登录 DeepSeek、也没配 API Key 时先开一个原生欢迎窗，不进工作区。Vora Agent 不要它：启动直接进工作区，工作区里的 Vora 登录舞台是唯一入口。合并时按冲突类型处理：

- 上游改了已删除的欢迎窗文件（`welcome-window.ts`、`welcome-api.ts`、`preload-welcome.ts`、`src/client/`、`renderer/welcome.*`、`welcome-*` 测试）：git 报 modify/delete 冲突，保持删除（`git rm`）。只有 `welcome-backend.ts` 和 `welcome-host.spec.ts` 保留，照常合并上游。
- `main.ts`：上游加回或改动 `welcomeWindow`、`showWelcome`、`needsWelcome` 相关逻辑时，不接这部分。`openInitialWindow` 应用语言和主题后直接 `enterWorkspace()`；账号监听只负责打开浏览器登录、登录失败时聚焦窗口，DeepSeek 退出登录或会话失效都不开别的窗口。
- `locale.ts`：上游新增或改动 `welcome*` 文案时不接。上游往欢迎文案附近插入新文案，冲突会落在每种语言的同一位置，保留新文案、去掉 `welcome*` 即可。
- `tsdown.config.ts`：外壳对话框读的 `lib/welcome/design-platform.css` 改为构建时直接拷贝。上游往原来的 vite 欢迎页构建里加了新的共享资源时，要改成同样的拷贝。目录名 `lib/welcome` 保持不变，主进程和更新打包脚本都按这个路径找样式。
- 上游以后如果给原生欢迎窗加新功能，例如新的登录方式，先判断 Vora 登录舞台是否需要对应能力，不把欢迎窗加回来。

`apps/desktop/package.json` 里的 `vite` 开发依赖只给原来的欢迎页构建用，现在已经用不到。为了不让锁文件和上游分叉，这个依赖保留不删。

解决后更新 `vora/release.json` 的 `upstream`，运行 `node vora/scripts/check-upstream-changes.mjs`，推送分支并开 PR。

## 上游单元测试的基线

上游的 Desktop 单元测试有一部分断言官方品牌，在本仓库按设计失败，门禁不运行它们。基于 `dsh-v0.2.2-rc.5`、删除原生欢迎窗之后，`pnpm exec vitest run apps/desktop/tests` 有 13 个文件、83 个用例失败，全部属于下面四类：

| 原因 | 测试文件 |
| --- | --- |
| 产品名、安装包名与版权行 | `main-startup`、`tray`、`locale`、`quit-confirmation`、`background-notice`、`macos-signature`、`windows-update-publisher`、`installer-packaging`，以及 `fatal-recovery` 的快照 |
| 不接 DeepSeek 的强制更新策略 | `desktop-package-environment`、`desktop-policy-environment`、`installer-packaging` |
| 未签名构建也带更新源 | `desktop-channel-version` |
| 包集合必须含预装插件 tarball | `prepare-package-set` |

合并上游后重跑这组测试：失败落在表外的文件或原因，才说明合并带来了问题。

## 合并前的真机验收

门禁通过只说明能构建。合并前在 macOS 上用 `node vora/scripts/package.mjs mac-arm64` 打出安装包，安装后核对：

- Dock、菜单、关于窗口显示 Vora Agent 与图标，关于窗口有「基于 DeepSeek Harness <版本> 构建」一行，版本号是产品版本。
- 数据在 `~/.vora-agent` 与 `~/Library/Application Support/Vora Agent`，不碰官方 DSH 的 `~/.dsh`。
- 新 profile 启用全部预装插件，登录舞台、主题、伙伴、语音和各产品入口能打开。
- 「检查更新」请求的是 Vora Agent 自己的更新源。

## 发布

合并后改 `vora/release.json` 的 `version`，打 `v<版本>` tag 推送，由 [vora-release](../../.github/workflows/vora-release.yml) 构建并发布预发布版本。
