import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { PartnerDatabase } from './database.js'
import { PartnerError } from './errors.js'
import { DEFAULT_SOUL, PartnerHome, assertPartnerId } from './home.js'
import { validatePartnerName } from './names.js'
import { LINK_ROLES, MESSAGE_ROLES, PARTNER_KINDS, PARTNER_STATUSES } from './schema.js'
import { assertTextSize } from './files.js'
import { assertAvatarValue } from './avatars.js'

export const DATABASE_FILE = 'partners.db'
export const PARTNERS_DIRECTORY = 'partners'
const DESCRIPTION_MAX_LENGTH = 500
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

function toPartner(row) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.display_name,
    description: row.description,
    avatar: row.avatar,
    status: row.status,
    hiddenAt: row.hidden_at,
    pinnedAt: row.pinned_at,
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

// Engine-independent partner store: profiles and their versions, session links,
// the product timeline and each partner's home directory. `root` is the plugin's
// data directory (normally ~/.dsh-plugins/assistant).
export class PartnerRegistry {
  constructor(root, { now = () => Date.now(), generateId = randomUUID } = {}) {
    this.root = root
    this.now = now
    this.generateId = generateId
    this.partnersRoot = join(root, PARTNERS_DIRECTORY)
    mkdirSync(this.partnersRoot, { recursive: true, mode: 0o700 })
    this.db = new PartnerDatabase(join(root, DATABASE_FILE))
    this.resumeDeletions()
  }

  close() { this.db.close() }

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
  create({ name, description = '', avatar = '', soul = DEFAULT_SOUL, capabilities = {}, kind = 'custom' }) {
    const { displayName, nameKey } = validatePartnerName(name)
    const profile = {
      description: optionalText(description, '简介', DESCRIPTION_MAX_LENGTH),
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
        this.db.run(`INSERT INTO partner_profiles (id, kind, display_name, name_key, description, avatar, status, current_version, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`, home.id, kind, displayName, nameKey, profile.description, profile.avatar, now, now)
        this.insertVersion(home.id, 1, { displayName, ...profile, soul, systemPrompt: '' }, now)
        const sessionId = randomUUID()
        this.db.run('INSERT INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', sessionId, displayName, now, now)
        this.insertLink(home.id, sessionId, 'canonical', null, 1, now)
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
    if (changes.description !== undefined) edits.description = optionalText(changes.description, '简介', DESCRIPTION_MAX_LENGTH)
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
        const next = { displayName: current.name, description: current.description, avatar: current.avatar, capabilities: JSON.stringify(current.capabilities), ...files, ...edits }
        if (next.nameKey) this.assertNameFree(next.nameKey, id)
        const unchanged = next.displayName === current.name && next.description === current.description && next.avatar === current.avatar
          && next.soul === current.soul && next.systemPrompt === current.systemPrompt && next.capabilities === JSON.stringify(current.capabilities)
        if (unchanged) return
        const version = row.current_version + 1
        const now = this.now()
        this.db.run(`UPDATE partner_profiles SET display_name = ?, name_key = COALESCE(?, name_key), description = ?, avatar = ?, current_version = ?, updated_at = ? WHERE id = ?`,
          next.displayName, next.nameKey ?? null, next.description, next.avatar, version, now, id)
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

  touch(id, assignment, value) {
    this.require(id)
    this.db.run(`UPDATE partner_profiles SET ${assignment}, updated_at = ? WHERE id = ? AND status != 'deleting'`, value, this.now(), id)
    return this.get(id)
  }

  insertVersion(id, version, { displayName, description, avatar, soul, systemPrompt, capabilities }, now) {
    this.db.run(`INSERT INTO partner_profile_versions (id, partner_id, version, display_name, description, avatar, identity_source, system_prompt, capabilities_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, randomUUID(), id, version, displayName, description, avatar, soul, systemPrompt, capabilities, now)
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
  setEngineHandle(sessionId, { engine, engineSessionId, route }) {
    if (typeof engine !== 'string' || !engine) throw new PartnerError('invalid-engine', '引擎无效')
    const routeJson = route === undefined ? null : plainObject(route, '路由')
    try {
      const result = this.db.run('UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), updated_at = ? WHERE id = ?', engine, engineSessionId ?? null, routeJson, this.now(), sessionId)
      if (result.changes !== 1) throw new PartnerError('not-found', '会话不存在')
    } catch (error) { throw this.translate(error) }
    return this.session(sessionId)
  }

  // The route a product session takes from its next request on; the engine handle stays.
  setRoute(sessionId, route) {
    const result = this.db.run('UPDATE sessions SET route_json = ?, updated_at = ? WHERE id = ?', plainObject(route, '路由'), this.now(), sessionId)
    if (result.changes !== 1) throw new PartnerError('not-found', '会话不存在')
    return this.session(sessionId)
  }

  // Swaps the engine handle of a product session for a rebuilt one. The old
  // native session is kept as a `history` session of the same partner, so every
  // native session the partner ever used can still be traced; the product
  // session ID and its timeline stay.
  replaceEngineHandle(sessionId, { engine, engineSessionId, route }) {
    if (typeof engine !== 'string' || !engine || typeof engineSessionId !== 'string' || !engineSessionId) throw new PartnerError('invalid-engine', '引擎无效')
    const routeJson = route === undefined ? null : plainObject(route, '路由')
    try {
      return this.db.transaction(() => {
        const current = this.session(sessionId)
        if (!current.partnerId) throw new PartnerError('not-found', '会话不属于任何伙伴')
        const now = this.now()
        this.db.run('UPDATE sessions SET engine = ?, engine_session_id = ?, route_json = COALESCE(?, route_json), updated_at = ? WHERE id = ?', engine, engineSessionId, routeJson, now, sessionId)
        if (!current.engineSessionId) return { historySessionId: null }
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
        const current = this.session(sessionId)
        if (!current.partnerId) throw new PartnerError('not-found', '会话不属于任何伙伴')
        if (!current.engineSessionId) return { historySessionId: null }
        const now = this.now()
        const historySessionId = randomUUID()
        this.db.run('UPDATE sessions SET engine_session_id = NULL, updated_at = ? WHERE id = ?', now, sessionId)
        this.db.run(`INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          historySessionId, current.title, current.workingDir, current.engine, current.engineSessionId, current.route === null ? null : JSON.stringify(current.route), now, now)
        this.insertLink(current.partnerId, historySessionId, 'history', `rebuilt:${sessionId}`, this.require(current.partnerId).current_version, now)
        return { historySessionId }
      })
    } catch (error) { throw this.translate(error) }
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
    const row = this.db.one(`SELECT s.*, l.partner_id, l.role, l.profile_version, l.route_key, l.archived_at
      FROM sessions s LEFT JOIN partner_session_links l ON l.session_id = s.id WHERE s.id = ?`, sessionId)
    if (!row) throw new PartnerError('not-found', '会话不存在')
    return {
      id: row.id, title: row.title, workingDir: row.working_dir, engine: row.engine, engineSessionId: row.engine_session_id,
      route: row.route_json === null ? null : JSON.parse(row.route_json),
      pendingSwitch: row.pending_switch_json === null ? null : JSON.parse(row.pending_switch_json),
      partnerId: row.partner_id, role: row.role, profileVersion: row.profile_version, routeKey: row.route_key, archivedAt: row.archived_at,
      createdAt: row.created_at, updatedAt: row.updated_at,
    }
  }

  sessions(partnerId) {
    this.require(partnerId)
    return this.db.all('SELECT session_id FROM partner_session_links WHERE partner_id = ? ORDER BY created_at, id', partnerId).map(row => this.session(row.session_id))
  }

  // Appends to the product timeline. `clientId` makes delivery idempotent: the
  // same engine event written twice yields the first row, not a duplicate.
  // Migration passes the original `id` and `createdAt` so imported rows keep them.
  appendMessage(sessionId, { id = randomUUID(), clientId = id, role, content, toolUseId = null, source, engine = null, model = null, createdAt = this.now() }) {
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
        this.db.run('UPDATE sessions SET updated_at = ? WHERE id = ?', this.now(), sessionId)
        return toMessage(this.db.one('SELECT * FROM messages WHERE id = ?', id))
      })
    } catch (error) { throw this.translate(error) }
  }

  messages(sessionId) {
    return this.db.all('SELECT * FROM messages WHERE session_id = ? ORDER BY seq', sessionId).map(toMessage)
  }

  // The newest `limit` rows before `beforeSeq` (or the newest of all), oldest
  // first; `roles` keeps only rows of those roles.
  messagePage(sessionId, { beforeSeq = null, limit = 200, roles = null } = {}) {
    const where = [beforeSeq === null ? '' : 'AND seq < ?', roles ? `AND role IN (${roles.map(() => '?').join(', ')})` : ''].join(' ')
    const rows = this.db.all(`SELECT * FROM messages WHERE session_id = ? ${where} ORDER BY seq DESC LIMIT ?`,
      sessionId, ...(beforeSeq === null ? [] : [beforeSeq]), ...(roles ?? []), limit + 1)
    return { messages: rows.slice(0, limit).reverse().map(toMessage), hasMore: rows.length > limit }
  }

  // The rows after `seq`, oldest first.
  messagesAfter(sessionId, seq) {
    return this.db.all('SELECT * FROM messages WHERE session_id = ? AND seq > ? ORDER BY seq', sessionId, seq ?? 0).map(toMessage)
  }

  // The newest `limit` voice-call notes after the latest user row, oldest first (voice-call.js).
  voiceCallsSince(sessionId, limit) {
    return this.db.all(`SELECT * FROM messages WHERE session_id = ? AND role = 'notice' AND json_extract(content_json, '$.kind') = 'voice-call'
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ? AND role = 'user'), 0) ORDER BY seq DESC LIMIT ?`, sessionId, sessionId, limit).map(toMessage).reverse()
  }

  // The newest message a person would recognise as the conversation: the user's or the partner's words.
  lastConversationMessage(sessionId) {
    const row = this.db.one(`SELECT * FROM messages WHERE session_id = ? AND role IN ('user', 'assistant')
      AND (json_extract(content_json, '$.text') != '' OR json_array_length(content_json, '$.images') > 0) ORDER BY seq DESC LIMIT 1`, sessionId)
    return row ? toMessage(row) : null
  }

  // Every engine-native session any partner uses or used, for hiding them from engine UIs.
  engineSessionIds() {
    return this.db.all(`SELECT DISTINCT s.engine, s.engine_session_id FROM sessions s JOIN partner_session_links l ON l.session_id = s.id
      WHERE s.engine_session_id IS NOT NULL ORDER BY s.engine, s.engine_session_id`).map(row => ({ engine: row.engine, engineSessionId: row.engine_session_id }))
  }

  // The handoff a rebuilt engine still owes: the latest agent_switch row with no
  // turn-opening input after it (the user's, or one relayed for the user).
  // Derived from the timeline, so it survives restarts.
  pendingHandoff(sessionId) {
    const row = this.db.one(`SELECT * FROM messages WHERE session_id = ? AND role = 'agent_switch'
      AND seq > COALESCE((SELECT MAX(seq) FROM messages WHERE session_id = ? AND role = 'user'), 0) ORDER BY seq DESC LIMIT 1`, sessionId, sessionId)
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
  enqueueInput(sessionId, { clientId, content, timeZone, id = randomUUID(), createdAt = this.now() }) {
    if (typeof clientId !== 'string' || !clientId) throw new PartnerError('invalid-input', '输入缺少 clientId')
    plainObject(content, '输入内容')
    if (timeZone !== undefined && (typeof timeZone !== 'string' || !timeZone)) throw new PartnerError('invalid-time-zone', '时区必须是非空字符串')
    return this.db.transaction(() => {
      const { inputs } = this.queue(sessionId)
      const queued = inputs.find(input => input.clientId === clientId)
      if (queued) return { input: queued, queued: true, duplicate: true }
      if (this.db.one('SELECT 1 FROM messages WHERE session_id = ? AND client_id = ?', sessionId, clientId)) return { input: null, queued: false, duplicate: true }
      const input = { id, clientId, content, ...(timeZone ? { timeZone } : {}), createdAt }
      this.db.run('UPDATE sessions SET queue_json = ?, updated_at = ? WHERE id = ?', JSON.stringify([...inputs, input]), this.now(), sessionId)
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
        const message = this.appendMessage(sessionId, { id: input.id, clientId: input.clientId, role: 'user', content: input.content, source: 'user', engine })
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
  // join key, so another partner's sessions can never match.
  searchMessages(partnerId, query, { limit = 10 } = {}) {
    this.require(partnerId)
    if (typeof query !== 'string' || !query.trim()) throw new PartnerError('invalid-query', '检索词不能为空')
    return this.db.all(`SELECT m.*, l.role AS link_role FROM messages m JOIN partner_session_links l ON l.session_id = m.session_id
      WHERE l.partner_id = ? AND m.role IN ('user', 'assistant') AND instr(lower(json_extract(m.content_json, '$.text')), lower(?)) > 0
      ORDER BY m.created_at DESC, m.seq DESC LIMIT ?`, partnerId, query.trim(), limit).map(row => ({ ...toMessage(row), linkRole: row.link_role }))
  }

  messageWindow(partnerId, sessionId, seq, { before = 2, after = 2 } = {}) {
    this.require(partnerId)
    const link = this.db.one('SELECT role FROM partner_session_links WHERE partner_id = ? AND session_id = ?', partnerId, sessionId)
    if (!link) throw new PartnerError('not-found', '这条会话不属于当前伙伴')
    return this.db.all('SELECT * FROM messages WHERE session_id = ? AND seq BETWEEN ? AND ? ORDER BY seq', sessionId, seq - before, seq + after).map(toMessage)
  }

  // Deleting a partner removes its profile, versions, home, session links and
  // the sessions and messages under its name in this database. Engine-native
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
      this.db.run('DELETE FROM sessions WHERE id IN (SELECT session_id FROM partner_session_links WHERE partner_id = ?)', id)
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
