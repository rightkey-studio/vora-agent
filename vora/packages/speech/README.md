# @vora/speech

在这台电脑上把声音变成文字，边说边出。只负责识别，不碰麦克风、下载和界面；规则和实测数据见[语音](../../docs/voice/README.md)。

- [index.mjs](index.mjs)：对外的入口。
- [dictation.mjs](dictation.mjs)：一段语音输入。反复重识别还没定下来的一段，太长时在安静处切开。
- [engine.mjs](engine.mjs)：识别进程的启动、闲置退出和崩溃后重启。
- [worker.mjs](worker.mjs)：识别进程，加载 `sherpa-onnx-node` 和 SenseVoice 模型。
- [words.mjs](words.mjs)：清理识别结果，拼接中英文。

输入是 16 kHz 单声道的 Int16 声音。安装包里，这个目录和 `sherpa-onnx-*` 放在 asar 外面，因为识别进程和原生文件不能从 asar 里加载。

测试：`node --test packages/speech/speech.test.mjs`，不需要模型。
