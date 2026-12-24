# Hub（packages/dsh-hub）

Hub 把 Vora 插件放进 Vora Agent 设置页的对应位置，每处都是同一张卡片：状态、启停与配置。它没有自己的一级导航。

## 设置页

本节是插件装在上游 Desktop 里时的分布；独立客户端的设置页见 [DESIGN §6.7](../../DESIGN.md#67-设置页)。上游 Desktop 的设置导航依次为：通用、外观、个性化、模型供应商、语音通话、插件、更新日志。外观、个性化两页和更新日志页里的渠道行来自上游补丁 `settings-layout`（[UPSTREAM_CHANGES.md](../../UPSTREAM_CHANGES.md)），其余由 Hub 与 dsh-vora 注册：

| 页 | 内容 | 注册方 |
| --- | --- | --- |
| 通用 | Vora 账号（登录、退出、积分）、语言、开发者工具、通知（「暂未开放」占位） | dsh-vora 账号行；Hub 通知行；其余上游 |
| 外观 | 主题模式（与标题同一行的浅色、深色、跟随系统三段选择，上游补丁 `appearance-segments`）、字体（上游 ui-theme）；壁纸与背景。主题始终开启，没有开关 | Hub |
| 个性化 | 个人助理（dsh-assistant 的主任务与伙伴规则）、Agent 预设（上游） | Hub、上游 |
| 模型供应商 | 上游模型页，含 Vora 账号与本地引擎；DeepSeek 登录也在这里，不再有单独的「账号与余额」页 | 上游、dsh-vora |
| 语音通话 | dsh-call 卡片 | Hub（id `voice`，order 12） |
| 插件 | 页签「Vora 插件」（插件应用：layer 为 product；扩展能力：其余）与「DSH 内置」（上游清单） | Hub 页签 id `vora` |
| 更新日志 | 当前版本、更新渠道（上游行，经 `settings.updates.item`）、全部更新日志 | Hub（id `vora-updates`，order 100） |

插件用 `dsh.meta.settingsPlacement` 声明卡片的位置：`plugins`（默认）、`appearance`、`personalization`、`voice`，或 `hidden`（不进设置：dsh-vora 是 Vora 连接本身，不能关；桌面控制暂时雪藏）。放在插件页之外的卡片始终展开，没有折叠箭头，也没有启停开关。各页导航图标由 Hub 以 Hugeicons 统一注册。

Hub 是[系统架构](../Knowledge/architecture/system-architecture.md)中的 DSH 平台底座扩展。`dsh.meta` 是本项目的发现/配置扩展，不是 DSH 核心官方通用 API，也不是产品业务契约或 Agent 工具授权目录。

## 插件列表

插件页按 `dsh.meta.layer` 分成「插件应用」（product）与「扩展能力」两组。Hub 自身作为设置入口，不提供停用自身的开关。

- 列出除 Hub 自身外的 `@dsh-plugins/*` 包（经宿主 `pluginInventory.list()` 发现 + 各包 package.json 的 `dsh.meta`）；管理入口不把自己显示成可管理插件。
- 每张卡片：名称、版本、描述、启用/禁用开关、状态徽标（fiber 运行态）。
- 启停读取官方 `pluginInventory.list()` 的 Loader 状态，写入复用已安装插件市场的 `POST /dsh-market/toggle`（`name` 为包名、`enabled` 为布尔值）。市场统一处理热启停、启动重放与 Profile patch；Hub 不维护第二份开关。市场不可用时明确报错。
- 市场要求刷新客户端时自动刷新页面；无法热应用或持久化失败时显示错误，不伪报成功。扩展页挂载、窗口聚焦和恢复可见时重新读取状态，可见期间每 3 秒同步一次。
- 旧 `plugins.<id>.enabled` 配置不再影响运行；禁用通过 Cordis 生命周期撤销路由、工具及客户端能力，保留业务数据。

## 展开配置

- 已启用且有可见字段或声明了插件面板的插件显示折叠箭头，点击卡片主体后原地展开；禁用插件不可展开。启停开关独立于展开按钮。
- 卡片标题行左侧依次为名称与保存状态；右侧固定为「恢复默认」（仅展开时）、折叠按钮和最右端的启停开关，位置不随修改状态移动。点击名称区域或折叠按钮均可展开；展开后标题行在设置滚动区内吸顶。
- 设置实时生效，没有保存与放弃按钮。开关、下拉、滑块和插件面板的 `setField` 立即保存；文本、数字与多行文本在停顿 600ms 或失焦时保存；secret 只在失焦或回车时保存，输入中途的密钥既不校验也不写入。保存逐个串行，进行中的修改在上一笔完成后接着保存；关闭设置时补存尚未保存的有效修改。每笔只提交用户改过的可见字段，不携带 revision，由宿主合并进当前配置：其他窗口改动的别的字段得以保留，同一字段以最后一次修改为准。每笔保存落地后丢弃此前发出的轮询结果，旧摘要不会把表单回滚。
- 保存中显示「保存中…」，成功后短暂显示「已保存」。修改无法生效（校验未通过、密钥尚未确认、保存失败）时显示「未保存」；失败在标题行下方显示错误与「重试」，同一值不自动重试，修改后或点「重试」再提交。「恢复默认」第一次点击变为「确认恢复默认」，4 秒内再次点击才把可见字段写回 schema 默认值并立即生效。
- 只有可见字段计入修改并被提交；被选择项切换隐藏的字段不会在用户看不到时写入。提交前按宿主同一规则校验整数（字段声明的 `min`/`max` 与 `zeroOrMin`），错误就地提示且该字段不提交，空数字不会保存成 0。
- 带默认文本的规则字段可单独「恢复默认」；与默认文本相同时提交空值，宿主删除覆盖，后续随插件默认更新。
- secret 字段只显示「已保存，留空即不改动 / 未设置」，浏览器永远拿不到明文 key；支持 `-webkit-text-security` 时用文本框掩码，避免对永远为空的字段触发钥匙串保存提示。
- textarea 使用可纵向缩放的多行编辑器；select 使用 Hub 包内 Radix 包装；number 必须声明 `min`/`max`（Hub 不假定范围，宿主拒绝未声明范围的字段，`check-hub` 检查所有包的默认值落在范围内），可声明 `control: range`、step/unit；boolean 使用有名称的 switch。
- 同名 `group` 归入一个默认折叠的 details 分组。`description` 不再铺成小字，而是标签旁的帮助图标，悬停或键盘聚焦时以官方气泡显示（支持换行）；每行只保留标签与控件。Hub 不写任何插件的业务字段名，显示规则全部由 schema 声明：
  - `hidden: true`：字段保留在配置契约中，但不在设置页编辑。
  - `visibleWhen: { key, in | notIn }`：仅按同一 schema 中某个 select 的取值显示或隐藏。
  - `configSchema.contextRulesHidden: true`：上下文规则由插件自己的页面编辑（资讯热点），Hub 不重复展示。
- 视觉层只读取 `--dshp-*` 变量，它们映射到 DSH alias，主题覆盖层因此统一生效。按钮、单行输入与 Select 触发器为胶囊，Select 面板为毛玻璃浮层；Portal 到 body 的面板与帮助气泡同样列在令牌选择器上，否则读不到 `--dshp-*`。数值与降级见 [DESIGN.md](../../DESIGN.md) §4–§6。
- Assistant / Call 通过 `dsh.meta.contextRpc` 提供只读预览和用量；`contextRulesFile` 指向包内默认分类文本，`contextSchemaVersion: 1` 标识[模块声明契约](../Knowledge/standards/context-modules.md)。构建生成带 `contextRule` / `contextSlot` / `contextType` 的设置字段；Hub 读取默认正文并拒绝声明漂移。保存与其他字段相同，按字段合并；编辑覆盖、恢复默认及实际生效的区分见[上下文治理](../Knowledge/architecture/context-governance.md)。

## 插件面板

schema 表单表达不了的设置（唤醒校准与测试、系统权限与会话授权）由插件在自己的卡片内提供面板，而不是另开设置导航：

- 插件在 `dsh.meta.settingsPanel` 声明 `{}`，或 `{ "group": "<schema 分组名>" }` 把面板放进该分组；再以自己的 `meta.id` 注册到卡片所在页的 keyed 子槽：插件页为 `dsh-plugins.panel`，其他位置为 `dsh-plugins.panel.<settingsPlacement>`（一个槽只能由一处声明，每页各有一个）；`hidden` 的插件保留插件页的槽，取消雪藏时只改位置。声明、位置与注册不一致由 `check-hub.mjs` 拒绝；Hub 未加载时注册自然等待，不报错。
- 面板收到 `{ plugin, draft, dirty, save, setField, ui }`：`draft` 为已保存配置叠加尚未落地的修改，`dirty` 表示仍有修改未落地。`setField(key, value)` 立即生效并保存，同一事件内多次调用合并为一笔；`save()` 立即保存仍在输入中的修改，全部落地后 resolve，有字段未通过校验或保存失败时 reject，面板据此只在设置已存储后执行测试等操作。schema 中 `control: "panel"` 的字段只由面板编辑，Hub 不渲染其表单行，但同样计入保存状态与恢复默认。`ui` 是与表单同源的组件：`Row`（标签 + 帮助 | 状态文字 + 操作，与 schema 字段行同一行高、分隔线和边距）、`Section`（小标题 + 帮助 + 右侧操作）、`Help`、`Button`（ghost / primary / quiet / danger，`size: 'sm'`）、`Range`（与 schema 滑块相同）。面板说明一律放进帮助，不铺小字；插件之间仍不 import。
- 当前面板：语音通话页「本地唤醒」分组内为唤醒方式、发音校准与唤醒测试；外观页 Vora 主题卡片内为壁纸；桌面控制（雪藏）卡片内为应用控制系统权限与会话授权。

## 安全

- 配置写路由 `POST /dsh-plugins/hub`：仅回环 Host + 同源（与 dsh 自身 /api 围栏同款），跨站 POST 403。
- 提交按 configSchema 白名单逐字段校验（select 枚举 / 单行与多行字符串长度与 `pattern` / 整数范围），未知字段丢弃。
- 配置文件 `~/.dsh-plugins/config.json` 写前拒符号链接，写后 0600。
- 配置文件损坏时：读返回错误、写拒绝，不覆盖用户数据。
