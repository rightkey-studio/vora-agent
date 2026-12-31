# Vora 独立 Host

[迁移计划 M1](../docs/Knowledge/development/independent-client-migration.md#m1-独立-host-与可发行的运行时)对应的构建和运行检查。使用 [runtime-lock.json](runtime-lock.json) 批准的 DSH 提交、Node.js 26.9.0、pnpm 11.28.5、[内容解析器](../packages/app-content/resolver/go.mod)指定的 Go 版本和 Vora 工作区依赖。构建需要 Git 和 tar，不需要本仓库的历史。下载 DSH 源码、安装和编译依赖需要本机缓存或网络。Host 测试使用固定响应模型和模拟账号。

## 构建与验证

[双平台工作流](../../.github/workflows/vora-independent-host.yml)在 macOS arm64 和 Windows x64 上分别运行。手动执行时，用两个全新的绝对路径替换下文的 ENGINE 和 RUNTIME。运行时目录放在仓库外。Windows 目标参数使用 `win-x64`。

```text
runtime-lock.json -> engine-source.mjs（下载）-> export.mjs -> ENGINE
                                |
                   Host libraries + host-entries.mjs
                                |
profile + plugins ----------> build.mjs -> RUNTIME -> verify.mjs -> tests/smoke.mjs
```

在项目根目录运行以下命令。

```sh
npm ci --prefix vora
node vora/independent/export.mjs ENGINE
```

本仓库不保存 DSH 源码。[engine-source.mjs](engine-source.mjs) 按提交号从 DSH 的 GitHub 仓库下载，只取那一个提交（约 50 MB），连不上时改用本公司的仓库。提交号由全部文件的内容算出，下载的内容不符时 Git 会拒绝。下载结果留在 `vora/.build/engine-source`，以后直接使用，也能离线构建；删掉这个目录会重新下载。

在 ENGINE 中编译上游。导出程序跳过上游文档别名和测试链接。原生模块需要平台编译工具。

```sh
pnpm install --frozen-lockfile --ignore-scripts
node --import tsx/esm native/system/scripts/build.ts --host-addon-only
node --import tsx/esm scripts/compile-referenced-projects.ts host-libraries
```

返回项目根目录执行以下命令。

```sh
node vora/independent/host-entries.mjs ENGINE
node vora/independent/build.mjs ENGINE RUNTIME mac-arm64
node vora/independent/verify.mjs RUNTIME
node --test vora/independent/profile/generate.test.mjs vora/independent/verify.test.mjs vora/independent/tests/verify-host.test.mjs
node vora/independent/tests/smoke.mjs RUNTIME
```

macOS 交叉构建 Windows 目录时，在 build.mjs 之前运行 `node vora/independent/windows-deps.mjs ENGINE`。该命令下载五个 npm 包并核验锁文件的 SHA-512。Windows 启动验收在原生 Windows 上执行。

## 运行约束

1. [Profile](profile/README.md)声明基础包和 Vora Host，目前不预装插件（[构建方式](plugins/README.md)）。安装清单是上游解析依赖的起点。Host 在独立的 `profiles/vora-desktop` 目录写入根配置。旧版 Profile 保留原样。
2. [启动入口](boot.mjs)的 `start({ home, port })` 每个进程调用一次。home 必须是独立的绝对路径。默认端口为零，系统分配回环端口。生产入口没有客户端页面。测试在验证页面缺失后注册临时认证入口。
3. Node 构建使用上游四个混合包的 Host 配置。只复制 CLI 的 Profile 启动文件。保留协议、预设、Host 子路径和原生依赖。移除浏览器导出、前端模板及空的消息引用注册。消息引用交互归 M4。
4. `runtime.json` 记录上游来源、依赖版本和许可证、平台、锁文件与文件摘要。[文件筛选](runtime-files.mjs)排除第三方包的 TypeScript 文件、源码映射和 Domino 测试资源。复用已有运行时时先验证原摘要，再对裁剪后的新副本计算摘要。macOS 在签名后重新计算摘要。构建失败时保留错误并停止。重新构建须使用新目录。
5. [产物检查](verify.mjs)检查模块声明、入口、官方前端副本、原生文件和协议资源。[运行检查](tests/smoke.mjs)拒绝从运行时外部加载模块。两个进程使用同一临时数据目录并验证续聊。macOS 使用系统沙箱限制写入。Windows CI 使用一次性运行器和临时用户目录。

## 桌面目录验证

使用同一目标平台的 Electron 44.7.0。安装源位于前文 ENGINE 目录。先从 ENGINE 执行 `node apps/desktop/node_modules/electron/install.js`。然后返回仓库根目录。DIST 表示 ENGINE 下的 `apps/desktop/node_modules/electron/dist` 绝对路径。WINDOW 使用全新的独立目录。macOS 编译原生窗口自检需要 Node.js 开发头文件和系统编译工具。

```sh
node vora/independent/desktop.mjs RUNTIME DIST WINDOW
node vora/independent/desktop-test.mjs WINDOW
```

目录安装用于验证。测试程序使用临时数据和模拟模型，退出后删除测试数据。原生面板和定向菜单测试需要设置环境变量 `VORA_NATIVE_CI=1`。主进程、Host 和页面的职责分别见[桌面入口](../apps/desktop/README.md)、[Host 通信](../apps/host/README.md)和[任务页面](../apps/client/README.md)。

## 独立页面验收

`node vora/independent/visual.mjs vora/output/m3` 使用 `vora/package.json` 里的 Playwright 和无头 Chromium，缺浏览器时在 `vora/` 下运行 `npx playwright install chromium-headless-shell`。可用 `VORA_CHROMIUM` 指定 Playwright 的浏览器文件。页面运行真实构建产物，浏览器内的固定响应只覆盖测试用的 Host 操作。脚本拦截外部请求，使用临时浏览器数据。

每组窗口保存截图。运行结束后查看 `measurements.json` 和旧版 Vora 的相同页面。真实进程通信、授权、草稿落盘和重连由安装目录测试覆盖。

## M4 验证

在仓库根目录运行。RUNTIME 指上文生成的独立运行时绝对路径。每个测试自行建立临时用户目录。

```sh
node vora/apps/client/conversation/host-smoke.mjs RUNTIME
node vora/packages/runtime-adapter/project-smoke.mjs RUNTIME
node vora/apps/host/automation/smoke.mjs RUNTIME
node vora/independent/mcp-test.mjs RUNTIME
node vora/independent/task-visual.mjs RUNTIME vora/output/m4
```

最后一条命令同样需要无头 Chromium。可以通过 VORA_CHROMIUM 指定可执行文件。它使用真实 Host、固定模型和浏览器内的桌面接口替身。窗口权限与原生浏览器隔离使用 desktop-test.mjs 验证。

### 打包工具的补丁

`npm ci --prefix vora` 装完依赖后由 patch-package 打上 [patches/](../patches) 里的两个补丁，打不上就报错停下。两个补丁都来自 DSH：`app-builder-lib` 允许 DMG 使用体积更小的 `ULMO` 格式，`@electron/osx-sign` 不再跟着符号链接把同一个文件重复签名，macOS 签名更快。升级 electron-builder 时要重新核对。

### Windows 打包与校验

桌面快捷方式使用 EXE 内嵌图标，主窗口从 `app.asar` 加载 `icon.png`。两处都使用 [Windows 图标](../brand/icon-windows.png)，白色圆角底板铺满画布。macOS 保留底板四周的留白和阴影。更换头像后，在 `vora/` 下运行 `node scripts/render-brand-assets.mjs` 重新生成两版图标。

Windows 新装和升级时，[NSIS 安装脚本](windows-shortcut.nsh)将开始菜单快捷方式的默认图标索引 0 改为 EXE 的图标组资源 ID 1（`Vora Agent.exe,-1`）。它保留应用 ID、启动参数和自定义图标，不恢复用户已删除的快捷方式。升级 electron-builder 时要核对新 EXE 的图标组编号，并从旧版升级后检查任务栏实际显示的尺寸（[KB-427](../docs/Knowledge/development/knowledge-base.md#kb-427windows-桌面和任务栏图标同时偏小)）。

Windows 打包机需要 .NET Framework 4.x 的 `Framework64\v4.0.30319\csc.exe`。`afterPack` 将 [windows-update.cs](windows-update.cs) 编译到 `resources/windows-update.exe`。产物检查要求该文件存在且非空。`node --test vora/independent/verify-installer.test.mjs` 在 Windows 上实际运行助手，检查退出顺序、安装参数、校验失败和重新启动。

Windows x64 本地验收使用 Visual Studio 2022 的「使用 C++ 的桌面开发」工作负载、Windows SDK 和 PATH 中的 CMake（实测 3.31.10）。先准备本页的构建依赖，并运行 `npm ci --prefix vora`，打包工具 electron-builder 及其补丁都在里面。首次打包会从 GitHub 拉取固定提交的 sherpa-onnx、CMake 依赖、speech.cpp 和 NSIS 工具。缺少生成器时确认已安装 VS 2022 的 x64 编译器，下载失败时检查代理和网络后重试。

在仓库根目录运行 `node vora/scripts/package.mjs win-x64`，electron-builder 会下载与引擎同版本的 Electron。要用现成的 Electron 时加 `--electron-dist <目录>`。已有与当前上游提交一致的运行时可追加 `--runtime vora/.build/independent/win-x64/runtime`。关闭正在使用构建目录的程序，使用 `--output` 指定全新的专用产物目录，打包会清空该目录。程序会重新复制 npm 包，替换旧识别库，加载原生插件并校验 `win-unpacked`。命中 `cached recognizer contains espeak-ng` 时移走 `vora/.build/speech/` 内对应版本的 `*-no-tts-win32-x64-sherpa-onnx-c-api.dll` 后重建。

用 `node vora/independent/verify-installer.mjs 产物目录` 复核更新清单和校验和。另用 7-Zip 将 NSIS 安装程序中的应用解压到空目录，在含 `Vora Agent.exe` 的目录上运行同一校验命令。解包校验不覆盖安装向导、签名信任或卸载。

### Windows 本机交接

在 Windows x64 上检出 `codex/vora-independent-client`。记录 `git rev-parse HEAD`。按本页的原生构建步骤准备空目录 ENGINE、RUNTIME 和 WINDOW。把构建目标改为 `win-x64`。依照[双平台工作流](../../.github/workflows/vora-independent-host.yml)运行离线测试和桌面自检。

由设备所有者授权少量模型调用后，在该用户的 PowerShell 中运行。把 RUNTIME 替换为实际路径。CREDENTIAL_FILE 指该设备 DeepSeek 登录使用的凭据文件绝对路径。测试程序只把路径写入隔离配置。凭据继续由提供方读取。禁止发送凭据文件、令牌、用户目录或完整日志。

```powershell
node vora/independent/provider-test.mjs RUNTIME codex
node vora/independent/provider-test.mjs RUNTIME deepseek-account CREDENTIAL_FILE
```

1. Codex 使用本机 app-server 登录。测试要求模型返回固定短语。预期输出包含 `reply verified, approved tools 0`。
2. DeepSeek 使用本机账号。程序只批准一次专用工具 vora_verify。模型须原样返回工具生成的随机值。预期输出包含 `reply verified, approved tools 1`。
3. 仅回传提交号、系统版本、退出码和 CHECK 结果。只有 Codex 登录时可完成第一项。授权调用仍须取得第二项证据。Windows 发布前核对两项和原生自检。

## M5 账户与产品验收

在仓库根目录执行。RUNTIME 指通过摘要校验的独立运行时绝对路径。截图目录与安装目录分开。测试使用临时用户目录、模拟账号和固定输入。真实授权单独验证。

```sh
node vora/scripts/check-vora.mjs
node vora/independent/preferences-test.mjs RUNTIME
node vora/apps/host/appearance/smoke.mjs RUNTIME
node vora/apps/host/execution/smoke.mjs RUNTIME
node vora/apps/host/plugins/policy-smoke.mjs RUNTIME
node vora/apps/host/plugins/smoke.mjs RUNTIME
node vora/apps/host/content/smoke.mjs RUNTIME
node vora/apps/host/news/smoke.mjs RUNTIME
node vora/independent/task-visual.mjs RUNTIME vora/output/m5 products
node vora/independent/visual.mjs vora/output/m5/matrix
```

### macOS 现场操作

[现场启动脚本](m5-macos.command)与 `mac-arm64` 目录放在同一层。退出旧测试进程后打开脚本。脚本沿用本轮 M5 的独立目录，保留 Vora 和 DeepSeek 登录状态。直接打开应用时默认使用 `~/.vora-agent-independent`，两种入口使用不同的数据目录。

现场脚本将已有的 `CODEX_HOME` 或用户默认的 `~/.codex` 交给本机 Codex。如果该目录缺失，脚本创建独立空目录。自动化测试始终使用临时空目录。凭据、验证码和授权二维码只在对应服务的界面处理。

在新对话和 Vora 伙伴页分别键入英文和中文。确认候选字，切换对话，再返回检查草稿。检查输入区的模型和审批选项。未配置模型时可从「设置模型」进入设置的「模型」页。

1. 取消一次浏览器授权。确认登录页可重新操作。使用本人测试账号登录。完全退出应用并重新打开，核对头像与账号状态。
2. 在测试账号的服务端会话管理中使本次授权失效，再回到应用。检查界面提示。再次登录并退出，检查重启后状态。只操作可独立撤销的测试会话。
3. 进入设置的「模型引擎」，核对已有 DeepSeek 和 Codex 的登录、模型及凭据来源。使用专用测试凭据时检查模型可用性。不得将个人密钥同步至 CI。
4. 在内容运营中扫码授权测试账号。选择允许下载的公开作品。完成链接解析、媒体预览、取消、重新下载和转入「任务」。核对「任务」中的作品与 Agent 查询结果。取消本次测试授权。
5. 记录版本、步骤、通过情况和脱敏错误码。清除截图中的个人资料。保留现场结果直至 M5 负责人完成审核。
