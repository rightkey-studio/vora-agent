const MAX_TEXT = 100_000
export const MAX_TITLE = 200

export class WorkbenchError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'WorkbenchError'
    this.code = code
    this.details = details
  }
}

export function fail(code, message, details) {
  throw new WorkbenchError(code, message, details)
}

export function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function closedObject(value, allowed, name) {
  if (!isObject(value)) fail('bad-request', `${name} 必须是对象`)
  const extra = Object.keys(value).filter((key) => !allowed.includes(key))
  if (extra.length > 0) fail('bad-request', `${name} 包含未知字段：${extra.join(', ')}`)
  return value
}

// An update that names no field would still bump the version and write an audit row.
export function patchObject(value, allowed) {
  closedObject(value, allowed, 'patch')
  if (Object.keys(value).length === 0) fail('bad-request', 'patch 不能为空')
  return value
}

export function text(value, name, { required = false, max = MAX_TEXT } = {}) {
  if (value === undefined || value === null) {
    if (required) fail('bad-request', `${name} 不能为空`)
    return ''
  }
  if (typeof value !== 'string') fail('bad-request', `${name} 必须是字符串`)
  const normalized = value.trim()
  if (required && normalized === '') fail('bad-request', `${name} 不能为空`)
  if (normalized.length > max) fail('bad-request', `${name} 不能超过 ${max} 个字符`)
  return normalized
}

export function optionalText(value, name, max = MAX_TEXT) {
  if (value === undefined || value === null) return null
  return text(value, name, { max }) || null
}

export function id(value, name) {
  return text(value, name, { required: true, max: 100 })
}

export function integer(value, name, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail('bad-request', `${name} 必须是 ${min} 到 ${max} 之间的整数`)
  return value
}

export function version(value, name = 'expectedVersion') {
  return integer(value, name, { min: 1 })
}

export function boolean(value, name) {
  if (typeof value !== 'boolean') fail('bad-request', `${name} 必须是布尔值`)
  return value
}

export function oneOf(value, allowed, name) {
  if (!allowed.includes(value)) fail('bad-request', `${name} 必须是 ${allowed.join('、')} 之一`)
  return value
}

export function timestamp(value, name) {
  if (value === undefined || value === null) return null
  if (!Number.isSafeInteger(value) || value < 0) fail('bad-request', `${name} 必须是毫秒时间戳`)
  return value
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function date(value, name) {
  if (value === undefined || value === null) return null
  if (!isDate(value)) fail('bad-request', `${name} 必须是有效的 YYYY-MM-DD 日期`)
  return value
}

export function stringList(value, name, { max = 50, itemMax = 200 } = {}) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > max) fail('bad-request', `${name} 必须是最多 ${max} 项的数组`)
  return [...new Set(value.map((entry, index) => text(entry, `${name}[${index}]`, { required: true, max: itemMax })))]
}

export function json(value) {
  return JSON.stringify(value)
}

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (isObject(value)) {
    return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, canonical(value[key])]))
  }
  return value
}
