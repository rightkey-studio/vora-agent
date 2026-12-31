# Vora Agent 外壳与登录：交接文档

写于 2026-12-05，交给新会话接手。本文是一次性交接材料，记录视觉迁移停在哪里、下一阶段要定的事和已经查到的改动入口。结论定下、写进正式文档后，删除本文。

## 1. 现状

产品定位已经改为 Vora Agent（[系统架构 §0](../Knowledge/architecture/system-architecture.md#0-产品定位2026-12-05-已决定)），但界面还是 Super DSH：侧栏顶部是 DeepSeek Harness 的标志，左下角是 DSH 的「设置」，导航分组叫 HiEva，伙伴叫 Eva。

视觉迁移（[系统架构 §7](../Knowledge/architecture/system-architecture.md#7-重构顺序与迁移状态) 第 2 步）按插件分回合做，已经做完 5 个回合，均已提交：

| 回合 | 插件 | 状态 |
| --- | --- | --- |
| ① | `dsh-theme`：Vora 色阶、`--vora-*` 契约、默认暗色、桥接旧 `--sdsh-*` | 完成 |
| ② | `dsh-assistant`：聊天与设置样式、去焦点框、图标线宽 1.5 | 完成。侧栏外壳仍读 8 处桥接的 `--sdsh-*`（外壳玻璃、页面底） |
| ③ | `dsh-hub`：设置页控件；顺带修了数字字段范围的 bug（KB-259） | 完成 |
| ④ | `dsh-workbench` | 完成 |
| ⑤ | `dsh-content` | 完成；未登录抖音，作品卡片、查看器和弹窗只看了代码 |
| ⑥ | `dsh-news`、`dsh-health` | **暂停** |
| ⑦ | `dsh-call` 控件，清理 Eva/SuperDSH 命名 | **暂停**（EVA 启动画面已于 2026-12-07 删除，由入口舞台取代） |

这 5 个回合只换了颜色、边线、圆角、玻璃、选中态和焦点框，组件的结构和尺寸没动（「布局先不改」）。用户看过后的反馈是「整体只是改了配色」。用户 2026-12-05 决定：**视觉迁移先停，下一阶段改布局和登录这套核心**。光效、弹出动效、菜单悬停滑块、Vora 字体都还没做，什么时候做等用户再定。

工作区里另有其他会话留下的未提交改动，主要在 `dsh-workbench` 和 `dsh-assistant`。改这些文件时只做定点修改，不要整段覆盖。

## 2. 下一阶段要定的事

下面每一项先和用户讨论、定下结论，再动代码。产品行为拿不准时先看 Cindy（`~/github/cindy`）怎么做，照做；DSH 做不到、照搬明显更差、或者 Cindy 自己有歧义时，再问用户。

### 2.1 首发官方支持哪些插件

已定（2026-12-06），写进了[系统架构 §1.2](../Knowledge/architecture/system-architecture.md#12-交付档)：

- **首发预装**：Hub、主题、Assistant、Vora 连接、Call、内容运营、资讯、工作台。
- **不预装**：Remote（打磨不够）、健康、家庭、Agent Desktop，以及其他没点名的包。只是不预装，Hub 里照常显示，用户自己装上后正常出现在导航里。

还要和用户确认的：用户本机现在装着健康、Agent Desktop、Remote 和家庭（`~/.dsh/profiles/{web,desktop}/package.json` 的 bundles）。开发期间本机怎么处理要先问，不要擅自卸载。

### 2.2 怎么登录、登录页怎么设计

已经定下的约束见[系统架构 §2.1](../Knowledge/architecture/system-architecture.md#21-账号vora-登录为主)，要点如下：

- 以 Vora 账号为主，可以暂不登录（2026-12-07 改，原定必须登录）。需要账号的插件在访客用到时再请他登录。登录过期回到登录页，本地数据保留。
- 登录方式是：点「登录 Vora」，在系统浏览器里打开 Vora 登录页，登录后回到 Agent。底层是 OAuth 加 PKCE，回调到本机回环地址。Vora Agent 要作为第一方客户端预先登记在 idp，跳过授权同意页。
- 令牌只存在 Host 的私有配置里，不进模型上下文，也不回传给前端。
- DSH 原有的 DeepSeek 登录保留，降为模型算力的一个可选来源（§2.2）。

可以参考的实现：

- **服务端**：`micro-service/services/idp/internal/biz/mcp_oauth.go` 已经实现 MCP 用的 OAuth 2.1。第一方客户端登记和跳过同意页**还不存在**，需要新增；账户、余额、订阅的查询接口也还没设计。
- **Cindy**：桌面登录在 `apps/desktop/src/renderer/contexts/AuthContext.tsx`、`LoginHandoffContext.tsx`，客户端在 `packages/auth-client/`。托管回调的方案见 `docs/desktop-login-hosted-callback.md`。
- **Vora 网页登录页的视觉**：`vora-frontend` 的 DESIGN.md 和它的登录表单。本地开发可以用 `http://127.0.0.1:38080/dev/login`，需要 micro-service 开启 `USER_API_DEV_LOGIN=1`。

用户 2026-12-06 定：登录页的样子照 Cindy 做（用户原话是「照着 3D 做」，按语音转写理解为 Cindy，待用户确认）。登录门槛放在新建的「Vora 连接」包里。**这一阶段只改 Agent 本身，不动 micro-service**：idp 第一方客户端和账户接口以后再做，登录先用模拟的状态把界面和流程做出来。

**进度（2026-12-06）**：`packages/dsh-vora` 已建，做的是模拟登录，没有提交；做法和还没做的见 [Vora 连接](../features/vora.md)。登录页现在是 Vora 标志加一个「登录 Vora」按钮，2026-12-07 已照 Cindy 把启动和登录做成同一个入口舞台（金属标志加一块面板，内容原位切换），删掉了 dsh-theme 的 EVA 开机动画，未提交；用户定了具体登录方案待定，所以登录面板只放和登录方式无关的部分，见 [Vora 连接 · 入口舞台](../features/vora.md#入口舞台)。

**挡住整个界面已在 Web 上验证可行**（[KB-262](../Knowledge/development/knowledge-base.md#kb-262登录门槛用-body-级遮罩加捕获阶段拦截不能写-rootinert)）：两条路要合起来用，`webserver/index-inject` 负责首帧，Client 插件负责接管和退出后重新遮挡；不能写 `#root.inert`。还没验证的有 Desktop 上的效果。官方「内测声明」「添加 API Key」两个引导框已经替换（2026-12-06，用户选照 Cindy 做卡片），见 [Vora 连接](../features/vora.md)。

### 2.3 外壳排版

用户点名要改的三处：

| 改什么 | 现在由谁渲染 | 改动入口（已查到，未实测） |
| --- | --- | --- |
| 侧栏顶部的 DeepSeek Harness 标志 → Vora 标志 | 官方 `@deepseek-ai/dsh-client-ui-brand-official`，只在 `official` 构建档注册 | 官方侧栏开放了 `sidebar.brand.mark` 和 `sidebar.brand.name` 两个槽位。官方 README 写明：自有品牌的部署不组合官方品牌包，而是自己提供一个包占这两个槽位，这是唯一的替换途径，没有配置项 |
| 左下角「设置」→ Vora 登录用户（已改） | 官方 `@deepseek-ai/dsh-client-ui-settings-general` 的 `settings.launcher` | dsh-vora 以 priority -1 占这个座位，换掉 DeepSeek 账户菜单（[KB-266](../Knowledge/development/knowledge-base.md#kb-266侧栏底部账户位是-settingslauncher-单占位换掉它不影响模型页的-deepseek-登录)） |
| 导航里的「常用」插件（已改，见下） | `dsh-assistant` 的 `dsh/ui/app-nav.js` | 各产品插件通过 Cordis 服务 `assistantApps.register({ id, label, order, placement, icon, component })` 注册，例如 `dsh-workbench`、`dsh-content` 的 `dsh/client.source.js` |

官方包的源码在 `~/.dsh/profiles/web/node_modules/@deepseek-ai/` 下（链接到当前 runtime）。**槽位替换已经做进 dsh-theme 和 dsh-vora**（[KB-261](../Knowledge/development/knowledge-base.md#kb-261换掉侧栏品牌不用卸官方包用更低的-priority-盖住单占位槽位)）：用 `priority: -1` 注册就能盖住官方品牌，在任何构建档里都只显示 Vora；用户行放在 `sidebar.footer.action`，显示在设置上方。会话首屏的鱼（`conversation.hero.brand.mark`）也换了（[主题 · 品牌位](../features/theme.md#品牌位)）。首屏标题、「预览版」徽标和浏览器标签页标题仍是官方的。

「常用」导航：**已按方案 B 做完**（2026-12-06 用户从三版草稿里选定，未提交）。产品照 Cindy 做成一级行（2026-12-07 起与「新对话」、官方面板排成同一组），其余收进「更多」，「自定义导航」可勾选和拖动排序；「HiEva」分组改叫「伙伴」，排在产品下面。规则见 [DESIGN §7.1](../../DESIGN.md#71-左侧主导航)，实现与存储见 [Assistant](../features/assistant.md)。没做的：Cindy 给新装插件在「更多」里打的「新」标记；伙伴面板标签、Eva 等内部名称里的 HiEva 仍留到第 ⑦ 回合改。

外壳与统一输入框：**已按定稿做完**（2026-12-08，设计稿 `output/design/shell-composer/`，未提交）。窗口是一块外壳面，会话与页面装在 16px 圆角的内嵌面板里；侧栏不放字标，标志和问候语只在新对话首屏；「新对话」是带真实 `⌘N` 键帽的凸起按钮；选中改为中性 ink 9%，雾蓝只留给开关、复选框、进度、链接和未读点；账户胶囊读真实余额和更新日志；字体随包。新对话首屏是头像加完整字标、与输入框一起居中（2026-12-08 照 Cindy 改），输入框顶部是工作区、Agent 预设、分支的上下文行，分支可切换；伙伴输入框与它同规格。规则见 [DESIGN §6.2、§7](../../DESIGN.md#7-布局)，实现见[主题](../features/theme.md#外壳)和 [Assistant](../features/assistant.md)。没做的：项目对话顶带上的「项目 / 会话标题」面包屑（mock 实例没有模型，进不了进行中的会话，无法验证；会话头也没有放分支的槽位）；「本机」胶囊；右侧文件栏还没装进面板；伙伴头像还是占位图。

## 3. 本机运行与检查

- web 配置里的插件都**链接到仓库源码**（`~/.dsh/profiles/web/package.json` 里写的是 `link:`）。改完跑 `node scripts/build-clients.mjs`，再重启 DSH 就能生效，不用重新安装。
- 跑检查要用 runtime 自带的 Node 26.9.0：

  ```sh
  N=~/.dsh-upgrades/2026-09-23-rc2-main/node-runtime/node-v26.9.0-darwin-arm64/bin; export PATH=$N:$PATH
  export DSH_RUNTIME_ROOT=$(realpath ~/.dsh/profiles/web/node_modules/@deepseek-ai/dsh)
  export DSH_CHECK_NODE=$N/node
  ```

  `DSH_CHECK_NODE` 要单独一行 export。`npm run check` 会停在 `check-queue-recovery`，这是已知的环境问题（KB-230），和代码无关；它后面的 `check:news`、`check:agent-desktop`、`check:call-companion` 要单独跑。
- 浏览器检查用 Claude in Chrome，不用内置浏览器面板。`scripts/preview-partners.mjs` 等预览脚本需要设置 `DSH_RUNTIME_ROOT`；Assistant 的 client factory 要把 `react`、`react-dom`、`react/jsx-runtime` 和 `@deepseek-ai/dsh-client-ui-primitives` 传进去（参考 `scripts/preview-workbench.mjs`）。
- 不要主动提交。提交和收尾流程先问用户，推送单独问。
