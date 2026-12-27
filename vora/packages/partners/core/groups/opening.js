// Partners opening groups by themselves (docs/group-chat, 伙伴自己拉群): the
// `group_open` tool, and the user's say on it where the partner may not.
//
// A partner whose switch is off gets a request written down instead, and its
// turn ends. Only the user's answer over the RPC decides it (`answer`): once,
// always, or no. What came of it goes back to the same session as an input of
// the host's, and nobody's words but the user's ever stand for the user's.
//
// `group_requests` holds at most one open request a session, so asking again
// asks nothing twice and answering twice opens nothing twice. Triggers void a
// request whose partner rests, whose group is gone or whose work is over; one
// whose partners are all gone is settled in `look`, with word to the session.
import { randomUUID } from 'node:crypto'
import { DUTY_MAX, GOAL_MAX, REASON_MAX, SAID_MAX, SAID_WINDOW } from '../board/limits.js'
import { messageText } from '../engine/quick.js'
import { quickModel } from '../engine/capabilities.js'
import { quoteReference, shortened } from '../engine/suggestion.js'
import { tool } from '../engine/tool.js'
import { PartnerError } from '../partners/errors.js'
import { GROUP_NAME_MAX } from '../partners/schema.js'
import { roleOf } from './context.js'

const DECISIONS = Object.freeze(['once', 'always', 'refuse'])
const RESTING = new Set(['paused', 'archived'])
const ROLE_MAX = 60
const LISTED = 30
const cut = (text, max) => [...text.trim()].slice(0, max).join('')
const packed = text => text.replace(/\s+/g, '')
const alike = text => packed(text).toLowerCase()
const named = rows => rows.map(row => `「${row.name}」`).join('、')

const toRequest = row => ({ id: row.id, partnerId: row.partner_id, sessionId: row.session_id, workId: row.work_id, groupId: row.group_id, openedId: row.opened_id, state: row.state, answeredSeq: row.answered_seq, createdAt: row.created_at, ...JSON.parse(row.content_json) })

/**
 * What the user is asked, as clients see it.
 * @typedef {{ id: string, partnerId: string, chatId: string, groupId: string | null, name: string, goal: string, reason: string, projectName: string | null,
 *   members: { id: string, name: string, duty: string }[], createdAt: number }} GroupRequest - `groupId` names the group to bring them into; null for a new one.
 *   `projectName` is the project the new group will belong to.
 */

export class GroupOpening {
  /**
   * @param {{ store: import('./store.js').GroupStore, conductor: import('../engine/conductor.js').PartnerConductor, coordinator: import('./coordinator.js').GroupCoordinator, report?: (error: Error, what: string) => void }} options
   */
  constructor({ store, conductor, coordinator, report = () => {} }) {
    Object.assign(this, { store, conductor, coordinator, report, closed: false })
    this.db = store.db
    // chatId → the requests it was last told of.
    this.told = new Map()
    this.stopObserving = conductor.observe((_chatId, event) => { if (['profile', 'removed', 'cleared'].includes(event.type)) this.lookSoon() })
    this.stopListening = coordinator.observe((_groupId, event) => { if (event.type === 'deleted' || event.type === 'work') this.lookSoon() })
    for (const request of this.open()) this.told.set(this.chatOf(request), this.key(this.chatOf(request)))
  }

  get registry() { return this.conductor.registry }

  close() {
    this.closed = true
    this.stopObserving()
    this.stopListening()
  }

  // ── requests ──

  open() { return this.db.all("SELECT * FROM group_requests WHERE state = 'open' ORDER BY created_at, rowid").map(toRequest) }

  get(id) {
    const row = typeof id === 'string' && this.db.one('SELECT * FROM group_requests WHERE id = ?', id)
    if (!row) throw new PartnerError('not-found', '没有这条拉群请求')
    return toRequest(row)
  }

  chatOf({ sessionId, partnerId }) { return this.registry.isTask(sessionId) ? sessionId : partnerId }

  // Those who can come now; the others are left out of what the user sees and of the group.
  present({ members }) {
    return members.flatMap(({ id, duty }) => {
      const row = this.db.one("SELECT display_name, status FROM partner_profiles WHERE id = ? AND status != 'deleting'", id)
      return row && !RESTING.has(row.status) ? [{ id, name: row.display_name, duty }] : []
    })
  }

  /** @returns {GroupRequest} */
  shown(request) {
    const { id, partnerId, groupId, name, goal, reason, projectId, createdAt } = request
    return { id, partnerId, chatId: this.chatOf(request), groupId, name, goal, reason, projectName: this.placeOf(projectId)?.name ?? null, members: this.present(request), createdAt }
  }

  /** @returns {GroupRequest[]} what a chat waits for the user to answer. */
  requestsOf(chatId) { return this.open().filter(request => this.chatOf(request) === chatId).map(request => this.shown(request)) }

  /** @returns {GroupRequest[]} what a group's work waits for the user to answer. */
  requestsOfWork(workId) { return this.open().filter(request => request.workId === workId).map(request => this.shown(request)) }

  ask({ partnerId, sessionId, workId, groupId, ...content }) {
    const same = this.open().find(request => request.sessionId === sessionId)
    const wanted = JSON.stringify(content)
    if (same && same.groupId === groupId && JSON.stringify(Object.fromEntries(Object.keys(content).map(key => [key, same[key]]))) === wanted) return same
    const [id, now] = [randomUUID(), this.registry.now()]
    // Something else than what the user is looking at is another request: nobody agrees to what they did not read.
    this.db.transaction(() => {
      this.db.run("UPDATE group_requests SET state = 'void', updated_at = ? WHERE session_id = ? AND state = 'open'", now, sessionId)
      this.db.run('INSERT INTO group_requests (id, partner_id, session_id, work_id, group_id, content_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, partnerId, sessionId, workId, groupId, wanted, now, now)
    })
    this.look()
    return this.get(id)
  }

  /**
   * The user's answer. A request that was answered already keeps its first one.
   * @param {string} id
   * @param {'once' | 'always' | 'refuse'} decision
   * @returns {{ groupId: string | null }} the group it led to.
   */
  answer(id, decision) {
    if (!DECISIONS.includes(decision)) throw new PartnerError('invalid-input', '拉群请求的回答无效')
    const request = this.get(id)
    if (request.state !== 'open') return { groupId: request.openedId }
    const members = this.present(request)
    const outcome = this.db.transaction(() => {
      if (decision === 'refuse') return this.settle(request, 'refused', { text: refusedText(request) })
      if (decision === 'always') this.registry.setCanOpenGroups(request.partnerId, true)
      if (!members.length) return this.settle(request, 'void', { text: goneText(request) })
      const { group, announce } = this.coordinator.openFor({ ...request, members, projectId: this.placeOf(request.projectId)?.id ?? null })
      const missing = request.members.length - members.length
      return { ...this.settle(request, 'granted', { group, text: grantedText(request, group, members, missing) }), announce }
    })
    if (decision === 'always') this.conductor.emit(request.partnerId, { type: 'profile', partner: this.registry.get(request.partnerId) })
    outcome.announce?.()
    this.pass(request, outcome.input)
    this.look()
    return { groupId: outcome.groupId }
  }

  // Closes a request and puts word of it in line in its session, in the transaction it is called in.
  settle(request, state, { text, group = null }) {
    const { id, sessionId, partnerId, workId, name, said } = request
    this.db.run('UPDATE group_requests SET state = ?, opened_id = ?, answered_seq = ?, updated_at = ? WHERE id = ?', state, group?.id ?? null, this.conductor.latestSeq(sessionId) ?? 0, this.registry.now(), id)
    const answered = { requestId: id, state, groupId: group?.id ?? null, name: group?.name ?? name, ...(workId ? { workId } : {}) }
    // Where a quick model answers the user, the primary one goes on with it as with any task it was given.
    const beside = !this.registry.isTask(sessionId) && (workId || quickModel(this.registry.capabilities(partnerId)).enabled)
    const input = {
      clientId: `group-request:${id}`, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      content: { text: `<host-notice>\n${text}\n</host-notice>`, answered, inputs: [{ text, grants: { userTask: false, todo: false }, source: { kind: 'host' } }], ...(beside ? { handed: { messageIds: (said ?? []).map(row => row.id), text: `拉群「${answered.name}」` } } : {}) },
    }
    this.registry.enqueueInput(sessionId, input)
    return { groupId: group?.id ?? null, input }
  }

  // Sends on what `settle` put in line.
  pass(request, input) {
    try { this.conductor.takeGroupWork(this.chatOf(request), request.sessionId, input) } catch (error) { this.report(error, '拉群的结果没有送到伙伴手里') }
  }

  // ── keeping up ──

  lookSoon() {
    if (this.closed || this.looking) return
    this.looking = true
    queueMicrotask(() => {
      this.looking = false
      if (!this.closed) try { this.look() } catch (error) { this.report(error, '更新拉群请求失败') }
    })
  }

  key(chatId) { return JSON.stringify(this.requestsOf(chatId)) }

  // Settles what nobody can say yes to any more, and tells every chat whose requests are not what it was told.
  look() {
    for (const request of this.open()) if (!this.present(request).length) this.pass(request, this.db.transaction(() => this.settle(request, 'void', { text: goneText(request) })).input)
    for (const chatId of new Set([...this.told.keys(), ...this.open().map(request => this.chatOf(request))])) {
      const key = this.key(chatId)
      if (key === (this.told.get(chatId) ?? '[]')) continue
      if (key === '[]') this.told.delete(chatId)
      else this.told.set(chatId, key)
      this.conductor.emit(chatId, { type: 'requests', requests: this.requestsOf(chatId) })
    }
  }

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
    const last = this.db.one("SELECT * FROM group_requests WHERE session_id = ? AND state != 'void' ORDER BY created_at DESC, rowid DESC LIMIT 1", sessionId)
    if (last?.state === 'refused' && !registry.userSpokeAfter(sessionId, last.answered_seq)) return { opened: false, refused: true, note: '用户刚刚没有同意拉群。用户没有再说话之前不要再提：自己能做的先做，做不了就告诉用户缺什么。' }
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
    const said = groupId ? [] : this.said(sessionId, quotes)
    const content = {
      name: groupId ? store.get(groupId).name : cut(name.replace(/\s+/g, ' '), GROUP_NAME_MAX), goal: groupId ? store.get(groupId).goal?.text ?? '' : cut(goal, GOAL_MAX), reason: cut(reason, REASON_MAX),
      ...(matter && { taskId: matter.id }), members: fresh, own: work ? '' : own, said, projectId: groupId ? null : this.place({ partnerId, sessionId, project, said, matter }),
    }
    if (!partner.canOpenGroups) {
      this.ask({ partnerId, sessionId, workId: work?.id ?? null, groupId, ...content })
      return { opened: false, waiting: true, note: '还没有拉：要用户先点「允许」，请求卡片已经放在这段对话里。现在用一句话告诉用户你想拉谁、为什么，等 TA 点「允许」，然后结束这一轮。有了结果你会收到。' }
    }
    const { group, announce } = this.coordinator.openFor({ partnerId, sessionId, groupId, ...content })
    announce()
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

  // The user's own messages of the matter, word for word: those the quotes are found in, else the last one. A quote the user never said brings nothing.
  said(sessionId, quotes) {
    const spoken = this.registry.wordsOfUser(sessionId, SAID_WINDOW).map(message => ({ id: message.id, text: messageText(message.content) })).filter(row => row.text.trim())
    const wanted = quotes.map(packed).filter(Boolean)
    const found = spoken.filter(row => wanted.some(quote => packed(row.text).includes(quote) && (quote.length >= 4 || packed(row.text) === quote)))
    return (found.length ? found.slice(-SAID_MAX) : spoken.slice(-1))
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
const refusedText = ({ name }) => `用户没有同意拉群「${quoteReference(name)}」。用户没有再说话之前不要再提拉群。自己能做的接着做；缺了别人做不下去，就告诉用户缺什么，然后结束这一轮。`
const goneText = ({ name }) => `没有拉成群「${quoteReference(name)}」：想拉的伙伴现在都暂停或删除了。自己能做的接着做；缺了别人做不下去，就告诉用户，然后结束这一轮。`
