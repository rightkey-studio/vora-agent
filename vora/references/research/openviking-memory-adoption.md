# OpenViking 长期记忆接入调研

日期：2026-09-17。范围：官方文档与源码；本报告不代表本机已安装、启动、写入或完成实机验收。调研期间未上传现有会话、离线队列、文档或记忆。本机实施结果由当前任务另行记录。

## 结论与建议

OpenViking 适合成为 Codex 与 DSH 共用的长期记忆后端。它同时提供自动采集/抽取、显式记忆工具、目录检索与可视化；但“本地部署”只决定数据库位置，模型是否接收内容取决于另外的模型配置。先确定模型与采集范围，再启用客户端写入。

建议用一个本地服务、一个个人身份和不同项目 peer；DSH 继续承担唯一 Runtime，Assistant 保留人格与记忆策略。先验证个人偏好和项目事实，不引入 VikingBot，也不把记忆库变成待办或财务账本。Assistant 打包接入组件可作为后续产品化方向；不应把 Python 服务、模型与库目录强塞进插件包。

## 版本与证据边界

- 当前 PyPI 发布版本为 **0.4.20**，2026-09-14 发布，对应官方 tag `v0.4.20`；提供 Python 3.10+、macOS 14+ arm64 wheel。官方 wheel 构建工作流检查包内 `web_studio/dist/index.html`，因此该版本的 wheel 不是只有 API、必须另外搭前端的旧形态。[PyPI](https://pypi.org/project/openviking/)、[tag 构建流程](https://github.com/volcengine/OpenViking/blob/v0.4.20/.github/workflows/_build.yml)、[tag Studio 挂载](https://github.com/volcengine/OpenViking/blob/v0.4.20/openviking/server/app.py)
- 本轮补充研究固定在 main 提交 `8ae1700232e8ebe32f0199267fd3d3a9592a52e9`。该提交 Codex 插件 manifest 为 **0.9.0**，DSH package 为 **0.4.1**；这不是 npm 发布状态或本机安装状态。[Codex manifest](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/examples/codex-memory-plugin/.codex-plugin/plugin.json)、[DSH package](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/examples/dsh-memory-plugin/package.json)
- Helper 下载入口当前指向 **0.0.19 Beta**，提供 macOS arm64/x64 和 Windows x64。[官方 README](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/README.md)
- 官方 Docker 构建矩阵包括 `linux/amd64`、`linux/arm64`，但不能仅凭流水线推定某个具体 tag 的镜像已成功发布；安装前仍须检查 manifest。[构建矩阵](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/.github/workflows/build-docker-image.yml)
- 主项目许可证为 AGPLv3，CLI 与 examples 为 Apache-2.0；官方文档站底部的 Apache-2.0 不是整个服务的许可证。[官方许可证划分](https://github.com/volcengine/OpenViking/blob/v0.4.20/README.md#license)

## 1. 数据位置、增长与出网

### 配置、实体存储、逻辑目录要分开理解

| 层 | 默认/可配置位置 | 内容 |
| --- | --- | --- |
| 服务配置 | `~/.openviking/ov.conf`；支持显式路径 | 数据目录、模型端点、认证、抽取策略 |
| 客户端配置 | `~/.openviking/ovcli.conf` | 客户端连接服务的地址与身份 |
| 服务数据库 | `storage.workspace`，默认 `./data`，相对启动工作目录 | 内容、索引、内部持久化状态 |
| 内容层 | AGFS/RAGFS 本地文件后端 | 原文、资源、记忆 Markdown、摘要、会话归档、多媒体 |
| 索引层 | 本地 VectorDB 后端 | 向量、URI、摘要及元数据 |
| 本地嵌入模型 | 默认 `~/.cache/openviking/models` | GGUF 权重；可用 `embedding.dense.cache_dir/model_path` 指定 |
| 客户端旁路数据 | `~/.openviking` 下插件的 pending、logs 等 | 未送达写入、hook 状态、诊断日志，独立于服务库 |

原生部署应显式给 `storage.workspace` 一个绝对路径，避免从不同 cwd 启动出两个库。Docker 当前默认工作目录为 `/app/.openviking`，其 `./data` 对应 `/app/.openviking/data`；使用官方绑定挂载时才映射到主机 `~/.openviking/data`。不要将容器内部路径当成本机硬盘路径。[存储配置源码](https://github.com/volcengine/OpenViking/blob/v0.4.20/openviking_cli/utils/config/storage_config.py)、[存储架构](https://docs.openviking.ai/en/concepts/05-storage)、[部署说明](https://docs.openviking.ai/en/guides/03-deployment)

`viking://~/memories` 是当前用户记忆的逻辑 URI，不是可直接由 shell 打开的目录。服务将用户、租户和 peer 映射到物理后端；直接修改底层文件会绕开索引维护。CLI/API 的删除和移动负责同步向量索引。[存储架构](https://docs.openviking.ai/en/concepts/05-storage)

容量增长包括：原始资源/附件、完整会话与工具输出、抽取记忆与摘要、向量索引、队列、审计/版本/日志、模型权重。短小的“记忆页”不代表只保存那几个句子。没有适用于所有负载的固定每日增长值；启用前记录库和模型目录基线，再用一周真实流量测量。不能宣称 commit 会删除历史以节省空间。

### 哪些内容可能离开这台 Mac

| 配置/动作 | 发送内容与目标 |
| --- | --- |
| 本地服务 + 本地 embedding + 本地 VLM | 记忆处理无需将内容发给云模型；安装包、模型权重下载仍有网络流量 |
| 云 embedding | 待索引文本/所用多模态内容、查询文本发到配置的 embedding 端点 |
| 云 VLM | 摘要/抽取所需会话、资源片段、已有候选记忆；图像理解可能发送图像内容或 URL |
| 云 query planner / reranker | 查询及相关上下文、候选文档片段，依相应请求和配置 |
| 远程 OpenViking / S3 / VikingDB | 客户端采集内容或对应内容/索引离开本机 |
| 云端 Codex / DSH 模型 | 召回并注入 Agent 上下文的记忆仍会发送到该 Agent 原本使用的模型；数据库本地不改变这条路径 |
| Helper 的同步 | 选中的本地规则、记忆、skill 发到当前激活的 OpenViking 服务 |

这张表是根据官方模型、抽取和集成链路推导的数据流，不代表已经抓包验证所有请求。默认 embedding 在当前源码是本地 `bge-small-zh-v1.5-f16`，512 维；首次构造会从 Hugging Face 下载 GGUF 并加载 `llama-cpp-python`，依赖未安装会报错。VLM 默认空配置，不会神奇地获得完整抽取能力。[模型设置](https://docs.openviking.ai/en/configuration/01-server)、[本地 embedder 源码](https://github.com/volcengine/OpenViking/blob/v0.4.20/openviking/models/embedder/local_embedders.py)

官方支持 Ollama 和 OpenAI-compatible 本地模型路线。文本记忆先验证文本模型；若要处理图片等资源，再确认相应模型确有多模态能力。更换 embedding 模型/维度可能需要重建索引，不能随意在已有库上切换。[配置指南](https://docs.openviking.ai/en/guides/01-configuration)

OpenTelemetry `tracer.enabled` 默认 `false`。这只证明该追踪器的默认配置，不能作为全部组件“零外呼”的证明。上传资源、网页导入、模型下载、外部解析服务均有各自网络边界。[遥测源码](https://github.com/volcengine/OpenViking/blob/v0.4.20/openviking_cli/utils/config/telemetry_config.py)

### 隔离粒度

- account 是租户边界；user 拥有私人记忆、会话和资源。
- `viking://resources` 默认在同 account 内共享；个人敏感资源应使用用户私有路径或配置资源 ACL。
- peer 是同一 user 下的项目/交互对象范围，不是第二个账号。自动 recall 的 `actor` 范围仍可包含用户级信息和允许的共享资源，并非硬隔离一切内容。
- Codex 与 DSH 若要共享“我是谁、我喜欢什么”，应使用同一用户；项目事实用稳定 peer。默认 git peer 基于规范化 origin，多个 worktree/clone可归一；非仓库目录需要显式 peer 才有稳定项目范围。
- 无 root key 的本地开发模式不是完整多租户认证边界。单机个人试用应绑定 loopback；对外访问另设用户密钥。[多租户](https://docs.openviking.ai/en/concepts/11-multi-tenant)、[ACL](https://docs.openviking.ai/en/concepts/15-acl)、[Codex peer](https://docs.openviking.ai/en/agent-integrations/04-codex#workspace-peer)

## 2. 可视化能看什么

| 界面 | 官方实现可观察的维度 | 关键限制 |
| --- | --- | --- |
| Web Studio 资源/目录 | URI 树、目录、原文与摘要、资源导入、文件预览 | 查看实际服务数据；不是本地 Finder 文件夹 |
| Web Studio 检索 | 查询、范围/过滤、候选结果和详情 | 有页面不等于 embedding、索引正常 |
| Web Studio 运维 | 任务、队列/组件状态、请求日志、token 趋势、上下文提交活动 | 数据取决于观测配置及实际流量，不是完整磁盘容量管理器 |
| Web Studio 用户/策略 | 用户、记忆类型和 self/peer/working-memory 策略 | 自定义类型名不等于自动生成正确的抽取模板 |
| Web Studio 经验 | experience、trajectory、来源轨迹 | 需启用并实际产生相应经验数据 |
| Web Studio sessions/chat/compile | Bot 会话、聊天、知识编译 | 依赖 VikingBot；不能当作 DSH Main 历史总览 |
| Helper | Agent 集成状态、本地会话轨迹、本地规则/记忆/skill 路径和同步状态、服务端分类内容 | Beta；官方会话解析列出 Claude Code、Codex、TRAE，未承诺 DSH Main 全时间线 |

前五项综合官方 Web Studio README 与固定提交 `web-studio/src/routes` 源码，具体 UI 在当前 tag 中仍需逐页核验。Helper 显式同步前会读取本机相关 Agent 配置/文件，选中内容发送到激活的服务；不应一键将所有历史作为初始化数据。[Web Studio](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/web-studio/README.md)、[路由源码](https://github.com/volcengine/OpenViking/tree/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/web-studio/src/routes)、[Helper](https://docs.openviking.ai/en/agent-integrations/14-openviking-helper)

官方 Docker 默认带并启动 Bot，可以关闭。无 `ov.conf` 时 entrypoint 仅提供等待初始化的 503 JSON，不是可用的空数据库 Studio。原生 0.4.20 源码将 VLM 实例获取延迟至抽取阶段，因此“仅本地 embedding，先启动 UI/目录”有实现依据，仍需实机验收；它不等于长期记忆已启用。[entrypoint](https://github.com/volcengine/OpenViking/blob/v0.4.20/docker/openviking-entrypoint.sh)、[compressor](https://github.com/volcengine/OpenViking/blob/v0.4.20/openviking/session/compressor_v3.py)

## 3. 自动沉淀、明确记住、修正与删除

自动链路是：客户端采集消息 → 服务会话 → commit 归档 → 后台摘要/抽取 → 候选去重/合并/冲突删除 → 文件与向量 → 后续召回。commit 返回 accepted 不等于最终已记住；应等后台完成、检查记忆内容，再从另一会话用同义问法检索。[会话概念](https://docs.openviking.ai/en/concepts/08-session)

显式 MCP `remember(messages)` 创建一次性服务器会话并触发 `commit_async`。它只有消息参数，没有 `category` 或 `target_uri` 参数；仍经过模型抽取，并不是指定一句话原样落到指定页。若需要严格指定原文/路径，可以用 `write(uri, content, mode)`；这是确定的文件写入，两种操作的验收应区分。[MCP 实现](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/openviking/server/mcp_endpoint.py)

修正可通过新会话明确覆盖旧事实，后台有 merge/delete 决策；也可用内容 edit 精确更改。后者应检查索引刷新与结果。`forget(uri)` 删除指定对象，文件系统删除会维护向量，但不能由此宣称所有历史会话、memory_diff、版本、备份中都已清除旧值；历史源再次抽取是否会使旧事实复活必须列为验收用例。[存储删除](https://docs.openviking.ai/en/concepts/05-storage)、[会话审计](https://docs.openviking.ai/en/concepts/08-session)

## 4. Codex、DSH 与 Assistant 整合

Codex 集成文档列出 Node.js ≥22、Codex ≥0.130，旧说明提到 `plugin_hooks`。本机 CLI `0.154.0-alpha.6.2` 的 features 列表已将 `plugin_hooks` 标为 removed，当前稳定开关为 `hooks=true`；不能照搬旧开关。安装插件也不等于信任其 hook，须按当前 Codex 的 `/hooks` 流程审核。插件用 SessionStart 注入 profile/index，UserPromptSubmit 召回，Stop 采集，PreCompact 和 SessionEnd 提交。SessionEnd 文档要求 Codex≥0.145、正常退出；app-server 延迟或异常退出依赖后续 SessionStart 的闲置恢复。桌面 app 是否实际执行每个 hook仍需逐项实测，不能以 MCP 工具出现替代自动采集验收。[Codex 集成文档](https://docs.openviking.ai/en/agent-integrations/04-codex)、[Codex hooks](https://learn.chatgpt.com/docs/hooks)

DSH bundle 以 Cordis 插件进程内跟随会话，自动召回并采集 user/assistant，工具结果可选。每个 DSH 子会话映射独立服务会话；MCP 代理则是 Profile 级进程，所以显式 remember 使用短会话、actor peer取进程启动时身份。多个工作区共用一进程时要检查显式写入归属，不能假定它永远跟随当前会话 cwd。`syncTurns:false` 在当前官方实现是只读边界，包括不回放旧 pending；旧安装版本应读实际源码确认。[DSH 文档](https://docs.openviking.ai/en/agent-integrations/17-dsh)

官方 Capability Reference 的 DSH段落同时出现“7 native tools/0.4.0”与“服务器 MCP surface”的不一致文本。本报告以固定提交 package/source及专属 DSH文档为准，不将那一行当作当前工具契约。[能力总览](https://docs.openviking.ai/en/agent-integrations/16-capability-reference)

对 Assistant 的建议是职责协调而非盲目删除：人格、用户主动配置、系统上下文规则继续由 Assistant 管理；DSH 历史继续服务会话恢复；OpenViking承担可检索的长期事实。特别是 OpenViking内置 identity/soul 类型也会抽取助理人格，若 Assistant 已有权威 persona，应在 memory policy中排除这两类，避免双重人格权威。Codex 自带文件记忆与该服务也是独立渠道，是否停写应显式决策，不能把安装插件当作已替换宿主记忆。[记忆类型](https://docs.openviking.ai/en/concepts/02-context-types)

将来 Assistant 安装器可安装受支持版本的 DSH adapter，并配置同一服务地址、用户与写入范围；后端服务与模型由独立生命周期管理。必须避免在 Profile 与 Assistant Preset 同时挂两份 capture/recall。该方案是建议，尚未作为本项目架构变更实施。

## 5. 财务、工作、生活等分类

支持分类，但存在三个层次：

1. **目录/页面，最直接。** 为明确保存的资料指定用户私有路径，例如 `viking://~/resources/finance/notes.md`、`.../work/decisions.md`、`.../life/routines.md`。可浏览、编辑、限定目录检索；用官方写入 API维护索引。原始财务资料优先放用户私有资源，不能无意写到 account 共享资源。
2. **默认记忆类型。** profile/preferences/entities/events 等按语义组织；entities 自带 category字段及 `category/name.md` 文件名模板。这适合“工作项目属于实体、饮食习惯属于偏好”，但不是保证所有内容严格按财务/工作/生活三栏自动分区。
3. **自定义抽取类型。** 服务加载 YAML memory templates（`memory.custom_templates_dir`），可声明 `memory_type`、描述、目录、文件名模板、字段及合并规则；会话/用户/部署 memory policy选择类型与 self/peer范围。用户策略优先级为 Session > User > deployment > kernel。未知类型会拒绝，不是随便在policy里填`finance`就完成分类器。

来源：[自定义模板配置](https://docs.openviking.ai/en/guides/01-configuration#memory)、[实体模板源码](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/openviking/prompts/templates/memory/entities.yaml)、[policy验证源码](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/openviking/session/memory_policy.py)、[用户策略界面](https://github.com/volcengine/OpenViking/blob/8ae1700232e8ebe32f0199267fd3d3a9592a52e9/web-studio/src/routes/users/-components/custom-memory-policy.tsx)

建议先用默认记忆类型 + 私有分类目录，不急于开发自定义类型。验证“记住我偏好简短回复”“项目事实更新”“工作与生活分域检索”后，再根据真实误分类调整模板。财务记忆可以保存偏好、规则、摘要和账本引用；金额流水、对账与交易状态仍需可靠业务账本，不能依赖模型抽取保证完整准确。

## 实机验收清单

- 确认绝对 workspace、模型缓存、客户端队列位置；记录初始磁盘大小。
- UI打开、服务ready、目录可读分别验证；不把三者当作记忆成功。
- 用纯合成事实验证显式remember → 任务完成 → 内容正确 → 新会话同义召回。
- 自动capture/commit同样验收，检查真正触发的hook/DSH事件和发送范围。
- 更新事实后不再召回旧值；忘记后再次查询，并检查历史重抽取风险。
- 同用户不同peer检索、个人共享偏好、用户私有资源分别测试。
- 断线时不阻塞Main，恢复后不丢队列、不重复写；现有旧队列不自动导入。
- 模型出网目标和内容范围获得用户明确选择后，再启用真实采集。

学习审计：本报告的主要产出是选型与接入研究。未运行服务或真实记忆测试；不将源码推导写成已完成实机结论，不更新正式架构真源。
