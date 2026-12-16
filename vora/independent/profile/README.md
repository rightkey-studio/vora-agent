# Vora Host Profile

从仓库根目录执行生成命令。构建机需要 Node.js 24.9 及以上版本、仓库依赖和匹配 [release.json](../../release.json) 的上游源码。

```sh
node --test vora/independent/profile/generate.test.mjs
node vora/independent/profile/generate.mjs --modules
node vora/independent/profile/generate.mjs runtime/profile
```

生成器要求新的暂存目录。遇到已有文件时停止写入。构建失败后丢弃该暂存目录。用户 Profile 由桌面应用单独管理。

```text
runtime/
  node_modules/                      DSH Host 依赖
  profile/
    package.json                     dsh.profile.bundles
    cordis.yml                       []
    node_modules/@dsh-plugins/
      vora-host/                     Host 配置和四套预设
      dsh-*/                         八个预装包
```

[modules.json](modules.json)记录构建程序需要递归解析的上游直接依赖。构建程序另行安装启动器和八个预装包。生成器写入 Profile 及 vora-host。构建程序应保留模块声明的资源，例如 standard 预设引用的 dsh-agent-preset/skills。

[Host 配置](cordis.patch.yml)监听本机回环地址，由操作系统分配端口。连接和文件上传使用 DSH 的 Host 实现。目录选择使用原生服务。上游 Web 配置只用于构建时核对全局禁用项。四套预设从同版本上游复制，保留平台条件表达式。默认预设为 standard。

升级时核对依赖变化、预设接管的全局工具和预装顺序。生成器检查重复插件 ID。工具注册、模型、权限、调用及发行目录由[迁移计划 M1](../../docs/Knowledge/development/independent-client-migration.md)的运行时测试验证。
