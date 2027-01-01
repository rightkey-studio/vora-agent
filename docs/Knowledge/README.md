# Knowledge：架构、规范与开发知识

这里维护已确定的架构、工程规范和经过验证的开发知识。探索过程只留在本机，不进仓库；单个功能的说明见[功能说明](../features/README.md)。

## 架构

- [系统与产品架构](architecture/system-architecture.md)：系统定位、职责、数据所有权与演进边界的唯一真源。
- [独立客户端架构](architecture/independent-client.md)：进程、通信、启动退出与版本。

## 规范

- [工程约定](standards/conventions.md)：模块、数据、设置、界面和跨平台的规则。
- [上下文模块开发规范](standards/context-modules.md)：发给模型的规则写在哪里、怎么改。

## 开发知识

- [DSH 技术架构](development/architecture.md)：Vora 怎么用 DSH，去哪里查它的接口。
- [开发手册](development/development-playbook.md)：怎么在本机运行、检查和验收，以及学习审计。
- [开发知识库](development/knowledge-base.md)：已验证的根因、失败方案和回归方法。
- [更新机制](development/independent-client-updates.md)：应用怎么检查、下载和替换新版本。

知识必须标明适用版本与证据边界，版本变化后重新核验。开发 Agent 按[学习审计](development/development-playbook.md#学习审计)自主提炼本次任务的可复用结论；不批量搬运调研、验收报告或日志，没有新知识时不新增条目。
