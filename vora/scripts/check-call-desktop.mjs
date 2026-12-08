import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, realpath, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { startFixture, repository } from './desktop/fixture.mjs'
const root = resolve(repository, 'output/companion-isolation/desktop-host')
await mkdir(root, { recursive: true })
const home = await mkdtemp(join(root, 'test-'))
const plugins = ['@dsh-plugins/dsh-hub', '@dsh-plugins/dsh-assistant', '@dsh-plugins/dsh-call']
const application = await startFixture(process.argv[2], home, 19392, { plugins })
try {
 const entries = (await application.ctx.pluginInventory.list()).entries
 for (const name of plugins) assert.ok(entries.some(row => row.moduleName === name && row.fiberPhase === 'active'), name)
 for (const name of plugins) assert.equal(await realpath(join(application.profile, 'node_modules', name)), join(repository, 'packages', name.split('/')[1]))
 const origin = 'http://127.0.0.1:19392'
 const admission = await fetch(application.ctx.connection.authenticatedUrl(origin + '/'), { redirect: 'manual' })
 const cookie = admission.headers.get('set-cookie')?.split(';')[0]
 async function rpc(endpoint, payload = {}) {
   const response = await fetch(origin + '/dsh-call/' + endpoint, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify({ type: 'client-request', rpcId: 'isolated-companion', method: endpoint, payload }) })
   assert.equal(response.status, 200); return (await response.json()).result
 }
 const view = await rpc('visual/get-view'); assert.equal(view.ok, true); assert.equal(view.value.initialized, false)
 const saved = await rpc('visual/set-view', { migrate: true, patch: { view: { model: 'eva', motion: false }, appScale: 1.24 } }); assert.equal(saved.ok, true)
 assert.equal((await rpc('visual/get-view')).value.appScale, 1.24)
 assert.equal((await rpc('visual/history')).error.code, 'not-found', 'the scene reads no session history')
 const asset = await fetch(origin + '/dsh-call-visual/assets/companion.html')
 assert.equal(asset.status, 200, 'native page assets are available without a browser question lease')
 assert.match(await asset.text(), /companion\.js/)
 const validation = await fetch(origin + '/dsh-call/validate-settings', { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify({ characterEnabled: false, presentationMode: 'app' }) })
 assert.equal(validation.status, 200, 'visual settings save independently of missing voice credentials')
 const nativeValidation = headers => fetch(origin + '/dsh-call/validate-settings', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' })
 assert.equal((await nativeValidation({ cookie })).status, 200, 'Desktop forwarding authenticates without an Origin header')
 assert.equal((await nativeValidation({})).status, 403, 'missing Origin alone grants no access')
 assert.equal((await nativeValidation({ cookie, origin: 'https://evil.test' })).status, 403)
 const voice = await rpc('voice/state'); assert.equal(voice.ok, true); assert.equal(voice.value.state.phase, 'idle'); assert.equal(voice.value.surfaceAvailable, true)
 const waitRunning = async () => {
  const deadline = Date.now() + 15000
  let state
  do {
   state = (await rpc('companion/state', { clientId: 'desktop-isolated', immersive: false })).value
   if (state.phase === 'running') return state
   assert.ok(['preparing', 'starting'].includes(state.phase), state.reason)
   await new Promise(resolve => setTimeout(resolve, 100))
  } while (Date.now() < deadline)
  assert.fail('native window did not become ready: ' + state.reason)
 }
 await rpc('companion/ensure')
 const running = await waitRunning()
 assert.equal(running.systemAvailable, true)
 const { AssistantMainCoordinator } = await import(pathToFileURL(join(repository, 'packages/dsh-assistant/dsh/index.js')))
 const { ASSISTANT_HOME } = await import(pathToFileURL(join(repository, 'packages/dsh-assistant/dsh/config.js')))
 const coordinator = new AssistantMainCoordinator({ agents: application.ctx.agents, sessionController: application.ctx.sessionController, workspaceController: application.ctx.workspaceController, agentPresets: application.ctx.agentPresets, home: ASSISTANT_HOME })
 const main = await coordinator.resolve(), agent = application.ctx.agents.get(main.sessionId)
 const showAssistant = application.ctx.tools.get('dsh_call_show_assistant', agent)
 assert.ok(showAssistant, 'the real Main tool registry exposes assistant visibility restoration')
 const execution = { agent, signal: new AbortController().signal }
 await assert.rejects(showAssistant.execute({}, { ...execution, agent: {} }), /当前主会话/)
 assert.equal((await showAssistant.execute({}, execution)).status, 'visible')
 await rpc('companion/state', { clientId: 'desktop-isolated', immersive: true })
 assert.equal((await showAssistant.execute({}, execution)).status, 'waiting_for_immersive_exit')
 assert.equal((await rpc('companion/state', { clientId: 'desktop-isolated', immersive: false })).value.visible, true)
 const target = join(home, 'plugins/dsh-call/companion/current')
 assert.ok(await realpath(target), 'fresh profile automatically prepares bundled component')
 const configFile = join(home, 'plugins/config.json'), config = JSON.parse(await readFile(configFile, 'utf8'))
 config['dsh-call'].presentationMode = 'app'
 await writeFile(configFile, JSON.stringify(config)); await rpc('companion/ensure')
 assert.equal((await rpc('companion/state', { clientId: 'desktop-isolated' })).value.phase, 'app')
 await writeFile(join(target, 'manifest.json'), '{damaged')
 config['dsh-call'].presentationMode = 'auto'; await writeFile(configFile, JSON.stringify(config))
 await Promise.all([rpc('companion/ensure', { retry: true }), rpc('companion/ensure', { retry: true })])
 const restored = await waitRunning()
 assert.notEqual(restored.generation, running.generation)
 assert.equal((await rpc('voice/state')).value.state.phase, 'idle')
 assert.equal((await rpc('voice/state')).value.surfaceAvailable, true, 'native window cannot claim the question surface')
 console.log('Desktop companion: actual fresh Host automatically prepared and launched WKWebView; damaged component recovery, concurrent recovery, preference RPC and unchanged audio/question ownership passed')

} finally { await application.shutdown.shutdown(0); await rm(home, { recursive: true, force: true }) }
