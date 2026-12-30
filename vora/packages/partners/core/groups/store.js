// Groups in the partner database: their settings and members, the timeline,
// who read what and what became of it, and the work handed out in them.
// Files a group holds (its own picture, what its messages bring) live under
// `groups/<id>/` beside the partners' homes and go with the group.
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { BoardStore } from '../board/store.js'
import { PartnerAttachments } from '../partners/attachments.js'
import { PartnerAvatars } from '../partners/avatars.js'
import { PartnerError } from '../partners/errors.js'
import { GROUP_ANSWERS, GROUP_NAME_MAX, GROUP_SPEAKERS_MAX, GROUP_WAIT_MINUTES, OPEN_READS, OPEN_WORK, READ_STATES, WORK_STATES } from '../partners/schema.js'
import { freshAvatar, lastingAvatar, readAvatar } from './avatar.js'
import { MESSAGE_KINDS, folded, groupContent, mentionsIn } from './content.js'

export const GROUPS_DIRECTORY = 'groups'
export const GROUP_MEMBERS_MIN = 2
const GROUP_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const WORK_TITLE_MAX = 80
const REASON_MAX = 200
// How much of its finished work a partner is reminded of, to go on with what comes back.
const FINISHED_MAX = 8
// Partners that may be spoken to but do not answer now.
const RESTING = new Set(['paused', 'archived'])
const marks = values => values.map(() => '?').join(', ')
const cut = (text, max) => [...text].slice(0, max).join('')

function groupName(value) {
  if (typeof value !== 'string') throw new PartnerError('invalid-group', '群名称必须是文字')
  const name = value.replace(/\s+/g, ' ').trim()
  if (!name) throw new PartnerError('invalid-group', '群名称不能为空')
  if ([...name].length > GROUP_NAME_MAX) throw new PartnerError('invalid-group', `群名称不能超过 ${GROUP_NAME_MAX} 个字`)
  return name
}

// Every go at the task ?1: those that name it, and for a fault those that mend or look at several at once.
const GOES = `(SELECT *, rowid AS nth FROM group_work WHERE task_id = ?1
  UNION ALL SELECT w.*, w.rowid AS nth FROM board_tasks t JOIN group_work w ON instr(w.request_json, '"also":[') > 0 AND EXISTS (SELECT 1 FROM json_each(w.request_json, '$.also') WHERE value = t.id) WHERE t.id = ?1 AND t.kind = 'bug')`

const toRead = row => ({ messageId: row.message_id, partnerId: row.partner_id, state: row.state, verdict: row.verdict, reason: row.reason, late: row.late === 1, wrong: row.wrong_at !== null, updatedAt: row.updated_at })
const toWork = row => ({
  id: row.id, groupId: row.group_id, partnerId: row.partner_id, messageId: row.message_id, assignedBy: row.assigned_by, sessionId: row.session_id,
  title: row.title, request: JSON.parse(row.request_json), state: row.state, done: row.steps_done, total: row.steps_total, now: row.now_text,
  waitingFor: row.waiting_for, result: row.result_json === null ? null : JSON.parse(row.result_json), reportId: row.report_id,
  createdAt: row.created_at, updatedAt: row.updated_at, endedAt: row.ended_at, taskId: row.task_id,
})

/**
 * @typedef {object} Group
 * @property {string} id
 * @property {string} name
 * @property {string} avatar - `icon:<name>:<hue>`, `text:<hue>:<words>`, or `upload:<file>` for a picture of its own.
 * @property {'all' | 'mentioned' | 'one'} answers - who answers a message that names nobody.
 * @property {string | null} answererId - with `one`: who.
 * @property {number} waitMinutes - how long a busy member may leave messages unread: 0, 1, 2 or 5.
 * @property {number} maxSpeakers - how many of its members answer at the same time, whatever engines they are on.
 * @property {string[]} projectIds - where the work handed out here is done, in the order they were chosen; one that is archived is left out meanwhile.
 * @property {'asking' | 'stopped' | null} halt - `asking`: the partners talked long enough among themselves and wait for the user to say whether
 *   to go on; `stopped`: the user said no, and they wait for a word of the user's.
 * @property {{ id: string, name: string, joinedAt: number, resting: boolean }[]} members - in the order they were chosen;
 *   `resting` ones (paused) answer nothing.
 * @property {{ taskId: string, text: string, done: number, total: number } | null} goal - what the group was opened for: what it is to come to,
 *   and how many of its parts are done; null in a group for talk of any kind.
 * @property {string | null} openedBy - the partner that opened it; null when the user did.
 * @property {number} createdAt
 * @property {number} updatedAt
 */

/**
 * @typedef {object} GroupMessage
 * @property {string} id
 * @property {string} groupId
 * @property {number} seq
 * @property {string} clientId
 * @property {{ kind: 'user' } | { kind: 'partner', id: string, name: string } | { kind: 'host' }} author - whose words these are; a partner that is gone keeps its name.
 * @property {import('./content.js').GroupContent | { kind: string }} content - a host's row says what happened in `kind`:
 *   `stopped`; `opened`, with `by` and `members` (id and name each); `brief`, with what the user `said` when the matter came up elsewhere.
 * @property {string[]} mentions - the members it names, whatever they are called by now.
 * @property {string | null} answersId - the message it answers.
 * @property {string | null} quoteId - the message to show above it, for an answer that came late.
 * @property {boolean} chained - a partner's message that no word of the user's led to directly.
 * @property {number} createdAt
 */

export class GroupStore {
  /** @param {import('../partners/registry.js').PartnerRegistry} registry - its database, clock and data directory are used. */
  constructor(registry) {
    this.registry = registry
    this.db = registry.db
    this.board = new BoardStore(registry)
    this.root = join(registry.root, GROUPS_DIRECTORY)
  }

  now() { return this.registry.now() }

  // ── groups and members ──

  require(id) {
    const row = typeof id === 'string' && GROUP_ID.test(id) && this.db.one('SELECT * FROM groups WHERE id = ?', id)
    if (!row) throw new PartnerError('not-found', '群聊不存在')
    return row
  }

  has(id) { return Boolean(this.db.one('SELECT 1 FROM groups WHERE id = ?', id)) }

  exists(id) { return Boolean(this.db.one('SELECT 1 FROM groups WHERE id = ?', id)) }

  /** @returns {Group} */
  get(id) {
    const row = this.require(id)
    const members = this.db.all(`SELECT m.partner_id, m.joined_at, p.display_name, p.status FROM group_members m JOIN partner_profiles p ON p.id = m.partner_id
      WHERE m.group_id = ? AND m.left_at IS NULL AND p.status != 'deleting' ORDER BY m.position`, id)
      .map(member => ({ id: member.partner_id, name: member.display_name, joinedAt: member.joined_at, resting: RESTING.has(member.status) }))
    // A partner whose deletion is not finished yet is no member any more, though its row still says so.
    const appointed = row.answers === 'one' && !members.some(member => member.id === row.answerer_id)
    const projectIds = this.db.all(`SELECT g.project_id FROM group_projects g JOIN projects p ON p.id = g.project_id
      WHERE g.group_id = ? AND p.archived_at IS NULL ORDER BY g.position`, id).map(project => project.project_id)
    return {
      id: row.id, name: row.name, avatar: row.avatar || lastingAvatar(row.id), answers: appointed ? 'all' : row.answers, answererId: appointed ? null : row.answerer_id,
      waitMinutes: row.wait_minutes, maxSpeakers: row.max_speakers, projectIds, halt: row.halt, members, goal: this.goal(id), openedBy: this.openedBy(id), createdAt: row.created_at, updatedAt: row.updated_at,
    }
  }

  goal(id) {
    const task = this.board.ofGroup(id)
    return task && { taskId: task.id, text: task.goal, ...this.board.progress(task.id) }
  }

  openedBy(id) {
    return this.db.one("SELECT json_extract(content_json, '$.by.id') AS id FROM group_messages WHERE group_id = ? AND seq = 1 AND origin = 'host' AND json_extract(content_json, '$.kind') = 'opened'", id)?.id ?? null
  }

  /**
   * What the group is for, as its members are told: the task's title and goal, who leads it, and the user's own words of it.
   * @returns {{ title: string, text: string, done: number, total: number, leadId: string | null, said: string[] } | null}
   */
  purpose(id) {
    const task = this.board.ofGroup(id)
    if (!task) return null
    const said = this.db.all("SELECT content_json FROM group_messages WHERE group_id = ? AND origin = 'host' AND json_extract(content_json, '$.kind') = 'brief' ORDER BY seq", id)
      .flatMap(row => JSON.parse(row.content_json).said.map(({ text }) => text))
    return { title: task.title, text: task.goal, ...this.board.progress(task.id), leadId: task.ownerId, said }
  }

  /** Newest first, each with its last message for the sidebar. */
  list() {
    return this.db.all('SELECT id FROM groups ORDER BY created_at DESC, id').map(({ id }) => ({ ...this.get(id), last: this.lastMessage(id) }))
  }

  /** The groups a partner is in now. */
  groupsOf(partnerId) {
    return this.db.all('SELECT group_id FROM group_members WHERE partner_id = ? AND left_at IS NULL ORDER BY group_id', partnerId).map(row => row.group_id)
  }

  /** @returns {{ id: string, name: string } | null} the group that began the conversation `sessionId` for a piece of its work. */
  origin(sessionId) {
    const row = this.db.one('SELECT g.id, g.name FROM group_work w JOIN groups g ON g.id = w.group_id WHERE w.id = ? AND w.session_id = w.id', sessionId)
    return row ? { id: row.id, name: row.name } : null
  }

  /** The groups whose work goes to a project. */
  groupsOn(projectId) { return this.db.all('SELECT group_id FROM group_projects WHERE project_id = ? ORDER BY group_id', projectId).map(row => row.group_id) }

  /**
   * @param {{ members: string[], name?: string, avatar?: string, answers?: string, answererId?: string | null, waitMinutes?: number, maxSpeakers?: number, projectIds?: string[] }} choices -
   *   without a name it is called by its members', without a picture it gets the group glyph in a colour of its own.
   * @returns {Group}
   */
  create({ name = '', members, avatar = freshAvatar(this.list().map(group => group.avatar)), ...settings }) {
    const chosen = this.memberIds(members)
    const id = randomUUID()
    const now = this.now()
    this.db.transaction(() => {
      const own = chosen.map(partnerId => this.registry.get(partnerId).name).join('、')
      this.db.run('INSERT INTO groups (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)', id, groupName(name.trim() || cut(own, GROUP_NAME_MAX)), now, now)
      this.setMembers(id, chosen)
      this.change(id, { avatar, ...settings })
    })
    return this.get(id)
  }

  /**
   * Changes what is given and leaves the rest. A member who was to answer alone and is no longer in the group leaves the answering to everybody.
   * @returns {Group}
   */
  update(id, { members, ...settings }) {
    this.require(id)
    this.db.transaction(() => {
      if (members !== undefined) this.setMembers(id, this.memberIds(members))
      this.change(id, settings)
    })
    return this.get(id)
  }

  memberIds(members) {
    if (!Array.isArray(members)) throw new PartnerError('invalid-group', '成员列表必须是数组')
    const ids = [...new Set(members)]
    if (ids.length < GROUP_MEMBERS_MIN) throw new PartnerError('invalid-group', `群聊至少要有 ${GROUP_MEMBERS_MIN} 位伙伴`)
    for (const id of ids) this.registry.require(id)
    return ids
  }

  setMembers(id, partnerIds) {
    const now = this.now()
    for (const { partner_id: partnerId } of this.db.all('SELECT partner_id FROM group_members WHERE group_id = ? AND left_at IS NULL', id)) {
      if (!partnerIds.includes(partnerId)) this.db.run('UPDATE group_members SET left_at = ? WHERE group_id = ? AND partner_id = ?', now, id, partnerId)
    }
    partnerIds.forEach((partnerId, position) => this.db.run(`INSERT INTO group_members (group_id, partner_id, position, joined_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (group_id, partner_id) DO UPDATE SET position = excluded.position, joined_at = CASE WHEN left_at IS NULL THEN joined_at ELSE excluded.joined_at END, left_at = NULL`, id, partnerId, position, now))
  }

  // An archived project is not among those offered: it keeps its place, behind the ones chosen now.
  setProjects(id, projectIds) {
    if (!Array.isArray(projectIds)) throw new PartnerError('invalid-group', '项目列表必须是数组')
    const chosen = [...new Set(projectIds)]
    for (const projectId of chosen) this.registry.project(projectId)
    const resting = this.db.all('SELECT g.project_id FROM group_projects g JOIN projects p ON p.id = g.project_id WHERE g.group_id = ? AND p.archived_at IS NOT NULL ORDER BY g.position', id)
      .map(row => row.project_id).filter(projectId => !chosen.includes(projectId))
    this.db.run('DELETE FROM group_projects WHERE group_id = ?', id)
    ;[...chosen, ...resting].forEach((projectId, position) => this.db.run('INSERT INTO group_projects (group_id, project_id, position) VALUES (?, ?, ?)', id, projectId, position))
  }

  change(id, { name, avatar, answers, answererId, waitMinutes, maxSpeakers, projectIds, ...unknown }) {
    const [stray] = Object.keys(unknown)
    if (stray) throw new PartnerError('invalid-group', `群聊没有这项设置：${stray}`)
    const next = {}
    if (name !== undefined) next.name = groupName(name)
    if (avatar !== undefined) {
      if (!readAvatar(avatar) && avatar !== this.require(id).avatar) throw new PartnerError('invalid-avatar', '群头像无效')
      next.avatar = avatar
    }
    if (answers !== undefined || answererId !== undefined) {
      const mode = answers ?? 'one'
      if (!GROUP_ANSWERS.includes(mode)) throw new PartnerError('invalid-group', '「谁来回答」的设置无效')
      if (mode === 'one' && !this.get(id).members.some(member => member.id === answererId)) throw new PartnerError('invalid-group', '指定回答的伙伴不在群里')
      Object.assign(next, { answers: mode, answerer_id: mode === 'one' ? answererId : null })
    }
    if (waitMinutes !== undefined) {
      if (!GROUP_WAIT_MINUTES.includes(waitMinutes)) throw new PartnerError('invalid-group', '「忙的时候」的设置无效')
      next.wait_minutes = waitMinutes
    }
    if (maxSpeakers !== undefined) {
      if (!Number.isInteger(maxSpeakers) || maxSpeakers < 1 || maxSpeakers > GROUP_SPEAKERS_MAX) throw new PartnerError('invalid-group', `同时回答只能是 1 到 ${GROUP_SPEAKERS_MAX} 位`)
      next.max_speakers = maxSpeakers
    }
    if (projectIds !== undefined) this.setProjects(id, projectIds)
    const columns = Object.keys(next)
    this.db.run(`UPDATE groups SET ${[...columns.map(column => `${column} = ?`), 'updated_at = ?'].join(', ')} WHERE id = ?`, ...Object.values(next), this.now(), id)
  }

  /** The group, its messages and files go; partners and the sessions they work in stay. */
  delete(id) {
    this.require(id)
    this.db.transaction(() => this.db.run('DELETE FROM groups WHERE id = ?', id))
    // Files left behind by a failed removal are only bytes; Windows may hold one a moment longer.
    rmSync(join(this.root, id), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  }

  directory(id) {
    this.require(id)
    const directory = join(this.root, id)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    return directory
  }

  attachments(id) { return new PartnerAttachments(this.directory(id)) }

  /** Takes a picture (base64, within AVATAR_MAX_BYTES; PartnerSettings.avatarImage shrinks a larger one first) as the group's own. */
  saveAvatar(id, image) {
    const avatars = new PartnerAvatars(this.directory(id))
    const avatar = avatars.save(image)
    this.db.run('UPDATE groups SET avatar = ?, updated_at = ? WHERE id = ?', avatar, this.now(), id)
    avatars.prune(avatar)
    return this.get(id)
  }

  /** @returns {{ mediaType: string, data: string }} the picture uploaded for the group. */
  avatarImage(id) { return new PartnerAvatars(this.directory(id)).read(this.require(id).avatar) }

  // ── the timeline ──

  toMessage(row) {
    const author = row.origin === 'partner' ? { kind: 'partner', id: row.author_id, name: row.author_name } : { kind: row.origin }
    return { id: row.id, groupId: row.group_id, seq: row.seq, clientId: row.client_id, author, content: JSON.parse(row.content_json), mentions: JSON.parse(row.mentions_json),
      answersId: row.answers_id, quoteId: row.quote_id, chained: row.chained === 1, createdAt: row.created_at }
  }

  // `where` speaks of the message as `m`.
  select(where, ...params) {
    return this.db.all(`SELECT m.*, COALESCE(p.display_name, g.name, '') AS author_name FROM group_messages m
      LEFT JOIN group_members g ON g.group_id = m.group_id AND g.partner_id = m.author_id
      LEFT JOIN partner_profiles p ON p.id = m.author_id WHERE ${where}`, ...params).map(row => this.toMessage(row))
  }

  /** @returns {GroupMessage | null} */
  message(id) { return this.select('m.id = ?', id)[0] ?? null }
  findMessage(groupId, clientId) { return this.select('m.group_id = ? AND m.client_id = ?', groupId, clientId)[0] ?? null }
  lastMessage(groupId) { return this.select("m.group_id = ? AND m.origin != 'host' ORDER BY m.seq DESC LIMIT 1", groupId)[0] ?? null }

  /** What was said after `seq`, by whom ever, oldest first. */
  saidAfter(groupId, seq) { return this.select("m.group_id = ? AND m.seq > ? AND m.origin != 'host' ORDER BY m.seq", groupId, seq) }

  /** The newest `limit` messages up to `seq`, oldest first. */
  saidUpTo(groupId, seq, limit) { return this.select("m.group_id = ? AND m.seq <= ? AND m.origin != 'host' ORDER BY m.seq DESC LIMIT ?", groupId, seq, limit).reverse() }

  /**
   * Adds a message. The same `clientId` again yields the first one, unchanged.
   * @param {string} groupId
   * @param {{ clientId: string, authorId?: string | null, text?: string, images?: object[], files?: object[], note?: string | { kind: string },
   *   answersId?: string | null, quoteId?: string | null, chained?: boolean, asks?: { question: string, options: string[] } | null }} message - `authorId` null is the user;
   *   `asks` puts a question to the user, open until they say anything; `note` makes it a row of the host's saying what happened: its kind, or all it holds.
   * @returns {{ message: GroupMessage, duplicate: boolean }}
   */
  append(groupId, { clientId, authorId = null, text = '', images = [], files = [], note = null, answersId = null, quoteId = null, chained = false, asks = null }) {
    if (typeof clientId !== 'string' || !clientId) throw new PartnerError('invalid-input', '消息缺少 clientId')
    return this.db.transaction(() => {
      const group = this.get(groupId)
      const existing = this.findMessage(groupId, clientId)
      if (existing) return { message: existing, duplicate: true }
      if (authorId !== null && !group.members.some(member => member.id === authorId)) throw new PartnerError('not-member', '这位伙伴不在群里')
      for (const id of [answersId, quoteId]) if (id !== null && this.message(id)?.groupId !== groupId) throw new PartnerError('not-found', '引用的消息不在这个群里')
      const { content, kinds, searchText } = note ? { content: typeof note === 'string' ? { kind: note } : note, kinds: [], searchText: '' }
        : groupContent({ text, images, files }, { attachments: () => this.attachments(groupId), paths: authorId !== null })
      if (asks) content.asks = asks
      const mentions = note ? [] : mentionsIn(content.text, group.members.filter(member => member.id !== authorId))
      const [id, now] = [randomUUID(), this.now()]
      const seq = this.latestSeq(groupId) + 1
      this.db.run(`INSERT INTO group_messages (id, group_id, seq, client_id, origin, author_id, content_json, mentions_json, kinds_json, search_text, answers_id, quote_id, chained, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, groupId, seq, clientId, note ? 'host' : authorId === null ? 'user' : 'partner', authorId, JSON.stringify(content),
      JSON.stringify(mentions), JSON.stringify(kinds), searchText, answersId, quoteId, chained ? 1 : 0, now)
      this.db.run('UPDATE groups SET updated_at = ? WHERE id = ?', now, groupId)
      return { message: this.message(id), duplicate: false }
    })
  }

  latestSeq(groupId) { return Number(this.db.one('SELECT COALESCE(MAX(seq), 0) AS seq FROM group_messages WHERE group_id = ?', groupId).seq) }

  /** The newest `limit` rows before `beforeSeq` (or of all), oldest first, each with who read it and the work it set off. */
  page(groupId, { beforeSeq = null, limit = 100 } = {}) {
    this.require(groupId)
    const rows = this.select('m.group_id = ? AND m.seq < ? ORDER BY m.seq DESC LIMIT ?', groupId, beforeSeq ?? Number.MAX_SAFE_INTEGER, limit + 1)
    return { messages: this.withReads(rows.slice(0, limit).reverse()), hasMore: rows.length > limit }
  }

  /** The rows around one message, for going to what a search found. */
  around(groupId, messageId, { before = 30, after = 30 } = {}) {
    const at = this.message(messageId)
    if (at?.groupId !== groupId) throw new PartnerError('not-found', '消息不存在')
    return this.withReads(this.select('m.group_id = ? AND m.seq BETWEEN ? AND ? ORDER BY m.seq', groupId, at.seq - before, at.seq + after))
  }

  withReads(messages) {
    if (!messages.length) return []
    const [{ groupId, seq: first }, { seq: last }] = [messages[0], messages.at(-1)]
    const reads = Map.groupBy(this.db.all(`SELECT r.* FROM group_reads r JOIN group_messages m ON m.id = r.message_id
      WHERE m.group_id = ? AND m.seq BETWEEN ? AND ? ORDER BY r.updated_at, r.rowid`, groupId, first, last).map(toRead), read => read.messageId)
    const work = Map.groupBy(this.work(groupId), row => row.messageId)
    return messages.map(message => ({ ...message, reads: reads.get(message.id) ?? [], work: work.get(message.id) ?? [] }))
  }

  /**
   * @param {string} groupId
   * @param {{ query?: string, kind?: 'text' | 'image' | 'video' | 'link' | 'file', beforeSeq?: number | null, limit?: number }} search - words or an attachment's name, or
   *   the name of who said it; `text` needs a query, the other kinds list everything without one.
   * @returns {{ messages: GroupMessage[], hasMore: boolean }} newest first.
   */
  search(groupId, { query = '', kind = 'text', beforeSeq = null, limit = 50 } = {}) {
    this.require(groupId)
    if (kind !== 'text' && !MESSAGE_KINDS.includes(kind)) throw new PartnerError('invalid-query', '搜索类型无效')
    if (typeof query !== 'string') throw new PartnerError('invalid-query', '检索词必须是文字')
    const term = folded(query)
    if (kind === 'text' && !term) return { messages: [], hasMore: false }
    const authors = term ? this.authors(groupId).filter(author => folded(author.name).includes(term)).map(author => author.id) : []
    const rows = this.select(`m.group_id = ? AND m.origin != 'host' AND m.seq < ?
      ${kind === 'text' ? '' : 'AND EXISTS (SELECT 1 FROM json_each(m.kinds_json) WHERE value = ?)'}
      ${term ? `AND (instr(m.search_text, ?) > 0 OR m.author_id IN (${marks(authors)}))` : ''} ORDER BY m.seq DESC LIMIT ?`,
    groupId, beforeSeq ?? Number.MAX_SAFE_INTEGER, ...(kind === 'text' ? [] : [kind]), ...(term ? [term, ...authors] : []), limit + 1)
    return { messages: rows.slice(0, limit), hasMore: rows.length > limit }
  }

  /** Everybody who is or was in the group, by the name they go by. */
  authors(groupId) {
    return this.db.all(`SELECT m.partner_id AS id, COALESCE(p.display_name, m.name, '') AS name FROM group_members m
      LEFT JOIN partner_profiles p ON p.id = m.partner_id WHERE m.group_id = ? ORDER BY m.position`, groupId)
  }

  // ── reading ──

  read(messageId, partnerId) {
    const row = this.db.one('SELECT * FROM group_reads WHERE message_id = ? AND partner_id = ?', messageId, partnerId)
    return row ? toRead(row) : null
  }

  addRead(messageId, partnerId, { state, verdict = null, reason = '', late = false }) {
    this.db.run(`INSERT INTO group_reads (message_id, partner_id, state, verdict, reason, late, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      messageId, partnerId, state, verdict, cut(reason, REASON_MAX), late ? 1 : 0, this.now())
    return this.read(messageId, partnerId)
  }

  /**
   * Moves a read on, only from one of the states `from`: whoever stopped or removed it meanwhile has the last word.
   * @returns {object | null} the read, or null when it was in none of them.
   */
  moveRead(messageId, partnerId, from, { state, verdict, reason }) {
    if (!READ_STATES.includes(state)) throw new TypeError(`unknown read state ${state}`)
    const { changes } = this.db.run(`UPDATE group_reads SET state = ?, verdict = COALESCE(?, verdict), reason = COALESCE(?, reason), updated_at = ?
      WHERE message_id = ? AND partner_id = ? AND state IN (${marks(from)})`, state, verdict ?? null, reason === undefined ? null : cut(reason, REASON_MAX), this.now(), messageId, partnerId, ...from)
    return changes ? this.read(messageId, partnerId) : null
  }

  /** The user's mark that a partner should have decided otherwise. */
  markWrong(messageId, partnerId, wrong) {
    const { changes } = this.db.run('UPDATE group_reads SET wrong_at = ? WHERE message_id = ? AND partner_id = ?', wrong ? this.now() : null, messageId, partnerId)
    if (!changes) throw new PartnerError('not-found', '没有这条判断')
    return this.read(messageId, partnerId)
  }

  /** The reads of a group in `states`, each with its message, in the order the messages came and named them. */
  reads(groupId, states = OPEN_READS, partnerId = null) {
    return this.db.all(`SELECT r.* FROM group_reads r JOIN group_messages m ON m.id = r.message_id
      WHERE m.group_id = ? AND r.state IN (${marks(states)}) AND (? IS NULL OR r.partner_id = ?) ORDER BY m.seq, r.rowid`, groupId, ...states, partnerId, partnerId)
      .map(row => ({ ...toRead(row), message: this.message(row.message_id) }))
  }

  /** The members in the order their turn comes: who has been silent longest first, one about to speak counted as having spoken. */
  turnOrder(groupId) {
    const spoke = new Map(this.db.all(`SELECT id, MAX(seq) AS seq FROM (
      SELECT author_id AS id, seq FROM group_messages WHERE group_id = ?1 AND origin = 'partner'
      UNION ALL SELECT r.partner_id, m.seq FROM group_reads r JOIN group_messages m ON m.id = r.message_id WHERE m.group_id = ?1 AND r.state IN ('chosen', 'typing', 'later')
    ) GROUP BY id`, groupId).map(row => [row.id, row.seq]))
    return this.get(groupId).members.map(member => member.id).sort((a, b) => (spoke.get(a) ?? 0) - (spoke.get(b) ?? 0))
  }

  /** Who of `among` said something last; the first of them when none ever did. */
  lastSpeaker(groupId, among) {
    return this.db.one(`SELECT author_id FROM group_messages WHERE group_id = ? AND author_id IN (${marks(among)}) ORDER BY seq DESC LIMIT 1`, groupId, ...among)?.author_id ?? among[0]
  }

  // ── partners talking among themselves ──

  /** How many messages the partners wrote on one another's word since the user last had a say. */
  chainLength(groupId) {
    return Number(this.db.one(`SELECT COUNT(*) AS n FROM group_messages WHERE group_id = ?1 AND chained = 1
      AND seq > (SELECT counted_from FROM groups WHERE id = ?1)
      AND seq > COALESCE((SELECT MAX(seq) FROM group_messages WHERE group_id = ?1 AND origin = 'user'), 0)`, groupId).n)
  }

  /** The two who spoke last, for asking the user about them. */
  chainPartners(groupId) {
    return [...new Set(this.db.all('SELECT author_id FROM group_messages WHERE group_id = ? AND chained = 1 ORDER BY seq DESC LIMIT 20', groupId).map(row => row.author_id))].slice(0, 2).reverse()
  }

  /** `anew` starts the count again, as the user's word does. */
  setHalt(groupId, halt, { anew = false } = {}) {
    this.db.run('UPDATE groups SET halt = ?, counted_from = CASE WHEN ? THEN ? ELSE counted_from END, updated_at = ? WHERE id = ?', halt, anew ? 1 : 0, this.latestSeq(groupId), this.now(), groupId)
    return this.get(groupId)
  }

  /** In a group with a goal, something came of the talk: the count begins again. Any other group counts on. */
  progressed(groupId) {
    this.db.run('UPDATE groups SET counted_from = ? WHERE id = ? AND EXISTS (SELECT 1 FROM board_tasks WHERE group_id = groups.id)', this.latestSeq(groupId), groupId)
  }

  // ── work handed out in the group ──

  getWork(id) {
    const row = this.db.one('SELECT * FROM group_work WHERE id = ?', id)
    if (!row) throw new PartnerError('not-found', '没有这件工作')
    return toWork(row)
  }

  work(groupId, { states = WORK_STATES, partnerId = null } = {}) {
    return this.db.all(`SELECT * FROM group_work WHERE group_id = ? AND state IN (${marks(states)}) AND (? IS NULL OR partner_id = ?) ORDER BY created_at, rowid`, groupId, ...states, partnerId, partnerId).map(toWork)
  }

  /** The work done in a session that is not over, for passing on what the session reports. */
  workOfSession(sessionId) {
    return this.db.all(`SELECT * FROM group_work WHERE session_id = ? AND state IN (${marks(OPEN_WORK)}) ORDER BY created_at, rowid`, sessionId, ...OPEN_WORK).map(toWork)
  }

  /** Work whose end, or whose waiting for somebody, the group was not told of. */
  untold(groupId, partnerId = null) {
    return this.work(groupId, { states: ['waiting', 'done', 'failed'], partnerId }).filter(row => row.reportId === null)
  }

  /**
   * Every piece of work is one go at a task of the board: at a new one, a part of what the group is for, unless `taskIds` names it. Several are faults mended or
   * looked at in one go: `request.also` keeps all but the first.
   * @param {{ groupId: string, partnerId: string, messageId: string, assignedBy: string | null, title: string,
   *   request: { brief: string, messageIds: string[], projectId?: string, checks?: boolean, returned?: number }, taskIds?: string[], sessionId?: string | null, own?: boolean }} work - `messageIds`: what
   *   asked for it; `checks`: it looks at what another partner did for the task; `returned`: the task came back, for the how manieth time (0: the user's word),
   *   and goes on in `sessionId`; `own`: the partner that leads kept it for itself, so nobody is to look at it; `bug`: it mends what somebody found wrong, null being the user.
   */
  addWork({ groupId, partnerId, messageId, assignedBy, title, request, taskIds: [taskId = null, ...also] = [], sessionId = null, own = false, bug = null }) {
    const [id, now] = [randomUUID(), this.now()]
    const name = cut(title.replace(/\s+/g, ' ').trim(), WORK_TITLE_MAX)
    return this.db.transaction(() => {
      const whole = this.board.ofGroup(groupId)
      const parentId = whole?.closed === null ? whole.id : null
      // There is more to do than what the lead concluded from.
      if (parentId) this.board.takenBack(parentId)
      const task = taskId ?? (bug && this.reported(parentId, partnerId, name, bug.raisedBy)) ?? this.board.add({ parentId, title: name || '新的工作', goal: request.brief, ownerId: partnerId,
        assignedBy: own ? partnerId : assignedBy, projectId: request.projectId ?? this.onlyProject(groupId), ...(bug && { kind: 'bug', raisedBy: bug.raisedBy, steps: bug.steps }) }).id
      this.db.run(`INSERT INTO group_work (id, group_id, partner_id, message_id, assigned_by, session_id, title, request_json, task_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, groupId, partnerId, messageId, assignedBy, sessionId, name, JSON.stringify({ ...request, ...(also.length && { also }) }), task, now, now)
      return this.getWork(id)
    })
  }

  // A fault of that name that is on the board already and nobody works on.
  reported(parentId, partnerId, title, raisedBy) {
    const packed = text => text.replace(/\s+/g, '')
    const task = this.faults(parentId).find(row => row.raisedBy === raisedBy && [null, partnerId].includes(row.ownerId) && packed(row.title) === packed(title))
    return task && this.take(task, partnerId)
  }

  // Whoever begins on it has it.
  take(task, partnerId) { return this.board.update(task.id, { owner: { kind: 'partner', id: partnerId } }).id }

  // The faults written down as parts of a task that nobody began on, the oldest first.
  faults(parentId) {
    return parentId ? this.board.parts(parentId).filter(task => task.kind === 'bug' && task.closed === null && !this.lastRun(task.id)) : []
  }

  /** Those of what a group is for that a partner may begin on, whomever they were meant for: the group may have agreed on somebody else. The user's own are not. */
  openFaults(groupId) { return this.faults(this.board.ofGroup(groupId)?.id).filter(task => task.ownerKind !== 'user') }

  /** @returns {string[]} those of the faults `ids` that still wait for somebody; they are the partner's now. */
  takeFaults(groupId, partnerId, ids) {
    return this.openFaults(groupId).filter(task => ids.includes(task.id)).map(task => this.take(task, partnerId))
  }

  /** The last thing somebody said in a group, null being the user; for how a fault shows. */
  lastWordOf(groupId, authorId) {
    return this.select('m.group_id = ? AND m.origin = ? AND m.author_id IS ? ORDER BY m.seq DESC LIMIT 1', groupId, authorId === null ? 'user' : 'partner', authorId)[0] ?? null
  }

  /**
   * What the lead put to the user last. Whatever the user says next in the group answers it.
   * @returns {{ message: GroupMessage, question: string, options: string[], answeredSeq: number | null } | null} `answeredSeq` null: it is open.
   */
  lastQuestion(groupId) {
    const [message] = this.select("m.group_id = ? AND m.origin = 'partner' AND json_extract(m.content_json, '$.asks') IS NOT NULL ORDER BY m.seq DESC LIMIT 1", groupId)
    if (!message) return null
    const { seq } = this.db.one("SELECT MIN(seq) AS seq FROM group_messages WHERE group_id = ? AND origin = 'user' AND seq > ?", groupId, message.seq)
    return { message, ...message.content.asks, answeredSeq: seq === null ? null : Number(seq) }
  }

  /** The question the user has not answered yet, or null. */
  openQuestion(groupId) {
    const question = this.lastQuestion(groupId)
    return question?.answeredSeq === null ? question : null
  }

  onlyProject(groupId) {
    const { projectIds } = this.get(groupId)
    return projectIds.length === 1 ? projectIds[0] : null
  }

  /** @returns {import('../board/store.js').BoardRow[]} the tasks a piece of work is a go at, without those deleted since. */
  tasksOf({ taskId, request }) { return [taskId, ...request.also ?? []].map(id => this.board.find(id)).filter(Boolean) }

  /** What goes on along with a task: all its last go was at and did not bring to an end. What was handed in is looked at one by one. */
  unfinishedWith(task, run) {
    return task.deliveredAt !== null ? [task] : this.tasksOf(run).filter(row => row.id === task.id || row.closed === null && row.deliveredAt === null && this.lastRun(row.id).id === run.id)
  }

  /** The last go at a task by whoever does it. */
  lastRun(taskId) {
    const row = this.db.one(`SELECT * FROM ${GOES} WHERE json_extract(request_json, '$.checks') IS NULL ORDER BY created_at DESC, nth DESC LIMIT 1`, taskId)
    return row ? toWork(row) : null
  }

  /** The open work of whoever looks at what was handed in for a task. */
  checkRun(taskId) {
    const row = this.db.one(`SELECT * FROM ${GOES} WHERE json_extract(request_json, '$.checks') = 1 AND state IN (${marks(OPEN_WORK)}) ORDER BY created_at DESC LIMIT 1`, taskId, ...OPEN_WORK)
    return row ? toWork(row) : null
  }

  checking(taskId) { return this.checkRun(taskId) !== null }

  /** The last message another partner named this one in, after the message `sinceId`. */
  lastWordTo(groupId, partnerId, sinceId) {
    return this.select(`m.group_id = ? AND m.origin = 'partner' AND m.author_id != ? AND EXISTS (SELECT 1 FROM json_each(m.mentions_json) WHERE value = ?)
      AND m.seq > COALESCE((SELECT seq FROM group_messages WHERE id = ?), 0) ORDER BY m.seq DESC LIMIT 1`, groupId, partnerId, partnerId, sinceId)[0] ?? null
  }

  // The last go at each part of what the group is for, the oldest part first.
  parts(groupId) {
    return this.db.all('SELECT t.id FROM board_tasks t JOIN board_tasks p ON p.id = t.parent_id WHERE p.group_id = ? ORDER BY t.created_at, t.rowid', groupId)
      .map(({ id }) => ({ task: this.board.get(id), work: this.lastRun(id) })).filter(({ work }) => work)
  }

  // What was done in one go is one row: `tasks` are all of them, `task` the first.
  together(rows) {
    const goes = new Map()
    for (const { task, work } of rows) goes.has(work.id) ? goes.get(work.id).tasks.push(task) : goes.set(work.id, { task, tasks: [task], work })
    return [...goes.values()]
  }

  /** What a partner did for the goal of the group and is not at now: it goes on with it when it comes back. The newest last. */
  finished(groupId, partnerId) {
    return this.together(this.parts(groupId).filter(({ task, work }) => work.partnerId === partnerId && !OPEN_WORK.includes(work.state) && task.closed !== 'dropped')).slice(-FINISHED_MAX)
  }

  /**
   * Who looks at what was handed in for a task: whoever found the fault, else whoever gave the work out; the lead for somebody who is gone. Nobody looks at their own work.
   * @returns {string | null} a member of the group; null is the user.
   */
  reviewer(groupId, task, work) {
    const asked = task.kind === 'bug' ? task.raisedBy : task.assignedBy
    if (asked === null) return null
    const present = new Set(this.get(groupId).members.filter(member => !member.resting && member.id !== work.partnerId).map(member => member.id))
    return [asked, this.board.ofGroup(groupId)?.ownerId].find(id => present.has(id)) ?? null
  }

  /** What others handed in and this partner is to look at. */
  toReview(groupId, partnerId) {
    return this.together(this.parts(groupId).filter(({ task, work }) => task.closed === null && task.deliveredAt !== null && work.partnerId !== partnerId && this.reviewer(groupId, task, work) === partnerId))
  }

  /**
   * Moves work on; work that is over stays as it ended.
   * @param {string} id
   * @param {{ state?: string, sessionId?: string, done?: number | null, total?: number | null, now?: string, waitingFor?: string, result?: { text: string, files?: object[] }, request?: object, untold?: boolean }} changes -
   *   `untold` has the group told of it (again); `request.handed` holds the messages that work which waited was handed last.
   * @returns {object | null} null when it was over already.
   */
  updateWork(id, { state, sessionId, done, total, now, waitingFor = null, result, request, untold = false }) {
    const current = this.getWork(id)
    if (!OPEN_WORK.includes(current.state)) return null
    const next = state ?? current.state
    const at = this.now()
    return this.db.transaction(() => {
      this.db.run(`UPDATE group_work SET state = ?, session_id = ?, steps_done = ?, steps_total = ?, now_text = ?, waiting_for = ?, result_json = ?, request_json = ?, report_id = ?, updated_at = ?, ended_at = ? WHERE id = ?`,
        next, sessionId ?? current.sessionId, done === undefined ? current.done : done, total === undefined ? current.total : total, now ?? current.now,
        next === 'waiting' ? waitingFor ?? current.waitingFor : null, result === undefined ? current.result && JSON.stringify(current.result) : JSON.stringify(result),
        JSON.stringify(request ?? current.request), untold ? null : current.reportId, at, OPEN_WORK.includes(next) ? null : at, id)
      for (const task of current.request.checks ? [] : this.tasksOf(current)) {
        if (sessionId && sessionId !== current.sessionId) this.board.inSession(task.id, sessionId)
        if (next === 'done') {
          this.board.delivered(task.id, result ?? current.result)
          // Where nobody leads, whoever asked has the answer in the group, and that is the end of it.
          if (task.assignedBy !== null && !this.board.ofGroup(current.groupId)) this.board.close(task.id)
        }
      }
      return this.getWork(id)
    })
  }

  /** The session of work that was over before its start was confirmed. */
  keepSession(workId, sessionId) {
    this.db.run('UPDATE group_work SET session_id = ? WHERE id = ?', sessionId, workId)
    const work = this.getWork(workId)
    if (sessionId && !work.request.checks) for (const task of this.tasksOf(work)) this.board.inSession(task.id, sessionId)
    return work
  }

  setReported(workId, messageId) {
    this.db.run('UPDATE group_work SET report_id = ?, updated_at = ? WHERE id = ?', messageId, this.now(), workId)
    return this.getWork(workId)
  }
}
