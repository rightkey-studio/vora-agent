# HA 状态诊断与恢复

## 证据边界

`home_manage_devices(action=diagnose, device=唯一设备)` 读取实际配置来源地址、注册表绑定、实体原始状态/时间戳、所属 Xiaomi Home 集成状态与固定分类的脱敏日志。访问令牌只在 Host 使用，模型不读取配置、不另写 HTTP 脚本、不猜 8123 端口。只读诊断不启动 UTM。

- `unavailable` 是 HA 当前不可用，`unknown` 是 HA 状态未知；都不能证明设备断电、断网或小米账号失效。
- `healthy` 只表示本次 HA 主实体状态可用。`continuousRefresh=not_verified` 表示尚未证明持续刷新，时间戳新或相同都不能替代连续变化验证。状态长时间不变可能是稳定值；`last_updated` 很旧不能单独证明缓存失效。
- 查询 HA 状态不是向小米云强制刷新。手机/小爱可控与 HA 不可用构成链路差异证据，不能再回复“设备本身离线”。
- button 实体的 state 是最近动作时间；unknown 表示无最近动作记录，不能当成按钮不可用或全机离线。按 entitySummary 分别报告主状态、明确 unavailable、未知设备状态和未知动作历史，不把主实体健康说成所有实体全部 available。
- 日志为集成级历史证据，可能涉及其他设备。不要将历史断线说成当前断线；未同时取样的缓存与实体不能声称实时矛盾。
- 按工具给出的状态处理：绑定变化先查完整实体；禁用状态不擅自启用；授权失败检查现有授权；协议/适配缺陷加载 `dsh-plugin-maintain`。

## 有界恢复

诊断允许恢复时，直接调用 `home_manage_devices(action=recover, device=同一设备)`。Host 重新诊断，只重载该目标经过注册表核验的 Xiaomi Home 集成；同一集成的设备可能短暂不可用。原 HA 配置、账号、家庭筛选和设备目录不变，不操作设备电源，不重启 HA/UTM。

恢复记录在提交前持久化。同一故障未观察到恢复前不再次重载；已恢复后仍有 10 分钟冷却。进程重启和取消不绕过记录。回读同一集成和目标连续两次可用才返回 `recovered`；健康目标返回 `unchanged`。重载 HTTP 回应不是设备恢复证据。

`unconfirmed` 只调用 diagnose 观察；若持续异常，加载维护技能并提供诊断证据，不能循环重载或开关设备“试试”。若只请求排障，恢复状态后结束；若用户原本请求控制，只有原控制回执明确 `commandSent=false` 且意图仍适用，才在恢复后重新读取能力并执行原请求。任何已发送或未确认的设备指令均不重放。加热器接入/排障始终只读实物状态。

## 已验证契约

Xiaomi Home v0.4.7 的 MIoT 实体不轮询；云连接恢复会查询云端设备列表并重新订阅状态。单纯查询 HA 不能修复漏更新；重载集成可重建这条链路。此机制不证明每次故障都是断线，也不能证明米家操作与连接恢复中谁是唯一触发因素。

该版本选项流程首表单为 `config_options`，随后 `homes_select`、`devices_filter`、`config_confirm`。`sync` 用于设备导入，不用于已有实体状态恢复。新增步骤/缺失原值/无法核对差异必须返回可维护的结构化证据，不猜提交；存在移除时不保存，保存未确认时不重放。

按钮语义：[HA Button](https://www.home-assistant.io/integrations/button/)。

来源：[Xiaomi Home v0.4.7](https://github.com/XiaoMi/ha_xiaomi_home/tree/v0.4.7/custom_components/xiaomi_home)、[HA Core 2026.9.1 集成重载接口](https://github.com/home-assistant/core/blob/2026.9.1/homeassistant/components/config/config_entries.py)。
