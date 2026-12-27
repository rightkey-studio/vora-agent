// The probe is injected after startup. No test route or model belongs to the shipped Profile.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createAccount } from '../../packages/account/index.mjs'
import { readAssistantRules } from '../../packages/partners/context.js'
import { createPartnerRpc } from '../../packages/partners/index.mjs'
import { createPartnersHost } from '../../packages/runtime-adapter/partners-host.mjs'
import { preinstalled } from '../profile/generate.mjs'

const expectedModel = { provider: 'deepseek-official', model: 'deepseek-flash' }
const fixture = { engine: 'dsh', preset: 'standard', provider: 'hx-stub', model: 'hx-stub-model' }

/** Reject official UI packages in both loader entries and resolved module paths. */
export function checkModule(path) {
  for (const part of path.replaceAll('\\', '/').split('/')) {
    if (part === 'dsh-client-connection' || part === 'dsh-client-file-upload') continue
    assert.doesNotMatch(part, /^dsh-(?:client-|web-app$|web-frontend|host-frontend-static|host-directory-picker-(?:auto|browse)|host-module-loader|cordis-client-runner)/u, path)
  }
}

/** A preset can shadow an inherited name. Compare active definitions as well as visible names. */
export function checkTools(tools, inherited) {
  const seen = new Set()
  for (const tool of tools) {
    assert(!seen.has(tool.name), 'duplicate tool: ' + tool.name)
    seen.add(tool.name)
    const global = inherited.get(tool.name)
    assert(!global || global === tool, 'duplicate inherited tool: ' + tool.name)
  }
  return seen
}

async function checkPresets(ctx, root) {
  assert.equal(ctx.agentPresets.defaultId, 'standard')
  const roster = await ctx.agentPresets.list()
  const inherited = new Map(ctx.tools.definitions().map(tool => [tool.name, tool]))
  const summary = {}
  for (const id of ['standard', 'minimal', 'cordis', 'ptc']) {
    const rows = roster.filter(row => row.id === id)
    assert.equal(rows.length, 1, id)
    assert.equal(rows[0].broken, undefined, rows[0].broken)
    const selection = ctx.agentDefaultModel.currentSelection()
    const handle = await ctx.agents.create({
      sessionId: randomUUID(), meta: { cwd: join(root, 'workspace'), agentPreset: id },
      agentOptions: selection,
      setup: async scope => { await ctx.agentPresets.mount(scope, id) },
    })
    try {
      const { agent } = handle
      assert.deepEqual(agent.model.current(), expectedModel, id)
      const permission = ctx.permissionPresets.current(agent.session)
      assert.equal(permission, 'workspace-write', id)
      const policy = ctx.permissionPresets.resolve(permission)
      assert.equal(policy.approval, 'ask', id)
      assert.equal(policy.sandbox, 'workspace-write', id)
      const tools = checkTools(ctx.tools.definitions(agent), inherited)
      const shell = process.platform === 'win32' ? 'pwsh' : 'bash'
      assert(tools.has(shell) && tools.has('read_image'), id + ': ' + [...tools].join(','))
      assert.equal(tools.has('read'), id !== 'minimal', id)
      assert.equal(tools.has('cordis_inspect_list'), id === 'cordis', id)
      const prompt = await ctx.systemPrompt.assemble({ scope: agent })
      const names = checkTools(prompt.tools, new Map())
      if (id === 'ptc') assert.deepEqual([...names], ['run_code'])
      else assert(names.has(shell) && !names.has('run_code'), id)
      summary[id] = { permission, tools: tools.size, exposed: names.size, model: selection.model }
    } finally {
      await handle.dispose()
    }
  }
  return summary
}

/** @returns {Promise<object[]>} Every request the model received, in order. */
async function installProbe(ctx, runtime, text) {
  const anchor = join(runtime, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
  const { LlmAdapter } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm')))
  const requests = []
  class OfflineAdapter extends LlmAdapter {
    async resolveModel(provider, model) { return { provider, id: model, name: model, context: { contextWindow: 200000 } } }
    async *stream(options) {
      requests.push(options.messages)
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  await ctx.plugin({
    name: 'vora-host-probe', inject: ['llm'],
    apply(scope) {
      scope.llm.registerAdapter([fixture.provider], new OfflineAdapter())
    },
  })
  return requests
}

/** The rules in Settings are what the model reads: every partner gets its own, Vora hers as well, a rewrite from the next message. */
async function checkRules({ registry, conductor }, requests, partner) {
  const vora = registry.getDefault()
  registry.db.run('UPDATE sessions SET route_json = ? WHERE id = ?', JSON.stringify(fixture), vora.canonicalSessionId)
  const rules = readAssistantRules()
  async function reads({ id }) {
    const { promise, resolve, reject } = Promise.withResolvers()
    const stop = conductor.subscribe(id, event => { if (event.type === 'turn-end') resolve(event) })
    const timer = setTimeout(() => reject(Error('no reply from ' + id)), 30000)
    const from = requests.length
    try {
      await conductor.send(id, { text: 'rules' })
      assert.equal((await promise).outcome, 'completed')
    } finally {
      clearTimeout(timer)
      stop()
    }
    const text = requests.slice(from).flat().filter(message => message.role === 'system').flatMap(message => message.content)
      .map(part => part.text ?? part).join('\n')
    return { text, keys: rules.filter(rule => text.includes(rule.text)).map(rule => rule.key) }
  }
  assert.deepEqual((await reads(vora)).keys, ['partnerPersona', 'partnerMemory', 'taskBoard', 'agentRules', 'recordDestination'])
  assert.deepEqual((await reads(partner)).keys, ['partnerPersona', 'partnerMemory', 'taskBoard'])
  const file = join(process.env.DSH_PLUGINS_HOME, 'config.json')
  const saved = readFileSync(file, 'utf8')
  const config = JSON.parse(saved)
  writeFileSync(file, JSON.stringify({ ...config, assistant: { ...config.assistant, partnerPersona: 'vora-host-rewritten' } }))
  const rewritten = await reads(partner)
  assert(rewritten.text.includes('vora-host-rewritten'))
  assert.deepEqual(rewritten.keys, ['partnerMemory', 'taskBoard'])
  writeFileSync(file, saved)
}

async function endpoints(ctx) {
  const origin = ctx.webServer.getOrigin()
  assert.match(origin, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/u)
  const get = path => fetch(origin + path, { signal: AbortSignal.timeout(5000) })
  for (const path of ['/', '/index.html', '/assets/index.js', '/plugins/', '/plugins/renderer/client.browser.js', '/dsh-call/status', '/dsh-plugins/hub', '/dsh-theme/state']) {
    const response = await get(path)
    assert.equal(response.status, 404, path)
    await response.body?.cancel()
  }
}

async function exercise(ctx, mode, root, requests) {
  const partners = createPartnersHost({ ctx })
  const call = createPartnerRpc(partners)
  const { registry, conductor, dsh } = partners
  assert(dsh && registry.getDefault())
  // A route that names no model takes the engine's own.
  const route = conductor.nextRoute(registry.session(registry.getDefault().canonicalSessionId))
  assert(route.model ?? conductor.engine(route.engine).defaultModel().model)
  assert.equal(ctx.get('directoryPicker').capability().kind, 'native')
  assert(!ctx.get('callMaintenance'))
  assert(!ctx.get('webApp'))
  assert(!ctx.get('clientModules'))
  assert(ctx.get('settings').describe().length > 0)
  // Nothing sends a conversation to the engine's vendor beyond the model request itself.
  const { entries } = await ctx.get('pluginInventory').list()
  for (const name of ['session-log-deepseek', 'session-telemetry-otel']) {
    assert.equal(entries.find(entry => entry.moduleName === '@deepseek-ai/dsh-' + name).enabled, false, name)
  }
  const bytes = Buffer.from('Vora offline attachment')
  const fileRef = await ctx.attachments.saveFile({ name: 'offline.txt', data: bytes })
  assert.deepEqual(readFileSync(ctx.attachments.fileHostPath(fileRef)), bytes)
  assert(Array.isArray(ctx.get('workspaceRegistry').list()))
  assert.equal(typeof ctx.get('sessionController').workspaceDesktop().available, 'boolean')
  const file = join(root, 'identity.json')
  const previous = mode === 'resume' ? JSON.parse(readFileSync(file, 'utf8')) : null
  const partner = previous ? registry.get(previous.id) : registry.create({ name: 'Vora test', soul: '仅回复固定内容' })
  const session = () => registry.session(partner.canonicalSessionId)
  const identity = () => ({ id: partner.id, canonical: partner.canonicalSessionId, engine: session().engineSessionId })
  if (previous) assert.deepEqual(identity(), previous)
  else registry.db.run('UPDATE sessions SET route_json = ? WHERE id = ?', JSON.stringify(fixture), partner.canonicalSessionId)

  const account = await createAccount({ pluginsRoot: process.env.DSH_PLUGINS_HOME }).dispatch('session/get', {})
  assert.equal(account.value.status, 'signed-out')
  assert.equal(account.value.provider, 'mock')
  await call('partners/list', {})
  await call('tasks/list', {})
  await call('tasks/draft', {})
  const { promise, resolve } = Promise.withResolvers()
  const stop = conductor.subscribe(partner.id, event => { if (event.type === 'turn-end') resolve(event) })
  const timer = setTimeout(() => resolve({ outcome: 'timeout' }), 30000)
  try {
    await call('partners/send', { chatId: partner.id, clientId: randomUUID(), text: 'test-' + mode })
    assert.equal((await promise).outcome, 'completed')
  } finally {
    clearTimeout(timer)
    stop()
  }
  const agent = ctx.agents.get(identity().engine)
  await agent.whenIdle()
  await ctx.sessions.flush(agent.session)
  assert(identity().engine)
  if (previous) assert.deepEqual(identity(), previous)
  else writeFileSync(file, JSON.stringify(identity()), { flag: 'wx' })
  const chat = await call('partners/chat', { chatId: partner.id })
  const turns = previous ? ['seed', 'resume'] : ['seed']
  assert.deepEqual(chat.messages.map(message => message.role), turns.flatMap(() => ['user', 'assistant']))
  for (const [index, turn] of turns.entries()) {
    assert(JSON.stringify(chat.messages[index * 2]).includes('test-' + turn))
    assert(JSON.stringify(chat.messages[index * 2 + 1]).includes('vora-host-' + turn))
  }
  // Last, on the second run: the transcript above is what the two runs compare.
  if (previous) await checkRules(partners, requests, partner)
  return { replies: turns.length, engine: identity().engine, events: agent.session.snapshotEvents().length }
}

/** Test a running production Host with a temporary model adapter. */
export async function verifyHost(ctx, runtime, mode, root) {
  await ctx.loader.await()
  for (const entry of ctx.loader.entries()) checkModule(entry.options.name ?? '')
  const { entries } = await ctx.get('pluginInventory').list()
  const inactive = entries.filter(entry => entry.enabled && entry.fiberPhase !== 'active')
  assert.deepEqual(inactive.map(entry => [entry.moduleName, entry.fiberPhase]), [])
  for (const name of preinstalled) {
    assert.equal(entries.filter(entry => entry.moduleName === name && entry.enabled).length, 1, name)
  }
  await endpoints(ctx)
  const requests = await installProbe(ctx, runtime, 'vora-host-' + mode)
  const presets = await checkPresets(ctx, root)
  const conversation = await exercise(ctx, mode, root, requests)
  return { active: entries.length, presets, ...conversation }
}
