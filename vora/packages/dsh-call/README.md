# DSH Call

语音、像素精灵场景与 macOS 系统窗口使用一个插件登记。

云端语音线路是 MOSS-Live，在插件设置里填写 MOSS API Key 后可用。修改线路并保存后，系统结束当前通话，并自动回到聆听。本地语音线路正在迁移到新的通话核心，迁移完成前选择它无法进入对话。

- [语音安装与配置](../../docs/dsh-plugin/dsh-call.md)
- [角色、系统窗口、迁移与恢复](../../docs/dsh-plugin/dsh-call-visual.md)
- [模型资源授权与来源](THIRD_PARTY_NOTICES.md)

构建入口为 `npm run build:clients`，包含 macOS arm64/x64 的原生窗口产物。窗口组件随插件提供，Host 自动准备与恢复，正常使用无需额外安装。开发者显式准备测试目录时使用 `npm run setup:call-companion -- --directory <隔离目录>`，并指定隔离 `DSH_HOME`、`DSH_PLUGINS_HOME`。精灵图契约由 `assets/sprites/eva/manifest.json` 声明，素材制作遵循仓库的 `eva-sprite-production` 技能。更新图集后同步资源哈希，运行 `check-dsh-call-scene-assets.mjs`、`check-dsh-call-scene-animation.mjs` 与 `check-dsh-call-scene-interaction.mjs`。
