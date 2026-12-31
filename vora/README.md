# Vora Agent

Vora Agent 是 Vora 的本地 Agent 桌面客户端。界面、账号、伙伴与内置 App 由 Vora 自己实现，[DSH](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/docs/architecture.md) 只作为执行引擎。Host 服务在一个进程里启动全部内置能力，运行时不预装任何 DSH 插件。用户的数据都在 `~/.vora-agent/data`，见[数据目录](packages/data-home/README.md)。职责和数据所有权见[系统与产品架构](docs/Knowledge/architecture/system-architecture.md)。

独立客户端的结构见[目标架构](docs/Knowledge/architecture/independent-client.md)与[迁移计划](docs/Knowledge/development/independent-client-migration.md)。

## 客户端与内置能力

| 目录 | 职责 | 详细说明 |
| --- | --- | --- |
| `apps/client` | 界面：会话、设置、各 App 页面 | [设计系统](DESIGN.md) |
| `apps/host` | 本地服务：校验请求并分派给下面各包 | [Host](apps/host/README.md) |
| `apps/desktop` | 桌面外壳：窗口、更新、插件安装确认 | [发行](docs/distribution.md) |
| `packages/partners` | 伙伴资料、记忆、群聊、定时任务与消息时间线，多引擎适配 | [伙伴系统](docs/features/partners-plan.md)、[群聊](docs/group-chat/README.md) |
| `packages/runtime-adapter` | 把伙伴核心接到 DSH 引擎：会话、项目、终端 | [独立客户端架构](docs/Knowledge/architecture/independent-client.md) |
| `packages/account` | Vora 账号登录与访客会话 | [Vora 连接](docs/features/vora.md) |
| `packages/theme`、`packages/ui`、`packages/icons`、`packages/design-tokens` | 外观配置、组件、图标与设计令牌 | [设计系统](DESIGN.md) |
| `packages/data-home`、`packages/migration` | 用户数据放在哪里；把旧位置和旧版本的数据搬过来 | [数据目录](packages/data-home/README.md)、[迁移](packages/migration/README.md) |
| `packages/speech`、`packages/companion`、`packages/remote-link` | 本机语音、桌面伙伴的形象、手机连接 | [语音](docs/voice/README.md)、[桌面伙伴](docs/desktop-companion/README.md)、[手机连接](apps/desktop/remote/README.md) |
| `packages/changelog` | 每个版本给用户看的更新日志 | [写法](packages/changelog/README.md) |
| `packages/app-content` | 内容运营：抖音收藏、链接下载、媒体预览 | [内容运营](docs/features/content.md) |
| `packages/app-win-aigc` | 本地 AI 创作：Windows 上的 ComfyUI 与 Tela | [本地生成](docs/features/win-aigc-plan.md) |
| `packages/app-skills` | 本机的技能：扫描、问题检查、正文读写 | [上下文与开发者工具](docs/features/developer-tools.md) |

## 用户自己的扩展

用户可以在「模型引擎」页从本地目录安装 DSH 扩展，安装前核对清单与文件摘要。带独立界面的扩展不能安装。格式和规则见[插件管理](apps/client/plugins/README.md)。

健身饮食、家庭控制、资讯、旧语音、旧 Remote 等早期 DSH 插件已于 2026-12-29 删除，说明在[归档](docs/archive/README.md)。

## 运行

在 `vora/` 目录安装依赖并启动 macOS 开发版：

```sh
npm ci
npm run dev:mac
```

独立运行时的构建见 [independent](independent/README.md)，打包与发布见[发布手册](docs/release.md)。

## 使用边界

- 默认伙伴 Vora 与其他伙伴各有一条不属于任何项目的长期会话，聊天历史不等同于长期记忆，细节见[伙伴系统](docs/features/partners-plan.md)。
- 「任务」使用独立导航和界面，AI 操作复用 Vora 主会话与产品业务规则。
- 密钥只存 Host，界面只获得已配置状态，详见[配置文件](docs/Knowledge/standards/conventions.md#配置文件)。
- 配对过的手机能运行伙伴并执行已授权的工具，只向可信设备授权，见[手机连接](apps/desktop/remote/README.md)。

## 开发入口

- [系统与产品架构](docs/Knowledge/architecture/system-architecture.md)：项目定位、职责、所有权与文档分工。
- [设计系统](DESIGN.md)：界面的视觉与交互规则。
- [工程约定](docs/Knowledge/standards/conventions.md)：模块、数据、设置、界面和跨平台的规则。
- [DSH 开发知识索引](docs/Knowledge/README.md)：技术架构、验证流程、官方资料与已验证故障经验。
- [项目规范](AGENTS.md)与[必用开发技能](.agents/skills/dsh-plugin-development/SKILL.md)：任务边界、首次成稿原则与学习审计。

依赖安装使用 npm `11.19.1` 或更高版本；旧版会漏掉跨 workspace 链接的安全 override。安装、Client 构建和 `npm run check` 的适用范围见[开发手册](docs/Knowledge/development/development-playbook.md)。纯文档修改按该手册检查链接、图表、术语和证据范围，无需启动设备或服务。
