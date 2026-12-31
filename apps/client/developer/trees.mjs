/** What the developer tools list, as the rows of ../context/Tree.jsx. */
import { engineName } from '../../../packages/partners/core/engine/engine-names.js'
import { count, share } from '../context/words.mjs'

/** A path of this user as people write it. */
export const homely = path => path.replace(/^(?:\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)(?=[\\/]|$)/, '~')

/**
 * A conversation there is, whoever has it.
 * @typedef {object} Talk
 * @property {string} id
 * @property {string} [chatId] - or `groupId`, where `who` speaks.
 * @property {string} [groupId]
 * @property {string | null} who - the partner.
 * @property {string} name
 * @property {string} where
 * @property {string | null} projectId
 * @property {string | null} fromGroup - the group that handed it out.
 * @property {object | null} usage - what its last message was counted at.
 * @property {number} at
 */

/** @returns {Talk[]} every conversation, the latest first. `counted` holds what was only counted when it was asked for. */
export function talksOf({ partners, tasks, groups, latest }, counted, t) {
  const names = Object.fromEntries(partners.map(row => [row.id, row.name]))
  const usageOf = chatId => latest.chats[chatId] ?? counted[chatId] ?? null
  return [
    ...partners.filter(row => row.preview || latest.chats[row.id]).map(row => ({ id: row.id, chatId: row.id, who: row.id, name: row.name, where: t.single, projectId: null, fromGroup: null, usage: usageOf(row.id), at: row.updatedAt })),
    ...tasks.filter(row => row.preview || latest.chats[row.id]).map(row => ({
      id: row.id, chatId: row.id, who: row.partner?.id ?? null, name: row.title || t.plain, where: row.group?.name ?? row.errand?.groupName ?? (row.project ? t.project(row.project.name) : t.plain),
      projectId: row.project?.id ?? null, fromGroup: row.group?.id ?? null, usage: usageOf(row.id), at: row.updatedAt,
    })),
    ...latest.groups.flatMap(({ groupId, partnerId, usage }) => {
      const group = groups.find(row => row.id === groupId)
      return group && names[partnerId] ? [{ id: groupId + partnerId, groupId, who: partnerId, name: t.inGroup(names[partnerId], group.name), where: group.name, projectId: null, fromGroup: null, usage, at: usage.at }] : []
    }),
  ].sort((a, b) => b.at - a.at)
}

const branch = (id, t, icon, children, more) => ({ id, name: t.boxes[id][0], about: t.boxes[id][1], icon, children: children.length ? children : undefined, value: children.length ? t.items(children.length) : t.none, ...more })
const fact = (label, value) => value ? [[label, value]] : []
/** The rows of some kinds that can be changed (../context/sources.mjs), each with the explanation of its kind. */
const taken = (sources, kinds) => kinds.flatMap(kind => (sources[kind] ?? []).flat().filter(row => row.text !== undefined).map(row => ({ help: kind, ...row })))

/** @param {{ t: object, ago: (at: number) => string, look: (talk: Talk) => void, faceOf: (id: string) => object }} show */
function talkRow(talk, { t, ago, look, faceOf }, more) {
  const { usage } = talk
  return {
    id: 'talk-' + talk.id, name: more?.name ?? talk.name, face: talk.who ? faceOf(talk.who) : undefined, icon: talk.who ? undefined : 'message', value: usage ? usage.window ? share(usage.used, usage.window) : count(usage.used) : '',
    facts: [[t.where, talk.where], ...fact(t.engine, usage && engineName(usage.engine)), ...fact(t.size, usage && (usage.window ? t.ofWindow(count(usage.used), count(usage.window)) : count(usage.used))), [t.last, ago(talk.at)], ...more?.facts ?? []],
    action: { label: t.open, run: () => look(talk) },
  }
}
const talkBranch = (id, talks, show, more) => branch(id, show.t, 'chat', talks.map(talk => talkRow(talk, show, more?.(talk))), { value: talks.length ? show.t.talks(talks.length) : show.t.none })

/** What a skill is called by its home. */
export const homeName = (home, t) => ({ agent: () => home.name ? t.homes.agent(home.name) : t.homes.shared, partner: () => t.homes.partner(home.name), project: () => t.homes.project(home.name), app: () => t.homes.app })[home.kind]()

/**
 * A skill where it is kept.
 * @param {object} home - of `skills/list`.
 * @param {object} skill
 * @param {{ t: object, homes: object[], users?: Map<string, string[]> | null, files: { read: Function, write: Function } }} at - `users` names who has it, by its folder; null while that is read.
 */
function skillRow(home, skill, { t, homes, users, files }) {
  const others = skill.others.map(id => homes.find(row => row.id === id)).filter(Boolean).map(row => homeName(row, t))
  const names = users?.get(skill.real)
  const who = home.kind === 'project' ? t.inProject : home.kind === 'partner' ? home.name : users === undefined ? null : users ? names?.join(t.comma) || t.nobody : t.reading
  return {
    id: skill.dir, name: skill.name, change: home.kind === 'app' ? 'vora' : 'file', path: homely(skill.dir) + '/SKILL.md', warn: skill.problems.length ? t.problems[skill.problems[0]] : undefined,
    facts: [...fact(t.who, who), ...fact(t.link, skill.real !== skill.dir && homely(skill.real)), ...skill.problems.map(id => [t.problem, id === 'differs' ? t.differsFrom(others) : t.undescribedNote])],
    read: () => files.read(skill.dir), ...(home.kind === 'app' ? {} : { write: (text, revision) => files.write(skill.dir, text, revision) }),
  }
}
const brokenRow = (row, t) => ({ id: row.dir, name: row.name, path: homely(row.dir), warn: t.problems.broken, facts: [[t.problem, t.brokenNote(homely(row.target))]] })
export const homeRows = (home, at) => [...home.skills.map(skill => skillRow(home, skill, at)), ...home.broken.map(row => brokenRow(row, at.t))]

/** The skill a partner has under this name: by its file where the engine says it, else the only one there is. */
export function skillOf(row, homes, partnerId) {
  const all = homes.flatMap(home => home.skills.map(skill => ({ home, skill })))
  const dir = row.path?.replace(/[\\/]SKILL\.md$/, ''), at = dir && all.find(({ skill }) => skill.dir === dir || skill.real === dir)
  if (at || dir) return at ?? null
  const named = all.filter(({ home, skill }) => skill.name === row.name && (row.origin === 'own' ? home.ownerId === partnerId : row.origin === 'product' ? home.kind === 'app' : home.kind === 'agent'))
  return new Set(named.map(({ skill }) => skill.real)).size === 1 ? named[0] : null
}

/**
 * @param {object} data - `partner`, its `sources`, `memory`, `skills`, `apps`, `connectors` and `folder`, null while they are read; `homes` of the skills.
 * @param {object} show - see `talkRow`, with `system`, the abilities Vora itself gives.
 * @param {object} act - `memory(entry, text)`, `ability(kind, id, value)`, `reveal()` and `files`.
 */
export function partnerTree({ partner, sources, memory, skills, apps, connectors, folder, homes, talks }, show, act) {
  const { t, words, system } = show, place = page => ({ to: 'partner', id: partner.id, page, label: words.places[page] }), scope = t.onlyPartner(partner.name)
  const rules = taken(sources, ['identity', 'memory-rules', 'task-rules']).filter(row => !row.only || row.only === partner.kind)
  const switched = (kind, row, label) => ({ id: kind + '-' + row.id, name: row.name, change: 'set', scope, place: place('capabilities'), value: t.states[row.enabled ? 'on' : 'off'], facts: [[t.kind, label], ...fact(t.about, row.description)], choices: ['off', 'on'].map(value => ({ value, label: t.states[value] })), chosen: row.enabled ? 'on' : 'off', choose: value => act.ability(kind, row.id, value === 'on') })
  const abilities = [
    ...(partner.system ? system.map(({ id, name, sub }) => ({ id: 'system-' + id, name, change: 'set', scope, place: place('capabilities'), value: t.states[partner.system[id]], facts: [[t.kind, t.system], [t.about, sub]], choices: ['off', 'ask', 'always'].map(value => ({ value, label: t.states[value] })), chosen: partner.system[id], choose: value => act.ability('system', id, value) })) : []),
    ...(apps ?? []).map(row => switched('app', row, t.app)), ...(connectors ?? []).map(row => switched('connector', row, t.connected)),
  ]
  const known = (skills ?? []).map(row => {
    const at = homes && skillOf(row, homes, partner.id), more = { ...(row.enabled ? {} : { value: t.off }), place: place('capabilities') }
    return at ? { ...skillRow(at.home, at.skill, { t, homes, files: act.files }), ...more, id: row.origin + row.name } : { id: row.origin + row.name, name: row.name, change: 'auto', text: row.description, path: row.path ? homely(row.path) : undefined, ...more }
  })
  const root = folder && homely(folder.path)
  return [
    branch('profile', t, 'user', taken(sources, ['name', 'job-title', 'description', 'soul'])),
    branch('rules', t, 'shield', rules),
    branch('memory', t, 'memory', (memory?.entries ?? []).map(entry => ({ id: entry.filename, name: entry.title, text: entry.body, change: 'set', scope: words.scopes.noted, path: (root ? root + '/' : '') + 'memories/' + entry.filename, place: place('memory'), save: text => act.memory(entry, text) })), memory?.enabled === false ? { value: t.off } : undefined),
    branch('skills', t, 'puzzle', known, skills ? undefined : { value: '' }),
    branch('abilities', t, 'tool', abilities),
    talkBranch('talks', talks.filter(talk => talk.who === partner.id), show, talk => ({ name: talk.chatId === partner.id ? t.single : talk.groupId ? talk.where : talk.name })),
    ...(root ? [branch('folder', t, 'folder', [['SOUL.md', 'soul'], ['memories/MEMORY.md', 'index'], ['memories', 'memories'], ['skills', 'skills'], ['workspace', 'workspace']].map(([name, about]) => ({ id: name, name, facts: [[t.about, t.files[about]]], path: `${root}/${name}` })), { value: undefined, path: root, action: { label: t.reveal, run: act.reveal } })] : []),
  ]
}

/** @param {object} data - `project`, `guides` and `touched` (path → talks), null while they are read. */
export function projectTree({ project, guides, touched, homes, talks }, show, act) {
  const { t, words, faceOf } = show, mine = talks.filter(talk => talk.projectId === project.id), files = [...(touched ?? new Map())]
  return [
    branch('guide', t, 'note', (guides ?? []).map(act.guide), guides ? undefined : { value: '' }),
    branch('linked', t, 'user', project.partners.map(partner => ({ id: partner.id, name: partner.name, face: faceOf(partner.id), facts: fact(t.job, show.jobOf(partner.id)), value: show.jobOf(partner.id), place: { to: 'partner', id: partner.id, page: 'environment', label: words.places.environment } }))),
    talkBranch('talks', mine, show, talk => ({ facts: fact(t.changed, files.filter(([, by]) => by.includes(talk)).map(([file]) => file.split(/[\\/]/).at(-1)).join(t.comma)) })),
    // An engine that does not say what it changed leaves nothing to list.
    ...(files.length ? [branch('touched', t, 'code', files.map(([file, by]) => ({ id: file, name: file, value: t.talks(by.length), facts: [[t.by, by.map(talk => talk.name).join(t.comma)]] })))] : []),
    branch('projectSkills', t, 'puzzle', (homes ?? []).filter(home => home.kind === 'project' && home.ownerId === project.id).flatMap(home => homeRows(home, { t, homes, files: act.files })), homes ? undefined : { value: '' }),
    branch('folders', t, 'folder', project.folders.map(folder => ({ id: folder.path, name: folder.name, path: homely(folder.path) }))),
  ]
}

/** @param {object} data - `group`, `prompts` as parts, and everything of the shell's words on groups in `labels`. */
export function groupTree({ group, projects, prompts, talks, labels }, show, act) {
  const { t, words, faceOf, look } = show, place = { to: 'group', id: group.id, label: words.places.group }, set = (id, name, value, more) => ({ id, name, value, facts: [[t.now, value]], change: 'set', place, ...more })
  const answers = group.answers === 'one' ? group.members.find(member => member.id === group.answererId)?.name : group.answers === 'mentioned' ? labels.onlyMentioned : labels.everyone
  const works = projects.filter(project => group.projectIds.includes(project.id)).map(project => project.name).join(t.comma)
  return [
    branch('group', t, 'group', [{ id: 'name', name: t.name, value: group.name, text: group.name, short: true, change: 'set', place, save: act.rename }, ...(group.goal ? [{ id: 'goal', name: t.goal, change: 'auto', text: group.goal }] : []), set('projects', t.projects, works || t.noProjects)]),
    branch('members', t, 'user', group.members.map(({ id, name }) => {
      const spoke = talks.find(talk => talk.groupId === group.id && talk.who === id)
      return { id, name, face: faceOf(id), value: show.jobOf(id), facts: fact(t.job, show.jobOf(id)), place: { to: 'partner', id, page: 'profile', label: words.places.profile }, ...(spoke ? { action: { label: t.open, run: () => look(spoke) } } : {}) }
    })),
    branch('speaking', t, 'shield', prompts),
    branch('settings', t, 'settings', [
      set('who', labels.who, answers, { about: labels.whoHelp }), set('busy', labels.busy, group.waitMinutes ? labels.within(group.waitMinutes) : labels.atOnce, { about: labels.busyHelp }),
      set('most', labels.most, labels.upTo(group.maxSpeakers), { about: labels.mostHelp }),
    ]),
    talkBranch('handed', talks.filter(talk => talk.fromGroup === group.id), show),
  ]
}

const PROMPTS = { me: 'user', everyone: 'group', vora: 'sparkles', chat: 'tool', group: 'chat', background: 'schedule' }
/** The words sent to models, by who gets them. `parts(group)` are the prompts of the app of that group. */
export function promptPlaces(sources, parts, t) {
  const rules = taken(sources, ['identity', 'memory-rules', 'task-rules'])
  const rows = { me: taken(sources, ['profile']).map(row => ({ ...row, help: row.help ?? 'profile' })), everyone: rules.filter(row => !row.only), vora: rules.filter(row => row.only), chat: parts('chat'), group: parts('group'), background: parts('background') }
  return Object.entries(PROMPTS).map(([id, icon]) => ({ id, icon, name: t.prompts[id][0], note: t.prompts[id][1], rows: rows[id] })).filter(place => place.rows.length)
}
