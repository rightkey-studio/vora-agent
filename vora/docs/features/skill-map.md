# 技能地图 App

`@vora/app-skill-map` 是 Vora Agent 内置 App，回答三件事：这台电脑上各 Agent 装了哪些技能，它们彼此什么关系，哪里有问题（副本内容不一致、来源不明、有更新、上游已移除、缺文件）。安装、卸载、更新与设置都在页面内完成。产品职责与交付档以[系统架构](../Knowledge/architecture/system-architecture.md)为准。

本模块由独立项目 skill-map 迁入（2026-12-16 独立版退役），2026-12-19 迁为独立客户端的内置 App（`packages/app-skill-map`），通过 `window.vora.request('skill-map/...')` 与 Host 进程内直连，不依赖 Cordis 或旧版插件槽位。数据目录沿用 `~/.vora-agent/data/skill-map`，首次启动时自动从 `<pluginsRoot>/config.json` 的 `dsh-skill-map` 节导入一次设置到 `~/.vora-agent/data/skill-map/settings.json`。

## 扫描范围

- 各 Agent 的全局技能目录：Claude（`~/.claude/skills`）、通用目录（`~/.agents/skills`，skills CLI 的安装位置）、Vora Agent（`$DSH_HOME/skills`，默认 `~/.dsh/skills`）、Codex、Cursor、Gemini、OpenClaw。
- 设置里「项目目录」下各项目中的技能（默认 `~/github`，多个用英文冒号分隔），跳过 `node_modules`、`.git`、构建产物和 worktree 目录。
- 扫描只读：不写文件，不执行技能里的任何脚本。同名技能的多份副本按内容指纹判断是否一致，关系（属于、下面有、提到）只取 SKILL.md 里有依据的点名。
- 「Vora Agent 能用」看副本放在哪：在 `$DSH_HOME/skills` 或 `~/.agents/skills` 里的副本，是 Vora Agent 全局层默认读取的目录（skill-filesystem 的默认根目录）。插件不问技能注册表：插件自己的上下文读不到这两个目录，注册表只回内置技能（2026-12-16 实测）。项目里的 `.agents/skills`、`.dsh/skills` 只在该项目的会话里生效，不算。Assistant 伙伴的私有技能目录属于 Assistant，本插件不读。

## 归类、标记与更新

- 用途和归属先由规则自动归类，用户在详情里改过的值永远优先。「自己的 GitHub 组织」在设置里填写（逗号分隔，不分大小写）；没填时自有仓库也按第三方算。
- 备注、标签、用途和归属存在 `~/.vora-agent/data/skill-map/marks.json`，扫描缓存、更新结果、回收站和上游缓存仓库都在同一目录。
- 检查更新会联网：对比本机、安装时那一版和上游现在三份文件清单，分清上游新了、本机改过和两边都动过。git 仓库里的技能只给能快进的 `git pull` 命令，需要合并的交给人；skills CLI 装的可以在这里直接更新，旧版进回收站。

## 安装与卸载

- 安装先把所有文件下齐、校验后才落到本机：本体放通用目录，选中的 Agent 各建一个相对链接，写 `~/.agents/.skill-lock.json`。中途失败什么都不动。
- 卸载、从某个 Agent 移除和更新都只把东西移进回收站，从不删除；做完给撤销，不弹确认。安装窗口里没填来源时列出最近移除的，可以恢复。
- 这些操作只能由人在界面上点。伙伴工具只读（见下节），供应链风险不交给模型。

## 伙伴工具

通过引擎无关的 `capabilities.provideCapabilities('技能地图', …)` 给开着「技能地图」的伙伴两个只读工具：`skill_map_search` 按关键词或「只看有问题的」查技能，返回装在哪些 Agent、Vora Agent 能不能用和问题列表；`skill_map_get` 读一个技能的副本、更新结果和关系。

## 界面

- 顶栏：标题、视图分段（蜂巢、思维导图）、分组方式（按用途、按归属）、搜索（`/`）、安装（`N`）、重新扫描、检查更新、设置。明暗跟主题，页面不放切换。
- 只保留蜂巢和思维导图两个视图（2026-12-16 用户定：独立版的神经元、书架、流向用下来不如这两个，不迁）。蜂巢一个技能一块地，同组成岛，位置稳定，适合打标记；思维导图按组、系列、技能展开。
- 左侧筛选列表三组叠加（状态、另一种分组、装在哪个 Agent），数字是点下去会剩多少；内容宽度不足 720px 时收进左上角的「筛选」按钮。右下角是缩放（`+`、`-`、`0`）。
- 详情面板 440px，内容宽度不足 960px 时以覆盖层出现。多选（Command 或 Shift 点击、点岛名）可以批量装到 Agent、改用途归属、加标签、更新和卸载。
- 画布颜色来自主题令牌；分组色是 [DESIGN.md](../../DESIGN.md) §12 登记的分类色。

## 验收

- `node scripts/check-skill-map.mjs`：在临时 HOME 里验证扫描、关系、归类、更新判断、安装卸载与回收站、RPC 参数校验、旧设置导入、页面内设置更新、Host 适配器与伙伴工具。
- `node scripts/check-skill-map-client.mjs`：验证独立客户端 esbuild 编译、`checkSource` 守卫与 `--vora-*` 样式约束。
- 界面按 DESIGN.md §13 在运行中的应用里实测。
