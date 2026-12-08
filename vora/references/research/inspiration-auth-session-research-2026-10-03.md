# 抖音与小红书收藏认证、会话恢复及二维码调研

核验日期：2026-10-03。范围：现有 `dsh-inspiration` 的登录保存、重新认证提示、官方收藏权限、开源登录实现及完整改造方案。本次仅核查源码、专用目录的 Cookie 名称和到期元数据、公开资料，并执行模拟浏览器验证；没有启动登录窗口、扫码、向平台发送账号请求或操作账号设置。研究内容属于待评估方案，当前源码事实见[插件说明](../../docs/dsh-plugin/content.md)。

## 当前实现与复现证据

Web 与 Desktop Profile 的 `@dsh-plugins/dsh-inspiration@0.1.0` 都链接到当前仓库；Web 安装的 DSH 为 `0.1.5-rc.2`。本机 Chrome 为 `154.0.8037.93`，项目 Playwright 为 `1.63.0`。未加载运行中的 Host 验证其模块缓存，不能由包链接推断所有进程已经加载最新代码。

| 对象 | 当前事实 | 影响 |
| --- | --- | --- |
| 浏览器存储 | `launchPersistentContext` 固定使用 `~/.dsh-plugins/inspiration/<platform>`；包含 Cookie 与网站存储 | 重新打开相同目录具备复用登录材料的条件 |
| 连接状态 | `status()` 只读取内存 `sessions` 和 `account` | 浏览器关闭、Host 重建均显示未连接 |
| 重新打开 | `connect()` 建立会话时把 `account` 设为 `null` | 用户仍须点击“我已登录，读取账号” |
| Client 刷新 | 挂载时调用 `social/status` | 已连接且仍存活的同一 Host 会话会继续显示已连接 |
| 请求分类 | 401、403、461、471 统一成为 `authentication` | 安全验证、访问限制与明确失效混在一起 |
| 刷新读取 | 收藏夹和作品分别先调用 `readAccount` | 正常刷新产生四次平台请求，其中两次检查账号 |
| 清除行为 | `disconnect` 删除专用目录；普通关闭及 `dispose` 保留目录 | “退出并清除登录”应被识别为明确删除凭据操作 |

源码位置：`packages/dsh-inspiration/dsh/social-library.js` 的 `status/connect/execute/dispose`，`social-platforms.js` 的 `assertResponse/readAccount`，`social-client.js` 的状态查询及两个读取 effect。Playwright 官方契约说明持久目录保存 Cookie、Local Storage，关闭 Context 会关闭浏览器；相同目录不允许多个浏览器实例同时使用。[Playwright BrowserType](https://playwright.dev/docs/api/class-browsertype#browser-type-launch-persistent-context)

专用 Cookie 数据库中的快照如下，时间使用 Asia/Shanghai；未读取或输出 Cookie 值：

| 平台 | 登录 Cookie | 本地记录的到期时间 | 持久 Cookie |
| --- | --- | --- | --- |
| 抖音 | `sessionid`、`sessionid_ss`、`sid_tt` | 2026-11-24 16:28 左右 | 是 |
| 小红书 | `web_session` | 2027-09-11 02:03 左右 | 是 |

这些时间只说明浏览器当前保存的到期属性。服务端撤销、设备校验、账号限制或安全验证可提前阻止访问；本次未验证这些凭据是否仍被平台接受。当前没有插件级固定登录有效期，也没有主动将普通刷新转换为 Cookie 清除的逻辑。

模拟浏览器保留目录标记并执行以下顺序：连接并验证 → Client 重新查询状态 → 同时读取收藏夹和作品 → 注入各类拒绝响应 → 关闭浏览器 → 重新打开 → 重建 Library。结果确认上述状态和请求数；每种拒绝响应都保留目录且把账号状态变为待认证。已有 `node scripts/check-inspiration.mjs` 通过，属于离线边界检查。未开展实际页面重载与账号恢复验收。

## 官方授权的可用范围

抖音提供官方扫码授权页，以授权码换取 access token；应用及用户获准的 scope 决定可调用接口，回调必须匹配登记的 HTTPS 地址。当前公开 OpenAPI 目录未找到个人喜欢列表、收藏夹及夹内作品的读取契约。文档页面的“收藏”控件和视频获赞数据都没有提供这些关系。[扫码授权](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/account-permission/douyin-get-permission-code)、[OpenAPI 目录](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/list)

小红书账号平台公开了设备扫码授权：应用服务端创建授权请求，前端展示二维码，手机确认后轮询 token。当前 Scope 页面只开放 `basic_info`；规划中的 `read_notes` 描述的是用户发布的笔记。未找到个人收藏、喜欢或收藏专辑的 scope。本轮直接打开两个文档页曾超时，随后通过同一官方域名的搜索索引重新读取；接入前仍须现场检查实际应用准入和控制台权限。[账号 API](https://openaccount.xiaohongshu.com/docs/api-reference)、[Scope](https://openaccount.xiaohongshu.com/docs/scope)

官方 OAuth 凭证和官网 Cookie 分属不同授权契约。实现官方二维码后仍需要可调用的收藏 endpoint 与 scope，当前公开证据不足以将收藏读取整体迁往 OAuth。合作开放能力需要平台提供实际契约；本次未联系平台。

## 与需求有关的开源实现

| 项目 | 已核查的机制 | 可用于本任务的部分 | 适用限制 |
| --- | --- | --- | --- |
| F2 | 根据官网 Cookie 读取抖音喜欢、收藏、收藏夹及成员 | 当前适配器的接口分类与分页参考 | 本轮读取源码，未运行原工具；收藏依赖完整网页会话 |
| redbook | 读取浏览器 Cookie，可保存 Cookie 文件；实现收藏与专辑 | 既有小红书接口形态与错误诊断参考 | 独立签名仍随官网变化；保存 Cookie 没有承接完整浏览器环境 |
| MediaCrawler | 保存登录状态、固定浏览器目录、CDP、官网二维码展示 | 会话恢复与官网二维码展示的工作流程 | 当前许可限定非商业学习；源码支持不证明本机账号的风险降低 |
| xpzouying/xiaohongshu-mcp | 从官网页面读取二维码，后台等待登录成功，保存 Cookie | 内嵌二维码及完整扫码生命周期 | 登录成功仍需要单独验证收藏枚举和分类；未在本机运行 |

F2 当前 handler 将个人收藏与收藏夹成员分别处理，使用登录 Cookie 并控制翻页间隔。这是现有抖音适配的来源线索。[F2 handler](https://github.com/Johnserf-Seed/f2/blob/main/f2/apps/douyin/handler.py)

redbook 当前文档列出 `favorites/boards/board` 和 Cookie 文件读取顺序，并将 HTTP 406 列为请求签名被拒绝的诊断线索。仓库已有 KB-070 记录了旧静态签名在本人会话下的 406 与官网客户端读取成功；当前适配保留官网请求客户端，原工具本轮未实测。[redbook](https://github.com/lucasygu/redbook)

MediaCrawler 的 `SAVE_LOGIN_STATE=True` 与固定 `USER_DATA_DIR` 提供持久会话；小红书登录模块读取官网二维码并等候页面或 Cookie 状态变化。当前 client 把 461/471 解释为验证码，把 401/403/429 与账号安全限制单独处理；其通用异常重试仍可能覆盖验证码分支，借鉴时需要自行定义停止规则。[配置](https://github.com/NanmiCoder/MediaCrawler/blob/main/config/base_config.py)、[登录](https://github.com/NanmiCoder/MediaCrawler/blob/main/media_platform/xhs/login.py)、[错误处理](https://github.com/NanmiCoder/MediaCrawler/blob/main/media_platform/xhs/client.py)

xiaohongshu-mcp 的 `FetchQrcodeImage` 从官网 `.qrcode-img` 取得图片，`GetLoginQrcode` 返回后保留浏览器，后台等待扫码成功再保存 Cookie。源码还包含超时、替换旧登录任务和清理浏览器的逻辑。[二维码读取](https://github.com/xpzouying/xiaohongshu-mcp/blob/main/xiaohongshu/login.go)、[扫码生命周期](https://github.com/xpzouying/xiaohongshu-mcp/blob/main/service.go)

## Chrome 会话复用的当前条件

Chrome 136 起，直接用远程调试启动参数控制默认日常目录受到限制，需要独立 `user-data-dir`。Chrome 144+ 另提供用户手动启用、逐次确认的 auto-connect，可以连接已运行的个人浏览器；本机 Chrome 版本满足版本条件，本次未启用或连接。这个授权可访问整个 Profile 的标签页及网站存储，插件须另加平台、页面和操作限制。[启动参数限制](https://developer.chrome.com/blog/remote-debugging-port)、[当前 auto-connect 文档](https://developer.chrome.com/docs/devtools/agents/use-cases/auto-connect?hl=en)

该路径能够减少在第二个环境重新登录的操作；是否降低抖音或小红书的账号风控，只能通过平台行为验证。浏览器端连接确认和平台账号认证需要在界面上分别说明。普通浏览器扩展同样可以让登录继续留在现有浏览器中，但需要开发新的本机协作入口，当前收藏插件尚未提供。

## 建议方案与验收条件（待实施）

建议采用“固定完整浏览器会话、自动恢复、官网二维码内嵌展示、风控暂停”的认证模型。保留现有专用目录和官网请求客户端，避免在本轮改变账号环境。这个方案处理会话保存和正常扫码体验，平台安全校验继续由用户在官网完成。

1. **恢复与连接状态。** 区分已保存会话、恢复中、已连接、待扫码、安全验证、访问限制和暂时失败。打开收藏页面时按需恢复原目录，等待页面请求客户端初始化，再验证真实账号；保存的账号展示信息只作为提示。浏览器关闭保留目录并标记可恢复。Client 重载复用同一认证任务，Host 重建允许从目录恢复；恢复失败保留凭据及原因。
2. **扫码展示与生命周期。** 在确认网站处于未登录状态后，从同一官网页面取得二维码并展示到 DSH。扫码期间保持浏览器和页面存活，浏览器仍承接平台回调及 Cookie 更新；完成后自动验证账号并读取列表。每个平台只允许一个有效登录任务，关闭面板、替换二维码、超时和插件卸载都按所属生命周期结束等待。二维码本地短期展示，不进入模型上下文、日志或导出。平台要求滑块、短信或其他安全验证时展示明确状态并打开同一官网窗口供用户完成；安全验证结束只恢复用户请求的读取。
3. **请求与账号边界。** 单个平台读取串行执行，合并同一刷新批次的账号检查与重复列表请求，保留账号切换校验和缓存失效规则。为分页设置最小间隔、重复刷新去重及有界退避；取消操作传到队列，过期界面请求执行前检查取消状态。官网拒绝或要求验证码时暂停整个平台队列，已经排队的任务不能继续探测。
4. **错误与恢复。** 明确登录失效需结合平台业务码和官网未登录状态；403/访问限制保持原会话，461/471 进入安全验证，429 进入冷却，406/签名变化进入适配错误，网络超时允许有界重试。网站客户端或字段变化报告适配失败。各平台独立维护分类，不共享一组猜测的登录错误码。暂停解除需要人工完成验证或明确操作，无自动重新扫码和持续保活请求。
5. **数据与验收。** 登录材料仍归灵感来源专用浏览器；工作台保存来源记录及幂等关系。验证同一 Host 的 Client 刷新、关闭再开浏览器、Host 重启、真实 Cookie 到期、扫码成功和到期、验证码、账号切换、连续刷新、取消、并发扫码及插件停用/重启。每个场景核对身份、列表与分页；登录成功和头像显示分别验证。只在明确账号、限制请求量和失败后暂停的条件下开展真实账号验收。

按现有源码与本地元数据，可以确认连接状态恢复不完整、错误分类过粗，以及正常刷新重复检查账号。用户历史风控的具体触发机制缺少当时的响应与浏览器状态证据；新二维码流程和新恢复机制尚未实现或通过实机验收。第三方项目的反检测描述不能转化为“免风控”承诺。
