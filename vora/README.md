# Vora Agent

Vora Agent 是 Vora 的本地 Agent 桌面客户端。界面、账号、伙伴与内置 App 由 Vora 自己实现，[DSH](../docs/architecture.md) 只作为执行引擎，也是可选插件的宿主。Host 服务在一个进程里启动全部内置能力，运行时不预装任何插件。职责和数据所有权见[系统与产品架构](docs/Knowledge/architecture/system-architecture.md)。

独立客户端的结构见[目标架构](docs/Knowledge/architecture/independent-client.md)与[迁移计划](docs/Knowledge/development/independent-client-migration.md)。

## 客户端与内置能力

| 目录 | 职责 | 详细说明 |
| --- | --- | --- |
| `apps/client` | 界面：会话、设置、各 App 页面 | [设计系统](DESIGN.md) |
| `apps/host` | 本地服务：校验请求并分派给下面各包 | [Host](apps/host/README.md) |
| `apps/desktop` | 桌面外壳：窗口、更新、插件安装确认 | [发行](docs/distribution.md) |
| `packages/partners` | 伙伴资料、记忆、任务与消息时间线，多引擎适配 | [伙伴系统](docs/dsh-plugin/partners-plan.md) |
| `packages/runtime-adapter` | 把伙伴核心接到 DSH 引擎：会话、项目、终端 | [独立客户端架构](docs/Knowledge/architecture/independent-client.md) |
| `packages/account` | Vora 账号登录与访客会话 | [Vora 连接](docs/dsh-plugin/vora.md) |
| `packages/theme`、`packages/ui`、`packages/icons`、`packages/design-tokens` | 外观配置、组件、图标与设计令牌 | [设计系统](DESIGN.md) |
| `packages/migration` | 把旧版 Super DSH 的数据迁入独立客户端，可回滚 | [迁移计划](docs/Knowledge/development/independent-client-migration.md) |
| `packages/app-workbench` | 工作台：空间、项目、工作项与子步骤 | [工作台](docs/dsh-plugin/workbench.md) |
| `packages/app-content` | 内容运营：抖音收藏、内容解析、媒体预览 | [内容运营](docs/dsh-plugin/content.md) |
| `packages/app-win-aigc` | 本地生成：Windows 上的 ComfyUI 与 Tela | [本地生成](docs/dsh-plugin/win-aigc-plan.md) |
| `packages/app-skill-map` | 技能地图：本机各 Agent 的技能与关系 | [技能地图](docs/dsh-plugin/skill-map.md) |

## DSH 插件

下列包仍是 DSH 插件，不随客户端预装。包名为 `@dsh-plugins/dsh-<用途>`，插件之间不互相 import。

| 包 | 状态与职责 | 详细说明 |
| --- | --- | --- |
| `packages/dsh-call` | 维持关闭：语音、像素精灵与 macOS 系统悬浮 | [DSH Call](docs/dsh-plugin/dsh-call.md)、[资源与许可](packages/dsh-call/THIRD_PARTY_NOTICES.md) |
| `packages/dsh-hub` | 官方 Web 界面里的插件管理；客户端复用它的设置组件、更新日志与配置校验 | [Hub](docs/dsh-plugin/hub.md) |
| `packages/dsh-news` | 已封存：资讯采集与报告 | [资讯热点](docs/dsh-plugin/news.md) |
| `packages/dsh-health` | 已封存：健身饮食记录 | [健身饮食](docs/dsh-plugin/health-plan.md) |
| `packages/dsh-home` | 已封存：米家等家庭设备 | [家庭控制](packages/dsh-home/README.md) |
| `packages/dsh-remote` | 已封存：配对设备与远程接入 | [Remote](docs/dsh-plugin/dsh-remote.md) |

用户自己的插件在客户端的插件页从本地目录安装，安装前核对清单与文件摘要。带独立界面的插件目前不能安装。

## 运行

在 `vora/` 目录安装依赖并启动 macOS 开发版：

```sh
npm ci
npm run dev:mac
```

独立运行时的构建见 [independent](independent/README.md)，打包与发布见[发布手册](docs/release.md)。

## 使用边界

- 默认伙伴 Vora 与其他伙伴各有一条不属于任何项目的长期会话，聊天历史不等同于长期记忆，细节见[伙伴系统](docs/dsh-plugin/partners-plan.md)。
- 工作台使用独立导航和界面，AI 操作复用 Vora 主会话与产品业务规则。
- 插件启停的权威是 DSH Loader，私有配置文件不维护第二道开关。密钥只存 Host，界面只获得已配置状态，详见[配置契约](docs/Knowledge/standards/conventions.md#配置文件格式dsh-pluginsconfigjson0600)。
- Remote 配对设备拥有当前 DSH 的完整操作权，包括运行 Agent 和执行已授权工具，只向可信设备授权。不要为公开域名配置 DSH `trusted-host`；公网入口、撤销及 Named Tunnel 验收边界见 [Remote](docs/dsh-plugin/dsh-remote.md)。

## 开发入口

- [系统与产品架构](docs/Knowledge/architecture/system-architecture.md)：项目定位、职责、所有权与文档分工。
- [设计系统](DESIGN.md)：界面的视觉与交互规则。
- [插件协作约定](docs/Knowledge/standards/conventions.md)：独立包、服务与配置契约、Select 和界面规范。
- [DSH 开发知识索引](docs/Knowledge/README.md)：技术架构、验证流程、官方资料与已验证故障经验。
- [项目规范](AGENTS.md)与[必用开发技能](.agents/skills/dsh-plugin-development/SKILL.md)：任务边界、首次成稿原则与学习审计。

依赖安装使用 npm `11.19.1` 或更高版本；旧版会漏掉跨 workspace 链接的安全 override。安装、Client 构建和 `npm run check` 的适用范围见[开发手册](docs/Knowledge/development/development-playbook.md)。纯文档修改按该手册检查链接、图表、术语和证据范围，无需启动设备或服务。
