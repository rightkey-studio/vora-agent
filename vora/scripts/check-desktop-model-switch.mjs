import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { startFixture } from './desktop/fixture.mjs'
import { desktopRuntime } from './desktop/runtime.mjs'
import { STUB_MODEL, STUB_PROVIDER, createPartnerModelStub } from './partner-model-stub.mjs'

// A partner changing models on the DSH line that records the selection
// (`agent.model`, Desktop 0.2): the step fixes the recorded model before
// `agent/request`, which may not propose another (KB-252). On the official
// application's own runtime, with the partner model stub as the only
// provider: a model chosen between turns answers the next turn, one chosen by
// a tool in the middle of a turn answers that turn's next step, and an effort
// left unset reaches the model unset.
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/check-desktop-model-switch.mjs <App.app> [--gate]
// `--gate` takes whatever release the application ships (scripts/upgrade-gate.mjs).
const gate = process.argv.includes('--gate')
const [app] = process.argv.slice(2).filter(arg => arg !== '--gate')
const fixture = gate ? { version: null } : {}
const ALT_MODEL = 'hx-stub-alt'
const home = await mkdtemp(join(tmpdir(), 'dsh-desktop-model-switch-'))
fs.writeFileSync(join(home, 'settings.yaml'), `agent-default-model:\n  provider: ${STUB_PROVIDER}\n  model: ${STUB_MODEL}\n`)
const application = await startFixture(app, home, 19397, { plugins: ['@dsh-plugins/dsh-assistant'], ...fixture })
const until = async (test, label, ms = 20000) => {
  for (const deadline = Date.now() + ms; Date.now() < deadline; await new Promise(resolve => setTimeout(resolve, 50))) if (test()) return
  assert.fail(`timed out waiting for ${label}`)
}
try {
  const { ctx } = application
  const requireDSH = createRequire(join(desktopRuntime(app, fixture), 'node_modules/@deepseek-ai/dsh/package.json'))
  const { LlmAdapter } = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-llm')))
  const stub = createPartnerModelStub(LlmAdapter)
  const { registry, conductor, settings } = ctx.get('assistantPartners')
  // The tool the stub calls on `#思考`; here it changes the partner's model the
  // way self_profile_update does, while the turn is still running.
  let switchInTool = null
  await ctx.plugin({
    inject: ['llm', 'tools'],
    apply(scope) {
      scope.llm.registerAdapter([STUB_PROVIDER], stub.adapter)
      scope.tools.register({
        name: 'hx_lookup', description: '查一条测试资料', parameters: { type: 'object', properties: {}, additionalProperties: true },
        output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        execute: async () => ({ switched: await switchInTool?.() ?? false }),
      })
    },
  })
  const partner = registry.create({ name: 'hx-test-换模型' })
  const sessionId = registry.restoreCanonical(partner.id).session.id
  const rows = () => registry.messagePage(sessionId, { limit: 200 }).messages
  const turnsEnded = () => rows().filter(row => row.role === 'assistant' || row.role === 'error').length
  const errors = () => rows().filter(row => row.role === 'error').map(row => row.content.text ?? JSON.stringify(row.content))
  const ask = async (text, label) => {
    const before = stub.requests.length
    const ended = turnsEnded()
    await conductor.send(partner.id, { text })
    await until(() => turnsEnded() > ended && !conductor.liveOf(partner.id)?.handle?.running, label)
    assert.deepEqual(errors(), [], `${label}: no turn failed`)
    return stub.requests.slice(before).filter(request => request.partner === 'hx-test-换模型')
  }

  await settings.setModel(partner.id, { engine: 'dsh', provider: STUB_PROVIDER, model: STUB_MODEL })
  let requests = await ask('hx 第一句', 'the first turn')
  assert.deepEqual(requests.map(request => request.model), [STUB_MODEL])

  // Between turns: the next turn is answered by the model chosen now.
  await settings.setModel(partner.id, { engine: 'dsh', provider: STUB_PROVIDER, model: ALT_MODEL })
  requests = await ask('hx 换了以后', 'the turn after the switch')
  assert.deepEqual(requests.map(request => request.model), [ALT_MODEL], 'the chosen model answers the next turn')
  assert.equal(requests[0].reasoningEffort, undefined, 'an unset effort reaches the model unset')

  // Within a turn: a tool changes the model and the turn's next step uses it.
  switchInTool = async () => { await settings.setModel(partner.id, { engine: 'dsh', provider: STUB_PROVIDER, model: STUB_MODEL }); return true }
  requests = await ask('hx #思考 查一下', 'the turn switching in a tool')
  assert.deepEqual(requests.map(request => request.model), [ALT_MODEL, STUB_MODEL], 'the step after the tool runs on the model it chose')
  switchInTool = null
  requests = await ask('hx 再来一句', 'the turn after the switch in a tool')
  assert.deepEqual(requests.map(request => request.model), [STUB_MODEL])
  console.log('Desktop model switch: a model chosen between turns answers the next turn, one chosen by a tool mid-turn answers the next step, an unset effort stays unset, and no turn fails passed')
} finally {
  await application.shutdown.shutdown(0)
  fs.rmSync(home, { recursive: true, force: true })
}
