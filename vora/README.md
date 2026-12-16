# Vora Agent（Super DSH 插件体系）

Vora Agent 是 Vora 的本地 Agent：以 DSH 为底座，用一组独立插件把 Vora 的账号、画布、素材库和创作能力带到用户电脑上。2026-12-05 起产品从「个人生活与工作助理」收口到这条主线，源码与安装命令中的 Super DSH、Vora、Vora 名称按[系统架构 §7](docs/Knowledge/architecture/system-architecture.md#7-重构顺序与迁移状态)逐步迁移。仓库包名为 `super-dsh`；插件使用 `@dsh-plugins/dsh-<用途>`，目录与设置页名称统一为全小写 `dsh-<用途>`。DSH 是唯一 Runtime，Assistant 提供个人助理基础层，交互层、控制层与产品层共享平台能力；独立插件不等于独立 Agent。系统职责、数据所有权和演进边界见[系统与产品架构](docs/Knowledge/architecture/system-architecture.md)。

每个插件独立目录、独立安装；插件之间不互相 import，不建立共享实现包。跨插件协作通过明确的元数据、Cordis 服务、RPC 与业务契约，功能依赖须单独声明。

## 插件与文档

| 包 | 职责 | 详细说明 |
| --- | --- | --- |
| `packages/dsh-assistant` | 个人助理基础层：专属 Home、Assistant Preset、人格与用户资料、稳定主会话 | [Assistant](docs/dsh-plugin/assistant.md) |
| `packages/dsh-workbench` | 产品层：空间、项目、工作项与子步骤，全局周期，由主会话写入、界面确认 | [工作台](docs/dsh-plugin/workbench.md) |
| `packages/dsh-content` | 产品层：抖音收藏浏览、媒体预览及投递到工作台（小红书暂未开放） | [内容运营](docs/dsh-plugin/content.md) |
| `packages/dsh-news` | 产品层：公开信源采集、AI 精选、事件聚合与报告 | [资讯热点](docs/dsh-plugin/news.md) |
| `packages/dsh-skill-map` | 产品层（扩展）：本机各 Agent 的技能、关系与问题，安装、卸载和更新 | [技能地图](docs/dsh-plugin/skill-map.md) |
| `packages/dsh-call` | 交互层：语音、像素精灵、主会话聊天及 macOS 系统悬浮 | [DSH Call](docs/dsh-plugin/dsh-call.md)、[角色与窗口](docs/dsh-plugin/dsh-call-visual.md)、[资源与许可](packages/dsh-call/THIRD_PARTY_NOTICES.md) |
| `packages/dsh-home` | 控制层：米家等家庭设备的 Home Assistant 操作、状态核验与环境恢复 | [家庭控制](packages/dsh-home/README.md)、[安装与恢复](packages/dsh-home/SETUP.md) |
| `packages/dsh-agent-desktop` | 控制层：直接复用 agent-desktop，以无障碍树与语义动作控制 macOS 应用 | [应用控制](packages/dsh-agent-desktop/README.md) |
| `packages/dsh-hub` | DSH 平台底座扩展：统一插件发现、启停与配置管理 | [Hub](docs/dsh-plugin/hub.md) |
| `packages/dsh-theme` | DSH 平台底座扩展：Vora 主题与品牌位，默认暗色，停用即恢复官方外观（[DESIGN.md](DESIGN.md)） | [主题](docs/dsh-plugin/theme.md) |
| `packages/dsh-vora` | Vora 接入层：启动与登录的入口舞台（可暂不登录）、侧栏底部账户入口、`voraAccount` 服务 | [Vora 连接](docs/dsh-plugin/vora.md) |
| `packages/dsh-remote` | 交互层：配对设备和受控远程接入既有 DSH Web | [Remote](docs/dsh-plugin/dsh-remote.md) |

工作台与内容运营已经独立成包，左侧主导航以「新对话」开头，下面是官方面板和各产品，健身饮食与[资讯热点](docs/dsh-plugin/news.md)也从这里进入，不常用的收进「更多」。[Vora 连接](docs/dsh-plugin/vora.md)已建包；内容解析正在并入[内容运营](docs/dsh-plugin/content.md#内容解析)，AIGC 创作与管理员插件尚未建包；产品以 Vora 账号为主、可以暂不登录，Agent Desktop 已雪藏；哪些插件预装、哪些作为扩展，以及 Vora 登录与模型算力的设计见[插件分层与交付](docs/Knowledge/architecture/system-architecture.md#1-插件分层与交付)与[产品边界与操作契约](docs/Knowledge/architecture/system-architecture.md#5-产品边界与操作契约)。

## 安装（Web Profile）

在仓库根目录执行需要的包安装命令；在其他目录时使用绝对路径：

```sh
dsh plugin --profile web add ./packages/dsh-hub
dsh plugin --profile web add ./packages/dsh-theme
dsh plugin --profile web add ./packages/dsh-vora
dsh plugin --profile web add ./packages/dsh-assistant
dsh plugin --profile web add ./packages/dsh-workbench
dsh plugin --profile web add ./packages/dsh-content
dsh plugin --profile web add ./packages/dsh-news
dsh plugin --profile web add ./packages/dsh-skill-map
dsh plugin --profile web add ./packages/dsh-remote
dsh plugin --profile web add ./packages/dsh-call
dsh plugin --profile web add ./packages/dsh-home
dsh plugin --profile web add ./packages/dsh-agent-desktop
```

本地语音还需按 [Call 安装说明](docs/dsh-plugin/dsh-call.md#使用与配置)准备原生组件、模型与系统权限。其他包的环境和授权要求见上表；安装一个包不代表其外部依赖已就绪。安装或修改 Host 后需重启 DSH，使 Profile 与 Host 源码生效：

```sh
dsh --profile web
```

现有安装统一更名时运行 `node scripts/migrate-super-dsh.mjs web`（Desktop 为 `desktop`，须先完全退出应用；脚本自动改用应用内置 CLI），通过对应 Runtime 的 DSH CLI 替换旧包引用，读回确认新包已写入依赖与 bundles 后才移除旧包，并迁移自有身份 Preset 与启停覆盖项；在主会话和通话空闲时重启 Host。迁移保留配置字段、主会话、工作台数据库及其他插件的状态，不改远端 Git 仓库或本地检出目录。首次启用内容运营会将旧收藏浏览器目录原子移动至其自有目录，检测到两份目录时停止，不覆盖登录数据。

## 使用边界

- 点击侧栏 Vora 中的 Vora 进入 Assistant 主会话；首次进入创建专属物理 Session。其他伙伴对应 DSH 的 Agent 预设，各自续写一条不属于任何项目的长期会话。`/new` 清模型上下文，保留同一物理 Session 的追加日志；历史会话入口用于升级前已有的归档记录，不把聊天历史等同于长期记忆。
- 工作台使用独立导航和界面，AI 操作复用 Assistant 主会话与产品业务规则。没有可用的唯一主会话时，原始投递仍保存，自动识别与 AI 动作不派发。
- Call 负责本地音频、待机和云端通话。Vora 通过 Call 视觉服务接入，聊天使用 Assistant 主会话；退出视觉界面不挂断语音。配套接口升级的部署与验收见对应文档。
- Home、Music、Douyin 通过 Host 工具操作外部环境，结果按实际回读报告；注册工具不等于所有会话、设备和权限组合都已验收。
- Hub 在设置页的「插件」「语音通话」「外观」「个性化」各处统一管理配置与启停（[Hub](docs/dsh-plugin/hub.md#设置页)）；启停权威是 DSH Loader，私有配置文件不维护第二道开关。密钥只存 Host，浏览器只获得已配置状态，详见[配置契约](docs/Knowledge/standards/conventions.md#配置文件格式dsh-pluginsconfigjson0600)。
- Remote 配对设备拥有当前 DSH 的完整操作权，包括运行 Agent 和执行已授权工具，只向可信设备授权。不要为公开域名配置 DSH `trusted-host`；公网入口、撤销及 Named Tunnel 验收边界见 [Remote](docs/dsh-plugin/dsh-remote.md)。

## 开发入口

- [系统与产品架构](docs/Knowledge/architecture/system-architecture.md)：项目定位、职责、所有权与文档分工。
- [设计系统](DESIGN.md)：插件界面的视觉与交互规则，继承 Vora 的设计语言。
- [插件协作约定](docs/Knowledge/standards/conventions.md)：独立包、服务与配置契约、Select 和界面规范。
- [DSH 开发知识索引](docs/Knowledge/README.md)：技术架构、验证流程、官方资料与已验证故障经验。
- [项目规范](AGENTS.md)与[必用开发技能](.agents/skills/dsh-plugin-development/SKILL.md)：任务边界、首次成稿原则与学习审计。

依赖安装使用 npm `11.19.1` 或更高版本；旧版会漏掉跨 workspace 链接的安全 override。安装、Client 构建和 `npm run check` 的适用范围见[开发手册](docs/Knowledge/development/development-playbook.md)。纯文档修改按该手册检查链接、图表、术语和证据范围，无需启动设备或服务。
