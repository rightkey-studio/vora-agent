import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createAppCapabilities } from './app-capabilities.mjs'
import { hub } from './hub.mjs'
import { PartnerConductor } from '../../packages/partners/core/engine/conductor.js'
import { ProductCapabilities } from '../../packages/partners/core/engine/products.js'

function fakeEngine(id, { reply, auxiliaryDefault, defaultModel }) {
  const calls = []
  return {
    id,
    calls,
    auxiliaryDefault,
    ...(defaultModel ? { defaultModel } : {}),
    capabilities: { steer: true, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: true, plan: false },
    async start() { throw new Error('start should not be called for single-shot completion') },
    async resume() { throw new Error('resume should not be called for single-shot completion') },
    async catalog() { return { sources: [], fallback: null, failures: [] } },
    async describeModel() { return { efforts: [] } },
    async workModes() { return [] },
    async permissionModes() { return ['ask'] },
    async sharedSkills() { return [] },
    async completeText(request) {
      calls.push(request)
      return reply
    },
  }
}

function fakeRegistry(route) {
  const session = { id: 'session-1', partnerId: 'vora', route, pendingSwitch: null }
  return {
    getDefault: () => ({ id: 'vora', canonicalSessionId: 'session-1', status: 'paused' }),
    session: () => session,
    capabilities: () => ({}),
    holdWaitingQueues: () => [],
    setRoute(next) { session.route = next },
  }
}

test('createAppCapabilities bridges tools/skills and single-shot model calls identically on DSH and Codex', async () => {
  const products = new ProductCapabilities()
  const registry = fakeRegistry({ engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-chat' })
  const dsh = fakeEngine('dsh', {
    reply: '{"motto":"DSH motto"}',
    auxiliaryDefault: { provider: 'deepseek-official', model: 'deepseek-v4-flash' },
    defaultModel: () => ({ provider: 'vora-offline', model: 'vora-smoke' }),
  })
  const codex = fakeEngine('codex', {
    reply: '{"motto":"Codex motto"}',
    auxiliaryDefault: { provider: 'codex', model: 'gpt-5.4-mini' },
  })
  const conductor = new PartnerConductor({
    registry,
    engines: [dsh, codex],
    defaultRoute: { engine: 'dsh', preset: 'standard' },
    rules: () => '',
    products,
  })
  const capabilities = createAppCapabilities({ products, conductor })

  // Tool registration + withdrawal
  const dispose = capabilities.provideCapabilities('工作台', {
    tools: [{
      name: 'organizer_ping',
      description: 'Ping workbench',
      parameters: { type: 'object', properties: {} },
      execute: async () => ({ pong: true }),
    }],
  })
  assert.deepEqual(products.tools().map(t => t.tool.name), ['organizer_ping'])

  // DSH explicit route
  assert.deepEqual(capabilities.resolveMainModel(), {
    engine: 'dsh', provider: 'deepseek-official', model: 'deepseek-chat',
  })
  const dshRes = await capabilities.completeMainText({
    system: 'sys', prompt: 'hi', maxTokens: 200, temperature: 0.4, signal: new AbortController().signal,
  })
  assert.deepEqual(dshRes, { text: '{"motto":"DSH motto"}', model: 'deepseek-official/deepseek-chat' })
  assert.equal(dsh.calls.length, 1)
  assert.equal(dsh.calls[0].temperature, 0.4)

  // Switch Vora to Codex (no explicit model -> falls back to codex auxiliaryDefault)
  registry.setRoute({ engine: 'codex' })
  assert.deepEqual(capabilities.resolveMainModel(), {
    engine: 'codex', provider: 'codex', model: 'gpt-5.4-mini',
  })
  const codexRes = await capabilities.completeMainText({
    system: 'sys', prompt: 'hi', maxTokens: 200, signal: new AbortController().signal,
  })
  assert.deepEqual(codexRes, { text: '{"motto":"Codex motto"}', model: 'codex/gpt-5.4-mini' })
  assert.equal(codex.calls.length, 1)

  // DSH default route without explicit model uses engine.defaultModel()
  registry.setRoute({ engine: 'dsh', preset: 'standard' })
  assert.deepEqual(capabilities.resolveMainModel(), {
    engine: 'dsh', provider: 'vora-offline', model: 'vora-smoke',
  })

  dispose()
  assert.deepEqual(products.tools(), [])
})

test('hub() uses in-process voraHub service without loopback HTTP or ctx.connection', async () => {
  const calls = []
  const ctx = {
    get(name) {
      if (name !== 'voraHub') return null
      return {
        async list() { calls.push('list'); return { plugins: [{ id: 'assistant' }] } },
        async saveConfig(body) {
          calls.push(['save', body])
          if (body.revision === 'bad') throw new Error('revision mismatch')
          return { ok: true, plugins: [{ id: 'assistant' }] }
        },
      }
    },
  }
  const signal = new AbortController().signal
  assert.deepEqual(await hub(ctx, signal), { plugins: [{ id: 'assistant' }] })
  assert.deepEqual(await hub(ctx, signal, { action: 'save-config', plugin: 'assistant', revision: 'ok', config: {} }), { ok: true, plugins: [{ id: 'assistant' }] })
  await assert.rejects(hub(ctx, signal, { action: 'save-config', plugin: 'assistant', revision: 'bad', config: {} }), { code: 'conflict' })
  assert.equal(calls.length, 3)
})

test('hub() shows shipped rules and installed plugins, hides secrets and rejects settings outside their declared range', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-hub-'))
  const previous = process.env.DSH_PLUGINS_HOME
  process.env.DSH_PLUGINS_HOME = join(root, 'plugins')
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_PLUGINS_HOME
    else process.env.DSH_PLUGINS_HOME = previous
    rmSync(root, { recursive: true, force: true })
  })
  const name = '@dsh-plugins/sample'
  const pkg = join(root, 'profile', 'node_modules', name)
  mkdirSync(pkg, { recursive: true })
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name, exports: { './package.json': './package.json' },
    dsh: { meta: { id: 'sample', configSchema: { fields: [{ key: 'quantity', type: 'number', min: 1, max: 9, default: 1 }, { key: 'token', type: 'secret' }] } } } }))
  const services = {
    profileContext: { dir: join(root, 'profile') },
    pluginInventory: { list: async () => ({ entries: [{ moduleName: name, enabled: true, fiberPhase: 'active' }] }) },
  }
  const ctx = { get: key => services[key] }
  const { signal } = new AbortController()
  const assistant = async () => (await hub(ctx, signal)).plugins.find(row => row.id === 'assistant')
  const shipped = (await assistant()).config.agentRules
  assert(shipped.trim(), 'the rule field shows the shipped text')
  await hub(ctx, signal, { plugin: 'assistant', revision: (await assistant()).revision, config: { agentRules: 'mine' } })
  assert.equal((await assistant()).config.agentRules, 'mine')
  await hub(ctx, signal, { plugin: 'assistant', revision: (await assistant()).revision, config: { agentRules: '' } })
  assert.equal((await assistant()).config.agentRules, shipped, 'an emptied rule returns to the shipped text')
  const sample = async () => (await hub(ctx, signal)).plugins.find(row => row.id === 'sample')
  const { revision, config } = await sample()
  assert.equal(config.quantity, 1)
  await assert.rejects(hub(ctx, signal, { plugin: 'sample', revision, config: { quantity: 900 } }), { code: 'conflict' })
  assert.equal((await sample()).config.quantity, 1)
  await hub(ctx, signal, { plugin: 'sample', revision, config: { quantity: 4, token: 'temporary-secret' } })
  const saved = await sample()
  assert.equal(saved.config.quantity, 4)
  assert.equal(saved.hasSecrets.token, true)
  assert(!JSON.stringify(saved).includes('temporary-secret'), 'a stored secret never leaves the Host')
})
