# Vora 共享控件

应用入口从 [index.jsx](index.jsx) 导入 UIProvider 和所需组件。UIProvider 为整个窗口提供 Tooltip 和 Toast。调用 useToast() 返回的函数即可通知当前窗口。菜单及对话框通过 Radix Portal 挂到当前文档，继承根节点的主题、字体与动效。

| 组件 | 使用约定 |
| --- | --- |
| Button、Input、Textarea | 接受 DOM 属性和 ref。Button 的 busy 状态保留焦点 |
| Select | 传入 value、onValueChange、options 和 aria-label。每项包含 value、label 和可选 disabled |
| Menu、Tooltip | 触发控件需要转发 ref。Menu 的 items 支持 id、label、icon、disabled、onSelect 和 separator。提示气泡由 [tip.mjs](tip.mjs) 绘制，不占用 Radix 的浮层栈，Esc 会穿过它关闭下面的面板 |
| Dialog | 接受 open、onOpenChange、title、description、trigger、children 和 footer。可选的 headerAction 在标题与关闭按钮之间显示操作。遮罩点击保留编辑内容。`dismissible={false}` 去掉关闭按钮并忽略 Esc，用于必须完成的步骤 |
| ScrollArea | ref 指向可滚动的视口。外层必须有可用高度 |
| Segmented | 接受 options（`{ value, label }`）、value、onValueChange 和 label。`radiogroup` 语义，方向键与 WASD 移动并选中，选中块在选项之间滑动（DESIGN §6.4） |
| Composer | onChange 接收输入文字。leading 放置附件操作，children 放置模型与权限。sendId 为 stop 时显示停止图标。可选 mainAction 用于伙伴空白输入框的通话按钮 |
| Message、ToolCard | 传入 role 或 title。业务组件负责生成正文与工具内容 |

## 旧版视觉依据

沿用 [Assistant 控件](../dsh-assistant/dsh/ui/controls.js)的 Radix 封装方式、[聊天样式](../dsh-assistant/dsh/ui/chat-styles.js)的输入框、消息尺寸与圆角。菜单沿用 Assistant 的指针和键盘悬停逻辑。[menu-highlight.mjs](menu-highlight.mjs)将时间参数改为 Vora 变量，并响应窗口的减少动效设置。保留[来源声明](../../NOTICE)和 [Apache 2.0 许可](../../independent/Apache-2.0.txt)。

依据原版新对话、伙伴页、伴随面板、更多菜单和内容解析截图检查布局。工具栏高 52px，按钮直径 36px，边距 8px。输入框沿用原版的 56vh 展开高度和 560px 上限。通话入口由业务层按现有开放状态决定。Tooltip 沿用原版 400ms 延迟。

输入框聚焦时保留原有边界和阴影。会话输入区的外框由共享控件统一绘制，见 [U-034](../../DESIGN.md#62-输入)。

从仓库根目录执行 `node --test vora/packages/ui/index.test.mjs`。组件测试检查输入法、换行、发送、焦点和下拉触发器。鼠标、窗口缩放、浮层位置和截图对照需要实机验收。

Composer 接受可选的 InputComponent 和 chatId。任务页用这两个参数挂载原版 SuggestingInput，保留命令、技能和引用选择。输入法组合期间的 Enter 和 Shift+Enter 均保留在编辑器中。
