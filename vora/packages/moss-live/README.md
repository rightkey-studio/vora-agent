# MOSS-Live 浏览器通话

这里的 `.js` 文件原样取自 npm 包 `@mossai/mosslive` 0.2.0 的 `sdk/webrtc/`，MIT 许可（[LICENSE](LICENSE)），没有改动。入口是 `public-rtc.js` 的 `PublicRTCCall`。

没有用 npm 安装：这个包只声明支持 macOS 和 Linux，在 Windows 上装不上；它还依赖 `ws` 和一套编程 Agent，浏览器通话用不到。

更新时下载新版本的 npm 包，核对许可证后整份替换这些文件，再改这里的版本号和 `package.json`。不在这里直接改代码，Vora 自己的逻辑写在 `apps/client/call/line.mjs`。
