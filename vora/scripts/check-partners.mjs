import assert from 'node:assert/strict'
import { assertPrivatePath } from './check-private-path.mjs'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SCHEMA_VERSION } from '../packages/partners/core/partners/schema.js'
import { assertIsolatedEnvironment, createCheckEnvironment } from './isolated-environment.mjs'

// Isolation guards, judged against a fake home that has real-looking roots.
const windows = process.platform === 'win32'
const directoryLink = (target, path) => symlinkSync(target, path, windows ? 'junction' : 'dir')
const fakeHome = realpathSync.native(mkdtempSync(join(tmpdir(), 'check-partners-guard-')))
try {
  const realPlugins = join(fakeHome, '.dsh-plugins')
  mkdirSync(join(fakeHome, '.dsh')); mkdirSync(join(realPlugins, 'assistant'), { recursive: true })
  directoryLink(realPlugins, join(fakeHome, 'linked-plugins'))
  directoryLink(join(realPlugins, 'assistant'), join(fakeHome, 'linked-assistant'))
  directoryLink(fakeHome, join(fakeHome, 'linked-home'))
  const copy = join(fakeHome, 'copy')
  const caseInsensitive = existsSync(join(fakeHome, '.DSH-PLUGINS'))
  // macOS firmlinks: the same directory under /System/Volumes/Data, which realpath(3) keeps as written.
  const firmlinked = join('/System/Volumes/Data', realPlugins)
  // Spellings of the real plugin root that string comparison misses: letter case,
  // a trailing slash, `.` and empty segments, `..` after a link (path.resolve and
  // the JS realpathSync drop `link/..` before following the link), linked ancestors.
  const realSpellings = [realPlugins + '/', `${fakeHome}/./.dsh-plugins`, `${fakeHome}//.dsh-plugins`, windows ? `${fakeHome}/linked-plugins/assistant/..` : `${fakeHome}/linked-assistant/..`, join(fakeHome, 'linked-home', '.dsh-plugins'), join(fakeHome, 'linked-plugins'),
    ...(caseInsensitive ? [join(fakeHome, '.DSH-PLUGINS'), join(fakeHome.toUpperCase(), '.Dsh-Plugins')] : []), ...(existsSync(firmlinked) ? [firmlinked] : [])]

  // Scripts that use the caller's copy (Host and Desktop launches): both set, neither in or under a real root.
  const guard = env => assertIsolatedEnvironment({ env, home: fakeHome })
  assert.throws(() => guard({}), /DSH_HOME 必须设置/)
  assert.throws(() => guard({ DSH_HOME: copy }), /VORA_DATA_HOME 必须设置/)
  assert.throws(() => guard({ DSH_HOME: 'relative', VORA_DATA_HOME: copy }), /绝对路径/)
  assert.throws(() => guard({ DSH_HOME: join(fakeHome, '.dsh'), VORA_DATA_HOME: copy }), /真实的数据目录 .*\.dsh(?![\w-])/)
  assert.throws(() => guard({ DSH_HOME: join(fakeHome, '.dsh-plugins'), VORA_DATA_HOME: copy }), /真实的数据目录 .*\.dsh-plugins(?![\w-])/)
  for (const inside of [join(realPlugins, 'assistant'), join(realPlugins, 'not-yet', 'plugins'), ...realSpellings, ...(caseInsensitive ? [join(fakeHome, '.DSH-PLUGINS', 'not-yet')] : [])]) {
    assert.throws(() => guard({ DSH_HOME: copy, VORA_DATA_HOME: inside }), /真实的数据目录 .*\.dsh-plugins(?![\w-])/, inside)
  }
  for (const [name, other] of [['DSH_HOME', 'VORA_DATA_HOME'], ['VORA_DATA_HOME', 'DSH_HOME']]) {
    assert.throws(() => guard({ [name]: join(fakeHome, '.vora-agent', 'data'), [other]: copy }), /真实的数据目录 .*\.vora-agent(?![\w-])/)
  }
  assert.throws(() => guard({ DSH_HOME: copy, VORA_DATA_HOME: `${copy}/missing/../plugins` }), /不能含 \. 或 \.\./)
  assert.equal(guard({ DSH_HOME: join(copy, 'dsh'), VORA_DATA_HOME: join(copy, 'plugins') }).dataHome, join(copy, 'plugins'))
  // A real root that does not exist yet is matched by name, in any case.
  const freshHome = join(fakeHome, 'fresh-home'); mkdirSync(freshHome)
  for (const inside of [join(freshHome, '.dsh-plugins'), join(freshHome, '.dsh-plugins', 'assistant'), join(freshHome, '.DSH-PLUGINS', 'assistant')]) {
    assert.throws(() => assertIsolatedEnvironment({ env: { DSH_HOME: copy, VORA_DATA_HOME: inside }, home: freshHome }), /真实的数据目录 .*\.dsh-plugins(?![\w-])/, inside)
  }
  assert.ok(assertIsolatedEnvironment({ env: { DSH_HOME: join(freshHome, '.dsh-copy'), VORA_DATA_HOME: join(freshHome, '.dsh-plugins-copy') }, home: freshHome }))

  // Checks build their own copy and refuse only a variable that names a real root.
  const parent = join(fakeHome, 'tmp'); mkdirSync(parent)
  const check = (env, home = fakeHome) => createCheckEnvironment('check-partners-probe', { env, home, parent })
  for (const real of realSpellings) assert.throws(() => check({ VORA_DATA_HOME: real }), /就是用户真实的数据目录 .*\.dsh-plugins(?![\w-])/, real)
  assert.throws(() => check({ DSH_HOME: join(fakeHome, '.dsh') }), /就是用户真实的数据目录 .*\.dsh(?![\w-])/)
  assert.throws(() => check({ DSH_HOME: realPlugins }), /就是用户真实的数据目录 .*\.dsh-plugins(?![\w-])/)
  assert.throws(() => check({ VORA_DATA_HOME: join(freshHome, '.DSH-PLUGINS') }, freshHome), /就是用户真实的数据目录 .*\.dsh-plugins(?![\w-])/)
  assert.throws(() => check({ VORA_DATA_HOME: 'relative' }), /绝对路径/)
  assert.deepEqual(readdirSync(parent), [], 'a refused check creates nothing')
  // Unset (plain `npm run check`), missing folders outside, and the maintenance
  // sandbox's scratch folders inside ~/.dsh-plugins all get a fresh copy.
  const scratch = join(realPlugins, 'assistant', 'maintenance', randomUUID(), 'scratch'); mkdirSync(scratch, { recursive: true })
  for (const [env, under] of [[{}, parent], [{ DSH_HOME: join(fakeHome, 'absent', 'dsh'), VORA_DATA_HOME: join(fakeHome, 'absent', 'plugins') }, parent], [{ DSH_HOME: join(scratch, 'dsh'), VORA_DATA_HOME: join(scratch, 'plugins') }, scratch]]) {
    const before = { ...env }
    const built = createCheckEnvironment('check-partners-probe', { env, home: fakeHome, parent: under })
    assert.equal(env.DSH_HOME, built.dshHome); assert.equal(env.VORA_DATA_HOME, built.dataHome)
    assert.ok(statSync(built.dshHome).isDirectory() && statSync(built.dataHome).isDirectory(), JSON.stringify(before))
    assert.equal(realpathSync.native(join(built.root, '..')), realpathSync.native(under))
    built.remove()
    assert.ok(!existsSync(built.root))
  }
  assert.throws(() => guard({ DSH_HOME: join(scratch, 'dsh'), VORA_DATA_HOME: join(scratch, 'plugins') }), /真实的数据目录 .*\.dsh-plugins(?![\w-])/, 'the strict guard still refuses the scratch inside ~/.dsh-plugins')
} finally { rmSync(fakeHome, { recursive: true, force: true }) }

const isolation = createCheckEnvironment('check-partners')
const { PartnerRegistry, DATABASE_FILE } = await import('../packages/partners/core/partners/registry.js')
const { DEFAULT_SOUL, PartnerHome } = await import('../packages/partners/core/partners/home.js')
const { partnerNameKey } = await import('../packages/partners/core/partners/names.js')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const workRoot = isolation.dataHome
const dshHome = isolation.dshHome
const rejects = (run, code) => assert.throws(run, error => error.code === code, `expected ${code}`)
const md5Tree = path => readdirSync(path, { recursive: true }).sort().map(name => [name, statSync(join(path, name)).isFile() ? readFileSync(join(path, name), 'utf8') : '/'])

// Opens one registry per process at the same instant: every process imports
// first, reports ready, and opens only when all of them are told to go.
async function openConcurrently(root, parties) {
  const registryUrl = new URL('../packages/partners/core/partners/registry.js', import.meta.url).href
  const source = `const { PartnerRegistry } = await import(${JSON.stringify(registryUrl)})
process.stdout.write('ready\\n')
process.stdin.once('data', () => {
  try {
    const registry = new PartnerRegistry(${JSON.stringify(root)})
    registry.create({ name: 'hx-test-race-' + process.pid })
    registry.close()
    process.exit(0)
  } catch (error) { console.error(error.message); process.exit(3) }
})`
  const children = Array.from({ length: parties }, () => spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }))
  const exits = children.map(child => new Promise(resolve => {
    let error = ''
    child.stderr.on('data', chunk => { error += chunk })
    child.once('exit', code => resolve({ code, error: error.trim() }))
  }))
  await Promise.all(children.map(child => new Promise((resolve, reject) => {
    child.stdout.once('data', resolve)
    child.once('exit', () => reject(Error('a racer exited before it was ready')))
  })))
  for (const child of children) child.stdin.end('go\n')
  return Promise.all(exits)
}

try {
  using initial = new DisposableStack()
  const root = join(workRoot, 'assistant')
  const legacy = ['cordis', 'minimal', 'ptc', 'standard']
  for (const name of legacy) {
    mkdirSync(join(root, 'partners', name, 'home'), { recursive: true })
    writeFileSync(join(root, 'partners', name, 'state.json'), JSON.stringify({ preset: name }))
  }
  const legacyBefore = md5Tree(join(root, 'partners'))
  let tick = 1_000
  const registry = initial.adopt(new PartnerRegistry(root, { now: () => (tick += 1) }), value => value.close())

  // Tables and columns from §4.1, those of the groups included.
  const db = initial.use(new DatabaseSync(join(root, DATABASE_FILE)))
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(row => row.name)
  assert.deepEqual(tables, ['group_members', 'group_messages', 'group_projects', 'group_reads', 'group_work', 'groups', 'messages', 'partner_profile_versions', 'partner_profiles', 'partner_projects', 'partner_session_links', 'projects', 'scheduled_runs', 'scheduled_tasks', 'sessions', 'system_requests', 'tasks'])
  const required = {
    partner_profiles: ['id', 'display_name', 'description', 'avatar', 'status', 'hidden_at', 'pinned_at', 'attention_reason', 'current_version', 'canonical_session_id'],
    partner_profile_versions: ['partner_id', 'version', 'identity_source', 'capabilities_json'],
    partner_session_links: ['partner_id', 'session_id', 'profile_version', 'role', 'route_key', 'archived_at'],
    sessions: ['title', 'working_dir', 'engine', 'engine_session_id', 'route_json', 'pending_switch_json'],
    messages: ['session_id', 'role', 'content_json', 'tool_use_id', 'source', 'engine', 'model', 'created_at'],
    tasks: ['session_id', 'kind', 'created_at'],
  }
  for (const [table, columns] of Object.entries(required)) {
    const present = db.prepare(`PRAGMA table_info(${table})`).all().map(column => column.name)
    for (const column of columns) assert.ok(present.includes(column), `${table}.${column}`)
  }
  const statusCheck = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'partner_profiles'").get().sql
  for (const status of ['active', 'paused', 'error', 'archived', 'deleting']) assert.match(statusCheck, new RegExp(`'${status}'`))

  // Name-only creation: generated ID, full home layout, generic identity, and no file for the user, who is the same to every partner.
  const eva = registry.create({ name: 'Vora', kind: 'default' })
  const solo = registry.create({ name: 'hx-test-solo' })
  for (const partner of [eva, solo]) {
    assert.match(partner.id, UUID)
    assert.ok(!legacy.includes(partner.id))
    assert.equal(partner.version, 1)
    assert.ok(partner.canonicalSessionId)
  }
  const soloHome = join(root, 'partners', solo.id)
  for (const file of ['SOUL.md', 'system_prompt.md', 'memories/MEMORY.md']) assert.ok(statSync(join(soloHome, file)).isFile(), file)
  for (const directory of ['workspace', 'memories', 'skills']) assert.ok(statSync(join(soloHome, directory)).isDirectory(), directory)
  assert.equal(readFileSync(join(soloHome, 'SOUL.md'), 'utf8'), DEFAULT_SOUL)
  assert.ok(DEFAULT_SOUL.trim() && !DEFAULT_SOUL.includes('hx-test-solo'), 'the default identity is generic')
  assert.ok(!existsSync(join(soloHome, 'memories/USER.md')))
  assert.equal(registry.version(solo.id, 1).soul, DEFAULT_SOUL)
  const canonical = registry.session(solo.canonicalSessionId)
  assert.equal(canonical.role, 'canonical'); assert.equal(canonical.partnerId, solo.id); assert.equal(canonical.workingDir, null)
  assert.deepEqual(md5Tree(join(root, 'partners')).filter(([name]) => legacy.some(dir => name === dir || name.startsWith(dir + sep))), legacyBefore, 'old preset folders are untouched')

  // A generated ID that already names a folder is skipped, never adopted.
  const taken = randomUUID()
  mkdirSync(join(root, 'partners', taken))
  writeFileSync(join(root, 'partners', taken, 'keep.txt'), 'keep')
  const fresh = randomUUID()
  const ids = [taken, fresh]
  const scripted = new PartnerRegistry(root, { now: () => (tick += 1), generateId: () => ids.shift() ?? randomUUID() })
  const collided = scripted.create({ name: 'hx-test-collided' })
  assert.equal(collided.id, fresh)
  assert.deepEqual(readdirSync(join(root, 'partners', taken)), ['keep.txt'])
  scripted.close()
  rmSync(join(root, 'partners', taken), { recursive: true })

  // Duplicate names after trimming, NFKC and case folding.
  for (const name of [' Vora ', 'vora', 'Ｖｏｒａ', 'VORA', 'Vora​', '　Vora']) rejects(() => registry.create({ name }), 'duplicate-name')
  rejects(() => registry.update(solo.id, { name: 'ｖｏｒａ' }), 'duplicate-name')
  for (const name of ['', '   ', '​', 'a\u0007b', 'x'.repeat(41)]) rejects(() => registry.create({ name }), 'invalid-name')
  assert.equal(partnerNameKey(' Ｅｖａ '), 'eva')
  assert.throws(() => db.prepare("INSERT INTO partner_profiles (id, display_name, name_key, created_at, updated_at) VALUES (?, 'Vora2', 'vora', 1, 1)").run(randomUUID()), /UNIQUE constraint failed: partner_profiles.name_key/, 'the database itself rejects a duplicate name key')
  const homesBefore = readdirSync(join(root, 'partners')).sort()
  const assertNameFree = registry.assertNameFree
  registry.assertNameFree = () => {}
  rejects(() => registry.create({ name: 'VORA' }), 'duplicate-name')
  registry.assertNameFree = assertNameFree
  assert.deepEqual(readdirSync(join(root, 'partners')).sort(), homesBefore, 'a creation lost to a concurrent writer leaves no home behind')
  assert.equal(registry.list({ includeHidden: true }).length, 3)

  // A second canonical link is rejected by the database constraint.
  db.prepare("INSERT INTO sessions (id, created_at, updated_at) VALUES ('s-extra', 1, 1)").run()
  assert.throws(() => db.prepare("INSERT INTO partner_session_links (id, partner_id, session_id, profile_version, role, created_at) VALUES (?, ?, 's-extra', 1, 'canonical', 1)").run(randomUUID(), solo.id), /UNIQUE constraint failed: partner_session_links.partner_id/)
  rejects(() => registry.createSession(solo.id, { role: 'canonical' }), 'canonical-exists')
  assert.equal(registry.get(solo.id).canonicalSessionId, solo.canonicalSessionId)
  db.prepare("DELETE FROM sessions WHERE id = 's-extra'").run()
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 3, 'the refused session was rolled back with its link')

  // Profile edits bump the version and keep the canonical session.
  const edited = registry.update(solo.id, { soul: '你说话简短。\n', description: '测试伙伴' })
  assert.equal(edited.version, 2); assert.equal(edited.canonicalSessionId, solo.canonicalSessionId)
  assert.equal(readFileSync(join(soloHome, 'SOUL.md'), 'utf8'), '你说话简短。\n')
  assert.equal(registry.version(solo.id, 2).soul, '你说话简短。\n'); assert.equal(registry.version(solo.id, 1).soul, DEFAULT_SOUL)
  assert.equal(registry.update(solo.id, { description: '测试伙伴' }).version, 2, 'an edit that changes nothing adds no version')
  const renamed = registry.update(solo.id, { name: 'HX-TEST-SOLO', capabilities: { skills: { a: true } } }, { expectedVersion: 2 })
  assert.equal(renamed.version, 3); assert.equal(renamed.name, 'HX-TEST-SOLO'); assert.equal(renamed.canonicalSessionId, solo.canonicalSessionId)
  assert.deepEqual(registry.version(solo.id, 3).capabilities, { skills: { a: true } })
  rejects(() => registry.update(solo.id, { description: 'stale' }, { expectedVersion: 2 }), 'version-conflict')
  const writeSystemPrompt = PartnerHome.prototype.writeSystemPrompt
  let failures = 1
  PartnerHome.prototype.writeSystemPrompt = function (text) { if (failures-- > 0) throw Error('disk full'); return writeSystemPrompt.call(this, text) }
  assert.throws(() => registry.update(solo.id, { soul: '不该留下', systemPrompt: '也不该留下' }), /disk full/)
  PartnerHome.prototype.writeSystemPrompt = writeSystemPrompt
  assert.equal(readFileSync(join(soloHome, 'SOUL.md'), 'utf8'), '你说话简短。\n', 'a failed edit restores the file it already wrote')
  assert.equal(readFileSync(join(soloHome, 'system_prompt.md'), 'utf8'), '')
  assert.equal(registry.get(solo.id).version, 3)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM partner_profile_versions WHERE partner_id = ?').get(solo.id).n, 3, 'the version row was rolled back')
  const otherWriter = new PartnerRegistry(root, { now: () => (tick += 1) })
  otherWriter.update(solo.id, { soul: '另一处的修改。\n' }, { expectedVersion: 3 })
  rejects(() => registry.update(solo.id, { soul: '基于旧版本' }, { expectedVersion: 3 }), 'version-conflict')
  assert.equal(readFileSync(join(soloHome, 'SOUL.md'), 'utf8'), '另一处的修改。\n', 'the losing editor never overwrites the winner')
  otherWriter.update(solo.id, { soul: '你说话简短。\n' })
  otherWriter.close()
  assert.equal(registry.get(solo.id).version, 5)
  rejects(() => registry.update(solo.id, { capabilities: [] }), 'invalid-json')
  rejects(() => registry.update(solo.id, { soul: 'x'.repeat(70_000) }), 'text-too-large')

  // Timeline rows: ordered, idempotent per client ID, hand-off kept on agent_switch.
  const first = registry.appendMessage(solo.canonicalSessionId, { clientId: 'turn-1-user', role: 'user', content: { text: '你好' }, source: 'user' })
  assert.equal(registry.appendMessage(solo.canonicalSessionId, { clientId: 'turn-1-user', role: 'user', content: { text: '重复' }, source: 'user' }).id, first.id)
  registry.appendMessage(solo.canonicalSessionId, { role: 'assistant', content: { text: '你好！' }, source: 'engine', engine: 'dsh', model: 'stub' })
  registry.appendMessage(solo.canonicalSessionId, { role: 'agent_switch', content: { handoff: '交接全文' }, source: 'host' })
  assert.deepEqual(registry.messages(solo.canonicalSessionId).map(row => [row.seq, row.role]), [[1, 'user'], [2, 'assistant'], [3, 'agent_switch']])
  assert.equal(registry.messages(solo.canonicalSessionId)[2].content.handoff, '交接全文')
  rejects(() => registry.appendMessage(solo.canonicalSessionId, { role: 'narrator', content: {}, source: 'x' }), 'invalid-role')
  const imported = registry.appendMessage(solo.canonicalSessionId, { id: 'legacy-7', role: 'user', content: { text: '旧消息' }, source: 'migration', createdAt: 42 })
  assert.equal(imported.id, 'legacy-7'); assert.equal(imported.createdAt, 42)
  rejects(() => registry.appendMessage(eva.canonicalSessionId, { id: 'legacy-7', role: 'user', content: { text: '撞 ID' }, source: 'migration' }), 'message-id-taken')
  assert.equal(registry.messages(eva.canonicalSessionId).length, 0)

  // Deleting an ordinary partner removes everything it owns here; the DSH native session stays.
  const doomed = registry.create({ name: 'hx-test-doomed' })
  const history = registry.createSession(doomed.id, { role: 'history', title: '旧会话' })
  const native = 'dsh-native-' + randomUUID()
  const nativeFile = join(dshHome, 'sessions', `${native}.jsonl`)
  mkdirSync(join(dshHome, 'sessions'), { recursive: true }); writeFileSync(nativeFile, '{"type":"session"}\n')
  registry.setEngineHandle(doomed.canonicalSessionId, { engine: 'dsh', engineSessionId: native, route: { engine: 'dsh:assistant-partner' } })
  rejects(() => registry.setEngineHandle(solo.canonicalSessionId, { engine: 'dsh', engineSessionId: native }), 'engine-handle-taken')
  for (const sessionId of [doomed.canonicalSessionId, history.id]) registry.appendMessage(sessionId, { role: 'user', content: { text: 'bye' }, source: 'user' })
  registry.memory(doomed.id).write({ type: 'user', name: 'likes', title: '偏好', body: '喜欢茶。' })
  registry.update(doomed.id, { soul: '临别\n' })
  const soloMessages = registry.messages(solo.canonicalSessionId).length
  registry.delete(doomed.id)
  const count = (table, column, value) => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(value).n
  assert.equal(count('partner_profiles', 'id', doomed.id), 0)
  assert.equal(count('partner_profile_versions', 'partner_id', doomed.id), 0)
  assert.equal(count('partner_session_links', 'partner_id', doomed.id), 0)
  for (const sessionId of [doomed.canonicalSessionId, history.id]) { assert.equal(count('sessions', 'id', sessionId), 0); assert.equal(count('messages', 'session_id', sessionId), 0) }
  assert.ok(!existsSync(join(root, 'partners', doomed.id)))
  assert.ok(existsSync(nativeFile), 'the DSH native session file remains')
  assert.equal(registry.messages(solo.canonicalSessionId).length, soloMessages, 'other partners keep their timeline')
  rejects(() => registry.get(doomed.id), 'not-found')

  // The default partner cannot be deleted, by the API or the database.
  rejects(() => registry.delete(eva.id), 'default-partner')
  assert.throws(() => db.prepare('DELETE FROM partner_profiles WHERE id = ?').run(eva.id), /default partner cannot be deleted/)
  assert.throws(() => db.prepare("UPDATE partner_profiles SET kind = 'custom' WHERE id = ?").run(eva.id), /default partner cannot become a custom partner/, 'the delete guard cannot be sidestepped by changing the kind first')
  rejects(() => registry.create({ name: 'hx-test-second-default', kind: 'default' }), 'default-exists')
  const getDefault = registry.getDefault
  registry.getDefault = () => null
  rejects(() => registry.create({ name: 'hx-test-raced-default', kind: 'default' }), 'default-exists')
  registry.getDefault = getDefault
  assert.equal(registry.get(eva.id).status, 'active')

  // An interrupted deletion is finished on the next open.
  const interrupted = registry.create({ name: 'hx-test-interrupted' })
  db.prepare("UPDATE partner_profiles SET status = 'deleting' WHERE id = ?").run(interrupted.id)
  assert.equal(registry.list({ includeHidden: true }).some(partner => partner.id === interrupted.id), false)
  // A partner waiting to finish its deletion no longer holds its name.
  const successor = registry.create({ name: 'HX-test-interrupted' })
  const reopened = new PartnerRegistry(root)
  assert.equal(count('partner_profiles', 'id', interrupted.id), 0)
  assert.ok(!existsSync(join(root, 'partners', interrupted.id)))
  assert.deepEqual(reopened.deletionFailures, [])
  assert.equal(reopened.get(successor.id).name, 'HX-test-interrupted', 'finishing the old deletion leaves the new partner with that name')
  reopened.close()
  registry.delete(successor.id)

  // Display-only state changes do not version the profile.
  registry.setHidden(collided.id, true)
  assert.ok(!registry.list().some(partner => partner.id === collided.id))
  assert.ok(registry.list({ includeHidden: true }).some(partner => partner.id === collided.id))
  registry.setPinned(solo.id, true)
  assert.equal(registry.list()[0].id, solo.id)
  assert.equal(registry.setStatus(solo.id, 'paused').version, 5)
  rejects(() => registry.setStatus(solo.id, 'deleting'), 'invalid-status')
  for (const id of ['../x', 'standard', '']) rejects(() => registry.memory(id), 'invalid-id')

  // Memory: index follows writes; another partner's files are unreachable.
  const a = registry.memory(solo.id)
  const bPartner = registry.create({ name: 'hx-test-b' })
  const b = registry.memory(bPartner.id)
  const bHome = join(root, 'partners', bPartner.id)
  b.write({ type: 'user', name: 'secret', title: 'B 的秘密', body: '只属于 B。' })
  const bSecret = join(bHome, 'memories', 'user_secret.md')
  const bBefore = readFileSync(bSecret, 'utf8')
  const written = a.write({ type: 'feedback', name: 'brevity', title: '回答要简短', body: '用户希望回答简短。其他细节以后再说。' })
  assert.equal(written.description, '用户希望回答简短。')
  assert.match(a.index(), /\[feedback_brevity\.md\] 回答要简短 — 用户希望回答简短。/)
  assert.doesNotMatch(a.index(), /secret/)
  for (const target of [`../${bPartner.id}/memories/user_secret.md`, '../../partners/' + bPartner.id + '/memories/user_secret.md', bSecret, `..\\${bPartner.id}\\memories\\user_secret.md`, 'user_secret.md\0']) {
    rejects(() => a.read(target), 'unsafe-path')
    rejects(() => a.update(target, { body: 'pwned' }), 'unsafe-path')
    rejects(() => a.remove(target), 'unsafe-path')
  }
  rejects(() => a.write({ type: 'user', name: `../${bPartner.id}/memories/secret`, title: 'x', body: 'pwned' }), 'invalid-slug')
  rejects(() => a.write({ type: 'user', name: bSecret, title: 'x', body: 'pwned' }), 'invalid-slug')
  rejects(() => a.read('user_secret.md'), 'not-found')
  symlinkSync(windows ? bHome : bSecret, join(soloHome, 'memories', 'user_secret.md'), windows ? 'junction' : 'file')
  rejects(() => a.read('user_secret.md'), 'unsafe-path')
  rejects(() => a.write({ type: 'user', name: 'secret', title: '穿过链接', body: 'pwned', mode: 'update' }), 'unsafe-path')
  assert.ok(!a.list().some(entry => entry.filename === 'user_secret.md'), 'a planted link is not listed')
  assert.doesNotMatch(a.rebuildIndex(), /B 的秘密/)
  unlinkSync(join(soloHome, 'memories', 'user_secret.md'))
  // A hard link is the same file under a second name; neither name is served
  // until the extra one is gone, so A's index never carries B's entry.
  linkSync(bSecret, join(soloHome, 'memories', 'user_secret.md'))
  rejects(() => a.read('user_secret.md'), 'unsafe-path')
  assert.ok(!a.list().some(entry => entry.filename === 'user_secret.md'), 'a planted hard link is not listed')
  assert.doesNotMatch(a.rebuildIndex(), /B 的秘密/)
  rejects(() => b.read('user_secret.md'), 'unsafe-path')
  unlinkSync(join(soloHome, 'memories', 'user_secret.md'))
  assert.equal(b.read('user_secret.md').title, 'B 的秘密')
  assert.equal(readFileSync(bSecret, 'utf8'), bBefore, "B's memory is unchanged by every refused attempt")
  assert.doesNotMatch(b.index(), /brevity/)

  // A whole memories directory swapped for a link to B is refused, not followed.
  const realMemories = join(soloHome, 'memories')
  const parked = join(soloHome, 'memories-parked')
  renameSync(realMemories, parked)
  directoryLink(join(bHome, 'memories'), realMemories)
  rejects(() => a.list(), 'unsafe-path')
  rejects(() => a.read('user_secret.md'), 'unsafe-path')
  rejects(() => a.write({ type: 'user', name: 'x', title: 'x', body: 'pwned' }), 'unsafe-path')
  rejects(() => a.remove('user_secret.md'), 'unsafe-path')
  unlinkSync(realMemories); renameSync(parked, realMemories)
  const parkedHome = soloHome + '-parked'
  renameSync(soloHome, parkedHome)
  directoryLink(bHome, soloHome)
  rejects(() => a.read('user_secret.md'), 'unsafe-path')
  rejects(() => a.index(), 'unsafe-path')
  rejects(() => registry.home(solo.id).readSoul(), 'unsafe-path')
  unlinkSync(soloHome); renameSync(parkedHome, soloHome)
  assert.equal(readFileSync(bSecret, 'utf8'), bBefore)
  const linked = registry.create({ name: 'hx-test-linked' })
  const linkedHome = join(root, 'partners', linked.id)
  rmSync(linkedHome, { recursive: true }); directoryLink(bHome, linkedHome)
  registry.delete(linked.id)
  assert.ok(!existsSync(linkedHome) && readFileSync(bSecret, 'utf8') === bBefore, 'deleting a partner whose home is a link removes only the link')

  // Edits, conflicts, append and derived hooks.
  const opened = a.read('feedback_brevity.md')
  const saved = a.update('feedback_brevity.md', { body: '回答控制在三句话内。' }, opened.updatedAt)
  assert.ok(saved.updatedAt > opened.updatedAt)
  assert.match(a.index(), /回答控制在三句话内。/)
  rejects(() => a.update('feedback_brevity.md', { body: '旧页面' }, opened.updatedAt), 'version-conflict')
  const hooked = a.update('feedback_brevity.md', { description: '简短优先' })
  assert.equal(a.update('feedback_brevity.md', { title: '回答简短' }).description, '简短优先', 'a title-only edit keeps the hook')
  assert.ok(hooked.updatedAt < a.read('feedback_brevity.md').updatedAt)
  assert.match(a.write({ type: 'feedback', name: 'brevity', body: '代码块除外。', mode: 'append' }).body, /三句话内。\n\n代码块除外。/)
  rejects(() => a.write({ type: 'feedback', name: 'brevity', title: '重复', body: 'x' }), 'already-exists')
  rejects(() => a.write({ type: 'feedback', name: 'feedback_dup', title: 'x', body: 'x' }), 'invalid-slug')
  rejects(() => a.write({ type: 'secret', name: 'x', title: 'x', body: 'x' }), 'invalid-type')
  rejects(() => a.write({ type: 'user', name: 'big', title: 'x', body: 'x'.repeat(9000) }), 'body-too-large')
  rejects(() => a.write({ type: 'user', name: 'nl', title: 'x', description: 'a\nb', body: 'x' }), 'invalid-description')
  a.write({ type: 'project', name: 'hx', title: '项目', body: '在做伙伴系统。' })
  writeFileSync(join(realMemories, 'reference_broken.md'), 'no frontmatter')
  assert.deepEqual(a.list().map(entry => entry.filename), ['feedback_brevity.md', 'project_hx.md'], 'a damaged file is skipped, not fatal')

  // There is no clear-all (Cindy): removing an entry leaves the other partner alone.
  assert.equal(a.clear, undefined)
  a.remove('project_hx.md', a.read('project_hx.md').updatedAt)
  assert.doesNotMatch(a.index(), /project_hx/)
  assert.equal(readFileSync(bSecret, 'utf8'), bBefore, "removing from A leaves B's memory")

  // Concurrent first opens: every process gets the one database, created once,
  // and the database with its -wal and -shm files is private to the user.
  initial.dispose()
  for (let round = 0; round < 3; round += 1) {
    const raceRoot = join(workRoot, `race-${round}`)
    const results = await openConcurrently(raceRoot, 6)
    assert.deepEqual(results.filter(result => result.code !== 0), [], `round ${round}: every first open succeeds`)
    const raced = new PartnerRegistry(raceRoot)
    assert.equal(raced.list().length, 6)
    for (const file of [DATABASE_FILE, `${DATABASE_FILE}-wal`, `${DATABASE_FILE}-shm`]) assertPrivatePath(join(raceRoot, file), 0o600)
    assert.deepEqual(readdirSync(raceRoot).filter(name => name.startsWith(`${DATABASE_FILE}.`)), [], 'no draft is left behind')
    raced.close()
  }

  // A foreign, empty or newer database is refused and left byte-for-byte unchanged.
  const foreignRoot = join(workRoot, 'foreign')
  mkdirSync(foreignRoot)
  const foreign = new DatabaseSync(join(foreignRoot, DATABASE_FILE))
  foreign.exec('CREATE TABLE other (x)'); foreign.close()
  const foreignBytes = readFileSync(join(foreignRoot, DATABASE_FILE))
  assert.throws(() => new PartnerRegistry(foreignRoot), /不是伙伴数据库/)
  assert.deepEqual(readFileSync(join(foreignRoot, DATABASE_FILE)), foreignBytes)
  const emptyRoot = join(workRoot, 'empty')
  mkdirSync(emptyRoot)
  writeFileSync(join(emptyRoot, DATABASE_FILE), '')
  assert.throws(() => new PartnerRegistry(emptyRoot), /不是伙伴数据库/)
  assert.equal(statSync(join(emptyRoot, DATABASE_FILE)).size, 0)
  const newerRoot = join(workRoot, 'newer')
  new PartnerRegistry(newerRoot).close()
  const newer = new DatabaseSync(join(newerRoot, DATABASE_FILE))
  newer.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`); newer.close()
  const newerBytes = readFileSync(join(newerRoot, DATABASE_FILE))
  assert.throws(() => new PartnerRegistry(newerRoot), new RegExp(`版本 ${SCHEMA_VERSION + 1} 高于当前支持版本 ${SCHEMA_VERSION}`))
  assert.deepEqual(readFileSync(join(newerRoot, DATABASE_FILE)), newerBytes)

  // What the versions after 5 added, taken away for the older files.
  const TO_V5 = 'DROP TABLE scheduled_runs; DROP TABLE scheduled_tasks; DROP TRIGGER system_request_partner_rests; DROP TRIGGER system_request_group_deleted; DROP TRIGGER system_request_work_over; DROP TABLE system_requests; ALTER TABLE partner_profiles DROP COLUMN system_json; ALTER TABLE partner_profiles DROP COLUMN greets; ALTER TABLE partner_profiles DROP COLUMN origin_json; ALTER TABLE partner_profiles DROP COLUMN job_title; ALTER TABLE partner_profile_versions DROP COLUMN job_title; DROP TRIGGER group_partner_deleted; DROP TABLE group_projects; DROP TABLE group_work; DROP TABLE group_reads; DROP TABLE group_messages; DROP TABLE group_members; DROP TABLE groups;'

  // A version 1 file (before Codex sessions) gains the tasks on open and keeps its partners and timeline.
  const olderRoot = join(workRoot, 'older')
  const seeded = new PartnerRegistry(olderRoot)
  const kept = seeded.create({ name: 'hx-test-kept' })
  seeded.appendMessage(kept.canonicalSessionId, { role: 'user', content: { text: '还在' }, source: 'user' })
  seeded.close()
  const older = new DatabaseSync(join(olderRoot, DATABASE_FILE))
  older.exec(`${TO_V5} DROP TABLE partner_projects; DROP TABLE tasks; DROP TABLE projects; ALTER TABLE sessions DROP COLUMN workspace_json; PRAGMA user_version = 1`); older.close()
  const migrated = new PartnerRegistry(olderRoot)
  const migratedDb = new DatabaseSync(join(olderRoot, DATABASE_FILE))
  assert.equal(migratedDb.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION)
  assert.ok(migratedDb.prepare("SELECT name FROM sqlite_master WHERE name = 'tasks'").get())
  assert.ok(migratedDb.prepare("SELECT name FROM sqlite_master WHERE name = 'projects'").get())
  assert.equal(migratedDb.prepare("SELECT name FROM sqlite_master WHERE name = 'direct_sessions'").get(), undefined)
  migratedDb.close()
  assert.equal(migrated.get(kept.id).name, 'hx-test-kept')
  assert.equal(migrated.messages(kept.canonicalSessionId).at(-1).content.text, '还在')
  const migratedProject = migrated.createProject({ name: 'hx-migrated', folders: [olderRoot] })
  migrated.createTask({ kind: 'project', projectId: migratedProject.id, route: { engine: 'codex' } })
  migrated.close()

  // A version 2 file: migrates through v3 -> v4; old project tasks become ordinary dialogues with workspace_json recorded.
  const v2Root = join(workRoot, 'version-2')
  const v2 = new PartnerRegistry(v2Root, { now: () => (tick += 1) })
  const v2Project = v2.createProject({ name: 'v2-proj', folders: ['/tmp/project-v2'] })
  const codexSession = v2.createTask({ kind: 'project', projectId: v2Project.id, title: 'hx-旧 Codex 会话', route: { engine: 'codex' } })
  v2.setEngineHandle(codexSession.id, { engine: 'codex', engineSessionId: 'thread-v2', route: { engine: 'codex' } })
  v2.appendMessage(codexSession.id, { role: 'user', content: { text: '旧消息' }, source: 'user' })
  v2.taskAttachments(codexSession.id)
  writeFileSync(join(v2.taskRoot(codexSession.id), 'hx-file'), 'kept')
  const moved = v2.create({ name: 'hx-test-moved', capabilities: { models: [{ engine: 'codex', model: 'gpt-hx' }] } })
  v2.setEngineHandle(moved.canonicalSessionId, { engine: 'dsh', engineSessionId: 'native-moved', route: { engine: 'dsh', model: 'deepseek-hx' } })
  const stayed = v2.create({ name: 'hx-test-stayed', capabilities: { models: [{ engine: 'dsh', model: 'deepseek-hx' }] } })
  v2.setEngineHandle(stayed.canonicalSessionId, { engine: 'dsh', engineSessionId: 'native-stayed', route: { engine: 'dsh', model: 'deepseek-hx' } })
  v2.close()
  renameSync(join(v2Root, 'tasks'), join(v2Root, 'direct'))
  const v2Db = new DatabaseSync(join(v2Root, DATABASE_FILE))
  v2Db.exec(`${TO_V5} CREATE TABLE direct_sessions (session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
    INSERT INTO direct_sessions SELECT session_id, created_at FROM tasks;
    UPDATE sessions SET working_dir = '/tmp/project-v2' WHERE id = '${codexSession.id}';
    ALTER TABLE sessions DROP COLUMN workspace_json;
    DROP TABLE partner_projects; DROP TABLE tasks; DROP TABLE projects; PRAGMA user_version = 2`)
  v2Db.close()
  const upgraded = new PartnerRegistry(v2Root, { now: () => (tick += 1) })
  assert.deepEqual(upgraded.tasks().map(task => [task.id, task.taskKind, task.title, task.workingDir]), [[codexSession.id, 'dialogue', 'hx-旧 Codex 会话', null]])
  assert.deepEqual(upgraded.task(codexSession.id).workspace, { cwd: '/tmp/project-v2', roots: [] })
  assert.equal(readFileSync(join(upgraded.taskRoot(codexSession.id), 'hx-file'), 'utf8'), 'kept', 'a Codex session keeps its files')
  assert.ok(!existsSync(join(v2Root, 'direct')))
  assert.deepEqual(upgraded.session(moved.canonicalSessionId).pendingSwitch, { engine: 'codex', model: 'gpt-hx' })
  assert.equal(upgraded.session(stayed.canonicalSessionId).pendingSwitch, null)
  assert.equal(upgraded.session(codexSession.id).pendingSwitch, null)
  // The switch itself clears what waited.
  upgraded.replaceEngineHandle(moved.canonicalSessionId, { engine: 'codex', engineSessionId: 'thread-moved', route: { engine: 'codex', model: 'gpt-hx' } })
  assert.equal(upgraded.session(moved.canonicalSessionId).pendingSwitch, null)
  upgraded.close()

  // Tasks: sessions with no partner, in a project or a dialogue directory of the plugin's own, their files
  // beside the partners and gone with them.
  const taskRegistry = new PartnerRegistry(join(workRoot, 'tasks'), { now: () => Date.UTC(2026, 11, 10, 23, 30) + (tick += 1) })
  const projA = taskRegistry.createProject({ name: 'Project A', folders: ['/tmp/project-a'] })
  const projB = taskRegistry.createProject({ name: 'Project B', folders: ['/tmp/project-b'] })
  const projC = taskRegistry.createProject({ name: 'Project C', folders: ['/tmp/project-c'] })
  rejects(() => taskRegistry.createTask({ kind: 'project', projectId: null, route: { engine: 'codex' } }), 'invalid-session')
  rejects(() => taskRegistry.createTask({ kind: 'dialogue', projectId: projA.id, route: { engine: 'dsh' } }), 'invalid-session')
  rejects(() => taskRegistry.createTask({ kind: 'chat', route: { engine: 'dsh' } }), 'invalid-session')
  const projectA = taskRegistry.createTask({ kind: 'project', projectId: projA.id, title: '  修   登录页  ', route: { engine: 'codex' } })
  const projectB = taskRegistry.createTask({ kind: 'project', projectId: projB.id, route: { engine: 'dsh' } })
  const dialogue = taskRegistry.createTask({ kind: 'dialogue', route: { engine: 'dsh' } })
  assert.equal(projectA.title, '修 登录页')
  assert.equal(projectA.partnerId, null)
  assert.equal(projectA.taskKind, 'project')
  assert.equal(projectA.projectId, projA.id)
  assert.deepEqual(projectA.route, { engine: 'codex' })
  assert.equal(dialogue.taskKind, 'dialogue')
  assert.equal(dialogue.projectId, null)
  assert.ok(taskRegistry.isTask(projectA.id))
  assert.equal(taskRegistry.list().length, 0, 'a task is no partner')
  // Before its first message a task is the new conversation's draft of its project: not listed, found again.
  assert.deepEqual(taskRegistry.tasks(), [], 'drafts are not listed')
  assert.equal(taskRegistry.taskDraft({ kind: 'project', projectId: projA.id }).id, projectA.id)
  assert.equal(taskRegistry.taskDraft({ kind: 'project', projectId: projC.id }), null)
  assert.equal(taskRegistry.taskDraft({ kind: 'dialogue' }).id, dialogue.id)
  taskRegistry.appendMessage(projectA.id, { role: 'user', content: { text: '先看看' }, source: 'user' })
  assert.equal(taskRegistry.taskDraft({ kind: 'project', projectId: projA.id }), null, 'a task written to is no draft')
  taskRegistry.appendMessage(projectB.id, { role: 'user', content: { text: '也看看' }, source: 'user' })
  taskRegistry.appendMessage(dialogue.id, { role: 'user', content: { text: '聊聊' }, source: 'user' })
  taskRegistry.appendMessage(projectA.id, { role: 'user', content: { text: '再看看' }, source: 'user' })
  assert.deepEqual(taskRegistry.tasks().map(task => task.id), [projectA.id, dialogue.id, projectB.id], 'newest activity first')
  assert.equal(taskRegistry.renameTask(projectB.id, 'x'.repeat(120)).title.length, 80)
  // A project task works in its project's primary folder; a dialogue in a private directory of its own, under its UTC creation day.
  assert.equal(taskRegistry.taskWorkingDir(projectA.id), '/tmp/project-a')
  const dialogueDir = taskRegistry.taskWorkingDir(dialogue.id)
  assert.equal(dialogueDir, join(workRoot, 'tasks', 'dialogues', '2026-12-10', dialogue.id))
  assertPrivatePath(dialogueDir, 0o700)
  const files = taskRegistry.taskAttachments(projectA.id)
  assertPrivatePath(taskRegistry.taskRoot(projectA.id), 0o700)
  assert.ok(files)
  rejects(() => taskRegistry.task(randomUUID()), 'not-found')
  rejects(() => taskRegistry.taskRoot('../escape'), 'not-found')
  const ownPartner = taskRegistry.create({ name: 'hx-test-owner' })
  rejects(() => taskRegistry.task(ownPartner.canonicalSessionId), 'not-found')
  // Deleting a project task leaves the project; deleting a dialogue takes its directory.
  taskRegistry.deleteTask(projectA.id)
  assert.ok(!existsSync(taskRegistry.taskRoot(projectA.id)))
  assert.equal(taskRegistry.messages(projectA.id).length, 0, 'the timeline goes with the task')
  rejects(() => taskRegistry.task(projectA.id), 'not-found')
  writeFileSync(join(dialogueDir, 'hx-note.md'), 'x')
  taskRegistry.deleteTask(dialogue.id)
  assert.ok(!existsSync(dialogueDir))
  assert.deepEqual(taskRegistry.tasks().map(task => task.id), [projectB.id])
  taskRegistry.close()

  // The data and memory modules, and whatever of the core they reach, depend on Node built-ins and js-yaml only, never DSH or Cordis.
  const moduleRoot = new URL('../packages/partners/core/partners/', import.meta.url)
  const reached = new Set(readdirSync(moduleRoot).filter(name => name.endsWith('.js')).map(name => new URL(name, moduleRoot).href))
  for (const file of reached) {
    const source = readFileSync(new URL(file), 'utf8')
    for (const [, specifier] of source.matchAll(/(?:\bfrom\s+|\bimport\s+|\bimport\(\s*)['"]([^'"]+)['"]/g)) {
      if (specifier.endsWith('.d.mts')) continue // A type in a comment.
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const target = new URL(specifier, file).href
        assert.ok(target.startsWith(new URL('../', moduleRoot).href), `${file} imports ${specifier}, outside the core`)
        reached.add(target)
      } else assert.ok(specifier.startsWith('node:') || specifier === 'js-yaml', `${file} imports ${specifier}`)
    }
  }
  console.log('partners passed: isolation guards (case, links, `..` after a link, missing roots) and self-built check copy, concurrent first opens with private WAL files, tables and columns, generated IDs beside old folders, name-only home, NFKC duplicate names, single canonical link, versioned edits with rollback, idempotent timeline, deletion with native sessions kept and resume, default partner protection, memory index, cross-partner path, symlink and hard-link refusal, names freed by pending deletions, message ID collisions, conflicts, single removal that keeps USER.md (no clear-all), foreign, empty and newer database refusal, the version 1 file migrated in place, Codex sessions (absolute project, no partner, newest first, bounded titles, private files, deletion with timeline and files) and dependency boundary')
} finally { isolation.remove() }
