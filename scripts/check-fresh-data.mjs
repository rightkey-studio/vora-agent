import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, access, symlink, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareFreshData } from './upgrade/prepare-fresh-data.mjs'
const root = await realpath(await mkdtemp(join(tmpdir(), 'dsh-fresh-check-')))
const sourceDsh = join(root, 'source/dsh'), sourcePlugins = join(root, 'source/plugins')
const options = { sourceDsh, sourcePlugins, originalPlugins: join(root, 'original/plugins') }
const windows = process.platform === 'win32'
const alias = windows ? 'alias/tool' : 'alias'
async function put(path, value) { await mkdir(join(path, '..'), { recursive: true }); await writeFile(path, typeof value === 'string' ? value : JSON.stringify(value)) }
try {
  await put(join(sourceDsh, 'settings.yaml'), 'model: fixture')
  await put(join(sourceDsh, 'sessions/old/session.jsonl.zstd'), 'archived')
  await put(join(sourceDsh, 'task-board/ledger-v2.json'), '{}')
  await put(join(sourcePlugins, 'assistant/state.json'), { activeSessionId: 'old-main' })
  await put(join(sourcePlugins, 'assistant/maintenance/old.json'), { phase: 'queued' })
  await put(join(sourcePlugins, 'assistant/home/note.txt'), 'work files')
  await put(join(sourcePlugins, 'assistant/home/bin/tool'), 'executable')
  const originalBin = join(options.originalPlugins, 'assistant/home/bin')
  await symlink(windows ? originalBin : join(originalBin, 'tool'), join(sourcePlugins, 'assistant/home/alias'), windows ? 'junction' : 'file')
  const old = { version: 1, calls: [{ id: 'call' }], tasks: [{ id: 'pending', status: 'running', sessionId: 'old-main' }, { id: 'done', status: 'completed' }], notices: [{ id: 'notice' }], microphoneId: 'device', wakeCalibration: { gain: 2 } }
  await put(join(sourcePlugins, 'dsh-call/state.json'), old)
  await put(join(sourcePlugins, 'workbench/workbench.sqlite'), 'the retired board')
  const output = join(root, 'fresh')
  await assert.rejects(prepareFreshData({ ...options, output, afterCopy: () => { throw Error('interrupted') } }), /interrupted/)
  await assert.rejects(access(output))
  const marker = await prepareFreshData({ ...options, output })
  assert.equal(marker.cutoverReady, false)
  assert.deepEqual(await prepareFreshData({ ...options, output }), marker)
  const state = JSON.parse(await readFile(join(output, 'plugins/dsh-call/state.json')))
  assert.deepEqual(state, { version: 2, sessionFormatVersion: 3, calls: [], tasks: [], notices: [], microphoneId: 'device', wakeCalibration: { gain: 2 } })
  for (const file of ['dsh/sessions', 'dsh/task-board', 'plugins/assistant/state.json', 'plugins/assistant/maintenance']) await assert.rejects(access(join(output, file)))
  const viaLink = join(output, 'plugins/assistant/home', alias)
  assert.equal(await readFile(viaLink, 'utf8'), 'executable')
  assert.equal(await realpath(viaLink), join(output, 'plugins/assistant/home/bin/tool'))
  const report = JSON.parse(await readFile(join(output, 'RECONCILIATION.json')))
  assert.deepEqual(report.outstandingTasks, [{ id: 'pending', status: 'running', sessionId: 'old-main', disposition: 'archived-not-replayed' }])
  assert.deepEqual(JSON.parse(await readFile(join(sourcePlugins, 'dsh-call/state.json'))), old)
  await assert.rejects(access(join(output, 'plugins/workbench')), 'the retired board stays where it is')
  await put(join(output, 'plugins/dsh-call/state.json'), {})
  await assert.rejects(prepareFreshData({ ...options, output }), /changed/)
  await put(join(sourceDsh, 'storages/workspace.json'), { unit: { name: 'workspace', version: 2 }, global: { initialized: true, workspaceIds: ['project'], archivedSessionIds: ['old-session'] }, tables: { workspaces: { project: { path: '/original/project', title: 'Project', sessionIds: ['old-main'], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' } } } })
  await put(join(sourcePlugins, 'assistant/pins.json'), { version: 1, workspaceIds: ['project'] })
  await assert.rejects(prepareFreshData({ ...options, output: join(root, 'no-mapping') }), /mappings are required/)
  const project = join(root, 'projects/project'); await mkdir(project, { recursive: true })
  const workspaces = { isolatedRoot: join(root, 'projects'), paths: { '/original/project': project } }
  const withProjects = join(root, 'with-projects')
  await prepareFreshData({ ...options, output: withProjects, workspaces })
  const registry = JSON.parse(await readFile(join(withProjects, 'dsh/storages/workspace.json')))
  assert.equal(registry.tables.workspaces.project.path, project)
  assert.deepEqual(registry.tables.workspaces.project.sessionIds, [])
  assert.deepEqual(JSON.parse(await readFile(join(withProjects, 'plugins/assistant/pins.json'))).workspaceIds, ['project'])
  await assert.rejects(prepareFreshData({ ...options, output: join(root, 'unsafe'), workspaces: { ...workspaces, paths: { '/original/project': sourceDsh } } }), /escaped/)
  await put(join(sourcePlugins, 'assistant/pins.json'), { version: 1, workspaceIds: ['missing'] })
  await assert.rejects(prepareFreshData({ ...options, output: join(root, 'missing-pin'), workspaces }), /unknown workspace/)
  await rm(join(sourceDsh, 'storages'), { recursive: true }); await rm(join(sourcePlugins, 'assistant/pins.json'))
  const excluded = join(sourcePlugins, 'assistant/home/excluded')
  await symlink(join(sourcePlugins, 'assistant/maintenance'), excluded, windows ? 'junction' : 'dir')
  await assert.rejects(prepareFreshData({ ...options, output: join(root, 'excluded') }), /excluded data|ENOENT/)
  await rm(excluded)
  await symlink(project, join(sourcePlugins, 'assistant/home/escape'), windows ? 'junction' : 'dir')
  await assert.rejects(prepareFreshData({ ...options, output: join(root, 'escape') }), /External symlink/)
  console.log('fresh data passed: interrupted/retried/idempotent, empty execution state, calibrated input retained, old tasks reconciled, symlink escape and modified output rejected')
} finally { await rm(root, { recursive: true, force: true }) }
