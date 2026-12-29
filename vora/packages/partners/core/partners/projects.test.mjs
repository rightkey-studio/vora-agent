import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { PartnerRegistry, DATABASE_FILE } from './registry.js'
import { PartnerConductor } from '../engine/conductor.js'
import { composeProjectPrompt } from '../engine/prompt.js'
import { createPartnerRpc } from '../../partner-rpc.js'
import { PartnerSettings } from '../engine/settings.js'
import { PartnerFeed } from '../engine/feed.js'
import { CodexEngine } from '../codex/engine.js'
import { partnerInstructions } from '../engine/turn-input.js'

function makeTempDir(t, prefix = 'vora-proj-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function makeMockEngine(id = 'dsh') {
  let seq = 0
  const started = []
  const closed = []
  const engine = {
    id,
    capabilities: { steer: false, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: false },
    async catalog() {
      return { sources: [{ id: 'mock', engine: id, models: [{ id: 'm1', name: 'M1' }] }], fallback: { provider: 'mock', model: 'm1' }, failures: [] }
    },
    async describeModel() { return { reasoningEfforts: [] } },
    async completeText() { return 'ok' },
    async permissionModes() { return ['ask'] },
    async workModes() { return [] },
    async sharedSkills() { return [] },
    async close() {},
    async start(spec) {
      const handleId = `${id}-native-${++seq}`
      let primed = null
      let running = false
      const record = { id: handleId, spec, primed: [], sent: [] }
      started.push(record)
      return {
        id: handleId,
        get running() { return running },
        prime(text) { primed = text; record.primed.push(text) },
        async send(input) {
          running = true
          record.sent.push({ input, primed })
          primed = null
          spec.onEvent({ type: 'status', running: true })
          spec.onEvent({ type: 'message', role: 'assistant', clientId: `reply:${input.clientId}`, content: { text: `ok:${input.text}` } })
          running = false
          spec.onEvent({ type: 'status', running: false })
          spec.onEvent({ type: 'turn-end', outcome: 'completed' })
        },
        interrupt() {},
        async whenIdle() {},
        async close() { closed.push(handleId) },
      }
    },
    async resume(spec, nativeId) {
      return this.start({ ...spec, resumed: nativeId })
    },
  }
  return { engine, started, closed }
}

test('opening a v3 database turns old project tasks into dialogues and linked folders into projects', t => {
  const root = makeTempDir(t)
  const dbPath = join(root, DATABASE_FILE)
  const db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA application_id = 0x44534850;
    PRAGMA foreign_keys = ON;
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', working_dir TEXT,
      engine TEXT, engine_session_id TEXT, route_json TEXT, pending_switch_json TEXT,
      queue_json TEXT NOT NULL DEFAULT '[]', queue_paused INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE tasks (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('project', 'dialogue')),
      created_at INTEGER NOT NULL
    );
    CREATE TABLE partner_profiles (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'custom', display_name TEXT NOT NULL,
      name_key TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active', hidden_at INTEGER, pinned_at INTEGER,
      attention_reason TEXT, attention_at INTEGER, current_version INTEGER NOT NULL DEFAULT 1,
      canonical_session_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE partner_profile_versions (
      id TEXT PRIMARY KEY, partner_id TEXT NOT NULL, version INTEGER NOT NULL,
      display_name TEXT NOT NULL, description TEXT NOT NULL, avatar TEXT NOT NULL,
      identity_source TEXT NOT NULL DEFAULT '', system_prompt TEXT NOT NULL DEFAULT '',
      capabilities_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
    );
    CREATE TABLE partner_session_links (
      id TEXT PRIMARY KEY, partner_id TEXT NOT NULL, session_id TEXT NOT NULL UNIQUE,
      profile_version INTEGER NOT NULL, role TEXT NOT NULL, route_key TEXT,
      created_at INTEGER NOT NULL, archived_at INTEGER
    );
    CREATE TABLE messages (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, seq INTEGER NOT NULL,
      client_id TEXT NOT NULL, role TEXT NOT NULL, content_json TEXT NOT NULL,
      tool_use_id TEXT, source TEXT NOT NULL, engine TEXT, model TEXT, created_at INTEGER NOT NULL
    );
    INSERT INTO sessions (id, title, working_dir, engine, engine_session_id, route_json, created_at, updated_at)
      VALUES ('11111111-1111-1111-1111-111111111111', 'old task', '/tmp/old-folder', 'dsh', 'native-1', '{"engine":"dsh"}', 100, 200);
    INSERT INTO tasks (session_id, kind, created_at) VALUES ('11111111-1111-1111-1111-111111111111', 'project', 100);
    INSERT INTO messages (id, session_id, seq, client_id, role, content_json, source, created_at)
      VALUES ('m1', '11111111-1111-1111-1111-111111111111', 1, 'c1', 'user', '{"text":"hi"}', 'user', 101);
    INSERT INTO partner_profiles (id, display_name, name_key, description, created_at, updated_at) VALUES
      ('22222222-2222-2222-2222-222222222222', '甲', '甲', '写用例', 1, 1), ('33333333-3333-3333-3333-333333333333', '乙', '乙', '', 2, 2);
    PRAGMA user_version = 3;
  `)
  db.close()
  const [linked, damaged] = ['22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333'].map(id => join(root, 'partners', id, 'workbench.json'))
  for (const file of [linked, damaged]) mkdirSync(dirname(file), { recursive: true })
  writeFileSync(linked, JSON.stringify({ directories: [{ path: '/tmp/site', name: '官网' }, { path: '/tmp/site', name: '重复' }, { path: 'relative' }, { path: '/tmp/notes' }] }))
  writeFileSync(damaged, '{broken')

  let registry = new PartnerRegistry(root)
  t.after(() => registry.close())
  assert.deepEqual(registry.list().map(row => [row.jobTitle, row.description]), [['', '写用例'], ['', '']], 'what a partner was described as stays, with no job title yet')
  const task = registry.task('11111111-1111-1111-1111-111111111111')
  assert.equal(task.taskKind, 'dialogue')
  assert.equal(task.workingDir, null)
  assert.equal(task.projectId, null)
  assert.deepEqual(task.workspace, { cwd: '/tmp/old-folder', roots: [] })
  assert.equal(registry.tasks().length, 1)
  assert.deepEqual(registry.partnerProjects('22222222-2222-2222-2222-222222222222').map(project => [project.name, project.folders]).sort(), [['notes', ['/tmp/notes']], ['官网', ['/tmp/site']]].sort())
  assert.equal(existsSync(linked), false, 'the links live in the database from here on')
  assert.deepEqual(registry.partnerProjects('33333333-3333-3333-3333-333333333333'), [])
  assert.equal(readFileSync(damaged, 'utf8'), '{broken', 'a damaged file is left as it is')
  // Only reaching version 5 reads the file: one written later gives a partner nothing.
  registry.close()
  writeFileSync(linked, JSON.stringify({ directories: [{ path: '/', name: '根目录' }] }))
  registry = new PartnerRegistry(root)
  assert.equal(registry.partnerFolders('22222222-2222-2222-2222-222222222222').includes('/'), false)
})

test('a partner works in every folder of its projects, chosen from either side', async t => {
  const root = makeTempDir(t)
  const [a, b, c] = ['a', 'b', 'c'].map(name => makeTempDir(t, `folder-${name}-`))
  writeFileSync(join(b, 'README.md'), 'b')
  let clock = 0
  const registry = new PartnerRegistry(root, { now: () => (clock += 1) })
  const { engine, started } = makeMockEngine('dsh')
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: 'dsh' }, rules: () => ({}), projects: { list: () => [a, b, c].map((path, i) => ({ id: `w${i}`, name: `文件夹${i}`, path })) } })
  t.after(async () => { await conductor.close(); registry.close() })
  const settings = new PartnerSettings({ registry, conductor, picks: { read: () => ({}), noteChosen() {} }, defaultChoice: { read: () => null }, lastChoice: { read: () => ({ model: null, permission: null }), noteModel() {}, notePermission() {} } })
  const rpc = createPartnerRpc({ registry, conductor, settings, feed: new PartnerFeed(conductor) })

  const site = await rpc('projects/create', { name: '官网', folders: [a, b] })
  const partner = await rpc('partners/create', { name: '甲', description: '做网站', projects: [site.id] })
  assert.equal(partner.description, '做网站')
  assert.deepEqual((await rpc('projects/list', {})).projects[0].partners.map(row => row.name), ['甲'])
  await conductor.open(partner.id)
  const { spec } = started[0]
  let refreshes = 0
  conductor.liveOf(partner.id).handle.refresh = () => { refreshes += 1 }
  assert.deepEqual(spec.writableRoots(), [a, b])
  assert.match(spec.prompt().memory, new RegExp(`都可以读写：\\n- 官网：${a}、${b}`))

  // The project's side: its folders and its partners change what a running session has.
  await rpc('projects/update', { projectId: site.id, folders: [b, c] })
  assert.deepEqual([refreshes, spec.writableRoots()], [1, [b, c]])
  await rpc('projects/update', { projectId: site.id, partners: [] })
  assert.deepEqual([refreshes, spec.writableRoots()], [2, []], 'a partner taken off a project is told as well')
  assert.ok(!spec.prompt().memory.includes('linked-projects'))
  const notes = await rpc('projects/create', { name: '笔记', folders: [b], partners: [partner.id] })
  await rpc('partners/projects/set', { partnerId: partner.id, projectId: site.id, linked: true })
  assert.deepEqual([refreshes, spec.writableRoots()], [4, [b, c]], 'a folder two projects share counts once')
  assert.deepEqual((await rpc('partners/folders', { chatId: partner.id })).folders.map(row => [row.name, row.project, row.base]), [['文件夹1', '笔记', `${b}/`], ['文件夹1', '官网', `${b}/`], ['文件夹2', '官网', `${c}/`]])
  await rpc('projects/update', { projectId: site.id, archived: true })
  assert.deepEqual(spec.writableRoots(), [b], 'an archived project gives nothing')
  assert.deepEqual((await rpc('partners/folders/files', { chatId: partner.id })).files, [{ folder: '文件夹1', path: 'README.md', kind: 'file', base: `${b}/` }])
  await rpc('projects/update', { projectId: site.id, archived: false })
  assert.deepEqual(spec.writableRoots(), [b, c], 'and is back once restored')
  await rpc('projects/delete', { projectId: notes.id })
  assert.deepEqual([refreshes, spec.writableRoots()], [7, [b, c]])
  await assert.rejects(rpc('partners/create', { name: '乙', projects: ['missing'] }), { code: 'not-found' })
  assert.deepEqual(registry.list().map(row => row.name), ['甲'], 'a partner that cannot be made as asked is not made at all')

  // A task lists the files of every folder of its project too.
  const task = await rpc('tasks/draft', { projectId: site.id })
  assert.deepEqual((await rpc('partners/folders/files', { chatId: task.id })).files.map(file => `${file.base}${file.path}`), ['./README.md'])
})

test('project CRUD, pin, archive, task filtering and absolute user folder safety', async t => {
  const root = makeTempDir(t)
  const folderA = makeTempDir(t, 'user-folder-a-')
  const folderB = makeTempDir(t, 'user-folder-b-')
  const fileA = join(folderA, 'important.txt')
  const fileB = join(folderB, 'notes.md')
  writeFileSync(fileA, 'user-data-A-do-not-touch')
  writeFileSync(fileB, 'user-data-B-do-not-touch')

  let clock = 1000
  const registry = new PartnerRegistry(root, { now: () => (clock += 10) })
  t.after(() => registry.close())

  // Empty project uses Vora private projectRoot
  const emptyProj = registry.createProject({ name: 'Empty', folders: [] })
  const emptyTask = registry.createTask({ kind: 'project', projectId: emptyProj.id, route: { engine: 'dsh' } })
  const emptyCwd = registry.taskWorkingDir(emptyTask.id)
  assert.equal(emptyCwd, registry.projectRoot(emptyProj.id))
  assert.ok(existsSync(emptyCwd))
  assert.deepEqual(registry.taskWritableRoots(emptyTask.id), [])

  // Multi-folder project: deduplicates, rejects >16 folders
  const multi = registry.createProject({ name: 'Multi', folders: [folderA, folderB, folderA] })
  assert.deepEqual(multi.folders, [folderA, folderB])
  assert.throws(() => registry.createProject({ name: 'TooMany', folders: Array.from({ length: 17 }, (_, i) => `/tmp/f${i}`) }), { code: 'invalid-project' })

  const taskInMulti = registry.createTask({ kind: 'project', projectId: multi.id, route: { engine: 'dsh' } })
  registry.appendMessage(taskInMulti.id, { role: 'user', content: { text: 'hello' }, source: 'user' })
  registry.taskAttachments(taskInMulti.id)
  assert.equal(registry.taskWorkingDir(taskInMulti.id), folderA)
  assert.deepEqual(registry.taskWritableRoots(taskInMulti.id), [folderB])

  // Reorder primary folder
  registry.updateProject(multi.id, { folders: [folderB, folderA] })
  assert.equal(registry.taskWorkingDir(taskInMulti.id), folderB)
  assert.deepEqual(registry.taskWritableRoots(taskInMulti.id), [folderA])

  // Archive task vs archive project filtering
  registry.setTaskArchived(taskInMulti.id, true)
  assert.equal(registry.tasks({ archived: false }).length, 0)
  assert.deepEqual(registry.tasks({ archived: true }).map(x => x.id), [taskInMulti.id])
  registry.setTaskArchived(taskInMulti.id, false)
  assert.deepEqual(registry.tasks({ archived: false }).map(x => x.id), [taskInMulti.id])

  registry.updateProject(multi.id, { archived: true })
  assert.equal(registry.projects({ archived: false }).some(p => p.id === multi.id), false)
  assert.equal(registry.projects({ archived: true }).some(p => p.id === multi.id), true)
  assert.equal(registry.tasks({ archived: false }).length, 0)
  assert.equal(registry.tasks({ archived: true }).length, 0, 'tasks inside archived project are hidden until project is restored')

  registry.updateProject(multi.id, { archived: false })
  assert.deepEqual(registry.tasks({ archived: false }).map(x => x.id), [taskInMulti.id])

  // RPC sorting: pinned first then lastActivity desc
  const { engine } = makeMockEngine('dsh')
  const registered = [{ id: 'wA', name: 'A', path: folderA }, { id: 'wB', name: 'B', path: folderB }]
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: 'dsh' }, rules: () => ({}), projects: { list: () => registered } })
  t.after(() => conductor.close())
  const settings = new PartnerSettings({ registry, conductor })
  const rpc = createPartnerRpc({ registry, conductor, feed: new PartnerFeed(conductor), settings, suggestions: {}, engines: {} })

  await rpc('projects/update', { projectId: emptyProj.id, pinned: true })
  const listed = await rpc('projects/list', {})
  assert.equal(listed.projects[0].id, emptyProj.id, 'pinned project sorts first')

  // SAFETY: deleting tasks and projects removes Vora-owned dirs, NEVER user folders
  const taskRootDir = registry.taskRoot(taskInMulti.id)
  registry.deleteProject(multi.id)
  registry.deleteProject(emptyProj.id)
  assert.ok(!existsSync(taskRootDir), 'Vora taskRoot removed')
  assert.ok(!existsSync(emptyCwd), 'Vora private projectRoot removed')
  assert.ok(existsSync(folderA), 'user folder A MUST remain intact')
  assert.ok(existsSync(folderB), 'user folder B MUST remain intact')
  assert.equal(readFileSync(fileA, 'utf8'), 'user-data-A-do-not-touch')
  assert.equal(readFileSync(fileB, 'utf8'), 'user-data-B-do-not-touch')
})

test('conductor rebuilds native session on next message when project folders change', async t => {
  const root = makeTempDir(t)
  const folderA = makeTempDir(t, 'cond-a-')
  const folderB = makeTempDir(t, 'cond-b-')
  const registry = new PartnerRegistry(root)
  t.after(() => registry.close())

  const { engine, started, closed } = makeMockEngine('dsh')
  const conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: 'dsh' }, rules: () => ({}),
    projects: { list: () => [{ id: 'a', name: 'A', path: folderA }, { id: 'b', name: 'B', path: folderB }] },
  })
  t.after(() => conductor.close())

  const proj = registry.createProject({ name: 'Repo', folders: [folderA] })
  const task = registry.createTask({ kind: 'project', projectId: proj.id, route: { engine: 'dsh' } })

  await conductor.send(task.id, { text: 'first turn', clientId: 'c1' })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(started.length, 1)
  assert.equal(started[0].spec.workingDir, folderA)
  assert.deepEqual(started[0].spec.writableRoots(), [])
  assert.deepEqual(registry.task(task.id).workspace, { cwd: folderA, roots: [] })

  // Add second folder — existing live session is NOT closed immediately
  registry.updateProject(proj.id, { folders: [folderA, folderB] })
  assert.equal(closed.length, 0)
  assert.equal(started.length, 1)

  // Next message triggers rebuild with reason 'project-folders'
  await conductor.send(task.id, { text: 'second turn', clientId: 'c2' })
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(started.length, 2)
  assert.deepEqual(closed, [started[0].id])
  assert.equal(started[1].spec.workingDir, folderA)
  assert.deepEqual(started[1].spec.writableRoots(), [folderB])
  assert.ok(started[1].spec.prompt().project.includes(folderB))
  assert.deepEqual(registry.task(task.id).workspace, { cwd: folderA, roots: [folderB] })
  const switchRows = registry.messages(task.id).filter(row => row.role === 'agent_switch')
  assert.equal(switchRows.length, 1)
  assert.equal(switchRows[0].content.reason, 'project-folders')
})

test('conductor keeps the native session of a task whose folder moved with the user\'s data', async t => {
  const former = makeTempDir(t)
  const root = former + '-moved'
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const { engine, started } = makeMockEngine('dsh')
  const open = (at, moved) => {
    const registry = new PartnerRegistry(at)
    return { registry, conductor: new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: 'dsh' }, rules: () => ({}), projects: { list: () => [] }, moved }) }
  }
  const before = open(former)
  const task = before.registry.createTask({ kind: 'dialogue', route: { engine: 'dsh' } })
  await before.conductor.send(task.id, { text: 'first turn', clientId: 'c1' })
  await new Promise(resolve => setTimeout(resolve, 20))
  const { cwd } = before.registry.task(task.id).workspace
  assert.ok(cwd.startsWith(former))
  await before.conductor.close()
  before.registry.close()
  renameSync(former, root)

  const after = open(root, path => path.startsWith(former + sep) ? root + path.slice(former.length) : null)
  t.after(async () => { await after.conductor.close(); after.registry.close() })
  await after.conductor.send(task.id, { text: 'second turn', clientId: 'c2' })
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(started.at(-1).spec.workingDir, root + cwd.slice(former.length))
  assert.deepEqual(after.registry.messages(task.id).filter(row => row.role === 'agent_switch'), [])
})

test('Codex engine wiring receives writableRoots and project prompt', async t => {
  const folderA = makeTempDir(t, 'eng-a-')
  const folderB = makeTempDir(t, 'eng-b-')
  const projectPrompt = composeProjectPrompt({ name: 'Dual', folders: [folderA, folderB] })
  assert.ok(projectPrompt.includes('<project name="Dual">'))
  assert.ok(projectPrompt.includes(folderA))
  assert.ok(projectPrompt.includes(folderB))
  assert.ok(partnerInstructions({ project: projectPrompt }).includes(folderB))

  // Codex threadParams includes sandbox_workspace_write.writable_roots and developerInstructions
  const codex = new CodexEngine({ createTransport: () => ({ send() {}, close() {}, onMessage() {}, onClose() {} }), ownConfig: () => true })
  codex.permissionModes = async () => ['ask']
  codex.runningRoute = async () => ({ model: 'gpt-5' })
  codex.skillsConfig = async () => null
  const params = await codex.threadParams({
    workingDir: folderA,
    writableRoots: () => [folderB],
    route: { engine: 'codex', permission: 'ask' },
    currentRoute: () => ({ engine: 'codex', permission: 'ask' }),
    prompt: () => ({ project: projectPrompt }),
    skills: () => ({ enabled: [], disabled: [] }),
  }, {}, null)
  assert.equal(params.cwd, folderA)
  assert.deepEqual(params.config['sandbox_workspace_write.writable_roots'], [folderB])
  assert.ok(params.developerInstructions.includes(folderB))
})
