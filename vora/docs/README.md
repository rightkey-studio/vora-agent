# 项目文档

- [独立客户端架构](Knowledge/architecture/independent-client.md)定义目标进程、界面、通信、插件与数据归属。
- [迁移计划与验收记录](Knowledge/development/independent-client-migration.md)列出阶段依赖、工作量、验证场景和发行切换条件。

- [Knowledge](Knowledge/README.md)：全局架构、工程规范与已验证的开发知识。
- [功能说明](features/README.md)：每个功能怎么用、接口和验收边界。
- [归档](archive/README.md)：已经删除或被替换的功能，只作查历史用。
- [数据目录](../packages/data-home/README.md)：用户的数据放在哪里，旧位置怎么搬过来。
- [群聊设计方案](group-chat/README.md)：群聊怎么运作、为什么这样定，不懂技术也能看。
- [群聊派活重做方案](group-rework/README.md)：2026-12-29 消息风暴的复盘，砍掉任务看板、派出去的活进子会话、审批在派活的那段对话里谈、遇到真问题停住；设计稿 2026-12-30 定稿，同日已写进产品。
- [把一段对话交给别人接着用](conversation-share/README.md)：复制链接和 Markdown、用 `@` 引用以前的对话、伙伴自己新建对话。
- [应用市场方案](app-market/README.md)：自带、常用、共创三组应用放在一页，后两组通过 MCP 接入；上架标准、审核标签、连接、对话里推荐和申请提交；布局已认可，还没开工。
- [定时任务方案](scheduled-tasks/README.md)：定时任务的规则、出现在哪些地方，它怎么运转，以及旧「自动化」页的功能去向；已做完
- [伙伴聊天](partner-chat/README.md)：私聊和群聊像和真人聊天，气泡、输入框、发送动效与发送的保证。
- [画布](canvas/README.md)：客户端里的无限画布，功能去留、画面布局、性能标准和分批；三批都已写完，第二、三批等试用，Windows 未验证。
- [悬浮球](canvas-orb/README.md)：不是对话的页面右下角统一的对话入口，在哪出现、和谁聊、怎么隐藏和找回；已写进产品，Windows 未验证。
- [手机上的聊天](mobile-chat/README.md)：手机端的单聊、群聊、语音、审批卡片和伙伴资料，以及分几批做；四批都已写完。
- [消息里的卡片](cards/README.md)：电脑上现有的 22 种卡片，哪些给用户看过，以及手机其余卡片的设计稿；手机已照稿子做完，电脑端先不动。
- [批准、来源和上下文圈的设计稿](react-bits/README.md)：要用户处理的卡片共用一个外框，统一用「拒绝、允许、始终允许」；第二版已写进产品。
- [内容运营改版](content-ops/README.md)：应用内登录、一步下载和下载页的规则，以及去掉了什么；已做完。
- [更新后的引导](whats-new/README.md)：每次发版更新重启后，用示例聊天和真实界面把这一版的变化快速演示一遍，以及每次发版怎么换内容。
- [新手引导方案](onboarding/README.md)：第一次打开的流程、问卷、两种模式的引导和帮助，待确认。
- [桌面伙伴](desktop-companion/README.md)：桌面上的 Q 版形象，换装、配饰、头顶的气泡和分批，第一批已做。
- [语音](voice/README.md)：实时语音、语音转文字和声纹怎么拆、从哪里触发，待确认。
- [语音消息](voice-message/README.md)：伙伴在聊天里发语音，音色、第一次下载和模型；私聊和手机已做，群聊以后做。
- [发行](distribution.md)：仓库结构、换品牌边界、版本、更新日志与更新发布。
- [发布](release.md)：定版本、由 GitHub Actions 打包发布、本机验收的执行手册。
- [Mac 签名与公证](mac-signing.md)：申请证书、配置发布流程、第一次签名版怎么验收。
- [更新与更新日志](features/updates.md)：版本号、最低可用版本与更新日志。
- [跟进上游](upstream-sync.md)：合并 DeepSeek Harness 新版本、真机验收与发布。

历史调研和外部参考统一放在仓库根目录的 [references](../references/README.md)。调研结论只有经验证、取舍并写入相应正式文档后，才成为当前开发依据。
