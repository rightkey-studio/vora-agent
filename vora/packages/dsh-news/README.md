# 资讯热点

独立 DSH 插件 `@dsh-plugins/dsh-news`。导航在「健身饮食」下方，提供精选、全部动态、热点、主题、报告、收藏及运行管理，保留主会话小窗。基于 [AIHOT](https://github.com/KKKKhazix/AIHOT) 的 MIT 开源实现，感谢数字生命卡兹克；迁移基线与逐文件来源见 [来源说明](THIRD_PARTY_NOTICES.md)。

前端直接迁入上游 React 页面、组件和 Tailwind 样式；`client/` 保留源码结构与布局。DSH 适配集中在宿主入口、RPC 读取、主题作用域、持久收藏和管理命令；配色、按钮、控件与图标按仓库 [DESIGN.md](../../DESIGN.md) 统一。

```sh
npm run build:clients
dsh plugin --profile web add ./packages/dsh-news
```

安装后重载 Host。默认幂等导入 18 个示范源并自动采集；AI 处理继承主会话待生效模型、最近请求配置或 DSH 默认模型，无需另外填写密钥。关闭资讯页面不停止后台任务；停用插件会取消执行并保存恢复状态。

「运行管理 → 模型与设置」支持已有 DSH 模型和自定义 OpenAI-compatible 连接；自定义密钥只保存在 Host 私有设置。X、公众号、Jina 和 Embedding 为可选服务，缺少凭据不会阻止公开源。Embedding 必须单独配置，不使用聊天模型猜测向量接口。

提示词可在「流程与提示词」或 Super DSH 上下文设置编辑、恢复默认、核对最近实际请求。修改仅用于后续调用。AI 输出、两次评分、调用回执和失败原因可在内容诊断与运行记录查看；结果未知的请求重试可能重复计费。

数据在 `${DSH_PLUGINS_HOME:-~/.dsh-plugins}/news/news.sqlite`，设置在同一根目录的 `config.json` 内 `dsh-news` 节。数据仅由本插件持有；不自动写入工作台、Main 聊天记录或长期记忆。

实现、接口和验收边界见 [资讯热点插件文档](../../docs/dsh-plugin/news.md)。
