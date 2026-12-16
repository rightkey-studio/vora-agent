// Exercise the independently built Host across a process restart, without a desktop or real account.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createService } from '../apps/host/service.mjs'


const fixture = 'sample-test-only'
async function verify({ request }, root, mode, ctx) {
  const call = (method, payload = {}) => request('preferences/' + method, payload)
  const initial = await call('models')
  assert(initial.entries.some(item => item.name === 'deepseek-official'))
  assert.equal(initial.configured, mode === 'resume')
  assert.equal(ctx.agentPresets.defaultId, mode === 'resume' ? 'ptc' : 'standard')
  assert.equal(ctx.assistantPartners.conductor.defaultRoute.preset, ctx.agentPresets.defaultId)
  const name = 'sample-vora'
  if (mode === 'seed') {
    assert((await call('changes')).length)
    assert((await call('plugins')).plugins.some(item => item.id === 'assistant'))
    assert((await call('context/preview')).ok)
    assert((await call('preset/read', { id: 'ptc' })).content)
    await call('preset/default', { id: 'ptc' })
    const saved = await call('key', { key: fixture })
    assert(saved.configured && !JSON.stringify(saved).includes(fixture))
    const added = await call('provider/add', { name, revision: initial.revision, url: 'https://example.invalid/v1',
      api: 'openai-completions', key: fixture, models: ['example-model'] })
    assert(added.entries.find(item => item.name === name)?.configured)
    assert(!JSON.stringify(added).includes(fixture))
    await assert.rejects(call('provider/remove', { name, revision: initial.revision }), { code: 'conflict' })
    await call('model/select', { provider: name, model: 'example-model' })
    await assert.rejects(call('provider/remove', { name, revision: added.revision }), { code: 'access-denied' })
  } else if (mode === 'resume') {
    assert.equal(initial.current.provider, name)
    await call('model/select', { provider: 'deepseek-official', model: 'deepseek-flash' })
    await call('provider/remove', { name, revision: initial.revision })
    await call('key', { key: null })
    await call('preset/default', { id: 'standard' })
  } else {
    assert(!initial.entries.some(item => item.name === name))
    assert.equal(initial.current.provider, 'deepseek-official')
  }
}
const runtime = realpathSync(process.argv[2])
const mode = process.argv[3]
if (mode) {
  const localFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = new URL(input.url ?? input)
    if (url.origin === 'https://api.deepseek.com' && url.pathname === '/models') return Promise.resolve(Response.json({ data: [] }))
    assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    return localFetch(input, init)
  }
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const service = await createService({ ctx: app.ctx, home, runtime, testMode: false })
    try { await verify(service, root, mode, app.ctx) } finally { await service.close() }
    writeFileSync(join(root, mode + '.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
} else {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-preferences-')))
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
