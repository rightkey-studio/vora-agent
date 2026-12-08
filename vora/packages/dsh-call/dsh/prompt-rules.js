import { PLUGINS_ROOT } from './paths.js'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import manifest from '../package.json' with { type: 'json' }

const source = new URL('../prompts/rules.json', import.meta.url)
const SLOTS = {
  'voice.persona': { target: 'MOSS-Live', field: 'session.persona.prompt' },
}
export const ruleRevision = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function voiceRules(settings = {}) {
  const rows = JSON.parse(readFileSync(source, 'utf8'))
  const fields = manifest.dsh.meta.configSchema.fields.filter(f => f.contextRule)
  if (manifest.dsh.meta.contextSchemaVersion !== 1 || !Array.isArray(rows) || rows.length !== fields.length || new Set(rows.map(r => r?.key)).size !== rows.length) throw Error('语音规则目录无效；结构修改后请构建并重新加载插件')
  return rows.map((row, index) => {
    const field = fields[index]
    if (!row || row.key !== field.contextRule || row.type !== 'rule' || !Object.hasOwn(SLOTS, row.slot) || row.slot !== field.contextSlot || row.label !== field.label || row.group !== field.group || row.description !== field.description || row.maxLength !== field.maxLength || row.enabledBy !== field.contextEnabledBy) throw Error('语音规则声明不一致：' + row?.key + '；请构建并重新加载插件')
    const valid = text => typeof text === 'string' && text.trim() && text.length <= field.maxLength && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)
    const value = settings[row.key]
    if (!valid(row.text) || (value !== undefined && (typeof value !== 'string' || (value.trim() && !valid(value))))) throw Error('语音规则无效：' + row.key)
    const overridden = Boolean(value?.trim()), text = overridden ? value.trim() : row.text
    return { id: row.key, key: row.key, type: row.type, slot: row.slot, ...(row.enabledBy ? { enabledBy: row.enabledBy } : {}), category: row.label, source: overridden ? join(PLUGINS_ROOT, 'config.json') + '#dsh-call.' + row.key : source.pathname + '#' + row.key, defaultSource: source.pathname + '#' + row.key, owner: 'dsh-call', ...SLOTS[row.slot], editable: true, text, defaultText: row.text, revision: ruleRevision(text), overridden }
  })
}
