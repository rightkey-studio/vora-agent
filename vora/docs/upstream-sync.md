# 跟进 DeepSeek Harness 上游

本文描述 Vora Agent 的 DeepSeek Harness（DSH）**选择性升级与候选评估流程**（M7）。独立客户端生产构建只读取 [runtime-lock.json](../independent/runtime-lock.json) 中批准的精确上游版本，不再自动合并上游提交；所有采纳、延期和跳过决策统一登记在 [upstream-decisions.json](../independent/upstream-decisions.json)。

构建用的 DSH 源码由 [engine-source.mjs](../independent/engine-source.mjs) 按提交号从 DSH 仓库下载，不读本仓库里的上游文件（[构建步骤](../independent/README.md#构建与验证)）。本仓库里还留着一份上游文件，它们保持原样，改动只出现在 `vora/` 和登记过的 `VORA-PATCH` 位置（[UPSTREAM_CHANGES.md](../UPSTREAM_CHANGES.md)，M6 后仅保留 3 条仓库级登记）。

## 跟哪些版本

只评估 rc 和正式版 tag（`dsh-v<主>.<次>.<修订>` 与 `-rc.<n>`），不跟 alpha、beta 和 main 上的提交。`vora/independent/runtime-lock.json` 记录批准的生产基线 tag、commit、`pnpm-lock.yaml` 摘要、Profile 摘要、数据格式范围、原生模块版本与 `lockDigest`（并与 `vora/release.json` 的 `upstream` 保持一致）。单独发布 Vora 客户端版本时，DSH 锁定摘要 `lockDigest` 保持不变。

## 自动候选评估流程（不自动合并）

1. [vora-upstream-sync](../../.github/workflows/vora-upstream-sync.yml) 每天检查一次，也可手动指定 tag 运行。工作流校验 `runtime-lock.json` 后运行 `discover.mjs` 发现新 tag，下载候选版本后执行：
   - 变更分类：区分仅涉及官方 UI/文档/快照的 `official-ui-only`（推荐 `skip`）与影响 Host 运行时的候选；
   - 9 维度契约比对（`diff-contract.mjs`）与阻断门禁（`compat-gate.mjs`）：检查 Host 服务方法、关键事件、默认配置、预设、权限、插件解析、Session 相邻数据迁移链与业务库格式、原生模块及依赖摘要；
   - 创建或更新评估 Issue，给出结论与手工执行命令。工作流不具备写入代码权限，绝不自动合并或修改 `runtime-lock.json` / `release.json`。
2. 跳过或延期候选版本（不改写生产锁与 `release.json`）：
   ```bash
   node vora/independent/upgrade/promote.mjs --decision skip|defer --tag <tag> --commit <sha> --category <cat> --reason "<原因>" --upgrade-path "<路径>" --rollback-limits "<回退限制>"
   ```
3. 候选升级演练与晋升：
   ```bash
   node vora/independent/export.mjs <engine-dir> --candidate <tag>
   # 在 <engine-dir> 完成 pnpm install、native/system 与 host-libraries 编译后：
   node vora/independent/host-entries.mjs <engine-dir>
   node vora/independent/build.mjs <engine-dir> <runtime-dir> mac-arm64 --candidate <tag> --candidate-commit <sha>
   node vora/independent/upgrade/verify-candidate.mjs <runtime-dir> --mode candidate --candidate-version <ver> --full --report candidate-regression.json
   node vora/independent/upgrade/promote.mjs --decision adopt --tag <tag> --commit <sha> --reason "<原因>" --upgrade-path "<路径>" --rollback-limits "<回退限制>" --gate-report compat-gate.json --regression-report candidate-regression.json
   ```
   候选用 tag 或完整提交号指定，需要的源码和提交记录会自动下载到 `vora/.build`。晋升同时更新 `independent/profile/upstream` 里的预设副本，和锁定文件一起提交。任一门禁或回归未通过时，`promote.mjs` 拒绝晋升，生产锁定文件、预设副本与用户数据保持原状态。
4. [vora-upstream-gate](../../.github/workflows/vora-upstream-gate.yml)、[vora-independent-host](../../.github/workflows/vora-independent-host.yml) 与 [vora-release](../../.github/workflows/vora-release.yml) 均执行 `lock.mjs --check`，确保 CI 与发布使用完全一致的批准运行时组合。

## 仓库同步

产品构建不依赖把上游合并进本仓库。M6 已还原旧版 Desktop、官方 Client 与 `preinstall` 补丁，[UPSTREAM_CHANGES.md](../UPSTREAM_CHANGES.md) 只剩 `agents-entry`、`hooks-scope`、`upstream-automation` 三条仓库级登记。仓库迁移另行安排。

需要让本仓库跟上某个已采纳的 tag 时，手动合并：

```bash
git remote add upstream https://github.com/deepseek-ai/deepseek-harness.git
git remote set-url --push upstream DISABLED
git fetch upstream --tags
git switch -c sync/<tag>
git merge --no-ff <tag>
```

上游改动全部保留，再按登记表放回三条仓库级改动。冲突落在登记表以外的文件，说明有未登记的改动，先查清来源再处理。解决后运行 `node vora/scripts/check-upstream-changes.mjs`，推送分支并开 PR，用 merge commit 合并，不要 squash。

## 采纳前的真机验收

门禁和候选回归通过后、执行 `promote.mjs --decision adopt` 前，在 macOS 上用 `node vora/scripts/package.mjs mac-arm64` 基于候选运行时打出安装包，安装后核对：

- Dock、菜单、关于窗口显示 Vora Agent 与图标，关于窗口有「基于 DeepSeek Harness <版本> 构建」一行，版本号是产品版本。
- 数据在 `~/.vora-agent` 与 `~/Library/Application Support/Vora Agent`，不碰官方 DSH 的 `~/.dsh`。
- 已有数据目录升级后旧会话能继续，预装插件、登录舞台、主题、伙伴、语音和各产品入口能打开。
- 「检查更新」请求的是 Vora Agent 自己的更新源。

## 发布

采纳并通过验收后按[发布手册](release.md)发版。
