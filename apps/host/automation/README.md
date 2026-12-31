# 任务协作与调度

独立 Host 使用当前账户的 DSH Profile。主服务在 `createService` 打开客户端数据库后调用 `createAutomation`。关闭服务时，主服务先取消传输请求，再等待自动化控制器释放监听器和未完成的任务。

```text
Automation -> Client API -> createService -> createAutomation
                                              |-- schedule / sessionPersistence
                                              |-- commands / goals / agentTeams
                                              |-- subagents / workflowEngine / jobs
                                              +-- vora-client-v1.sqlite
```

## 数据归属

1. H15 使用 `subagents` 派生子 Agent。宿主只接受当前会话的后代标识。主动委派采用调用方接收结果的模式。宿主把最终正文和状态写入当前账户的 `automation_runs` 表。团队任务沿用 `agentTeams` 的版本检查。
2. H16 通过原生 `/plan` 命令切换计划模式。页面读取 `plan` 投影和 `goals` 的状态。标准预设隔离了模型的工作流服务。Vora 按需从当前运行时加载同一份 `dsh-workflow-ptc` 插件，使用固定脚本顺序调用子 Agent。用户输入只进入 `args.steps`。
3. 工作流每完成一个步骤就记录完成数量。宿主按原生父会话标识和工作流标识保存记录。重启后，缺少运行实例的未完成记录显示为已中断。用户点击恢复后，宿主从第一个未完成步骤启动新作业。原记录保留后续运行标识。恢复前须检查中断步骤已经产生的副作用。
4. H17 在原生 `jobs` 中查询当前会话拥有的作业。查看输出使用 `readAt`，保留模型的读取位置。重启后通过原生 `job/settled` 事件显示历史状态。模型启动的工作流显示原生执行记录。
5. `schedule` 管理规则、时区、时钟和投递收据。Vora 通过 `schedule/resolve-agent` 恢复已有伙伴和任务。调度器创建的新会话由 DSH 控制器管理。新会话默认使用当前账户下的 `automation-workspace`。用户可选择已登记项目。
6. 运行结果查询只接收任务标识、已保存的投递消息标识和可选分页游标。宿主复核项目归属，按收据取得会话，仅展示对应轮次的回复正文。收据已保存、消息仍在收件箱或执行中尚未写入正文时，查询返回 `pending`。关联 Vora 的会话可以直接打开。独立的调度会话从运行记录查看结果。
7. 现有任务指向未登记目录、无法识别的旧原生会话或已停用伙伴时，控制器会隐藏该任务。DSH 原始规则仍保留。该情形需要独立核对旧数据的项目关联和执行权限。

## 测试

在仓库根目录运行以下命令。第二条命令接受已经通过 M1 的独立运行时目录。测试需要 Node.js 24.9 或更高版本、可用的本地回环端口，以及启动 DSH 受限工作流进程的权限。

```sh
node --test --test-name-pattern='automation/' vora/packages/client-api/index.test.mjs
node vora/apps/host/automation/smoke.mjs /path/to/runtime
```

测试创建临时账户、独立 HOME、独立 DSH_HOME 和离线模型。结束时删除临时目录。测试过程中依次启动三个 Host 进程。

1. 创建普通会话，验证计划、目标、团队、委派结果、中断、工作流、输出和作业停止。新建调度，执行一次手动投递。修改并暂停另一个任务，再恢复定时投递。
2. 重启后等待自动投递，再读取会话。核对唯一收据、对应原生消息、模拟模型回复和作业历史。从已保存的工作流步骤恢复，检查重复恢复被拒绝。
3. 再次重启，复核收据和原生消息数量，删除已结束的任务。

2026-12-17 在 macOS arm64 使用 M2 独立运行时通过三进程测试和 20 项传输测试。测试使用模拟模型。Windows x64、系统强制终止时的投递和真实账户使用情况需单独验证。
