# GBrain 与 OpenViking 选型调研

日期：2026-09-17。范围：官方当前文档、Mac 本地安装与配置、运行进程及健康端点；不是迁移实施或检索质量排名。当前上游文档可能领先于本机版本。

## 结论

建议优先验证 OpenViking 作为 DSH 的知识与长期记忆服务：它已有官方 DSH 插件，适合项目文档、资源、用户偏好和经验的统一检索，也提供可视化管理。GBrain 更适合从低成本的显式记忆开始，逐步加入实体关系、引用综合和个人信息整理。两者均为独立软件系统，插件、MCP 和 skill 是接入层，不能将“装了 skill”视为部署完整。

这不是立即替换的决定。本机 GBrain MCP 进程运行中；OpenViking 只确认 DSH 接入包安装，默认本地后端不可达。两边尚未完成相同条件下的跨会话、修正和删除验收。

## 官方能力比较

| 维度 | GBrain | OpenViking |
| --- | --- | --- |
| 产品重心 | 个人知识与显式事实记忆、实体关系、引用综合；附带个人助理工作流 | Agent 上下文数据库：资源、记忆、技能；通过目录组织和检索 |
| 存储 | 默认 PGLite；可选 PostgreSQL + pgvector | `viking://` 虚拟文件系统、内容存储与向量索引 |
| 检索 | 关键词、向量、关系图等组合；综合回答可给出处与知识缺口 | 目录感知检索；L0 摘要、L1 概览、L2 原文按需读取 |
| 记忆方式 | 七个 MCP 记忆动作；事实来源、修正和撤回有明确契约；自动化取决于接入 | 会话采集、commit 后后台抽取、比较已有记忆并合并；DSH 插件自动召回与采集 |
| 可视化 | HTTP 模式有 `/admin` 管理界面；不能说完全没有 UI | Web Studio 管理资源、搜索和诊断；Helper 桌面端管理接入、记忆、技能与部分宿主的会话轨迹 |
| 最小运行成本 | 可无模型密钥，使用关键词检索；语义检索、综合与后台整理另需模型配置 | 需要可达服务；向量检索、摘要和记忆抽取需要相应模型；可自托管，非强制使用火山云 |
| 项目接入 | 当前 Assistant Preset 通过通用 MCP 接入 | 官方提供 Cordis 插件 + MCP + skill 的 DSH bundle |
| 许可证 | MIT | 当前主项目 AGPLv3；CLI 和 examples 为 Apache-2.0，已装 DSH 插件也标为 Apache-2.0 |

来源：[GBrain 概览](https://github.com/garrytan/gbrain)、[引擎说明](https://github.com/garrytan/gbrain/blob/master/docs/ENGINES.md)、[记忆协议](https://github.com/garrytan/gbrain/blob/master/docs/protocol/MEMORY_VERBS_v1.md)、[OpenViking 概览](https://github.com/volcengine/OpenViking)、[上下文分层](https://docs.openviking.ai/en/concepts/03-context-layers)、[会话与记忆](https://docs.openviking.ai/en/concepts/08-session)、[DSH 接入](https://docs.openviking.ai/en/agent-integrations/17-dsh)。许可证按当前仓库核实，不能沿用旧版本印象。

两项目的官方评测采用不同数据集、模型和指标，不能直接用各自宣传数字证明谁更准确。中文同义改写、项目隔离和纠错尤其需要使用我们的数据验证。

## 可视化界面的实际边界

- [Web Studio](https://github.com/volcengine/OpenViking/blob/main/web-studio/README.md)：知识资源、检索、任务与运行诊断。需要 OpenViking Server；页面能打开不等于后端已可用。
- [OpenViking Helper](https://docs.openviking.ai/en/agent-integrations/14-openviking-helper)：macOS / Windows 的 Beta 桌面控制台，有中英文界面；提供接入配置、记忆与技能管理。当前文档列出的本地会话解析覆盖 Claude Code、Codex、TRAE，不能据此推断它完整展示 DSH Main 时间线。
- [官方部署说明](https://docs.openviking.ai/en/guides/03-deployment)：当前 Docker 部署在 `/studio` 提供 Web Studio。界面中的聊天能力依赖 VikingBot；资源与搜索能力可独立使用。

本项目约束 DSH 为唯一 Agent Runtime，因此可采用 OpenViking 数据服务和管理页面，避免默认将 VikingBot 作为第二个个人助理执行入口。Docker 默认包含 Bot，实际部署时需明确是否关闭；关闭后不承诺 Studio 聊天页可用。

## 本机核验

| 项目 | 已观察事实 | 不能推出的结论 |
| --- | --- | --- |
| GBrain 安装 | Assistant Home 内安装版本 `0.46.28.0`；调研时上游 package.json 为 `0.50.5.0` | 上游所有新功能已在本机提供 |
| GBrain 接入 | `~/.dsh/.agent-presets/assistant/agent.cordis.yml` 配置 stdio MCP、`serve --surface verbs`；对应 Bun 进程在运行 | 本轮已经验证全部读写、纠错和跨会话检索 |
| GBrain 存储 | 配置位于 `~/.dsh-plugins/assistant/home/.gbrain/.gbrain/config.json`；`engine=pglite`、`embedding_disabled=true` | 已启用向量检索或后台梦境整理 |
| OpenViking 安装 | DSH `web` Profile 安装并列入 bundle 的 `@openviking/dsh-memory-plugin@0.2.1` | 已部署服务、模型和 Web Studio |
| OpenViking 连接 | 当前 shell 的插件配置解析为 `http://127.0.0.1:1933`；沙箱外只读健康探测也连接失败 | 机器上绝对没有其他端口、远程服务或独立虚拟环境；未读取运行中 DSH 的完整环境变量 |
| OpenViking 配置与桌面端 | 检查的 `~/.openviking` 只有 pending；未见默认 ov.conf / ovcli.conf，也未在 /Applications 发现相关应用 | 曾经从未安装或在其他位置不存在 |
| 待提交数据 | 1,652 个 JSON，含 1,651 个 addMessage、1 个 commitSession；均为 DSH 队列项，均 retries=0；时间跨度北京时间 8 月 24 日至 9 月 17 日 | 这是 1,652 条已生成的长期记忆，或所有内容都可直接迁移 |

证据来自配置和包元数据的选择性读取、进程检查及健康探测。未启动服务、升级、卸载、写入真实记忆或回放真实队列。当前 Codex 会话未暴露这两套 MCP，不能把 DSH 中的接入视为 Codex 已接入。

### 恢复队列的已验证风险

安装版本的回放每次默认处理 50 项，随后清理超过默认 7 天 TTL 的项。在独立临时目录放置 51 条超过 8 天的合成记录，使用始终成功的模拟请求：返回 `replayed=50, deferred=1`，目录却剩余 0 项。这证明 deferred 不保证之后仍可回放。

因此，恢复服务、触发新会话或升级前应先保全队列及 GBrain 完整存储，再制定历史数据导入方案。原始队列未修改，未做恢复尝试。稳定诊断规则见 [KB-078](../../docs/Knowledge/development/knowledge-base.md#kb-078openviking-离线队列的延后回放不等于持久保留)。

## 与项目的冲突及推荐边界

依据[系统架构](../../docs/Knowledge/architecture/system-architecture.md)，Assistant 负责个人身份与记忆策略，DSH 负责执行和会话，各产品保留领域数据权威。

1. **双重记忆权威**：两套技术上可共存，但同一偏好双写后，纠错、删除和召回都必须同步，容易出现旧事实复活。正式使用应明确唯一主记忆后端。
2. **上下文重复**：OpenViking 插件自动追加召回，GBrain 是模型按工具调用取回。同时启用会产生重复片段、不同版本事实和额外消耗；MCP 名称不同不代表语义无冲突。
3. **采集范围**：本机 OpenViking 默认 `syncTurns=true`、`recallPeerScope=all`。它在 Profile 层安装，GBrain 在 Assistant Preset 层接入，两者覆盖范围不同。应先定义个人共享记忆和项目专用资料，再配置 scope；这不等于已证明跨账号泄露。
4. **业务数据归属**：待办、账目、收藏不能因为业务写入失败就改存记忆并宣称业务成功。知识库可以保存检索索引、摘要和来源引用，修改状态仍走对应产品契约。
5. **执行权**：不启用另一套人格 bootstrap 或通用 Agent 作业系统来接管 Assistant。GBrain 的可选 personal-agent bootstrap / Minions 与 OpenViking 的可选 VikingBot 均须按此边界取舍；单纯记忆 MCP 不产生这个冲突。

## 建议的验证与切换顺序

先保全现有数据，再以隔离数据建立 OpenViking 服务与 Studio。用相同小样本比较中文原词/同义改写、带出处问答、偏好更新、删除后不再召回、项目隔离、服务断开及恢复。必须跨新会话验证；commit 返回 accepted 后还应检查后台任务完成与实际召回，不能只看健康检查或 UI。

通过后先停止 GBrain 新写入，保留可回滚的完整备份和旧库；按来源、时间与事实状态迁移必要内容，确认纠错/撤回语义，再移除旧 MCP。当前未发现并验证两项目间的官方无损一键迁移路径，不能把导入 Markdown 当作完整迁移。

学习审计：本轮产生一个可复现的离线恢复诊断，已记录 KB-078。选型仍为建议，不修改系统架构中的已决策边界，不更改业务实现。
