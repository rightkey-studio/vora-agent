# Vora Agent 仓库

Vora Agent 是 Vora 的本地 Agent 桌面客户端，代码、文档和工具都在 `vora/`。本文只写整个仓库通用的规则：目录、命令、检查、提交和密钥。

- 动手前先读 [vora/AGENTS.md](vora/AGENTS.md)：工程原则、产品边界、两个平台的兼容和学习审计。
- 界面设计、交互与验收以 [vora/DESIGN.md](vora/DESIGN.md) 为准。
- 架构、功能机制和操作手册从[文档目录](vora/docs/README.md)找。

## 目录

| 位置 | 内容 |
| --- | --- |
| `vora/apps/` | 客户端界面、桌面外壳、本地服务 |
| `vora/packages/` | 各产品模块和共用组件，包名 `@vora/` |
| `vora/independent/` | 引擎下载与编译、运行时、安装包 |
| `vora/scripts/` | 开发、检查和发布脚本 |
| `vora/docs/` | 文档 |
| `.github/` | 仓库首页、模板和工作流，见 [.github/AGENTS.md](.github/AGENTS.md) |
| `LICENSE`、`THIRD_PARTY_NOTICES.md` | 许可声明。安装包和已发布的客户端都用到它们，不能删 |
| 其他目录和文件 | DeepSeek Harness（DSH）的上游源码 |

**上游源码只读。** 它只是暂时留在仓库里，不要改，也不要在里面加功能；它自带的 `AGENTS.md`、技能和文档只约束 DSH 的开发。打包用的 DSH 按 `vora/independent/runtime-lock.json` 锁定的提交从外部下载，改仓库里的副本不会影响产品。引擎升级见[跟进上游](vora/docs/upstream-sync.md)。

## 命令

需要 Node.js 26.9.0（`vora/.node-version`）、npm 11.19.1 以上、pnpm 11.28.5 和 Go。都在仓库根目录运行：

```sh
npm ci --prefix vora                          # 安装依赖
npm run dev:mac --prefix vora                 # 启动 Mac 开发版
node --test <测试文件>                         # 跑相关的单元测试
node vora/scripts/package.mjs mac-arm64       # 打安装包，不签名
```

开发版可能正被用户使用，没有得到同意不要启动、重启或停掉它。测试用单独的数据目录，不碰 `~/.vora-agent` 里正式版的数据。

## 检查

- 提交和推送时，[lefthook.yml](lefthook.yml) 里的检查会自动运行，只查 Vora 的代码。没通过就修好再提交，不用 `--no-verify` 跳过。
- 日常只跑和改动直接相关的测试，不默认跑全量，已经通过、之后代码没变的不重跑。测试一次跑一份。完整检查见[发布手册](vora/docs/release.md#2-发布前检查)，由工作流和发版前负责。
- 改了行为就改对应的测试；修问题时加一条能重现它的测试。
- 汇报只写实际跑过的检查，没跑的和没在另一个平台上验证的都写明。

## 提交

- 标题用约定式格式加中文说明，例如 `fix(vora): 画布里触控板双指滑动始终是移动`。不同主题分开提交，每个提交都能单独跑通。
- AI 参与的提交，说明末尾保留 `Co-Authored-By` 署名。
- 平时只提交自己改的文件；用户要求收尾时，其他会话留下的改动也按主题分开提交。仓库可能同时有几个会话在用，不在主目录里切分支、`reset` 或 `stash`，需要隔离时另开 worktree。
- 推送、打 tag 和发版都要用户明确同意。发版按[发布手册](vora/docs/release.md)。

## 密钥

密钥、账号和证书不进仓库，也不写进日志、截图和文档。本机用的放在 `.env`，它已被忽略。
