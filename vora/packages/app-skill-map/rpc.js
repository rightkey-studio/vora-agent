// The Client's channel to the Host. Every payload is checked here: the
// browser is a process boundary.
import { AGENTS, presentSettings, readStoredSettings, validateSettings, writeSettings } from './paths.js'
import { SkillMapError } from './service.js'

const bad = (message) => { throw new SkillMapError('bad-request', message) }
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function fields(raw, endpoint, allowed) {
  if (!isObject(raw)) bad(`${endpoint} 的参数必须是对象`)
  const extra = Object.keys(raw).find((key) => !allowed.includes(key))
  if (extra !== undefined) bad(`${endpoint} 不接受参数 ${extra}`)
  return raw
}
const text = (value, name, max) => (typeof value === 'string' && value.trim() && value.length <= max ? value : bad(`${name} 不对`))
const names = (value, name) => (Array.isArray(value) && value.length > 0 && value.length <= 2000 && value.every((v) => typeof v === 'string' && v && v.length <= 200) ? value : bad(`${name} 不对`))
const optionalText = (value, name, max) => (value === undefined ? undefined : typeof value === 'string' && value.length <= max ? value : bad(`${name} 不对`))

function marks(raw) {
  const set = isObject(raw) ? raw : bad('标记内容不对')
  const allowed = ['purpose', 'owner', 'note', 'tags', 'addTag']
  if (Object.keys(set).some((key) => !allowed.includes(key))) bad('标记内容不对')
  if (set.tags !== undefined && !(Array.isArray(set.tags) && set.tags.length <= 100 && set.tags.every((t) => typeof t === 'string' && t.length <= 200))) bad('标签不对')
  return { purpose: optionalText(set.purpose, '用途', 200), owner: optionalText(set.owner, '归属', 200), note: optionalText(set.note, '备注', 5000), tags: set.tags, addTag: optionalText(set.addTag, '标签', 200) }
}

export function createRpcHandler(map, settings = null) {
  const ownSettings = settings ?? {
    get: () => presentSettings(readStoredSettings(map.dataDir)),
    async update(raw) {
      let next
      try { next = validateSettings(raw) } catch (error) { bad(error.message) }
      const prev = readStoredSettings(map.dataDir)
      const rootsChanged = (prev.projectRoots ?? '') !== next.projectRoots
      writeSettings(map.dataDir, next)
      const nextMap = rootsChanged ? await map.scan() : await map.map()
      return { ...presentSettings(next), map: nextMap }
    },
  }
  async function dispatch(endpoint, raw) {
    switch (endpoint) {
      case 'map/get': fields(raw, endpoint, []); return map.map()
      case 'map/scan': fields(raw, endpoint, []); return map.scan()
      case 'updates/check': fields(raw, endpoint, []); return map.checkUpdates()
      case 'progress/get': fields(raw, endpoint, []); return map.progress()
      case 'trash/list': fields(raw, endpoint, []); return map.trashList()
      case 'settings/get': fields(raw, endpoint, []); return ownSettings.get()
      case 'settings/update': { const p = fields(raw, endpoint, ['values']); return ownSettings.update(p.values) }
      case 'skills/text': { const p = fields(raw, endpoint, ['path']); return map.text({ path: text(p.path, '路径', 4096) }) }
      case 'marks/save': { const p = fields(raw, endpoint, ['ids', 'set']); return map.saveMarks({ ids: names(p.ids, '技能'), set: marks(p.set) }) }
      case 'skills/place': {
        const p = fields(raw, endpoint, ['ids', 'agent', 'on'])
        if (!AGENTS.some((a) => a.id === p.agent)) bad('没有这个 Agent')
        if (typeof p.on !== 'boolean') bad('装还是移除不明确')
        return map.place({ ids: names(p.ids, '技能'), agent: p.agent, on: p.on })
      }
      case 'skills/remove': { const p = fields(raw, endpoint, ['ids']); return map.remove({ ids: names(p.ids, '技能') }) }
      case 'skills/upgrade': { const p = fields(raw, endpoint, ['ids']); return map.upgrade({ ids: names(p.ids, '技能') }) }
      case 'trash/restore': { const p = fields(raw, endpoint, ['id']); return map.restore({ id: text(p.id, '移除记录', 200) }) }
      case 'source/probe': { const p = fields(raw, endpoint, ['source']); return map.probe({ source: text(p.source, '来源', 2000) }) }
      case 'skills/install': {
        const p = fields(raw, endpoint, ['id', 'names', 'agents'])
        const agents = Array.isArray(p.agents) && p.agents.every((id) => AGENTS.some((a) => a.id === id)) ? p.agents : bad('Agent 不对')
        return map.install({ id: text(p.id, '查找结果', 200), names: names(p.names, '技能'), agents })
      }
      default: bad(`没有 ${endpoint} 这个操作`)
    }
  }
  return async (endpoint, raw, signal) => {
    try {
      signal?.throwIfAborted()
      return { ok: true, value: await dispatch(endpoint, raw) }
    } catch (error) {
      if (signal?.aborted) return { ok: false, error: { code: 'aborted', message: '请求已取消', details: { issues: [] } } }
      // The map's own failures are written for people; a system error's message is English and names internal paths.
      const own = error instanceof SkillMapError || /[一-鿿]/.test(error?.message ?? '')
      const message = own ? error.message : error?.code ? `读写文件没成功（${error.code}）` : '没有完成，再试一次'
      // The connection rejects a failure whose details lack the issues array (KB-021).
      return { ok: false, error: { code: error instanceof SkillMapError ? error.code : 'failed', message, details: { issues: [] } } }
    }
  }
}
