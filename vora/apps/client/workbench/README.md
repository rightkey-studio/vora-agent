# 工作台

独立客户端用 `dsh-workbench` 注册工作台。外壳控制导航和伴随对话。页面保留已发布的中文文案、今天、空间、回顾、自定义设置和详情编辑。

`build.mjs` 从 [Vora 工作台](../../../packages/dsh-workbench/dsh/ui/) 编译原版页面、日历选择器、同步逻辑和样式。构建时转换主题变量和根选择器，并检查每个转换后的源文件。工作台与资讯共用 Vora 的页签动效和变更监听。外壳隐藏页面时，页面停止监听。切换回来时重新读取数据。

```text
Workbench → window.vora → workbench/* → dsh-organizer → WorkbenchStore
主伙伴    → assistantMain → organizer_* ──────────────→ WorkbenchStore
内容运营  → workbenchCapture.submit ──────────────────→ WorkbenchStore
```

[客户端接口](../../../packages/client-api/workbench.mjs) 限定 32 个页面操作和参数。[Host](../../host/workbench/index.mjs) 通过已有插件检查业务规则和版本号。页面请求无权指定执行者。取消请求时，客户端按请求标识通知桌面进程。写入结果待确认时，页面要求用户刷新检查。

插件管理 `DSH_PLUGINS_HOME/workbench/workbench.sqlite`。插件保存周期目标草稿、任务、项目、历史和今日建议。插件退出时释放协调器及数据库连接。界面重新读取服务返回的版本和草稿，保留并发编辑冲突提示。

## 验证

在仓库根目录执行以下命令。最后一条命令使用装配后的独立运行时目录。

```sh
node --test vora/apps/client/workbench/workbench.test.mjs
node vora/apps/client/workbench/smoke.mjs
node vora/apps/client/workbench/smoke.mjs <runtime>
```

1. 单元测试逐项核对已发布的页面操作、非法参数、取消请求和主题转换。
2. 页面测试在 jsdom 挂载 React 组件。测试创建周期目标和空间，检查过期草稿冲突。测试直接调用插件的 Agent 工具创建项目和任务，验证未授权写入遭到拒绝。界面勾选检查项后，工具完成任务。测试通过回顾和重新打开数据库核对记录。
3. 运行时测试使用临时用户目录、独立 Host 和打包插件。测试通过主伙伴发送 `#工作台`，由离线模型请求 `organizer_get_item`。测试检查工具回执中的任务标题和检查项。测试重启 Host 后核对目标、项目、周期、日期、完成状态和操作历史。

测试使用本地离线模型。联网模型生成今日建议和桌面截图需要单独验证。
