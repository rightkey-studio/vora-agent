# GitHub 工作流和模板

只有 `workflows/vora-*.yml` 是 Vora 的工作流。其余工作流属于上游源码，已在仓库设置里停用，不要启用或修改；`issue-management/`、`review-ownership/` 和 `preview-sizing/` 是它们用的脚本和说明，Vora 不用。

| 工作流 | 什么时候运行 | 做什么 |
| --- | --- | --- |
| `vora-independent-host.yml` | 改到产品代码的 PR 和 `main` 推送 | 在 macOS 和 Windows 上编译运行时、跑测试 |
| `vora-release.yml` | 推送 `v*` tag，或手动运行 | 检查并打包；推送 tag，或手动运行时选了发布，才会发布 |
| `vora-upstream-sync.yml` | 每天，或手动运行 | 评估 DSH 的新版本，只建 Issue，不改代码 |
| `vora-upstream-gate.yml` | 每个 PR，或手动运行 | 核对上游文件和引擎锁，跑测试，试打安装包 |
| `vora-pr-title.yml` | PR 创建和修改 | 检查标题格式，按类型加标签 |
| `vora-disable-upstream-workflows.yml` | `main` 推送 | 停用上游工作流 |

- `README.md` 和 `README.en.md` 是仓库首页，`CONTRIBUTING.md` 和 `CONTRIBUTING.en.md` 是贡献说明，中英文一起改。
- 改 `vora-release.yml` 前先读[发布手册](../vora/docs/release.md)。
