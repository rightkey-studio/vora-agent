# 实时语音 3.0 能力配置

核验日期：2026-09-10。依据火山官方[全双工接口](https://docs.volcengine.com/docs/6561/2549778?lang=zh)、[接入必读](https://docs.volcengine.com/docs/6561/2549732?lang=zh)及该页提供的 Web Demo。两页标注更新时间均为 2026-09-04。DSH 当前模型为 `1.2.6.1`，接口为 `/api/v3/duplex/realtime/dialogue`。

## 主会话连接和 Function Calling

麦克风音频经本机 Host 转发至 Seeduplex。日常语音对话由 Seeduplex 完成；需要执行工作时，模型调用 `dsh_request`，Host 校验后经 MainBridge 进入唯一主会话的原生 Inbox。主 Agent 使用已有工具、技能和审批机制执行，持久账本保存结果，再通过函数回执、事实快照和结果播报反馈给语音侧。

`session.tools` 已实现函数定义和包装：对话模式开放静默、回答原生问题、提交草稿、提交任务、工作台写入、查询结果、活动任务列表和指定取消八个工具；本地待机没有云端会话，唤醒词由本机模型检测。Function Calling 与单独配置的 Main 模型并不矛盾：前者负责选择调用，后者负责执行。普通字幕被动归档，不自动成为 Main 的新任务。任务列表和取消直接通过原生运行状态处理，不排队给 Main；共享执行轮次的取消需先确认影响范围，详见 [Call 架构](dsh-call.md#架构与权限)。

本机应用控制沿用 `dsh_request → Main → agent_desktop`，不将控制工具加入实时语音工具表。Main 按需读取上游帮助，再观察当前应用树并执行语义动作。默认音乐应用仍为汽水音乐；抖音账号名称、应用音量及前台目标保留用户原意。没有语义证据时保持无法操作/无法确认，不模拟键鼠或读取截图。

应用静音不触发 `dsh_listen`，暂停视频不取消 Main 任务；播放成功也不自动切换语音待机或 EVA 舞蹈模式。原专用应用工具已移除，接口与限制见[应用控制](../../packages/dsh-agent-desktop/README.md)。实时语音受理与应用实际完成分别验收。

`node scripts/check-dsh-call-douyin-routing.mjs --live-voice` 使用公开合成语音和隔离 Seeduplex 会话，验证前台打开、绝对/相对音量、应用静音、Eva 静默及不执行操作的解释问句。测试不采集麦克风、不携带 Main 历史或画像、不调用真实应用工具；ASR 完成后继续实时发送静音帧，直到工具或回答返回，保持与原生持续采集一致的回合结束条件。该项按需执行，不进入默认离线检查。

## 声纹能力边界

截至本次核验，3.0 全双工公开接口未列出声纹注册、匹配或指定说话人过滤的参数与事件，DSH 当前也未接入声纹处理；输出音色 `session.audio.output.voice` 不用于识别输入者身份。火山 [RTC AI 音视频互动](https://www.volcengine.com/product/veRTC/ConversationalAI)另有声纹能力，其 [VoicePrint 参数](https://www.volcengine.com/docs/6348/1807452?lang=zh)区分目标说话人降噪与说话人身份识别，[更新日志](https://www.volcengine.com/docs/6348/1544162?lang=zh)还说明了只将匹配声纹的 ASR 送入模型的校验功能。这些属于 RTC 接口契约，不能直接填进当前 3.0 的 `extension`；与 Seeduplex 3.0 的组合支持尚未验证。声纹判断谁在说话，静默与唤醒判断是否允许回应，两者承担不同职责。

## 配置映射

入口为「设置 → HiEva → DSH Call」。人设继承、补充指令及分类语音规则在对话空档串行更新，其余云端参数下次连接采用；来源、预览与确认状态见[上下文治理](../Knowledge/architecture/context-governance.md)。下表按能力合并描述，准确字段及边界以插件 schema 为准。

| 能力 | DSH 控件 | 官方参数或事件 | 行为与限制 |
| --- | --- | --- | --- |
| 系统提示、人设 | 补充系统提示词、携带主会话人设、携带用户画像、分类语音规则 | `session.instructions` | 文本可编辑；工具 schema、实际执行权限、静默和审批门控不随文本修改 |
| 主会话历史 | 携带最近消息数、历史文字总预算 | `extension.dialog.dialog_context` | 默认 12 条、正文 6000 字符；0 可关闭历史注入 |
| 预置上下文 | 预置问答 JSON | `extension.dialog.dialog_context` | user/assistant 成对；最多 12 组；有时间戳时全部填写并关闭自动历史注入 |
| 历史接续 | 接续语音 Session ID | `session.id` | 高级实验；填写后不重复注入预置问答和 Main 历史；不是 Main 的会话 ID |
| 位置 | 位置 JSON | `extension.dialog.location` | 手动设置城市、经纬度等；无自动定位 |
| 唱歌 | 唱歌能力 | `extension.dialog.extra.enable_music` | DSH 默认开启；实际曲库与音色支持仍由服务决定 |
| 搜索 | 搜索由 Main 的 DSH Agent 负责，无语音搜索设置 | `enable_volc_websearch=false` | 强制关闭；不发送搜索类型与搜索 Key，旧配置不再参与组装 |
| 退出意图 | 识别结束通话意图 | `enable_user_query_exit` | 默认关闭；收到音频 done 的 `20000002` 后等待本地播完再挂断 |
| 响度 | 响度均衡 | `enable_loudness_norm` | 与手动音量独立；试听也使用此值 |
| ASR | 二遍识别、热词表 ID/名称、正则替换表 ID/名称、ASR 上下文 JSON | `extension.asr.extra` | 热词表需二遍；ID/名称二选一；context 按 JSON 字符串发送 |
| 音色、语速、音量 | 94 个音色与试听、语速、音量 | `session.audio.output` | 当前目录经过逐音色短句合成验证；不等于每个音色支持所有语言或唱歌 |
| 方言 | 自动及八种方言 | `extension.tts.extra.explicit_dialect` | 仅 Vivi、小何、云舟、小天；其他音色选择自动 |
| 括号文字 | 不朗读括号内文字的长度上限 | `max_length_to_filter_parenthesis` | 0 不过滤，范围 0–100；试听也使用此值 |
| 内容审核 | 严格内容审核、审核命中时的回复 | `strict_audit`、`audit_response` | 严格审核默认开启 |
| 音频溯源 | 音频隐式水印、生产/传播方及编号 | `extension.tts.extra.aigc_metadata` | 按官方对象结构传递；未做水印提取验证 |
| 播放缓冲 | 播放缓冲上限 | DSH 本地参数 | 默认 120 秒，30–300 秒；超限停止当前播报并继续聆听 |
| 连接 | 语音 API Key | WebSocket `X-Api-Key` | Host 保存；与 Main 模型配置分开 |

`dialog` 不只是历史容器：它同时包含 `dialog_context`、`location`、`extra`。系统提示词在 `session.instructions`，函数在 `session.tools`。官方总上下文限制为 12K tokens，包含系统提示、内部提示和历史；本地字符预算不是 token 数，也不保证在所有自定义组合下都低于云端限额。恢复旧语音 Session 的历史和有效期由服务端管理，当前没有自动重连接续。

预置问答示例：

```json
[
  {"role":"user","text":"我偏好先听结论，细节可以追问。"},
  {"role":"assistant","text":"好的，我会先给出简短结论。"}
]
```

## 通话中的操作

悬浮助手按 Host 的 `autoListen` 设置显示统一按钮组：默认聆听开启时以耳朵切换聆听/连续对话，通过麦克风静音暂停唤醒；默认关闭时以声波入口连接、X 释放语音资源。详见 [Call 使用说明](dsh-call.md#使用与配置)。

调试面板、配置开关和专用操作已删除。`voice/control` 仅保留正常 `interrupt`；配置检查、强制判停、手动指定播报、回复替换及云端上下文增删查改均在调用 Provider 前拒绝。连接问候、任务通知与上下文同步通过既有业务路径完成，不开放手动替代入口。打断不取消 Main 任务。

## 保持固定的协议边界

- 模型、端点和音频格式与解码器绑定，保持模型 `1.2.6.1`、输入 PCM16/16 kHz、输出 PCM float32/24 kHz。官方接入说明仍写输出 16 bit，与当前实际数据不一致，不能照文案切换解码。
- 不开放任意 `session/extension` 覆盖或任意函数执行代码。已有 schema 覆盖上述已核验参数；后续新增参数先核验契约，再接入对应状态和校验。
- 官方 Demo 的未文档化主动开口参数及旧搜索类型未开放。官方能力开关与具体语种、唱歌效果、曲目可用性分层验证；不由开关受理推断质量。

## 验证证据

自动检查覆盖参数映射、密钥不泄露、无效组合、UTF-8 分片、旧调试操作拒绝、通话所有权及代次、40 次打断后的缓存回收和播放超限恢复。完整 `npm run check` 包括现有插件回归。

真实设置页验证了分组、唱歌默认值、Radix 方言下拉层、未成对问答/不兼容音色的保存拦截。这些为此前设置页的验证记录；已删除的调试开关和面板不属于当前功能。

以下为此前协议核验记录，不代表当前界面提供手动调试入口。隔离真实云端会话仅发送公开测试问答和固定短句，未发送 Main 历史或用户画像：音乐、响度、退出意图、方言、括号过滤和水印参数组合建立成功；上下文增、查、改后回读、删均成功；指定播报返回约 2.9 秒有效音频并正常关闭。该验证不代表唱歌音质、所有参数组合、搜索账号权限、水印提取或真人长通话均已验收。
