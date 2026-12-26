import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createAppCapabilities } from './app-capabilities.mjs'
import { hub } from './hub.mjs'
import { ProductCapabilities } from '../../packages/partners/core/engine/products.js'

test('an App gives the partners its tools until it takes them back', () => {
  const products = new ProductCapabilities()
  const withdraw = createAppCapabilities({ products }).provideCapabilities('hx-应用', {
    tools: [{ name: 'hx_ping', description: 'Ping', parameters: { type: 'object', properties: {} }, execute: async () => ({ pong: true }) }],
  })
  assert.deepEqual(products.tools().map(row => row.tool.name), ['hx_ping'])
  withdraw()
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
