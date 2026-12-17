/** Isolated DSH Profile with a single local test bundle. No registry, install scripts or provider calls. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { createPlugins } from './index.mjs'
import { choosePlugin } from '../../desktop/plugin-install.mjs'

const name = '@dsh-plugins/local-example'
const id = 'local-example'
const runtime = realpathSync.native(process.argv[2])
const home = process.env.DSH_HOME
const stage = process.argv[3]
const manifest = {
  name, version: '1.0.0', type: 'module', engines: { dsh: '>=0.2.1-rc.3' },
  exports: { '.': './index.mjs', './package.json': './package.json' },
  dsh: { bundle: { patch: './cordis.patch.yml' }, meta: { id, name: 'Local example',
    configSchema: { fields: [{ key: 'quantity', type: 'number', min: 1, max: 9, default: 1 }, { key: 'token', type: 'secret' }] } } },
}

async function exercise(ctx) {
  const signal = AbortSignal.timeout(35000)
  const route = createPlugins({ ctx, runtime, home })
  const request = (method, payload = {}) => route('plugins/' + method, payload, signal)
  const catalog = () => request('catalog')
  const extension = async () => (await catalog()).extensions.find(row => row.name === name)
  const local = async () => (await catalog()).plugins.find(row => row.id === id)
  const path = join(process.cwd(), 'example')
  const meta = value => writeFileSync(join(path, 'package.json'), JSON.stringify(value))
  const install = response => choosePlugin({
    window: {}, signal, choose: async () => ({ filePaths: [path] }),
    confirm: async (_window, options) => { assert(options.detail.includes(path)); return { response } },
    supervisor: { request: route },
  })
  const initial = await catalog()
  assert(initial.builtins.length > 10)
  assert(initial.agentPresets.length > 0)
  assert(initial.agentPresets.some(preset => preset.isDefault && preset.rows.length > 0))
  const manageableBuiltin = initial.builtins.find(row => row.entryId === 'include:session-log-download')
  assert(manageableBuiltin && manageableBuiltin.manageable && manageableBuiltin.moduleName === '@deepseek-ai/dsh-session-log-export')
  const coreBuiltin = initial.builtins.find(row => row.entryId === 'include:agent')
  assert(coreBuiltin && !coreBuiltin.manageable && coreBuiltin.readOnlyReason === 'core-required')
  const protectedBuiltin = initial.builtins.find(row => row.entryId === 'include:plugin-manager')
  assert(protectedBuiltin && !protectedBuiltin.manageable && protectedBuiltin.readOnlyReason === 'management-required')
  await assert.rejects(request('toggle', { name: '@dsh-plugins/dsh-assistant', enabled: false }), { code: 'access-denied' })
  await assert.rejects(request('toggle', { name: 'include:dsh-assistant', enabled: false }), { code: 'access-denied' })
  await assert.rejects(request('toggle', { name: 'include:agent', enabled: false }), { code: 'access-denied' })
  await assert.rejects(request('toggle', { name: 'include:plugin-manager', enabled: false }), { code: 'access-denied' })
  await assert.rejects(request('toggle', { name: 'include:nonexistent-builtin', enabled: false }), { code: 'not-found' })
  if (stage === 'install') {
    const toggledOff = await request('toggle', { name: manageableBuiltin.entryId, enabled: false })
    assert.equal(toggledOff.name, manageableBuiltin.entryId)
    assert.equal(typeof toggledOff.restart, 'boolean')
    const toggledOn = await request('toggle', { name: manageableBuiltin.entryId, enabled: true })
    assert.equal(toggledOn.name, manageableBuiltin.entryId)
    mkdirSync(path)
    writeFileSync(join(path, 'cordis.patch.yml'), '- insert:\n    - id: local-example\n      name: "@dsh-plugins/local-example"\n')
    writeFileSync(join(path, 'index.mjs'), "export const name = 'local-example'; export function apply(ctx) { ctx.provide('localExample', { active: true }) }\n")
    meta({ ...manifest, dsh: { ...manifest.dsh, client: {} } })
    assert.deepEqual(await install(1), { compatible: false, reason: 'ui' })
    meta({ ...manifest, engines: { dsh: '>=99.0.0' } })
    assert.equal((await install(1)).reason, 'version')
    meta(manifest)
    assert.equal(await install(0), null)
    assert.equal(await extension(), undefined)
    const { digest } = await request('inspect', { path })
    meta({ ...manifest, version: '2.0.0' })
    await assert.rejects(request('install', { path, digest }), { code: 'conflict' })
    meta(manifest)
    await install(1)
    assert.equal((await extension()).enabled, true)
    await assert.rejects(install(1), { code: 'conflict' })
    await assert.rejects(request('remove', { name }), { code: 'conflict' })
  } else if (stage === 'active' || stage === 'restored') {
    assert(ctx.get('localExample').active)
    assert((await extension()).active)
    const plugin = await local()
    assert(plugin.enabled)
    if (stage === 'active') {
      const config = { plugin: id, revision: plugin.revision, config: { quantity: 4, token: 'temporary-secret' } }
      await request('config', config)
      await assert.rejects(request('config', { ...config, config: { quantity: 9 } }))
      await assert.rejects(request('config', { ...config, revision: (await local()).revision, config: { quantity: 900 } }))
      assert.equal((await local()).config.quantity, 4)
      assert(!JSON.stringify(await catalog()).includes('temporary-secret'))
    } else assert.equal(plugin.config.quantity, 4)
    await request('toggle', { name, enabled: false })
    assert.equal((await extension()).enabled, false)
    if (stage === 'active') await request('toggle', { name: '@dsh-plugins/dsh-workbench', enabled: false })
  } else if (stage === 'disabled') {
    assert.equal((await extension()).active, false)
    assert.equal((await catalog()).plugins.find(row => row.id === 'dsh-workbench').enabled, false)
    await request('toggle', { name: '@dsh-plugins/dsh-workbench', enabled: true })
    await request('toggle', { name, enabled: true })
  } else if (stage === 'remove') {
    await request('remove', { name })
    assert.equal(await extension(), undefined)
    assert.equal((await catalog()).plugins.find(row => row.id === 'dsh-workbench').active, true)
    await install(1)
  } else if (stage === 'reinstalled') {
    assert.equal((await local()).config.quantity, 4)
    assert(ctx.get('localExample').active)
    meta({ ...manifest, name: '@dsh-plugins/broken-test', dsh: { ...manifest.dsh, meta: { id: 'broken-test' } } })
    writeFileSync(join(path, 'cordis.patch.yml'), '- insert:\n    - id: broken-test\n      name: "@dsh-plugins/broken-test"\n')
    writeFileSync(join(path, 'index.mjs'), "export const name = 'broken-test'; export function apply() { throw Error('broken-local-fixture') }\n")
    await assert.rejects(install(1), { code: 'request-failed' })
    assert.equal((await catalog()).extensions.length, 1)
    assert(ctx.get('localExample').active)
    const delayed = { ...manifest, name: '@dsh-plugins/delayed-test', dsh: { ...manifest.dsh, meta: { id: 'delayed-test' } } }
    meta(delayed)
    writeFileSync(join(path, 'cordis.patch.yml'), '- insert:\n    - id: delayed-test\n      name: "@dsh-plugins/delayed-test"\n')
    writeFileSync(join(path, 'index.mjs'), "import {existsSync} from 'node:fs'; import {join} from 'node:path'; export const name = 'delayed-test'; export function apply() { if (existsSync(join(process.env.DSH_HOME, 'test-break'))) throw Error('broken-local-fixture') }\n")
    await install(1)
    writeFileSync(join(home, 'test-break'), '')
  } else if (stage === 'broken' || stage === 'recovered') {
    assert(ctx.get('localExample').active)
    const broken = (await catalog()).extensions.find(row => row.name === '@dsh-plugins/delayed-test')
    assert.equal(broken.enabled, false)
    assert(['activation-failed','startup-interrupted'].includes(broken.issue))
    assert.equal((await local()).config.quantity, 4)
    if (stage === 'recovered') await request('remove', { name: broken.name })
  } else throw Error('Invalid test phase')
}

if (stage) {
  assert.equal(home, join(process.cwd(), 'home'))
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home })
  let code = 1
  try {
    await app.ctx.loader.await()
    await exercise(app.ctx)
    writeFileSync(join(process.cwd(), 'result'), stage)
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-local-')))
  try {
    const home = join(root, 'home')
    mkdirSync(join(home, 'plugins'), { recursive: true })
    for (const phase of ['install', 'active', 'disabled', 'restored', 'remove', 'reinstalled', 'broken', 'recovered']) {
      const child = spawnSync(process.execPath, [import.meta.filename, runtime, phase], {
        cwd: root, timeout: 60000, killSignal: 'SIGKILL', stdio: ['ignore','pipe','pipe'],
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: home, DSH_PLUGINS_HOME: join(home, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
      })
      if (child.error) throw child.error
      if (phase === 'broken' && child.status !== 0 && child.stderr.toString().includes('broken-local-fixture')) continue
      if (child.status !== 0) throw Error(phase + ': ' + child.stderr.toString().slice(-2400))
      assert.equal(readFileSync(join(root, 'result'), 'utf8'), phase)
      console.log('Plugin phase passed:', phase)
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
