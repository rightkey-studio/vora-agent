# Vora 主题（packages/dsh-theme）

dsh-theme 属于 DSH 平台底座扩展，是 Vora 外观的唯一运行入口：把官方界面换成 Vora 的颜色，发布插件读取的 `--vora-*` 契约，并把从未选过外观的用户默认设为暗色。停用插件即撤销全部覆盖，恢复官方视觉。规则与取值以 [DESIGN.md](../../DESIGN.md) §0、§2、§5、§11 为准，本文只记录实现。

主题的设置只有壁纸（DESIGN.md §5.5）：在 Hub 的主题卡片里选内置壁纸或上传自己的，调背景不透明度与模糊。自选强调色和 EVA 风格的旧预设（`nerv`、`abyss` 等）已退役，旧配置里的 `accent` 不再读取。

## 官方界面换色

官方别名经两组与模式无关的静态色阶取值，各模式取不同的级。Client 以 `ctx.theme.overrideTokens('@dsh-plugins/dsh-theme', …)` 分三层覆盖（`dsh/palette.js`、`themeTokens()`）：

1. **色阶**：`neutral-bluish-*`、`neutral-*` 改为 Radix gray，按官方各级明度取最近的一级，暗色背景几级放在 Vora 的 canvas、surface、control、overlay 上；`blue-*`、`deepseek-*` 改为 mist 雾蓝，浅的几级取亮色阶，深的几级取暗色阶。两组都保持由浅到深单调。
2. **角色别名**：背景层、三级文字、主按钮、强调、错误与链接直接钉到 Vora 角色值。仅靠色阶会差一层，例如官方暗色正文取 `#FCFCFC`，Vora 的 ink 是 `#EEEEEE`。
3. **写死值的别名**：绕过色阶、写死蓝灰值的别名（悬停与按下底、菜单表面、思考渐变、工具栏等）改为 Vora 的中性值。

发送按钮的图标是写死的白色，它的底色在两种模式下都取亮色 accent `#4B6581`（6.04:1）。圆角刻度用 Vora 的（DESIGN.md §4）：`CONTRACT_CSS` 在 body 上把官方 `--dsw-radius-xl`、`--dsw-radius-panel` 指到卡片的 16px，并把补丁新增的 `--dsw-radius-input`、`--dsw-radius-composer` 指到 10px 与 20px；xs、sm、md、lg 本来就相同。超椭圆形状仍是官方的。字体见「字体」。

## 外壳

窗口是一整块外壳色（DESIGN.md §7.1）：`--dsw-alias-bg-base` 与侧栏底色 `--dsw-specific-sidebar-fill` 在两种模式下都取 `shell`，窗口框、侧栏和顶部那条带因此同色，macOS 的窗口毛玻璃、侧栏渐变和侧栏与主区之间的细线都盖掉。主区的内容装在一块内嵌面板里：`dsh/shell.js` 的 `SHELL_CSS` 给主区右、下各留 8px（侧栏收起或抽屉时左边也留），面板是 `stage` 底、16px 圆角、一圈 `edge-inner`，并在面板上把 `--dsw-alias-bg-base` 重新声明为 `stage`，面板里官方「画页面底」的代码（会话根、列表淡出）就画成面板色。

- **会话**：官方会话头那一行就是顶带，透明、去掉下边线。官方的视图页签本来是标题下面单独一行，主题把标题行设成 `display: contents`，让标题、页签、右侧工具和角落按钮排进会话头的同一行网格。官方在有「视图动作」时只显示 `floor((页签行宽 - 48) / 120)` 个视图，所以页签那一列至少 288px，标题太长时省略的是标题；收起侧栏时，原来加在标题行上、给窗口按钮让位的内边距改加在标题上。内容区 `[data-conversation-content]` 是面板。输入框座位取面板色，聊天记录到座位上沿就结束，不加渐隐（U-121）。
- **顶带**：面板上方 50px（`STAGE_BAND`，可拖动窗口），内容在窗口按钮的中线上居中；官方会话头取同一高度、去掉上内边距。
- **其他面板**：`[data-global-panel]` 里的面板上方留出顶带。自己画顶带和面板的页面声明 `data-vora-stage-frame`，外壳不再套一层（伙伴与产品页，顶带上写伙伴或产品名）。
- **会话输入框**：`[data-composer-card]` 是立在面板上的薄档玻璃，20px 圆角（`--vora-radius-composer`）、一圈均匀的 `edge-float`。玻璃和细线画在 `::before` 上：模型、档位菜单从卡片里弹出，卡片本身带 `backdrop-filter` 会让菜单的模糊止于卡片边。
- 所有选择器都锚在槽位出口和官方渲染的 `data-*` 属性上，不用哈希类名（KB-151）；每条覆盖比它要盖的官方规则多一级，与加载顺序无关。`STAGE_SELECTORS` 导出给检查用。

## 壁纸

- **存储**：配置在共享配置文件的 `theme` 段（`wallpaper`、`wallpaperVisibility`、`wallpaperBlur`），由 Hub 按 `package.json` 的 `configSchema` 写入，主题只读。`wallpaper` 是 `none`、`preset:<id>` 或 `custom:<id>`；内置壁纸是 Vora Agent 形象的 9 张主视觉，列表在 `appearance.js` 的 `PRESETS`，原图和 360px 缩略图在 `assets/wallpapers/`（`<id>.webp`、`<id>.thumb.webp`），「透明立绘」保留透明通道，人物四周透出外壳色。`dsh/appearance.js` 的 `resolveAppearance` 逐字段回退，选中的文件不在了就当作 `none`。上传的图片在 `~/.dsh-plugins/theme/wallpapers/`，按内容摘要命名（`dsh/wallpapers.js`），只认文件头是 PNG、JPEG、WebP 的图片，单张不超过 20 MB，最多 24 张。
- **路由**：Host 在 `/dsh-theme` 下提供 `GET /state`、`POST /wallpapers`、`GET /wallpapers/<id>.<ext>`、`DELETE /wallpapers/<id>`，以及内置壁纸的 `GET /presets/<id>.webp` 与 `GET /presets/<id>.thumb.webp`（只认 `PRESETS` 里的 id，缓存一天）。插件路由不经 DSH 的页面令牌，壁纸又是私人图片，所以读写都要求回环 Host 且同源或直接请求（`isTrustedRequest`）。Host 在 `webserver/index-inject` 里把当前外观写进页面（`__VORA_APPEARANCE__`），Client 第一帧就能画出壁纸，不等 `/state`。
- **绘制**（`dsh/wallpaper.js`）：`body` 下一层 `position: fixed; z-index: -1` 的壁纸层，图片模糊一次，`::after` 是 shell 色遮罩。外壳的窗口框和侧栏改为透明；`--vora-stage` 在 `:root:root body` 上重新声明为遮罩一半的 stage 色，面板和面板里重声明的 `--dsw-alias-bg-base` 随之半透明。官方令牌由 `overrideTokens` 写在 `body` 的内联样式里，样式表盖不住，所以壁纸不动 `--dsw-*`，只改窗口框、侧栏的背景和 `--vora-stage`（[KB-272](../Knowledge/development/knowledge-base.md#kb-272壁纸透出外壳不改官方令牌改外壳背景与---vora-stage)）。顶带上的两颗折叠按钮（`[data-sidebar-toggle]`、`[data-sidebar-right-expand]`）各垫一颗 `glass-bar` 圆底、图标改 ink，悬停叠 ink 10%；规则包在不减少透明度、非强制颜色的媒体查询里（DESIGN.md §5.5）。
- **设置面板**：Client 在 `dsh-plugins.panel` 槽位以 `key: 'theme'` 注册，用 Hub 的 `Section`、`Row`、`Range`、`Button` 组成：壁纸宫格（「无」、内置壁纸、已上传的图，宫格用缩略图）、上传与两步确认的删除、背景不透明度（显示 `100 - wallpaperVisibility`）与模糊。拖动时先预览，Hub 保存后读回。

## 契约

`CONTRACT_CSS` 在 `body` 上声明 `--vora-*`：

- 全部颜色角色。
- 三档边线与三档玻璃，玻璃各带 `-filter`。
- 圆角刻度，含会话输入框的 `--vora-radius-composer`（20px）。
- 外壳与面板色 `--vora-shell`、`--vora-stage`，选中底 `--vora-selected`（ink 9%，暗色 10%）。
- 凸起按钮的 `--vora-raised-fill`、`-fill-hover`、`-shadow`、`-shadow-pressed`、`-kbd`（DESIGN.md §2.4）。
- 动效令牌。
- 遮罩。

暗色在 `body[data-ds-dark-theme]` 上覆盖。Windows、不支持 `backdrop-filter`、减少透明度和强制颜色模式下，玻璃一律改为实色、不模糊。

**过渡桥**：尚未迁移的插件还在读 `--sdsh-*`。主题把这些旧名全部指向 `--vora-*`：按钮圆角 12px，主按钮为中性 primary，浮层是厚档玻璃，顶栏是栏档玻璃，页面底是 canvas，卡片是 surface，内嵌区是 control。因此旧插件立即显示 Vora 的颜色。每个插件迁到 `--vora-*` 之后，删掉它独用的桥接项；最后一个插件迁完，删掉整座桥。

跟随光、巡游光与悬停滑块尚未由主题挂载（DESIGN.md §8），在后续回合实现。

## 默认暗色

主题偏好（跟随系统、亮色、暗色）归官方 `ui-theme` 设置段，官方默认是跟随系统。Host 在拿到设置服务时和每次渲染页面时检查一次：

- `ui-theme` 的用户层里没有 `preference` 时，带着读到的 revision 写入 `dark`。
- 已经选过（含「跟随系统」）的用户不改。
- 设置服务不可写或官方段尚未注册时什么都不做，官方段尚未注册时等下次渲染再试。

写入只发生一次，之后切换外观完全由官方设置页负责。

## 品牌位

DESIGN.md §11 规定品牌标志归主题所有。Client 以 `priority: -1` 注册三个单占位槽位：`sidebar.brand.mark`、`sidebar.brand.name` 和 `conversation.hero.brand.mark`。侧栏不放字标：`BRAND_CSS` 把宽栏品牌行连高度一起收起，第一行导航紧跟窗口按钮那一条；侧栏会把 `sidebar.brand.mark` 再渲染一次在窄栏的收起按钮里，那里保留 V 形标志（取自 vora-frontend 的 `vora-symbol.svg`）。品牌名槽位注册空组件。新对话首屏的 `conversation.hero.brand.mark` 是一行：42px 圆形头像加 36px 高的完整字标（`assets/brand/vora-agent-wordmark.svg`，取自 `output/vora-agent-logo` 的 v5 定稿，VORA 改为 `currentColor`，AGENT 标签保持钴蓝和白字）。背书行照定稿的背书版贴在 AGENT 标签上沿、与标签左沿对齐：DeepSeek 鲸鱼（`assets/brand/deepseek-mark.svg`）加「Built on DeepSeek Harness」，用 10px muted 的真实文字绘制，画在 SVG 里只有约 4px 高；鲸鱼随文字同色，不用雾蓝（§2.3）。官方的鱼、首屏标题和「预览版」徽标隐藏。头像是 `assets/brand/vora-agent-avatar.webp`：Vora Agent 形象的头肩，垫在品牌低饱和蓝（`#B4C4DE` 到 `#8CA0C4` 的竖向渐变）上的 192px 方图，和应用图标、默认伙伴头像是同一张。官方首屏整块居中，主题不再把输入框压到底部。首屏输入框按 Cindy 的比例加宽（`shell.js`）：输入框那一列取 `min(100%, 86.5% + 32px, 1112px)`，卡片去掉官方的 712px 上限，首屏标题那一列也去掉上限；面板为滚动条预留的槽在首屏释放，左右边距才相等。只作用于 `data-content-phase="hero"`，进入对话后输入框回到与聊天记录同宽（U-121）。输入框卡片比首屏标题所在的列宽 16px，所以标题行左移 8px 与卡片左沿对齐。2026-12-08 隔离 Desktop 实测：面板 992px 时卡片 856px、两侧 67 / 69px，窗口 1600px 时两侧 115 / 117px，2400px 时卡片停在 1080px；头像与卡片左沿始终对齐。官方品牌包用 priority 0，不用卸载就能被盖住；主题停用后官方品牌自动恢复（[KB-261](../Knowledge/development/knowledge-base.md#kb-261换掉侧栏品牌不用卸官方包用更低的-priority-盖住单占位槽位)）。金属材质做好之前，标志先用纯墨色。

## 字体

DESIGN.md §3 的字体随包放在 `dsh/fonts/`（SIL OFL 1.1，许可证放在旁边），不从网络加载。`dsh/fonts.js` 的 `FONT_CSS`：

- **覆盖默认栈，不覆盖用户的选择**：官方主题把内置字体栈放在 `--dsh-font-family-text-default`、`--dsh-font-family-code-default`，再把用户在「设置 → 外观」里选的字体排在前面。主题只改这两个默认值，官方界面和所有插件一起换字，用户自己选的字体仍然优先。
- **西文与数字**：Google Sans Flex 可变字体，裁到拉丁字母和标点、去掉斜体轴（569 KB）。正文 `font-stretch: 92%`、`"ROND" 0`；h1–h3 为 100%、`"ROND" 40`。
- **中文**落到苹方，Windows 落到微软雅黑，不随包。
- **等宽**：IBM Plex Mono 400 与 700。Plex 的许可保留了字体名（Reserved Font Name），改过的文件不能再叫这个名字，所以按原样随包、不裁剪。
- 2026-12-08 Desktop 0.2.2-rc.5 实测：`body` 计算字体以 Google Sans Flex 开头、`font-stretch` 92%、`"ROND" 0`，`document.fonts` 已加载 Google Sans Flex（字重 1–1000）；Plex 在页面出现等宽文字时才加载。

## 形状

官方 rc.5 在支持时给全部元素写 `corner-shape: superellipse(1.5)`（`--dsw-corner-shape`），这是官方形状，主题不改（DESIGN.md §11，检查断言不得覆盖）。代价是 `border-radius: 9999px` 也画成圆角方块，所以 Vora 的胶囊、圆钮、圆点要显式写 `corner-shape: round`，与官方需要正圆的地方做法相同。

## 启动画面

主题不再提供开机动画。原来的 EVA 风格画面（扫描线、自检日志、同步率、舱门）在 2026-12-07 删除，启动和登录合成 Vora 连接包里的入口舞台，见 [Vora 连接 · 入口舞台](vora.md#入口舞台)。金属标志的合金参数仍归主题：按深浅色发布 `--vora-metal-tint`（钴蓝，亮色深一阶）、`--vora-metal-lift`（暗色 0.5，把最暗的条纹提向钴蓝）和 `--vora-metal-scheme`，取值与 vora-frontend 的 `src/metal/alloys.js` 相同。主题仍订阅 `webserver/index-inject`，只为在页面渲染时补写默认暗色，不再推入任何行。

## 迁移

包由 `dsh-skin` 更名为 `dsh-theme`（`meta.id` 由 `skin` 改为 `theme`）。已安装的 Profile 在 Host 空闲时运行 `node scripts/migrate-super-dsh.mjs <web|desktop>`；Desktop 须先完全退出应用，脚本使用应用内置 CLI（[KB-154](../Knowledge/development/knowledge-base.md)）。

## 验证

- `node scripts/check-theme.mjs` 覆盖：
  - **色板与官方覆盖**：两种模式角色齐全；色阶单调；DESIGN.md §2 的对比度组合；官方覆盖钉到 Vora 值，链接、发送按钮、主按钮和用户气泡的对比度达标；官方圆角令牌映射到 Vora 刻度，没有比外层更深的 well 色。
  - **侧栏与契约**：侧栏只在暗色 macOS 下改实色；契约在亮暗、Windows 下的计算值；实色降级不含玻璃；桥接项只指向已发布的令牌。
  - **外壳与字体**：外壳选择器不含哈希类名，面板色、输入框圆角在 jsdom 里的计算值，侧栏底色等于外壳色；默认字体栈。
  - **Client 与 Host**：Client 只有一个令牌层和 `vora`、`fonts`、`shell`、`brand` 四段样式，并能完整释放；默认暗色的写入、已选择、未注册、不可写与冲突各分支。
- **壁纸与首屏**：外观逐字段回退；遮罩、面板玻璃在两种模式下的取值，减少透明度时撤掉壁纸；窗口框和侧栏在 jsdom 里透明；Client 第一帧按注入的外观画壁纸、注册主题面板，释放后壁纸层移除；Host 路由拒绝非回环与跨源请求、按文件头拒绝 SVG、同图只存一份、删除后回退为 `none`；首屏头像与字标。
- `node scripts/check-style-contract.mjs`：插件读到的 `--vora-*`、`--sdsh-*` 都已发布且带官方回退，插件不声明契约令牌。
- `node scripts/preview-theme.mjs` 在临时 `DSH_HOME` 启动只含 Hub 与主题的 Web Host，用于浏览器查看。
