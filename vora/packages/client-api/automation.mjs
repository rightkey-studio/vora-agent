/** Window-safe scheduling, team and progress requests. Host resolves all session identities. */
const string = value => typeof value === 'string' && value.length <= 65536 && value.trim().length > 0 && !value.includes('\0')
const id = value => string(value) && value.length <= 512
const integer = value => Number.isSafeInteger(value) && value >= 0
const flag = value => typeof value === 'boolean'
const one = (...items) => value => items.includes(value)
const fields = (required, optional = {}) => {
  const checks = { ...required, ...optional }
  return value => value != null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(checks, key) && checks[key](value[key]))
}
const time = value => id(value) && /^([01]\d|2[0-3]):[0-5]\d$/u.test(value)
const local = { time, time_zone: id }
const weekdays = values => Array.isArray(values) && values.length >= 1 && values.length <= 7 &&
  values.every(day => integer(day) && day >= 1 && day <= 7) && new Set(values).size === values.length
const timing = value => [
  fields({ kind: one('after'), after_seconds: n => integer(n) && n > 0 }),
  fields({ kind: one('every'), every_seconds: n => integer(n) && n >= 60 }),
  fields({ kind: one('at'), at: n => id(n) && Number.isFinite(Date.parse(n)) }),
  fields({ kind: one('daily'), daily: fields(local) }),
  fields({ kind: one('weekly'), weekly: fields({ ...local, weekdays }) }),
  fields({ kind: one('cron'), cron: fields({ expression: id, time_zone: id }) }),
  fields({ kind: one('rrule'), rrule: string }),
].some(check => check(value))
const chat = { chatId: id }
const key = { id }
const versioned = { ...key, expectedUpdatedAt: value => value === null || id(value) }
const target = value => fields({ kind: one('session'), chatId: id })(value) ||
  fields({ kind: one('new', 'new_once') }, { workspaceId: id })(value)
const edit = { title: id, prompt: string, timing, target }
const goal = { ...chat, id, revision: integer }
const steps = value => Array.isArray(value) && value.length > 0 && value.length <= 16 && value.every(string)

/** Operation allowlist used by the main process and the Host. */
export const operations = {
  'automation/list': fields({}),
  'automation/create': fields(edit),
  'automation/edit': fields({ ...versioned, patch: value => fields({}, { ...edit, active: flag })(value) && Object.keys(value).length > 0 }),
  'automation/run': fields(key),
  'automation/delete': fields(versioned),
  'automation/execution': fields({ id, messageId: id }, { before: id }),
  'automation/history': fields(key, { before: id }),
  'automation/progress': fields(chat),
  'automation/job/kill': fields({ ...chat, jobId: id }),
  'automation/job/output': fields({ ...chat, jobId: id }),
  'automation/plan': fields({ ...chat, enabled: flag }),
  'automation/team': fields({ ...chat, enabled: flag }),
  'automation/team/create': fields({ ...chat, subject: id, description: string }),
  'automation/team/update': fields({ ...chat, taskId: id, revision: integer, action: one('claim', 'release', 'complete', 'reopen', 'delete') }),
  'automation/delegate': fields({ ...chat, label: id, prompt: string }),
  'automation/interrupt': fields({ ...chat, childId: id }),
  'automation/goal/create': fields({ ...chat, objective: string }),
  'automation/goal/change': fields({ ...goal, action: one('pause', 'resume', 'complete', 'clear') }),
  'automation/workflow': fields({ ...chat, title: id, steps }),
  'automation/workflow/resume': fields({ ...chat, runId: id }),
}

const sample = { chatId: 'task' }
const version = { id: 'a', expectedUpdatedAt: null }
/** Valid payloads for each transport contract test. */
export const examples = {
  'automation/list': {},
  'automation/create': { title: '例行检查', prompt: '查看进度', timing: { kind: 'after', after_seconds: 60 }, target: { kind: 'session', ...sample } },
  'automation/edit': { ...version, patch: { active: false } },
  'automation/run': { id: 'a' },
  'automation/delete': version,
  'automation/history': { id: 'a' },
  'automation/execution': { id: 'a', messageId: 'b' },
  'automation/progress': sample,
  'automation/job/kill': { ...sample, jobId: 'job' },
  'automation/job/output': { ...sample, jobId: 'job' },
  'automation/plan': { ...sample, enabled: true },
  'automation/team': { ...sample, enabled: true },
  'automation/team/create': { ...sample, subject: '检查', description: '查看进度' },
  'automation/team/update': { ...sample, taskId: 'a', revision: 1, action: 'claim' },
  'automation/delegate': { ...sample, prompt: '查看进度', label: '检查' },
  'automation/interrupt': { ...sample, childId: 'a' },
  'automation/goal/create': { ...sample, objective: '完成检查' },
  'automation/goal/change': { ...sample, id: 'a', revision: 1, action: 'pause' },
  'automation/workflow': { ...sample, title: '检查', steps: ['查看进度'] },
  'automation/workflow/resume': { ...sample, runId: 'a' },
}
