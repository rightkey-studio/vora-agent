# 内容运营

功能和规则见[内容运营](../../../docs/dsh-plugin/content.md)。切换到对话时页面保持挂载，下载输入框的草稿和进度都在。

```text
Content.jsx
  ├─ SocialLibraryView / ParseStore → content/* → app-content → 官方页面、下载程序
  ├─ 登录时的官方页面 → desktop/site/* → 桌面主进程（apps/desktop/sites.mjs）
  └─ 图片与视频 → vora-ui://app/dsh-content/… → content/media/* → 进程内媒体流
```

[请求清单](../../../packages/client-api/content.mjs)限制平台、查询范围、记录标识和文件序号。[Host](index.mjs) 直接实例化 [app-content](../../../packages/app-content/index.mjs)，通过进程内 `openMedia` 转发媒体流，不经过 Cordis 或回环 HTTP。客户端只能按媒体票据或记录序号请求预览，拿不到文件路径。桌面端转发单段 Range 请求，取消读取时关闭媒体请求。Host 清理空闲超过 30 秒的媒体流。

## 验证

在仓库根目录执行。第二条命令需要当前平台的独立运行时目录。最后一条命令需要设置 VORA_CHROMIUM，并指定新的截图输出目录。

```sh
node --test vora/apps/host/content/content.test.mjs
node vora/apps/host/content/smoke.mjs "$RUNTIME"
node vora/independent/visual.mjs "$SCREENSHOTS"
```

1. 本机集成测试使用临时目录、模拟平台会话和模拟解析响应。测试覆盖登录、喜欢与收藏、四个平台的链接识别、重试、停止、分段预览、打开文件夹、移除记录和越权拒绝。
2. 运行时检查启动打包后的 Host 和下载程序，读取空白账号状态、下载记录，检查不存在的媒体凭据返回 404。
3. 界面检查生成 12 组窗口、主题和语言组合。文件名包含窗口尺寸、主题、语言和状态。material 表示素材初始页，parse 表示下载页，chat 表示伴随对话，invalid 表示输入错误提示。

这些检查使用本机服务。真实平台扫码、联网解析和外部媒体下载仍需获得授权后单独验证。
