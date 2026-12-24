<div align="center">

<img src="../vora/brand/readme/icon.webp" width="128" alt="Vora Agent icon">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../vora/brand/wordmark-dark.svg">
    <img src="../vora/brand/wordmark.svg" width="300" alt="Vora Agent">
  </picture>
</h1>

**A desktop AI team for AIGC creation, content operations and software development**

Vora began as a canvas workflow for AIGC, then grew into a desktop app and an agent.<br>
Have partners lay out image and video canvases, parse and save social media content, or split development work between them, each with its own model.

[![Release](https://img.shields.io/github/v/release/rightkey-studio/vora-agent?include_prereleases&label=release&color=1E3FC4)](https://github.com/rightkey-studio/vora-agent/releases)
[![Platform](https://img.shields.io/badge/platform-macOS%20(Apple%20silicon)-111111)](#install)
[![Status](https://img.shields.io/badge/status-beta-orange)](#current-status)
[![License](https://img.shields.io/badge/license-MIT-3DA639)](../LICENSE)

[Download](https://github.com/rightkey-studio/vora-agent/releases) · [Features](#features) · [Current status](#current-status) · [Run from source](#run-from-source) · [中文](README.md)

<img src="../vora/brand/readme/home.webp" alt="Vora Agent home: five partners on the left, a new conversation on the right">

</div>

## Features

### Build a team of partners

Vora is the default partner. Add more from 21 templates, or write your own. Each partner has one long-running conversation, plus its own persona, memory, skills, model and linked projects. Partners can read and write files, run commands and use the tools you connect.

<img src="../vora/brand/readme/partners.webp" alt="Partner templates grouped by creative, operations, development and assistant work">

### Works with several AI engines

The app detects the AI tools already on your computer. You can choose a model for each partner and each conversation.

| Engine | How it runs |
| --- | --- |
| DeepSeek Harness | Built in. Sign in with a DeepSeek account, or add an API key for DeepSeek or another provider |
| Codex | Uses your own ChatGPT plan |
| Antigravity | Uses your own Google account plan |
| OpenCode | Uses the connections you set up in OpenCode |
| Pi | Uses your own API key |

<img src="../vora/brand/readme/models.webp" alt="The Models page in Settings, listing accounts, API keys and local apps">

### Gets work done locally

- **Projects and workspace**: link a conversation to local folders, with files, a terminal and web previews beside it.
- **Tasks**: organize work into spaces and projects, hand it to a partner, and accept the result when it is done.
- **Automations**: have a partner repeat a job on a schedule.
- **Connectors**: add your own tools with a server URL, a local command or a pasted MCP configuration.
- **Content**: parse share links from Douyin, Xiaohongshu, Bilibili and TikTok, and save the posts to your computer.
- **Local generation**: generate images and videos with ComfyUI and Tela on a Windows computer with an NVIDIA GPU, without spending credits. Available once the Windows version returns.
- **Skill map**: see which skills each agent on your computer has, and install, update or remove them.
- **Canvas**: sign in to Vora to browse your cloud projects and assets. A partner can lay out a new canvas, which you continue editing in the browser.

### Pairs with Vora on the web

[Vora](https://vora.rightkey.studio) is our online app: generate images and videos on an infinite canvas, manage assets and subjects, and browse featured work with its prompts. Canvas mode in Vora Agent connects to it, so both show the same projects. The web app has not officially launched, and its features will keep changing.

## Current status

Vora Agent is in beta. Versions may include incompatible changes.

| Capability | Status |
| --- | --- |
| macOS (Apple silicon) | Available, unsigned installer |
| Windows | No installer since 0.1.9. It returns once the port is finished |
| macOS (Intel) | No installer for now |
| Phone connection | Supported on the desktop. The phone app has no public download yet |
| Local generation (ComfyUI, Tela) | Needs a Windows computer with an NVIDIA GPU. Returns with the Windows version |
| Voice calls | Not available yet |
| Group chats with partners | Planned |

See [Releases](https://github.com/rightkey-studio/vora-agent/releases) for what changed in each version (in Chinese).

## Install

You need macOS 13 or later on Apple silicon.

1. Download the latest `vora-agent-<version>-mac-arm64-unsigned.dmg` from [Releases](https://github.com/rightkey-studio/vora-agent/releases) and drag the app into Applications.
2. macOS blocks the first launch. Go to System Settings → Privacy & Security and click Open Anyway.
3. In Settings → Models, sign in to an account, add an API key, or connect an AI tool already on your computer.

You can use the app without a Vora account. Canvas and the phone connection need one. The app is free, and you pay model providers directly.

To update, download the new DMG and install it over the old version. Your conversations and settings are kept.

## Data and permissions

- Partners, conversations and memories are stored on your computer. Content sent to a model goes to the provider you chose.
- The engine's session log upload and telemetry are turned off.
- The phone connection is off by default. When it is on, content between your phone and computer is end-to-end encrypted.
- The default approval mode is "Ask first": partners can read and write inside the workspace, and ask before going beyond it. "Full access" stops asking, so use it only for work you trust.

## Run from source

The development build currently supports Macs with Apple silicon. You need:

- Node.js 26.9.0 (see [`vora/.node-version`](../vora/.node-version)) and npm 11.19.1 or later
- pnpm 11.28.5
- Go 1.25.6 or later
- Xcode Command Line Tools

```sh
git clone https://github.com/rightkey-studio/vora-agent.git
cd vora-agent
npm ci --prefix vora
npm run dev:mac --prefix vora
```

The first run compiles the engine and takes a while. Later runs only repackage the app layer. Development data lives in `~/.vora-agent-dev-test`, separate from the installed app.

To build an installer:

```sh
node vora/scripts/package.mjs mac-arm64
```

The output is in `vora/.build/artifacts/mac-arm64/`. The [development playbook](../vora/docs/Knowledge/development/development-playbook.md) and [release guide](../vora/docs/release.md) cover checks, releases and other commands (in Chinese).

## Repository layout

All Vora Agent code lives in `vora/`.

| Directory | Contents |
| --- | --- |
| [`vora/apps/client`](../vora/apps/client/README.md) | Client interface |
| [`vora/apps/desktop`](../vora/apps/desktop/README.md) | Electron shell: windows, updates, phone connection |
| [`vora/apps/host`](../vora/apps/host/README.md) | Local service that validates requests and dispatches them to the packages |
| [`vora/packages/partners`](../vora/packages/partners) | Partner profiles, memory, message timeline and engine adapters |
| [`vora/packages/app-*`](../vora/packages) | Tasks, content, local generation and skill map |
| [`vora/docs`](../vora/docs/README.md) | Architecture, development and release documents |
| Everything else | Source of the built-in engine, which rarely needs changes |

## Contributing

- Report a problem or suggest an idea: [open an issue](https://github.com/rightkey-studio/vora-agent/issues/new/choose). Include the app version, system version and steps to reproduce.
- Send code: open an issue describing the change first, then branch from `main` and open a pull request. See [vora/AGENTS.md](../vora/AGENTS.md) for development rules and [vora/DESIGN.md](../vora/DESIGN.md) for interface rules.

## Acknowledgements

Vora Agent draws on many excellent open-source projects:

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (MIT): the built-in default engine. Its source is included in this repository.
- [Cindy](https://github.com/makecindy/cindy) (Apache-2.0): some product rules of the partner system and the Codex integration are ported from Cindy. See [NOTICE](../vora/NOTICE).
- [Orca](https://github.com/stablyai/orca) (MIT): a reference for product design, including partner templates.
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense): the idea behind link parsing in Content.

The canvas workflow of Vora on the web takes a lot of inspiration from the product design of [TapNow](https://tapnow.ai) and [LibTV](https://www.libtv.com).

Vora Agent is developed by RightKey Studio. It is not affiliated with the projects, products or model providers mentioned here.

## License

[MIT](../LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) and [vora/NOTICE](../vora/NOTICE).
