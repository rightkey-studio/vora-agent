# 独立运行时的预装插件

构建机需要 Node.js 24.9 及以上版本、与 [package-lock.json](../../package-lock.json) 一致的 Vora 工作区依赖、[内容解析器](../../packages/dsh-content/resolver/go.mod)指定的 Go 工具和 Go 模块。mac-arm64 构建需要 macOS 文件权限和 codesign。构建器在 macOS 上也可生成 win-x64 的插件目录。

在仓库根目录执行命令。每个目标使用单独的新暂存目录。可以先生成 [Profile](../profile/README.md)。构建中断时丢弃该目标的暂存目录。

```sh
node vora/independent/plugins/build.mjs runtime-mac mac-arm64
node vora/independent/plugins/build.mjs runtime-win win-x64
node --test vora/independent/plugins/build.test.mjs
```

```text
<runtime>/
  node_modules/                         由 Host 构建器提供 Cordis
  profile/node_modules/@dsh-plugins/
    inventory.json                      平台、插件、锁文件摘要和运行时依赖
    node_modules/                       插件共享的 npm 依赖
    dsh-news/node_modules/              资讯独立使用 undici 8
    dsh-content/native/                 目标平台的浏览器、解析器及第三方声明
    dsh-*/                              其余插件的 Host 入口及资源
```

[构建器](build.mjs)使用当前工作区的插件源码和 Profile 的预装顺序。插件版本取自 [release.json](../../release.json)。构建器按包内 files 声明复制文件，移除客户端入口与 React 依赖。通话沿用原有名称、注入声明和空 apply。恢复通话时需要重新核对语音原生依赖。主题和账户插件仍订阅 webserver/index-inject，供原有页面启动时注入外观和登录画面。

构建器按 npm 锁定的安装层级复制运行时依赖，核对名称与版本。它保留包内许可证及第三方声明。inventory.json 中的 integrity 来自 npm 锁文件，描述发布归档。桌面产物需另行校验最终文件。内容浏览器使用已提交的目标平台资源，内容解析器按目标平台编译。两者校验程序内容及协议清单。

Host 必须在运行时提供 @deepseek-ai/cordis-plugin-include。独立测试在临时目录提供该同级依赖，禁止 Node 使用全局查找路径。测试检查八个插件入口、两套 undici 解析、通话暂停、原生文件裁剪，并验证缺少同级依赖和 cheerio 时加载失败。完整 Host 的启动和服务调用另行验收。
