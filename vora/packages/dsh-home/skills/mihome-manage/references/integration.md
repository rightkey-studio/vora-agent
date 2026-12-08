# 同步与设备身份

HA 设备、实体、房间注册表通过已授权 WebSocket 查询。一个实物常对应多个实体：净化器的主控制是 fan，空气质量/滤芯属于传感器；加热器和空调同属 climate，须读取各自能力，不能把默认空调指向加热器。设备的稳定标识用于关联；显示名和 entity_id 都可能改变。更新前核对稳定身份，实体变更先更新目录再控制。

Xiaomi Home v0.4.7 新增设备通过 options flow 的 config_options(update_devices=true)、homes_select、devices_filter、config_confirm 流程。保留原地区、家庭和筛选设置，最后核对 devices_add/devices_remove；普通新增任务发现移除即停止。接口或表单变化时保留已完成阶段，给出具体问题，不能猜测提交。同步保存后失去回执时重新查询注册表，不重开流程。

使用 home_manage_devices 保存配置，工具按 revision 检查冲突并原子更新 Home 分区，保留凭据与其他插件。不要使用 Bash 编辑私有配置或调用任意 HA 服务；不要重新申请已有效的授权。

官方资料：
- [HA WebSocket API](https://developers.home-assistant.io/docs/api/websocket/)
- [Xiaomi Home 配置流程 v0.4.7](https://github.com/XiaoMi/ha_xiaomi_home/blob/v0.4.7/custom_components/xiaomi_home/config_flow.py)
- [HA FanEntity](https://developers.home-assistant.io/docs/core/entity/fan/)
- [HA ClimateEntity](https://developers.home-assistant.io/docs/core/entity/climate/)
- [HA CoverEntity](https://developers.home-assistant.io/docs/core/entity/cover/)

新增类型优先复用标准 HA 能力；支持边界由集成回报决定。风扇手动百分比会取消预设，不能要求同一步保留两者。Xiaomi climate 的 set_temperature 不处理附带的 hvac_mode，须先独立设置模式再调温；切模式可能刷新温度和风速，组合控制须累计回读。HA 状态与范围使用系统温度单位，原始 target_temp_step 未必已换算。

HA cover 契约（已实测，2026.9.1，zhiee.curtain.bjcl1，supported_features=15）：窗帘的主控制实体是 cover 域，电机反向与电机校准是 entity_category=config 的附属实体，不能抢占主实体。`CoverEntityFeature` 取值为 OPEN=1、CLOSE=2、SET_POSITION=4、STOP=8、OPEN_TILT=16、CLOSE_TILT=32、STOP_TILT=64、SET_TILT_POSITION=128；位 8 属于 STOP，不是调速。本插件只适配开合与停止位，位置位与倾角位作为 `capabilityGaps.unmappedFeatures` 保留，不当作可控能力。`device_class` 区分窗帘/车库门等同域设备。状态取 open/closed/opening/closing；`cover.open_cover`、`cover.close_cover` 是异步行程，写入返回不代表到达，`opening`/`closing` 不能当作完成，只有落在目标稳定态才算 confirmed；核验窗口须按行程放宽，不能沿用开关类设备的短窗口。

HA fan 契约（已实测，2026.9.1）：可写性由 `supported_features` 位决定，`FanEntityFeature` 取值为 SET_SPEED=1、OSCILLATE=2、DIRECTION=4、PRESET_MODE=8、TURN_OFF=16、TURN_ON=32；未置位的能力不会出现在服务的 `required_features` 中，写入会被 HA 拒绝。摇头使用服务 `fan.oscillate`，参数只有一个必填布尔 `oscillating`，状态属性同名；`oscillating` 属性缺失时表示未知而非 false，不能当成已关闭。摇头只改该属性，不会把已开启的风扇重新开机，所以只有摇头参数时不发送 turn_on。部分回报（HA 接受写入却不回传 `oscillating`）必须报 unconfirmed 而不是 confirmed；已发送的写入不重发，恢复需按记录值再写一次。

Xiaomi Home v0.4.7 的 options 表单使用 errors.base 空字符串表示无错误；homes_select 的 devices_filter 默认 false，不能用该默认值跳过原有筛选。同步必须进入筛选步骤并保留当前家庭、控制模式和所有筛选默认值，最终预览确认无移除才保存。原筛选排除的新设备不会因一次无差异同步就宣称已接入，应展示具体缺口，按实际配置继续。
