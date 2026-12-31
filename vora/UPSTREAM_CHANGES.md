# 上游改动登记

本仓库还留着一份 DeepSeek Harness 的源码。Vora 自己的文件是 `vora/`、根目录的 `AGENTS.md`（`CLAUDE.md` 是它的软链接）和 `lefthook.yml`，以及 `.github/` 里的 `README.md`、`README.en.md`、`CONTRIBUTING.md`、`CONTRIBUTING.en.md`、`AGENTS.md`、`pull_request_template.md`、`release.yml`、`ISSUE_TEMPLATE/` 和 `workflows/vora-*.yml`；其余都是上游文件，只读，打包也不用它们。已有的改动都在下表登记，并在代码旁写 `VORA-PATCH(<id>)` 标记；二进制素材和删除的文件放不下标记，在「文件」列注明「（无标记）」。`node vora/scripts/check-upstream-changes.mjs` 核对三件事：每个标记都已登记，每个登记的 id 都还有标记或列出的文件，与基于的上游 tag 相比没有未登记的改动文件。

独立客户端迁移（M6）完成后，旧版 Desktop 外壳、预装解析补丁和官方 Client UI 相关的 22 条上游改动均已核销还原，只剩以下几条。不再新增登记。

| id | 文件 | 改了什么，为什么 |
| --- | --- | --- |
| vora-ui | `packages/client/AGENTS.md`、`.agents/skills/dsh-code-review/SKILL.md`、`.agents/skills/dsh-pre-push-checks/SKILL.md`、`.agents/skills/dsh-official-plugin-artwork/SKILL.md`、`docs/ui-radius.md`、`docs/ui-radius.zh.md`、`docs/ui-design-review-cases.md`、`docs/ui-design-review-cases.zh.md`、`docs/cookbook/reviewing-ui-design.md`、`docs/cookbook/reviewing-ui-design.zh.md` | Vora 界面的开发、评审和验收统一遵循 [DESIGN.md](DESIGN.md) |
| vora-ui-pairs | （无标记）`docs/ui-radius.i18n.yaml`、`docs/ui-design-review-cases.i18n.yaml`、`docs/cookbook/reviewing-ui-design.i18n.yaml` | 同步中英文文档的配对记录 |
| upstream-ui-skill | （无标记）`.agents/skills/dsh-client-ui-ux/SKILL.md`、`.agents/skills/dsh-client-ui-ux/references/alignment.md`、`.agents/skills/dsh-client-ui-ux/references/icons.md`、`.agents/skills/dsh-client-ui-ux/references/spacing.md` | 删除上游界面设计技能及附录，合并上游时保留删除状态 |
| upstream-automation | （无标记）`.github/dependabot.yml`（删除） | 依赖升级只随上游版本进入；Dependabot 会让我们的依赖偏离上游锁文件。上游工作流文件保留，在仓库设置里停用（见 `vora-disable-upstream-workflows.yml`） |
