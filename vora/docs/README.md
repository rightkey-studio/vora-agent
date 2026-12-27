# 项目文档

- [独立客户端架构](Knowledge/architecture/independent-client.md)定义目标进程、界面、通信、插件与数据归属。
- [迁移计划与验收记录](Knowledge/development/independent-client-migration.md)列出阶段依赖、工作量、验证场景和发行切换条件。

- [Knowledge](Knowledge/README.md)：全局架构、工程规范与已验证的开发知识。
- [dsh-plugin](dsh-plugin/README.md)：单插件说明、使用入口与验收边界。
- [群聊设计方案](group-chat/README.md)：群聊怎么运作、为什么这样定，不懂技术也能看。
- [伙伴聊天](partner-chat/README.md)：私聊和群聊像和真人聊天，气泡、输入框、发送动效与发送的保证。
- [桌面伙伴](desktop-companion/README.md)：桌面上的 Q 版形象，换装、配饰、头顶的气泡和分批，第一批已做。
- [语音](voice/README.md)：实时语音、语音转文字和声纹怎么拆、从哪里触发，待确认。
- [发行](distribution.md)：仓库结构、换品牌边界、版本、更新日志与更新发布。
- [发布](release.md)：定版本、由 GitHub Actions 打包发布、本机验收的执行手册。
- [更新与更新日志](dsh-plugin/updates.md)：版本号、最低可用版本与更新日志。
- [跟进上游](upstream-sync.md)：合并 DeepSeek Harness 新版本、真机验收与发布。

历史调研和外部参考统一放在仓库根目录的 [references](../references/README.md)。调研结论只有经验证、取舍并写入相应正式文档后，才成为当前开发依据。
