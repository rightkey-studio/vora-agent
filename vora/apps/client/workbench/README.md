# 任务

独立客户端用 `dsh-workbench` 注册「任务看板」。外壳控制导航和伴随对话。页面保留已发布的中文文案、今天、空间、回顾、自定义设置和详情编辑。

`build.mjs` 从 [任务自带 App](../../../packages/app-workbench/ui/) 编译原版页面、日历选择器、同步逻辑和样式。构建时转换主题变量和根选择器，并检查每个转换后的源文件。「任务看板」使用 `apps/client/product/` 的页签动效和变更监听。外壳隐藏页面时，页面停止监听。切换回来时重新读取数据。

```text
Workbench → window.vora → workbench/* → apps/host/workbench → @vora/app-workbench
主伙伴    → app-capabilities → organizer_* ─────────────────→ @vora/app-workbench
内容运营  → workbenchApp.capture.submit ────────────────────→ @vora/app-workbench
```

[客户端接口](../../../packages/client-api/workbench.mjs) 限定 29 个页面操作和参数。[Host](../../host/workbench/index.mjs) 直接在进程内调用 `@vora/app-workbench`，不经 Cordis 或回环 HTTP。页面请求无权指定执行者。取消请求时，客户端按请求标识通知桌面进程。写入结果待确认时，页面要求用户刷新检查。

「任务看板」自带 App 管理 `DSH_PLUGINS_HOME/workbench/workbench.sqlite`（`application_id = 0x44535742`，schema v6），保存周期目标草稿、任务、项目、历史和今日建议。Host 退出时释放协调器及数据库连接。界面重新读取服务返回的版本和草稿，保留并发编辑冲突提示。

## 验证

在仓库根目录执行以下命令。最后一条命令使用装配后的独立运行时目录。

```sh
node --test vora/packages/app-workbench/workbench.test.mjs
node --test vora/apps/client/workbench/workbench.test.mjs
node vora/apps/client/workbench/smoke.mjs
node vora/apps/client/workbench/smoke.mjs <runtime>
```
