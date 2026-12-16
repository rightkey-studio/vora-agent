/** Desktop operations for the existing Vora news plugin. No renderer-selected RPC URL or authority. */
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const bool = value => typeof value === 'boolean'
const string = (max = 80) => value => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !value.includes('\0')
const integer = (min, max) => value => Number.isSafeInteger(value) && value >= min && value <= max
const one = (...values) => value => values.includes(value)
const fields = (required, optional = {}) => {
  const keys = { ...required, ...optional }
  return data => record(data) && Object.keys(required).every(key => Object.hasOwn(data, key)) &&
    Object.entries(data).every(([key, value]) => Object.hasOwn(keys, key) && keys[key](value))
}
function json(value, depth = 0) {
  if (depth > 32) return false
  if (Array.isArray(value)) return value.length <= 10000 && value.every(child => json(child, depth + 1))
  if (record(value)) return Object.entries(value).every(([key, child]) =>
    !['constructor', 'prototype', '__proto__'].includes(key) && json(child, depth + 1))
  return value === null || bool(value) || typeof value === 'string' || Number.isFinite(value)
}
const document = value => record(value) && json(value)
const pathFor = area => path => {
  if (!string(2000)(path) || !path.startsWith('/api/' + area + '/') || /[#\\\r\n]/u.test(path)) return false
  const [pathname] = path.split('?')
  return /^\/api\/(site|admin)\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/u.test(pathname)
}
const id = string()
const byId = fields({ id })
const empty = fields({})
const job = fields({ taskId: id })
const patch = fields({ revision: value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value), patch: value =>
  document(value) && Object.keys(value).length > 0 && Object.values(value).every(item => bool(item) || Number.isFinite(item) || typeof item === 'string') })
const source = value => document(value) && string(160)(value.name) && one('rss', 'web_list', 'json_list', 'x_search', 'mp_account', 'external')(value.kind)
const report = fields({ kind: one('daily', 'weekly', 'monthly'), key: string(12) })
const list = fields({}, { query: string(200), view: one('selected', 'all', 'starred'), topic: id, category: id, sourceId: id,
  limit: integer(1, 100), offset: integer(0, 100000) })
const usage = fields({}, { date: string(10), model: string(300) })
const context = fields({}, { purpose: string(200) })
const bookmark = fields({ id }, { starred: bool, read: bool })
const methods = {
  'site/get': fields({ path: pathFor('site') }),
  'admin/get': fields({ path: pathFor('admin') }),
  'reader/get': empty,
  'bookmark/save': value => bookmark(value) && (Object.hasOwn(value, 'starred') || value.read === true),
  'news/list': list, 'news/search': list, 'news/get': byId, 'topics/list': empty, 'hot/list': empty, 'story/get': byId,
  'reports/list': empty, 'reports/get': report, 'reports/generate': report,
  'sources/list': empty,
  'sources/save': fields({ source }, { revision: integer(1, Number.MAX_SAFE_INTEGER) }),
  'sources/probe': fields({ source }),
  'sources/collect': fields({ sourceId: id }, { limit: integer(1, 100) }),
  'content/import': fields({ sourceId: id, items: values => Array.isArray(values) && values.length > 0 && values.length <= 100 && values.every(document) }),
  'content/list': empty, 'content/diagnose': byId, 'content/reprocess': byId, 'group/reprocess': byId,
  'group/manual': fields({ id, factId: value => value === null || integer(1, 1e9)(value) }),
  'runs/list': empty, 'tasks/get': job, 'tasks/retry': job,
  'receipt/retry': fields({ id: integer(1, 1e12), possibleDuplicateCharge: one(true) }),
  'status/get': empty, 'settings/get': empty, 'settings/save': patch, 'prompts/save': patch,
  'models/list': empty, 'pipeline/get': empty, 'context/preview': context, 'context/usage': usage, 'usage/get': usage,
  'evaluations/list': empty,
  'evaluations/create': fields({ name: string(120), items: values => Array.isArray(values) && values.length > 0 && values.length <= 30 &&
    values.every(item => document(item) && id(item.id) && bool(item.selected)) }),
}
const prefix = obj => Object.fromEntries(Object.entries(obj).map(([name, value]) => ['dsh-news/' + name, value]))
export const newsOperations = prefix(methods)
const article = { id: 'article' }
const sample = { source: { name: 'Fixture', kind: 'external', tier: 'T2' } }
const reportSample = { kind: 'daily', key: '2026-09-16' }
const task = { taskId: 'task' }
const settings = { revision: '0'.repeat(64), patch: { collectEnabled: false } }
export const newsExamples = prefix({
  ...Object.fromEntries(Object.keys(methods).map(key => [key, {}])),
  'site/get': { path: '/api/site/topics' }, 'admin/get': { path: '/api/admin/me' },
  'bookmark/save': { ...article, starred: true }, 'news/get': article, 'story/get': article,
  'reports/get': reportSample, 'reports/generate': reportSample,
  'sources/save': sample, 'sources/probe': sample, 'sources/collect': { sourceId: 'source' },
  'content/import': { sourceId: 'source', items: [{ originalTitle: 'Fixture' }] },
  'content/diagnose': article, 'content/reprocess': article, 'group/reprocess': article, 'group/manual': { ...article, factId: null },
  'tasks/get': task, 'tasks/retry': task, 'receipt/retry': { id: 1, possibleDuplicateCharge: true },
  'settings/save': settings, 'prompts/save': { revision: settings.revision, patch: { prompt: '' } },
  'evaluations/create': { name: 'Fixture', items: [{ ...article, selected: true }] },
})
