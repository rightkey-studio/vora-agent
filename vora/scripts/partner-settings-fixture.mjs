import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import { join } from 'node:path'

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64').toString('base64')
export const PNG_2 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYPj/HwADAgH/eL9GtQAAAABJRU5ErkJggg==', 'base64').toString('base64')

export const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
export async function until(predicate, label, ms = 5000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
    await settle(10)
  }
}

// An engine whose turns the checks drive by hand, offering two models of one
// source, two work modes and one shared skill. Every handle remembers its spec,
// so a check can read the route and skills the conductor hands it.
export function scriptedEngine() {
  const handles = []
  const engine = {
    id: 'hx-scripted',
    capabilities: { steer: false, imageInput: true, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: false },
    handles,
    async start(spec) {
      const handle = {
        id: randomUUID(), running: false, sent: [], primed: [], interrupts: 0, refreshes: 0, spec,
        prime(context) { handle.primed.push(context) },
        stageImages: async images => images,
        stageFiles: async files => files,
        send(input) {
          handle.sent.push(input)
          handle.running = true
          spec.onEvent({ type: 'status', running: true })
        },
        steer() {},
        finish(outcome = 'completed') {
          handle.running = false
          spec.onEvent({ type: 'turn-end', outcome })
          spec.onEvent({ type: 'status', running: false })
        },
        interrupt() {
          handle.interrupts += 1
          handle.finish('interrupted')
        },
        respond() {},
        refresh() { handle.refreshes += 1 },
        nativeTools: async () => [{ name: 'hx_native_tool', description: '引擎自带的桩工具。' }],
        whenIdle: async () => {},
        close: async () => {},
      }
      handles.push(handle)
      return handle
    },
    async resume() { throw Object.assign(Error('no native session'), { code: 'native-missing' }) },
    catalog: async () => ({
      sources: [{ id: 'hx-source', name: '桩来源', models: [{ id: 'hx-model-a', name: '桩模型甲' }, { id: 'hx-model-b', name: '桩模型乙' }] }],
      fallback: { provider: 'hx-source', model: 'hx-model-a' }, failures: [],
    }),
    describeModel: async route => (route.model === 'hx-model-b' ? { efforts: [{ id: 'low', name: '低' }, { id: 'high', name: '高' }], defaultEffort: 'low' } : { efforts: [] }),
    workModes: async () => [{ id: 'standard', name: '标准' }, { id: 'hx-mode', name: '桩方式', description: '测试用的工作方式' }],
    permissionModes: async () => ['ask', 'full'],
    sharedSkills: async () => [{ name: 'hx-shared-skill', description: '共享的测试技能', userInvocable: true }],
    auxiliaryDefault: { provider: 'hx-source', model: 'hx-model-a' },
    // One-shot replies: every request is kept, and `reply` (replaceable) answers it.
    completions: [],
    reply: async () => '把这个改动的测试也补上',
    async completeText(request) {
      engine.completions.push(request)
      return engine.reply(request)
    },
  }
  return engine
}

// Connectors as the host hands them over, without a service behind them: `rows` is what is connected, each with one tool.
export function scriptedConnectors() {
  const listeners = new Set()
  const connectors = {
    rows: [
      { id: 'vora', name: 'Vora', kind: 'remote', builtin: true, status: 'signed-out', count: 0 },
      { id: 'hx-notion', name: 'hx-连接器', kind: 'remote', builtin: false, status: 'on', count: 1 },
    ],
    list: () => connectors.rows,
    tools: (disabled = []) => connectors.rows.filter(row => row.count && !disabled.includes(row.id)).map(row => ({ id: row.id, owner: row.name, trusted: row.builtin,
      tool: { name: row.id.replace('-', '_') + '__search', title: 'search', description: '桩工具', parameters: { type: 'object' }, output: { type: 'object' }, mcp: true, readOnly: true, execute: async () => ({ content: [] }) } })),
    onChange: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    set: rows => { connectors.rows = rows; for (const listener of listeners) listener() },
  }
  return connectors
}

// The partner runtime on a scripted engine, with the settings and the RPC the browser uses.
export async function settingsRuntime(root) {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { PartnerFeed } = await import('../packages/partners/core/engine/feed.js')
  const { PartnerSettings } = await import('../packages/partners/core/engine/settings.js')
  const { ModelPicks } = await import('../packages/partners/core/engine/model-picks.js')
  const { DefaultModelChoice } = await import('../packages/partners/core/engine/default-model.js')
  const { LastChoice } = await import('../packages/partners/core/engine/last-choice.js')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const registry = new PartnerRegistry(root)
  const engine = scriptedEngine()
  const connectors = scriptedConnectors()
  // The folders the host registered.
  const projectRoot = join(root, '..', 'projects')
  const registered = [{ id: 'w-a', name: 'hx-项目甲', path: join(projectRoot, 'a') }, { id: 'w-b', name: 'hx-项目乙', path: join(projectRoot, 'b') }]
  for (const project of registered) fs.mkdirSync(project.path, { recursive: true })
  fs.writeFileSync(join(registered[0].path, 'README.md'), 'hx 项目甲的说明\n')
  const conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: engine.id, preset: 'standard' }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: () => {},
    projects: { list: () => registered }, connectors,
  })
  const feed = new PartnerFeed(conductor, { holdMs: 40 })
  const settings = new PartnerSettings({ registry, conductor, picks: new ModelPicks(join(registry.root, 'model-picks.json')), defaultChoice: new DefaultModelChoice(join(registry.root, 'default-model.json')), lastChoice: new LastChoice(join(registry.root, 'last-choice.json')) })
  // A stand-in for the runtime's engines (check-partner-codex-switch covers the real one): `codex` is the card's status, set by the check.
  const CODEX_PROGRAM = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'
  const signedIn = { type: 'chatgpt', email: 'hx@example.invalid', plan: 'plus' }
  const engines = {
    codex: { state: 'connected', program: { path: CODEX_PROGRAM, app: 'ChatGPT', loginCommand: `${CODEX_PROGRAM} login` }, account: signedIn, ownConfig: false, partners: ['hx-test-界面'] },
    opened: 0,
    async status() { return { dsh: { state: 'connected', sources: 1, models: 2, partners: [] }, codex: engines.codex } },
    async disconnectCodex() { engines.codex = { ...engines.codex, state: 'disconnected', account: null }; return engines.status() },
    async restoreCodex() { engines.codex = { ...engines.codex, state: 'connected', account: signedIn }; return engines.status() },
    openCodexApp() { engines.opened += 1; return {} },
    async setCodexOwnConfig(enabled) { engines.codex = { ...engines.codex, ownConfig: enabled }; return engines.status() },
  }
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, engines })
  return {
    registry, conductor, feed, settings, engine, engines, connectors, registered, rpc,
    async close() {
      feed.close()
      await conductor.close()
      registry.close()
    },
  }
}
