# 引用与调研参考

本目录保存前期调研与外部项目的源码快照，不属于插件源码、依赖或构建输入。

- [历史调研](research/README.md)：保留探索过程和当时的来源，不作为当前开发的额外规范。
- `dsh-remote-web-ui/`：只读外部源码快照，来源与版本见下文。
- `cindy/`：Cindy 桌面端设计系统与布局的只读参考快照，来源与范围见下文。

当前开发依据以 [Knowledge](../docs/Knowledge/README.md) 与 [插件说明](../docs/dsh-plugin/README.md) 为准。

## dsh-remote-web-ui

- 上游仓库：https://github.com/zhu1090093659/dsh-web
- 上游分支：`dev`
- 上游路径：`packages/dsh-remote-web-ui`
- 快照提交：`b5e2bc40cde85731405c67320cc51b0e4fccc2ce`
- 快照日期：2026-08-26
- 许可证：Apache-2.0，详见快照内的 `LICENSE`

`dsh-remote-web-ui/` 是上述提交中目标包的原样副本，未包含上游仓库的其他目录和 Git 历史。

## cindy

- 上游仓库：https://github.com/makecindy/cindy
- 上游分支：`main`
- 快照提交：`315a72f39086e192760c9f8ab22849715b5b81e5`
- 快照日期：2026-10-25
- 许可证：Apache-2.0，详见快照内的 `LICENSE` 与 `NOTICE`

`cindy/` 只保留设计参考所需路径，均按上游原路径原样复制，不含 Git 历史与其他目录：根目录 `DESIGN.md`、`design-qa.md`、README、许可证文件；`docs/design-rules/`、`docs/product-rules/`、`prototypes/`；`packages/design-tokens/`；`apps/desktop/` 的 `tailwind.config.ts`、`components.json`，以及 `src/renderer/` 下的 `components/{ui,layout,sidebar,settings}`、`layout`、`styles`、`themes`。
