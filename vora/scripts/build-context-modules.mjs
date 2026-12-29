import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

const root = resolve(import.meta.dirname, '..')
export const contextSlots = Object.freeze({
  'main.rules': { owner: 'assistant', field: 'system', maxLength: 6000 },
  'partner.persona': { owner: 'assistant', field: 'system', key: 'partnerPersona', maxLength: 1000 },
  'partner.memory': { owner: 'assistant', field: 'system', key: 'partnerMemory', maxLength: 3000 },
  'partner.tasks': { owner: 'assistant', field: 'system', key: 'taskBoard', maxLength: 3000 },
})

export function contextFields(rows, meta) {
  const fail = message => { throw Error(`${meta.id} 上下文声明无效：${message}`) }
  if (meta.contextSchemaVersion !== 1 || meta.contextRulesFile !== 'prompts/rules.json') fail('需要 contextSchemaVersion=1 和包内 prompts/rules.json')
  if (!Array.isArray(rows) || !rows.length) fail('规则目录不能为空')
  const fields = meta.configSchema?.fields ?? [], keys = new Set()
  const text = value => typeof value === 'string' && value.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !['key', 'label', 'type', 'slot', 'maxLength', 'text', 'group', 'description'].includes(key))) fail('未知声明字段')
    if (typeof row.key !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(row.key) || ['constructor', 'prototype', 'enabled', 'apiKey'].includes(row.key) || keys.has(row.key)) fail(`重复或非法 key：${row.key}`)
    keys.add(row.key)
    const slot = contextSlots[row.slot]
    if (!slot || slot.owner !== meta.id || (slot.key && slot.key !== row.key)) fail(`${row.key} 的注入位置 ${row.slot} 不受当前插件支持`)
    if (Object.values(contextSlots).some(s => s.owner === meta.id && s.key === row.key && s !== slot)) fail(`${row.key} 不能改写其身份槽位`)
    if (row.type !== 'rule' || !text(row.label) || row.label.length > 80) fail(`${row.key} 的类型或名称无效`)
    if (!Number.isSafeInteger(row.maxLength) || row.maxLength < 1 || row.maxLength > slot.maxLength || !text(row.text) || row.text.length > row.maxLength) fail(`${row.key} 文本或长度无效`)
    if (['group', 'description'].some(key => row[key] !== undefined && (!text(row[key]) || row[key].length > 500))) fail(`${row.key} 的展示信息无效`)
    if (fields.some(field => !field.contextRule && field.key === row.key)) fail(`${row.key} 与已有配置字段冲突`)
  }
  for (const slot of Object.values(contextSlots).filter(slot => slot.owner === meta.id && slot.key)) if (!keys.has(slot.key)) fail(`缺少身份模块 ${slot.key}`)
  return rows.map(row => ({
    key: row.key, label: row.label, type: 'textarea', default: '', emptyUsesDefault: true,
    contextRule: row.key, contextSlot: row.slot, contextType: row.type,
    maxLength: row.maxLength, rows: 4,
    ...(row.group ? { group: row.group } : {}), ...(row.description ? { description: row.description } : {}),
  }))
}

export async function buildContextModules({ check = false, packages = join(root, 'packages') } = {}) {
  let stale = false
  const pending = []
  for (const entry of await readdir(packages, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(packages, entry.name, 'package.json')
    const pkg = JSON.parse(await readFile(file, 'utf8'))
    const meta = pkg.dsh?.meta
    if (!meta?.contextRulesFile && !meta?.contextSchemaVersion) continue
    const rows = JSON.parse(await readFile(join(packages, entry.name, 'prompts/rules.json'), 'utf8'))
    const generated = contextFields(rows, meta)
    const fields = meta.configSchema?.fields ?? []
    if (JSON.stringify(fields.filter(field => field.contextRule)) === JSON.stringify(generated)) continue
    if (check) { console.error(`${entry.name} 上下文设置声明已过期；运行 npm run build:clients`); stale = true; continue }
    const first = fields.findIndex(field => field.contextRule)
    const before = first < 0 ? fields : fields.slice(0, first).filter(field => !field.contextRule)
    const after = first < 0 ? [] : fields.slice(first).filter(field => !field.contextRule)
    meta.configSchema = { ...meta.configSchema, fields: [...before, ...generated, ...after] }
    pending.push({ file, name: entry.name, text: JSON.stringify(pkg, null, 2) + '\n' })
  }
  if (stale) throw Error('上下文声明与生成的配置字段不一致')
  for (const item of pending) {
    await writeFile(item.file, item.text)
    console.log(`generated ${item.name} context config fields`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await buildContextModules({ check: process.argv.includes('--check') })
