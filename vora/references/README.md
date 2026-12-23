# 引用与调研参考

本目录保存前期调研与外部项目的源码快照，不属于插件源码、依赖或构建输入。

- [历史调研](research/README.md)：保留探索过程和当时的来源，不作为当前开发的额外规范。
- `dsh-remote-web-ui/`：只读外部源码快照，来源与版本见下文。
- `t3code/`、`orca/`、`cindy/`：外部 Agent 引擎接入、多 Agent 调度与伙伴系统的本地参考克隆，被 `.gitignore` 忽略，不提交；来源与版本见下文。

当前开发依据以 [Knowledge](../docs/Knowledge/README.md) 与 [插件说明](../docs/dsh-plugin/README.md) 为准。

## dsh-remote-web-ui

- 上游仓库：https://github.com/zhu1090093659/dsh-web
- 上游分支：`dev`
- 上游路径：`packages/dsh-remote-web-ui`
- 快照提交：`b5e2bc40cde85731405c67320cc51b0e4fccc2ce`
- 快照日期：2026-08-26
- 许可证：Apache-2.0，详见快照内的 `LICENSE`

`dsh-remote-web-ui/` 是上述提交中目标包的原样副本，未包含上游仓库的其他目录和 Git 历史。

## t3code、orca 与 cindy（本地克隆，不提交）

三者都是在固定发布标签上的浅克隆（`git clone --depth 1 --branch <标签>`），保留 `.git` 以便刷新，整个目录被 `vora/.gitignore` 忽略。新机器上需按下表自行克隆；刷新时删掉目录，按新标签重新克隆，并更新下表。

| 目录 | 上游仓库 | 标签 | 提交 | 克隆日期 | 许可证 | 参考重点 |
| --- | --- | --- | --- | --- | --- | --- |
| `t3code/` | https://github.com/pingdotgg/t3code | `v0.1.17`（最新稳定版，不含 nightly） | `7d83e0cad934e53da313b1e4e410695d9706669d` | 2026-12-22 | MIT | Antigravity（`agy acp`）、Codex 等官方 Agent 的引擎接入：`apps/server/src/provider/`、`docs/user/providers-antigravity.md` |
| `orca/` | https://github.com/stablyai/orca | `v1.4.319`（Latest） | `1039097d43420466f3316995617c5ae525066317` | 2026-12-22 | MIT | 用用户自己的订阅调度多个官方 Agent（Claude Code、Codex、agy 等） |
| `cindy/` | https://github.com/makecindy/cindy | `v0.1.200`（Latest） | `05024eb0da87d14b8b11670bad86aae189152d78` | 2026-12-22 | Apache-2.0 | 伙伴运行时、群聊与多引擎：`packages/maker-core/`、`apps/desktop/src/main/`。这一版的 `docs/product-rules/` 已精简，群聊分工、后台任务与伙伴权限的完整规则（`bot-group-chat.md`、`cindy-bots-runtime.md`、`teammate-authority.md`）见上游提交 `9a392a84f9bd0d8ee36cbab0ab20f12c8a76d1c8`（2026-11-04） |
