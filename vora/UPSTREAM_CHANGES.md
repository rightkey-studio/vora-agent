# 上游改动登记

本仓库是 DeepSeek Harness 的完整拷贝，`vora/`、`.github/README.md` 与 `.github/workflows/vora-*.yml` 之外的文件都属于上游。对上游文件的每一处改动都必须在下表登记，并在代码旁写 `VORA-PATCH(<id>)` 标记；二进制素材和删除的文件放不下标记，在「文件」列注明「（无标记）」。`node vora/scripts/check-upstream-changes.mjs` 核对三件事：每个标记都已登记，每个登记的 id 都还有标记或列出的文件，与基于的上游 tag 相比没有未登记的改动文件。

合并上游新版本时按本表逐条核对；冲突只应出现在这些位置。

| id | 文件 | 改了什么，为什么 |
| --- | --- | --- |
| brand-module | `apps/desktop/src/product-brand.ts`（新增） | 产品名、应用 ID、协议、Harness 主目录、更新源、预装插件、致谢文案的唯一来源，打包脚本与主进程都读它 |
| product-environment | `apps/desktop/src/product-environment.ts`（新增）、`apps/desktop/src/main.ts` | 主进程第一条 import：未设 `DSH_HOME` 时用 `~/.vora-agent`，与官方 DSH 的 `~/.dsh` 分开 |
| product-version | `apps/desktop/scripts/product-release.mjs`、`apps/desktop/scripts/product-release.d.mts`（新增）、`apps/desktop/scripts/desktop-build-version.mjs` | 安装包、更新源与 `app.getVersion()` 用 `vora/release.json` 的产品版本；外壳与 dsh 运行时仍是上游版本 |
| builder-identity | `apps/desktop/scripts/electron-builder-config.mjs`、`desktop-package-environment.mjs`、`package-target.ts`、`smoke-packaged-runtime.ts` | 产品名、应用 ID、协议、安装包文件名；`extraMetadata.productName` 让 userData 与日志目录随产品名 |
| locale-brand | `apps/desktop/src/locale.ts` | 8 种语言的外壳文案把上游产品名替换为产品名，一处替换，不逐条改译文 |
| about | `apps/desktop/src/main.ts` | 关于面板与关于对话框显示产品名，并加一行「基于 DeepSeek Harness <dsh 版本> 构建 · 部分设计参考 Cindy」 |
| update-feed | `apps/desktop/scripts/electron-builder-config.mjs`、`apps/desktop/src/main.ts` | 所有构建（含未签名）都带产品更新源与 macOS ZIP；`VORA_AGENT_UPDATE_FEED_URL` 只用于对本地镜像验证更新 |
| no-policy | `apps/desktop/scripts/electron-builder-config.mjs`、`apps/desktop/scripts/desktop-package-environment.mjs` | 不接 DeepSeek 的强制更新策略服务：`PRODUCT_MANDATORY_UPDATE_POLICY` 为 false 时打包不解析、不写入策略配置；策略模块本身不改 |
| preinstall | `apps/desktop/scripts/prepare-package-set.ts`、`apps/desktop/src/project-manager.ts`、`packages/boot/app-boot/src/profile.ts` | 预装插件的 tarball 进入运行时包集合，新 profile 在 web 模板之后启用它们；插件恢复仍回退到裸模板。运行时解析表保留从安装目录解析到、但不在 dsh 依赖图里的 bundle，否则插件导入时找不到包。运行时 `allowBuilds` 追加预装插件依赖的安装脚本决定（`PRODUCT_RUNTIME_BUILD_DECISIONS`），pnpm 拒绝任何未登记的脚本 |
| native-welcome | `apps/desktop/src/main.ts`、`apps/desktop/tsdown.config.ts`、`apps/desktop/tests/workspace-startup.spec.ts`（由 `welcome-startup.spec.ts` 改写）、`apps/desktop/src/ipc.ts`、`apps/desktop/src/preload-app.ts`、`apps/desktop/src/locale.ts`、`apps/desktop/scripts/electron-builder-config.mjs`、`apps/desktop/tsconfig.json`、`tsconfig.client.json`、`apps/desktop/tests/preload-app.spec.ts`、`apps/desktop/tests/preload.e2e.ts`、`apps/desktop/tests/shell-theme.spec.ts`；删除（无标记）：`apps/desktop/src/welcome-window.ts`、`apps/desktop/src/welcome-api.ts`、`apps/desktop/src/preload-welcome.ts`、`apps/desktop/src/client/welcome.tsx`、`apps/desktop/src/client/WelcomePage.tsx`、`apps/desktop/src/client/styles.d.ts`、`apps/desktop/renderer/welcome.html`、`apps/desktop/renderer/welcome.css`、`apps/desktop/renderer/assets/welcome-brand.svg`、`apps/desktop/tsconfig.client.json`、`apps/desktop/tests/welcome-startup.spec.ts`、`apps/desktop/tests/welcome-window.spec.ts`、`apps/desktop/tests/welcome-renderer.client.spec.tsx`、`apps/desktop/tests/welcome-flow.e2e.ts` | 不要上游的原生欢迎窗（DeepSeek 登录与「添加 API Key」）。上游在既没登录 DeepSeek 也没配 API Key 时先开这个窗口、不进工作区，退出 DeepSeek 登录或会话失效时再弹回来，挡住了工作区里的 Vora 登录舞台。现在启动直接进工作区，Vora 登录舞台是唯一入口（可暂不登录），API Key 由 dsh-vora 在新对话输入框下的卡片引到设置的模型页。欢迎窗的窗口、preload、页面、文案和测试整体删除；`welcome-backend.ts` 是主进程读账号、语言、主题和 API Key 状态的通道，保持原样。`lib/welcome/design-platform.css` 仍是外壳对话框的样式来源，改为构建时直接拷贝，路径不变 |
| builder-exclusions | `apps/desktop/scripts/runtime-file-policy.ts` | 运行时封存清单省略 electron-builder 默认丢弃的文件名（`.gitkeep`、`.npmignore` 等，直接读它的 `excludedNames`），否则安装包的 ASAR 完整性校验失败。上游自己的依赖里碰巧没有这类文件，预装插件的依赖有 |
| hooks-scope | `lefthook.yml` | 提交钩子的 oxlint 自动修复与空白检查不作用于 `vora/`：插件工作区有自己的规则与 `npm run check`，上游的 `--fix` 会悄悄改写迁入的插件脚本 |
| icons | （无标记）`apps/desktop/resources/icon.png`、`icon-macos.png`、`icon-windows.png`、`tray-windows.ico`、`apps/desktop/installer/assets/*.png` | 由 `vora/scripts/render-brand-assets.mjs` 从 `vora/brand/` 生成；合并冲突时取我们的版本并重跑脚本。上游 `resources/icon*.svg` 不进安装包，保持原样 |
| agents-entry | `AGENTS.md`（`CLAUDE.md` 是它的软链接） | 开头一段把 Agent 引到 `vora/AGENTS.md` 与本登记表；上游的说明保持原样 |
| upstream-automation | （无标记）`.github/dependabot.yml`（删除） | 依赖升级只随上游版本进入；Dependabot 会让我们的依赖偏离上游锁文件。上游工作流文件保留，在仓库设置里停用（见 `vora-disable-upstream-workflows.yml`） |
