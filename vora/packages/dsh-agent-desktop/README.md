# dsh-agent-desktop

直接复用官方 `agent-desktop@0.9.4` 源码构建的原生程序控制 macOS arm64/x64 应用。DSH 持有会话、授权、模型服务与执行生命周期，上游提供无障碍树、引用解析和键鼠动作。包内修复了上游因空应用名称拒绝全局清单的问题。

## 使用

安装依赖并执行 `npm run build:clients`，通过对应 DSH Profile 正式插件管理入口添加本包。包内提供 macOS arm64/x64 的原生程序与配套 helper。Host 校验固定版本、修改源码和程序 SHA-256；程序缺失或校验失败时明确报错。

## 原生程序构建

`native/upstream.json` 固定官方 `v0.9.4` 源码包及原始文件 SHA-256。`native/appkit_bridge.m` 直接保留上游桥接实现，仅补充缺失名称的显示值：应用标识、可执行文件名、进程编号。进程身份、重复编号、非法时间及字段长度检查继续生效。

开发机需要 Xcode Command Line Tools、Rust `1.89.0` 和 `aarch64-apple-darwin`、`x86_64-apple-darwin` targets。执行 `node packages/dsh-agent-desktop/native/build.mjs`，也可传入已下载源码包的绝对路径。脚本核验发行包及原始文件，替换唯一修改文件，使用上游 Cargo.lock 构建两种架构并生成签名和校验清单。最终用户使用随包程序，无需安装编译环境。

来源、修改范围与 Apache-2.0 许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

先读取 `agent_desktop_help({topic})`，主题为 overview、observation、interaction、system、workflows、macos。常规调用封装为单条 JSON batch，沿用上游 snake_case 参数：

```json
{"command":"snapshot","args":{"app":"汽水音乐"}}
```

默认 semantic 模式开放无障碍观察、语义动作、应用启动与窗口管理。先观察实际引用和状态，动作后独立回读；上游送达回执保留原义，播放、点赞或收藏状态无法读取时保持“无法确认”。

## 通用前台控制

语义动作无法完成时，通过 `agent_desktop_authorize({window_id,purpose,capabilities})` 请求用户在卡片中确认。input 允许前台键鼠，capture 允许目标窗口截图分析；授权绑定真实 DSH 会话和应用进程实例，15 分钟失效，设置页可以撤销。模型不能自行批准，插件卸载和会话结束清除授权。

获准后调用 `agent_desktop({mode:"physical",command,args})`。开放 click、right-click、double-click、triple-click、type、clear、scroll、hover、drag、press 和 mouse-click，直接使用上游 headed 模式。元素动作使用当前会话 ref_id，拖动使用 from/to 引用，保持同一授权窗口。press 使用 `{window_id,combo}`；上游仅接受应用目标，包装层核验唯一可见窗口和焦点，不传 force。

信息不足时调用 `agent_desktop_look({window_id,target})`，由 DSH 已配置的视觉模型分析窗口截图。优先当前会话声明支持 image 的模型，随后按已注册适配器的推荐顺序选择。没有声明图片能力的模型时明确失败。调用经过 DSH LLM 中间件、原生附件服务和 prepared call，不维护独立模型连接、密钥或 dsh-vision 依赖。授权卡片展示实际模型；模型变化须重新授权，失败不自动切换其他模型发送截图。

视觉结果返回可见文字、控件范围、置信度、不确定性与短期 target_id。mouse-click 只接受该会话返回的 target_id，Host 换算窗口坐标并核验身份、位置、尺寸、焦点和 0.85 置信度下限。目标 30 秒失效，写动作后作废；失效、歧义或窗口变化时重新观察。视觉置信度为模型推断，无法保证定位正确；用户同时改变界面仍可造成竞争，须停止自动操作并重新观察。

固定版本普通窗口 screenshot 包含阴影，无法可靠换算窗口坐标。窗口观察直接调用官方 snapshot 的 visual-debug 导出，读取其已经校验的无阴影窗口帧；这一导出使用固定 argv，无 shell 拼接。临时 HTML 位于插件管理的会话目录，成功、失败、取消与卸载均清理。截图成为 DSH 官方附件，分析不向主会话追加消息。

## 权限和生命周期

启动时不弹授权。缺少辅助功能时显示对应引导；窗口截图另需屏幕录制权限，分别提供“前往授权”“稍后”“重新检查”。用户按钮仅打开固定系统设置页，由相同 Host 复查；不会调用同时申请三类权限的 `permissions --request`，不会申请自动化权限。打开设置不代表授权完成，失败动作须重新发起。

界面 RPC 使用 DSH Connection 的回环身份与同源检查。模型不能指定运行目录、会话命名空间、裸坐标、任意文件输出、剪贴板、CDP、裸按下/抬起或 force，也不能使用其他执行工具绕过授权。

每个 Host 使用独立生命周期目录，其中每个真实会话使用散列后的独立目录；卸载时清理，重新启用后重新观察。Host 串行执行原生调用，取消、超时和卸载终止所属进程组并等待退出；授权撤销同时取消在途动作和模型分析。队列无法阻止用户或其他程序改变界面。不确定的写操作先读取状态，避免自动重发。

汽水音乐、抖音专用插件及音乐自动舞蹈、播放后语音待机交接已移除。Vora 保留手动舞蹈，Call 保留通用语音控制，内容运营的抖音收藏数据连接器继续使用。

## 验证

`npm run check:agent-desktop` 覆盖空名称及身份异常的原生回归、两种架构产物校验、版本/参数解析/帮助、禁止能力、真实会话隔离、授权/撤销/取消、窗口身份和尺寸、视觉路由、回执保真、临时文件与权限 UI。完整项目检查保留官方 Composer 与 Main P1 回归。Web/Desktop Host 装载、真实模型请求、实际应用搜索与播放界面回读分别验收；注册工具和模拟检查不能证明实机成功。

上游来源及 Apache-2.0 许可见 [agent-desktop v0.9.4](https://github.com/lahfir/agent-desktop/releases/tag/v0.9.4)。
