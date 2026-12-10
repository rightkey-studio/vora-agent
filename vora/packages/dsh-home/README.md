# 家庭控制

独立 Host 插件，内置 [mihome-manage 技能](skills/mihome-manage/SKILL.md)，从原 Main 完成米家设备发现、同步、登记、验证和维护。DSH Call 沿现有异步任务链提交语音请求，结果和追问保留在同一个 Main。适配不足时由 Assistant 的 [dsh-plugin-maintain](../assistant/skills/dsh-plugin-maintain/SKILL.md) 驱动隔离开发、自动启用及恢复。

## 环境恢复与首次安装

日常请求直接调用对应设备工具。发送设备指令前先检查 HA 的 HTTP 服务和访问授权；macOS 上默认地址不可达时，查找唯一名为 `Home Assistant` / `HAOS` 的 UTM 虚拟机，停止或挂起时启动一次。工具异步、可取消地等待最多两分钟，成功后继续原请求并核验灯具结果。此时该主会话工具仍在等待，Host 事件循环和已有语音通道继续运行；没有另建会话或无人管理的后台任务。取消或卸载停止等待，不会在之后补发控灯，也不会强行关闭已经启动的虚拟机。

`home_setup` 提供 `status`、`start`、`guide` 及固定的安装/授权入口。对 Vora 说“检查家庭控制环境”“恢复家庭控制”或“指导安装家庭控制”。`status` 可在没有令牌、没有灯具映射时运行；它只做检查，UTM 命令可能唤起 UTM 应用，但不会启动虚拟机。完整首次流程见 [macOS 安装与恢复 SOP](SETUP.md)。

默认只为 `homeassistant.local` 自动识别本机虚拟机。使用自定义局域网地址时，必须在设置中填写 `localVmId`；公网地址不启动本机 UTM。多个匹配候选时需选择 UUID，不能猜测。`autoStart=false` 关闭隐式启动，明确的 `home_setup start` 仍可启动。

HA 授权失效、Xiaomi Home 未加载、灯具离线和虚拟机停止分别诊断。工具只打开授权入口，不伪造登录或替用户绕过扫码、系统许可；已保存的有效授权直接复用。运行中的虚拟机不强制重启，写请求已经发出后的未知结果也不会进入自动恢复重发流程。

环境回归运行 `node scripts/check-home-environment.mjs`，覆盖目标选择、授权和网络错误分类、取消、卸载、地址变更、一次启动及恢复后继续原控灯请求；灯具行为回归运行 `node scripts/check-home.mjs`。实机验证必须通过当前 DSH Host 和原主会话，不能用独立 Node 进程的权限结果代替。

## 配置

安装后在「设置 → 插件 → Vora 插件 → 家庭控制」保存 Home Assistant 地址和长期访问令牌。令牌直接填设置，不经聊天或模型；Hub 仅显示保存状态。设备由 home_manage_devices 维护带版本目录，按类别保存默认目标；首次写入会迁移旧灯具和空调映射，保留名称、别名、默认客厅及凭据。配置通过 Hub 公共服务原子合并并核对版本，不覆盖其他插件设置。

| 工具 | 用途 |
| --- | --- |
| home_devices | 实时发现候选、已登记设备、房间和实体能力 |
| home_manage_devices | 同步、登记、改名、默认目标、维护进度；diagnose 诊断状态链路，recover 有界重载目标所属小米集成 |
| home_control_device | 仅按登记实体及声明能力控制；传感器只读 |
| home_setup | 环境检测、恢复及安装/授权入口 |

灯光、空调的四个原工具保留兼容。净化器使用实际 fan 能力；加热器只展示实际 climate 模式、温度与档位，离线或未声明的能力不会按商品名补齐。附属 switch、number、select 仅按实际实体、选项、范围和步长执行。窗帘按 cover 域识别为 curtain 类，主控制取 cover 实体而不是电机反向配置开关，只支持打开/关闭（`state: "open" / "closed"`）；开合度与停止位不作为可控能力，保留在 `capabilityGaps` 中。开合是异步行程，只有回读落在目标稳定态才返回 `confirmed`，`opening` / `closing` 期间不宣称完成。

`home_devices` 默认 `detail=summary`，每页 20 台、最多 50 台，用 `offset/nextOffset` 翻页。日常查询只返回主状态、真实能力、附属功能名称和归并的缺口提示。接入、适配和排障必须指定唯一 `device` 并用 `detail=full` 获取完整绑定与实体证据。版本和默认目标在两种模式都保留；控制回执保留请求相关的前后状态及确认结果。界面与模型上下文的完整口径见[上下文治理](../../docs/Knowledge/architecture/context-governance.md)。

## 状态诊断与恢复

设备查询保留 HA 原始状态和报告时间。`available=false` 不证明实物离线；米家/小爱可控而 HA 不可用时，调用 `home_manage_devices(action=diagnose, device=唯一设备)`，按回执继续。诊断通过注册表核对目标所属集成，读取固定分类的脱敏日志；不读取小米私有缓存或向模型暴露凭据。

`recover` 重新诊断后只重载目标所属 Xiaomi Home 一次，持久记录阻止未确认重放，恢复后仍有 10 分钟冷却。连续两次回读同一目标可用才报告恢复；不操作加热器电源。诊断、维护转接与真实证据边界见 [状态诊断与恢复](skills/mihome-manage/references/diagnostics.md)。

## 通用灯光控制

所有灯具使用 HA 标准 `light.turn_on` / `light.turn_off`，协议差异由 HA 的设备集成处理。插件每次从实际实体读取能力，无需按灯具型号编写适配代码。已有 HA 凭据继续有效，无需音箱文字指令实体或重新授权。

| 表达 | `home_set_light` 参数 |
| --- | --- |
| 开灯 / 关灯 / 切换开关 | `state: "on" / "off" / "toggle"` |
| 亮度调到 30% | `brightnessPercent: 30` |
| 最暗 / 最亮 | `brightnessPercent: "min" / "max"`，对应 1% / 100% |
| 亮一点 / 暗一点 | `brightnessStepPercent: 10 / -10`，自动限制在 1–100% |
| 最黄、最暖 / 最冷白 | `colorTempKelvin: "warmest" / "coolest"`，读取设备上下界 |
| 暖一点 / 冷一点 | `colorTempStepKelvin: -200 / 200`，自动限制在设备范围内 |
| 调到 4000K | `colorTempKelvin: 4000` |
| 彩色灯调红 | `rgbColor: [255, 0, 0]`，仅限声明支持彩色的灯 |
| 温馨模式 | `effect: "温馨模式"`，必须来自设备当前模式列表 |
| 两秒渐变 | `transitionSeconds: 2`，随控制参数传入，仅限声明支持渐变的灯 |

- 未指定灯名时使用默认灯；指定名称时只匹配已配置名称、别名或实体，不模糊猜测。
- 可同时设置亮度和色温，或亮度和 RGB。RGB 与白光色温互斥；预设模式会改变自身参数，因此先选模式再单独调亮度或颜色。这里的模式是灯具 `effect`，不代表 HA 全屋 `scene` 实体。
- 调整参数会开灯，0% 表示关灯。相对亮度要求灯已开启且亮度已知；相对色温要求当前处于白光色温模式，避免使用失效的旧值。
- 色温按 Kelvin 表达，数值低为暖、高为冷。状态内可能包含白光推算出的 RGB，是否支持彩色必须看 `supported_color_modes`。
- “最暗”是工具最低整数百分比档 1%，不声称发现了所有硬件的物理最低亮度；不同集成可能量化取整，回复使用实际回读值。

## 空调与空调伴侣

空调与加热器分别使用 air_conditioner / heater 分类默认目标，避免接入加热器改变默认客厅空调。旧 airConditioners 和 defaultAirConditioner 映射自动迁移；后续新增设备遵循内置技能中的同步与身份流程。

| 表达 | `home_set_air_conditioner` 参数 |
| --- | --- |
| 打开空调 / 关闭卧室空调 | `{state:"on"}` / `{device:"卧室",state:"off"}` |
| 制冷 / 制热 / 自动 / 除湿 / 送风 | `hvacMode: "cool" / "heat" / "auto" / "dry" / "fan_only"` |
| 设为 26 度 / 升高一度 / 降低一度 | `temperature: 26` / `temperatureStep: 1 / -1` |
| 风速自动 / 低 / 中 / 高 | `fanMode` 使用查询返回的选项原名 |
| 开启上下扫风 / 停止扫风 | `swingMode: "vertical" / "off"`，须在当前能力列表中 |
| 客厅制冷 26 度、高风、上下扫风 | `{device:"客厅",hvacMode:"cool",temperature:26,fanMode:"高",swingMode:"vertical"}` |

`home_air_conditioners({})` 返回全部已配置空调与默认目标；传入 `device` 只查指定房间。回报包括启停、运行模式、设定温度、室温、风速、扫风及实时能力。温度数值使用 HA 系统单位，由 `/api/config` 读取；范围来自实体能力。相对调温需要已开启且设定值已知，并限制在设备范围内。当前两台小米伴侣回报 16–30°C、1°C 步长，四档风速和上下扫风；没有上报室温，不能编造室温值或水平扫风能力。

控制前校验全部参数，再按模式（或开启）、温度、风速、扫风顺序调用标准 `climate` 服务。调整运行参数会开启空调，关闭必须单独请求。小米集成的调温服务不能代替独立的模式服务；每一步都回读此前要求的全部参数，连续两次匹配才继续。任何一步失败、取消或未确认都会停止后续动作，返回 `unconfirmed`，不自动重发或回滚。若查询时已达到全部目标则返回 `unchanged`。

空调开关使用 `climate.turn_on` / `turn_off`，不使用插座断电替代。HA 的 `hvac_mode` 是实体状态，`cool` / `heat` 等运行模式表示开启；`hvac_action=idle` 不是关闭。伴侣回报可能延迟或分批更新，不能由一次启停推断未指定的属性保持不变。HA 集成回报不能独立证明空调收到红外或压缩机已经运行；实机验收后恢复原设置，避免反复启停。

空调回归运行 `node scripts/check-home-climate.mjs`，覆盖房间与默认目标、仅空调配置、全部模式与参数组合、范围和单位、累积稳定回读、部分失败、瞬时匹配后回退、共享写入锁、取消及恢复。实际设备与主会话证据见项目知识库 KB-069。

## 执行与验证

Host 向配置的 HA 来源发送 `POST /api/services/light/turn_on` 或 `turn_off`，只操作配置中的灯具。离线或状态未知时拒绝发送；只有全部目标参数已经满足才返回 `unchanged`。发送后轮询 `GET /api/states/<entity_id>`，核验开关及每个指定参数，全部匹配才返回 `confirmed`。回读允许亮度 2/255、色温 50K 和颜色转换的小幅取整误差。

请求失败、取消或未收到全部目标参数时返回 `unconfirmed`，不自动重发、不宣称完成。灯具和空调在每个插件实例中共享同一个写操作锁。禁用插件注销工具并取消在途请求，但无法撤回已经到达设备的指令。核验依据是 HA 状态反馈，不是额外物理传感器。

HA 与 DSH Host 均需运行。链路为 Vora → DSH 工具 → HA → 设备集成；集成自行选择设备网络路径，不依赖电脑与音箱的蓝牙音频配对，也不接入音箱麦克风。

`node scripts/check-home.mjs` 覆盖标准灯光服务、动态能力、参数组合与极值、相对调整、部分回报、非法输入、凭据保护、取消、失败恢复及生命周期。已在米家显示器挂灯2上实测亮度、2700–6500K 色温、相对调整和模式写入并回读，测试后恢复原设置。重启 DSH 后，主会话自然语言“最黄 + 20%”已触发真实工具调用并确认 2700K、20%。旧长对话中的能力判断可能过期，升级后先用 `home_lights` 刷新。彩色和渐变由 HTTP 测试灯覆盖，当前挂灯未声明这些能力；新增参数的实际麦克风语音输入尚未单独验收。

官方契约：[ClimateEntity 能力](https://developers.home-assistant.io/docs/core/entity/climate/)、[HA REST API](https://developers.home-assistant.io/docs/api/rest/)、[LightEntity 能力](https://developers.home-assistant.io/docs/core/entity/light/)、[灯光动作](https://www.home-assistant.io/actions/light.turn_on/)。
