# dsh-content

内容运营：抖音收藏浏览与媒体预览，保留投递到工作台的现有动作；「解析」视图在本机解析抖音、小红书、哔哩哔哩、TikTok 的分享链接，解析器源码在 `resolver/`（Go），构建时编译进 `native/content-parse/`。小红书收藏暂未开放，原因与边界见[插件文档](../../docs/dsh-plugin/content.md)。

[登录、数据归属与生命周期](../../docs/dsh-plugin/content.md)。

Windows x64 使用 Microsoft Edge WebView2 Runtime，macOS 14 及以上使用系统 WKWebView。Windows 上可用 .NET 9 SDK 和 .NET Framework 4.8 运行 `node native/build-windows.js` 重建窗口。首次构建会从 NuGet 下载并校验固定版本的 WebView2 SDK。源码、二进制、许可和哈希清单一并随插件交付。

Windows 桌面端的素材顶栏随可用宽度收紧，先隐藏搜索快捷键提示，再隐藏收藏和喜欢的装饰图标。窄栏下搜索、刷新和设置独占一行。
