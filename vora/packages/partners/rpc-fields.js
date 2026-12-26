// Checks of what a Connection RPC endpoint was sent.
import { PartnerError } from './core/partners/errors.js'

export function fields(endpoint, payload, required, optional = []) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) throw new PartnerError('bad-request', `${endpoint} 的参数必须是对象`)
  for (const key of Object.keys(payload)) if (!required.includes(key) && !optional.includes(key)) throw new PartnerError('bad-request', `${endpoint} 不接受参数 ${key}`)
  for (const key of required) if (!Object.hasOwn(payload, key)) throw new PartnerError('bad-request', `${endpoint} 缺少参数 ${key}`)
  return payload
}

export const text = (value, label) => {
  if (typeof value !== 'string' || !value) throw new PartnerError('bad-request', `${label}必须是非空文字`)
  return value
}

export const flag = (value, label) => {
  if (typeof value !== 'boolean') throw new PartnerError('bad-request', `${label}必须是布尔值`)
  return value
}

export const texts = (value, label) => {
  if (!Array.isArray(value)) throw new PartnerError('bad-request', `${label} 必须是数组`)
  for (const item of value) text(item, `${label} 的每一项`)
  return value
}

/** Checks a page of rows: how many, and before which one. */
export function page(limit, beforeSeq, most) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > most) throw new PartnerError('bad-request', `limit 必须是 1 到 ${most} 的整数`)
  if (beforeSeq !== undefined && (!Number.isSafeInteger(beforeSeq) || beforeSeq < 1)) throw new PartnerError('bad-request', 'beforeSeq 必须是正整数')
}
