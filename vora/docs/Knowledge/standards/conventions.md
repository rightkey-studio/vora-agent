# 插件协作约定（声明式，无共享代码）

本文约束现有 DSH 插件。独立客户端的共享组件只适用于完成[迁移计划 M3](../development/independent-client-migration.md#m3-统一设计系统和独立应用外壳)所列规范与构建检查的 Vora 界面入口。各业务插件继续独立维护私有实现和数据。

系统职责、产品边界与数据所有权由[系统与产品架构](../architecture/system-architecture.md)定义；本文维护独立包、协作通道、界面和配置的工程规则。独立安装不意味着无功能依赖，也不意味着独立 Agent。

## 硬性约束

1. 每个插件单独一个目录 `packages/dsh-<用途>/`，自包含，独立安装（`dsh plugin --profile <name> add <dir>`）。
2. 插件之间**互不 import**，不建共享包。
3. 跨插件协作使用以下明确声明的通道：
   - **`dsh.meta`**（各包 package.json 里的自描述；hub 通过 DSH 自身插件清单 pluginInventory 找到 `@dsh-plugins/*` 包，再读其 package.json）。
   - **约定的配置文件 `~/.dsh-plugins/config.json`**（各包自己实现读写，只共享文件格式；共享配置容器不等于共享业务数据库，各插件仅管理自己的配置段）。
   - **窄 Cordis 服务**：通过 `ctx.provide`/`ctx.inject` 声明运行时契约，消费者随提供方卸载清理。Assistant Host 的 `assistantMain.resolveExisting()` 只解析/恢复已有主会话并返回身份、Agent 和人格资料；Call 无权新建或替换主会话。Assistant Client 的 `assistantApps` 管理应用注册及返回主会话。禁止通过服务暴露私有文件或共享实现模块。
4. 包名统一为 `@dsh-plugins/dsh-<用途>`，目录与 `dsh.meta.name` 使用同一全小写 `dsh-<用途>`。导航采用产品中文名称，设置入口为 Super DSH；`dsh.meta.layer` 使用 platform / foundation / interaction / control / product。已有 `dsh.meta.id` 作为持久配置 key 可保留原值，避免改名造成配置丢失；它不是展示名。
5. Web Client 禁止渲染系统原生 `<select>`，也禁止手写 Select 的键盘、焦点与浮层定位。每个插件自包含基于 Radix UI、Base UI 等成熟无障碍 primitive 的 Select 包装与样式，不从其他业务插件导入；受控值、禁用态、键盘导航、焦点恢复、外部关闭、Portal 定位和 `combobox`/`listbox` 语义是基线能力。`npm run check` 对原生 Select 与手写交互内核执行门禁。

## 产品契约与会话范围

模型上下文按[上下文模块开发规范](context-modules.md)声明。普通规则以包内 `prompts/rules.json` 为唯一真源，由构建生成设置字段；稳定 ID、类型、显示分类与注入 slot 分开，禁止重复维护配置字段或按分类名猜测注入位置。新增 slot 必须有发送适配器及边界检查；运行时数据、继承资料和工具契约不可伪装为可编辑文本。

以能否独立使用为产品划分的主要依据，结合职责与数据归属，不把每个功能机械拆成插件。已确定的目标边界及实际接入进度以[系统架构](../architecture/system-architecture.md#5-产品边界与操作契约)为准。

产品拥有自己的业务数据；界面与 Agent 的查询、命令和状态变化遵循同一套业务规则。跨产品需求由主会话按用户授权分别调用；用户明确点击既有跨产品动作时可通过窄业务服务协作。不得直接读写其他产品存储，也不默认产品间自动调用。能力描述和按需查询结果分别提供，不全量注入各产品数据。

产品隔离允许稳定引用关系；临时媒体 URL 不作为永久身份。平台客户端复用所属平台的数据和生产服务，不因 DSH 界面存在就另建权威素材库。程序调用密钥仅在 DSH Host 保存，不进入模型上下文、工具结果或前端明文；账号登录方式与程序授权能力分别标明现状和计划。

导航注册、Hub 配置发现、工具可见性和执行授权是不同契约。`assistantApps`、`assistantMain`、`dshCallVisual` 与 `dsh.meta` 都是本项目扩展，不作为 DSH 核心官方 API。控制工具可面向其他获授权的 DSH 会话；产品层不因此默认对所有会话开放，当前「任务」仍检查 Assistant 身份与执行轮次。

## 通用界面效果与设计系统

视觉、交互、毛玻璃、胶囊组件、主操作按钮与文案规则以根目录 [DESIGN.md](../../../DESIGN.md) 为唯一正本，本文不重复数值。工程约束：

- 每个插件在自己的包内实现 DESIGN.md 的令牌层与组件样式，不因复用引入跨插件 import 或共享 UI 包。
- 玻璃效果不得改变 DOM 结构、交互语义或焦点顺序，并须提供 DESIGN.md §5 列出的全部降级。
- 验收需并排核对各页面同类控件的位置与默认、悬停、按下、禁用状态；源码存在同名类不等于实际计算样式相同。

## dsh.meta 形状

这是 Hub 的插件发现与配置契约，不是产品业务操作契约；查询、命令和状态规则由责任插件另行提供。

```jsonc
{
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "inject": [], "platform": "web", "immediately": true },
    "meta": {
      "id": "example",                    // 配置文件的 key：<id>.<字段>
      "name": "dsh-example",                // 管理页展示名
      "description": "示例配置契约。",
      "layer": "platform",
      "configSchema": {
        "fields": [
          { "key": "engine", "label": "引擎", "type": "select", "options": [{ "value": "…", "label": "…" }] },
          { "key": "baseUrl", "label": "Base URL", "type": "text" },
          { "key": "apiKey", "label": "API 密钥", "type": "secret" },   // secret：浏览器只知 hasKey，空值不回写
          { "key": "timeoutMs", "label": "超时", "type": "number" },
          { "key": "prompt", "label": "提示词", "type": "textarea", "default": "……", "maxLength": 20000, "emptyUsesDefault": true }
        ]
      }
    }
  }
}
```

常用字段类型：`select` / `text` / `secret` / `number` / `textarea` / `boolean`；具体支持项以 Hub 当前 schema 解析为准，分组与控件说明见 [Hub](../../dsh-plugin/hub.md)。`textarea` 保留换行，可通过 `rows`、`maxLength`、`description` 控制编辑器；`default` 在没有持久值时作为有效值下发，`emptyUsesDefault` 允许清空保存来删除覆盖值并恢复默认。`text` 可声明 `pattern`（正则字符串），Hub 前后端同样校验；`control: "panel"` 的字段由插件面板经 `setField` 编辑，Hub 不渲染表单行，但仍参与保存、放弃与恢复默认。

## 配置文件格式（~/.dsh-plugins/config.json，0600）

```jsonc
{
  "example": { "engine": "configured-service", "baseUrl": "", "apiKey": "…", "timeoutMs": 180000, "prompt": "……" }
}
```

- 启停以 DSH Loader 为准；Hub 复用插件市场的启停接口完成即时生命周期与持久化。不得读取旧 `plugins.<id>.enabled` 作为第二道开关；该配置已废弃。
- `<id>.*` 是该插件的私有配置段；Hub 按 configSchema 白名单校验后写入，**所有 `type: secret` 字段及 `apiKey` 永不下发浏览器**，只返回逐字段的已配置布尔值。空 secret 不回写覆盖；较长的 JSON 凭据可声明 `maxLength`，上限 20000。
- 写路由仅回环 + 同源；文件写前拒符号链接。

## macOS 与 Windows 兼容

Vora Agent 同时发布 macOS 与 Windows，插件、共用脚本和检查默认两边都要能用。只支持一个平台的功能，在另一个平台上写明原因并停在可用的状态，不能让整个插件加载失败。带 KB 编号的规则来自实机问题，诊断过程见对应的[知识库](../development/knowledge-base.md)条目。

**文件与路径**

- 路径用 `node:path` 拼接和解析，不手写分隔符。比较路径前先解析为绝对路径并统一斜杠，Windows 上忽略大小写（KB-314）。
- 一个设置项填多个路径时不能直接按冒号切分，盘符里有冒号；用分号或换行，兼容冒号时要保留盘符（KB-314）。
- 目录改名和删除会因杀毒软件或其他程序短暂占用而报 `EPERM`、`EBUSY`、`EACCES`，Windows 上做次数有限的短重试，仍失败就报错（KB-314）。
- 比较真实路径时两边都用 `realpathSync.native`，它会展开 Windows 的 8.3 短路径，`realpathSync` 不会。删除目录前先关闭其中的数据库和文件（KB-364）。
- 跨盘符改名报 `EXDEV`。原子替换的临时文件放在目标所在目录；确实要跨盘移动时，复制成功后再删除原文件（KB-314）。
- 目录链接在 Windows 上用绝对目标的 `junction`，普通软链接需要开发者模式。判断链接是否存在用 `lstat`，才能识别指向已失效的链接（KB-314）。
- 不用权限位和 `process.getuid` 判断目录是否私有，Windows 依靠用户目录的 ACL；类型和链接检查照做。不对目录执行 `fsync`（KB-310）。
- 对文件内容算哈希或与 Git 对象比对时，先排除换行转换的影响：`git checkout` 加 `-c core.autocrlf=false`，JSON 按解析后的内容计算（KB-314）。

**进程与网络**

- `npm`、`codex` 这类 `.cmd` 脚本不能不经 shell 直接启动。优先找到真正的可执行文件；只有参数固定时才用 `shell: true`，用户输入不得进入 shell（KB-284、KB-310）。
- 经 `cross-spawn` 启动的程序不存在时，Windows 要等外壳退出才报 `ENOENT`，不能只看启动那一步的结果（KB-363）。
- 启动子进程设 `windowsHide: true`，否则会闪出控制台窗口。
- 解包固定用 `%SystemRoot%\System32\tar.exe`，PATH 里可能先找到 Git 自带的 tar，它会把盘符当成远程主机（KB-284、KB-314）。
- 下载外部资源要支持环境变量代理和 Windows 系统代理；访问本机回环地址不走代理（KB-314）。

**窗口外壳**

- 侧栏、会话头、工作区面板和菜单的 React 代码两个平台共用，改一处即可。平台差异集中在三处：`apps/client/shell.css` 里 `:root[data-mac-desktop]` 与 `:root[data-windows-titlebar]` 两组标题栏布局样式，`apps/desktop/main.mjs` 的窗口选项（macOS 红绿灯与半透明，Windows 无边框标题栏与 `titleBarOverlay`），`apps/desktop/preload.cjs` 给根元素加的平台标记。
- 改动碰到窗口顶部那一行时（加按钮、挪位置、侧栏折叠前后的布局、拖拽区），两组样式都要检查并同步。只改了一边的，交付时说明另一边是否受影响。
- 窗口拖拽只由 `index.html` 里第一个元素 `.window-band` 提供，两个平台共用 `apps/client/window.css`；双击缩放由系统在同一区域完成，不另写代码。压在顶带上的控件在这份样式里声明 `no-drag`，别处一律不写 `app-region`：Electron 只看元素的几何位置和 DOM 顺序，不管层级、裁切和滚动，滚到顶带后面的按钮照样会把它挖空（KB-368）。
- 给顶带加按钮时，放进 `window.css` 列出的顶带容器；放在容器外的，把它加进列表。漏掉时真实鼠标点击会被当成拖窗口吞掉，而无障碍接口的自动点击照样生效、测不出来。

**界面与检查**

- 顶栏避让 Windows 窗口按钮，材质降级由主题负责，见 [DESIGN.md](../../../DESIGN.md) §7.2 与 §5.4（KB-312）。
- 检查脚本隔离用户目录时同时设置 `HOME` 和 `USERPROFILE`（KB-314）。
- 改动涉及路径、链接、子进程、解包、代理或窗口时，要在 Windows 实机验证；条件不具备时，在交付说明里写明「Windows 未验证」，不能用 macOS 的结果代替。

## 新增一个插件的步骤

1. `packages/dsh-<用途>/` 下建包（package.json + cordis.patch.yml + dsh/index.js + dsh/client.js）。
2. package.json 声明 `dsh.bundle.patch`、`dsh.client`、`dsh.meta`。
3. `dsh plugin --profile web add ./packages/<id>` 独立安装。
4. hub 管理页零改动自动出现（列表 + 配置卡）。
