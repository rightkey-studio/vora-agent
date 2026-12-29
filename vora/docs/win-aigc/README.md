# 本地 AI 创作设计稿

| 目录 | 内容 | 打包 |
| --- | --- | --- |
| [next](next/) | 定稿：「生成 / 作品」两页、工作流、按声明生成的参数、导入工作流、首次使用 | `node docs/win-aigc/next/build.mjs` |
| [ui](ui/) | 改版前的产品页面，只用来对照 | `node docs/win-aigc/ui/build.mjs` |

打包出来是一个双击就能打开的网页，在 `output/win-aigc-next/` 和 `output/win-aigc-ui/`。示例图取自同级的 `vora-frontend` 仓库，短片用 ffmpeg 生成，两样缺一样都打不了包。

页面用的是客户端自己的组件，电脑是模拟的：[computer.mjs](next/computer.mjs) 代替生成核心，图生图和放大的结果是给示例图加滤镜，导入只认两个示例文件，对话只认几种固定说法。顶部的评审条和「看声明」不属于产品。

工作流的声明格式写在 [flows.mjs](next/flows.mjs) 开头。
