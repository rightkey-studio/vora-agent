import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { requireDSH } from './dsh-runtime.mjs'
import { sessionHome } from '../packages/dsh-agent-desktop/dsh/desktop.js'
import { DesktopControl } from '../packages/dsh-agent-desktop/dsh/control.js'
import { DesktopAuthority } from '../packages/dsh-agent-desktop/dsh/authority.js'
import { DesktopVision, validateEvidence } from '../packages/dsh-agent-desktop/dsh/vision.js'

const root = await mkdtemp(join(tmpdir(), 'desktop-control-'))
const llmModule = await import(pathToFileURL(requireDSH.resolve('@deepseek-ai/dsh-llm')))
const png = await requireDSH('sharp')({ create: { width: 400, height: 200, channels: 3, background: '#f00' } }).png().toBuffer()
const window = { id: 'w-1', pid: 99, process_instance: 'instance-a', app_name: 'Fixture', title: '窗口', is_focused: true, accessible: true, bounds: { x: 100, y: 200, width: 200, height: 100 } }
const evidence = { summary: '搜索界面', visible_text: '搜索', targets: [{ label: '搜索', role: 'button', bounds: { x: .1, y: .2, width: .2, height: .2 }, confidence: .95 }], uncertainty: ['无法确认播放'] }
let windows = [window], calls = [], changed = false, capturePermission = true, canceled
const receipt = data => ({ ok: true, data: { results: [{ ok: true, data }] } })
const native = {
  root,
  async transaction(id, signal, task) {
    const home = sessionHome(id, root); await mkdir(home, { recursive: true }); signal?.throwIfAborted()
    const run = async (request, headed, extra) => {
      signal?.throwIfAborted(); extra?.throwIfAborted(); calls.push({ request, headed })
      if (request.command === 'list-windows') return receipt(windows)
      if (request.command === 'snapshot') return receipt({ window })
      if (request.command === 'permissions') return receipt({ screen_recording: { state: capturePermission ? 'granted' : 'denied' } })
      if (request.command === 'focus-window' && canceled) canceled()
      if (request.command === 'type') return { ok: false, error: { code: 'ACTION_NOT_SUPPORTED', disposition: { delivery: 'not_delivered' } } }
      return receipt({ disposition: { delivery: 'delivered', verification: 'not_verified' } })
    }
    const capture = async (_id, path, extra) => {
      extra.throwIfAborted()
      const artifact = { ok: true, after: { image: 'data:image/png;base64,' + png.toString('base64'), window: { id: window.id, bounds: window.bounds }, width: 400, height: 200 } }
      await writeFile(path, '<script id="debug-data" type="application/json">' + JSON.stringify(artifact) + '</script>')
      if (changed) windows = [{ ...window, bounds: { ...window.bounds, x: 120 } }]
      return receipt({ snapshot_id: 'owned' })
    }
    return task(run, signal ?? new AbortController().signal, home, capture)
  },
  async dispose() {},
}
let provider = { provider: 'configured', model: 'visual' }, observations = [], needs = []
const permissions = { observe: async value => observations.push(value), need: async kind => needs.push(kind) }
const visual = { resolve: async () => ({ provider }), inspect: async () => structuredClone(evidence) }
const control = new DesktopControl(native, permissions, { vision: () => visual })
const signal = new AbortController().signal
const input = { window_id: window.id, purpose: '搜索测试', capabilities: ['input', 'capture'] }
async function approve(session = 'session-a') {
  const pending = control.authorize(input, session, signal)
  while (!control.authority.pending.size) await new Promise(resolve => setImmediate(resolve))
  control.authority.handle('control/approve', { id: [...control.authority.pending.keys()][0] })
  return pending
}
try {
  for (const input of [{ command: 'mouse-click', mode: 'physical', args: { xy: '1,2' } }, { command: 'press', mode: 'physical', args: { window_id: 'w-1', combo: 'return', force: true } }, { command: 'key-down', mode: 'physical', args: {} }]) await assert.rejects(control.physical(input, 'session-a', signal))
  assert.equal(calls.length, 0, 'forbidden parameters reject before any native process')
  const press = { command: 'press', mode: 'physical', args: { window_id: window.id, combo: 'return' } }
  await assert.rejects(control.physical(press, 'session-a', signal), /尚未获准/)
  assert.ok(calls.every(call => call.request.command === 'list-windows'), 'a model cannot self-authorize mutations')
  await approve()
  await assert.rejects(control.physical(press, 'session-b', signal), /尚未获准/)
  const original = window.process_instance; window.process_instance = 'reused-pid'
  await assert.rejects(control.physical(press, 'session-a', signal), /尚未获准/)
  window.process_instance = original
  windows = [window, { ...window, id: 'w-2' }]
  await assert.rejects(control.physical(press, 'session-a', signal), /多个窗口/)
  windows = [window]; calls = []
  const pressed = await control.physical(press, 'session-a', signal)
  assert.equal(pressed.data.results[0].data.disposition.verification, 'not_verified')
  assert.deepEqual(calls.at(-1), { request: { command: 'press', args: { app: 'Fixture', combo: 'return' } }, headed: true })
  const unsupported = await control.physical({ command: 'type', mode: 'physical', args: { ref_id: '@owned:e1', text: 'hello' } }, 'session-a', signal)
  assert.equal(unsupported.error.code, 'ACTION_NOT_SUPPORTED'); assert.equal(observations.at(-1), unsupported)
  const looked = await control.look({ window_id: window.id }, 'session-a', signal)
  assert.equal(looked.scale_factor, 2); assert.equal(looked.evidence, 'visual_model_inference')
  assert.deepEqual(await readdir(sessionHome('session-a', root)), [], 'temporary screenshots are cleaned')
  const click = { command: 'mouse-click', mode: 'physical', args: { target_id: looked.targets[0].target_id } }
  await assert.rejects(control.physical(click, 'session-b', signal), /已过期/)
  await control.physical(click, 'session-a', signal)
  assert.equal(calls.at(-1).request.args.xy, '140,230', 'pixels normalize to window points, including global origin')
  await assert.rejects(control.physical(click, 'session-a', signal), /已过期/, 'visual targets are invalidated after actions')
  provider = { ...provider, model: 'changed' }
  await assert.rejects(control.look({ window_id: window.id }, 'session-a', signal), /尚未获准/)
  provider = { ...provider, model: 'visual' }
  capturePermission = false
  await assert.rejects(control.look({ window_id: window.id }, 'session-a', signal), /屏幕录制权限/)
  assert.deepEqual(needs, ['screen_recording']); capturePermission = true
  changed = true
  await assert.rejects(control.look({ window_id: window.id }, 'session-a', signal), /窗口已变化/)
  assert.deepEqual(await readdir(sessionHome('session-a', root)), []); changed = false; windows = [window]
  canceled = () => control.authority.revokeSession('session-a'); calls = []
  await assert.rejects(control.physical(press, 'session-a', signal), /授权已结束/)
  assert.ok(!calls.some(call => call.request.command === 'press'), 'revocation during focusing stops dispatch')
  canceled = null
  const pendingAbort = new AbortController()
  const pending = control.authorize(input, 'session-a', pendingAbort.signal)
  const rejected = assert.rejects(pending, /cancel request/)
  while (!control.authority.pending.size) await new Promise(resolve => setImmediate(resolve))
  pendingAbort.abort(Error('cancel request')); await rejected
  assert.equal(control.authority.pending.size, 0)

  for (const bad of [{ ...evidence, targets: [{ ...evidence.targets[0], bounds: { x: .9, y: 0, width: .2, height: .1 } }] }, { ...evidence, extra: true }, { ...evidence, targets: [{ ...evidence.targets[0], confidence: NaN }] }]) assert.throws(() => validateEvidence(bad))
  let requested, saved = 0, preferred = ['text'], alternate = true, finish = 'stop'
  const llm = {
    async resolveModelInfo() { return { inputModalities: preferred } },
    listProviders: () => [{ id: 'configured' }],
    async listModels() { return alternate ? [{ id: 'visual', inputModalities: ['text', 'image'] }] : [] },
    async prepareCall(route) { return { config: route, inputModalities: ['text', 'image'], async *stream(request) {
      requested = request
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text: JSON.stringify(evidence) }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: JSON.stringify(evidence) } }
      yield { type: 'finish', reason: { kind: finish } }
    } } },
  }
  const services = { llm, attachments: { async saveImage() { saved++; return { attachmentId: 'owned' } } } }
  const vision = new DesktopVision({ get: name => services[name] }, { module: async () => llmModule })
  const agent = { session: { requestHeader: () => ({ config: { provider: 'configured', model: 'current', reasoningEffort: 'low' } }) } }
  const fallback = await vision.resolve(agent, signal)
  assert.equal(fallback.provider.model, 'visual')
  preferred = ['image']; const current = await vision.resolve(agent, signal)
  assert.equal(current.provider.model, 'current'); assert.equal(current.call.config.reasoningEffort, 'low')
  assert.deepEqual(await vision.inspect({ bytes: png, target: '搜索' }, current, signal), evidence)
  assert.equal(requested.messages[0].content[1].attachment.attachmentId, 'owned'); assert.equal(saved, 1)
  assert.equal(requested.model, 'current'); assert.equal(requested.apiKey, undefined)
  finish = 'max-tokens'; await assert.rejects(vision.inspect({ bytes: png, target: '' }, current, signal), /max-tokens/)
  preferred = ['text']; alternate = false; await assert.rejects(vision.resolve(agent, signal), /没有声明支持图片/)
  const authority = new DesktopAuthority()
  const denied = authority.request('a', window, 'purpose', ['input'], null, signal)
  const deniedCheck = assert.rejects(denied, /用户拒绝/)
  authority.handle('control/deny', { id: [...authority.pending.keys()][0] }); await deniedCheck
  const unloading = authority.request('a', window, 'purpose', ['input'], null, signal)
  const unloadingCheck = assert.rejects(unloading, /已卸载/); authority.dispose(); await unloadingCheck
  await assert.rejects(control.authorize(input, undefined, signal))
  console.log('Desktop generic control passed: user consent, session/app identity, model routing, native receipts, revoke/cancel, verified frame geometry, cleanup and uncertain visual evidence')
} finally { await control.dispose(); await rm(root, { recursive: true, force: true }) }
