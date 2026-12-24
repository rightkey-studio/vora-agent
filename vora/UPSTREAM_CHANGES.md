# 上游改动登记

本仓库是 DeepSeek Harness 的完整拷贝，`vora/`、`.github/README.md`、`.github/README.en.md` 与 `.github/workflows/vora-*.yml` 之外的文件都属于上游。对上游文件的每一处改动都必须在下表登记，并在代码旁写 `VORA-PATCH(<id>)` 标记；二进制素材和删除的文件放不下标记，在「文件」列注明「（无标记）」。`node vora/scripts/check-upstream-changes.mjs` 核对三件事：每个标记都已登记，每个登记的 id 都还有标记或列出的文件，与基于的上游 tag 相比没有未登记的改动文件。

合并上游新版本时按本表逐条核对；冲突只应出现在这些位置。独立客户端迁移（M6）完成后，旧版 Desktop 外壳、预装解析补丁和官方 Client UI 相关的 22 条上游改动均已核销还原，仅保留以下仓库级改动。

| id | 文件 | 改了什么，为什么 |
| --- | --- | --- |
| hooks-scope | `lefthook.yml` | 提交钩子的 oxlint 自动修复与空白检查不作用于 `vora/`：插件工作区有自己的规则与 `npm run check`，上游的 `--fix` 会悄悄改写迁入的插件脚本 |
| agents-entry | `AGENTS.md`（`CLAUDE.md` 是它的软链接） | 开头一段把 Agent 引到 `vora/AGENTS.md` 与本登记表 |
| vora-ui | `AGENTS.md`、`packages/client/AGENTS.md`、`.agents/skills/dsh-code-review/SKILL.md`、`.agents/skills/dsh-pre-push-checks/SKILL.md`、`.agents/skills/dsh-official-plugin-artwork/SKILL.md`、`docs/ui-radius.md`、`docs/ui-radius.zh.md`、`docs/ui-design-review-cases.md`、`docs/ui-design-review-cases.zh.md`、`docs/cookbook/reviewing-ui-design.md`、`docs/cookbook/reviewing-ui-design.zh.md` | Vora 界面的开发、评审和验收统一遵循 [DESIGN.md](DESIGN.md) |
| vora-ui-pairs | （无标记）`docs/ui-radius.i18n.yaml`、`docs/ui-design-review-cases.i18n.yaml`、`docs/cookbook/reviewing-ui-design.i18n.yaml` | 同步中英文文档的配对记录 |
| upstream-ui-skill | （无标记）`.agents/skills/dsh-client-ui-ux/SKILL.md`、`.agents/skills/dsh-client-ui-ux/references/alignment.md`、`.agents/skills/dsh-client-ui-ux/references/icons.md`、`.agents/skills/dsh-client-ui-ux/references/spacing.md` | 删除上游界面设计技能及附录，合并上游时保留删除状态 |
| upstream-automation | （无标记）`.github/dependabot.yml`（删除） | 依赖升级只随上游版本进入；Dependabot 会让我们的依赖偏离上游锁文件。上游工作流文件保留，在仓库设置里停用（见 `vora-disable-upstream-workflows.yml`） |
