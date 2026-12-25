# Vora 样式变量

默认配色与桌面分层见 [设计规范](../../DESIGN.md#22-中性层)。外壳 `--vora-shell` 默认浅色取 surface，默认深色为 `#111115`，自定义背景时跟随派生的 surface。主面板 `--vora-stage` 取 canvas。前景 ink 与强调色 primary 默认同色，可以独立覆盖。[外观偏好](../../apps/client/appearance/palette.mjs) 只为用户自选的角色设置内联值。恢复默认时移除这些覆盖。

通用字号使用 `--vora-text`。微型文字、辅助说明、正文和标题使用 micro、caption、body 和 title。会话内容单独读取 `--vora-conversation-size` 以兼容旧偏好。

[样式入口](index.css)随共享控件加载。文档根节点的 data-theme 选择 light 或 dark，data-motion 设置 reduced 可减少动态效果。系统减少动态效果、减少透明度与强制颜色设置优先。

启用壁纸时设置 data-wallpaper 为 true。选的是底色时再加 data-backdrop，--vora-wallpaper 是一组 CSS 渐变，气泡和卡片改用 ink 叠色。--vora-wallpaper 保存由本地文件生成的 CSS 图像，--vora-wallpaper-opacity 使用百分比表示遮罩不透明度，--vora-wallpaper-blur 使用长度。外壳和面板分别读取 --vora-glass-shell 与 --vora-glass-stage。

`.app-shell` 将页面内的中性底色、边线和凸起按钮映射到 `--vora-page-*`，组件继续读取 `--vora-surface`、`--vora-control` 等语义变量。关闭壁纸、减少透明度、强制颜色或缺少背景滤镜支持时使用原配色。弹窗沿用 `--vora-elevate`。分层规则见[壁纸](../../DESIGN.md#55-壁纸)。

字体沿用原版 Vora 主题的 Google Sans Flex 和 IBM Plex Mono 文件。构建工具需要处理 .woff2 和 .ttf。发行包须保留 [Google Sans Flex 许可](fonts/GoogleSansFlex-OFL.txt)和 [IBM Plex Mono 许可](fonts/IBMPlexMono-OFL.txt)。
