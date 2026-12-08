import manifest from '../package.json' with { type: 'json' }
import { parseWakeWords } from './wake-config.js'

export const voiceFields = manifest.dsh.meta.configSchema.fields.filter((field) => field.type !== 'secret')
export const voiceDefaults = Object.fromEntries(voiceFields.map((field) => [field.key, field.default]))

export function resolveVoiceSettings(settings) {
  const values = {}
  for (const field of voiceFields) {
    const value = settings[field.key] === undefined ? field.default : settings[field.key]
    let valid = false
    if (field.type === 'select') valid = field.options.some((option) => option.value === value)
    if (field.type === 'boolean') valid = typeof value === 'boolean'
    if (field.type === 'text') valid = typeof value === 'string' && [...value.trim()].length <= field.maxLength
    if (field.type === 'textarea') valid = typeof value === 'string' && value.length <= field.maxLength
    if (field.type === 'number') valid = Number.isSafeInteger(value) && value >= field.min && value <= field.max
    if (!valid) throw new Error('DSH Call 配置无效：' + field.label)
    values[field.key] = typeof value === 'string' ? value.trim() : value
  }
  parseWakeWords(values.wakeWords)
  return values
}
