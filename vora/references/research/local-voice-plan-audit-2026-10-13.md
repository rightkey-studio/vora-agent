# 本地语音完整方案审查

日期：2026-10-13。目标设备：M5 Pro、48 GB 统一内存。范围：当前仓库源码、固定版本的上游源码、发行元数据与既有研究。本轮未安装依赖、下载模型、运行推理或修改业务代码。正式采用的约束见[本地语音方案第 13 节](../../docs/dsh-plugin/dsh-call-local-plan.md#13-开发前审查与验证要求2026-10-13)。

## 1. 版本与二进制兼容

| 组件 | 审查版本 | 已核实的声明或制品 | 未验证部分 |
|---|---|---|---|
| CPython | 3.11 系列 | 满足 Pipecat 和 mlx-lm 的 Python 下限 | 完整补丁版本、可搬动发行包与签名尚未确定 |
| Pipecat | 1.12.0 | Python >= 3.11；基础依赖含 onnxruntime ~= 1.24.3 | 完整递归依赖与本地适配器 |
| MLX / mlx-metal | 0.32.2 / 0.32.2 | Darwin 要求同版；有 macOS 14 arm64 制品 | 与两个模型同时驻留和推理 |
| mlx-lm | 0.32.0 | Python >= 3.11、MLX >= 0.32.2、Transformers >= 5.7 | 小脑权重与分词器完整加载 |
| sherpa-onnx / sherpa-onnx-core | 1.13.8 / 1.13.8 | 必须同版；有 CPython 3.11 arm64 制品 | Paraformer 尾块收尾与中文质量 |
| ONNX Runtime | 1.24.3 | 有 CPython 3.11、macOS 14 arm64 制品 | 与 sherpa 原生库共同驻留 |
| Silero | Pipecat 1.12.0 内置文件 | 固定文件身份；不猜测上游语义版本 | 回声与短词插话条件 |
| Smart Turn | v3.2 CPU INT8 | Pipecat 1.12.0 有对应 ONNX 适配器 | 中文轮次质量与实际 CPU 时间 |
| VoxWeft | 097fb20faee43cec01d300832f21abf3014f84a6 | 参考声音、逐块生成、48 kHz float32 输出 | 新版 MLX/Transformers、中文克隆与持续速度 |
| Transformers | 5.10.0 候选 | 满足 mlx-lm 声明下限；Python >= 3.10 | VoxWeft 的分词行为回归 |

主要约束具有相容空间。完整环境尚未解析和执行。二进制系统下限至少为 macOS 14；支持范围仍需根据全部制品与实机测试确定。

来源：[Pipecat 元数据](https://pypi.org/pypi/pipecat-ai/1.12.0/json)、[MLX 元数据](https://pypi.org/pypi/mlx/0.32.2/json)、[mlx-metal 元数据](https://pypi.org/pypi/mlx-metal/0.32.2/json)、[mlx-lm 元数据](https://pypi.org/pypi/mlx-lm/0.32.0/json)、[sherpa-onnx 元数据](https://pypi.org/pypi/sherpa-onnx/1.13.8/json)、[sherpa-onnx-core 元数据](https://pypi.org/pypi/sherpa-onnx-core/1.13.8/json)、[ONNX Runtime 元数据](https://pypi.org/pypi/onnxruntime/1.24.3/json)。

### 分词器与数值库风险

VoxWeft 调用 LlamaTokenizerFast，访问词表，并处理中文字符。Transformers 5.10.0 的 LlamaTokenizerFast 是 LlamaTokenizer 的别名。当前没有证据证明这一变化造成错误，也没有实际 token ID 一致性证据。验证必须覆盖中文、标点、特殊标记、中英混读和参考文字，不能只检查 import 成功。

Numba 0.65.1 要求 llvmlite >= 0.47.0dev0 且 < 0.48，NumPy >= 1.22 且 < 2.5。既有容量研究涉及的旧 wheel 体积只能作为预算参考。发布环境须统一解析全部版本。

来源：[Transformers 5.10.0 分词实现](https://github.com/huggingface/transformers/blob/v5.10.0/src/transformers/models/llama/tokenization_llama.py)、[Numba 元数据](https://pypi.org/pypi/numba/0.65.1/json)、[VoxWeft 核心](https://github.com/HenryZ838978/VoxWeft/blob/097fb20faee43cec01d300832f21abf3014f84a6/voxweft/core/generate.py)。

## 2. 依赖打包

1. 运行包自带 CPython、完整 wheel 依赖、原生音频程序和动态库。用户安装不调用系统 Python、Homebrew、Swift 编译器或 Xcode。
2. 插件根目录通过启动上下文定位。模型、运行库、缓存和临时文件使用插件拥有的路径。不能通过打包普通 venv 宣称任意搬动可用；绝对路径、解释器链接和动态库搜索路径均需检查。
3. Pipecat 使用基础依赖及 CPU ONNX 判停路径。`local-smart-turn` extra 会增加 torch、torchaudio 和 coremltools，本方案不选择该 extra。VAE 转换在发行构建环境完成。
4. Python ONNX Runtime、sherpa 原生依赖和现有 Node 运行库分别核算。名称相近不代表可以合并或删除。
5. 现有配置与模型路径导入采用校验后复制。豆包使用的原文件保持有效。插件更新保留资源的行为必须由实际安装器验证。
6. 资源清单固定版本、模型 revision、文件大小和哈希。按清单校验离线完整性，缺失文件进入设置引导。运行期间不自动联网补模型。

预计下载 8–9 GB、安装后 10–12 GB、首次准备建议 25 GB 可用空间。精确大小尚未产生。VAE 转换产物、最终递归依赖、压缩、签名及更新保留版本均会影响实际占用。依据见[依赖容量研究](asr-vad-turn-dependencies-2026-10-12.md)。

## 3. 判停与 ASR 收尾

Pipecat 的轮次结束策略默认等待转写。ASR 也需要收到输入收尾信号。若适配器只在正式轮次结束后收尾，会形成相互等待。目标协议必须采用以下顺序：

```text
持续音频 --> VAD 静音候选 --> Smart Turn 完成候选
                                   |
                             ASR 尾部收尾
                                   |
                    最终文本覆盖候选音频边界
                                   |
                         正式轮次提交一次
```

模型预测期间的新声音使旧候选失效。判停工作任务使用快照和版本号，迟到预测不得清空新声音。ASR 内部片段完成和整轮文本完成分别标记。

Smart Turn 默认 stop_secs 为 3 秒。方案要求的 2.5 秒超时需要显式设置。350 ms 首次判断与 800/1500 ms 复查需要自身调度。Pipecat 的 STT 等待时间与 VAD 延迟相关，应使用实际转写延迟配置。

Paraformer 所查实现以约 600 ms 特征块推进。实时采集帧长与字幕刷新间隔需要分别报告。源码存在 `is_final` 与短末块补齐；Python 适配器的实际调用顺序仍需验证。

来源：[Pipecat 轮次结束策略](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/src/pipecat/turns/user_stop/turn_analyzer_user_turn_stop_strategy.py)、[Smart Turn 基类](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/src/pipecat/audio/turn/smart_turn/base_smart_turn.py)、[Paraformer 实现](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/csrc/online-recognizer-paraformer-impl.h)。

## 4. 完整延迟

| 时间段 | 计入内容 | 目标与证据范围 |
|---|---|---|
| 用户说完至正式文本 | VAD、判停、末块识别及同步等待 | 正常完整短句 P95 <= 800 ms；未实测 |
| 正式文本至扬声器首音 | 小脑首 token、可播短句、路由校验、TTS 首块、缓冲及播放 | 中位数 <= 1.5 秒，P95 <= 2.5 秒；未实测 |
| 用户说完至扬声器首音 | 以上整条时间轨迹 | 独立测量 P95 <= 3.3 秒；不能用两个 P95 相加证明 |
| 确认插话至停声 | 控制传输、播放停止与输出设备尾部 | P95 <= 100 ms；未实测 |
| 开口至确认插话 | 采集分帧、VAD 起始确认和插话策略 | 单独报告；不能包含在上述 100 ms 承诺内 |

背景结果的 1500 ms 安静窗口仅用于主动通知。当前闲聊回复、用户主动询问和承接回应不增加该等待。DSH 的执行时间单独记录。

上游 M5、M2 报告不具备本机同模型、同音色、同并发条件。首块快速仍可能伴随持续速度不足。实测应记录持续 RTF、块间隔 P95/最大值、播放欠载、错误率及内存；平均 RTF 不能证明连续播放稳定。上游证据范围见[推理研究](mac-small-brain-voxcpm2-inference-2026-10-12.md#公开测量及适用范围)。

## 5. 打断的三个完成条件

| 完成条件 | 当前证据 | 需要实现或验证 |
|---|---|---|
| 扬声器停止 | NativeAudio.clear 发出 clear；Swift 停止播放器 | 增加关联确认与超时；物理回录测量实际停止 |
| 本地生成停止 | VoxWeft 在生成块之间存在取消机会 | 模型任务持有取消状态；覆盖编码期、首块前及 GPU 计算期 |
| 旧事件失效 | 目标设计包含通话、轮次、播报身份 | 在文字分段、合成、排队及播放入口检查；拒绝迟到结果 |

Pipecat InterruptionFrame 面向打断，CancelFrame 面向流水线终止。当前声学输入与 DSH 任务需要继续存活。音频打断不得调用 DSH 的 bridge.cancelTask。声音恢复需要用户明确请求。

VoxWeft core 输出 float32；HTTP bridge 转为 int16。直接复用 HTTP 字节会违反目标原生播放器的数据协议。其 HTTP bridge 使用异步队列 put_nowait，不能据此获得可靠生产限速；队列满时必须有显式处理。控制消息不能等待音频队列腾出空间。

取消等待线程不会立即停止 GPU 运算。超时恢复只能回收本地拥有的模型进程。DSH 主会话不得进入该回收范围。

原生 dataPlayedBack 回执确认块完成。中途插话时，精确字词播放位置尚不可得。用户要求重播时，按最后确认完整句子安排。

源码：[NativeAudio](../../packages/dsh-call/dsh/native-audio.js)、[原生播放](../../packages/dsh-call/native/audio.swift)、[DSH 任务桥](../../packages/dsh-call/dsh/bridge.js)、[Pipecat FrameProcessor](https://github.com/pipecat-ai/pipecat/blob/v1.12.0/src/pipecat/processors/frame_processor.py)、[VoxWeft HTTP bridge](https://github.com/HenryZ838978/VoxWeft/blob/097fb20faee43cec01d300832f21abf3014f84a6/voxweft/runtime/bridge.py)。

## 6. 豆包隔离与任务结果交接

| 共享入口 | 当前事实或风险 | 方案约束 |
|---|---|---|
| config.js | 全局校验豆包 API Key 与字段 | 分线路校验；保留豆包默认值、原校验与配置 |
| Call Provider 工厂 | 默认创建 DuplexProvider | 显式选择本地 Provider；本地包按需加载 |
| NativeAudio | 豆包为 24 kHz；本地为 48 kHz | 每连接携带格式；旧调用默认值保持 24 kHz |
| LocalVoice 与设备 | 两条线路共享采集、唤醒和设备生命周期 | 验证设备切换、休眠恢复、独占状态与 AEC |
| CallDelivery | tasks 按 task.callId 筛选 | 显式换线时单独交接待播责任；保持原任务归属 |
| 安装与后台进程 | 解包、预热与模型驻留会竞争资源 | 活跃通话暂停资源准备；离开本地线路停止所属模型进程 |

当前 CallDelivery 不会自动交付旧通话任务。仅改为按 sessionId 查询会扩大自动播报范围。换线需要明确的交付归属，并核验主会话、重置序号、结果版本与状态。任务在旧通话仍运行时也必须记录交接关系，让后续完成结果能够进入新通话的待播状态。已播、已打断、已抑制及播放未知结果不自动重播。普通挂断与重连继续采用原有规则。

当前语音控制入口包含云端响应和播报回执语义。本地适配器需要独立证明这些语义如何对应，不能因为接口名称相同就认定可直接替换。

源码：[配置](../../packages/dsh-call/dsh/config.js)、[Call](../../packages/dsh-call/dsh/call.js)、[任务交付](../../packages/dsh-call/dsh/delivery.js)。本轮没有业务代码修改。未来集成的豆包无回归结论需要同条件测试证明。

## 7. 尚未执行的验证

| 时机 | 验证内容 | 主要证据 |
|---|---|---|
| 业务开发前 | 自带 Python 和完整锁定依赖 | 干净账号离线导入、arm64 动态库、相对路径与哈希 |
| 业务开发前 | 所有模型与指定声音加载 | 分词一致性、参考编码、首尾音频、无补下载 |
| 业务开发前 | 中文 ASR / VAD / 判停 | 固定录音集；尾字、否定词、数字、人名、修正和长停顿 |
| 业务开发前 | 本机速度与质量 | 冷启动、预热、全部驻留、桌面负载；每种延迟条件至少 100 次 |
| 业务开发前 | 原有豆包基线 | 同设备、配置和录音，记录云端波动 |
| 适配器联调 | 取消与队列边界 | 首块前、满队列、插话、断线、迟到事件；DSH 持续执行 |
| 适配器联调 | 扬声器/AEC 与结果竞争 | 真实回录、短词插话、任务补充、换线、主会话重置 |
| 安装器与完整流程验收 | 安装恢复和豆包回归 | 无系统工具依赖、模型保留、本地损坏不影响豆包、连续 30 分钟 |

完整编号、指标和通过条件见[方案第 13.6 节](../../docs/dsh-plugin/dsh-call-local-plan.md#136-验证清单与进入条件)。本轮仅完成静态审查。

学习审计：本轮发现的是版本声明、现有实现边界及设计验证缺口。采用的约束已写入方案；研究证据留在本文。没有新增经实机验证的通用故障根因，不新增知识库经验条目。
