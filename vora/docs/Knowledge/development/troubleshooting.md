# 故障排查

先按症状定位边界，再阅读 [knowledge-base.md](knowledge-base.md) 中对应条目。

唤醒、回录和连续讲话的问题可先看[语音优化复盘](dsh-call-audio-lessons.md#复发时怎么排查)，沿采样、识别、输入终止、任务受理逐层定位。

实时语音连接失败时先检查云端 WebSocket 握手响应：HTTP `403`、`45000030` 且提示 `volc.speech.dialog` resource not granted，表示当前凭证的资源访问被拒绝。检查语音凭证及对应资源授权；不要反复重启本地服务。获取响应时只记录状态与脱敏错误体，参见 KB-066。

| 症状 | 首查边界 | 关键检查 |
|---|---|---|
| 桌面应用与窗口查询同时超时，含 `appkit_bridge` | 上游全局应用枚举 | 检查 `application_inventory_unstable` / `global_window_inventory_unstable`；上游 0.9.4 可能因空名称拒绝整份清单。核验已加载包内修复产物及异常记录，参见 KB-138 |
| 独立检查报“当前 Host 缺少 @deepseek-ai/dsh-llm” | 检查入口 / Node / 官方 Runtime 路径 | 核对 `process.execPath`、Node 版本和 `DSH_RUNTIME_ROOT`；使用 `npm run check*` 的统一环境入口。通过目标 Runtime 实际加载官方包后再判定安装缺失，参见 KB-121 |
| 安装立即报 `ERR_PNPM_INVALID_VERSION_UNION` | pnpm Profile 配置 | 检查 `pnpm-workspace.yaml` 中失效的 Git `allowBuilds` 键；切回 npm 时移除该包遗留授权，参见 KB-051 |
| 启动时报 `cannot resolve profile bundle` | Profile manifest / dependency link | `package.json` 的 `dsh.profile.bundles`、dependencies 与 `node_modules` 链接是否仍指向已更名或删除的插件；参见 KB-034 |
| 刷新偶发 `Failed to load plugins` | Client Loader / slots | 报错中的 entry、slot、priority；是否同一 single slot 同优先级重复注册 |
| 多开标签后卡在 `Loading plugins…`，或随机 entry 脚本加载失败 | Browser origin connection pool / SSE | Host 直连是否仍为 200；Network 中 document/RPC 是否 pending；插件是否逐标签页创建 `EventSource`；参见 KB-017 |
| UI 不出现或时有时无 | Client materialization / slot declaration | factory 是否被物化；是否用 `slots.inject`；registration 是否被更低 priority 遮蔽 |
| 暗色主题下插件玻璃表面变白 | CSS custom property inheritance | 派生 token 是否错误定义在 `:root`；实际玻璃 surface 是否继承 DSH 主题变量；参见 KB-030 |
| 状态变化后必须打字才更新 | React 外部状态 | store 是否提供订阅/版本更新；是否只依赖无关 draft rerender |
| 有预览但发送后模型报不支持图片 | draft → model surface | 是否仍写入官方 `imageIds` 或最终消息含 `image` block |
| 有预览但模型完全看不到图片 | Client → Host → tool | 预览是否只是 object URL；Host 是否持有引用；是否有真实视觉工具/模型输入链路 |
| 发送后历史没有图片 | attachment persistence / transcript | 是否先 `saveImages`；事件是否含持久 ref；transcript 是否投影原始 append 事件 |
| 刷新后历史图片消失 | persistent attachment | 是否错误持久化 object URL、本地路径、base64 或临时提供方 URL |
| 历史有图但纯文本模型仍被拦截 | session surface | 直接检查 `deriveMessages()`；图片载体是否真正被 replace；是否还有第二个图片 block |
| 图片显示在右侧边界外或被裁切 | official layout / CSS box model | image-only user stack 是否塌宽；缩略图是否因 border 变为 66px；检查真实 bounding box |
| 移动端弹窗越过应用工作区、按钮被裁切 | composed Profile / global CSS priority | 用 CSSOM 检查命中 `role="dialog"` 的跨插件 `width`/`max-width !important`；比较应用工作区而非仅视口边界；参见 KB-023 |
| 改源码后页面仍是旧行为，或新 UI 配合旧消息载荷 | Profile link / Host 生命周期 | Profile dependency 是否 link 当前目录；直接比较 Session 事件与源码；Host 是否在改动后重启；参见 KB-025 |
| 语音已经复述正确选项，却反复提交失败、要求用户重说 | 语音工具声明 / Client 参数校验 / 版本握手 | 对比实际函数回执、Host 进程启动时间及 CALL_PROTOCOL；旧 Host 声明 selected/custom、新 Client 只接受 text 会形成重试循环。格式错误不等于没听懂；参见 KB-025、KB-064 |
| 通话接通但无语音识别 | 麦克风设备 / WebAudio / ASR | 查看实际设备、采样能量与发帧数；running/live 但全零可能选错麦克风。用输入设备面板显式选择，不假定跟随系统；参见 KB-066 |
| 调试文字不准确、校准失败或有声音但不唤醒 | 文字 KWS / 发音示例 / 独立 ASR | 先确认当前唤醒模式，再看发音匹配和 dBFS 过滤；调试 ASR 不决定是否唤醒，录入应保留三份特征且允许空转写；见[唤醒复盘](dsh-call-audio-lessons.md#优化唤醒词)与 KB-065 |
| 唤醒一次后再聆听无反应 | 原生采集 / 识别流生命周期 | 新帧不增长查 VPIO 释放顺序；采样和消费都增长查是否在恢复时创建新 KWS stream；ready、isRunning 与旧累计帧数不构成恢复证明；见[待机停采](dsh-call-audio-lessons.md#待机停采)与 KB-065 |
| 播报出现在用户转写里，随后插话或指令迟迟无响应 | 残余回声 / 识别分段 / 回复与任务受理 | 对齐上一条播报与同一输入的中间、最终转写，区分混合输入、退出时的 `tail:` 补存和任务未受理；最终文字不等于函数调用，气泡残留不等于本地音频未上传。检查实际 AEC 引擎、渲染参考、连续上行与原始云端事件；空完成/失败须结束当前输入，迟到事件按输入 ID 隔离。不得以播报期间停传输入掩盖问题；参见 KB-066 |
| 重启后 Session 报 `seq gap`，人工修正后又报 Header frame | JSONL/Zstd persistence | 保留原始备份；同时验证事件连续性与 Header 独立首帧；不要整体单帧重压；参见 KB-026 |
| 工作台显示 Assistant 处理中，或写入返回 `locked` | 工作台工作锁 / Agent 生命周期 | 确认只锁当前 Capture/Action；检查 Capture 是否 `identifying`、Action Run 是否 `queued/running`、Assistant 回到 idle 后是否释放失败任务；参见 KB-027 |
| Web 启动 `EADDRINUSE` | process/port | 先确认现有端口是否已经正常响应，不要直接重复启动或结束未知进程 |
| 主会话持续“深度求索中”，简单文字也没有回复 | Inbox / 模型首个输出 / 上游服务 | 对照原始 `step/start`、`user/message`、`assistant/chunk` 与 `turn/end`；有输入但无 chunk/工具时，检查配置的模型端点，用无历史、无设备动作的最小请求保留 HTTP 状态。`request/header` 不是 HTTP 派发凭证，503 不能靠清空主会话修复；参见 KB-076 |
| 停止当前轮次后图片留在队列，只能删除 | Agent cancel / Inbox / QueueDock | 核对入队是否早于取消、是否缺少后续 claim；RC.2 原版取消保留 Inbox，却没有 idle 恢复和图片编辑入口。主会话可靠性补丁提供“继续队列”和官方 Composer 编辑；适配器失效时先编辑保存或重新启用。无新请求不能判为模型卡死；参见 KB-098 |
| 粘贴图片被其他任务提前读取，或读图显示 `[object Object]` | 草稿提交边界 / 取消原因 | 对齐上传、pre-step、明确提交和 turn/end；Session 级 pending 可能被语音下一步消费，普通取消对象可能被字符串化；参见 KB-098 |
| 清理聊天且推理 Off，问候仍显示数万 Token 或较长用时 | 实际消息 / 固定工具和技能目录 / 流输出间隔 | 用量先区分输入、缓存和输出；重放请求边界的 surface 验证旧聊天已排除。用时弹窗区分本轮总用时与首 token，逐段检查正文间隔和 reasoning 块。重放时比较缓存回执，核验本地修改须对照官方同版本发布包和已登记补丁；复发时记录原始到包、Session 增量与宿主延迟，不能从停顿反推长思考，参见 KB-076 |

## 最小诊断证据

一次可复现故障至少保留：

- DSH 版本与最终 Profile entry。
- 浏览器控制台的第一条根错误，而不是后续连锁错误。
- 相关 slot registration 的 name、priority 和 disposer 生命周期。
- Host 收到的 RPC/事件与 session event 序列。
- `deriveMessages()` 的角色和 block 类型，不记录密钥或大段内容。
- 刷新前后 DOM/附件 URL 类型及最终 turn/tool 状态。

把一次性日志留在测试输出；只有根因和稳定诊断写进知识库。
