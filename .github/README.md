# Vora Agent

Vora Agent 是 [Vora](https://vora.rightkey.studio) 的本地 Agent 桌面应用。它基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）构建，用一组 DSH 插件把 Vora 的账号、伙伴、语音、内容运营、资讯和工作台带到用户电脑上。

> Built on DeepSeek Harness. Vora Agent 不是 DeepSeek 的官方产品，也不使用 DeepSeek Harness 的名称与标识作为自己的品牌。

## 仓库结构

本仓库是 DeepSeek Harness 的分叉，上游代码保持原样，我们的改动集中在两处：

| 位置 | 内容 |
| --- | --- |
| `vora/` | Vora Agent 自有的一切：插件工作区（`vora/packages/*`）、插件文档与检查脚本、品牌素材、打包与发布脚本、版本号 |
| 上游文件里的 `VORA-PATCH(<id>)` | 换品牌所必需的最小改动，每一处都登记在 [vora/UPSTREAM_CHANGES.md](../vora/UPSTREAM_CHANGES.md) |

`vora/release.json` 记录产品版本和所基于的上游 tag。上游的根目录 README、LICENSE 与 BRAND_GUIDELINES 保持不变。

## 构建安装包

需要 Node 24 以上与 pnpm（版本见根目录 `package.json`）。

```bash
pnpm install --frozen-lockfile
node vora/scripts/package.mjs mac-arm64
```

目标可选 `mac-arm64`、`mac-x64`、`win-x64`。默认构建未签名安装包；`--signed` 走上游的签名流程，需要 Developer ID 与公证（macOS）或代码签名证书（Windows）。产物在 `vora/.build/artifacts/<目标>/`。

## 插件检查

插件检查使用 `vora/.node-version` 指定的 Node，并在 `vora/runtime` 固定的官方 Web DSH 上运行：

```bash
npm ci --prefix vora
npm ci --prefix vora/runtime
DSH_RUNTIME_ROOT="$PWD/vora/runtime/node_modules/@deepseek-ai/dsh" npm run check --prefix vora
```

## 发布与自动更新

推送 `v*` tag 后，[vora-release](workflows/vora-release.yml) 在三个平台构建，并用 `vora/scripts/publish-release.mjs` 创建 GitHub 预发布版本。应用通过 electron-updater 的 generic 渠道读取滚动的 `update-feed` 发布中的渠道文件（`nightly-mac.yml`、`nightly.yml`），渠道文件指向对应版本发布里的安装包。

## 跟进上游

[vora-upstream-sync](workflows/vora-upstream-sync.yml) 每天检查上游新的 rc 与正式 tag，在 `sync/<tag>` 分支上合并并开 PR；[vora-upstream-gate](workflows/vora-upstream-gate.yml) 校验改动登记、插件检查与打包。流程与冲突处理见 [vora/docs/upstream-sync.md](../vora/docs/upstream-sync.md)。

## 致谢

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（MIT）：本应用的底座与执行引擎。
- [Cindy](https://cindy.app)（Apache-2.0）：伙伴系统的部分产品规则与 Codex 接入代码移植自 Cindy，明细见 [vora/NOTICE](../vora/NOTICE)。
