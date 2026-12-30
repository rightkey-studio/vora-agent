# 旧任务看板（已退下）

这一版有空间、项目、周期、今天页和回顾，2026-12-27 被[后来的任务看板](task-board/README.md)替换；后来的那一版也在 2026-12-30 删除。本文只说明最早这一版留下了什么。

- 界面、本地服务、`organizer_*` 工具、`organizer` 技能和 `workbenchCapture` 接口在 2026-12-27 一起删除。
- 旧数据留在 `~/.dsh-plugins/workbench/workbench.sqlite`（设置过 `DSH_PLUGINS_HOME` 时在那个目录下）。应用不打开、不修改、不删除它。从 Super DSH 迁移时，这个目录按普通文件原样带过去。
- 两版的导航入口都用 `dsh-workbench` 这个编号，用户保存的导航顺序和位置里可能还记着它。没有这个页面了，读到时跳过。
- 旧版的模型、状态规则和检查记录在 git 历史里：`git log -- vora/docs/archive/workbench.md vora/packages/app-workbench`。
