# 内容运营

独立客户端从素材页进入内容运营。客户端保留内容运营组件的挂载状态，切换对话时保留解析草稿和进度。对标入口和小红书素材登录沿用插件的关闭状态。小红书分享链接仍可提交给解析器。

```text
Content.jsx
  ├─ SocialLibraryView / ParseStore → content/* → app-content → 解析器
  ├─ CaptureAction → social/capture → partners.groups.board.capture → 任务看板
  └─ 图片与视频 → vora-ui://app/dsh-content/… → content/media/* → 进程内媒体流
```

[构建转换](../../client/content/build.mjs)复用 Vora 已发布的素材库、解析页面、下载进度、预览和样式。构建器提取静态样式，并通过共享的 adaptTokens 转换旧变量。独立页面使用 Vora 顶栏和桌面请求接口。构建器检查源码定位点，插件升级改变定位点时会中止构建。

作品详情里可以「转入任务」。没有项目时一点就投递；有项目时先选「不指定项目」或某个项目。[CaptureAction](../../client/content/CaptureAction.jsx) 提交平台、作品和可选的项目标识。素材库读取已缓存的作品，使用原有的账号和作品标识生成幂等键。「任务看板」负责写入及重复投递处理。

[请求清单](../../../packages/client-api/content.mjs)限制平台、查询范围、记录标识和文件索引。[Host](index.mjs) 直接实例化 [app-content](../../../packages/app-content/index.mjs)，从解析记录读取下载文件名，并通过进程内 `openMedia` 转发媒体流，不经过 Cordis 或回环 HTTP。客户端只能按媒体凭据或记录索引请求预览。桌面端转发单段 Range 请求，取消读取时关闭媒体请求。Host 清理空闲超过 30 秒的媒体流。

## 验证

在仓库根目录执行。第二条命令需要当前平台的独立运行时目录。最后一条命令需要设置 VORA_CHROMIUM，并指定新的截图输出目录。

```sh
node --test vora/apps/host/content/content.test.mjs
node vora/apps/host/content/smoke.mjs "$RUNTIME"
node vora/independent/visual.mjs "$SCREENSHOTS"
```

1. 本机集成测试使用临时目录、模拟平台会话和模拟解析响应。测试覆盖扫码、取消、喜欢与收藏、四个平台的链接识别、重试、停止、分段预览、下载文件、记录删除和越权拒绝。测试向隔离的伙伴库重复投递同一作品，检查看板上只有一件任务。
2. 运行时检查启动打包后的 Host 和原生解析器，读取空白账号状态、解析记录，检查不存在的媒体凭据返回 404。
3. 界面检查生成 12 组窗口、主题和语言组合。文件名包含窗口尺寸、主题、语言和状态。material 表示素材初始页，parse 表示解析输入页，chat 表示伴随对话，invalid 表示输入错误提示。

这些检查使用本机服务。真实平台扫码、联网解析和外部媒体下载仍需获得授权后单独验证。
