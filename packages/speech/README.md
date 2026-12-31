# @vora/speech

在这台电脑上把声音变成文字、把文字说出来。不碰麦克风、下载和界面；规则和实测数据见[语音](../../docs/voice/README.md)和[语音消息](../../docs/voice-message/README.md)。

- [index.mjs](index.mjs)：对外的入口。
- [dictation.mjs](dictation.mjs)：一段语音输入。反复重识别还没定下来的一段，太长时在安静处切开。
- [engine.mjs](engine.mjs)：识别进程的启动、闲置退出和崩溃后重启。
- [worker.mjs](worker.mjs)：识别进程，加载 `sherpa-onnx-node` 和 SenseVoice 模型。
- [words.mjs](words.mjs)：清理识别结果，拼接中英文。
- [speaker.mjs](speaker.mjs)：把一段文字说出来。启动 speech.cpp 的合成进程，闲置退出；显卡用不了时改用处理器。

识别的输入是 16 kHz 单声道的 Int16 声音，合成的输出是 24 kHz。安装包里，这个目录和 `sherpa-onnx-*` 放在 asar 外面，因为识别进程和原生文件不能从 asar 里加载。合成程序在 `bin/`，不进仓库，打包时由 [speech-program.mjs](../../independent/speech-program.mjs) 放进去；没有它时 `speakerProgram()` 返回 null。

测试：`node --test packages/speech/*.test.mjs`，不需要模型。
