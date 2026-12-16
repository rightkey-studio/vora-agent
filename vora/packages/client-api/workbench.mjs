/** Explicit workbench UI endpoints. The existing Host applies domain, revision and actor checks. */
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const text = value => typeof value === 'string' && value.length <= 65536 && !value.includes('\0')
const id = value => text(value) && value.trim().length > 0 && value.length <= 512
const count = value => Number.isSafeInteger(value) && value >= 0
const version = value => count(value) && value > 0
const bool = value => typeof value === 'boolean'
const choice = (...values) => value => values.includes(value)
const array = check => value => Array.isArray(value) && value.length <= 4096 && value.every(check)
const date = value => value === null || (text(value) && /^\d{4}-\d{2}-\d{2}$/u.test(value))
function shape(required = {}, optional = {}) {
  const all = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(all, key) && all[key](value[key]))
}
function json(value, depth = 0) {
  if (depth > 8) return false
  if (record(value)) return Object.keys(value).length <= 128 && Object.entries(value).every(([key, child]) =>
    !['__proto__','prototype','constructor'].includes(key) && json(child, depth + 1))
  if (Array.isArray(value)) return value.length <= 1024 && value.every(child => json(child, depth + 1))
  return value === null || text(value) || bool(value) || Number.isFinite(value)
}
const patch = value => record(value) && json(value) && JSON.stringify(value).length <= 262144
const change = { expectedVersion: version }
const item = { itemId: id, ...change }
const project = { projectId: id, ...change }
const cycle = { cycleId: id, ...change, goal: text, decisions: array(shape({ ...item, action: id })) }
const base = choice('normal', 'issue')
const operations = {}
const examples = {}

function add(name, sample, required, optional) {
  operations['workbench/' + name] = shape(required, optional)
  examples['workbench/' + name] = sample
}

for (const name of ['changes/version','shell/get','today/get','motto/get','advice/get','advice/generate','definitions/get']) add(name, {})
add('space/get', { spaceId: 'a' }, { spaceId: id })
add('items/get', { itemId: 'a' }, { itemId: id })
add('projects/get', { projectId: 'a' }, { projectId: id })
add('cycle/get', {}, {}, { number: version })
add('spaces/create', { name: 'Example', key: 'EX' }, { name: text, key: text }, { brief: text })
add('spaces/set-archived', { spaceId: 'a', expectedVersion: 1, archived: true }, { spaceId: id, ...change, archived: bool })
add('types/create', { name: 'Example', base: 'normal' }, { name: text, base }, { requireVerification: bool, fields: array(patch) })
for (const kind of ['tag', 'executor']) add(kind + 's/create', { label: 'Example' }, { label: text })
add('resolutions/create', { label: 'Example', outcome: 'achieved', appliesTo: 'work' },
  { label: text, outcome: choice('achieved','not_achieved'), appliesTo: choice('normal','issue','work','any') })
for (const kind of ['space','type','tag','executor','resolution']) {
  const key = kind + 'Id'
  add(kind + 's/update', { [key]: 'a', expectedVersion: 1, patch: {} }, { [key]: id, ...change, patch })
}
add('settings/update', { expectedVersion: 1, patch: {} }, { ...change, patch })
const draft = { cycleId: 'a', expectedVersion: 1, goal: '', decisions: [] }
add('cycle/save-draft', { ...draft, expectedRevision: 0 }, { ...cycle, expectedRevision: count })
add('cycle/confirm', { ...draft, goal: null }, { ...cycle, goal: value => value === null || text(value) })
const sample = { projectId: 'a', expectedVersion: 1 }
add('projects/set-status', { ...sample, status: 'active' }, { ...project, status: choice('active','paused','done') })
add('projects/set-target-date', { ...sample, targetDate: null }, { ...project, targetDate: date })
const entry = { itemId: 'a', expectedVersion: 1 }
add('items/set-planned-date', { ...entry, plannedDate: null }, { ...item, plannedDate: date })
add('items/set-priority', { ...entry, priority: 1 }, { ...item, priority: n => count(n) && n <= 4 })
add('items/set-status', { ...entry, status: 'doing' }, { ...item, status: choice('todo','doing','verify','done') }, { resolutionId: id })
add('items/review', { ...entry, result: 'pass', method: 'review' }, { ...item, result: choice('pass','fail'), method: choice('device','review') }, { rootCause: text })
add('items/check-step', { ...entry, checklistItemId: 'b', done: true }, { ...item, checklistItemId: id, done: bool })

export const workbenchOperations = Object.freeze(operations)
export const workbenchExamples = Object.freeze(examples)
