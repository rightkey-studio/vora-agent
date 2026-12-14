# Vora 连接（packages/dsh-vora）

Vora Agent 以 Vora 账号为主，也可以暂不登录（[系统架构 §2.1](../Knowledge/architecture/system-architecture.md#21-账号vora-登录为主)）。这个包负责启动与登录的入口舞台、侧栏底部的账户入口，以及告诉其他插件「现在有没有 Vora 账号」的 `voraAccount` 服务。2026-12-07 起接入真实的 Vora 登录：Vora Agent 是 Vora 的官方客户端 `vora-agent`，登录后拿到和其他 Agent 一样的 MCP OAuth 令牌，绑定这台电脑。后端契约见 micro-service 的 `docs/frontend-api/agent-client.md`。

## 当前行为

- **启动**：每个页面都从入口舞台开始，已登录也一样，见下文[入口舞台](#入口舞台)。首帧就是舞台，不会先闪出外壳。
- **未登录**：舞台的面板换成登录面板，照 Cindy 的登录页：
  - 面板里是邮箱输入框和「获取验证码」。发码后换成验证码步骤：「已发送到 …」、验证码输入框、「登录」、「更换邮箱」和 60 秒倒计时后的「重新发送」；输满 6 位直接登录。
  - 「获取验证码」下面是「或」分隔线和一个「在浏览器中登录」（2026-12-07 起，原来的 Google、GitHub、浏览器三个圆钮效果相同，合成这一个；选哪种方式交给 Vora 网页的登录页）。点下后面板原位换成「在浏览器中完成登录」：一句「已在浏览器打开 Vora，点「授权」后会回到这里」，电脑到浏览器的一条连接线（巡游光表示在等），「重新打开浏览器」（再开一次同一个授权地址，`session/reopen`）和「取消」。浏览器里是 Vora 的授权页，用户确认账号后点「授权」；本机回环收到授权码、换到令牌后，把浏览器 303 送回 `{Vora}/agents/authorize?connected=1&device=…`，那一页调用 `dsh://open` 唤起 App；取消或失败送回 `?error=access_denied|invalid_request|unavailable`，回环本身不再出页面。后台关掉邮箱验证码时，面板主按钮直接是「在浏览器中登录」。
  - 再下面是用户协议、隐私政策的勾选。没勾就点任何一种登录，勾选框下方弹出提示气泡，勾上即收；同意过一次记在本机。
  - 报错：邮箱格式、验证码不对落在对应输入框上（输入框边线变红，右上角外侧出气泡）；网络、频率、浏览器里没完成这类落在标题下的说明行。
  - 「在浏览器中登录」下面是「暂不登录」（2026-12-07 用户决定允许跳过登录）。跳过不需要勾选协议。
  - 第一次读取会话失败时，面板换成「连接失败」、原因和「重试」。
- **暂不登录（访客）**：舞台淡出，照常使用。选择记在 Host（`vora/guest.json`），之后启动不再拦；登录或退出登录时清掉。需要 Vora 账号的功能由所属插件调用 `voraAccount.requireSignIn()`：已登录返回 `true`；访客返回 `false`，同时把同一个舞台叠在界面上，标题「登录 Vora 账号」、说明「这项功能需要 Vora 账号」，不显示「暂不登录」，右上角有「关闭」（Esc 同样关闭），关掉仍是访客；浏览器登录还在等时，关闭会一并取消。
- **侧栏底部的账户入口**（照 Cindy 的 UserInfoSection）：占的是官方 `settings.launcher` 座位，换掉 DeepSeek 的账户菜单。宽栏是一枚 54px 的玻璃胶囊：36px 头像（首字母；访客是人形图标）、名字和下面一行邮箱（访客写「登录后使用 Vora 的功能」），已登录时右端是积分图标按钮，点开是额度面板，现在只列积分余额（规则见 [DESIGN §7.1](../../DESIGN.md#71-左侧主导航)）。点开是一张菜单：已登录为「设置」「退出登录」，访客为「登录」「设置」；「设置」旁显示快捷键。DeepSeek 菜单里的「意见反馈」不再出现。窄栏只有 32px 头像，悬停提示名字，菜单向右展开。
- **登录成功**：登录面板随整块舞台淡出（240ms），直接进入界面。
- **退出登录**：舞台在当前页面上淡入，直接是登录面板（含「暂不登录」），不用刷新。Host 同时向 Vora 吊销这台电脑的授权，它会从网页端「已连接的 Agent」里消失。
- **会话**：窗口重新获得焦点、页面重新可见时，向 Host 重新读一次。Host 每分钟最多回 Vora 核对一次账户（最多等 2 秒），顺带更新名字和余额；用户在网页端断开了这台电脑、或刷新令牌被拒，才退回登录页并写明「登录已失效」。连不上 Vora 不会让用户掉回未登录。
- **首次运行**：官方的 DeepSeek「内测声明」和「添加 API Key」两个弹窗不再出现。没有任何可用模型时，新会话首屏的输入框下面出现一张「连接一个模型」卡片（照 Cindy 的 ConnectProviderCard），写明 Vora 积分即将开放；「填写 API Key」打开设置里的模型页。卡片可以关闭，配好任意一个模型后自动消失；之后如果又一个可用模型都没有了，已关闭的记录作废，卡片会重新出现。

## 结构

| 部分 | 文件 | 职责 |
| --- | --- | --- |
| Host 会话 | `dsh/session.js` | 登录状态唯一的真源，存在 `$DSH_PLUGINS_HOME/vora/session.json`（格式 2，含令牌和余额）。目录权限 0700，文件 0600，写入用临时文件加重命名保证原子性。坏文件、版本不对或者其他登录方式留下的记录，一律按未登录处理。到期前 1 分钟刷新令牌（并发只刷一次），`accessToken()` 给 Host 里要调 Vora 的代码用。浏览器登录在后台等，读会话时报告 `waiting` 或 `failure`。 |
| Vora 登录 | `dsh/vora-provider.js` | 应用内验证码（`/api/v1/auth/email-code/client-token`）和浏览器登录（PKCE + 127.0.0.1 随机端口回环，10 分钟超时，核对 `state` 和 `iss`）；读登录方式、账户和余额；刷新与吊销。 |
| 本机标识 | `dsh/device.js` | 随机设备 id 存在 `vora/device.json`，退出不删，再登录还是同一行；设备名在 macOS 上取「电脑名称」。 |
| 配置 | `dsh/config.js` | `DSH_VORA_ORIGIN`：连哪个 Vora，默认 `https://vora.rightkey.studio`，本机联调设 `http://127.0.0.1:5392`；只接受 https 或本机 http。`DSH_VORA_PROVIDER=mock` 换成离线的模拟登录（任意验证码都能登录，不连 Vora，登录页写明「模拟登录」）。 |
| 访客标记 | `dsh/session.js` | `vora/guest.json` 存在且没有登录记录时，未登录视图带 `guest: true`。`skip()` 写入，登录成功和退出登录都删掉；已登录时 `skip()` 什么也不做，残留的标记也盖不住已登录。 |
| RPC | `dsh/rpc.js`、`dsh/errors.js` | 通道 `/dsh-vora`：`session/get`、`session/send-code { email }`、`session/sign-in { method: email, email, code }` 或 `{ method: browser, provider? }`、`session/skip`、`session/cancel`、`session/reopen`、`session/sign-out`。每个端点只收自己的字段。返回的视图只有状态、登录方式、账户和余额，令牌永远不会传到浏览器。用户能照着做的失败返回中文提示，对应输入框写在 `details.field`（DSH 的错误信封只保留 `code`、`message`、`details`）；其他原因只记 Host 日志。 |
| 入口舞台 | `dsh/stage.js` | 舞台的结构、尺寸、文案和 CSS，首帧和 Client 共用一份。 |
| 首帧 | `dsh/gate-boot.js` | 每个页面都由 `webserver/index-inject` 注入舞台的首帧（纯 HTML）。Client 已经挂载时，内联脚本把首帧交给它；12 秒还没接管，就在底部提示「重新打开」。 |
| 舞台形象 | `dsh/stage-art.js` | Vora Agent 形象的半身透明抠图（700×720 WebP，约 58KB），内联成 data URL，因为首帧是 Host 写进页面的纯 HTML。 |
| Client | `dsh/client.source.js`、`dsh/session-store.js`、`dsh/menu-highlight.js`、`dsh/avatar.js` | `shell.overlay` 上的实时舞台；`settings.launcher` 上以 priority -1 注册的账户入口（[KB-266](../Knowledge/development/knowledge-base.md#kb-266侧栏底部账户位是-settingslauncher-单占位换掉它不影响模型页的-deepseek-登录)）；`voraAccount` 服务（`subscribe`、`getSnapshot` 返回公开视图、`requireSignIn()`）。store 一次只跑一个用户请求，后台读取不会盖过更新的请求；`prompting` 表示访客被请求登录，登录成功后自动结束。浏览器登录等待时每 1.5 秒读一次。舞台里的提示气泡和关闭按钮的提示都不挂到外壳的 portal，外壳的 portal 在舞台层级之下。菜单的悬停滑块是 Cindy dropdown-menu-highlight 的改写，与 dsh-assistant 各持一份（插件之间不互相 import）。账户头像（`avatar.js`）由账户位和设置·模型页的「账号与本机引擎」共用：已登录的 DeepSeek 账号用资料里的 `avatarUrl`，Vora 积分一行用 Vora 账号的头像，未登录才用人形图标或字母 V。 |
| 首次运行 | `dsh/model-onboarding.js`、`dsh/model-readiness.js` | 用 priority -1、同 id 盖住官方的两个 `settings.onboarding` 步骤：内测声明直接跳过，API Key 那一步换成首屏卡片。「有没有可用模型」沿用官方模型页的判断（[KB-263](../Knowledge/development/knowledge-base.md#kb-263替换官方首次运行引导框用同-id更低-priority-盖住-settingsonboarding-步骤)）。 |

## 入口舞台

照 Cindy 的启动页和登录页做成一个舞台（Cindy 的 `LoginBrandStage` 与 `SplashScreen`）：上面是 Vora Agent 的形象，下面一块 360×248 的面板，面板下面留 72px 放其他登录方式和协议勾选（首帧里也占着位置，只是空着，所以交接时不移动）。启动和登录之间不切页，品牌块不动，只有面板里的内容在原位换掉：旧内容 150ms 淡出，新内容在 420ms 里上浮 20px 淡入，曲线沿用 Cindy 的 `cubic-bezier(.35,.1,.25,1)`。

- **品牌块**（2026-12-08 照 Cindy 登录页的形象改，取代钴蓝金属标志）：半身透明形象向下溶进页面（遮罩从 34% 处开始、78% 处全透），上下排的字标（VORA 在上、钴蓝 AGENT 标签在下，176px 宽）压在溶解处，再下面是「Built on DeepSeek Harness」背书带：半透明墨色加背景模糊、没有边线，左右各四分之一羽化进页面。形象高度随窗口高度在 180–400px 之间伸缩，矮窗口缩形象而不是把面板挤出屏幕。
- **首帧到实时舞台**：品牌块是同一段 HTML（`BRAND_INNER`），Client 挂载后原样接管。2026-12-07 逐帧量过交接前后面板和标题的位置，没有任何位移；换成形象后还没在 Host 上重测交接。
- **只显示真实在等的事**：启动时真正要等的只有连上 Host 和读到登录状态，正常不到 1 秒，所以面板只写「正在连接 Vora Agent」，不编造加载步骤。从页面开始算至少停留 0.8 秒（Cindy 是首次 3 秒、回访 2 秒；我们没有要下载的东西，所以取短的）。
- **已登录**：面板一直是「正在连接」，到时间整块淡出，不会闪出登录面板。

## 门槛的做法

遮罩是挂在 `body` 下、盖满全屏的节点。键盘和焦点靠 `window` 上捕获阶段的监听来拦，任何节点都不写 `inert`（[KB-262](../Knowledge/development/knowledge-base.md#kb-262登录门槛用-body-级遮罩加捕获阶段拦截不能写-rootinert)）。每一步最多一个文本输入框，所以 Tab 也一并拦下，焦点不会被带出页面。

舞台只决定要不要先请用户登录，不是权限边界：访客本来就能用不需要账号的部分，需要账号的 Vora 能力在 Host 侧没有令牌就调不通（`accessToken()` 抛出 `signed-out`），服务端也会拒绝。舞台渲染出错时整块会被宿主卸掉（[KB-265](../Knowledge/development/knowledge-base.md#kb-265入口舞台渲染出错会被宿主静默卸掉门槛随之失效)），结果等同于访客。

## 品牌位

侧栏品牌、窄栏标志和会话首屏的标志归 dsh-theme 管（[主题](theme.md#品牌位)），目前是实色。入口舞台的形象和上下排字标由这个包自己画（插件之间不互相 import，字标路径取自主题的 `vora-agent-wordmark.svg`）。

## 还没做的

- 内置的 Vora MCP 连接器还没改用这里的令牌：`session.accessToken()` 已经备好，连接器那一侧没接。
- 账户卡片的头像仍是首字母：Vora 头像是会过期的签名地址，要按共享图片组件的规则做（U-113）。
- 浅色主题下的登录面板还没有实机看过。
- 首屏卡片的「Vora 积分」一行要等积分算力接上再加。
- Desktop 上没有实测：Desktop 的首帧先是官方 Loading 页，注入的舞台大约晚到 1 秒（KB-144）。
- Cindy 底部的「日志与反馈」入口：我们还没有日志与反馈功能，不放一个点不通的链接。
- 还没有插件调用 `voraAccount.requireSignIn()`：AIGC 创作这类需要账号的 Vora 插件建包时接上（内容解析在本地完成，不需要账号）。
- 换掉 DeepSeek 账户菜单的代价：它顺带显示的「DeepSeek 登录已过期」「模型需要登录」两个提示，以及选了 DeepSeek 官方模型却没登录时弹出的登录框，都随菜单一起不再出现；DeepSeek 账号只能在「设置 → 模型」里登录。设置页整体改成以 Vora 账号为主，单独讨论。
- 浏览器标签页标题仍是构建时写入的「DeepSeek Harness」。

## 验证

- `node scripts/check-vora.mjs` 另覆盖访客：跳过后重启仍是访客、标记文件权限、登录与退出都清掉标记、已登录不能变成访客、残留标记盖不住已登录、`session/skip` 的参数边界；store 的跳过、请求登录、关闭提示（浏览器登录在等时一并取消）、登录成功结束提示、已登录不会被提示；账户入口注册在 `settings.launcher` 而不再用 `sidebar.footer.action`。
- `node scripts/check-vora.mjs` 覆盖以下场景：Vora 地址与设备标识；Vora 登录对着假 Vora 的全部路径（登录方式、发码与报错映射、验证码登录、浏览器回环的 PKCE、`state` 和 `iss` 校验、回环送回 Vora 已连接页或错误页、换令牌失败不报已连接、重新打开浏览器、取消即关监听、刷新、网页端断开后退出、吊销）；浏览器登录的后台等待与失败上报；会话持久化与权限；重启后仍保持登录；退出时打断进行中的登录；坏记录；RPC 的边界与错误不外泄；每个页面都注入舞台首帧，且首帧与实时舞台共用同一份结构和 CSS；Client 端 store 串行处理请求、忙碌态和错误文案；可用模型的判断规则和读取竞争；替换步骤先于服务注入注册。
- 2026-12-06 在隔离 Web Host（0.1.5-rc.2）上用深色和浅色各实测一遍：首帧遮罩；Tab 留在遮罩内；登录后两个官方引导框关闭时 `#root.inert` 为 false；账户行与「设置」行对齐；账户卡片从锚点放大打开、Esc 关闭时有收回动画；窄栏提示；退出后立即挡回登录页；控制台没有报错。
- 2026-12-07 在同一个隔离 Web Host 上实测入口舞台：已登录刷新时，首帧在约 17ms 出现，约 310ms 由实时舞台接管，到 0.8 秒开始淡出，约 1.08 秒进入界面，全程停在「正在连接」；未登录刷新时，面板约 200ms 换成登录面板；交接前后面板、标志和标题的位置逐帧不变；没勾协议点登录会出提示气泡；登录后舞台淡出、退出后淡入；浅色和深色下的金属标都正常；Tab 不会把焦点带出页面；控制台没有报错。
- 2026-12-07 接真实登录后实测：
  - 本机 Vora（`DSH_VORA_ORIGIN=http://127.0.0.1:5392`）上，隔离 Web Host 点「在浏览器中登录」，系统浏览器打开授权页，确认账号点「授权」后回到 Vora 的已连接页并弹出打开 App 的提示，Vora Agent 进入界面，账户卡片显示名字、邮箱和积分；网页端「已连接的 Agent」多出「Vora Agent · 电脑名」一行；退出后这一行消失，舞台回到登录面板。
  - 用 Host 的令牌实测：三个账户接口 200，交易记录 403，其他 Vora 接口 401，MCP `tools/list` 200；刷新后新令牌可用，吊销后账户接口 401、刷新返回 `invalid_grant`。
  - 邮箱格式错误时气泡落在输入框右上角；验证码步骤在模拟登录下看过，输满 6 位直接登录。没有向真实邮箱发码（本机发信走真实 SMTP）。
  - 只看了深色主题。
- 2026-12-07 在 Desktop 0.2.2-rc.5 上实测账户入口与访客：已登录胶囊显示名字和积分，菜单为「设置 ⌘,」「退出登录」，「设置」打开设置页；用空的临时 `DSH_PLUGINS_HOME` 启动时登录面板带「暂不登录」，点后进入界面，胶囊变成「未登录」；重启后仍是访客；菜单「登录」叠出「登录 Vora 账号」舞台，右上角关闭和 Esc 都能关，淡出时保持提示的文案；深色与浅色都看过。真实账号没有退出（会吊销这台电脑的授权）。
- 2026-12-08 在 Desktop 0.2.2-rc.5 隔离实例（`DSH_VORA_PROVIDER=mock`，手写余额 98271）上实测积分按钮：悬停在上方提示「积分」，点开面板在胶囊上方 8px、右端对齐，显示「积分 98,271」，没有余额时写「暂时读不到」，Esc 关闭；胶囊其余位置仍打开账户菜单。只看了深色。
