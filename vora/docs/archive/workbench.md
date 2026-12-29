# 旧任务看板（已退下）

应用里只有一个「任务看板」，规则见[任务看板方案](../task-board/README.md)，接口见[接口约定](../features/task-board.md)。本文只说明被它替换的那一版（空间、项目、周期、今天页和回顾）留下了什么。

- 界面、本地服务、`organizer_*` 工具、`organizer` 技能和 `workbenchCapture` 接口在 2026-12-27 一起删除，内容运营改为投递到新看板。
- 旧数据留在 `~/.dsh-plugins/workbench/workbench.sqlite`（设置过 `DSH_PLUGINS_HOME` 时在那个目录下）。应用不打开、不修改、不删除它，也不把里面的任务搬到新看板。从 Super DSH 迁移时，这个目录按普通文件原样带过去。
- 导航入口沿用 `dsh-workbench` 这个编号，因为用户保存的导航顺序和位置里记着它。改名会让看板回到默认位置。
- 旧版的模型、状态规则和检查记录在 git 历史里：`git log -- vora/docs/archive/workbench.md vora/packages/app-workbench`。
