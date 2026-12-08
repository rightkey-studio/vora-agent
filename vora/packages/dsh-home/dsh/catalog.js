import { createHash } from 'node:crypto'

export const normalize = value => String(value).trim().toLocaleLowerCase('zh-CN')
export const textValue = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 200 && !/[\x00-\x1f]/.test(value)
export const objectValue = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const displayName = (value, fallback = '') => typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 200) || fallback : fallback
const domains = ['light', 'climate', 'cover', 'fan', 'sensor', 'binary_sensor', 'switch', 'number', 'select']
export const deviceKinds = ['light', 'air_conditioner', 'air_purifier', 'heater', 'fan', 'curtain', 'sensor', 'switch', 'other']
// HA cover 契约：CoverEntityFeature = OPEN 1 | CLOSE 2 | SET_POSITION 4 | STOP 8 | OPEN_TILT 16 | CLOSE_TILT 32 | STOP_TILT 64 | SET_TILT_POSITION 128。
// 已适配 OPEN|CLOSE|STOP，其余位（位置、倾角、倾角停止）保留为 capabilityGaps.unmappedFeatures 缺口。
const COVER_ADAPTED = 1 | 2 | 8
export function unmappedFeatures(domain, features) {
  if (!Number.isSafeInteger(features)) return 0
  if (domain === 'fan') return features & ~(1 | 2 | 8 | 16 | 32)
  return domain === 'cover' ? features & ~COVER_ADAPTED : 0
}

export function parseCatalog(value) {
  if (value === undefined || value === '') return null
  let result
  try { result = typeof value === 'string' ? JSON.parse(value) : structuredClone(value) } catch { throw Error('设备目录 JSON 无效') }
  if (!objectValue(result) || result.version !== 1 || !Number.isSafeInteger(result.revision) || result.revision < 0 || !Array.isArray(result.devices) || result.devices.length > 256 || !objectValue(result.defaults)) throw Error('设备目录版本或格式无效')
  const ids = new Set(), primary = new Set()
  for (const d of result.devices) {
    if (!objectValue(d) || !textValue(d.id) || !textValue(d.name) || !deviceKinds.includes(d.kind) || !Array.isArray(d.aliases) || d.aliases.length > 12 || !d.aliases.every(textValue) || !Array.isArray(d.bindings) || !d.bindings.length || d.bindings.length > 128) throw Error('设备身份、名称或实体映射无效')
    const keys = new Set(), entities = new Set()
    for (const b of d.bindings) {
      if (!objectValue(b) || !textValue(b.key) || !textValue(b.name) || !domains.includes(b.domain) || !new RegExp(`^${b.domain}\\.[a-z0-9_]+$`).test(b.entityId) || keys.has(b.key) || entities.has(b.entityId)) throw Error('设备实体重复或格式无效：' + displayName(b?.entityId, '未知实体'))
      keys.add(b.key); entities.add(b.entityId)
    }
    if (ids.has(d.id) || primary.has(d.entityId) || !entities.has(d.entityId)) throw Error('设备重复或主实体无效')
    ids.add(d.id); primary.add(d.entityId)
  }
  for (const [kind, id] of Object.entries(result.defaults)) if (!deviceKinds.includes(kind) || !result.devices.some(d => d.id === id && d.kind === kind)) throw Error('默认设备无效')
  return result
}

export function legacyCatalog(section) {
  const saved = parseCatalog(section.deviceCatalog)
  if (saved) return saved
  const result = { version: 1, revision: 0, devices: [], defaults: {} }
  for (const [field, kind, domain, defaultField] of [['lights', 'light', 'light', 'defaultLight'], ['airConditioners', 'air_conditioner', 'climate', 'defaultAirConditioner']]) {
    const items = section[field] ? JSON.parse(section[field]) : []
    for (const d of items) result.devices.push({ id: 'legacy:' + d.entityId, name: d.name, kind, aliases: d.aliases ?? [], entityId: d.entityId, bindings: [{ key: d.entityId, name: d.name, entityId: d.entityId, domain }] })
    const wanted = section[defaultField]
    const selected = wanted ? result.devices.find(d => d.kind === kind && [d.name, d.entityId, ...d.aliases].some(x => normalize(x) === normalize(wanted))) : items.length === 1 ? result.devices.find(d => d.kind === kind) : null
    if (wanted && !selected) throw Error('旧配置默认设备无效')
    if (selected) result.defaults[kind] = selected.id
  }
  return parseCatalog(result)
}

export function discoverDevices({ devices, entities, areas, states }) {
  const current = new Map(states.map(s => [s.entity_id, s]))
  return devices.flatMap(d => {
    const all = entities.filter(e => e.device_id === d.id && e.platform === 'xiaomi_home' && !e.disabled_by)
    if (!all.length) return []
    const usable = all.filter(e => domains.includes(e.entity_id.split('.')[0]))
    const primary = ['light', 'climate', 'cover', 'fan', 'switch', 'sensor', 'binary_sensor', 'number', 'select'].map(domain => usable.filter(e => e.entity_id.startsWith(domain + '.') && !e.entity_category)).find(list => list.length) ?? usable.slice(0, 1)
    const first = primary[0] ?? all[0], domain = first.entity_id.split('.')[0], attrs = current.get(first.entity_id)?.attributes ?? {}
    const kind = domain === 'climate' ? (Array.isArray(attrs.hvac_modes) && attrs.hvac_modes.includes('heat') && !attrs.hvac_modes.some(m => ['cool', 'auto', 'fan_only'].includes(m)) ? 'heater' : 'air_conditioner') : domain === 'fan' ? (/airp|purifier|净化/i.test(d.model + ' ' + d.name) ? 'air_purifier' : 'fan') : domain === 'cover' ? 'curtain' : ['sensor', 'binary_sensor'].includes(domain) ? 'sensor' : ['light', 'switch'].includes(domain) ? domain : 'other'
    const room = displayName(areas.find(a => a.area_id === (d.area_id ?? first.area_id))?.name)
    const name = displayName(d.name_by_user || d.name || current.get(first.entity_id)?.attributes?.friendly_name, first.entity_id)
    const identity = JSON.stringify([...(d.identifiers ?? [])].sort()) || d.id
    const capabilityGaps = all.flatMap(e => {
      const domain = e.entity_id.split('.')[0], state = current.get(e.entity_id), features = state?.attributes?.supported_features
      const unmapped = unmappedFeatures(domain, features)
      // cover 缺少 supported_features 时无法核验开合位覆盖，按能力缺口回报而不是假定支持。
      const unverified = domain === 'cover' && !Number.isSafeInteger(features)
      if (domains.includes(domain) && !unmapped && !unverified) return []
      return [{ entityId: e.entity_id, domain, name: displayName(e.name || e.original_name, e.entity_id), state: state?.state ?? null, supportedFeatures: Number.isSafeInteger(features) ? features : null, unmappedFeatures: unmapped, reason: domains.includes(domain) ? 'unsupported_feature' : 'unsupported_entity_domain', nextSkill: 'dsh-plugin-maintain' }]
    })
    return [{ id: 'xiaomi-' + createHash('sha256').update(identity === '[]' ? d.id : identity).digest('hex').slice(0, 24), haDeviceId: d.id, name: room && !name.startsWith(room) ? (room + name).slice(0, 200) : name, originalName: name, room, model: d.model ?? null, kind, aliases: [], entityId: first.entity_id, primaryCandidates: primary.map(e => e.entity_id), bindings: usable.map(e => ({ key: e.unique_id || e.entity_id, entityId: e.entity_id, domain: e.entity_id.split('.')[0], name: displayName(e.name || e.original_name || current.get(e.entity_id)?.attributes?.friendly_name, e.entity_id) })), unsupportedDomains: [...new Set(capabilityGaps.filter(g => g.reason === 'unsupported_entity_domain').map(g => g.domain))], capabilityGaps }]
  })
}

export function selectDevice(devices, selector, kind, defaults = {}) {
  const key = normalize(selector ?? (kind && defaults[kind]) ?? '')
  const matches = devices.filter(d => (!kind || d.kind === kind) && [d.id, d.name, d.originalName, d.entityId, ...(d.aliases ?? [])].filter(Boolean).some(x => normalize(x) === key))
  if (matches.length !== 1) throw Error('无法唯一确定设备，请通过 home_devices 查询后使用明确设备 ID；不要猜房间或默认目标')
  return matches[0]
}
