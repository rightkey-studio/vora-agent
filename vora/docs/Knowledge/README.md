# Knowledge：架构、规范与开发知识

独立客户端改造入口包括[目标架构](architecture/independent-client.md)、[迁移计划及验收记录](development/independent-client-migration.md)与[更新机制方案](development/independent-client-updates.md)。

这里维护已确定的架构、工程规范和经过验证的开发知识。探索过程保存在仓库根目录的 `references/research/`，不作为当前实现的补充规范；单个功能的说明见[功能说明](../features/README.md)，已删除的功能见[归档](../archive/README.md)。

## 架构

- [系统与产品架构](architecture/system-architecture.md)：系统定位、职责、数据所有权与演进边界的唯一真源。
- [上下文规则、预览与用量](architecture/context-governance.md)：规则归属、生效时机与实际发送边界。

## 规范

- [工程约定](standards/conventions.md)：模块、数据、设置、界面和跨平台的规则。
- [上下文模块开发规范](standards/context-modules.md)：规则声明、注入位置与构建验证。

## 开发知识

- [DSH 技术架构](development/architecture.md)：Host/Client、生命周期、会话与附件契约。
- [开发手册](development/development-playbook.md)：实现、验证和学习审计流程。
- [故障排查](development/troubleshooting.md)：按症状定位问题边界。
- [开发知识库](development/knowledge-base.md)：已验证的根因、失败方案和回归方法。
- [RC.2 固定版本发布与恢复](development/upgrade-rc2.md)：版本封存、无历史初始化、验收门禁与回退。
- [官方资料索引](development/official-sources.md)：已安装版本的官方契约与升级核验入口。
- [语音优化复盘](development/dsh-call-audio-lessons.md)：唤醒、回声、输入收尾与待机采集经验。

知识必须标明适用版本与证据边界，版本变化后重新核验。开发 Agent 按[学习审计](development/development-playbook.md#学习审计)自主提炼本次任务的可复用结论；不批量搬运调研、验收报告或日志，没有新知识时不新增条目。
