# Vora 独立 Host

[迁移计划 M1](../docs/Knowledge/development/independent-client-migration.md#m1-独立-host-与可发行的运行时)对应的构建和运行检查。使用 [release.json](../release.json)指定的上游提交、仓库约定的 Node.js 与 pnpm 版本、[内容解析器](../packages/dsh-content/resolver/go.mod)指定的 Go 版本和 Vora 工作区依赖。构建需要 Git 完整历史及 tar。安装和编译依赖需要本机缓存或网络。Host 测试使用固定响应模型和模拟账号。

## 构建与验证

[双平台工作流](../../.github/workflows/vora-independent-host.yml)在 macOS arm64 和 Windows x64 上分别运行。手动执行时，用两个全新的绝对路径替换下文的 ENGINE 和 RUNTIME。运行时目录放在仓库外。Windows 目标参数使用 `win-x64`。

```text
release.json -> export.mjs -> ENGINE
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

在 ENGINE 中编译上游。导出程序校验提交属于当前历史，跳过上游文档别名和测试链接。原生模块需要平台编译工具。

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

1. [Profile](profile/README.md)声明基础包、Vora Host 和[八个预装插件](plugins/README.md)。安装清单是上游解析依赖的起点。Host 在独立的 `profiles/vora-desktop` 目录写入根配置。旧版 Profile 保留原样。
2. [启动入口](boot.mjs)的 `start({ home, port })` 每个进程调用一次。home 必须是独立的绝对路径。默认端口为零，系统分配回环端口。生产入口没有客户端页面。测试在验证页面缺失后注册临时认证入口。
3. Node 构建使用上游四个混合包的 Host 配置。只复制 CLI 的 Profile 启动文件。保留协议、预设、Host 子路径和原生依赖。移除浏览器导出、前端模板及空的消息引用注册。消息引用交互归 M4。
4. `runtime.json` 记录上游来源、依赖版本和许可证、平台、锁文件与文件摘要。构建失败时保留错误并停止。重新构建须使用新目录。
5. [产物检查](verify.mjs)检查模块声明、入口、官方前端副本、原生文件和协议资源。[运行检查](tests/smoke.mjs)拒绝从运行时外部加载模块。两个进程使用同一临时数据目录并验证续聊。macOS 使用系统沙箱限制写入。Windows CI 使用一次性运行器和临时用户目录。

## 桌面目录验证

使用同一目标平台的 Electron 44.7.0。安装源位于前文 ENGINE 目录。先从 ENGINE 执行 `node apps/desktop/node_modules/electron/install.js`。然后返回仓库根目录。DIST 表示 ENGINE 下的 `apps/desktop/node_modules/electron/dist` 绝对路径。WINDOW 使用全新的独立目录。macOS 编译原生窗口自检需要 Node.js 开发头文件和系统编译工具。

```sh
node vora/independent/desktop.mjs RUNTIME DIST WINDOW
node vora/independent/desktop-test.mjs WINDOW
```

目录安装用于验证。测试程序使用临时数据和模拟模型，退出后删除测试数据。原生面板和定向菜单测试需要设置环境变量 `VORA_NATIVE_CI=1`。主进程、Host 和页面的职责分别见[桌面入口](../apps/desktop/README.md)、[Host 通信](../apps/host/README.md)和[任务页面](../apps/client/README.md)。

## 独立页面验收

`node vora/independent/visual.mjs vora/output/m3` 使用仓库 Web 测试依赖中的 Playwright 和无头 Chromium。可用 `VORA_CHROMIUM` 指定 Playwright 的浏览器文件。页面运行真实构建产物，浏览器内的固定响应只覆盖测试用的 Host 操作。脚本拦截外部请求，使用临时浏览器数据。

每组窗口保存截图。运行结束后查看 `measurements.json` 和旧版 Vora 的相同页面。真实进程通信、授权、草稿落盘和重连由安装目录测试覆盖。
