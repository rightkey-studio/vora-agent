/**
 * Validate submitted settings against the plugin's declared `configSchema` and store them in its section.
 * @param {{ id: string, schema: object|null, contextError?: string|null }} plugin Public plugin description.
 * @param {Record<string, unknown>} patch Submitted fields. Undeclared keys are ignored.
 * @param {Record<string, object>} config Whole configuration document; the plugin's section is replaced.
 * @returns {void}
 */
export function applyConfigPatch(plugin, patch, config) {
  if (plugin.contextError) throw Error(plugin.contextError)
  const schema = plugin.schema
  if (schema === null || !Array.isArray(schema.fields)) throw new Error('plugin has no config schema')
  const section = { ...(typeof config[plugin.id] === 'object' && config[plugin.id] !== null ? config[plugin.id] : {}) }
  for (const field of schema.fields) {
    const key = field?.key
    if (typeof key !== 'string') continue
    const value = patch[key]
    if (value === undefined) continue
    if (field.type === 'secret') {
      // 空 key 不回写覆盖：浏览器从未拿到过密钥，提交空值必须意味着「不改动」。
      if (typeof value !== 'string') throw new Error(key + ' must be a string')
      const maximum = Number.isSafeInteger(field.maxLength) ? Math.min(20000, Math.max(1, field.maxLength)) : 500
      if (value.length > maximum) throw new Error(key + ' is too long')
      if (value.trim() !== '') section[key] = value
      continue
    }
    if (field.type === 'select') {
      const options = (field.options ?? []).map((option) => option?.value)
      if (!options.includes(value)) throw new Error(key + ' has an unknown value')
      section[key] = value
      continue
    }
    if (field.type === 'number') {
      if (!Number.isSafeInteger(value)) throw new Error(key + ' must be an integer')
      // Every number field declares its own range (checked across packages); none is assumed here.
      if (!Number.isSafeInteger(field.min) || !Number.isSafeInteger(field.max)) throw new Error(key + ' declares no range')
      if (value < field.min || value > field.max) throw new Error(key + ' out of range')
      if (Number.isSafeInteger(field.zeroOrMin) && value !== 0 && value < field.zeroOrMin) throw new Error(key + ' must be 0 or at least ' + field.zeroOrMin)
      section[key] = value
      continue
    }
    if (field.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(key + ' must be a boolean')
      section[key] = value
      continue
    }
    if (field.type === 'textarea') {
      if (typeof value !== 'string') throw new Error(key + ' must be a string')
      if (field.contextRule && /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(key + ' contains invalid control characters')
      const maxLength = Number.isSafeInteger(field.maxLength) ? field.maxLength : 20_000
      if (value.length > maxLength) throw new Error(key + ' is too long')
      if (field.jsonShape && value.trim()) {
        let parsed
        try { parsed = JSON.parse(value) } catch { throw new Error((field.label || key) + '不是有效 JSON') }
        if (field.jsonShape === 'array' ? !Array.isArray(parsed) : !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error((field.label || key) + '需要 JSON ' + (field.jsonShape === 'array' ? '数组' : '对象'))
      }
      if (field.emptyUsesDefault === true && value.trim() === '') delete section[key]
      else section[key] = value
      continue
    }
    if (typeof value !== 'string') throw new Error(key + ' must be a string')
    if ([...value.trim()].length > (field.maxLength ?? 500)) throw new Error(key + ' is too long')
    if (typeof field.pattern === 'string' && !new RegExp(field.pattern).test(value.trim())) throw new Error(key + ' has an invalid format')
    section[key] = value.trim()
  }
  config[plugin.id] = section
}
