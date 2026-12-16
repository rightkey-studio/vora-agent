# 独立客户端的资讯页面

`News` 复用 [Vora 资讯源文件](../../../packages/dsh-news/client/entry.tsx)的内存路由、页面组件、表单、阅读状态、列表返回位置和样式。桌面入口依次为精选、全部 AI 动态、热点榜、AI 日报、主题、收藏、运行管理。运行管理保留信源、内容导入与诊断、报告、运行记录、模型、提示词、评测和审计。外壳负责旁侧伙伴对话。

```text
NewsApp --> window.vora.request --> createService --> createNews
                                                         |
                                                      pluginRpc
                                                         |
主伙伴 --> news_search / news_collect --------------> NewsDomain
                                                         |
                                              NewsEngine + NewsStore
```

## 构建和交互

1. `newsClientPlugin(checkSource)` 将 `vora-news:entry` 解析为资讯源文件。构建时移除原有插件页面注册。插件将页面请求绑定到独立客户端，保留原有 Tailwind 编译器和 CSS 作用域。
2. `adaptTokens` 将旧客户端变量映射到 Vora 设计变量。未登记的变量会终止构建。每个转换结果都经过独立客户端的源码检查。
3. `Band.jsx`、`band.css` 和 `watch.mjs` 提取自 Vora Assistant 的自研产品顶栏和更新监听器。组件复用原有页签指示器、减少动画设置、滚动容器和变更游标。页面卸载时释放监听器。
4. 资讯沿用原版中文界面。构建过程把根容器改为 `.vora-news-root`。请求失败时，桌面端显示 Client API 提供的固定错误信息。页面布局与导航顺序保持原样。

## 数据与权限

- [独立 Host](../../host/news/index.mjs) 使用当前 Profile 已启动的资讯插件。`newsOperations` 登记 38 个操作。`changes/version` 沿用现有只读入口。Host 验证操作名称、参数和请求来源。页面只传递业务参数，Host 独立取得本地访问凭据。
- 运行管理沿用本地客户端权限。配置保存校验修订号。重复计费风险操作要求明确确认。密钥读取只返回配置状态。主伙伴仅使用原插件的六个工具。采集需要当前轮次的用户请求授权。
- 插件继续使用 `DSH_PLUGINS_HOME/news/news.sqlite` 和 `DSH_PLUGINS_HOME/config.json`。插件负责采集、模型调用、调度恢复、配置校验和任务回执。桌面请求取消会终止等待。已经写入数据库的任务可在运行记录中核对。

## 隔离验证

在仓库根目录使用已安装 Vora 依赖的 Node.js 环境。第二条命令需要独立运行时目录与本机回环端口权限。

```sh
node --test vora/apps/client/news/news.test.mjs
node vora/apps/host/news/smoke.mjs /path/to/runtime
```

1. 构建测试检查原有七个页面、管理页面、CSS 和操作参数。错误路径、额外字段及未确认的重复计费请求必须被拒绝。
2. 第一次启动使用临时目录、本地 external 信源和两篇合成文章。禁用自动采集和资讯模型调用。测试通过桌面服务读取各页数据，核对主题、收藏、已读、配置冲突、未认证访问和日报暂停状态。
3. 主伙伴在真实 DSH 对话中使用离线模型调用 `news_search` 和 `news_collect`。桌面服务按消息和任务编号核对同一篇文章及采集回执。测试另外验证插件拒绝缺少用户请求的采集。
4. 两次启动之间，测试用原有数据库接口创建一条租约过期的采集任务。第二次启动核对任务编号、执行次数、收藏、配置、原会话和采集回执。测试最后取消收藏并清理临时目录。

测试覆盖本地存储和调度。真实网络信源、外部模型计费和截图验收需要分别记录。检查列表返回位置时，打开文章详情后返回，核对原筛选条件与可见文章位置。
