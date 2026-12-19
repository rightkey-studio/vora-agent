/** 技能地图 page operations. Field names are fixed here; the App validates every value range again. */
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(fields, key) && fields[key](value[key]))
}
const text = limit => value => typeof value === 'string' && value.length <= limit && !value.includes('\0')
const nonEmpty = limit => value => text(limit)(value) && value.trim().length > 0
const bool = value => typeof value === 'boolean'
const agent = value => ['claude', 'agents', 'vora', 'codex', 'cursor', 'gemini', 'openclaw'].includes(value)
const names = value => Array.isArray(value) && value.length > 0 && value.length <= 2000 && value.every(v => typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.includes('\0'))
const tags = value => Array.isArray(value) && value.length <= 100 && value.every(text(200))
const agents = value => Array.isArray(value) && value.length <= 16 && value.every(agent)
const none = shape()
const marks = shape({}, {
  purpose: text(200),
  owner: text(200),
  note: text(5000),
  tags,
  addTag: text(200),
})
const settings = shape({}, {
  projectRoots: text(4096),
  ownOrgs: text(4096),
})

export const skillMapOperations = {
  'skill-map/map/get': none,
  'skill-map/map/scan': none,
  'skill-map/updates/check': none,
  'skill-map/progress/get': none,
  'skill-map/trash/list': none,
  'skill-map/settings/get': none,
  'skill-map/settings/update': shape({ values: settings }),
  'skill-map/skills/text': shape({ path: nonEmpty(4096) }),
  'skill-map/marks/save': shape({ ids: names, set: marks }),
  'skill-map/skills/place': shape({ ids: names, agent, on: bool }),
  'skill-map/skills/remove': shape({ ids: names }),
  'skill-map/skills/upgrade': shape({ ids: names }),
  'skill-map/trash/restore': shape({ id: nonEmpty(200) }),
  'skill-map/source/probe': shape({ source: nonEmpty(2000) }),
  'skill-map/skills/install': shape({ id: nonEmpty(200), names, agents }),
}

export const skillMapExamples = {
  'skill-map/map/get': {},
  'skill-map/map/scan': {},
  'skill-map/updates/check': {},
  'skill-map/progress/get': {},
  'skill-map/trash/list': {},
  'skill-map/settings/get': {},
  'skill-map/settings/update': { values: { projectRoots: '~/github', ownOrgs: 'my-org' } },
  'skill-map/skills/text': { path: '~/.agents/skills/demo' },
  'skill-map/marks/save': { ids: ['demo'], set: { note: '测试备注', tags: ['开发'] } },
  'skill-map/skills/place': { ids: ['demo'], agent: 'vora', on: true },
  'skill-map/skills/remove': { ids: ['demo'] },
  'skill-map/skills/upgrade': { ids: ['demo'] },
  'skill-map/trash/restore': { id: 'trash_1' },
  'skill-map/source/probe': { source: 'owner/repo' },
  'skill-map/skills/install': { id: 'stage_1', names: ['demo'], agents: ['claude', 'vora'] },
}
