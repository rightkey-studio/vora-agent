import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startFixture, pluginNames } from './desktop/fixture.mjs'

// An official Desktop whose DSH lacks an interface the partner engine calls
// (partners-plan §10.3), simulated by withholding one Host service from the
// Assistant's Loader entry (Cordis `isolate`), the way a DSH release that
// renamed it would look to the plugin. The application still opens: every
// plugin is active, the entry stage is handed over, other plugins answer; the
// partners open with their stored timeline, say the DSH engine is unavailable
// and why, and refuse input; assistantMain reports the engine as unavailable.
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/check-desktop-degraded.mjs <App.app> [service]
const [app, withheld = 'sessionProjections'] = process.argv.slice(2)
const home = await mkdtemp(join(tmpdir(), 'dsh-desktop-degraded-'))
const port = 19396
const application = await startFixture(app, home, port, { entries: [{ id: 'dsh-assistant', isolate: { [withheld]: true } }] })
try {
  const ctx = application.ctx
  const entries = (await ctx.pluginInventory.list()).entries
  assert.deepEqual(pluginNames.filter(name => !entries.some(row => row.moduleName === name && row.fiberPhase === 'active')), [], 'every plugin is active')
  assert.ok(ctx.webServer.collectIndexInjections(ctx.connection.browserPeer).some(row => row.kind === 'html' && row.html.includes('id="vora-gate-boot"')), 'the entry stage is handed to the window')
  const origin = `http://127.0.0.1:${port}`
  const cookie = (await fetch(ctx.connection.authenticatedUrl(origin + '/'), { redirect: 'manual' })).headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie)
  assert.equal((await fetch(origin + '/', { headers: { cookie } })).status, 200, 'the page opens')
  const call = async (channel, method, payload) => {
    const response = await fetch(`${origin}/${channel}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie },
      body: JSON.stringify({ type: 'client-request', rpcId: 'desktop-degraded-check', method, payload }) })
    assert.equal(response.status, 200, `${channel}/${method} is served`)
    return (await response.json()).result
  }
  // Other plugins answer as usual.
  assert.equal((await call('dsh-content', 'social/status', {})).ok, true, 'another plugin\'s RPC answers')

  const { registry } = ctx.get('assistantPartners')
  assert.equal(ctx.get('assistantPartners').dsh, null, 'the DSH engine is off')
  const partner = registry.create({ name: 'hx-test-降级' })
  const sessionId = registry.get(partner.id).canonicalSessionId ?? registry.restoreCanonical(partner.id).session.id
  registry.appendMessage(sessionId, { role: 'user', content: { text: 'hx-降级前的一句' }, source: 'user' })
  const list = await call('dsh-assistant', 'partners/list', {})
  assert.equal(list.ok, true)
  const row = list.value.partners.find(item => item.id === partner.id)
  assert.equal(row.engine.available, false)
  assert.match(row.engine.message, new RegExp(`^DeepSeek Harness 不可用：当前 DeepSeek Harness 缺少伙伴需要的接口（${withheld}）`))
  assert.ok(list.value.partners.some(item => item.name === 'Vora' && item.engine.available === false), 'Vora is listed, her engine off too')
  const chat = await call('dsh-assistant', 'partners/chat', { chatId: partner.id })
  assert.equal(chat.ok, true)
  assert.deepEqual(chat.value.messages.map(message => message.content.text), ['hx-降级前的一句'], 'the stored timeline opens')
  const sent = await call('dsh-assistant', 'partners/send', { chatId: partner.id, clientId: 'hx-off', text: '现在发' })
  assert.deepEqual([sent.ok, sent.error?.code, sent.error?.message], [false, 'engine-unavailable', row.engine.message])
  assert.deepEqual(registry.queue(sessionId).inputs, [], 'nothing is queued')
  await assert.rejects(ctx.get('assistantMain').resolveExisting(), error => error.code === 'engine-unavailable')
  console.log(`Desktop without ${withheld} for the Assistant: every plugin active, the page and other plugins served, partners listed and opened with their timeline, the DSH engine unavailable with ${withheld} named, input and assistantMain refused, nothing queued passed`)
} finally { await application.shutdown.shutdown(0); fs.rmSync(home, { recursive: true, force: true }) }
