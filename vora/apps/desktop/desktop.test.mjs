/** Native broker and protocol boundaries exercised without starting Electron. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createBridge } from './bridge.mjs'
import { entry, bounds, failure, isOpenLink, resource } from './security.mjs'

function fixture() {
  const frame = { url: entry }
  const sender = { mainFrame: frame, isDestroyed: () => false }
  const event = { sender, senderFrame: frame }
  const grantFile = path => ({ fileId: 'file', name: 'file', size: path.length })
  const bridge = createBridge({
    window: { webContents: sender },
    choose: async () => ({ canceled: true }),
    workspace: { grantFile },
    supervisor: {
      request: (_operation, _payload, signal) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(new Error('sensitive path'), { code: 'cancelled' })))
      }),
    },
  })
  return { bridge, event }
}

test('Only fixed activation URLs can bring the window forward', () => {
  for (const url of ['dsh://open', 'vora-agent://open/', 'vora-agent://open']) assert(isOpenLink(url))
  for (const url of ['https://open', 'vora-agent://open?q=a', 'dsh://open/extra', 'vora-agent://user@open']) assert(!isOpenLink(url))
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
  writeFileSync(join(temp.path, 'outside.js'), 'secret')
  symlinkSync(temp.path, join(dir, 'escape'), 'junction')
  const get = path => resource(dir, {}, new Request(new URL(path, entry)))
  const page = await get(entry)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/)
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
