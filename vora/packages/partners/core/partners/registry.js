import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { isAbsolute, join } from 'node:path'
import { PartnerDatabase } from './database.js'
import { PartnerError } from './errors.js'
import { DEFAULT_SOUL, PartnerHome, assertPartnerId } from './home.js'
import { validatePartnerName } from './names.js'
import { LINK_ROLES, MESSAGE_ROLES, PARTNER_KINDS, PARTNER_STATUSES, TASK_KINDS } from './schema.js'
import { LEARNED_PROFILE_FILE, LearnedProfile } from './learned-profile.js'
import { USER_PROFILE_FILE, UserProfile } from './user-profile.js'
import { assertTextSize } from './files.js'
import { assertAvatarValue } from './avatars.js'
import { adoptLinkedFolders } from './linked-folders.js'
import { PartnerAttachments } from './attachments.js'
import { assertLeaves, leavesOf } from './abilities.js'

export const DATABASE_FILE = 'partners.db'
export const PARTNERS_DIRECTORY = 'partners'
// Each task's own files: what the user sends it, and the files written for the engine to read.
export const TASKS_DIRECTORY = 'tasks'
// Where version 2 kept them, as direct sessions; moved to TASKS_DIRECTORY on open.
const DIRECT_DIRECTORY = 'direct'
// The working directories of dialogue tasks, by the UTC day each was created (Cindy's dialogues/<date>/<id>/).
export const DIALOGUES_DIRECTORY = 'dialogues'
// Private working directories for empty projects (no user folders attached).
export const PROJECTS_DIRECTORY = 'projects'
// SQL over tasks `t` joined with sessions `s`: the user has written to the task, whether that message was delivered
// or still waits for the engine.
export const TASK_WRITTEN = "(s.queue_json != '[]' OR EXISTS (SELECT 1 FROM messages m WHERE m.session_id = t.session_id))"
const TITLE_MAX_LENGTH = 80
// The one row that stands where a session was cleared; no client is shown it.
const CLEARED = 'cleared'
export const PROJECT_NAME_MAX_LENGTH = 80
const PROJECT_MAX_FOLDERS = 16
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const JOB_TITLE_MAX_LENGTH = 40
export const DESCRIPTION_MAX_LENGTH = 500
// Display-only states; `deleting` is reserved for the deletion protocol.
const SETTABLE_STATUSES = PARTNER_STATUSES.filter(status => status !== 'deleting')

// SQLITE_CONSTRAINT_UNIQUE and, for a TEXT primary key, SQLITE_CONSTRAINT_PRIMARYKEY;
// the message names the violated columns (KB-201).
const SQLITE_UNIQUE_ERRCODES = new Set([2067, 1555])
const isUniqueViolation = (error, columns) => SQLITE_UNIQUE_ERRCODES.has(error?.errcode) && String(error.message).endsWith(`: ${columns}`)

function plainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PartnerError('invalid-json', `${label}必须是对象`)
  return JSON.stringify(value)
}

function optionalText(value, label, max) {
  if (typeof value !== 'string') throw new PartnerError('invalid-profile', `${label}必须是文字`)
  const text = value.trim()
  if ([...text].length > max) throw new PartnerError('invalid-profile', `${label}不能超过 ${max} 个字`)
  return text
}

function jobTitleText(value) {
  const text = optionalText(value, '岗位', JOB_TITLE_MAX_LENGTH)
  if (/[\r\n]/.test(text)) throw new PartnerError('invalid-profile', '岗位必须是一行文字')
  return text
}

// A task's title: one line, trimmed, at most TITLE_MAX_LENGTH characters.
function taskTitle(value) {
  if (typeof value !== 'string') throw new PartnerError('invalid-session', '标题必须是文字')
  return [...value.replace(/\s+/g, ' ').trim()].slice(0, TITLE_MAX_LENGTH).join('')
}

function projectName(value) {
  if (typeof value !== 'string') throw new PartnerError('invalid-project', '项目名称必须是文字')
  const name = value.replace(/\s+/g, ' ').trim()
  if (!name) throw new PartnerError('invalid-project', '项目名称不能为空')
  if ([...name].length > PROJECT_NAME_MAX_LENGTH) throw new PartnerError('invalid-project', `项目名称不能超过 ${PROJECT_NAME_MAX_LENGTH} 个字`)
  return name
}

function projectFolders(value) {
  if (!Array.isArray(value)) throw new PartnerError('invalid-project', '文件夹列表必须是数组')
  if (value.length > PROJECT_MAX_FOLDERS) throw new PartnerError('invalid-project', `一个项目最多关联 ${PROJECT_MAX_FOLDERS} 个文件夹`)
  const seen = new Set()
  const out = []
  for (const folder of value) {
    if (typeof folder !== 'string' || !folder || folder.includes('\0') || !isAbsolute(folder)) {
      throw new PartnerError('invalid-project', '文件夹路径必须是有效的绝对路径')
    }
    if (seen.has(folder)) continue
    seen.add(folder)
    out.push(folder)
  }
  return out
}

function toProject(row) {
  return {
    id: row.id,
    name: row.name,
    folders: JSON.parse(row.folders_json),
    pinnedAt: row.pinned_at,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toPartner(row) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.display_name,
    jobTitle: row.job_title,
    description: row.description,
    avatar: row.avatar,
    status: row.status,
    hiddenAt: row.hidden_at,
    pinnedAt: row.pinned_at,
    system: leavesOf(JSON.parse(row.system_json)),
    attentionReason: row.attention_reason,
    attentionAt: row.attention_at,
    version: row.current_version,
    canonicalSessionId: row.canonical_session_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toVersion(row) {
  return {
    partnerId: row.partner_id,
    version: row.version,
    name: row.display_name,
    jobTitle: row.job_title,
    description: row.description,
    avatar: row.avatar,
    soul: row.identity_source,
    systemPrompt: row.system_prompt,
    capabilities: JSON.parse(row.capabilities_json),
    createdAt: row.created_at,
  }
}

function toMessage(row) {
  return {
    id: row.id,
    sessionId: row.session_id,
    seq: row.seq,
    clientId: row.client_id,
    role: row.role,
    content: JSON.parse(row.content_json),
    toolUseId: row.tool_use_id,
    source: row.source,
    engine: row.engine,
    model: row.model,
    createdAt: row.created_at,
  }
}

// The rows with which the primary model took an input: the user's own, or a marker where the quick model had the
// user's message first and passed it on (quick.js). A message only the quick model read is none.
const TURN_INPUT = `((role = 'user' AND json_extract(content_json, '$.quick') IS NULL)
  OR (role = 'notice' AND json_extract(content_json, '$.kind') IN ('work', 'work-note', 'relay', 'plan-approved', 'group-work', 'request-answer', 'conversation-opened', 'schedule-fired')))`

// The timeline row of an input the engine takes. One that answers a message already in the timeline, or lets a plan of it go ahead, adds only a marker.
// What a group gave the partner to do (groups/work.js) is nobody's message here; the row says who handed it over and what was said.
function inputRow({ id, content }) {
  const { handed, relay, approved, group, answered, opened, scheduled } = content
  if (scheduled) return { role: 'notice', source: 'host', content: { kind: 'schedule-fired', ...(handed ? { work: id } : {}), ...scheduled, text: content.text } }
  if (opened) return { role: 'notice', source: 'host', content: { kind: 'conversation-opened', ...opened, text: content.text } }
  if (answered) return { role: 'notice', source: 'host', content: { kind: 'request-answer', ...(handed ? { work: id } : {}), ...answered, text: content.text } }
  if (group) return { role: 'notice', source: 'host', content: { kind: 'group-work', group, by: content.by, said: content.said, again: content.again, title: content.title, summary: content.summary, text: content.text } }
  if (approved) return { role: 'notice', source: 'host', content: { kind: 'plan-approved', planId: approved.planId } }
  if (handed) return { role: 'notice', source: 'host', content: { kind: 'work', work: id, messageId: handed.messageIds.at(-1), text: handed.text } }
  if (relay) return { role: 'notice', source: 'host', content: { kind: 'relay', messageId: relay.messageIds.at(-1) } }
  return { role: 'user', source: 'user', content }
}

// Engine-independent partner store: profiles and their versions, session links,
// the product timeline and each partner's home directory. `root` is the plugin's
// data directory (`assistant` in packages/data-home).
export class PartnerRegistry {
  constructor(root, { now = () => Date.now(), generateId = randomUUID } = {}) {
    this.root = root
    this.now = now
    this.generateId = generateId
    this.partnersRoot = join(root, PARTNERS_DIRECTORY)
    this.learned = new LearnedProfile(join(root, LEARNED_PROFILE_FILE))
    this.user = new UserProfile(join(root, USER_PROFILE_FILE), this.learned)
    mkdirSync(this.partnersRoot, { recursive: true, mode: 0o700 })
    const adopted = []
    this.db = new PartnerDatabase(join(root, DATABASE_FILE), { 5: db => adopted.push(...adoptLinkedFolders(db, this.partnersRoot, this.now())) })
    for (const file of adopted) rmSync(file, { force: true })
    this.moveDirectFiles()
    this.resumeDeletions()
  }

  close() { this.db.close() }

  // The files of version 2's direct sessions belong to the tasks they became.
  moveDirectFiles() {
    const legacy = join(this.root, DIRECT_DIRECTORY)
    if (existsSync(legacy) && !existsSync(join(this.root, TASKS_DIRECTORY))) renameSync(legacy, join(this.root, TASKS_DIRECTORY))
  }

  home(id) {
    this.require(id)
    return new PartnerHome(this.partnersRoot, id, { now: this.now })
  }

  memory(id) { return this.home(id).memory }

  require(id) {
    assertPartnerId(id)
    const row = this.db.one('SELECT * FROM partner_profiles WHERE id = ?', id)
    if (!row || row.status === 'deleting') throw new PartnerError('not-found', '伙伴不存在')
    return row
  }

  get(id) { return toPartner(this.require(id)) }

  getDefault() {
    const row = this.db.one("SELECT * FROM partner_profiles WHERE kind = 'default' AND status != 'deleting'")
    return row ? toPartner(row) : null
  }

  // Pinned first (latest pin on top), then oldest first so the roster is stable.
  list({ includeHidden = false } = {}) {
    return this.db.all(`SELECT * FROM partner_profiles WHERE status != 'deleting' ${includeHidden ? '' : 'AND hidden_at IS NULL'}
      ORDER BY pinned_at IS NULL, pinned_at DESC, created_at, id`).map(toPartner)
  }

  // The partners kept out of the roster, most recently hidden first.
  hidden() {
    return this.db.all("SELECT * FROM partner_profiles WHERE status != 'deleting' AND hidden_at IS NOT NULL ORDER BY hidden_at DESC, id").map(toPartner)
  }

  // The capabilities of the partner's current profile version.
  capabilities(id) {
    return this.version(id, this.require(id).current_version).capabilities
  }

  version(id, version) {
    this.require(id)
    const row = this.db.one('SELECT * FROM partner_profile_versions WHERE partner_id = ? AND version = ?', id, version)
    if (!row) throw new PartnerError('not-found', `伙伴没有第 ${version} 版资料`)
    return toVersion(row)
  }

  // A new partner is born with version 1, its home and its one canonical
  // session; the canonical session is never replaced afterwards.
  create({ name, jobTitle = '', description = '', avatar = '', soul = DEFAULT_SOUL, capabilities = {}, projects = [], kind = 'custom', origin = null }) {
    const { displayName, nameKey } = validatePartnerName(name)
    const profile = {
      jobTitle: jobTitleText(jobTitle),
      description: optionalText(description, '岗位职责', DESCRIPTION_MAX_LENGTH),
      avatar: assertAvatarValue(avatar),
      capabilities: plainObject(capabilities, '能力'),
    }
    assertTextSize(soul)
    if (!PARTNER_KINDS.includes(kind)) throw new PartnerError('invalid-kind', '伙伴类型无效')
    this.assertNameFree(nameKey)
    if (kind === 'default' && this.getDefault()) throw new PartnerError('default-exists', '默认伙伴已存在')
    const home = this.createHome(soul)
    const now = this.now()
    try {
      this.db.transaction(() => {
        this.db.run(`INSERT INTO partner_profiles (id, kind, display_name, name_key, job_title, description, avatar, status, current_version, created_at, updated_at, greets, origin_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, ?)`, home.id, kind, displayName, nameKey, profile.jobTitle, profile.description, profile.avatar, now, now, kind === 'custom' ? 1 : 0, origin && JSON.stringify({ ...origin, at: now }))
        this.insertVersion(home.id, 1, { displayName, ...profile, soul, systemPrompt: '' }, now)
        const sessionId = randomUUID()
        this.db.run('INSERT INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', sessionId, displayName, now, now)
        this.insertLink(home.id, sessionId, 'canonical', null, 1, now)
        for (const projectId of projects) this.setPartnerProject(home.id, projectId, true)
      })
    } catch (error) {
      home.remove()
      throw this.translate(error)
    }
    return this.get(home.id)
  }

  // Generated IDs are retried until the directory can be created exclusively,
  // so a new partner never lands in a folder that already exists.
  createHome(soul) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const id = assertPartnerId(this.generateId())
      if (this.db.one('SELECT 1 FROM partner_profiles WHERE id = ?', id)) continue
      const home = new PartnerHome(this.partnersRoot, id, { now: this.now })
      try {
        home.create({ soul })
        return home
      } catch (error) {
        if (error.code !== 'home-exists') throw error
      }
    }
    throw new PartnerError('id-exhausted', '无法为伙伴生成可用的 ID')
  }

  assertNameFree(nameKey, exceptId) {
    const row = this.db.one("SELECT id, display_name FROM partner_profiles WHERE name_key = ? AND status != 'deleting'", nameKey)
    if (row && row.id !== exceptId) throw new PartnerError('duplicate-name', `已有同名伙伴「${row.display_name}」`)
  }

  // Profile edits produce a new version that takes effect on the next turn; the
  // canonical session stays. SOUL.md and system_prompt.md are the current value:
  // they are written inside the write transaction, so a concurrent editor waits
  // for the lock instead of interleaving, and are restored if the commit fails.
  // `capabilities` may be a function of the current capabilities, applied
  // inside the transaction, so two edits of different capabilities both land.
  update(id, changes, { expectedVersion } = {}) {
    const edits = {}
    const editCapabilities = typeof changes.capabilities === 'function' ? changes.capabilities : null
    if (changes.name !== undefined) Object.assign(edits, validatePartnerName(changes.name))
    if (changes.jobTitle !== undefined) edits.jobTitle = jobTitleText(changes.jobTitle)
    if (changes.description !== undefined) edits.description = optionalText(changes.description, '岗位职责', DESCRIPTION_MAX_LENGTH)
    if (changes.avatar !== undefined) edits.avatar = assertAvatarValue(changes.avatar)
    if (changes.capabilities !== undefined && !editCapabilities) edits.capabilities = plainObject(changes.capabilities, '能力')
    if (changes.soul !== undefined) { assertTextSize(changes.soul); edits.soul = changes.soul }
    if (changes.systemPrompt !== undefined) { assertTextSize(changes.systemPrompt); edits.systemPrompt = changes.systemPrompt }
    let home, previousFiles
    try {
      this.db.transaction(() => {
        const row = this.require(id)
        if (expectedVersion !== undefined && expectedVersion !== row.current_version) throw new PartnerError('version-conflict', '伙伴资料在你打开后已被修改')
        home = this.home(id)
        const current = this.version(id, row.current_version)
        const files = { soul: home.readSoul(), systemPrompt: home.readSystemPrompt() }
        if (editCapabilities) edits.capabilities = plainObject(editCapabilities(current.capabilities), '能力')
        const next = { displayName: current.name, jobTitle: current.jobTitle, description: current.description, avatar: current.avatar, capabilities: JSON.stringify(current.capabilities), ...files, ...edits }
        if (next.nameKey) this.assertNameFree(next.nameKey, id)
        const unchanged = next.displayName === current.name && next.jobTitle === current.jobTitle && next.description === current.description && next.avatar === current.avatar
          && next.soul === current.soul && next.systemPrompt === current.systemPrompt && next.capabilities === JSON.stringify(current.capabilities)
        if (unchanged) return
        const version = row.current_version + 1
        const now = this.now()
        this.db.run(`UPDATE partner_profiles SET display_name = ?, name_key = COALESCE(?, name_key), job_title = ?, description = ?, avatar = ?, current_version = ?, updated_at = ? WHERE id = ?`,
          next.displayName, next.nameKey ?? null, next.jobTitle, next.description, next.avatar, version, now, id)
        this.insertVersion(id, version, next, now)
        previousFiles = files
        if (next.soul !== files.soul) home.writeSoul(next.soul)
        if (next.systemPrompt !== files.systemPrompt) home.writeSystemPrompt(next.systemPrompt)
      })
    } catch (error) {
      if (previousFiles) {
        home.writeSoul(previousFiles.soul)
        home.writeSystemPrompt(previousFiles.systemPrompt)
      }
      throw this.translate(error)
    }
    return this.get(id)
  }

  setStatus(id, status) {
    if (!SETTABLE_STATUSES.includes(status)) throw new PartnerError('invalid-status', '伙伴状态无效')
    return this.touch(id, 'status = ?', status)
  }

  setHidden(id, hidden) { return this.touch(id, 'hidden_at = ?', hidden ? this.now() : null) }
  setPinned(id, pinned) { return this.touch(id, 'pinned_at = ?', pinned ? this.now() : null) }

  /**
   * How far the partner may go with some of the system abilities (abilities.js); the others stay as they are. The user's
   * choice: it is no part of the profile's versions, and no tool of the partner's makes it.
   */
  setSystem(id, changes) { return this.touch(id, 'system_json = ?', JSON.stringify({ ...this.get(id).system, ...assertLeaves(changes) })) }

  /** Whether a partner has yet to greet the user (core/greeting). */
  greets(id) { return this.require(id).greets === 1 }

  /** It greets the user, once and for all. @returns {object} the message. */
  greeted(id, message) {
    return this.db.transaction(() => {
      this.db.run('UPDATE partner_profiles SET greets = 0 WHERE id = ?', id)
      return this.appendMessage(this.get(id).canonicalSessionId, message)
    })
  }

  /**
   * @typedef {object} PartnerOrigin
   * @property {{ id: string, name: string }} by - the partner that made it.
   * @property {number} at
   * @property {string} reason
   * @property {string[]} said - what the user said of it then.
   * @property {string} first - what it is to do first; empty where nobody said so.
   */
  /** @returns {PartnerOrigin | null} null for one the user made. */
  originOf(id) {
    const origin = JSON.parse(this.require(id).origin_json ?? 'null')
    if (!origin) return null
    const maker = this.db.one('SELECT display_name FROM partner_profiles WHERE id = ?', origin.by.id)
    return { ...origin, by: { id: origin.by.id, name: maker?.display_name ?? origin.by.name } }
  }

  touch(id, assignment, value) {
    this.require(id)
    this.db.run(`UPDATE partner_profiles SET ${assignment}, updated_at = ? WHERE id = ? AND status != 'deleting'`, value, this.now(), id)
    return this.get(id)
  }

  insertVersion(id, version, { displayName, jobTitle, description, avatar, soul, systemPrompt, capabilities }, now) {
    this.db.run(`INSERT INTO partner_profile_versions (id, partner_id, version, display_name, job_title, description, avatar, identity_source, system_prompt, capabilities_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, randomUUID(), id, version, displayName, jobTitle, description, avatar, soul, systemPrompt, capabilities, now)
  }

  insertLink(partnerId, sessionId, role, routeKey, profileVersion, now) {
    if (!LINK_ROLES.includes(role)) throw new PartnerError('invalid-role', '会话关联角色无效')
    this.db.run(`INSERT INTO partner_session_links (id, partner_id, session_id, profile_version, role, route_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, randomUUID(), partnerId, sessionId, profileVersion, role, routeKey, now)
  }

  // Adds a further session to a partner (history, delegation, …). A second
  // canonical link is refused by the database's unique index.
  createSession(partnerId, { role, title = '', routeKey = null }) {
    const row = this.require(partnerId)
    const now = this.now()
    const sessionId = randomUUID()
    try {
      this.db.transaction(() => {
        this.db.run('INSERT INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', sessionId, title, now, now)
        this.insertLink(partnerId, sessionId, role, routeKey, row.current_version, now)
      })
    } catch (error) { throw this.translate(error) }
    return this.session(sessionId)
  }

  // Records the engine's native handle for a product session; the session ID never changes.
  setEngineHandle(sessionId, { engine, engineSessionId, route, workspace }) {
    if (typeof engine !== 'string' || !engine) throw new PartnerError('invalid-engine', '引擎无效')
    const routeJson = route === undefined ? null : plainObject(route, '路由')
    const workspaceJson = workspace === undefined ? null : workspace === null ? null : plainObject(workspace, '工作区')
    try {
      const result = this.db.run(
        workspace === undefined
          ? 'UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), pending_switch_json = NULL, updated_at = ? WHERE id = ?'
          : 'UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), workspace_json = ?, pending_switch_json = NULL, updated_at = ? WHERE id = ?',
        ...(workspace === undefined
          ? [engine, engineSessionId ?? null, routeJson, this.now(), sessionId]
          : [engine, engineSessionId ?? null, routeJson, workspaceJson, this.now(), sessionId]),
      )
      if (result.changes !== 1) throw new PartnerError('not-found', '会话不存在')
    } catch (error) { throw this.translate(error) }
    return this.session(sessionId)
  }

  // The route a product session takes from its next request on; the engine handle stays, and a switch to another
  // engine the user chose before is dropped.
  setRoute(sessionId, route) {
    const result = this.db.run('UPDATE sessions SET route_json = ?, pending_switch_json = NULL, updated_at = ? WHERE id = ?', plainObject(route, '路由'), this.now(), sessionId)
    if (result.changes !== 1) throw new PartnerError('not-found', '会话不存在')
    return this.session(sessionId)
  }

  // Swaps the engine handle of a product session for a rebuilt one. The old
  // native session is kept as a `history` session of the same partner, so every
  // native session the partner ever used can still be traced; the product
  // session ID and its timeline stay.
  replaceEngineHandle(sessionId, { engine, engineSessionId, route, workspace }) {
    if (typeof engine !== 'string' || !engine || typeof engineSessionId !== 'string' || !engineSessionId) throw new PartnerError('invalid-engine', '引擎无效')
    const routeJson = route === undefined ? null : plainObject(route, '路由')
    const workspaceJson = workspace === undefined ? null : workspace === null ? null : plainObject(workspace, '工作区')
    try {
      return this.db.transaction(() => {
        const current = this.ownedSession(sessionId)
        const now = this.now()
        this.db.run(
          workspace === undefined
            ? 'UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), pending_switch_json = NULL, updated_at = ? WHERE id = ?'
            : 'UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), workspace_json = ?, pending_switch_json = NULL, updated_at = ? WHERE id = ?',
          ...(workspace === undefined
            ? [engine, engineSessionId, routeJson, now, sessionId]
            : [engine, engineSessionId, routeJson, workspaceJson, now, sessionId]),
        )
        if (!current.engineSessionId || current.taskKind) return { historySessionId: null }
        const historySessionId = randomUUID()
        this.db.run(`INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          historySessionId, current.title, current.workingDir, current.engine, current.engineSessionId, current.route === null ? null : JSON.stringify(current.route), now, now)
        this.insertLink(current.partnerId, historySessionId, 'history', `rebuilt:${sessionId}`, this.require(current.partnerId).current_version, now)
        return { historySessionId }
      })
    } catch (error) { throw this.translate(error) }
  }

  // How many native sessions a product session has run on: the current one
  // plus every one a rebuild replaced. A migrated predecessor does not count.
  nativeGeneration(sessionId) {
    return 1 + Number(this.db.one("SELECT COUNT(*) AS n FROM partner_session_links WHERE role = 'history' AND route_key = ?", `rebuilt:${sessionId}`).n)
  }

  // The product session holding an engine's native session, or null.
  sessionByEngineHandle(engine, engineSessionId) {
    const row = this.db.one('SELECT id FROM sessions WHERE engine = ? AND engine_session_id = ?', engine, engineSessionId)
    return row ? this.session(row.id) : null
  }

  // Records a native session the partner used before as one of its `history`
  // sessions; recording the same native session again returns that session.
  linkNativeSession(partnerId, { engine, engineSessionId, title = '', routeKey = null }) {
    if (typeof engine !== 'string' || !engine || typeof engineSessionId !== 'string' || !engineSessionId) throw new PartnerError('invalid-engine', '引擎无效')
    const row = this.require(partnerId)
    try {
      return this.db.transaction(() => {
        const existing = this.sessionByEngineHandle(engine, engineSessionId)
        if (existing) {
          if (existing.partnerId !== partnerId) throw new PartnerError('engine-handle-taken', '该引擎会话已属于另一位伙伴')
          return existing
        }
        const now = this.now()
        const sessionId = randomUUID()
        this.db.run('INSERT INTO sessions (id, title, engine, engine_session_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', sessionId, title, engine, engineSessionId, now, now)
        this.insertLink(partnerId, sessionId, 'history', routeKey, row.current_version, now)
        return this.session(sessionId)
      })
    } catch (error) { throw this.translate(error) }
  }

  // Moves the native session off a product session into a `history` session,
  // as a rebuild does, without starting a new one: the next open builds the
  // engine context from the timeline.
  releaseEngineHandle(sessionId) {
    try {
      return this.db.transaction(() => {
        const current = this.ownedSession(sessionId)
        if (!current.engineSessionId) return { historySessionId: null }
        const now = this.now()
        this.db.run('UPDATE sessions SET engine_session_id = NULL, updated_at = ? WHERE id = ?', now, sessionId)
        if (current.taskKind) return { historySessionId: null }
        const historySessionId = randomUUID()
        this.db.run(`INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          historySessionId, current.title, current.workingDir, current.engine, current.engineSessionId, current.route === null ? null : JSON.stringify(current.route), now, now)
        this.insertLink(current.partnerId, historySessionId, 'history', `rebuilt:${sessionId}`, this.require(current.partnerId).current_version, now)
        return { historySessionId }
      })
    } catch (error) { throw this.translate(error) }
  }

  // Empties a session for good: its messages, what waits and the engine's context. One row stays in their place, so
  // positions go on from the last one: feedback and what clients hold name a message by its position (clearedSeq).
  // What the partner had asked the user for there goes with the talk it came from.
  clearSession(sessionId, { route }) {
    this.db.transaction(() => {
      const { seq } = this.appendMessage(sessionId, { role: 'notice', source: 'host', content: { kind: CLEARED } })
      this.db.run('DELETE FROM messages WHERE session_id = ? AND seq < ?', sessionId, seq)
      this.db.run("UPDATE system_requests SET state = 'void', updated_at = ? WHERE session_id = ? AND state = 'open'", this.now(), sessionId)
      this.releaseEngineHandle(sessionId)
      this.setRoute(sessionId, route)
      this.db.run("UPDATE sessions SET queue_json = '[]', queue_paused = 0 WHERE id = ?", sessionId)
    })
  }

  // Where the messages of a session begin after it was last cleared, 0 for one that never was.
  clearedSeq(sessionId) {
    return this.db.one("SELECT seq FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = ?", sessionId, CLEARED)?.seq ?? 0
  }

  // The images and files kept in a partner's home that none of its own chats names any more.
  dropUnusedAttachments(partnerId) {
    const named = this.db.all(`SELECT m.content_json AS json FROM messages m JOIN partner_session_links l ON l.session_id = m.session_id WHERE l.partner_id = ?1
      UNION ALL SELECT s.queue_json FROM sessions s JOIN partner_session_links l ON l.session_id = s.id WHERE l.partner_id = ?1`, partnerId).map(row => row.json).join('\n')
    this.home(partnerId).attachments.removeUnless(id => named.includes(id))
  }

  // Only a canonical session that is really gone is replaced. Concurrent
  // recoveries race on the canonical unique index inside BEGIN IMMEDIATE, so
  // exactly one replacement is created and every caller gets that one.
  restoreCanonical(partnerId) {
    const existing = this.require(partnerId).canonical_session_id
    if (existing) return { session: this.session(existing), restored: false }
    const sessionId = randomUUID()
    try {
      this.db.transaction(() => {
        const row = this.require(partnerId)
        const now = this.now()
        this.db.run('INSERT INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', sessionId, row.display_name, now, now)
        this.insertLink(partnerId, sessionId, 'canonical', null, row.current_version, now)
      })
    } catch (error) {
      const translated = this.translate(error)
      if (translated.code !== 'canonical-exists') throw translated
    }
    const canonical = this.require(partnerId).canonical_session_id
    return { session: this.session(canonical), restored: canonical === sessionId }
  }

  session(sessionId) {
    const row = this.db.one(`SELECT s.*, l.partner_id, l.role, l.profile_version, l.route_key, l.archived_at,
      t.kind AS task_kind, t.project_id AS task_project_id, t.archived_at AS task_archived_at, t.errand_json
      FROM sessions s LEFT JOIN partner_session_links l ON l.session_id = s.id LEFT JOIN tasks t ON t.session_id = s.id WHERE s.id = ?`, sessionId)
    if (!row) throw new PartnerError('not-found', '会话不存在')
    return {
      id: row.id, title: row.title, workingDir: row.working_dir, engine: row.engine, engineSessionId: row.engine_session_id,
      route: row.route_json === null ? null : JSON.parse(row.route_json),
      pendingSwitch: row.pending_switch_json === null ? null : JSON.parse(row.pending_switch_json),
      workspace: row.workspace_json === null ? null : JSON.parse(row.workspace_json),
      partnerId: row.partner_id, taskKind: row.task_kind, projectId: row.task_project_id ?? null, errand: row.errand_json ? JSON.parse(row.errand_json) : null,
      role: row.role, profileVersion: row.profile_version, routeKey: row.route_key,
      archivedAt: row.task_kind ? row.task_archived_at : row.archived_at,
      createdAt: row.created_at, updatedAt: row.updated_at,
    }
  }

  // A session a partner or the user owns as a task; any other is not driven.
  // A task's replaced native sessions are not kept as history: the switch row
  // in its timeline names the one it left.
  ownedSession(sessionId) {
    const current = this.session(sessionId)
    if (!current.partnerId && !current.taskKind) throw new PartnerError('not-found', '会话不属于任何伙伴')
    return current
  }

  // The engine switch the user chose for the session's next input, or null to
  // drop one; the switch itself (replaceEngineHandle) clears it.
  setPendingSwitch(sessionId, route) {
    const result = this.db.run('UPDATE sessions SET pending_switch_json = ? WHERE id = ?', route === null ? null : plainObject(route, '路由'), sessionId)
    if (result.changes === 0) throw new PartnerError('not-found', '会话不存在')
  }

  // ── projects: named collections of 0..16 folders owning project tasks ──

  projects({ archived = false } = {}) {
    const clause = archived === 'all' ? '' : archived ? 'WHERE archived_at IS NOT NULL' : 'WHERE archived_at IS NULL'
    return this.db.all(`SELECT * FROM projects ${clause} ORDER BY created_at DESC, id`).map(toProject)
  }

  project(projectId) {
    if (typeof projectId !== 'string' || !projectId) throw new PartnerError('not-found', '项目不存在')
    const row = this.db.one('SELECT * FROM projects WHERE id = ?', projectId)
    if (!row) throw new PartnerError('not-found', '项目不存在')
    return toProject(row)
  }

  // `partners` are the partners that work in it.
  createProject({ name, folders = [], partners = [] }) {
    const cleanName = projectName(name)
    const cleanFolders = projectFolders(folders)
    const id = this.generateId()
    const now = this.now()
    try {
      this.db.transaction(() => {
        this.db.run(
          'INSERT INTO projects (id, name, folders_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
          id, cleanName, JSON.stringify(cleanFolders), now, now,
        )
        for (const partnerId of partners) this.setPartnerProject(partnerId, id, true)
      })
    } catch (error) { throw this.translate(error) }
    return this.project(id)
  }

  updateProject(projectId, changes = {}) {
    const current = this.project(projectId)
    const nextName = changes.name === undefined ? current.name : projectName(changes.name)
    const nextFolders = changes.folders === undefined ? current.folders : projectFolders(changes.folders)
    const now = this.now()
    const nextPinnedAt = changes.pinned === undefined ? current.pinnedAt : (changes.pinned ? (current.pinnedAt ?? now) : null)
    const nextArchivedAt = changes.archived === undefined ? current.archivedAt : (changes.archived ? (current.archivedAt ?? now) : null)
    try {
      this.db.transaction(() => {
        this.db.run(
          'UPDATE projects SET name = ?, folders_json = ?, pinned_at = ?, archived_at = ?, updated_at = ? WHERE id = ?',
          nextName, JSON.stringify(nextFolders), nextPinnedAt, nextArchivedAt, now, projectId,
        )
        if (changes.partners === undefined) return
        for (const { id } of this.projectPartners(projectId)) if (!changes.partners.includes(id)) this.setPartnerProject(id, projectId, false)
        for (const id of changes.partners) this.setPartnerProject(id, projectId, true)
      })
    } catch (error) { throw this.translate(error) }
    return this.project(projectId)
  }

  // Permanently removes the project, its tasks, and Vora's own private directory
  // for empty projects. Never touches any user folder listed in `folders`.
  deleteProject(projectId) {
    this.project(projectId)
    const taskRows = this.db.all('SELECT session_id FROM tasks WHERE project_id = ?', projectId)
    for (const row of taskRows) this.deleteTask(row.session_id)
    this.db.transaction(() => this.db.run('DELETE FROM projects WHERE id = ?', projectId))
    const privateDir = this.projectRoot(projectId)
    rmSync(privateDir, { recursive: true, force: true })
  }

  // ── the projects each partner works in ──

  // An archived project's link stays for when the project is back, but gives nothing meanwhile.
  partnerProjects(partnerId) {
    return this.db.all(`SELECT p.* FROM partner_projects l JOIN projects p ON p.id = l.project_id
      WHERE l.partner_id = ? AND p.archived_at IS NULL ORDER BY l.created_at, p.created_at, p.id`, partnerId).map(toProject)
  }

  // Every folder a partner may read and write through its projects.
  partnerFolders(partnerId) {
    return [...new Set(this.partnerProjects(partnerId).flatMap(project => project.folders))]
  }

  // In the order of the roster; a hidden partner still works in the project.
  projectPartners(projectId) {
    return this.db.all(`SELECT p.* FROM partner_projects l JOIN partner_profiles p ON p.id = l.partner_id
      WHERE l.project_id = ? AND p.status != 'deleting' ORDER BY p.pinned_at IS NULL, p.pinned_at DESC, p.created_at, p.id`, projectId).map(toPartner)
  }

  setPartnerProject(partnerId, projectId, linked) {
    this.require(partnerId)
    this.project(projectId)
    if (linked) this.db.run('INSERT OR IGNORE INTO partner_projects (partner_id, project_id, created_at) VALUES (?, ?, ?)', partnerId, projectId, this.now())
    else this.db.run('DELETE FROM partner_projects WHERE partner_id = ? AND project_id = ?', partnerId, projectId)
  }

  projectRoot(projectId) {
    if (!SESSION_ID.test(projectId)) throw new PartnerError('not-found', '项目不存在')
    return join(this.root, PROJECTS_DIRECTORY, projectId)
  }

  // ── tasks: the user's own work with an engine, done by a partner where the user chose one ──

  isTask(sessionId) {
    return typeof sessionId === 'string' && Boolean(this.db.one('SELECT 1 FROM tasks WHERE session_id = ?', sessionId))
  }

  // A project task belongs to a project (working_dir stays null); a dialogue task has none and works in a directory of its own.
  // `id` names one that must not be made twice; `errand` says which group has a partner do it (`{ groupId, groupName, by }`).
  createTask({ kind, title = '', projectId = null, route, id: sessionId = this.generateId(), errand = null }) {
    if (!TASK_KINDS.includes(kind)) throw new PartnerError('invalid-session', '任务种类无效')
    if (kind === 'project') {
      if (typeof projectId !== 'string' || !projectId) throw new PartnerError('invalid-session', '项目任务必须指定项目')
      this.project(projectId)
    }
    if (kind === 'dialogue' && projectId !== null) throw new PartnerError('invalid-session', '对话不能属于项目')
    const now = this.now()
    try {
      this.db.transaction(() => {
        this.db.run('INSERT INTO sessions (id, title, working_dir, route_json, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?)', sessionId, taskTitle(title), plainObject(route, '路由'), now, now)
        this.db.run('INSERT INTO tasks (session_id, kind, project_id, created_at, errand_json) VALUES (?, ?, ?, ?, ?)', sessionId, kind, projectId, now, errand && plainObject(errand, '交办'))
      })
    } catch (error) { throw this.translate(error) }
    return this.task(sessionId)
  }

  task(sessionId) {
    if (!this.isTask(sessionId)) throw new PartnerError('not-found', '任务不存在')
    return this.session(sessionId)
  }

  // Newest activity first, as the sidebar lists them. A task the user has not written to yet is the new
  // conversation's draft (taskDraft), not a task: it is listed once its first message is sent. What a group had a partner
  // do is found with that partner and in the group (errands), and here only when `errands` asks for them too.
  tasks({ archived = false, errands = false } = {}) {
    const filter = archived
      ? 't.archived_at IS NOT NULL AND (t.project_id IS NULL OR p.archived_at IS NULL)'
      : 't.archived_at IS NULL AND (t.project_id IS NULL OR p.archived_at IS NULL)'
    return this.db.all(`SELECT t.session_id FROM tasks t
      JOIN sessions s ON s.id = t.session_id
      LEFT JOIN projects p ON p.id = t.project_id
      WHERE ${filter} ${errands ? '' : 'AND t.errand_json IS NULL'} AND ${TASK_WRITTEN}
      ORDER BY s.updated_at DESC, s.id`).map(row => this.session(row.session_id))
  }

  // The new conversation's draft of a kind (in `projectId` for a project): the newest such task nothing has been
  // written to, so coming back to the new conversation finds the same draft instead of piling up empty tasks.
  taskDraft({ kind, projectId = null }) {
    const row = this.db.one(`SELECT t.session_id FROM tasks t JOIN sessions s ON s.id = t.session_id
      WHERE t.kind = ? AND t.project_id IS ? AND t.archived_at IS NULL AND t.errand_json IS NULL
        AND NOT ${TASK_WRITTEN}
      ORDER BY s.created_at DESC, s.id LIMIT 1`, kind, projectId)
    return row ? this.session(row.session_id) : null
  }

  // Gives a project task to a partner, or back to the plain Agent (null). Whoever takes it starts an engine session of
  // their own. A partner that did not work in the project does from now on.
  assignTask(sessionId, partnerId) {
    const task = this.task(sessionId)
    if (task.taskKind !== 'project' && !task.errand) throw new PartnerError('invalid-session', '只有项目里的会话可以关联伙伴')
    try {
      this.db.transaction(() => {
        this.db.run('DELETE FROM partner_session_links WHERE session_id = ?', sessionId)
        if (partnerId !== null) {
          if (task.projectId) this.setPartnerProject(partnerId, task.projectId, true)
          this.insertLink(partnerId, sessionId, 'thread', null, this.require(partnerId).current_version, this.now())
        }
        this.db.run('UPDATE sessions SET engine_session_id = NULL, workspace_json = NULL WHERE id = ?', sessionId)
      })
    } catch (error) { throw this.translate(error) }
    return this.task(sessionId)
  }

  // The tasks a partner does now, drafts and archived ones included; of one project when it is named.
  partnerTasks(partnerId, projectId = null) {
    return this.db.all(`SELECT t.session_id FROM tasks t JOIN partner_session_links l ON l.session_id = t.session_id
      WHERE l.partner_id = ? AND (? IS NULL OR t.project_id = ?) ORDER BY t.created_at, t.session_id`, partnerId, projectId, projectId).map(row => this.session(row.session_id))
  }

  /** Whether a partner opened this conversation for itself (conversations/opening.js): its first input says so, taken or still waiting. */
  openedByPartner(sessionId) {
    return Boolean(this.db.one(`SELECT 1 FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = 'conversation-opened' LIMIT 1`, sessionId))
      || this.queue(sessionId).inputs.some(input => input.content.opened)
  }

  renameTask(sessionId, title) {
    this.task(sessionId)
    this.db.run('UPDATE sessions SET title = ? WHERE id = ?', taskTitle(title), sessionId)
    return this.task(sessionId)
  }

  setTaskArchived(sessionId, archived) {
    this.task(sessionId)
    this.db.run('UPDATE tasks SET archived_at = ? WHERE session_id = ?', archived ? this.now() : null, sessionId)
    return this.task(sessionId)
  }

  // The rows go first, in one transaction; files left behind by a failed removal are only bytes. A dialogue's
  // directory is the plugin's and goes with it; user project folders are never touched.
  deleteTask(sessionId) {
    const task = this.task(sessionId)
    const dialogue = task.taskKind === 'dialogue' ? this.dialogueRoot(task) : null
    this.db.transaction(() => this.db.run('DELETE FROM sessions WHERE id = ?', sessionId))
    rmSync(this.taskRoot(sessionId), { recursive: true, force: true })
    if (dialogue) rmSync(dialogue, { recursive: true, force: true })
  }

  // One nothing was said in, or put in line for, would come up as the user's next draft.
  dropEmptyTask(sessionId) {
    if (this.isTask(sessionId) && !this.messages(sessionId).length && !this.queue(sessionId).inputs.length) this.deleteTask(sessionId)
  }

  /** The conversations in which a partner did what groups gave it, the newest activity first. */
  errands(partnerId, limit) {
    return this.db.all(`SELECT t.session_id FROM tasks t JOIN partner_session_links l ON l.session_id = t.session_id JOIN sessions s ON s.id = t.session_id
      WHERE l.partner_id = ? AND t.errand_json IS NOT NULL ORDER BY s.updated_at DESC, s.id LIMIT ?`, partnerId, limit).map(row => this.session(row.session_id))
  }

  /** Where a partner's engine works in its own chat. */
  partnerWorkingDir(partnerId) {
    const { canonicalSessionId } = this.get(partnerId)
    return (canonicalSessionId ? this.session(canonicalSessionId).workingDir : null) ?? this.home(partnerId).workspace
  }

  // Where a task's engine works: its project's primary folder (or Vora private dir if empty), or its dialogue directory.
  // What a partner does for a group outside any project it does among its own files, as in its own chat.
  taskWorkingDir(sessionId) {
    const task = this.task(sessionId)
    if (task.taskKind === 'project') {
      const project = this.project(task.projectId)
      if (project.folders.length > 0) return project.folders[0]
      const dir = this.projectRoot(project.id)
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      return dir
    }
    if (task.partnerId) return this.partnerWorkingDir(task.partnerId)
    const dir = this.dialogueRoot(task)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    return dir
  }

  taskWritableRoots(sessionId) {
    const task = this.task(sessionId)
    if (task.taskKind !== 'project') return task.partnerId ? this.partnerFolders(task.partnerId) : []
    const project = this.project(task.projectId)
    return project.folders.slice(1)
  }

  dialogueRoot(task) {
    if (!SESSION_ID.test(task.id)) throw new PartnerError('not-found', '任务不存在')
    return join(this.root, DIALOGUES_DIRECTORY, new Date(task.createdAt).toISOString().slice(0, 10), task.id)
  }

  taskRoot(sessionId) {
    if (!SESSION_ID.test(sessionId)) throw new PartnerError('not-found', '任务不存在')
    return join(this.root, TASKS_DIRECTORY, sessionId)
  }

  // The newest plan of a session that the user has not let go ahead; null when there is none.
  openPlan(sessionId) {
    const row = this.db.one(`SELECT * FROM messages WHERE session_id = ?1 AND role = 'plan'
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ?1 AND role = 'notice' AND json_extract(content_json, '$.kind') = 'plan-approved'), 0) ORDER BY seq DESC LIMIT 1`, sessionId)
    return row ? toMessage(row) : null
  }

  // Created on first use, private to the user, as a partner home is.
  taskAttachments(sessionId) {
    this.task(sessionId)
    const root = this.taskRoot(sessionId)
    mkdirSync(root, { recursive: true, mode: 0o700 })
    return new PartnerAttachments(root)
  }

  sessions(partnerId) {
    this.require(partnerId)
    return this.db.all('SELECT session_id FROM partner_session_links WHERE partner_id = ? ORDER BY created_at, id', partnerId).map(row => this.session(row.session_id))
  }

  // Appends to the product timeline. `clientId` makes delivery idempotent: the
  // same engine event written twice yields the first row, not a duplicate.
  // Migration passes the original `id` and `createdAt` so imported rows keep them.
  appendMessage(sessionId, { id = randomUUID(), clientId = id, role, content, toolUseId = null, source, engine = null, model = null, createdAt = this.now(), quiet = false }) {
    if (!MESSAGE_ROLES.includes(role)) throw new PartnerError('invalid-role', `消息角色无效：${role}`)
    if (typeof source !== 'string' || !source) throw new PartnerError('invalid-source', '消息来源不能为空')
    const contentJson = plainObject(content, '消息内容')
    try {
      return this.db.transaction(() => {
        const existing = this.db.one('SELECT * FROM messages WHERE session_id = ? AND client_id = ?', sessionId, clientId)
        if (existing) return toMessage(existing)
        if (!this.db.one('SELECT 1 FROM sessions WHERE id = ?', sessionId)) throw new PartnerError('not-found', '会话不存在')
        const seq = Number(this.db.one('SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM messages WHERE session_id = ?', sessionId).seq)
        this.db.run(`INSERT INTO messages (id, session_id, seq, client_id, role, content_json, tool_use_id, source, engine, model, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, sessionId, seq, clientId, role, contentJson, toolUseId, source, engine, model, createdAt)
        if (!quiet) this.db.run('UPDATE sessions SET updated_at = ? WHERE id = ?', this.now(), sessionId)
        return toMessage(this.db.one('SELECT * FROM messages WHERE id = ?', id))
      })
    } catch (error) { throw this.translate(error) }
  }

  messages(sessionId) {
    return this.db.all('SELECT * FROM messages WHERE session_id = ? ORDER BY seq', sessionId).map(toMessage)
  }

  // The newest `limit` rows before `beforeSeq` (or the newest of all), oldest
  // first; `roles` keeps only rows of those roles, `exceptWork` leaves out those of one task
  // (quick.js), but for what a group handed over: that is what was asked, not a step of it. What only the models are to
  // know (errand.js) is never among them.
  messagePage(sessionId, { beforeSeq = null, limit = 200, roles = null, exceptWork = null } = {}) {
    const where = [`AND json_extract(content_json, '$.kind') IS NOT 'errand'`, beforeSeq === null ? '' : 'AND seq < ?', roles ? `AND role IN (${roles.map(() => '?').join(', ')})` : '', exceptWork ? "AND (json_extract(content_json, '$.work') IS NOT ? OR json_extract(content_json, '$.kind') IN ('group-work', 'request-answer', 'schedule-fired'))" : ''].join(' ')
    const rows = this.db.all(`SELECT * FROM messages WHERE session_id = ? ${where} ORDER BY seq DESC LIMIT ?`,
      sessionId, ...(beforeSeq === null ? [] : [beforeSeq]), ...(roles ?? []), ...(exceptWork ? [exceptWork] : []), limit + 1)
    return { messages: rows.slice(0, limit).reverse().map(toMessage), hasMore: rows.length > limit }
  }

  // The first `limit` rows of a role, oldest first.
  firstMessages(sessionId, role, limit) {
    return this.db.all('SELECT * FROM messages WHERE session_id = ? AND role = ? ORDER BY seq LIMIT ?', sessionId, role, limit).map(toMessage)
  }

  // The newest `limit` messages the user wrote after the time `since`, in any chat, oldest first.
  userWords({ since, limit }) {
    return this.db.all("SELECT * FROM messages WHERE role = 'user' AND source = 'user' AND created_at > ? ORDER BY created_at DESC, seq DESC LIMIT ?", since, limit).map(toMessage).reverse()
  }

  // The newest `limit` messages the user wrote in a session, oldest first.
  wordsOfUser(sessionId, limit) {
    return this.db.all("SELECT * FROM messages WHERE session_id = ? AND role = 'user' AND source = 'user' ORDER BY seq DESC LIMIT ?", sessionId, limit).map(toMessage).reverse()
  }

  // Whether the user said anything in a session after `seq`.
  userSpokeAfter(sessionId, seq) {
    return Boolean(this.db.one("SELECT 1 FROM messages WHERE session_id = ? AND seq > ? AND role = 'user' AND source = 'user' LIMIT 1", sessionId, seq))
  }

  // The rows after `seq`, oldest first.
  messagesAfter(sessionId, seq) {
    return this.db.all('SELECT * FROM messages WHERE session_id = ? AND seq > ? ORDER BY seq', sessionId, seq ?? 0).map(toMessage)
  }

  // The newest `limit` rows of one task of the partner's (quick.js), oldest first.
  workRows(sessionId, workId, limit) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ? AND json_extract(content_json, '$.work') = ? ORDER BY seq DESC LIMIT ?`, sessionId, workId, limit).map(toMessage).reverse()
  }

  // The newest `limit` messages between the user and the quick model that the primary model has not been told, oldest
  // first: those since its last input or since its context was rebuilt from the timeline.
  quickChatSince(sessionId, limit) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ? AND role IN ('user', 'assistant') AND json_extract(content_json, '$.quick') = 1
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ? AND (role = 'agent_switch' OR ${TURN_INPUT})), 0) ORDER BY seq DESC LIMIT ?`, sessionId, sessionId, limit).map(toMessage).reverse()
  }

  // What the primary model took last, when that is a task which stopped before it was done: the user stopped it, or the
  // Host went away and nothing closed it. Returns the user's words that began it; null otherwise.
  stoppedWork(sessionId) {
    const last = this.db.one(`SELECT content_json FROM messages WHERE session_id = ? AND ${TURN_INPUT} ORDER BY seq DESC LIMIT 1`, sessionId)
    const { work } = last ? JSON.parse(last.content_json) : {}
    if (!work) return null
    const of = kind => {
      const row = this.db.one(`SELECT content_json FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = ? AND json_extract(content_json, '$.work') = ?`, sessionId, kind, work)
      return row && JSON.parse(row.content_json)
    }
    const end = of('work-end')
    return !end || end.outcome === 'interrupted' ? of('work')?.text ?? of('group-work')?.title ?? of('request-answer')?.name ?? of('schedule-fired')?.title ?? null : null
  }

  // The newest `limit` voice-call notes after the primary model's latest input, oldest first (voice-call.js).
  voiceCallsSince(sessionId, limit) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = 'voice-call'
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ? AND ${TURN_INPUT}), 0) ORDER BY seq DESC LIMIT ?`, sessionId, sessionId, limit).map(toMessage).reverse()
  }

  /** What the partner's own chat was told of its work for groups after `seq`, oldest first; without `seq`, since the primary model's latest input. */
  errandsSince(sessionId, seq = null) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = 'errand'
      AND seq > COALESCE(?, (SELECT MAX(seq) FROM messages WHERE session_id = ? AND (role = 'agent_switch' OR ${TURN_INPUT})), 0) ORDER BY seq`, sessionId, seq, sessionId).map(toMessage)
  }

  // The newest message a person would recognise as the conversation: the user's or the partner's words. What the
  // partner writes while it is still on the task `exceptWork` is not said yet, nor are the messages `coming`.
  lastConversationMessage(sessionId, exceptWork = null, coming = []) {
    const row = this.db.one(`SELECT * FROM messages WHERE session_id = ?1 AND role IN ('user', 'assistant')
      AND (json_extract(content_json, '$.text') != '' OR json_array_length(content_json, '$.images') > 0)
      AND (?2 IS NULL OR json_extract(content_json, '$.work') IS NOT ?2)
      AND id NOT IN (SELECT value FROM json_each(?3)) ORDER BY seq DESC LIMIT 1`, sessionId, exceptWork, JSON.stringify(coming))
    return row ? toMessage(row) : null
  }

  // The handoff a rebuilt engine still owes: the latest agent_switch row with no
  // turn-opening input after it (the user's, or one relayed for the user).
  // Derived from the timeline, so it survives restarts.
  pendingHandoff(sessionId) {
    const row = this.db.one(`SELECT * FROM messages WHERE session_id = ? AND role = 'agent_switch'
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ? AND ${TURN_INPUT}), 0) ORDER BY seq DESC LIMIT 1`, sessionId, sessionId)
    return row ? toMessage(row) : null
  }

  // Inputs waiting for the engine. They are not part of the timeline until dispatched.
  queue(sessionId) {
    const row = this.db.one('SELECT queue_json, queue_paused FROM sessions WHERE id = ?', sessionId)
    if (!row) throw new PartnerError('not-found', '会话不存在')
    return { paused: row.queue_paused === 1, inputs: JSON.parse(row.queue_json) }
  }

  // Idempotent by clientId: an input already queued or already in the timeline is not queued twice.
  // `timeZone` is the zone of the device the input was written on; it travels
  // with the input to the engine and is not part of the timeline row.
  // `next` puts it before everything that waits, after those put there before it.
  enqueueInput(sessionId, { clientId, content, timeZone, next = false, id = randomUUID(), createdAt = this.now() }) {
    if (typeof clientId !== 'string' || !clientId) throw new PartnerError('invalid-input', '输入缺少 clientId')
    plainObject(content, '输入内容')
    if (timeZone !== undefined && (typeof timeZone !== 'string' || !timeZone)) throw new PartnerError('invalid-time-zone', '时区必须是非空字符串')
    return this.db.transaction(() => {
      const { inputs } = this.queue(sessionId)
      const queued = inputs.find(input => input.clientId === clientId)
      if (queued) return { input: queued, queued: true, duplicate: true }
      if (this.db.one('SELECT 1 FROM messages WHERE session_id = ? AND client_id = ?', sessionId, clientId)) return { input: null, queued: false, duplicate: true }
      const input = { id, clientId, content, ...(timeZone ? { timeZone } : {}), ...(next ? { next } : {}), createdAt }
      const at = next ? inputs.findLastIndex(row => row.next) + 1 : inputs.length
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(inputs.toSpliced(at, 0, input)), this.now(), sessionId)
      return { input, queued: true, duplicate: false }
    })
  }

  findMessageById(sessionId, id) {
    const row = this.db.one('SELECT * FROM messages WHERE session_id = ? AND id = ?', sessionId, id)
    return row ? toMessage(row) : null
  }

  findMessage(sessionId, clientId) {
    const row = this.db.one('SELECT * FROM messages WHERE session_id = ? AND client_id = ?', sessionId, clientId)
    return row ? toMessage(row) : null
  }

  /** @returns {{ name: string, arguments: unknown } | null} the call an engine asks about, once it is in the timeline. */
  toolCall(sessionId, toolUseId) {
    const row = this.db.one("SELECT content_json FROM messages WHERE session_id = ? AND tool_use_id = ? AND role = 'tool_use'", sessionId, toolUseId)
    if (!row) return null
    const { name, arguments: args } = JSON.parse(row.content_json)
    return { name, arguments: args }
  }

  // Moves the oldest queued input into the timeline as the user's message (an
  // input keeps its id there, so whether an input was sent or deleted can be
  // told after it left the queue) and hands it to `deliver`, in one
  // transaction: when delivery throws, nothing changes, so the input stays
  // first in the queue. With `expected`, the input is taken only while it is
  // still first and unchanged (it was prepared for the engine before this
  // transaction); otherwise nothing is taken.
  dispatchInput(sessionId, { engine = null, expected = null, deliver }) {
    try {
      return this.db.transaction(() => {
        if (expected && JSON.stringify(this.queue(sessionId).inputs[0] ?? null) !== JSON.stringify(expected)) return null
        const input = this.shiftInput(sessionId)
        if (!input) return null
        const message = this.appendMessage(sessionId, { id: input.id, clientId: input.clientId, ...inputRow(input), engine })
        deliver({ input })
        return { input, message }
      })
    } catch (error) { throw this.translate(error) }
  }

  // Takes the oldest input for dispatch, unless the queue is paused.
  shiftInput(sessionId) {
    return this.db.transaction(() => {
      const { paused, inputs } = this.queue(sessionId)
      if (paused || inputs.length === 0) return null
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(inputs.slice(1)), this.now(), sessionId)
      return inputs[0]
    })
  }

  // The inputs by which a group gave the session a piece of work, oldest first: those in the timeline, then those that wait.
  groupInputs(sessionId, workId) {
    const taken = this.db.all(`SELECT * FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = 'group-work' AND json_extract(content_json, '$.group.workId') = ? ORDER BY seq`, sessionId, workId).map(toMessage)
    return [...taken, ...this.queue(sessionId).inputs.filter(input => input.content.group?.workId === workId).map(input => ({ ...input, queued: true }))]
  }

  // What the user was asked for a group's work and answered, oldest first, up to when it ended.
  answeredFor(sessionId, workId, endedAt) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ?1 AND created_at <= ?3
      AND seq > (SELECT MIN(seq) FROM messages WHERE session_id = ?1 AND role = 'notice' AND json_extract(content_json, '$.kind') = 'group-work' AND json_extract(content_json, '$.group.workId') = ?2)
      AND (role IN ('approval', 'ask_user') AND json_extract(content_json, '$.outcome') IN ('allowed', 'rejected', 'answered') OR role = 'notice' AND json_extract(content_json, '$.kind') = 'plan-approved')
      ORDER BY seq`, sessionId, workId, endedAt ?? Number.MAX_SAFE_INTEGER).map(toMessage)
  }

  // Moves one queued input, wherever it waits, into the timeline as a message
  // the running turn read; it keeps its id there, like a dispatched one. Null
  // when no such input waits. `work` is the task the turn is on, if any.
  takeSteered(sessionId, clientId, { engine = null, work = null } = {}) {
    return this.db.transaction(() => {
      const { inputs } = this.queue(sessionId)
      const input = inputs.find(row => row.clientId === clientId)
      if (!input) return null
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(inputs.filter(row => row !== input)), this.now(), sessionId)
      const { handed } = input.content
      if (handed) return this.appendMessage(sessionId, { id: input.id, clientId, role: 'notice', content: { kind: 'work-note', ...(work ? { work } : {}), messageId: handed.messageIds.at(-1), text: handed.text }, source: 'host', engine })
      return this.appendMessage(sessionId, { id: input.id, clientId, role: 'user', content: { ...input.content, steer: true }, source: 'user', engine })
    })
  }

  // Replaces the content of an input that is still queued; one already
  // dispatched is part of the timeline and cannot change.
  updateInput(sessionId, inputId, content) {
    plainObject(content, '输入内容')
    return this.db.transaction(() => {
      const { inputs } = this.queue(sessionId)
      const index = inputs.findIndex(input => input.id === inputId)
      if (index === -1) return null
      const input = { ...inputs[index], content }
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(inputs.with(index, input)), this.now(), sessionId)
      return input
    })
  }

  removeInput(sessionId, inputId) {
    return this.db.transaction(() => {
      const { inputs } = this.queue(sessionId)
      const rest = inputs.filter(input => input.id !== inputId)
      if (rest.length === inputs.length) return false
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(rest), this.now(), sessionId)
      return true
    })
  }

  // A Host start holds every queue that still has inputs: what waited when
  // the Host stopped goes out only when the user continues it (KB-090).
  // Returns the sessions it held.
  holdWaitingQueues() {
    return this.db.transaction(() => {
      const held = this.db.all("SELECT id FROM sessions WHERE queue_paused = 0 AND queue_json != '[]'").map(row => row.id)
      if (held.length) this.db.run("UPDATE sessions SET queue_paused = 1 WHERE queue_paused = 0 AND queue_json != '[]'")
      return held
    })
  }

  setQueuePaused(sessionId, paused) {
    const result = this.db.run('UPDATE sessions SET queue_paused = ?, updated_at = ? WHERE id = ?', paused ? 1 : 0, this.now(), sessionId)
    if (result.changes !== 1) throw new PartnerError('not-found', '会话不存在')
    return this.queue(sessionId)
  }

  // History search covers every session linked to the partner (canonical,
  // history, threads, group lines, …) and nothing else: the partner is the
  // join key, so another partner's sessions can never match. A hit in a
  // project task names the project and the task.
  searchMessages(partnerId, query, { limit = 10 } = {}) {
    this.require(partnerId)
    if (typeof query !== 'string' || !query.trim()) throw new PartnerError('invalid-query', '检索词不能为空')
    return this.db.all(`SELECT m.*, l.role AS link_role, p.name AS project_name, s.title AS session_title, t.session_id AS task_id FROM messages m
      JOIN partner_session_links l ON l.session_id = m.session_id JOIN sessions s ON s.id = m.session_id
      LEFT JOIN tasks t ON t.session_id = m.session_id LEFT JOIN projects p ON p.id = t.project_id
      WHERE l.partner_id = ? AND m.role IN ('user', 'assistant') AND instr(lower(json_extract(m.content_json, '$.text')), lower(?)) > 0
      ORDER BY m.created_at DESC, m.seq DESC LIMIT ?`, partnerId, query.trim(), limit)
      .map(row => ({ ...toMessage(row), linkRole: row.link_role, task: row.task_id === null ? null : { project: row.project_name, title: row.session_title } }))
  }

  messageWindow(partnerId, sessionId, seq, { before = 2, after = 2 } = {}) {
    this.require(partnerId)
    const link = this.db.one('SELECT role FROM partner_session_links WHERE partner_id = ? AND session_id = ?', partnerId, sessionId)
    if (!link) throw new PartnerError('not-found', '这条会话不属于当前伙伴')
    return this.db.all('SELECT * FROM messages WHERE session_id = ? AND seq BETWEEN ? AND ? ORDER BY seq', sessionId, seq - before, seq + after).map(toMessage)
  }

  // Deleting a partner removes its profile, versions, home, session links and
  // the sessions and messages under its name in this database; a project task
  // it did is the user's and stays. Engine-native
  // sessions (DSH Session files) are outside this store and stay. The default
  // partner cannot be deleted. `deleting` is committed first so an interrupted
  // deletion is finished on the next open instead of leaving half a partner.
  delete(id) {
    const row = this.require(id)
    if (row.kind === 'default') throw new PartnerError('default-partner', '默认伙伴不能删除')
    this.db.run("UPDATE partner_profiles SET status = 'deleting', updated_at = ? WHERE id = ?", this.now(), id)
    this.finishDeletion(id)
  }

  finishDeletion(id) {
    new PartnerHome(this.partnersRoot, id).remove()
    this.db.transaction(() => {
      this.db.run('DELETE FROM sessions WHERE id IN (SELECT session_id FROM partner_session_links WHERE partner_id = ?) AND id NOT IN (SELECT session_id FROM tasks)', id)
      this.db.run("DELETE FROM partner_profiles WHERE id = ? AND status = 'deleting'", id)
    })
  }

  // A deletion that still fails stays pending and invisible; it is reported
  // through `deletionFailures` instead of keeping every other partner closed.
  resumeDeletions() {
    this.deletionFailures = []
    for (const { id } of this.db.all("SELECT id FROM partner_profiles WHERE status = 'deleting' AND kind != 'default'")) {
      try { this.finishDeletion(id) } catch (error) { this.deletionFailures.push({ id, error }) }
    }
  }

  translate(error) {
    if (error instanceof PartnerError) return error
    if (isUniqueViolation(error, 'partner_profiles.name_key')) return new PartnerError('duplicate-name', '已有同名伙伴')
    if (isUniqueViolation(error, 'partner_profiles.kind')) return new PartnerError('default-exists', '默认伙伴已存在')
    if (isUniqueViolation(error, 'partner_session_links.partner_id')) return new PartnerError('canonical-exists', '每位伙伴只能有一条主任务')
    if (isUniqueViolation(error, 'sessions.engine, sessions.engine_session_id')) return new PartnerError('engine-handle-taken', '该引擎会话已属于另一条会话')
    if (isUniqueViolation(error, 'messages.id')) return new PartnerError('message-id-taken', '消息 ID 已被另一条消息使用')
    return error
  }
}
