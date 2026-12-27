// Partners opening groups by themselves (docs/group-chat, 伙伴自己拉群): the
// `group_open` tool, what the user sees of it, and what it does. Whether the
// user is asked first, and what an answer does, is the same for every ability
// (system/requests.js).
import { DUTY_MAX, GOAL_MAX, REASON_MAX } from '../board/limits.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { PartnerError } from '../partners/errors.js'
import { GROUP_NAME_MAX } from '../partners/schema.js'
import { alike, named, packed, saidOf } from '../system/matter.js'
import { roleOf } from './context.js'

const RESTING = new Set(['paused', 'archived'])
const ROLE_MAX = 60
const LISTED = 30
const cut = (text, max) => [...text.trim()].slice(0, max).join('')

/** @implements {import('../system/requests.js').Provided} */
export class GroupOpening {
  /**
   * @param {{ store: import('./store.js').GroupStore, conductor: import('../engine/conductor.js').PartnerConductor, coordinator: import('./coordinator.js').GroupCoordinator, requests: import('../system/requests.js').SystemRequests }} options
   */
  constructor({ store, conductor, coordinator, requests }) {
    Object.assign(this, { store, conductor, coordinator, requests })
    this.db = store.db
    requests.provide('groups', this)
  }

  get registry() { return this.conductor.registry }

  // ── what is asked for, and doing it ──

  // Those who can come now; the others are left out of what the user sees and of the group.
  present({ members }) {
    return members.flatMap(({ id, duty }) => {
      const row = this.db.one("SELECT display_name, status FROM partner_profiles WHERE id = ? AND status != 'deleting'", id)
      return row && !RESTING.has(row.status) ? [{ id, name: row.display_name, duty }] : []
    })
  }

  possible(request) { return this.present(request).length > 0 }

  /** `groupId` names the group to bring them into, null for a new one; `projectName` is the project the new group will belong to. */
  shown(request) {
    const { groupId, name, goal, reason, projectId } = request
    return { groupId, name, goal, reason, projectName: this.placeOf(projectId)?.name ?? null, members: this.present(request) }
  }

  grant(request) {
    const members = this.present(request)
    const { group, announce } = this.coordinator.openFor({ ...request, members, projectId: this.placeOf(request.projectId)?.id ?? null })
    return { made: { kind: 'group', id: group.id }, name: group.name, text: grantedText(request, group, members, request.members.length - members.length), announce }
  }

  refused({ name }) { return `用户没有同意拉群「${quoteReference(name)}」。用户没有再说话之前不要再提拉群。自己能做的接着做；缺了别人做不下去，就告诉用户缺什么，然后结束这一轮。` }

  gone({ name }) { return `没有拉成群「${quoteReference(name)}」：想拉的伙伴现在都暂停或删除了。自己能做的接着做；缺了别人做不下去，就告诉用户，然后结束这一轮。` }

  // ── the tool ──

  // Whom a partner may bring in, for the description of its tool.
  roster(partnerId) {
    return this.registry.list().filter(partner => partner.id !== partnerId && !RESTING.has(partner.status)).slice(0, LISTED)
  }

  tools(state) {
    const others = this.roster(state.partnerId)
    const places = this.registry.partnerProjects(state.partnerId)
    const lines = others.map(partner => `- ${partner.name}${roleOf(partner) ? `：${shortened(roleOf(partner), ROLE_MAX)}` : ''}`).join('\n')
    return [tool('group_open', `拉一个群，和别的伙伴一起做完用户交代给你的一件事；你是负责人，用户也在群里。只在这件事要两位以上一起做时用，自己能做完就不拉。已经为这件事拉过群，就用 group 往里加人。拉好以后目标和分工会自动发到群里，大家在群里推进。你还不能自己拉群时，用户会看到一张请求卡片，这时说一句想拉谁、等 TA 点「允许」，就结束这一轮。${lines ? `\n现在能拉的伙伴：\n${lines}` : '\n现在没有能拉的伙伴。'}`, {
      members: { type: 'array', description: '要拉的伙伴和各自做什么。你自己不用写，除非你也要在群里做一部分', items: { type: 'object', properties: { name: { type: 'string', description: '伙伴的名字' }, duty: { type: 'string', description: 'TA 做什么、交出什么；要等别人先做完的，写明等谁' } }, required: ['name', 'duty'], additionalProperties: false } },
      reason: { type: 'string', description: '为什么要 TA 们一起做，一句话，给用户看' },
      name: { type: 'string', description: `群名，就是这件事的标题，不超过 ${GROUP_NAME_MAX} 个字。新拉群时必填` },
      goal: { type: 'string', description: '完成标准：做到什么算完。只写用户说过的，不要自己加要求。新拉群时必填' },
      quotes: { type: 'array', items: { type: 'string' }, description: '用户交代这件事时说的原话，每句照抄开头十几个字就行，整句会自动带进群。只写和这件事有关的，别的私事不要带' },
      group: { type: 'string', description: '往已经为这件事拉好的群里加人时，写那个群的名字' },
      ...(places.length && { project: { type: 'string', description: `新拉群时，这件事在你关联的哪个项目里做，写项目名：${places.map(place => `「${place.name}」`).join('、')}。大家的工作都会在这个项目里做；和这些项目都无关就留空` } }),
      new_matter: { type: 'boolean', description: '这段对话里已经拉过群，而这次是另一件不相干的事时填 true' },
    }, ['members', 'reason'], args => this.use(state, args))]
  }

  use(state, { members: wanted, reason, name = '', goal = '', quotes = [], group: into = '', project = '', new_matter: another = false }) {
    const { registry, store } = this
    const { partnerId, sessionId } = state
    const partner = registry.get(partnerId)
    if (!this.requests.welcome(state, 'groups')) return { opened: false, refused: true, note: '用户刚刚没有同意拉群。用户没有再说话之前不要再提：自己能做的先做，做不了就告诉用户缺什么。' }
    // Work a group handed out is done for that group: whoever is missing comes there.
    const work = state.group ? store.getWork(state.group.workId) : null
    const led = store.board.led(partnerId)
    const chosen = packed(into) ? led.map(task => store.get(task.groupId)).find(group => packed(group.name) === packed(into)) : null
    if (packed(into) && !work && !chosen) throw new PartnerError('not-found', `你没有拉过叫「${into}」的群${led.length ? `。你拉的群有：${led.map(task => `「${store.get(task.groupId).name}」`).join('、')}` : ''}`)
    const here = work || chosen || another ? [] : store.board.led(partnerId, sessionId)
    const groupId = work?.groupId ?? chosen?.id ?? null
    // The same matter under the same name is no other matter, whatever the model makes of it.
    const twin = !groupId && store.board.led(partnerId, sessionId).find(task => packed(task.title) === packed(name) || packed(task.goal) === packed(goal))
    if (here.length || twin) throw new PartnerError('group-exists', `这段对话里已经拉过群：${(twin ? [twin] : here).map(task => `「${store.get(task.groupId).name}」（${shortened(task.goal, 80)}）`).join('、')}。是同一件事，就填 group 往里加人，或者直接在群里说；${twin ? '' : '确实是另一件不相干的事，才填 new_matter: true。'}`)
    if (!groupId && (!name.trim() || !goal.trim())) throw new PartnerError('invalid-group', '新拉群要写群名（name）和完成标准（goal）')

    // The task this turn is on is what the group is for, and becomes the one it does.
    const on = !groupId && !another ? store.board.find(state.onTask) : null
    const matter = on && on.closed === null && on.parentId === null && on.groupId === null && on.ownerId === partnerId ? on : null
    const { members, own } = this.wanted(partner, wanted)
    const known = groupId ? store.get(groupId).members.map(member => member.id) : []
    const fresh = members.filter(member => !known.includes(member.id))
    if (!fresh.length) {
      if (!groupId) throw new PartnerError('invalid-group', '至少要拉一位别的伙伴')
      return { opened: false, groupName: store.get(groupId).name, note: '这几位已经在群里，直接在群里 @ TA。' }
    }
    const said = groupId ? [] : saidOf(registry, sessionId, quotes)
    const content = {
      name: groupId ? store.get(groupId).name : cut(name.replace(/\s+/g, ' '), GROUP_NAME_MAX), goal: groupId ? store.get(groupId).goal?.text ?? '' : cut(goal, GOAL_MAX), reason: cut(reason, REASON_MAX),
      ...(matter && { taskId: matter.id }), members: fresh, own: work ? '' : own, said, projectId: groupId ? null : this.place({ partnerId, sessionId, project, said, matter }),
    }
    const done = this.requests.act({ ability: 'groups', partnerId, sessionId, workId: work?.id ?? null, groupId, ...content })
    if (!done) return { opened: false, waiting: true, note: '还没有拉：要用户先点「允许」，请求卡片已经放在这段对话里。现在用一句话告诉用户你想拉谁、为什么，等 TA 点「允许」，然后结束这一轮。有了结果你会收到。' }
    const group = store.get(done.made.id)
    return { opened: true, groupName: group.name, members: group.members.map(member => member.name), note: groupId ? doneNote(work) : `群已经拉好，目标和分工已经发到群里，大家在群里推进。${AFTERWARDS}` }
  }

  // The partners a call names, and what the caller does itself.
  wanted(partner, rows) {
    const roster = this.registry.list({ includeHidden: true })
    const members = new Map()
    let own = ''
    for (const { name, duty } of rows) {
      const wanted = packed(name.replace(/^[@＠]/, ''))
      const found = roster.find(row => packed(row.name) === wanted)
      if (!found) throw new PartnerError('not-found', `没有叫「${name}」的伙伴。能拉的有：${named(this.roster(partner.id)) || '（没有）'}`)
      if (!duty.trim()) throw new PartnerError('invalid-group', `要写明「${found.name}」做什么`)
      if (found.id === partner.id) { own = cut(duty, DUTY_MAX); continue }
      if (RESTING.has(found.status)) throw new PartnerError('resting', `「${found.name}」已暂停，不能拉进群。能拉的有：${named(this.roster(partner.id)) || '（没有）'}`)
      members.set(found.id, { id: found.id, duty: cut(duty, DUTY_MAX) })
    }
    return { members: [...members.values()], own }
  }

  // Where the matter is worked on: the project the partner names, else the one of the conversation or the task, else the only one it has when the user spoke of it.
  place({ partnerId, sessionId, project, said, matter }) {
    const linked = this.registry.partnerProjects(partnerId)
    if (packed(project)) {
      const found = linked.find(row => alike(row.name) === alike(project))
      if (!found) throw new PartnerError('no-project', `你没有关联叫「${project}」的项目。${linked.length ? `你关联的有：${named(linked)}` : '你没有关联项目，把 project 留空'}`)
      return found.id
    }
    const [only, ...more] = linked
    return this.registry.session(sessionId).projectId ?? matter?.projectId ?? (only && !more.length && said.some(({ text }) => alike(text).includes(alike(only.name))) ? only.id : null)
  }

  // A project, unless it was put away meanwhile.
  placeOf(projectId) {
    return projectId ? this.db.one('SELECT id, name FROM projects WHERE id = ? AND archived_at IS NULL', projectId) ?? null : null
  }
}

const AFTERWARDS = '接下来的事都在群里说、在群里推进，不要在这里重做一遍。现在在这里用一句话告诉用户，然后结束这一轮。'
const doneNote = work => work ? 'TA 已经进群，也看到了要做什么。接着做你手上的工作；要等 TA 的结果就用 group_wait。' : `TA 已经进群，也看到了要做什么。${AFTERWARDS}`

function grantedText(request, group, members, missing) {
  const who = named(members.map(member => ({ name: quoteReference(member.name) })))
  return `用户同意了。${request.groupId ? `${who}已经进了群「${quoteReference(group.name)}」。` : `群「${quoteReference(group.name)}」已经拉好，进群的有${who}，目标和分工已经发到群里。`}${missing ? `另外 ${missing} 位已经暂停或删除，没有拉。` : ''}${request.groupId ? doneNote(request.workId) : AFTERWARDS}`
}
