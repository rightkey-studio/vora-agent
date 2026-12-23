import { resolveItemId } from './items.js'
import { closedObject, fail, id, integer, json, oneOf } from './validate.js'

// Bookkeeping that every write bumps; it says nothing about who changed what.
const BOOKKEEPING = new Set(['version', 'updatedAt', 'updatedBy', 'lastTouchedAt'])
const RECORD_TABLES = { space: 'spaces', project: 'projects', executor: 'executors', tag: 'tags', resolution: 'resolutions', type: 'work_item_types' }

function parsed(text) {
  return text === null ? null : JSON.parse(text)
}

// Only the facts the activity feed shows leave the Host for the interface;
// full snapshots stay in the audit table.
function activityChange(operation, before, after) {
  if (operation === 'adopt-executor') return { executor: after.executor }
  if (['status', 'close', 'reopen'].includes(operation)) return { from: before?.status ?? null, to: after?.status ?? null, resolutionId: after?.resolutionId ?? null }
  if (operation === 'checklist') {
    const previous = new Map((before?.checklist ?? []).map((entry) => [entry.id, entry]))
    const next = after?.checklist ?? []
    const toggled = next.find((entry) => previous.has(entry.id) && previous.get(entry.id).done !== entry.done)
    if (toggled !== undefined) return { step: toggled.text, done: toggled.done }
    const added = next.find((entry) => !previous.has(entry.id))
    if (added !== undefined) return { step: added.text, added: true }
    const removed = [...previous.values()].find((entry) => !next.some((candidate) => candidate.id === entry.id))
    return removed === undefined ? {} : { step: removed.text, removed: true }
  }
  return {}
}

function actorOf(row) {
  return { id: row.id, operation: row.operation, actorKind: row.actor_kind, actorRef: row.actor_ref, partnerName: parsed(row.source_json)?.partnerName ?? null, quote: row.quote, createdAt: row.created_at }
}

export function activityEntry(row) {
  return { ...actorOf(row), change: activityChange(row.operation, parsed(row.before_json), parsed(row.after_json)) }
}

function changedFields(before, after) {
  if (before === null || after === null || typeof before !== 'object' || typeof after !== 'object') return null
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return Object.fromEntries([...keys].filter((key) => !BOOKKEEPING.has(key) && json(before[key]) !== json(after[key])).map((key) => [key, { from: before[key] ?? null, to: after[key] ?? null }]))
}

// Who changed which value, when, and on whose words; a creation has no
// earlier value, so it carries the record as written.
function historyEntry(row) {
  const before = parsed(row.before_json)
  const after = parsed(row.after_json)
  return { ...actorOf(row), ...(before === null ? { created: after } : { changed: changedFields(before, after) }) }
}

// Settings are one record, so they need no id.
function recordId(wb, kind, ref) {
  if (kind === 'settings') return 'settings'
  if (kind === 'item') return resolveItemId(wb, ref)
  const value = id(ref, 'recordId')
  if (wb.store.one(`SELECT 1 FROM ${RECORD_TABLES[kind]} WHERE id = ?`, value) === undefined) fail('not-found', `找不到 ${kind} ${value}`)
  return value
}

export function recordHistory(wb, input) {
  closedObject(input, ['recordKind', 'recordId', 'limit'], 'recordHistory')
  const kind = oneOf(input.recordKind, ['item', 'settings', ...Object.keys(RECORD_TABLES)], 'recordKind')
  const target = recordId(wb, kind, input.recordId)
  const limit = input.limit === undefined ? 20 : integer(input.limit, 'limit', { min: 1, max: 100 })
  return { recordKind: kind, recordId: target, entries: wb.auditLog({ recordKind: kind, recordId: target, limit }).map(historyEntry) }
}
