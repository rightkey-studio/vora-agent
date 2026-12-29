# 伙伴系统切换与回退手册

本手册把日常 Desktop Profile（`~/.dsh/profiles/desktop`）和插件数据（`~/.dsh-plugins`）从伙伴系统之前的 Assistant Main 切到伙伴系统第一期，并写明怎么原样退回。流程是「备份 → 切换 → 全新 Vora」：旧 Vora 的会话、记忆和规则不迁移，整份备份后清掉，Desktop 再打开时是一位按包内默认值初始化的 Vora（A-126）。插件版本围栏是 `>=0.2.1-rc.3`，没有上界（A-129），本手册在官方 DeepSeek Harness Desktop `0.2.1-rc.3` 上演练过。每一步都由你在终端里执行；你的真实目录只在备份之后由下面列出的命令改动。

## 切换后有什么不同

- 用户的主助理是 Vora 的主任务。她是全新的：时间线、`memories/` 都是空的，身份与规则是包内默认值；旧 Main、旧 Vora 预设伙伴和你在 Hub 里改写过的 Assistant 规则都只在第 5 步的备份里，随时可以按第 11 步或 `eva-backup.mjs restore` 放回。
- OpenViking 不再使用：2026-11-12 起已从本项目与本机移除（KB-251），伙伴与语音助手只用 Vora 自己的记忆。
- 语音助手（Call）在第一期没有接入伙伴系统（A-123）：打开主会话、沉浸体验里的文字聊天、语音任务的排队与恢复、提问卡片的语音预填都不可用，Call 的 bug 本期不修。详见 [Assistant](../features/assistant.md)「语音助手（Call）」。
- 普通项目会话（非伙伴）回到官方队列：一轮失败后排队的输入不自动续跑，Desktop 退出时未开始的排队输入被清空；暂停与继续、排队项带图编辑也没有了（D-091、D-092）。前两项可以用第 10 步的可选补丁找回。
- 伙伴与真实模型的对话还没有验收过（第一期 P2 AC3、P4 AC7 延后）：切换后你发给 Vora 的第一句话就是第一次真实模型调用。

## 变量

下面的命令都假设先在同一个终端里设好这些变量。`REPO` 是 Profile 链接插件的代码目录（第 3 步会显示它；伙伴系统之前是 `$HOME/github/dsh-plugins`）。

```sh
APP="/Applications/DeepSeek Harness.app"
EXE="$APP/Contents/MacOS/DeepSeek Harness"
CLI="$APP/Contents/Resources/runtime/cli/bin/dsh"
REPO=$HOME/github/dsh-plugins
W=~/dsh-switch/$(date +%Y%m%d-%H%M)   # 本次切换的工作目录：备份、快照、记录都在这里
manifest() { (cd "$1" && find . -type f -print0 | sort -z | xargs -0 md5 -r) }
mkdir -p "$W"
```

## 1. 退出 Desktop

从菜单「退出」DeepSeek Harness（关窗口不够），确认 `pgrep -fl "DeepSeek Harness"` 没有输出。切换期间如果弹出更新提示，点「稍后更新」；更新以后先跑第 4 步的门禁再用。官方 Desktop 不能关闭更新检查，但不会自己下载或在退出时安装（`autoDownload`、`autoInstallOnAppQuit` 均为 `false`），只有服务端强制更新（「Update to continue」）会要求更新后才能继续，详见 [Assistant](../features/assistant.md)「升级韧性」。

## 2. 备份

```sh
ditto ~/.dsh "$W/backup/dsh"
ditto ~/.dsh-plugins "$W/backup/dsh-plugins"
manifest ~/.dsh > "$W/backup/dsh.md5"
manifest ~/.dsh-plugins > "$W/backup/dsh-plugins.md5"
diff <(manifest "$W/backup/dsh") "$W/backup/dsh.md5" && diff <(manifest "$W/backup/dsh-plugins") "$W/backup/dsh-plugins.md5" && echo 备份一致
```

两个 `diff` 都没有输出、最后打印「备份一致」才继续。这是第 11 步整体回退用的全量备份；`~/.openviking` 在切换中不被读写，不需要备份。

## 3. 记下切换前的代码

```sh
git -C "$REPO" rev-parse HEAD > "$W/code-before.txt"
git -C "$REPO" status --short > "$W/code-before-status.txt"
```

`code-before-status.txt` 不为空说明代码目录里有未提交的改动：先自己提交或另存，第 4 步会切换这个目录的代码。

## 4. 切换代码，记下 Profile，跑升级门禁

把 `REPO` 切到合入了伙伴系统的提交（怎么合入、合到哪个分支由你决定，本手册不合并分支），然后：

```sh
cd "$REPO" && npm ci
ELECTRON_RUN_AS_NODE=1 "$EXE" scripts/desktop/inspect-profile.mjs "$APP" > "$W/profile-before.json"
ELECTRON_RUN_AS_NODE=1 "$EXE" scripts/upgrade-gate.mjs "$APP" | tee "$W/gate.txt"
```

`profile-before.json` 记下还没动过的 Profile：`plugins` 是每个插件链接到的目录，`runtimeOverrides` 是补丁时代留下的 9 个覆盖包；此时 `clean` 为 `false`，命令以退出码 1 结束，这是预期的。

门禁在系统临时目录里新建隔离的 Home，用模型桩启动这个 Desktop 版本：版本围栏、全部插件启动、伙伴引擎接口、页面与伙伴聊天、Vora 的工具与队列、重启恢复。最后一行是「升级门禁：通过」才继续；不通过就按第 11 步退回代码，不要动数据。

## 5. 备份旧 Vora

```sh
cd "$REPO"
node scripts/eva-backup.mjs backup --to "$W" | tee "$W/eva-backup.json"
B=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).backup)' "$W/eva-backup.json")
node scripts/eva-backup.mjs verify "$B"
```

`backup` 只读你的真实目录，把旧 Vora 的数据复制到 `$W/eva-backup-<时间>/`：`~/.dsh-plugins/assistant/` 整个目录（旧 Main 的状态、旧预设伙伴、主目录）、`~/.dsh-plugins/config.json`（含你改写过的 Assistant 规则）、旧 Main 与旧预设伙伴的 DSH Session（工作目录在 `~/.dsh-plugins/assistant/` 下的会话文件夹）和 DSH 的 `assistant` 预设目录，并写 `manifest.md5`。输出里 `consistent` 为 `true`（`changedDuringCopy`、`notCopied` 都为空）才继续；不为 `true` 说明 Desktop 没有完全退出。

## 6. 切换到全新 Vora，清理 Profile

```sh
node scripts/eva-backup.mjs reset "$B" | tee "$W/eva-reset.json"
```

`reset` 先确认备份与清单一致、你的数据自备份以来没有变化（有变化就拒绝，回到第 5 步重新备份），再删除第 5 步备份的那些数据、从 `config.json` 去掉 `assistant` 一段；其他插件的数据和普通项目会话不动。

再把补丁时代的覆盖包从 Profile 里移除（官方插件命令，要求 Desktop 已退出），覆盖目录移到工作目录里保存：

```sh
"$CLI" plugin --profile desktop remove @deepseek-ai/dsh-agent-loop @deepseek-ai/dsh-api-session-controller \
  @deepseek-ai/dsh-client-ui-chat @deepseek-ai/dsh-client-ui-conversation @deepseek-ai/dsh-client-ui-user-questions \
  @deepseek-ai/dsh-session-format-catalog @deepseek-ai/dsh-session-format-v3-to-v4 @deepseek-ai/dsh-session-persistence-jsonl \
  @openviking/dsh-memory-plugin
mv ~/.dsh/profiles/desktop/runtime-overrides "$W/runtime-overrides-removed"
node "$REPO/scripts/desktop/install.mjs" "$APP"
```

`install.mjs` 用官方命令把 `REPO/packages` 下的每个插件链接进 Profile（已链接的照旧）。`profile-before.json` 里有、`REPO/packages` 里没有的插件，用 `"$CLI" plugin --profile desktop remove @dsh-plugins/<名字>` 移除。然后检查：

```sh
ELECTRON_RUN_AS_NODE=1 "$EXE" "$REPO/scripts/desktop/inspect-profile.mjs" "$APP" | tee "$W/profile-after.json"
```

`clean` 为 `true`（没有覆盖目录、没有替换官方包的依赖、插件目录都在、没有被跳过的 bundle）才继续。

## 7. 打开 Desktop 验证

打开 DeepSeek Harness：

- 启动页结束，侧栏「Vora」只有 Vora，隐藏列表里也没有旧预设伙伴；
- 打开 Vora：时间线是空的，输入框上方没有「DSH 引擎不可用」的提示；她的设置里「性格」是包内默认的 Vora 身份，「记忆」为空；
- 「设置 → 个性化」里的规则都是包内默认值；
- 给 Vora 发一句话，她用 DSH 默认模型回答（第一次真实模型调用）；报「no API key」之类的错误时，在 Vora 的设置「模型」里换成有凭证的模型再发；
- 「常用」里的工作台等产品页能打开，Vora 能调用工作台工具；
- 官方工作区里原来的项目会话还在，能打开。

伙伴聊天里出现「DSH 引擎不可用：当前 DSH 缺少伙伴需要的接口（…）」时，说明这个 Desktop 版本缺少伙伴引擎用到的接口：聊天记录和设置都在，但不能对话，按第 11 步回退或等新版本。

## 8. 想要旧数据里的某些内容

旧 Vora 的记忆不自动导入。需要时从备份里自己整理，再在 Vora 的「记忆」里新建或让她写入；旧对话的原文在备份的 DSH Session 里。要整份放回旧 Vora（例如放弃切换），Desktop 退出后：

```sh
node scripts/eva-backup.mjs restore "$B"
```

`restore` 按清单放回，结束时 `consistent` 为 `true`；被替换下来的全新 Vora 移到 `$B/displaced-<时间>/`，不删除。代码目录仍是伙伴系统的版本，所以这只用来取回数据；完整回到切换前用第 11 步。

## 9. 收尾

确认一切正常后，工作目录 `$W` 里的两份备份含有你的聊天与记忆原文：全量备份保留到你决定不再回退为止，`eva-backup-<时间>/` 是旧 Vora 的存档，按需保留。

## 10. 可选：普通项目会话的队列补丁

只在需要普通项目会话「失败后自动续跑下一条」「退出时保留排队输入」时应用（D-091）。它把官方 `dsh-agent-loop` 的补丁副本放进 Profile 的 `runtime-overrides`，代价是每次 Desktop 更新前要先撤回、更新后重新核对（补丁只认 `0.2.1-rc.3` 的官方文件，混用旧覆盖包会重现启动卡死，KB-109）。Desktop 退出后：

```sh
ELECTRON_RUN_AS_NODE=1 "$EXE" "$REPO/scripts/patch-dsh-queue.mjs" --desktop "$APP" ~/.dsh/profiles/desktop          # 只核对补丁与官方文件是否匹配
ELECTRON_RUN_AS_NODE=1 "$EXE" "$REPO/scripts/patch-dsh-queue.mjs" --desktop "$APP" ~/.dsh/profiles/desktop --apply  # 应用
ELECTRON_RUN_AS_NODE=1 "$EXE" "$REPO/scripts/patch-dsh-queue.mjs" --desktop "$APP" ~/.dsh/profiles/desktop --revert # 撤回
```

应用后 `inspect-profile.mjs` 会报告这一个覆盖包（`clean` 为 `false`），这是预期的；撤回后不留覆盖目录、依赖和链接，`clean` 回到 `true`。接受 Desktop 更新之前先撤回。

## 11. 回退

任何一步之后都可以回到切换前。Desktop 退出后：

```sh
mkdir -p "$W/after"
mv ~/.dsh "$W/after/dsh" && mv ~/.dsh-plugins "$W/after/dsh-plugins"
ditto "$W/backup/dsh" ~/.dsh && ditto "$W/backup/dsh-plugins" ~/.dsh-plugins
diff <(manifest ~/.dsh) "$W/backup/dsh.md5" && diff <(manifest ~/.dsh-plugins) "$W/backup/dsh-plugins.md5" && echo 已恢复到切换前
ELECTRON_RUN_AS_NODE=1 "$EXE" "$REPO/scripts/desktop/inspect-profile.mjs" "$APP" > "$W/profile-restored.json"; diff "$W/profile-before.json" "$W/profile-restored.json" && echo Profile 与切换前相同
git -C "$REPO" checkout "$(cat "$W/code-before.txt")" && (cd "$REPO" && npm ci)
```

切换后的数据整个留在 `$W/after`，回退不删除任何东西；切换后与伙伴的新对话只在那里。代码目录切回 `code-before.txt` 记下的提交（第 3 步另存的未提交改动自己放回）。打开 Desktop，原来的 Main、补丁版界面和 OpenViking 照旧。

## 演练与边界

本手册的流程在 P7 由开发者在新的隔离副本上从头演练到回退（只读快照的副本、假的 `HOME`、模型桩；Desktop 的打开由同一应用的 Electron 运行时引导同一个 Profile 代替），记录在 harness 的 P7 交接里；当时第 5、6 步还是迁移，P9 改成备份与 `reset` 后，在只读快照的副本上重跑了第 5、6 步、全新 Vora 的状态与 `restore`，记录在 P9 交接里。未在演练中验证的：官方 Desktop 图形窗口本身的打开与更新提示、真实模型的回答、你代码目录里的合并与未提交改动。
