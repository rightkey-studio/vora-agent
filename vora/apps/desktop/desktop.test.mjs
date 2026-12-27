/** Native broker and protocol boundaries exercised without starting Electron. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createBridge } from './bridge.mjs'
import { entry, bounds, failure, isOpenLink, resource, updateMedia } from './security.mjs'

function fixture(services = {}) {
  const frame = { url: entry }
  const sender = { mainFrame: frame, isDestroyed: () => false }
  const event = { sender, senderFrame: frame }
  const grantFile = path => ({ fileId: 'file', name: 'file', size: path.length })
  const bridge = createBridge({
    window: { webContents: sender },
    openSettings: async () => ({ opened: true }),
    choose: async () => ({ canceled: true }),
    workspace: { grantFile },
    supervisor: {
      request: (_operation, _payload, signal) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(new Error('sensitive path'), { code: 'cancelled' })))
      }),
    },
    ...services,
  })
  return { bridge, event }
}

test('Only fixed activation URLs can bring the window forward', () => {
  for (const url of ['dsh://open', 'vora-agent://open/', 'vora-agent://open', 'vora-agent://conversation/01a2b3a4-0a0c-4313-9f20-5ed010eb80e0']) assert(isOpenLink(url))
  for (const url of ['https://open', 'vora-agent://open?q=a', 'dsh://open/extra', 'vora-agent://conversation/../x', 'dsh://conversation/01a2b3a4-0a0c-4313-9f20-5ed010eb80e0', 'vora-agent://user@open']) assert(!isOpenLink(url))
})

test('Off-screen state and oversized bounds move to the current work area', () => {
  const screens = [{ x: 0, y: 0, width: 1280, height: 960 }]
  const state = { x: 10, y: 20, width: 900, height: 500 }
  assert.deepEqual(bounds(state, screens), state)
  assert.deepEqual(bounds({ ...state, x: -500 }, screens), { width: 1180, height: 800 })
  assert.deepEqual(bounds({ ...state, height: 1500 }, screens), { width: 1180, height: 800 })
})

test('UI resource handler denies traversal, escaping links and non-client paths', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-ui-'))
  const dir = join(temp.path, 'client')
  mkdirSync(dir)
  writeFileSync(join(dir, 'index.html'), '<title>Vora</title>')
  writeFileSync(join(dir, 'type.json'), '{}')
  writeFileSync(join(temp.path, 'outside.js'), 'secret')
  symlinkSync(temp.path, join(dir, 'escape'), 'junction')
  const get = path => resource(dir, {}, new Request(new URL(path, entry)))
  const page = await get(entry)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/)
  assert.equal((await get('type.json')).headers.get('content-type'), 'application/json')
  for (const path of ['..%2Foutside.js', 'escape/outside.js', 'https://example.test/', 'preload.cjs', 'index.html?secret']) {
    assert((await get(path)).status >= 400, path)
  }
})

test('Only the main frame obtains native grants and request cancellation', async () => {
  const { bridge, event } = fixture()
  assert.equal((await bridge.request({ ...event, senderFrame: { url: entry } }, 'desktop/pickFiles', {})).ok, false)
  assert.equal(bridge.drop({ ...event, sender: {} }, [tmpdir()]).ok, false)
  assert.equal(bridge.drop(event, ['relative']).ok, false)
  assert.equal(bridge.drop(event, [join(tmpdir(), 'native.txt')]).value[0].fileId, 'file')
  assert.equal((await bridge.request(event, 'desktop/pickFiles', { path: 'unknown' })).ok, false)
  assert.deepEqual((await bridge.request(event, 'desktop/pickFiles', {})).value, [])
  const pending = bridge.request(event, 'host/status', {}, 'one')
  assert.equal((await bridge.request(event, 'host/status', {}, 'one')).code, 'duplicate-request')
  assert.equal((await bridge.request(event, 'desktop/cancel', { id: 'one' })).value, true)
  assert.deepEqual(await pending, { ok: false, code: 'cancelled' })
  const other = bridge.request(event, 'host/status', {})
  bridge.close()
  assert.equal((await other).code, 'cancelled')
  assert.equal((await bridge.request(event, 'host/status', {})).ok, false)
  assert.deepEqual(failure({ code: 'SECRET=VALUE' }), { code: 'request-failed', ok: false })
})

test('A native selection grants range reads and revocation closes the media URL', async () => {
  const { createWorkspace } = await import('../../packages/runtime-adapter/index.mjs')
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-window-'))
  const file = join(temp.path, 'sample.wav')
  writeFileSync(file, 'RIFF example')
  const workspace = createWorkspace()
  const { event } = fixture()
  const bridge = createBridge({
    window: { webContents: event.sender }, workspace,
    choose: async () => ({ canceled: false, filePaths: [file] }),
  })
  const result = await bridge.request(event, 'desktop/pickFiles', {})
  const [item] = result.value
  assert.equal('path' in item, false)
  const read = () => resource(temp.path, workspace, new Request(new URL('/media/' + item.fileId, entry),
    { headers: { Range: 'bytes=0-3' } }))
  const response = await read()
  assert.equal(response.status, 206)
  assert.equal(await response.text(), 'RIFF')
  bridge.close()
  workspace.close()
  assert.equal((await read()).status, 403)
})

test('browser completion shows the initiating window once, never on a routine account refresh', async () => {
  const { authorizationReturn } = await import('./authorization.mjs')
  let shown = 0
  const receive = authorizationReturn(() => shown++)
  const session = { ok: true, value: { status: 'signed-in' } }
  const complete = { status: 'credential-stored', attemptId: 'one', waiting: false }
  receive('account/session/get', {}, session)
  receive('preferences/models', {}, complete)
  assert.equal(shown, 0)
  receive('account/session/sign-in', { method: 'browser' }, { ok: true, value: { waiting: 'browser' } })
  receive('account/session/get', {}, session)
  receive('account/session/get', {}, session)
  assert.equal(shown, 1)
  receive('preferences/deepseek/start', {}, { attemptId: 'one', waiting: true })
  receive('preferences/models', {}, { ...complete, attemptId: 'different' })
  assert.equal(shown, 1)
  receive('preferences/models', {}, complete)
  receive('preferences/models', {}, complete)
  assert.equal(shown, 2)
  receive('account/session/sign-in', { method: 'browser' }, { ok: true, value: { waiting: 'browser' } })
  receive('account/session/cancel', {}, {})
  receive('account/session/get', {}, session)
  receive('preferences/deepseek/start', {}, { attemptId: 'one', waiting: true })
  receive('preferences/deepseek/cancel', {}, {})
  receive('preferences/models', {}, complete)
  assert.equal(shown, 2)
})

test('only the desktop selects the settings file', async () => {
  const { bridge, event } = fixture()
  assert.deepEqual(await bridge.request(event, 'desktop/openSettingsDocument', {}), { ok: true, value: { opened: true } })
  assert.deepEqual(await bridge.request(event, 'desktop/openSettingsDocument', { path: '/tmp/file' }),
    { ok: false, code: 'invalid-argument' })
  bridge.close()
})

test('a DeepSeek attempt completes in the browser without activating the legacy desktop', async () => {
  const { createPreferences } = await import('../host/preferences.mjs')
  let source
  const ctx = {
    agentPresets: {}, assistantPartners: { conductor: { defaultRoute: {} } },
    settings: { describe: () => [{ ns: 'llm-pi-ai', value: { providers: {} } }] },
    webServer: { getOrigin: () => 'http://127.0.0.1:1234' },
    credentials: { describe: () => ({ configured: false }) },
    deepseekAccount: {
      startSignIn: (_client, _origin, loginSource) => { source = loginSource },
      getState: () => ({ attempt: { id: 'one', phase: 'waiting-browser' } }),
    },
    agentDefaultModel: { currentSelection: () => null }, llm: { listProviders: () => [] },
  }
  const result = await createPreferences({ ctx })('preferences/deepseek/start', {})
  assert.equal(source, 'web')
  assert.equal(result.waiting, true)
})

test('the page reads and drives updates only through the fixed desktop update operations', async () => {
  const calls = []
  const updates = {
    view: () => ({ phase: 'ready' }),
    check: async () => { calls.push('check'); return { phase: 'checking' } },
    install: async () => { calls.push('install'); return { phase: 'installing' } },
    openInstaller: async () => { calls.push('installer'); return true },
  }
  const { bridge, event } = fixture({ updates })
  assert.deepEqual(await bridge.request(event, 'desktop/update/status', {}), { ok: true, value: { phase: 'ready' } })
  assert.deepEqual(await bridge.request(event, 'desktop/update/check', {}), { ok: true, value: { phase: 'checking' } })
  assert.deepEqual(await bridge.request(event, 'desktop/update/install', {}), { ok: true, value: { phase: 'installing' } })
  assert.deepEqual(await bridge.request(event, 'desktop/update/installer', {}), { ok: true, value: true })
  assert.deepEqual(await bridge.request(event, 'desktop/update/installer', { url: 'https://example.com' }), { ok: false, code: 'invalid-argument' })
  assert.deepEqual(await bridge.request(event, 'desktop/update/dispose', {}), { ok: false, code: 'unknown-operation' })
  assert.deepEqual(calls, ['check', 'install', 'installer'])
  bridge.close()
  const plain = fixture()
  assert.deepEqual(await plain.bridge.request(plain.event, 'desktop/update/status', {}), { ok: true, value: null })
  plain.bridge.close()
})

test('the update highlight clip is served whole or by range, and only while an update offers one', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-highlight-'))
  const media = { path: join(temp.path, 'highlight.mp4'), type: 'video/mp4' }
  const get = (from, range) => updateMedia(from, new Request(new URL('/update/highlight', entry), { headers: range ? { range } : {} }))
  assert.equal((await get(null)).status, 404)
  assert.equal((await get(media)).status, 404, 'the file is gone')
  writeFileSync(media.path, '0123456789')
  const whole = await get(media)
  assert.deepEqual([whole.status, whole.headers.get('content-type'), await whole.text()], [200, 'video/mp4', '0123456789'])
  const part = await get(media, 'bytes=2-4')
  assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, 'bytes 2-4/10', '234'])
  assert.equal((await get(media, 'bytes=20-')).status, 416)
})
