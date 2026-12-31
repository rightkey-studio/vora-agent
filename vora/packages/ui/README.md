# Vora 共享控件

应用入口从 [index.jsx](index.jsx) 导入 UIProvider 和所需组件。UIProvider 为整个窗口提供 Tooltip 和 Toast。调用 useToast() 返回的函数即可通知当前窗口。菜单及对话框通过 Radix Portal 挂到当前文档，继承根节点的主题、字体与动效。

| 组件 | 使用约定 |
| --- | --- |
| Button、Input、Textarea | 接受 DOM 属性和 ref。Button 的 busy 状态保留焦点 |
| Select | 传入 value、onValueChange、options 和 aria-label。每项包含 value、label 和可选 disabled；分组写成 `{ label, options }` |
| Menu、Tooltip | 触发控件需要转发 ref。Menu 的 items 支持 id、label、badge（标签后的小标）、note（标签后的弱化说明）、icon、checked、disabled、onSelect、separator、heading（组名）和 items（子菜单）；ContextMenu 用同一套条目，`onOpenChange` 报告菜单是否开着。提示气泡由 [tip.mjs](tip.mjs) 绘制，不占用 Radix 的浮层栈，Esc 会穿过它关闭下面的面板；触发控件自己的菜单或面板开着时不显示。有可见文字的控件不加提示，单行文字用 ClippedText，被省略号截断时才显示全文。标签旁的说明用 HelpTip，label 写「X 的说明」 |
| Dialog | 接受 open、onOpenChange、title、description、trigger、children 和 footer。可选的 headerAction 在标题与关闭按钮之间显示操作。点遮罩、关闭按钮和 Esc 都调用 onOpenChange(false)。`dirty` 表示填过还没提交，这三种会先问是否放弃。`dismissible={false}` 去掉关闭按钮并忽略遮罩和 Esc，用于必须完成的步骤 |
| ScrollArea | ref 指向可滚动的视口。外层必须有可用高度 |
| Segmented | 接受 options（`{ value, label }`）、value、onValueChange 和 label。`radiogroup` 语义，方向键与 WASD 移动并选中，选中块在选项之间滑动（DESIGN §6.4） |
| Composer | onChange 接收输入文字。leading 放置附件操作，attachments 放置已添加的附件（画在框内、文字上方），children 放置模型与权限。sendId 为 stop 时显示停止图标。可选 mainAction 用于伙伴空白输入框的通话按钮。放在里面的语音按钮用 `useHearing()` 把识别中的字灰色显示在光标处，这期间输入框只读、不能发送，onChange 不会收到这些字 |
| [Player](player.jsx) | 视频和音频的播放条，不出现系统自带的控件。`sound` 只显示播放条。开始播放时会暂停窗口里正在响的另一个；自己创建声音的地方在开始时调用 [sole.mjs](sole.mjs) 的 `sole(element)`，遵守同一条规则。`hoverPlay` 让按钮里的视频在悬停时静音播放 |
| [Viewer](viewer.jsx) | 全屏查看图片和视频，画布与对话共用。点击外部或按 Esc 关闭，←→ 切换 |
| [SignalOrb](orb.jsx) | 会动的云雾球，表示某个伙伴在做什么：state 为 idle、listening、thinking、speaking。传 onClick 时是按钮，children 叠在球上面（如头像），highlight 可以用 `lightOf(color)` 配出来。看不见时不绘制，减少动态效果时静止。由 React Bits 改写，条款见 [ReactBits-LICENSE.md](ReactBits-LICENSE.md) |
| WorkingLamp | 正在进行的九格点阵，直接排在文字后面或行尾；旁边没有文字说明时用 `label` 告诉读屏。`--lamp-dot` 与 `--lamp-gap` 调大小（DESIGN §8.2） |
| Message、ToolCard | 传入 role 或 title。业务组件负责生成正文与工具内容 |

单行横滚的一排内容用 [side-scroll.mjs](side-scroll.mjs)：`attachSideScroll(node)` 让滚轮带动横滚，并在 `data-fade` 写明哪一端还有内容（`start`、`end`），样式据此淡出。[motion.mjs](motion.mjs) 的 `still()` 说明当前是否要求减少动态效果。

## 设置表单

设置页一律用 [settings.jsx](settings.jsx) 的部件，规则见 [DESIGN §6.7](../../DESIGN.md#67-设置页)。

| 部件 | 使用约定 |
| --- | --- |
| SettingGroup | title、hint、help 和标题行右侧的 action。没有外框 |
| SettingRow | label、hint、help、error，右侧放一个控件。help 传文字是「?」提示，传 Guide 是带动画的引导卡。reset 传函数时，控件左侧出现撤销按钮，没改过就不传 |
| Switch | label、checked、onChange。未开放的功能同时传 disabled 和 reason，悬停显示原因 |
| NumberField、TextField | 离开字段或按回车才调用 onCommit，TextField 随页面关闭时也会存。TextField 自带一行，validate 返回错误文字时保留草稿 |
| 保存反馈 | 放在 SettingRow、SettingItem、SettingGroup 里的 Switch、Select、Segmented、Slider，处理函数返回 Promise 或 `true` 就会在名称后显示「已保存」；拒绝、`false`、`null` 显示「没有保存 重试」；什么都不返回就不显示，用于整张提交的表单 |
| [SavedText、useSavedText](saving.jsx) | 自己保存的文字，传 `rows` 时带「保存」按钮和 ⌘S。`useSaveMark` 给自己排版的地方用，`Followed` 给不是共用控件的地方用 |
| Slider | value、min、max、step、unit，右侧显示当前值 |
| [Loader](loader.jsx) | 读页面、面板和不定长列表时的 Vora 图形标，放在纵向 flex 容器里居中，`label` 给读屏 |
| SettingItem | 同类对象的一行：mark、name、sub、status（`[文字, ok｜off｜warn｜error]`）、action。`lead` 是放在 mark 位置、能点的控件。传 children 才能展开 |
| [Guide](guide.jsx) | 「?」悬停出的引导卡：title、text、steps（每步的说明），children 是 `state => 画面` |
| SettingNotice | 改设置前要先知道的一两句话。放在页面最前面，滚动时固定在顶部 |
| SettingAlert | 整块内容读取或保存失败时使用，可带一个操作 |

## 旧版视觉依据

控件用 Radix 封装，菜单的指针和键盘悬停共用一套逻辑。[menu-highlight.mjs](menu-highlight.mjs)将时间参数改为 Vora 变量，并响应窗口的减少动效设置。保留[来源声明](../../NOTICE)和 [Apache 2.0 许可](../../independent/Apache-2.0.txt)。

依据原版新对话、伙伴页、伴随面板、更多菜单和内容解析截图检查布局。工具栏高 52px，按钮直径 36px，边距 8px。输入框沿用原版的 56vh 展开高度和 560px 上限。通话入口由业务层按现有开放状态决定。Tooltip 悬停 150ms 显示。

输入框聚焦时保留原有边界和阴影。会话输入区的外框由共享控件统一绘制，见 [U-034](../../DESIGN.md#62-输入)。画布节点和本地 AI 创作的输入框用 `.vora-composer-surface` 复用会话底色和薄档滤镜。玻璃画在 `::after` 上，使框内的悬停预览可以独立模糊背景。画布节点的输入框在有壁纸时改用厚档，见 [DESIGN §5.1](../../DESIGN.md#51-三档玻璃)。

从仓库根目录执行 `node --test vora/packages/ui/*.test.mjs`。组件测试检查输入法、换行、发送、焦点和下拉触发器。鼠标、窗口缩放、浮层位置和截图对照需要实机验收。

Composer 接受可选的 InputComponent 和 chatId。任务页用这两个参数挂载原版 SuggestingInput，保留命令、技能和引用选择。输入法组合期间的 Enter 和 Shift+Enter 均保留在编辑器中。
