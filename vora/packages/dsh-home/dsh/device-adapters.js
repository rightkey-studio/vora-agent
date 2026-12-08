import { snapshot, lightAction, matchesExpected } from './home.js'
import { airConditionerSnapshot, airConditionerAction, airConditionerMatches } from './climate.js'
import { objectValue, textValue } from './catalog.js'
import { stateEvidence } from './ha-evidence.js'

const list = value => Array.isArray(value) ? value.filter(textValue) : []
// HA cover 状态：open/closed 为稳定态，opening/closing 为运行中过渡态。
const COVER_STATES = ['open', 'closed', 'opening', 'closing']
export const coverSettled = state => state === 'open' || state === 'closed'
export function coverSnapshot(device, state) {
  if (!objectValue(state) || state.entity_id !== device.entityId || typeof state.state !== 'string' || !objectValue(state.attributes)) throw Error('Home Assistant 返回的窗帘状态无效')
  const features = Number.isSafeInteger(state.attributes.supported_features) ? state.attributes.supported_features : 0
  return {
    name: device.name, entityId: device.entityId, state: state.state,
    position: Number.isFinite(state.attributes.current_cover_position) ? state.attributes.current_cover_position : null,
    deviceClass: textValue(state.attributes.device_class) ? state.attributes.device_class : null,
    capabilities: { open: !!(features & 1), close: !!(features & 2), stop: !!(features & 8), position: !!(features & 4) },
    ...stateEvidence(state),
  }
}
export function coverAction(changes, before) {
  if (!objectValue(changes) || Object.keys(changes).length !== 1 || !['open', 'closed'].includes(changes.state)) throw Error('窗帘只支持打开或关闭，不接受位置或停止参数')
  if (!before.capabilities[changes.state === 'open' ? 'open' : 'close']) throw Error(`该窗帘未声明支持${changes.state === 'open' ? '打开' : '关闭'}`)
  const service = changes.state === 'open' ? 'open_cover' : 'close_cover'
  return { steps: [{ service, data: {}, expected: { state: changes.state } }], expected: { state: changes.state } }
}
// cover 的写入是非阻塞的：目标稳定态只表示已到达该状态，不能证明本次行程曾经发生。
// 因此把过渡态视为尚未完成，把「处于目标稳定态」视为已完成；对比量是目标而非起始态，
// 否则窗帘已经停在目标位时会被判成未达成并重复下发指令。
export function coverMatcher(expected) {
  const target = expected.state
  return actual => COVER_STATES.includes(actual.state) && coverSettled(actual.state) && actual.state === target
}
export function deviceSnapshot(domain, device, state, context) {
  if (domain === 'light') return snapshot(device, state)
  if (domain === 'climate') return airConditionerSnapshot(device, state, context)
  if (domain === 'cover') return coverSnapshot(device, state)
  if (!objectValue(state) || state.entity_id !== device.entityId || typeof state.state !== 'string' || !objectValue(state.attributes)) throw Error('设备状态回报无效')
  const a = state.attributes, features = Number.isSafeInteger(a.supported_features) ? a.supported_features : 0
  const value = domain === 'number' ? (Number.isFinite(Number(state.state)) ? Number(state.state) : null) : state.state
  return {
    name: device.name, entityId: device.entityId, state: state.state, value,
    ...stateEvidence(state),
    unit: a.unit_of_measurement ?? null, updatedAt: state.last_updated ?? null,
    percentage: Number.isFinite(a.percentage) ? a.percentage : null,
    presetMode: textValue(a.preset_mode) ? a.preset_mode : null,
    oscillating: domain === 'fan' && typeof a.oscillating === 'boolean' ? a.oscillating : null,
    capabilities: domain === 'fan' ? { turnOn: !!(features & 32), turnOff: !!(features & 16), speed: features & 1 ? { min: 0, max: 100, step: a.percentage_step ?? null } : null, presetModes: features & 8 ? list(a.preset_modes) : [], oscillating: !!(features & 2) }
      : domain === 'number' ? { range: Number.isFinite(a.min) && Number.isFinite(a.max) && a.max >= a.min ? { min: a.min, max: a.max, step: Number.isFinite(a.step) && a.step > 0 ? a.step : null } : null }
      : domain === 'select' ? { options: list(a.options) }
      : domain === 'switch' ? { turnOn: true, turnOff: true } : { readOnly: true },
    verification: 'home_assistant_state',
  }
}

export function deviceAction(domain, changes, before) {
  if (domain === 'light') return lightAction(changes, before)
  if (domain === 'climate') return airConditionerAction(changes, before)
  if (domain === 'cover') return coverAction(changes, before)
  const allowed = domain === 'fan' ? ['state', 'percentage', 'presetMode', 'oscillating'] : domain === 'switch' ? ['state'] : ['value']
  if (!objectValue(changes) || !Object.keys(changes).length || Object.keys(changes).some(k => !allowed.includes(k))) throw Error('参数不属于设备声明的控制能力')
  if (['sensor', 'binary_sensor'].includes(domain)) throw Error('传感器只允许查询')
  const steps = [], expected = {}
  const push = (service, data, update) => { Object.assign(expected, update); steps.push({ service, data, expected: { ...expected } }) }
  if (domain === 'number') {
    const range = before.capabilities.range, value = changes.value
    if (!range || !Number.isFinite(value) || value < range.min || value > range.max || (range.step && Math.abs((value - range.min) / range.step - Math.round((value - range.min) / range.step)) > 1e-6)) throw Error('数值超出设备范围或步长')
    push('set_value', { value }, { value })
  } else if (domain === 'select') {
    if (!before.capabilities.options.includes(changes.value)) throw Error('选项不在设备当前能力列表中')
    push('select_option', { option: changes.value }, { value: changes.value })
  } else {
    if (changes.state !== undefined && !['on', 'off'].includes(changes.state)) throw Error('开关只能使用 on 或 off')
    if (changes.state === 'off' && Object.keys(changes).length > 1) throw Error('关闭必须单独执行')
    if (changes.percentage !== undefined && changes.presetMode !== undefined) throw Error('手动风速会取消预设模式，请分开设置')
    if (changes.percentage !== undefined && (!before.capabilities.speed || !Number.isFinite(changes.percentage) || changes.percentage < 0 || changes.percentage > 100)) throw Error('该设备不支持此风速，范围为 0–100%')
    if (changes.presetMode !== undefined && !before.capabilities.presetModes?.includes(changes.presetMode)) throw Error('不支持该预设模式')
    if (changes.oscillating !== undefined && (typeof changes.oscillating !== 'boolean' || !before.capabilities.oscillating)) throw Error('该设备没有声明摇头能力')
    // 单独摇头保留电源状态；风速和预设延续原有的开机语义。
    const powerIntent = changes.percentage === 0 ? 'off' : changes.state ?? (changes.percentage !== undefined || changes.presetMode !== undefined ? 'on' : null)
    if (powerIntent !== null) {
      if (!(powerIntent === 'on' ? before.capabilities.turnOn : before.capabilities.turnOff)) throw Error('设备没有声明所需启停能力')
      expected.state = powerIntent
      if (powerIntent !== before.state) push(powerIntent === 'on' ? 'turn_on' : 'turn_off', {}, { state: powerIntent })
    }
    if (changes.percentage !== undefined) push('set_percentage', { percentage: changes.percentage }, { state: changes.percentage === 0 ? 'off' : 'on', percentage: changes.percentage })
    if (changes.presetMode !== undefined) push('set_preset_mode', { preset_mode: changes.presetMode }, { state: 'on', presetMode: changes.presetMode })
    if (changes.oscillating !== undefined) push('oscillate', { oscillating: changes.oscillating }, { oscillating: changes.oscillating })
  }
  if (!Object.keys(expected).length) throw Error('没有可执行的设备动作')
  return { steps, expected }
}

export function deviceMatches(domain, actual, expected, rounding = true) {
  if (domain === 'light') return matchesExpected(actual, expected, rounding)
  if (domain === 'climate') return airConditionerMatches(actual, expected)
  // cover 的核验依赖跨轮次观察到的过渡态，必须使用 coverMatcher；无状态的逐字段比较会误判完成。
  if (domain === 'cover') throw Error('窗帘状态核验需要使用 coverMatcher，不能逐字段比较')
  return Object.entries(expected).every(([key, value]) => typeof value === 'number' ? Number.isFinite(actual[key]) && Math.abs(actual[key] - value) < (key === 'percentage' && rounding ? Math.max(0.01, (actual.capabilities.speed?.step ?? 1) / 2) : 1e-6) : actual[key] === value)
}
