// Groups in the database: what an older database becomes, what stays when a partner, a project or a group goes, and what a search finds.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { DATABASE_FILE, PartnerRegistry } from '../partners/registry.js'
import { MIGRATIONS, SCHEMA_VERSION } from '../partners/schema.js'
import { mentionsIn } from './content.js'
import { GroupStore } from './store.js'
import { TEAM, temporary } from './test-kit.mjs'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64')

function setup(t) {
  const root = temporary(t)
  let now = Date.UTC(2026, 11, 26)
  const registry = new PartnerRegistry(root, { now: () => now += 1 })
  t.after(() => registry.close())
  const store = new GroupStore(registry)
  const people = Object.fromEntries(TEAM.map(([name]) => [name, registry.create({ name }).id]))
  const { 林一: lin, 周明澈: zhou, 小满: man } = people
  const group = store.create({ name: '测试组', members: [lin, zhou, man] })
  let count = 0
  const say = (authorId, text, input = {}) => store.append(group.id, { clientId: `c${count += 1}`, authorId, text, ...input }).message
  return { root, registry, store, people, lin, zhou, man, group, say }
}

// The version 5 database is made from this one by taking away what versions 6 and 7 added.
// Before version 8 a partner had no job title.
// Before version 9 no partner asked for anything by itself. Before version 11 nothing was scheduled, and before version 12 a group did not know what it was opened for.
const BEFORE_9 = `PRAGMA foreign_keys = OFF; DROP TABLE scheduled_runs; DROP TABLE scheduled_tasks; DROP TRIGGER system_request_partner_rests; DROP TRIGGER system_request_group_deleted; DROP TRIGGER system_request_work_over;
  ALTER TABLE groups DROP COLUMN goal; ALTER TABLE groups DROP COLUMN opened_in; ALTER TABLE partner_profiles DROP COLUMN system_json; ALTER TABLE partner_profiles DROP COLUMN greets; ALTER TABLE partner_profiles DROP COLUMN origin_json; DROP TABLE system_requests; ALTER TABLE tasks DROP COLUMN errand_json;`
function toVersion8(path) {
  const db = new DatabaseSync(path)
  db.exec(`${BEFORE_9} PRAGMA user_version = 8`)
  db.close()
}
const NO_JOB_TITLES = 'ALTER TABLE partner_profiles DROP COLUMN job_title; ALTER TABLE partner_profile_versions DROP COLUMN job_title;'
function toVersion5(path) {
  const db = new DatabaseSync(path)
  db.exec(BEFORE_9 + NO_JOB_TITLES + 'PRAGMA foreign_keys = OFF; DROP TRIGGER group_partner_deleted; DROP TABLE group_projects; DROP TABLE group_work; DROP TABLE group_reads; DROP TABLE group_messages; DROP TABLE group_members; DROP TABLE groups; PRAGMA user_version = 5')
  db.close()
}
// A group had one project then, in a column of its own.
function toVersion6(path) {
  const db = new DatabaseSync(path)
  db.exec(`${BEFORE_9} ${NO_JOB_TITLES} PRAGMA foreign_keys = OFF; ALTER TABLE groups ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
    UPDATE groups SET project_id = (SELECT project_id FROM group_projects WHERE group_id = groups.id); DROP TABLE group_projects; PRAGMA user_version = 6`)
  db.close()
}
// A column added later is written on the line of the one before it.
const schemaOf = path => { const db = new DatabaseSync(path); try { return db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY type, name').all().map(row => ({ ...row, sql: row.sql?.replace(/\s*,\s*/g, ', ').replace(/\s+\)$/, ')') })) } finally { db.close() } }
// Versions 9 to 11 had a task board. Its tables stay in the databases they were made in, and are all that sets those apart from a new one.
const withoutBoard = schema => schema.filter(row => !/board|group_work_by_task/.test(row.name)).map(row => (row.name === 'group_work' ? { ...row, sql: row.sql.replace(/, task_id TEXT REFERENCES board_tasks\(id\) ON DELETE SET NULL/, '') } : row))
const KEPT_TABLES = ['partner_profiles', 'partner_profile_versions', 'partner_session_links', 'partner_projects', 'projects', 'tasks', 'sessions', 'messages']
const GROUP_TABLES = ['groups', 'group_members', 'group_messages', 'group_reads', 'group_work', 'group_projects']
const contentOf = (path, more = []) => {
  const db = new DatabaseSync(path)
  try { return Object.fromEntries([...KEPT_TABLES, ...more].map(table => [table, db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all().map(row => ({ ...row }))])) } finally { db.close() }
}

test('a version 5 database gains the groups and keeps everything it had', t => {
  const root = temporary(t)
  const path = join(root, DATABASE_FILE)
  const before = new PartnerRegistry(root)
  const lin = before.create({ name: '林一', description: '写用例', capabilities: { quick: { enabled: true } } })
  const zhou = before.create({ name: '周明澈' })
  const project = before.createProject({ name: '官网', folders: [root], partners: [lin.id] })
  const task = before.createTask({ kind: 'project', projectId: project.id, title: '回归', route: { engine: 'codex' } })
  before.assignTask(task.id, lin.id)
  before.appendMessage(lin.canonicalSessionId, { role: 'user', content: { text: '还在' }, source: 'user' })
  before.enqueueInput(zhou.canonicalSessionId, { clientId: 'q', content: { text: '排着的' } })
  before.close()
  const fresh = schemaOf(path)
  toVersion5(path)
  const old = contentOf(path)
  for (const table of ['partner_profiles', 'partner_profile_versions']) for (const row of old[table]) row.job_title = ''
  for (const row of old.tasks) row.errand_json = null
  for (const row of old.partner_profiles) Object.assign(row, { system_json: '{}', greets: 0, origin_json: null })

  const registry = new PartnerRegistry(root)
  const store = new GroupStore(registry)
  assert.equal(registry.db.one('PRAGMA user_version').user_version, SCHEMA_VERSION)
  assert.deepEqual(contentOf(path), old)
  assert.deepEqual(withoutBoard(schemaOf(path)), withoutBoard(fresh), 'a migrated database has the tables of a new one')
  assert.deepEqual(registry.db.all('PRAGMA foreign_key_check'), [])
  assert.deepEqual(store.list(), [])
  const group = store.create({ members: [lin.id, zhou.id], projectIds: [project.id] })
  assert.deepEqual([group.name, group.answers, group.waitMinutes, group.maxSpeakers, group.projectIds], ['林一、周明澈', 'all', 5, 3, [project.id]])
  registry.close()
  new PartnerRegistry(root).close()
})

test('a version 6 group keeps its one project, and may have more from then on', t => {
  const root = temporary(t)
  const path = join(root, DATABASE_FILE)
  const before = new PartnerRegistry(root)
  const members = ['林一', '周明澈'].map(name => before.create({ name }).id)
  const [shop, site] = ['商城', '官网'].map(name => before.createProject({ name }).id)
  const old = new GroupStore(before)
  const [one, none] = [old.create({ members, projectIds: [shop] }), old.create({ members })]
  before.close()
  toVersion6(path)

  const registry = new PartnerRegistry(root)
  const store = new GroupStore(registry)
  assert.deepEqual([one, none].map(({ id }) => store.get(id)), [one, none])
  assert.deepEqual(registry.db.all('PRAGMA foreign_key_check'), [])
  assert.ok(!registry.db.all('PRAGMA table_info(groups)').some(column => column.name === 'project_id'))
  assert.deepEqual(store.update(one.id, { projectIds: [site, shop, site] }).projectIds, [site, shop], 'in the order chosen, each once')
  registry.close()
})

// A version 8 database with something in every table it had.
function version8(t) {
  const root = temporary(t)
  const path = join(root, DATABASE_FILE)
  const before = new PartnerRegistry(root)
  const [lin, zhou] = ['林一', '周明澈'].map(name => before.create({ name, jobTitle: '测试' }))
  const project = before.createProject({ name: '商城', partners: [lin.id] })
  const old = new GroupStore(before)
  const group = old.create({ name: '测试群', members: [lin.id, zhou.id], projectIds: [project.id] })
  const said = old.append(group.id, { clientId: 'u', text: '@林一 测登录' }).message
  old.addRead(said.id, lin.id, { state: 'done', verdict: 'mentioned' })
  const work = old.addWork({ groupId: group.id, partnerId: lin.id, messageId: said.id, assignedBy: null, title: '测登录', request: { brief: '', messageIds: [said.id] } })
  old.updateWork(work.id, { state: 'running', sessionId: lin.canonicalSessionId, done: 1, total: 2 })
  before.appendMessage(lin.canonicalSessionId, { role: 'user', content: { text: '还在' }, source: 'user' })
  before.enqueueInput(zhou.canonicalSessionId, { clientId: 'q', content: { text: '排着的' } })
  before.close()
  const fresh = schemaOf(path)
  toVersion8(path)
  return { root, path, fresh, groupId: group.id, workId: work.id }
}

test('a version 9 database keeps who may always open groups, and takes requests of every ability', t => {
  const { root, path, fresh, groupId } = version8(t)
  const db = new DatabaseSync(path)
  // As the app that had version 9 left it.
  db.exec(MIGRATIONS[9])
  db.exec("UPDATE partner_profiles SET can_open_groups = 1 WHERE display_name = '林一'; PRAGMA user_version = 9")
  db.close()
  const registry = new PartnerRegistry(root)
  assert.deepEqual(registry.list().filter(partner => partner.kind === 'custom').map(partner => [partner.name, partner.system.groups]).sort(), [['周明澈', 'ask'], ['林一', 'always']])
  assert.deepEqual([withoutBoard(schemaOf(path)), registry.db.all('PRAGMA foreign_key_check'), registry.db.all('SELECT * FROM system_requests')], [withoutBoard(fresh), [], []])
  assert.equal(new GroupStore(registry).get(groupId).name, '测试群')
  registry.close()
})

test('a version 8 database keeps every row, and every partner asks first', t => {
  const { root, path, fresh, groupId, workId } = version8(t)
  const old = contentOf(path, GROUP_TABLES)
  for (const table of [...KEPT_TABLES, ...GROUP_TABLES]) assert.ok(old[table].length || table === 'tasks', `${table} has something to keep`)
  for (const row of old.partner_profiles) Object.assign(row, { system_json: '{}', greets: 0, origin_json: null })
  // Work done in the partner's own chat, as it was then, cannot go on there.
  for (const row of old.group_work) Object.assign(row, { task_id: null, state: 'stopped', session_id: null, ended_at: row.updated_at })
  for (const row of old.groups) Object.assign(row, { goal: '', opened_in: null })
  const registry = new PartnerRegistry(root)
  assert.equal(registry.db.one('PRAGMA user_version').user_version, SCHEMA_VERSION)
  assert.deepEqual(contentOf(path, GROUP_TABLES), old)
  assert.deepEqual(withoutBoard(schemaOf(path)), withoutBoard(fresh))
  assert.deepEqual(registry.db.all('PRAGMA foreign_key_check'), [])
  const store = new GroupStore(registry)
  assert.deepEqual([store.getWork(workId).title, store.getWork(workId).state], ['测登录', 'stopped'])
  assert.equal(store.get(groupId).goal, null)
  registry.close()
})

test('a version 11 database: what a group was opened for is its own now, and the board stays as it was, unread', t => {
  const { root, path, groupId } = version8(t)
  const db = new DatabaseSync(path)
  for (const version of [9, 10, 11]) db.exec(MIGRATIONS[version])
  const { id: lin, session } = db.prepare("SELECT id, canonical_session_id AS session FROM partner_profiles WHERE display_name = '林一'").get()
  const add = db.prepare("INSERT INTO board_tasks (id, title, goal, owner_kind, owner_id, session_id, group_id, created_at, updated_at) VALUES (?, ?, ?, 'partner', ?, ?, ?, 1, 1)")
  add.run('whole', '登录今天测完', '22 条跑完', lin, session, groupId)
  add.run('other', '别的事', '', lin, session, null)
  db.exec('PRAGMA user_version = 11')
  const board = db.prepare('SELECT * FROM board_tasks ORDER BY id').all()
  db.close()
  const registry = new PartnerRegistry(root)
  const store = new GroupStore(registry)
  assert.equal(registry.db.one('PRAGMA user_version').user_version, SCHEMA_VERSION)
  assert.equal(store.get(groupId).goal, '22 条跑完')
  assert.deepEqual(registry.db.all('SELECT * FROM board_tasks ORDER BY id'), board)
  // What was kept is in nobody's way.
  store.delete(groupId)
  assert.deepEqual(registry.db.all('PRAGMA foreign_key_check'), [])
  registry.close()
})

test('the step to version 9 that fails half way changes nothing', t => {
  const { root, path } = version8(t)
  const db = new DatabaseSync(path)
  // The last table it makes is there already, after both columns were added.
  db.exec('CREATE TABLE board_plans (x)')
  db.close()
  const [schema, content] = [schemaOf(path), contentOf(path, GROUP_TABLES)]
  assert.throws(() => new PartnerRegistry(root), /board_plans/)
  assert.deepEqual([schemaOf(path), contentOf(path, GROUP_TABLES)], [schema, content])
})

test('a migration that fails leaves the old database as it was', t => {
  const root = temporary(t)
  const path = join(root, DATABASE_FILE)
  const first = new PartnerRegistry(root)
  first.create({ name: '林一' })
  first.close()
  toVersion5(path)
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE group_work (x)')
  db.close()
  const [schema, content] = [schemaOf(path), contentOf(path)]
  assert.throws(() => new PartnerRegistry(root), /group_work/)
  assert.deepEqual([schemaOf(path), contentOf(path)], [schema, content])
})

test('settings are checked, and a refused change changes nothing', t => {
  const { store, group, lin, zhou, people, registry } = setup(t)
  const refused = [{ name: ' ' }, { name: '长'.repeat(41) }, { waitMinutes: 3 }, { maxSpeakers: 0 }, { maxSpeakers: 9 }, { maxSpeakers: 1.5 }, { answers: 'some' }, { answers: 'one' }, { answers: 'one', answererId: people.方齐 },
    { avatar: 'icon:paint:361' }, { avatar: 'text:58:五个字太长' }, { avatar: 5 }, { avatar: 'upload:nothing.png' }, { avatar: 'gallery:claire' }, { members: [lin] }, { members: [lin, lin] }, { members: [lin, 'nobody'] }, { projectIds: ['nowhere'] }, { projectIds: 'x' }, { colour: 'red' }]
  for (const changes of refused) assert.throws(() => store.update(group.id, { name: '改了', ...changes }), Error, JSON.stringify(changes))
  assert.deepEqual(store.get(group.id), group)
  assert.throws(() => store.create({ members: [lin] }), { code: 'invalid-group' })
  assert.throws(() => store.create({ members: [lin, zhou], waitMinutes: 9 }), { code: 'invalid-group' })
  assert.equal(store.list().length, 1, 'a group refused half way is not there')
  const changed = store.update(group.id, { name: ' 新 名字 ', avatar: 'icon:paint:40', answers: 'one', answererId: zhou, waitMinutes: 0, maxSpeakers: 8 })
  assert.deepEqual([changed.name, changed.avatar, changed.answers, changed.answererId, changed.waitMinutes, changed.maxSpeakers], ['新 名字', 'icon:paint:40', 'one', zhou, 0, 8])
  assert.equal(store.update(group.id, { answers: 'mentioned' }).answererId, null)
  const project = registry.createProject({ name: '官网' })
  const other = registry.createProject({ name: '商城' })
  assert.deepEqual(store.update(group.id, { projectIds: [project.id, other.id] }).projectIds, [project.id, other.id])
  registry.updateProject(project.id, { archived: true })
  assert.deepEqual(store.get(group.id).projectIds, [other.id], 'an archived project gives nothing meanwhile')
  store.update(group.id, { projectIds: [] })
  registry.updateProject(project.id, { archived: false })
  assert.deepEqual(store.get(group.id).projectIds, [project.id], 'and is back afterwards, whatever was chosen meanwhile')
  assert.deepEqual([store.groupsOn(project.id), store.groupsOn(other.id)], [[group.id], []])
})

test('members come, go and come back; the one who was to answer alone leaves it to everybody', t => {
  const { store, group, lin, zhou, man, people, say } = setup(t)
  const words = say(zhou, '审过了')
  const asked = say(null, '再看一遍')
  store.addRead(asked.id, zhou, { state: 'unread', late: true })
  store.addRead(words.id, zhou, { state: 'typing', reason: '在写' })
  store.update(group.id, { answers: 'one', answererId: zhou })
  const left = store.update(group.id, { members: [people.方齐, lin, man] })
  assert.deepEqual([left.members.map(row => row.name), left.answers, left.answererId], [['方齐', '林一', '小满'], 'all', null])
  assert.equal(store.read(asked.id, zhou), null, 'what it had not read it never read')
  assert.deepEqual([store.read(words.id, zhou).state, store.read(words.id, zhou).reason], ['passed', '已不在群里'])
  assert.equal(store.message(words.id).author.name, '周明澈')
  assert.throws(() => say(zhou, '我还在吗'), { code: 'not-member' })
  assert.deepEqual(say(null, '@周明澈 在吗').mentions, [], 'whoever left is not named')
  const joined = store.get(group.id).members.find(row => row.id === lin).joinedAt
  const back = store.update(group.id, { members: [zhou, lin] })
  assert.deepEqual(back.members.map(row => row.name), ['周明澈', '林一'])
  assert.equal(back.members[1].joinedAt, joined, 'whoever stayed joined when it did')
  assert.ok(back.members[0].joinedAt > joined)
  assert.equal(say(zhou, '回来了').author.name, '周明澈')
})

test('deleting a partner keeps what it said under its last name and ends its work', t => {
  const { registry, store, group, lin, zhou, man, say } = setup(t)
  const line = say(zhou, '我来审')
  registry.update(zhou, { name: '周审计' })
  assert.equal(store.message(line.id).author.name, '周审计', 'a partner goes by the name it has')
  const { id: sessionId } = registry.createSession(zhou, { role: 'group' })
  const work = store.addWork({ groupId: group.id, partnerId: zhou, messageId: line.id, assignedBy: lin, title: '审用例', request: { brief: '', messageIds: [line.id] } })
  store.updateWork(work.id, { state: 'running', sessionId, done: 1, total: 3 })
  store.addRead(line.id, zhou, { state: 'chosen' })
  store.update(group.id, { answers: 'one', answererId: zhou })
  registry.delete(zhou)
  const { members, answers } = store.get(group.id)
  assert.deepEqual([members.map(row => row.id), answers], [[lin, man], 'all'])
  assert.deepEqual([store.message(line.id).author, store.message(line.id).content.text], [{ kind: 'partner', id: zhou, name: '周审计' }, '我来审'])
  assert.deepEqual([store.getWork(work.id).state, store.getWork(work.id).sessionId, store.getWork(work.id).done], ['stopped', null, 1])
  assert.equal(store.read(line.id, zhou).state, 'passed')
  assert.equal(store.search(group.id, { query: '周审计' }).messages.length, 1)
  registry.delete(lin)
  registry.delete(man)
  assert.deepEqual(store.get(group.id).members, [], 'a group outlives its members')
  assert.equal(say(null, '还有人吗').author.kind, 'user')
  assert.deepEqual(registry.db.all('PRAGMA foreign_key_check'), [])
})

test('a partner whose deletion is not finished is no member', t => {
  const { registry, store, group, zhou } = setup(t)
  store.update(group.id, { answers: 'one', answererId: zhou })
  registry.db.run("UPDATE partner_profiles SET status = 'deleting' WHERE id = ?", zhou)
  const { members, answers, answererId } = store.get(group.id)
  assert.deepEqual([members.length, answers, answererId], [2, 'all', null])
})

test('deleting a project leaves the group without one and ends the work done there', t => {
  const { registry, store, group, zhou, say } = setup(t)
  const project = registry.createProject({ name: '官网', partners: [zhou] })
  store.update(group.id, { projectIds: [project.id] })
  const task = registry.createTask({ kind: 'project', projectId: project.id, route: { engine: 'dsh' } })
  const line = say(zhou, '我去做')
  const work = store.addWork({ groupId: group.id, partnerId: zhou, messageId: line.id, assignedBy: null, title: '改首页', request: { brief: '', messageIds: [] } })
  store.updateWork(work.id, { state: 'running', sessionId: task.id })
  const done = store.addWork({ groupId: group.id, partnerId: zhou, messageId: line.id, assignedBy: null, title: '做完的', request: { brief: '', messageIds: [] } })
  store.updateWork(done.id, { sessionId: task.id, state: 'done', result: { text: '好了' } })
  registry.deleteProject(project.id)
  assert.deepEqual(store.get(group.id).projectIds, [])
  assert.deepEqual([store.getWork(work.id).state, store.getWork(done.id).state, store.getWork(done.id).result.text], ['stopped', 'done', '好了'])
  assert.equal(store.page(group.id).messages.length, 1)
})

test('deleting a group takes its messages and files, not the partners nor the sessions they work in', t => {
  const { root, registry, store, group, lin, zhou, say } = setup(t)
  const other = store.create({ name: '另一个', members: [lin, zhou] })
  const image = store.attachments(group.id).save({ mediaType: 'image/png', data: PNG, name: '截图.png' })
  const line = say(zhou, '看图', { images: [image] })
  store.addRead(line.id, lin, { state: 'done' })
  const { id: sessionId } = registry.createSession(zhou, { role: 'group' })
  const work = store.addWork({ groupId: group.id, partnerId: zhou, messageId: line.id, assignedBy: null, title: '活', request: { brief: '', messageIds: [] } })
  store.updateWork(work.id, { state: 'running', sessionId })
  store.saveAvatar(group.id, { mediaType: 'image/png', data: PNG })
  assert.ok(existsSync(join(root, 'groups', group.id, 'attachments')))
  store.delete(group.id)
  assert.ok(!existsSync(join(root, 'groups', group.id)))
  for (const table of ['group_messages', 'group_reads', 'group_work']) assert.equal(registry.db.one(`SELECT COUNT(*) AS n FROM ${table}`).n, 0)
  assert.throws(() => store.get(group.id), { code: 'not-found' })
  assert.deepEqual(store.list().map(row => row.id), [other.id])
  assert.equal(registry.session(sessionId).partnerId, zhou)
  assert.equal(registry.list().length, 5)
})

test('a group wears a glyph in its own colour, words, or a picture of its own, of which only the last is kept', t => {
  const { store, group, lin, zhou } = setup(t)
  const other = store.create({ members: [lin, zhou] })
  assert.match(group.avatar, /^icon:group:\d+$/)
  assert.match(other.avatar, /^icon:group:\d+$/)
  assert.notEqual(other.avatar, group.avatar)
  store.db.run("UPDATE groups SET avatar = '' WHERE id = ?", other.id)
  assert.match(store.get(other.id).avatar, /^icon:group:\d+$/, 'one made before that has one too')
  const first = store.saveAvatar(group.id, { mediaType: 'image/png', data: PNG }).avatar
  const second = store.saveAvatar(group.id, { mediaType: 'image/webp', data: PNG }).avatar
  assert.deepEqual(store.avatarImage(group.id), { mediaType: 'image/webp', data: PNG })
  assert.throws(() => store.update(group.id, { avatar: first }), { code: 'invalid-avatar' })
  assert.equal(store.update(group.id, { avatar: second, name: '同名' }).avatar, second)
  assert.throws(() => store.saveAvatar(group.id, { mediaType: 'image/gif', data: PNG }), { code: 'invalid-avatar' })
  assert.equal(store.update(group.id, { avatar: 'text:58:登录' }).avatar, 'text:58:登录')
})

test('a message is kept once per clientId, in order, and refuses what cannot be sent', t => {
  const { store, group, zhou, say, people } = setup(t)
  const first = store.append(group.id, { clientId: 'same', text: '第一次' })
  const again = store.append(group.id, { clientId: 'same', text: '第二次' })
  assert.deepEqual([again.duplicate, again.message], [true, first.message])
  assert.throws(() => say(null, '  '), { code: 'empty-message' })
  assert.throws(() => say(null, '看', { files: [{ path: '/etc/hosts', name: 'hosts' }] }), { code: 'invalid-attachment' }, 'only a partner names a file by its place')
  assert.throws(() => say(zhou, '看', { files: [{ path: 'relative.md' }] }), { code: 'invalid-attachment' })
  assert.throws(() => say(null, '看', { images: [{ id: 'f'.repeat(64), mediaType: 'image/png' }] }), { code: 'not-found' })
  assert.throws(() => say(people.方齐, '我不在群里'), { code: 'not-member' })
  const elsewhere = store.append(store.create({ members: [zhou, people.林一] }).id, { clientId: 'x', text: '别的群' }).message
  assert.throws(() => say(null, '引用', { quoteId: elsewhere.id }), { code: 'not-found' })
  assert.deepEqual(store.page(group.id).messages.map(row => row.seq), [1])
  for (let index = 0; index < 5; index += 1) say(null, `第 ${index} 句`)
  const page = store.page(group.id, { limit: 2 })
  assert.deepEqual([page.messages.map(row => row.seq), page.hasMore], [[5, 6], true])
  assert.deepEqual(store.page(group.id, { limit: 10, beforeSeq: 5 }).messages.map(row => row.seq), [1, 2, 3, 4])
  assert.deepEqual(store.around(group.id, page.messages[0].id, { before: 1, after: 0 }).map(row => row.seq), [4, 5])
})

test('a search finds words, names and each kind of attachment, newest first, in this group only', t => {
  const { store, group, lin, zhou, say } = setup(t)
  const attachments = store.attachments(group.id)
  const image = attachments.save({ mediaType: 'image/png', data: PNG, name: '登录页.png' })
  const file = name => attachments.saveFile({ data: Buffer.from(name).toString('base64'), name })
  say(null, '登录这块今天要测完')
  const picture = say(zhou, '看这张', { images: [image] })
  const video = say(null, '录屏', { files: [file('闪退.MP4')] })
  const doc = say(lin, '用例写好了', { files: [{ path: join(process.cwd(), '登录用例.md') }] })
  const link = say(lin, '报告在 https://example.com/report/128，看第二页。100% 通过_了')
  store.append(store.create({ members: [lin, zhou] }).id, { clientId: 'x', text: '登录（别的群）' })
  const find = (query, kind) => store.search(group.id, { query, kind }).messages.map(row => row.id)
  assert.deepEqual([find('', 'image'), find('', 'video'), find('', 'file'), find('', 'link')], [[picture.id], [video.id], [doc.id], [link.id]])
  assert.deepEqual(store.message(link.id).content.links, ['https://example.com/report/128'])
  assert.deepEqual([find('登录用例', 'file'), find('登录页', 'video'), find('闪退.mp4', 'text')], [[doc.id], [], [video.id]])
  assert.equal(find('登录').length, 3)
  assert.deepEqual(find('ＲＥＰＯＲＴ'), [link.id], 'width and case do not matter')
  assert.deepEqual([find('100%'), find('通过_了'), find('通过x了'), find("' OR 1=1 --")], [[link.id], [link.id], [], []])
  assert.deepEqual(find('周明澈'), [picture.id], 'by who said it')
  assert.deepEqual(find(' '), [], 'no words, no list of everything')
  const page = store.search(group.id, { query: '登录', limit: 2 })
  assert.deepEqual([page.messages.length, page.hasMore], [2, true])
  assert.equal(store.search(group.id, { query: '登录', beforeSeq: page.messages.at(-1).seq }).messages.length, 1)
  assert.throws(() => find('x', 'audio'), { code: 'invalid-query' })
})

test('an @ names the longest name that fits, and never part of an address', () => {
  const members = [['a', '小满'], ['b', '小满满'], ['c', 'Vora'], ['d', 'Vora 二号'], ['e', '林一']].map(([id, name]) => ({ id, name }))
  const named = text => mentionsIn(text, members)
  assert.deepEqual(named('@小满满 和@小满，去跑'), ['b', 'a'])
  assert.deepEqual(named('@小满你去'), ['a'])
  assert.deepEqual(named('＠vora 看下，@Vora 二号 也看'), ['c', 'd'])
  assert.deepEqual(named('发到 me@vora.com，或者 @Voracious'), [])
  assert.deepEqual(named('OK@林一 @林一 @林二'), ['e'])
  assert.deepEqual(named('没有人 @ 小满'), [])
})
