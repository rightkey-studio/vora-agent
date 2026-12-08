import { stateEvidence } from './ha-evidence.js'

const HVAC_MODES = ['off', 'heat', 'cool', 'heat_cool', 'auto', 'dry', 'fan_only']
const CONTROL_KEYS = ['state', 'hvacMode', 'temperature', 'temperatureStep', 'fanMode', 'swingMode', 'presetMode']
const FEATURES = { temperature: 1, fanMode: 8, presetMode: 16, swingMode: 32, turnOff: 128, turnOn: 256 }
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 200 && !/[\x00-\x1f]/.test(value)
const strings = value => Array.isArray(value) ? value.filter(validText) : []

export function airConditionerArguments(args, control) {
  if (!object(args) || Object.keys(args).some(key => !['device', ...(control ? CONTROL_KEYS : [])].includes(key))) throw new Error('空调工具参数无效')
  if (args.device !== undefined && !validText(args.device)) throw new Error('空调名称无效')
  if (!control) return
  if (!CONTROL_KEYS.some(key => args[key] !== undefined)) throw new Error('至少指定空调开关、模式、温度、风速或扫风之一')
  if (args.state !== undefined && !['on', 'off'].includes(args.state)) throw new Error('空调目标状态只能是 on 或 off')
  if (args.hvacMode !== undefined && !['heat', 'cool', 'auto', 'dry', 'fan_only'].includes(args.hvacMode)) throw new Error('空调模式无效；关闭请使用 state=off')
  for (const key of ['temperature', 'temperatureStep']) if (args[key] !== undefined && !Number.isFinite(args[key])) throw new Error('温度必须是有限数值')
  if (args.temperature !== undefined && args.temperatureStep !== undefined) throw new Error('绝对温度与相对温度不能同时指定')
  for (const key of ['fanMode', 'swingMode', 'presetMode']) if (args[key] !== undefined && !validText(args[key])) throw new Error('风速或扫风选项无效')
  if (args.state === 'off' && CONTROL_KEYS.some(key => key !== 'state' && args[key] !== undefined)) throw new Error('关闭空调不能同时调整运行参数，请分开执行')
}

export function airConditionerSnapshot(device, value, context = {}) {
  if (!object(value) || value.entity_id !== device.entityId || typeof value.state !== 'string' || !object(value.attributes)) throw new Error('Home Assistant 返回的空调状态无效')
  const attrs = value.attributes
  const modes = strings(attrs.hvac_modes).filter(mode => HVAC_MODES.includes(mode))
  const known = modes.includes(value.state)
  const features = Number.isSafeInteger(attrs.supported_features) && attrs.supported_features >= 0 ? attrs.supported_features : 0
  const supported = key => Boolean(features & FEATURES[key])
  const unit = ['°C', '°F'].includes(context.temperatureUnit) ? context.temperatureUnit : null
  const min = attrs.min_temp, max = attrs.max_temp, step = attrs.target_temp_step
  const temperature = supported('temperature') && unit && Number.isFinite(min) && Number.isFinite(max) && max >= min
    ? { min, max, step: Number.isFinite(step) && step > 0 ? step : null, unit } : null
  return {
    name: device.name, entityId: device.entityId,
    state: known ? (value.state === 'off' ? 'off' : 'on') : 'unknown',
    ...stateEvidence(value),
    hvacMode: known ? value.state : null,
    targetTemperature: Number.isFinite(attrs.temperature) ? attrs.temperature : null,
    currentTemperature: Number.isFinite(attrs.current_temperature) ? attrs.current_temperature : null,
    temperatureUnit: unit,
    fanMode: validText(attrs.fan_mode) ? attrs.fan_mode : null,
    swingMode: validText(attrs.swing_mode) ? attrs.swing_mode : null,
    presetMode: validText(attrs.preset_mode) ? attrs.preset_mode : null,
    capabilities: {
      turnOn: supported('turnOn'), turnOff: supported('turnOff'), hvacModes: modes,
      temperature, presetModes: supported('presetMode') ? strings(attrs.preset_modes) : [], fanModes: supported('fanMode') ? strings(attrs.fan_modes) : [], swingModes: supported('swingMode') ? strings(attrs.swing_modes) : [],
    },
    updatedAt: typeof value.last_updated === 'string' ? value.last_updated : null,
    verification: 'home_assistant_state',
  }
}

function targetTemperature(args, before) {
  const range = before.capabilities.temperature
  if (!range) throw new Error('该空调未声明可用的温度范围或温度单位，不能调温')
  let value = args.temperature
  if (args.temperatureStep !== undefined) {
    if (before.state !== 'on' || !Number.isFinite(before.targetTemperature)) throw new Error('当前开启时的设定温度未知，请指定目标温度')
    value = Math.max(range.min, Math.min(range.max, before.targetTemperature + args.temperatureStep))
  }
  if (!Number.isFinite(value) || value < range.min || value > range.max) throw new Error(`温度须在 ${range.min}–${range.max}${range.unit} 之间`)
  // HA 的范围和设定值按系统单位显示，但 target_temp_step 仍来自集成的原始单位。
  if (range.unit === '°C' && range.step !== null) {
    const steps = (value - range.min) / range.step
    if (Math.abs(steps - Math.round(steps)) > 1e-6) throw new Error(`该空调温度步长为 ${range.step}${range.unit}`)
  }
  return Math.round(value * 1e6) / 1e6
}

export function airConditionerAction(args, before) {
  airConditionerArguments(args, true)
  const caps = before.capabilities, expected = { state: args.state ?? 'on' }, steps = []
  const push = (service, data, update = {}) => {
    Object.assign(expected, update)
    steps.push({ service, data, expected: { ...expected } })
  }
  if (args.state === 'off') {
    if (!caps.turnOff) throw new Error('该空调未声明支持关闭；不能用插座断电代替')
    push('turn_off', {})
    return { steps, expected }
  }
  if (args.hvacMode !== undefined) {
    if (!caps.hvacModes.includes(args.hvacMode)) throw new Error('不支持该运行模式，请先查询空调能力')
    push('set_hvac_mode', { hvac_mode: args.hvacMode }, { hvacMode: args.hvacMode })
  } else if (before.state !== 'on' || args.state === 'on') {
    if (!caps.turnOn) throw new Error('该空调未声明支持开启；不能猜测模式或控制插座代替')
    push('turn_on', {})
  }
  if (args.temperature !== undefined || args.temperatureStep !== undefined) {
    const value = targetTemperature(args, before)
    push('set_temperature', { temperature: value }, { targetTemperature: value })
  }
  if (args.presetMode !== undefined) {
    if (!caps.presetModes.includes(args.presetMode)) throw new Error('不支持该预设档位，请先查询设备能力')
    push('set_preset_mode', { preset_mode: args.presetMode }, { presetMode: args.presetMode })
  }
  if (args.fanMode !== undefined) {
    if (!caps.fanModes.includes(args.fanMode)) throw new Error('不支持该风速，请使用查询回报中的 fanModes 原名')
    push('set_fan_mode', { fan_mode: args.fanMode }, { fanMode: args.fanMode })
  }
  if (args.swingMode !== undefined) {
    if (!caps.swingModes.includes(args.swingMode)) throw new Error('不支持该扫风模式，请使用查询回报中的 swingModes 原名')
    push('set_swing_mode', { swing_mode: args.swingMode }, { swingMode: args.swingMode })
  }
  return { steps, expected }
}

export function airConditionerMatches(actual, expected) {
  return Object.entries(expected).every(([key, value]) => key === 'targetTemperature'
    ? Number.isFinite(actual[key]) && Math.abs(actual[key] - value) < 1e-6
    : actual[key] === value)
}
