// What the page derives from the Host's map: states, filters, search ranking and per-viewer preferences.

const CHANNEL = '/dsh-skill-map'

export class SkillMapRequestError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'SkillMapRequestError'
    this.code = code
  }
}

export function createCall(rpc) {
  // The connection carries an object payload, never undefined.
  return async function call(endpoint, payload = {}, signal) {
    const result = await rpc.call(CHANNEL, endpoint, payload ?? {}, signal)
    if (result?.ok === true) return result.value
    if (result?.ok === false) throw new SkillMapRequestError(result.error?.message || '没有完成，再试一次', result.error?.code)
    throw new SkillMapRequestError('技能地图没有回应，再试一次', 'invalid-response')
  }
}

export const installed = (s) => s.agents.length > 0
// Unknown source: installed, yet neither an install record nor any copy committed to git.
export const orphan = (s) => installed(s) && !s.source && !s.copies.some((c) => c.git?.tracked)
const lacks = (s) => s.copies.some((c) => c.update?.missing)

// Marks the map adds before handing skills to the stage, which reads `orphan`.
export function prepare(data) {
  for (const s of data.skills) s.orphan = orphan(s)
  return data
}

export const STATES = [
  { id: 'installed', label: '已安装', test: installed },
  { id: 'idle', label: '只在项目里', test: (s) => !installed(s) },
  { id: 'vora', label: 'Vora Agent 能用', test: (s) => s.vora },
  { id: 'differ', label: '内容不一致', test: (s) => s.variants > 1 },
  { id: 'orphan', label: '来源不明', test: (s) => s.orphan },
  { id: 'blank', label: '还没备注', test: (s) => !s.note },
  { id: 'behind', label: '有更新', test: (s) => s.update === 'behind' },
  { id: 'gone', label: '上游已移除', test: (s) => s.update === 'gone' },
  { id: 'lack', label: '缺文件', test: lacks },
]
// Update states appear only after a check, so a 0 is never read as "all current".
export function states(data) {
  return STATES.filter(({ id }) => {
    if (['behind', 'gone', 'lack'].includes(id) && !data.checkedAt) return false
    if (id === 'lack') return data.skills.some(lacks)
    return true
  })
}

export const otherKey = (groupKey) => (groupKey === 'purpose' ? 'owner' : 'purpose')
const TESTS = {
  state: (s, v) => STATES.find((x) => x.id === v).test(s),
  agent: (s, v) => s.agents.includes(v),
  facet: (s, v, groupKey) => s[otherKey(groupKey)] === v,
}

// The three filter groups stack. A group's own counts skip it, so a number is what clicking it leaves.
export function passes(s, { filter, query, groupKey }, skip) {
  if (!Object.keys(TESTS).every((k) => k === skip || !filter[k] || TESTS[k](s, filter[k], groupKey))) return false
  return !query || [s.name, s.note, s.description, s.purpose, s.owner, ...s.tags, ...s.projects].join(' ').toLowerCase().includes(query)
}
export const count = (data, view, kind, value) => data.skills.filter((s) => passes(s, view, kind) && TESTS[kind](s, value, view.groupKey)).length

export const summary = (s) => s.note || s.description || '还没有说明'

// Name starts first, then a word in the name, then anywhere in the name, then the note.
export function searchHits(data, view) {
  const q = view.query
  if (!q) return []
  const rank = (s) => { const n = s.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes('-' + q) ? 1 : n.includes(q) ? 2 : s.note.toLowerCase().includes(q) ? 3 : 4 }
  return data.skills.filter((s) => passes(s, view)).sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length).slice(0, 30)
}

// Per-viewer conveniences; storage may be unavailable.
const PREFS = 'dsh-skill-map:prefs'
export function readPrefs() {
  try {
    const value = JSON.parse(window.localStorage.getItem(PREFS) ?? 'null')
    return {
      view: value?.view === 'mind' ? 'mind' : 'hex',
      groupKey: value?.groupKey === 'owner' ? 'owner' : 'purpose',
      agents: Array.isArray(value?.agents) ? value.agents.filter((a) => typeof a === 'string') : ['claude', 'vora'],
    }
  } catch {
    return { view: 'hex', groupKey: 'purpose', agents: ['claude', 'vora'] }
  }
}
export function storePrefs(prefs) {
  try { window.localStorage.setItem(PREFS, JSON.stringify(prefs)) }
  catch { /* The choice still holds for this session. */ }
}

export const called = (names) => (names.length > 1 ? `${names.length} 个技能` : names[0])
