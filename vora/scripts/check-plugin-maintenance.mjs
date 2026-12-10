import { requireDSH } from './dsh-runtime.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm, realpath, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { PluginMaintenance, registerMaintenance } from '../packages/dsh-assistant/dsh/maintenance.js'
import { activateRelease } from '../packages/dsh-assistant/dsh/maintenance-worker.js'
import { manifest, differences, allowedChanges, packageHash, atomicJson } from '../packages/dsh-assistant/dsh/maintenance-files.js'
import { runChecks } from '../packages/dsh-assistant/dsh/maintenance-runner.js'
import { VoiceHost } from '../packages/dsh-call/dsh/voice-host.js'

const root = await realpath(await mkdtemp(join(tmpdir(), 'dsh-maintenance-')))
// Jobs belong to the main task that started them: Vora's canonical session ID.
const signal = new AbortController().signal, owner = 'eva-canonical-session'
async function world(label, checks = async () => {}) {
  const source = join(root, label, 'source'), privateRoot = join(root, label, 'private'), home = join(root, label, 'home')
  await mkdir(join(source, 'packages/dsh-home/dsh'), { recursive: true }); await mkdir(join(source, 'scripts')); await mkdir(join(source, 'node_modules'))
  await writeFile(join(source, 'package.json'), JSON.stringify({ type: 'module', scripts: { check: 'node scripts/check-home.mjs' } }))
  await writeFile(join(source, 'packages/dsh-home/dsh/index.js'), 'export const trusted = true\n')
  await writeFile(join(source, 'packages/dsh-home/dsh/adapter.js'), 'export const value = 1\n')
  await writeFile(join(source, 'scripts/check-home.mjs'), 'console.log("baseline check")\n')
  if (process.versions.electron) await writeFile(join(source, 'scripts/check-desktop-runtime.mjs'), "import assert from 'node:assert/strict'; assert.ok(process.versions.electron); console.log('isolated desktop runtime fixture')\n")
  await writeFile(join(source, 'dirty-user.txt'), 'uncommitted\n')
  const engine = new PluginMaintenance({ root: privateRoot, home, source, port: 3080, checks, launch: { file: process.execPath, args: [] } })
  const view = await engine.execute({ action: 'prepare', request: 'unknown HA fan capability fixture' }, owner, signal)
  assert.deepEqual(view, JSON.parse(JSON.stringify(view)), 'DSH tool results must be lossless JSON, including optional fields')
  const status = await engine.execute({ action: 'status' }, owner, signal)
  assert.deepEqual(status, JSON.parse(JSON.stringify(status)))
  await writeFile(join(view.candidate, 'packages/dsh-home/dsh/adapter.js'), 'export const value = 2\n')
  await writeFile(join(view.candidate, 'scripts/check-home-fixture.mjs'), "import assert from 'node:assert/strict'; import { value } from '../packages/dsh-home/dsh/adapter.js'; assert.equal(value, 2)\n")
  return { engine, view, source }
}
async function queued(world) {
  assert.equal((await world.engine.execute({ action: 'validate', id: world.view.id }, owner, signal)).status, 'validated')
  const job = await world.engine.read(world.view.id)
  job.phase = 'queued'; job.deviceIds = ['old-device']; await world.engine.save(job)
  return job
}
function health(build) { return { status: 'ready', build, skill: 'mihome-manage', tools: ['home_devices', 'home_manage_devices', 'home_control_device'], devices: [{ id: 'old-device' }] } }
try {

  const { Context } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/cordis')))
  const ctx = new Context(), registeredTools = new Map(), registeredSkills = new Map()
  const registry = map => ({ register(value) { map.set(value.name, value); return () => map.delete(value.name) } })
  ctx.provide('tools', registry(registeredTools)); ctx.provide('skills', registry(registeredSkills))
  ctx.provide('webServer', { port: 3080, register: () => () => {} }); ctx.provide('sessions', { flush: async () => {} }); ctx.provide('agents', { get: () => null })
  try {
    const fiber = ctx.inject(['tools', 'skills', 'webServer', 'sessions', 'agents'], scope => registerMaintenance(scope, { root: join(root, 'lifecycle'), home: join(root, 'lifecycle/home'), main: {}, mainAgent: () => null }))
    await fiber
    assert.ok(registeredTools.has('plugin_maintenance')); assert.ok(registeredSkills.has('dsh-plugin-maintain'))
    await fiber.dispose()
    assert.equal(registeredTools.size, 0); assert.equal(registeredSkills.size, 0)
  } finally { await ctx.fiber.dispose() }

  const good = await world('good'), job = await queued(good)
  assert.deepEqual((await good.engine.execute({ action: 'status' }, 'another-main-task', signal)).jobs, [], 'a job is seen by its own main task only')
  await assert.rejects(good.engine.execute({ action: 'cancel', id: good.view.id }, 'another-main-task', signal), /不属于当前主任务/)
  assert.equal(await readFile(join(job.candidate, 'dirty-user.txt'), 'utf8'), 'uncommitted\n')
  const phases = [], save = async j => { phases.push(j.phase); await good.engine.save(j) }
  const result = await activateRelease(job, { save, restart: async () => {}, health: async () => health(job.build), wait: async () => {}, attempts: 1 })
  assert.equal(result.phase, 'active'); assert.deepEqual(phases, ['applying', 'restarting', 'active'])
  assert.equal(await packageHash(join(good.source, 'packages/dsh-home')), job.build)
  assert.equal(await readFile(join(good.source, 'dirty-user.txt'), 'utf8'), 'uncommitted\n')

  const desktopWorld = await world('desktop'), desktopJob = await queued(desktopWorld)
  const nativeRestart = async () => 'restart-required'
  assert.equal((await activateRelease(desktopJob, { save: j => desktopWorld.engine.save(j), restart: nativeRestart, health: async () => health(desktopJob.build), attempts: 1, wait: async () => {} })).phase, 'awaiting_restart')
  assert.equal((await activateRelease(desktopJob, { save: j => desktopWorld.engine.save(j), restart: nativeRestart, health: async () => health(desktopJob.build), attempts: 1, wait: async () => {} })).phase, 'active')
  const desktopRollback = await world('desktop-rollback'), desktopRollbackJob = await queued(desktopRollback)
  await activateRelease(desktopRollbackJob, { save: j => desktopRollback.engine.save(j), restart: nativeRestart, health: async () => null, attempts: 1, wait: async () => {} })
  assert.equal((await activateRelease(desktopRollbackJob, { save: j => desktopRollback.engine.save(j), restart: nativeRestart, health: async () => null, attempts: 1, wait: async () => {} })).phase, 'awaiting_rollback_restart')
  assert.deepEqual(differences(desktopRollbackJob.baselineManifest, await manifest(desktopRollback.source)), [])
  assert.equal((await activateRelease(desktopRollbackJob, { save: j => desktopRollback.engine.save(j), restart: nativeRestart, health: async () => health(desktopRollbackJob.previousBuild), attempts: 1, wait: async () => {} })).phase, 'rolled_back')

  const bad = await world('bad', async () => { throw Error('adapter fails isolated HA') })
  assert.equal((await bad.engine.execute({ action: 'validate', id: bad.view.id }, owner, signal)).status, 'failed')
  await assert.rejects(bad.engine.execute({ action: 'activate', id: bad.view.id }, owner, signal), /只有通过/)
  assert.equal(await readFile(join(bad.source, 'packages/dsh-home/dsh/adapter.js'), 'utf8'), 'export const value = 1\n')

  const protectedWorld = await world('protected')
  await writeFile(join(protectedWorld.view.candidate, 'scripts/check-home.mjs'), '')
  assert.match((await protectedWorld.engine.execute({ action: 'validate', id: protectedWorld.view.id }, owner, signal)).error, /既有检查/)
  assert.throws(() => allowedChanges({ 'packages/dsh-assistant/dsh/index.js': 'one' }, { 'packages/dsh-assistant/dsh/index.js': 'two' }), /范围/)
  assert.throws(() => allowedChanges({ 'packages/dsh-home/dsh/index.js': 'one' }, { 'packages/dsh-home/dsh/index.js': 'two' }), /范围/)

  const conflict = await world('conflict'), conflictJob = await queued(conflict)
  await writeFile(join(conflict.source, 'packages/dsh-home/dsh/adapter.js'), 'user edit\n')
  let restarted = false
  assert.equal((await activateRelease(conflictJob, { save: j => conflict.engine.save(j), restart: async () => { restarted = true } })).phase, 'conflict')
  assert.equal(restarted, false); assert.equal(await readFile(join(conflict.source, 'packages/dsh-home/dsh/adapter.js'), 'utf8'), 'user edit\n')

  const rollback = await world('rollback'), rollbackJob = await queued(rollback)
  let restarts = 0
  assert.equal((await activateRelease(rollbackJob, { save: j => rollback.engine.save(j), restart: async () => { restarts++ }, health: async () => restarts === 1 ? { status: 'error' } : health(rollbackJob.previousBuild), wait: async () => {}, attempts: 1 })).phase, 'rolled_back')
  assert.equal(restarts, 2); assert.deepEqual(differences(rollbackJob.baselineManifest, await manifest(rollback.source)), [])

  const damaged = await world('damaged'), damagedJob = await queued(damaged)
  let first = true
  const damagedResult = await activateRelease(damagedJob, { save: j => damaged.engine.save(j), restart: async () => { if (first) { first = false; await writeFile(join(damaged.source, 'packages/dsh-home/dsh/adapter.js'), 'concurrent user change\n') } }, health: async () => null, wait: async () => {}, attempts: 1 })
  assert.equal(damagedResult.phase, 'recovery_required')
  assert.equal(await readFile(join(damaged.source, 'packages/dsh-home/dsh/adapter.js'), 'utf8'), 'concurrent user change\n')

  const interrupted = await world('interrupted'), interruptedJob = await queued(interrupted)
  interruptedJob.phase = 'applying'
  const restored = await activateRelease(interruptedJob, { save: j => interrupted.engine.save(j), restart: async () => {}, health: async () => health(interruptedJob.build), wait: async () => {}, attempts: 1 })
  assert.equal(restored.phase, 'active')

  const cancel = await world('cancel'), cancelController = new AbortController(); cancelController.abort()
  cancel.engine.checks = async (_j, s) => s.throwIfAborted()
  assert.equal((await cancel.engine.execute({ action: 'validate', id: cancel.view.id }, owner, cancelController.signal)).status, 'canceled')
  assert.equal((await cancel.engine.read(cancel.view.id)).notified, true, 'cancellation must not automatically resume the canceled request')
  await assert.rejects(cancel.engine.execute({ action: 'cancel', id: cancel.view.id }, { id: 'replacement-main' }, signal), /不属于/)
  const cancelPrepared = await world('cancel-prepared')
  assert.equal((await cancelPrepared.engine.execute({ action: 'cancel', id: cancelPrepared.view.id }, owner, signal)).status, 'canceled')
  assert.equal((await cancelPrepared.engine.read(cancelPrepared.view.id)).notified, true)

  const linkWorld = await world('symlink')
  await symlink(root, join(linkWorld.view.candidate, 'packages/dsh-home/escape'))
  assert.match((await linkWorld.engine.execute({ action: 'validate', id: linkWorld.view.id }, owner, signal)).error, /符号链接/)

  const voice = new VoiceHost({ store: { state: {} }, settings: async () => ({}), identity: async () => ({ persona: '', userProfile: '' }) })
  const release = voice.acquireMaintenance(); assert.equal(typeof release, 'function')
  assert.equal(voice.acquireMaintenance(), null)
  await assert.rejects(voice.openRoute(), /启用新版本/, 'a conversation cannot start while a new version is being enabled')
  release(); release()
  voice.session.update({ phase: 'active', attention: 'listening' })
  const releaseStandby = voice.acquireMaintenance()
  assert.equal(typeof releaseStandby, 'function', 'listening must not starve queued maintenance')
  releaseStandby()
  for (const state of [{ phase: 'active', attention: 'conversation' }, { phase: 'active', attention: 'listening', attentionChanging: true }, { phase: 'preparing', attention: 'listening' }, { phase: 'stopping', attention: 'listening' }]) {
    voice.session.update({ attentionChanging: false, ...state })
    assert.equal(voice.acquireMaintenance(), null, 'startup, wake and conversation retain priority')
  }
  voice.session.update({ phase: 'idle', attention: 'listening', attentionChanging: false })
  voice.routeSwitching = true; assert.equal(voice.acquireMaintenance(), null); voice.routeSwitching = false
  await voice.close(); assert.equal(voice.acquireMaintenance(), null)

  // This small fixture exercises the actual sandbox without recursively running this repository's checks.
  if (process.platform === 'darwin') {
    const sandbox = await world('sandbox', runChecks)
    const outside = join(root, 'private-token'); await writeFile(outside, 'fixture-secret')
    await writeFile(join(sandbox.view.candidate, 'scripts/check-home-isolation.mjs'), `import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; assert.throws(() => readFileSync(${JSON.stringify(outside)})); assert.throws(() => writeFileSync('packages/dsh-home/dsh/adapter.js', 'bad')); console.log('sandbox boundaries passed');\n`)
    const checked = await sandbox.engine.execute({ action: 'validate', id: sandbox.view.id }, owner, signal)
    if (process.env.DSH_MAINTENANCE_SANDBOX === '1') {
      assert.equal(checked.status, 'failed')
      assert.match(checked.error, /sandbox_apply: Operation not permitted/, 'macOS must reject replacing the enclosing sandbox')
    } else assert.equal(checked.status, 'validated', checked.error)
  }
  console.log('plugin maintenance passed: dirty baseline, isolated checks, protected tests, source CAS, loaded version, rollback, interrupted apply, cancellation, symlinks, same Main, call idle reservation')
} finally { await rm(root, { recursive: true, force: true }) }
