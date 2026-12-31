# 工程约定

系统职责、产品边界与数据所有权由[系统与产品架构](../architecture/system-architecture.md)定义，本文维护模块、数据、设置、界面和跨平台的工程规则。

## 模块

1. 桌面进程、界面和本地服务分别在 `apps/desktop`、`apps/client`、`apps/host`；业务能力在 `packages/<名字>`，包名 `@vora/<名字>`，都不发布到 npm。
2. 包之间用相对路径 import，从对方的入口文件取，不读对方的内部文件。界面共用 `packages/ui`、`packages/icons`、`packages/design-tokens`。
3. 只有 `packages/runtime-adapter` 和 `apps/host` 可以碰 DSH 的接口；界面和业务包不依赖 `@deepseek-ai/*`，`independent/check-app-boundary.mjs` 检查这一条。
4. 运行时里的 `@vora/host` 是引擎启动用的配置和预设，由 [generate.mjs](../../../independent/profile/generate.mjs) 生成，不放业务代码。
5. 界面到本地服务只走 `packages/client-api` 登记过的操作，每个操作都有参数校验。

## 产品契约与会话范围

模型上下文按[上下文模块开发规范](context-modules.md)声明。普通规则以包内 `prompts/rules.json` 为唯一真源，由构建生成设置字段；稳定 ID、类型、显示分类与注入 slot 分开，禁止重复维护配置字段或按分类名猜测注入位置。新增 slot 必须有发送适配器及边界检查；运行时数据、继承资料和工具契约不可伪装为可编辑文本。

产品拥有自己的业务数据；界面与 Agent 的查询、命令和状态变化遵循同一套业务规则。跨产品需求由伙伴按用户授权分别调用；用户明确点击既有跨产品动作时可通过窄业务接口协作。不得直接读写其他产品的存储，也不默认产品间自动调用。能力描述和按需查询结果分别提供，不全量注入各产品数据。

产品隔离允许稳定引用关系；临时媒体 URL 不作为永久身份。程序调用密钥只在 Host 保存，不进入模型上下文、工具结果或前端明文。工具可见性和执行授权是两件事，分别判断。

## 数据目录

用户数据都在 `~/.vora-agent/data`，位置只由 [packages/data-home](../../../packages/data-home/README.md) 决定，其他包从它取，不自己拼路径，`scripts/check-data-home.mjs` 检查这一条。每个模块只用自己的子目录。检查脚本用 `VORA_DATA_HOME` 指到临时目录，不碰真实数据。

## 配置文件

`~/.vora-agent/data/config.json`（0600）按模块分段：

```jsonc
{
  "example": { "engine": "configured-service", "apiKey": "…", "timeoutMs": 180000 }
}
```

- 每个模块只管理自己的一段。所有密钥字段不下发界面，只返回是否已经设置；空密钥不覆盖旧值。
- 保存带版本号，别处改过时报冲突，不覆盖。写入前拒绝符号链接，用临时文件加改名写入。

## 界面

视觉、交互、玻璃、胶囊组件、主操作按钮与文案规则以 [DESIGN.md](../../../DESIGN.md) 为唯一正本，本文不重复数值。

- 不渲染系统原生 `<select>`，也不手写下拉的键盘、焦点与浮层定位，用 `packages/ui` 的组件。
- 玻璃效果不得改变 DOM 结构、交互语义或焦点顺序，并须提供 DESIGN.md §5 列出的全部降级。
- 验收需并排核对各页面同类控件的位置与默认、悬停、按下、禁用状态；源码存在同名类不等于实际计算样式相同。

## 页面截图验收

改动已有页面的布局或样式时：

1. 用隔离的数据目录，在改动前后各截一次图，窗口大小、主题、缩放和操作状态保持一致。
2. 并排核对布局、字号、图标、控件状态和浮层位置，再按相同的操作核对键盘、焦点和动效。
3. 有意的改动逐项写明原因和对用户的影响，其余差异都当作缺陷修掉。
4. 截图只留在本机的 `output/`，不提交。

## macOS 与 Windows 兼容

Vora Agent 同时发布 macOS 与 Windows，各模块、共用脚本和检查默认两边都要能用。只支持一个平台的功能，在另一个平台上写明原因并停在可用的状态，不能让整个应用起不来。带 KB 编号的规则来自实机问题，诊断过程见对应的[知识库](../development/knowledge-base.md)条目。

**文件与路径**

- 路径用 `node:path` 拼接和解析，不手写分隔符。比较路径前先解析为绝对路径并统一斜杠，Windows 上忽略大小写（KB-314）。
- 一个设置项填多个路径时不能直接按冒号切分，盘符里有冒号；用分号或换行，兼容冒号时要保留盘符（KB-314）。
- 目录改名和删除会因杀毒软件或其他程序短暂占用而报 `EPERM`、`EBUSY`、`EACCES`，Windows 上做次数有限的短重试，仍失败就报错（KB-314）。
- 比较真实路径时两边都用 `realpathSync.native`，它会展开 Windows 的 8.3 短路径，`realpathSync` 不会。删除目录前先关闭其中的数据库和文件。`node:test` 的 `t.after` 按登记顺序执行，删除临时目录可放在文件级 `after` 中（KB-364、KB-421）。
- 跨盘符改名报 `EXDEV`。原子替换的临时文件放在目标所在目录；确实要跨盘移动时，复制成功后再删除原文件（KB-314）。
- 目录链接在 Windows 上用绝对目标的 `junction`，普通软链接需要开发者模式。判断链接是否存在用 `lstat`，才能识别指向已失效的链接（KB-314）。暂存目录改名后，联接的绝对目标也要落在发布目录中（KB-421）。
- Windows 缺少 `O_NOFOLLOW`。读取禁止链接的文件时，先用 `lstat` 检查末级路径，再用 `fstat` 核对打开的文件身份（KB-421）。
- 不用权限位和 `process.getuid` 判断目录是否私有，Windows 依靠用户目录的 ACL；类型和链接检查照做。不对目录执行 `fsync`（KB-310）。
- 对文件内容算哈希或与 Git 对象比对时，先排除换行转换的影响：`git checkout` 加 `-c core.autocrlf=false`，JSON 按解析后的内容计算（KB-314）。

**进程与网络**

- 拼接和拆分 PATH 使用 `node:path` 的 `delimiter`，Windows 上给子进程只保留一个 PATH 键。模拟命令行程序要覆盖平台实际使用的可执行文件或脚本入口（KB-421）。
- `npm`、`codex` 这类 `.cmd` 脚本不能不经 shell 直接启动。优先找到真正的可执行文件；只有参数固定时才用 `shell: true`，用户输入不得进入 shell（KB-284、KB-310）。
- 在 Windows 上选过外部运行时的版本后，检查和启动都用选定的绝对路径。对桌面程序分别测系统环境和开发工具附加 PATH 的环境（KB-400）。
- 经 `cross-spawn` 启动的程序不存在时，Windows 要等外壳退出才报 `ENOENT`，不能只看启动那一步的结果（KB-363）。
- 启动子进程设 `windowsHide: true`，否则会闪出控制台窗口。
- 退出后仍要执行的操作，子进程确认接手后主进程才能退出。Windows 上要实测父进程退出后的效果，不能只看启动结果和退出码（KB-406）。
- 解包固定用 `%SystemRoot%\System32\tar.exe`，PATH 里可能先找到 Git 自带的 tar，它会把盘符当成远程主机（KB-284、KB-314）。
- 下载外部资源要支持环境变量代理和 Windows 系统代理；访问本机回环地址不走代理（KB-314）。
- 打包原生依赖时核验目标平台实际加载的动态库。Windows 的 NSIS 外层校验只覆盖更新元数据和摘要，导出前还要校验 `win-unpacked` 里的程序和依赖（KB-394）。

**窗口外壳**

- 应用图标按目标平台生成，Windows 的白色底板铺满画布，macOS 保留外边距。Windows 更新图标后，检查可执行文件和窗口图标，并在完全退出再启动后分别测量桌面与任务栏的实际显示尺寸（KB-427）。
- 置顶窗口在 Windows 上要检查实际窗口层级和 `WS_EX_TOPMOST` 标志。多个同级浮窗还要验证每次打开时的前后顺序（KB-399）。
- 侧栏、会话头、工作区面板和菜单的 React 代码两个平台共用，改一处即可。平台差异集中在三处：`apps/client/shell.css` 里 `:root[data-mac-desktop]` 与 `:root[data-windows-titlebar]` 两组标题栏布局样式，`apps/desktop/main.mjs` 的窗口选项（macOS 红绿灯与半透明，Windows 无边框标题栏与 `titleBarOverlay`），`apps/desktop/preload.cjs` 给根元素加的平台标记。
- 改动碰到窗口顶部那一行时（加按钮、挪位置、侧栏折叠前后的布局、拖拽区），两组样式都要检查并同步。只改了一边的，交付时说明另一边是否受影响。
- 窗口拖拽只由 `index.html` 里第一个元素 `.window-band` 提供，两个平台共用 `apps/client/window.css`；双击缩放由系统在同一区域完成，不另写代码。压在顶带上的控件在这份样式里声明 `no-drag`，别处一律不写 `app-region`：Electron 只看元素的几何位置和 DOM 顺序，不管层级、裁切和滚动，滚到顶带后面的按钮照样会把它挖空（KB-368）。
- 给顶带加按钮时，放进 `window.css` 列出的顶带容器；放在容器外的，把它加进列表。漏掉时真实鼠标点击会被当成拖窗口吞掉，而无障碍接口的自动点击照样生效、测不出来。

**界面与检查**

- 顶栏避让 Windows 窗口按钮，材质降级由主题负责，见 [DESIGN.md](../../../DESIGN.md) §7.2 与 §5.4（KB-312）。
- 检查脚本隔离用户目录时同时设置 `HOME` 和 `USERPROFILE`（KB-314）。
- 改动涉及路径、链接、子进程、解包、代理或窗口时，要在 Windows 实机验证；条件不具备时，在交付说明里写明「Windows 未验证」，不能用 macOS 的结果代替。

## 用户自己的扩展

用户可以从本地目录安装 DSH 扩展，格式和安装过程见[插件管理](../../../apps/client/plugins/README.md)。扩展在 `package.json` 的 `dsh.meta` 里声明设置，应用据此生成表单，由 [hub.mjs](../../../apps/host/hub.mjs) 校验后写进 `config.json`：

```jsonc
{
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "meta": {
      "id": "example",
      "name": "示例",
      "description": "示例配置。",
      "configSchema": {
        "fields": [
          { "key": "engine", "label": "引擎", "type": "select", "options": [{ "value": "…", "label": "…" }] },
          { "key": "apiKey", "label": "API 密钥", "type": "secret" },
          { "key": "prompt", "label": "提示词", "type": "textarea", "default": "……", "maxLength": 20000, "emptyUsesDefault": true }
        ]
      }
    }
  }
}
```

字段类型有 `select`、`text`、`secret`、`number`、`textarea`、`boolean`。`default` 在没有保存过值时生效；`emptyUsesDefault` 表示清空保存就恢复默认；`text` 可以用 `pattern` 声明正则。
