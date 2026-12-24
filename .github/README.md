<div align="center">

<img src="../vora/brand/readme/icon.webp" width="128" alt="Vora Agent 图标">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../vora/brand/wordmark-dark.svg">
    <img src="../vora/brand/wordmark.svg" width="300" alt="Vora Agent">
  </picture>
</h1>

**面向 AIGC 创作、内容运营和软件开发的桌面 AI 团队**

Vora 从 AIGC 画布工作流起步，一步步走到桌面和 Agent。<br>
让伙伴排好生图、生视频的画布，解析和保存自媒体内容，或者把开发任务分给几位伙伴，各用各的模型。

[![Release](https://img.shields.io/github/v/release/rightkey-studio/vora-agent?include_prereleases&label=release&color=1E3FC4)](https://github.com/rightkey-studio/vora-agent/releases)
[![Platform](https://img.shields.io/badge/platform-macOS%20(Apple%20silicon)-111111)](#安装)
[![Status](https://img.shields.io/badge/status-beta-orange)](#当前状态)
[![License](https://img.shields.io/badge/license-MIT-3DA639)](../LICENSE)

[下载](https://github.com/rightkey-studio/vora-agent/releases) · [功能](#功能) · [当前状态](#当前状态) · [从源码运行](#从源码运行) · [English](README.en.md)

<img src="../vora/brand/readme/home.webp" alt="Vora Agent 首页：左侧是五位伙伴，右侧是新对话">

</div>

## 功能

### 组一支伙伴团队

Vora 是默认伙伴。你可以再从 21 个模板里挑人，或自己写一位。每位伙伴有一条长期对话，以及自己的人设、记忆、技能、模型和关联项目，能读写文件、运行命令、使用你接入的工具。

<img src="../vora/brand/readme/partners.webp" alt="伙伴模板：按创作、运营、开发、助理分类">

### 兼容多个 AI 引擎

应用会识别电脑上已有的 AI 工具，每位伙伴、每个对话都能单独选模型。

| 引擎 | 使用方式 |
| --- | --- |
| DeepSeek Harness | 随应用内置，登录 DeepSeek 账号，或填写 DeepSeek 等提供商的 API 密钥 |
| Codex | 使用你自己的 ChatGPT 套餐 |
| Antigravity | 使用你自己的 Google 账号套餐 |
| OpenCode | 使用你在 OpenCode 里的连接 |
| Pi | 使用你自己的 API 密钥 |

<img src="../vora/brand/readme/models.webp" alt="设置里的模型页，列出账号、API 密钥和本机应用">

### 在本机做事

- **项目与工作区**：对话关联本地文件夹，旁边就能看文件、开终端、预览网页。
- **任务**：把要做的事分到空间和项目里，交给伙伴处理，完成后由你验收。
- **自动化**：让伙伴按时间表重复做一件事。
- **连接器**：填服务地址、本机命令或粘贴 MCP 配置，接入你自己的工具。
- **内容运营**：解析抖音、小红书、哔哩哔哩和 TikTok 的分享链接，把作品存到本机。
- **本地生成**：在装有 NVIDIA 显卡的 Windows 电脑上，用本机的 ComfyUI 和 Tela 生成图片和视频，不消耗积分。随 Windows 版恢复后开放。
- **技能地图**：查看电脑上各个 Agent 装了哪些技能，并安装、更新或卸载。
- **画布**：登录 Vora 账号后查看云端的项目和资产，让伙伴排好一张新画布，在浏览器里继续编辑。

### 与 Vora 网页版配合

[Vora](https://vora.rightkey.studio) 是我们的在线端：在无限画布上生成图片和视频，管理素材和主体，浏览精选作品和提示词。Vora Agent 的画布模式连接的就是它，两边看到的是同一批项目。网页版还没有正式上线，功能会继续调整。

## 当前状态

Vora Agent 处于 Beta 阶段，版本之间可能有不兼容的改动。

| 能力 | 状态 |
| --- | --- |
| macOS（Apple 芯片） | 可用，安装包未签名 |
| Windows | 0.1.9 起暂停提供安装包，适配完成后恢复 |
| macOS（Intel） | 暂不提供安装包 |
| 手机连接 | 电脑端已支持，手机版还没有公开下载 |
| 本地生成（ComfyUI、Tela） | 需要装有 NVIDIA 显卡的 Windows 电脑，随 Windows 版恢复 |
| 语音通话 | 暂未开放 |
| 伙伴群聊 | 开发计划中 |

每个版本的变化见 [Releases](https://github.com/rightkey-studio/vora-agent/releases)。

## 安装

需要 macOS 13 或更高版本，以及 Apple 芯片。

1. 在 [Releases](https://github.com/rightkey-studio/vora-agent/releases) 下载最新的 `vora-agent-<版本>-mac-arm64-unsigned.dmg`，把应用拖进「应用程序」。
2. 首次打开会被 macOS 拦下，到「系统设置 → 隐私与安全性」点「仍要打开」。
3. 在「设置 → 模型」里登录账号、填写 API 密钥，或连接电脑上已有的 AI 工具。

不登录 Vora 账号也能使用，画布和手机连接需要登录。应用本身免费，模型费用由你直接付给提供商。

更新时下载新的 DMG 覆盖安装，对话和设置会保留。

## 数据与权限

- 伙伴、对话和记忆保存在你的电脑上。发给模型的内容会到达你选择的模型提供商。
- 引擎自带的会话日志上传和遥测已关闭。
- 手机连接默认关闭。打开后，手机和电脑之间的内容端到端加密。
- 默认的审批方式是「请求批准」：伙伴在工作区内可以读写，超出范围的操作先问你。选择「完全访问」后不再询问，请只在信任的任务里使用。

## 从源码运行

开发版目前支持 Apple 芯片的 Mac。需要：

- Node.js 26.9.0（见 [`vora/.node-version`](../vora/.node-version)）和 npm 11.19.1 以上
- pnpm 11.28.5
- Go 1.25.6 以上
- Xcode Command Line Tools

```sh
git clone https://github.com/rightkey-studio/vora-agent.git
cd vora-agent
npm ci --prefix vora
npm run dev:mac --prefix vora
```

首次运行要编译引擎，耗时较长，之后只重新打包应用层。开发版的数据在 `~/.vora-agent-dev-test`，与正式版分开。

打包安装包：

```sh
node vora/scripts/package.mjs mac-arm64
```

产物在 `vora/.build/artifacts/mac-arm64/`。检查、发布和更多命令见[开发手册](../vora/docs/Knowledge/development/development-playbook.md)与[发布手册](../vora/docs/release.md)。

## 仓库结构

Vora Agent 的代码都在 `vora/`。

| 目录 | 内容 |
| --- | --- |
| [`vora/apps/client`](../vora/apps/client/README.md) | 客户端界面 |
| [`vora/apps/desktop`](../vora/apps/desktop/README.md) | Electron 桌面外壳：窗口、更新、手机连接 |
| [`vora/apps/host`](../vora/apps/host/README.md) | 本地服务：校验请求并分派给各个包 |
| [`vora/packages/partners`](../vora/packages/partners) | 伙伴的资料、记忆、消息时间线和各引擎的适配 |
| [`vora/packages/app-*`](../vora/packages) | 任务、内容运营、本地生成、技能地图 |
| [`vora/docs`](../vora/docs/README.md) | 架构、开发和发布文档 |
| 其他目录 | 内置引擎的源码，一般不用改 |

## 参与

- 报告问题或提建议：[新建 Issue](https://github.com/rightkey-studio/vora-agent/issues/new/choose)。请写上应用版本、系统版本和复现步骤。
- 提交代码：先开 Issue 说明想改什么，再从 `main` 建分支提 Pull Request。开发约定见 [vora/AGENTS.md](../vora/AGENTS.md)，界面规则见 [vora/DESIGN.md](../vora/DESIGN.md)。

## 致谢

Vora Agent 参考了很多优秀的开源项目：

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（MIT）：内置的默认引擎，仓库里带有它的源码。
- [Cindy](https://github.com/makecindy/cindy)（Apache-2.0）：伙伴系统的部分产品规则和 Codex 接入代码移植自 Cindy，明细见 [NOTICE](../vora/NOTICE)。
- [Orca](https://github.com/stablyai/orca)（MIT）：伙伴模板等产品设计的参考。
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)（Unlicense）：内容运营里链接解析的思路来源。

Vora 网页版的画布工作流，从 [TapNow](https://tapnow.ai) 和 [LibTV](https://www.libtv.com) 的产品设计里得到了很多灵感。

Vora Agent 由 RightKey Studio 开发，与文中提到的项目、产品和模型提供商没有隶属或合作关系。

## 许可证

[MIT](../LICENSE)。第三方组件的许可见 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) 与 [vora/NOTICE](../vora/NOTICE)。
