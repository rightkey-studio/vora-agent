# 本地语音自包含交付依据

日期：2026-10-12。范围：文档与源码核查，未下载运行环境、安装模型或修改业务代码。已采纳的交付要求见[本地语音方案](../../docs/dsh-plugin/dsh-call-local-plan.md#10-插件自包含交付与双线路设置)。

## Python 分发

- [python-build-standalone](https://github.com/astral-sh/python-build-standalone)由 Astral 维护，提供 CPython 预构建发行包。
- [运行文档](https://github.com/astral-sh/python-build-standalone/blob/main/docs/running.rst)列出 `aarch64-apple-darwin` 和 `install_only`。这些能力支持在插件内提供解释器。
- [uv 的 Python 说明](https://docs.astral.sh/uv/concepts/python-versions/)确认其托管 Python 使用该发行来源。本方案的用户运行流程无需依赖 uv；发布环境可以使用它准备锁定资源。
- [Python venv 文档](https://docs.python.org/3/library/venv.html)说明虚拟环境通常不具备可迁移性，脚本可能包含解释器的绝对路径。因此不能直接压缩开发机虚拟环境并宣称任意解压即可使用。

解释器的可分发性不证明 MLX、动态库及全部插件依赖已经通过迁移验收。目标发布包需要检查构建机路径残留、动态库链接、签名、最低系统要求及干净机器启动。日常启动使用插件解析出的解释器路径和本地模型路径。

## 当前仓库事实

| 位置 | 核查结果 | 设计影响 |
|---|---|---|
| `packages/dsh-call/package.json` | 语音插件名称为 `@dsh-plugins/dsh-call` | 延续包归属，本轮不新增 dsh-core |
| `packages/dsh-call/dsh/config.js` | `readSettings` 包含豆包 API Key 校验 | 本地线路需独立校验；豆包规则保留 |
| `packages/dsh-call/dsh/call.js` | 控制器默认创建 `DuplexProvider`，Provider 通过工厂传入 | 存在选路接入位置，完整本地契约仍需实现 |
| `packages/dsh-call/native/audio.swift` | 当前播放格式为 24 kHz float32 | 本地 48 kHz 需按线路协商，保留豆包原格式 |
| `packages/dsh-call/dsh/native-audio.js` | 以 96000 字节每秒计算播放时长 | 按当前连接格式计算，避免全局替换 |
| `packages/dsh-call/companion/artifact.js` | 原生组件有校验、阶段安装和版本指针处理 | 可参考产品内既有模式；尚未覆盖大型模型资源 |
| `scripts/desktop/install.mjs` | 调用 DSH CLI 添加各插件目录 | 只证明目录登记入口，未证明官方更新器保留模型 |

模型原文件、预转换 AudioVAE、分词器和运行时依赖均需进入发行清单。清单驱动下载总量、磁盘检查、校验和兼容范围。ASR 与判停模型尚未最终选定，资源包总字节数不能提前宣称准确。

用户最终选择按需准备的交付方式。基础插件默认不下载大型本地资源，选择本地线路后统一准备全部依赖。安装界面可复用同一准备流程。下载管理归 DSH Host，避免出现下载器自身依赖尚未安装的 Python 的循环条件。

学习审计：本轮核查用于确定交付设计。没有新增已验证的 DSH 生命周期根因或实机部署结论，知识库不新增条目。
