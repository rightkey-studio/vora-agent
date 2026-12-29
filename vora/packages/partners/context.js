import { DATA_HOME } from '../data-home/index.mjs'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import manifest from './package.json' with { type: 'json' }

const source = new URL('./prompts/rules.json', import.meta.url)
// The user's main assistant is Vora: `main.rules` reach her canonical session
// only; `partner.*` reach every partner's session, on every engine
// (context-modules.md). Her SOUL is her own, edited in her partner settings.
export const ASSISTANT_SLOTS = Object.freeze(['main.rules', 'partner.persona', 'partner.memory', 'partner.tasks'])
const SLOT_TARGETS = Object.freeze({ 'main.rules': 'Vora 自己的对话，所有引擎', 'partner.persona': '所有伙伴，所有引擎', 'partner.memory': '所有伙伴，所有引擎', 'partner.tasks': '所有伙伴，所有引擎' })
const revision = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
// The clock every partner step carries is runtime context, not a rule: DSH's
// time-context plugin writes it from the current time and the turn's zone
// (partner-engine.js), so it is shown read-only and never declared in rules.json.
const TIME_CONTEXT = Object.freeze({ id: 'timeContext', type: 'runtime', slot: 'partner.time', owner: 'assistant', target: 'DeepSeek Harness 伙伴引擎 · 每个模型步骤（所有伙伴）', field: 'messages', editable: false })
export function timeContextPreview(hostTimeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return { ...TIME_CONTEXT, category: '当前时间', source: '@deepseek-ai/dsh-time-context（伙伴引擎挂载，refreshIntervalMs: 0）',
    text: `每个模型步骤之前，DeepSeek Harness 的 dsh-time-context 追加一条时间快照：精确到秒的当前时间、这一轮用户输入所带的浏览器时区和距上一条消息的时长，并要求模型按这个时区理解没写时区的日期与时间。这一轮没有浏览器时区（其他插件直接交给引擎的输入、插件通知）时，按 Host 时区 ${hostTimeZone} 显示，并要求模型向用户确认日期。` }
}
const isTimeSnapshot = event => event.type === 'user/message' && (event.data.source?.plugin === 'time-context' || event.data.source?.kind === 'time-context')
function loadAssistantRules() {
  const rows = JSON.parse(readFileSync(source, 'utf8'))
  const fields = manifest.dsh.meta.configSchema.fields.filter(f => f.contextRule)
  if (manifest.dsh.meta.contextSchemaVersion !== 1 || !Array.isArray(rows) || rows.length !== fields.length || new Set(rows.map(r => r?.key)).size !== rows.length) throw Error('Assistant 规则文件无效；结构修改后请构建并重新加载插件')
  for (const [index, row] of rows.entries()) {
    const field = fields[index]
    if (!row || row.key !== field.contextRule || row.type !== 'rule' || !ASSISTANT_SLOTS.includes(row.slot) || row.slot !== field.contextSlot || row.label !== field.label || row.group !== field.group || row.description !== field.description || row.maxLength !== field.maxLength || row.enabledBy !== undefined) throw Error('Assistant 规则声明不一致：' + row?.key + '；请构建并重新加载插件')
    if (typeof row.text !== 'string' || !row.text.trim() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(row.text) || row.text.length > field.maxLength) throw Error('Assistant 规则文件无效：' + row.key)
  }
  return rows
}
// A running generation only adopts a complete, valid rules document.
let activeRules
let rulesError = null
export function readAssistantRules({ strict = false } = {}) {
  try {
    const rows = loadAssistantRules()
    activeRules = Object.freeze(rows.map(row => Object.freeze(row)))
    rulesError = null
  } catch (error) {
    if (!activeRules || strict) throw error
    if (rulesError !== error.message) console.error('Assistant 规则更新未生效，继续使用上一有效版本：' + error.message)
    rulesError = error.message
  }
  return activeRules
}

// The text one position receives: each rule's configured value, else (a disabled or unreadable configuration) the shipped text.
export function assistantSlot(settings, slot, rows = readAssistantRules()) {
  if (!ASSISTANT_SLOTS.includes(slot)) throw Error('Assistant 上下文位置无效：' + slot)
  return rows.filter(row => row.slot === slot).map(row => settings[row.key] ?? row.text).join('\n')
}
export function assistantContext(settings, session) {
  const blocks = readAssistantRules({ strict: true }).map(row => ({ id: row.key, key: row.key, type: row.type, slot: row.slot, category: row.label, owner: 'assistant', source: settings[row.key] === row.text ? source.pathname + '#' + row.key : join(DATA_HOME, 'config.json') + '#assistant.' + row.key, defaultSource: source.pathname + '#' + row.key, target: SLOT_TARGETS[row.slot], field: 'system', editable: true, text: settings[row.key], defaultText: row.text, revision: revision(settings[row.key]) }))
  blocks.push(timeContextPreview())
  const events = session?.snapshotEvents() ?? []
  const lastHeader = events.findLastIndex(event => event.type === 'request/header')
  const header = lastHeader < 0 ? null : events[lastHeader].data.header
  const head = events.slice(0, lastHeader + 1).findLast(event => event.type === 'system/message')
  const system = head?.data.message.content.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? ''
  const clock = events.findLast(isTimeSnapshot)?.data.content.filter(part => part.type === 'text').map(part => part.text).join('\n') ?? null
  return { preview: { blocks, revision: revision(blocks) }, sent: header ? { blocks: [
    { id: 'system', type: 'runtime', slot: 'main.systemSnapshot', category: '最近实际请求的系统规则', owner: 'DeepSeek Harness', target: 'DeepSeek', field: 'system', editable: false, source: 'DeepSeek Harness system/message before request/header', text: system },
    { id: 'tools', type: 'tools', slot: 'main.tools', category: '实际工具声明', owner: 'DeepSeek Harness / 已启用插件', target: 'DeepSeek', field: 'tools', editable: false, source: 'DeepSeek Harness request/header', text: JSON.stringify(header.tools ?? []) },
    ...(clock === null ? [] : [{ ...TIME_CONTEXT, owner: 'DeepSeek Harness time-context', category: '最近一步的时间快照', source: 'DeepSeek Harness user/message（time-context snapshot）', text: clock }]),
  ], revision: revision({ header, system, clock }), status: '最近请求记录，不代表后续请求已使用新配置' } : null, applied: null }
}
export function mainUsage(session, filters = {}) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters) || Object.keys(filters).some(k => !['date', 'model'].includes(k)) || (filters.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) || (filters.model !== undefined && typeof filters.model !== 'string')) throw Error('用量筛选参数无效')
  const rows = []; let model = 'unknown'
  for (const event of session?.snapshotEvents() ?? []) {
    if (event.type === 'request/header') model = event.data.header.config?.model ?? model
    if (event.type !== 'assistant/message' || !event.data.usage) continue
    const usage = event.data.usage
    const date = new Date(event.time ?? 0).toISOString().slice(0, 10)
    if ((filters.date && filters.date !== date) || (filters.model && filters.model !== model)) continue
    const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null
    const input = count(usage.inputTokens), cache = count(usage.cacheReadTokens), output = count(usage.outputTokens)
    rows.push({ id: event.seq, date, model, inputUncached: input, inputCached: cache, inputTotal: input !== null && cache !== null ? input + cache : null, output })
  }
  const totals = Object.fromEntries(['inputUncached', 'inputCached', 'inputTotal', 'output'].map(key => [key, rows.length && rows.every(r => r[key] !== null) ? rows.reduce((sum, r) => sum + r[key], 0) : null]))
  return { source: 'DeepSeek Harness assistant/message.usage', timezone: 'UTC', requests: rows.length, totals, rows: rows.slice(-200), truncated: rows.length > 200 }
}
