# 插件协作约定（声明式，无共享代码）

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

导航注册、Hub 配置发现、工具可见性和执行授权是不同契约。`assistantApps`、`assistantMain`、`dshCallVisual` 与 `dsh.meta` 都是本项目扩展，不作为 DSH 核心官方 API。控制工具可面向其他获授权的 DSH 会话；产品层不因此默认对所有会话开放，当前工作台仍检查 Assistant 身份与执行轮次。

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

## 新增一个插件的步骤

1. `packages/dsh-<用途>/` 下建包（package.json + cordis.patch.yml + dsh/index.js + dsh/client.js）。
2. package.json 声明 `dsh.bundle.patch`、`dsh.client`、`dsh.meta`。
3. `dsh plugin --profile web add ./packages/<id>` 独立安装。
4. hub 管理页零改动自动出现（列表 + 配置卡）。
