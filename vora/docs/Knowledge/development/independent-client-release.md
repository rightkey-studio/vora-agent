# M0 发行与构建基线

2026-12-17，发行检查负责人为 M0 发行基线维护者。验收范围见[迁移计划](independent-client-migration.md#m0-冻结基线与兼容范围)。[发行清单](../../../scripts/independent-client/release.json)记录三个提交的完整版本、六份锁文件各自的 SHA-256、13 项发布资产的大小与 SHA-256、八个插件的版本和所有 tarball 成员路径。

| 用途 | 版本 | 清单 revisions 字段 | 适用范围 |
| --- | --- | --- | --- |
| 历史评估与本次选定的最低迁移版本 | 0.1.7 | `history` | 保留历史评估口径。升级兼容性由 M6 验收 |
| [生产发行](https://github.com/rightkey-studio/vora-agent/releases/tag/v0.1.8) | 0.1.8 | `production` | 2026-12-16 18:02:25 UTC 发布，外壳及插件均为 0.1.8 |
| 合并主干后的迁移起点 | 0.1.8 | `migration` | 新增 dsh-win-aigc 工作区，预装清单仍有八项 |

三个提交均使用 DSH `dsh-v0.2.2-rc.5`，提交见清单中的 upstream.commit。安装版 macOS 的封存记录显示 Host 协议 4、Node.js 24.21.0 和 pnpm 11.28.5。三个提交的 `pnpm-lock.yaml` 摘要均为 `c24a38565023f08480f3832a554a676ad7479d36c0868063c85ad66ba6d3e68a`。六份锁文件中只有 `vora/package-lock.json` 的摘要随提交变化。生产值为 `283d12b3319edb7abd313bda43323e6e58c3879cd2e5bd4929dcae00bf683b41`，迁移起点为 `0b53e4898dcbced18d880a746cc72ac854c61b89747a093f82ae9a8d1f22ebd0`。

## 生产包和预装插件

GitHub 发布记录列出未签名的 mac-arm64 DMG、ZIP 和 ZIP blockmap，以及未签名的 win-x64 EXE 和 EXE blockmap。安装介质的摘要取自 GitHub 元数据。此次实际下载并检查了八个通用插件包。本机安装的 mac-arm64 应用另行读取 ASAR。Windows 核验覆盖源码构建规则，安装、启动和功能仍需实机验收。

| 插件包名 | 发布版本 | tarball 文件数 |
| --- | --- | ---: |
| @dsh-plugins/dsh-hub | 0.1.8 | 19 |
| @dsh-plugins/dsh-theme | 0.1.8 | 27 |
| @dsh-plugins/dsh-assistant | 0.1.8 | 71 |
| @dsh-plugins/dsh-call | 0.1.8 | 137 |
| @dsh-plugins/dsh-vora | 0.1.8 | 16 |
| @dsh-plugins/dsh-content | 0.1.8 | 35 |
| @dsh-plugins/dsh-news | 0.1.8 | 59 |
| @dsh-plugins/dsh-workbench | 0.1.8 | 31 |

395 个文件均列在发行清单的 `plugins` 字段中。路径相对 tarball 的 `package/`。各包都带有 `dsh/client.js` 和 `dsh/index.js`。dsh-call 仍携带部分客户端源码。核对应用内的插件文件时单独排除由安装器解析的嵌套 `node_modules/`。mac-arm64 的插件文件清单符合裁剪结果，文件内容匹配 `dsh/desktop-runtime.json` 内的 SHA-256。

## 原生依赖和平台裁剪

[运行时文件规则](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/apps/desktop/scripts/runtime-file-policy.ts)在封存前处理插件。打包器将插件的 `native/` 放入 `app.asar.unpacked`。此次按真实 tarball 路径运行规则，检查每个保留文件，并验证规则排除 `native/build-parse.js`。

| 平台 | dsh-content 保留的原生文件 | 证据 |
| --- | --- | --- |
| mac-arm64 | 6 项，包括 SocialBrowser.swift、DSHContentBrowser、content-parse、两个 manifest 和第三方声明 | 已安装应用和源码规则 |
| win-x64 | 10 项，包括 SocialBrowser.cs、两个 EXE、WebView2 的两个 DLL、两个 manifest、LICENSE、NOTICE 和第三方声明 | 通用 tarball 和源码规则 |
| mac-x64 | 6 项，使用 darwin-x64 目录 | 仅核对打包规则，0.1.8 发布页未提供该平台安装包 |

桌面依赖包含 node-pty 1.2.0-beta.15、koffi 3.1.1、sharp 0.35.5 和 LibreOffice Kit 0.2.3。语音插件使用 @roamhq/wrtc 0.10.0、sherpa-onnx-node 1.13.8 和 onnxruntime-node 1.30.0。mac-arm64 还使用 @deepseek-ai/node-addon-system 0.1.2 的 darwin-arm64 二进制。安装版中 ONNX Runtime 与 LibreOffice 的 frame-forwarding 仍包含多个平台的预编译模块。

Windows 的 node-pty 保留 win32-x64 预编译文件与 ConPTY，排除调试符号。Koffi 排除导入库 `koffi.lib`。sharp、LibreOffice Kit、wrtc 使用 win32-x64 变体。独立客户端打包时会替换 `sherpa-onnx-win-x64` 的识别库，见 [Windows 打包与校验](../../../independent/README.md#windows-打包与校验)。内容浏览器使用 WebView2 SDK 1.0.3537.50。Windows 版本依据锁文件和包内清单记录。

## 构建目录

```text
vora/packages/
  -> vora/.build/plugin-stage/                 打包时写入发行版本并生成解析程序
  -> vora/.build/plugin-tarballs/             通用插件包
  -> apps/desktop/.desktop-build/targets/<target>/
       package-set/ -> dsh/ -> packed/ -> unsigned-artifacts/
  -> vora/.build/artifacts/<target>/          安装包和更新文件
```

[打包脚本](../../../scripts/package.mjs)还将通用插件包复制到 `vora/.build/artifacts/plugins/`。签名构建使用目标目录下的 `artifacts/`。本机旧构建目录包含 0.1.3 安装包和 0.1.4 插件包。此次仅使用独立下载目录检查 0.1.8 插件。

## 复现

在具有三个提交的完整仓库中安装 pnpm 工作区依赖。基础检查使用 Node.js 24.9 以上版本和 Git。它核对清单 revisions 字段、锁文件、预装清单及裁剪规则。

```sh
node vora/scripts/independent-client/release.mjs
```

完整检查还需要 GitHub CLI、系统 tar 和 mac-arm64 的 0.1.8 安装版。以下命令在 macOS 下使用独立目录。检查在 Node.js 26.0.0 下通过。缺少可选参数时，脚本将对应结果标为 `unchecked`。

```sh
assets="$(mktemp -d)"
gh release download v0.1.8 --repo rightkey-studio/vora-agent --pattern '*.tgz' --dir "$assets"
node vora/scripts/independent-client/release.mjs --tarballs "$assets" --asar '/Applications/Vora Agent.app/Contents/Resources/app.asar'
```

命令保留下载目录供复核。脚本只读取安装文件，无需启动应用或访问用户会话。
