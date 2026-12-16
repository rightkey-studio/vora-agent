// The probe is injected after startup. No test route or model belongs to the shipped Profile.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const plugins = ['assistant', 'call', 'content', 'hub', 'news', 'theme', 'vora', 'workbench'].map(id => '@dsh-plugins/dsh-' + id)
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

async function installProbe(ctx, runtime, text) {
  const anchor = join(runtime, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
  const { LlmAdapter } = await import(pathToFileURL(createRequire(anchor).resolve('@deepseek-ai/dsh-llm')))
  class OfflineAdapter extends LlmAdapter {
    async resolveModel(provider, model) { return { provider, id: model, name: model, context: { contextWindow: 200000 } } }
    async *stream() {
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 2 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
  await ctx.plugin({
    name: 'vora-host-probe', inject: ['connection', 'webServer', 'llm'],
    apply(scope) {
      scope.llm.registerAdapter([fixture.provider], new OfflineAdapter())
      scope.effect(() => scope.webServer.register({
        name: 'probe-admission', kind: 'exact', path: '/',
        handler(req, res) {
          if (scope.connection.authorizeIndex(req, res)) { res.writeHead(204); res.end() }
        },
      }), 'admit smoke owner')
    },
  })
}

async function endpoints(ctx, runtime, mode) {
  const origin = ctx.webServer.getOrigin()
  assert.match(origin, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/u)
  const get = path => fetch(origin + path, { signal: AbortSignal.timeout(5000) })
  for (const path of ['/', '/index.html', '/assets/index.js', '/plugins/', '/plugins/renderer/client.browser.js', '/dsh-call/status']) {
    const response = await get(path)
    assert.equal(response.status, 404, path)
    await response.body?.cancel()
  }
  const hub = await get('/dsh-plugins/hub')
  assert.equal(hub.status, 200)
  const { plugins: inventory } = await hub.json()
  assert.deepEqual(inventory.map(row => row.package).sort(), plugins.filter(name => !name.endsWith('-hub')))
  const unavailable = inventory.filter(row => !row.enabled || row.contextError)
  assert.deepEqual(unavailable.map(({ id, enabled, contextError }) => ({ id, enabled, contextError })), [])
  const theme = await get('/dsh-theme/state')
  assert.equal(theme.status, 200)
  assert((await theme.json()).appearance)
  const post = (channel, method, payload, cookie) => fetch(origin + '/' + channel + '/' + method, {
    method: 'POST', headers: { origin, ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload }),
    signal: AbortSignal.timeout(12000),
  })
  const denied = await post('dsh-assistant', 'partners/list', {})
  assert([401, 403].includes(denied.status), 'unauthenticated RPC: ' + denied.status)
  await denied.body?.cancel()
  await installProbe(ctx, runtime, 'vora-host-' + mode)
  const admission = await fetch(ctx.connection.authenticatedUrl(origin + '/'), { redirect: 'manual' })
  assert.equal(admission.status, 303)
  const cookie = admission.headers.get('set-cookie')?.split(';')[0]
  assert(cookie, 'missing owner cookie')
  const checked = []
  async function call(channel, method, payload = {}) {
    const label = channel + '/' + method
    const response = await post(channel, method, payload, cookie)
    assert.equal(response.status, 200, label)
    const { result } = await response.json()
    assert.equal(result?.ok, true, label + ' ' + result?.error?.code)
    checked.push(label)
    return result.value
  }
  return { call, checked }
}

async function exercise(ctx, mode, root, call) {
  const { registry, conductor, dsh } = ctx.get('assistantPartners')
  assert(dsh && registry.getDefault())
  assert(ctx.get('assistantVoice').identity().name)
  assert(ctx.get('assistantMain').modelRoute().model)
  assert(ctx.get('pluginSettings').read('assistant').revision)
  assert.equal(ctx.get('directoryPicker').capability().kind, 'native')
  assert(!ctx.get('callMaintenance'))
  assert(!ctx.get('webApp'))
  assert(!ctx.get('clientModules'))
  assert(ctx.get('settings').describe().length > 0)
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

  await call('dsh-content', 'social/status')
  await call('dsh-news', 'changes/version')
  const shell = await call('dsh-organizer', 'shell/get')
  if (previous) assert(shell.spaces.some(space => space.key === 'MIG'))
  else {
    const { space } = await call('dsh-organizer', 'spaces/create', { key: 'MIG', name: '迁移测试' })
    const { item } = ctx.get('workbenchCapture').submit({ spaceId: space.id, contentBlocks: [{ type: 'text', text: '检查离线恢复' }] })
    assert.equal(item.spaceId, space.id)
  }
  const account = await call('dsh-vora', 'session/get')
  assert.equal(account.status, 'signed-out')
  assert.equal(account.provider, 'mock')
  await call('dsh-assistant', 'partners/list')
  await call('dsh-assistant', 'tasks/list')
  await call('dsh-assistant', 'tasks/draft')
  const { promise, resolve } = Promise.withResolvers()
  const stop = conductor.subscribe(partner.id, event => { if (event.type === 'turn-end') resolve(event) })
  const timer = setTimeout(() => resolve({ outcome: 'timeout' }), 30000)
  try {
    await call('dsh-assistant', 'partners/send', { chatId: partner.id, clientId: randomUUID(), text: 'test-' + mode })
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
  const chat = await call('dsh-assistant', 'partners/chat', { chatId: partner.id })
  const turns = previous ? ['seed', 'resume'] : ['seed']
  assert.deepEqual(chat.messages.map(message => message.role), turns.flatMap(() => ['user', 'assistant']))
  for (const [index, turn] of turns.entries()) {
    assert(JSON.stringify(chat.messages[index * 2]).includes('test-' + turn))
    assert(JSON.stringify(chat.messages[index * 2 + 1]).includes('vora-host-' + turn))
  }
  return { replies: turns.length, engine: identity().engine, events: agent.session.snapshotEvents().length }
}

/** Test a running production Host with a temporary owner session and model adapter. */
export async function verifyHost(ctx, runtime, mode, root) {
  await ctx.loader.await()
  for (const entry of ctx.loader.entries()) checkModule(entry.options.name ?? '')
  const { entries } = await ctx.get('pluginInventory').list()
  const inactive = entries.filter(entry => entry.enabled && entry.fiberPhase !== 'active')
  assert.deepEqual(inactive.map(entry => [entry.moduleName, entry.fiberPhase]), [])
  for (const name of plugins) {
    assert.equal(entries.filter(entry => entry.moduleName === name && entry.enabled).length, 1, name)
  }
  const { call, checked } = await endpoints(ctx, runtime, mode)
  const presets = await checkPresets(ctx, root)
  const conversation = await exercise(ctx, mode, root, call)
  return { active: plugins.length, presets, rpc: checked, ...conversation }
}
