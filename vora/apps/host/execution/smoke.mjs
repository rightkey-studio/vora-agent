// Exercise the independently built Host across a process restart, without a desktop or real account.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from '../service.mjs'


const fixture = 'offline-only-secret'
async function verify({ request }, root, mode, ctx) {
  const get = () => request('execution/get', {})
  const initial = await get()
  const shell = initial.sections['pwsh-sandbox'] ? 'pwsh-sandbox' : 'bash-sandbox'
  const expected = {
    permission: { defaultPreset: 'read-only' },
    'agent-loop': { maxParallelToolCalls: 3 },
    'session-log-deepseek': { enabled: false },
    [shell]: { timeoutMs: 19000, maxOutputBytes: 32000 },
    subagent: { maxDepth: 2, maxActiveSubagents: 3 },
    'subagent-model-selection-settings': { enabled: true, allowedModels: [{ provider: 'vora-offline', model: 'vora-smoke' }] },
    web: { searchProvider: 'deepseek-official', fetchProvider: 'deepseek-fetch-api' },
    'web-deepseek-api': { count: 6, searchBilling: 'account', fetchBilling: 'api-key' },
    'web-search-deepseek': { maxUses: 2, baseURL: 'https://offline.invalid/example' },
  }
  const save = (ns, patch) => request('execution/save', { ns, patch, revision: initial.sections[ns].revision })
  const key = value => request('execution/credential', {
    revision: initial.sections['web-search-deepseek'].revision, key: value,
  })
  const defaults = join(root, 'defaults.json')
  if (mode === 'seed') {
    assert(initial.writable)
    assert(!initial.credential.configured)
    assert.deepEqual(await request('execution/models', { provider: 'vora-offline' }), ['vora-smoke'])
    writeFileSync(defaults, JSON.stringify(initial.sections))
    await assert.rejects(save('agent-loop', { maxParallelToolCalls: -1 }), { code: 'invalid-argument' })
    await assert.rejects(save('web-search-deepseek', { apiKeyEnv: 'FOREIGN_KEY' }), { code: 'invalid-argument' })
    await assert.rejects(save('subagent-model-selection-settings', { enabled: true }), { code: 'invalid-argument' })
    await assert.rejects(save('permission', { defaultPreset: 'unknown' }), { code: 'invalid-argument' })
    const saved = await key(fixture)
    assert(saved.credential.configured)
    assert(!JSON.stringify(saved).includes(fixture))
    for (const [ns, patch] of Object.entries(expected)) {
      const next = await save(ns, patch)
      assert.deepEqual(next.sections[ns].value, patch, ns)
      assert(next.sections[ns].revision > initial.sections[ns].revision, ns)
      await assert.rejects(save(ns, patch), { code: 'conflict' })
    }
    assert.equal(ctx.get('permissionPresets').catalog().defaultPreset, 'read-only')
    assert.equal(ctx.get('subagents').resolveMaxDepth(), 2)
  } else if (mode === 'resume') {
    assert(initial.credential.configured)
    assert(!JSON.stringify(initial).includes(fixture))
    assert.equal(ctx.get('permissionPresets').catalog().defaultPreset, 'read-only')
    assert.equal(ctx.get('subagents').resolveMaxDepth(), 2)
    assert(!(await key(null)).credential.configured)
    for (const [ns, patch] of Object.entries(expected)) {
      assert.deepEqual(initial.sections[ns].value, patch, ns)
      const reset = await save(ns, Object.fromEntries(Object.keys(patch).map(key => [key, null])))
      assert.deepEqual(reset.sections[ns].overridden, [], ns)
    }
  } else {
    assert(!initial.credential.configured)
    const original = JSON.parse(readFileSync(defaults, 'utf8'))
    for (const ns of Object.keys(expected)) assert.deepEqual(initial.sections[ns].value, original[ns].value, ns)
  }
}
const runtime = realpathSync(process.argv[2])
const mode = process.argv[3]
if (mode) {
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const service = await createService({ ctx: app.ctx, home, runtime, testMode: true })
    await app.ctx.agentDefaultModel.saveSelection({ provider: 'vora-offline', model: 'vora-smoke' })
    assert.equal(app.ctx.agentDefaultModel.currentSelection().provider, 'vora-offline')
    try { await verify(service, root, mode, app.ctx) } finally { await service.close() }
    writeFileSync(join(root, mode + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-execution-')))
  try {
    mkdirSync(join(root, 'home'))
    mkdirSync(join(root, 'plugins'))
    writeFileSync(join(root, 'plugins/config.json'), JSON.stringify({
      'dsh-news': { collectEnabled: false, modelCallsEnabled: false },
    }))
    for (const stage of ['seed', 'resume', 'verify']) {
      const args = [process.execPath, import.meta.filename, runtime, stage]
      const proc = spawnSync(args[0], args.slice(1), {
        cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
        env: { PATH: process.env.PATH, SHELL: process.platform === 'darwin' ? '/bin/bash' : undefined, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
          TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: join(root, 'home'), DSH_PLUGINS_HOME: join(root, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
      })
      if (proc.error) throw proc.error
      assert.equal(proc.status, 0)
      assert.equal(readFileSync(join(root, stage + '.ok'), 'utf8'), 'ok')
      console.log('service ' + stage + ' passed')
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
