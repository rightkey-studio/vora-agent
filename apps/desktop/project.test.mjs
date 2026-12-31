/** Native project selection, attachment downloads and isolated preview lifecycle. */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempDisposableSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createWorkspace } from '../../packages/runtime-adapter/index.mjs'
import { createBridge } from './bridge.mjs'
import { localAddress, publicAddress } from '../../packages/client-api/addresses.mjs'
import { createPreview } from './preview.mjs'
import { entry } from './security.mjs'

test('only a native selection registers a project and file grants expire on its removal', async () => {
  using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-selection-'))
  const path = join(realpathSync.native(temp.path), 'project')
  mkdirSync(path)
  writeFileSync(join(path, 'note.txt'), 'note')
  const senderFrame = { url: entry }
  const sender = { mainFrame: senderFrame, isDestroyed: () => false }
  const workspace = createWorkspace()
  let project
  const bridge = createBridge({
    window: { webContents: sender }, workspace,
    choose: async () => ({ canceled: false, filePaths: [path] }),
    saveAs: async (_owner, { defaultPath }) => ({ canceled: false, filePath: join(temp.path, defaultPath) }),
    supervisor: {
      async request(operation, payload) {
        if (operation === 'workspace/register') {
          assert.equal(payload.path, path)
          project = { id: 'one', title: 'Project', path }
          return project
        }
        if (operation === 'workspaces/list') return { workspaces: project ? [project] : [] }
        assert.fail('unexpected operation')
      },
    },
  })
  const call = (op, payload = {}) => bridge.request({ sender, senderFrame }, op, payload)
  try {
    for (const operation of ['preferences/deepseek/authorize', 'plugins/inspect', 'plugins/install']) {
      assert.equal((await call(operation, { path })).code, 'access-denied')
    }
    assert.equal((await call('desktop/choosePlugin', { path })).code, 'invalid-argument')
    assert.equal((await call('desktop/openExternal', { url: 'file:///private/' })).code, 'access-denied')
    assert.equal((await call('desktop/openExternal', { url: 'https://user:password@example.org' })).code, 'access-denied')
    assert.equal((await call('reply-files/locate', { chatId: 'c', messageId: 'm', href: 'note.txt' })).code, 'unsupported-operation')
    assert.equal((await call('reply-files/shrink', { path: '/etc/hosts', edge: 960 })).code, 'unsupported-operation')
    assert.equal((await call('desktop/previewWeb', { id: 'x', page: { root: '/', path: '/etc/hosts' }, bounds: null })).code, 'access-denied')
    assert.equal((await call('workspace/register', { path })).code, 'access-denied')
    assert.equal((await call('desktop/addProject', { path })).code, 'invalid-argument')
    assert.equal((await call('desktop/addProject')).value.path, path)
    const input = { workspaceId: 'one', path: 'note.txt' }
    const { value: { fileId } } = await call('project-files/grant', input)
    assert.deepEqual((await call('files/saveAs', { fileId })).value, { name: 'note.txt', size: 4 })
    assert.equal(readFileSync(join(temp.path, 'note.txt'), 'utf8'), 'note')
    assert.equal((await call('files/saveAs', { fileId })).code, 'transfer-failed')
  } finally { bridge.close(); workspace.close() }
})

test('canvas operations run in the desktop process', async () => {
  const senderFrame = { url: entry }
  const sender = { mainFrame: senderFrame, isDestroyed: () => false }
  const supervisor = { request: async () => assert.fail('the Host takes no canvas operation') }
  const asked = []
  const bridge = createBridge({ window: { webContents: sender }, workspace: createWorkspace(), supervisor,
    canvas: async (operation, payload) => { asked.push([operation, payload]); return { projects: [] } } })
  const call = (target, ...rest) => target.request({ sender, senderFrame }, ...rest)
  assert.deepEqual((await call(bridge, 'canvas/projects/list', {})).value, { projects: [] })
  assert.deepEqual(asked, [['canvas/projects/list', {}]])
  for (const payload of [{ projectId: 'p' }, { projectId: '../x', canvasId: 'c' }, { projectId: 'p', canvasId: 'c', url: 'https://example.org' }]) {
    assert.equal((await call(bridge, 'desktop/canvas/open', payload)).code, 'invalid-argument')
  }
  for (const payload of [{}, { place: 'https://example.org' }, { place: 'credits', url: 'x' }]) assert.equal((await call(bridge, 'desktop/canvas/account', payload)).code, 'invalid-argument')
  let running = true
  const reopen = createBridge({ window: { webContents: sender }, workspace: createWorkspace(), supervisor, relaunch: async () => !running })
  assert.equal((await call(reopen, 'desktop/relaunch', {})).code, 'busy')
  running = false
  assert.equal((await call(reopen, 'desktop/relaunch', {})).value, true)
  reopen.close()
  bridge.close()
})

test('guest policy denies local and authenticated URLs', () => {
  for (const value of ['javascript:alert(1)', 'http://example.org', 'file:///tmp', 'vora-ui://app/index.html',
    'https://127.0.0.1','https://[::1]','https://localhost','https://a.localhost.','https://example.org:9000',
    'https://user:password@example.org','https://0x7f000001']) assert.equal(publicAddress(value), false)
  assert(publicAddress('https://example.org/page'))
  for (const input of ['http://127.0.0.1:3100', 'https://localhost', 'http://[::1]:8000']) assert(localAddress(input))
  for (const input of ['http://127.1', 'http://0x7f000001', 'http://localhost@evil.example.org', 'http://a.localhost', 'file:///tmp']) assert(!localAddress(input))
})

test('isolated guests keep their own pages while only the active view is attached', async () => {
  const views = new Set()
  const sessions = new Set()
  let guest
  let blocked, policy
  const told = []
  const window = {
    isDestroyed: () => false, webContents: { send: (_channel, event) => told.push(event) }, getContentSize: () => [1000,700],
    contentView: { addChildView: item => views.add(item), removeChildView: item => views.delete(item) },
  }
  const outside = []
  const electron = async () => ({
    shell: { openExternal: async url => { outside.push(url) } },
    session: {
      fromPartition(partition) {
        assert(!partition.startsWith('persist:'))
        assert(!sessions.has(partition))
        sessions.add(partition)
        return {
          setPermissionRequestHandler() {}, setPermissionCheckHandler(check) { assert.equal(check(), false) },
          setDevicePermissionHandler() {}, on() {},
          webRequest: { onBeforeRequest(handler) { policy = handler; handler({ url: 'vora-ui://app/index.html' }, ({ cancel }) => { blocked = cancel }) } },
        }
      },
    },
    WebContentsView: class {
      constructor({ webPreferences }) {
        assert.equal(webPreferences.preload, undefined)
        assert(webPreferences.sandbox && webPreferences.contextIsolation && !webPreferences.nodeIntegration)
        this.webContents = Object.assign(new EventEmitter(), {
          setWindowOpenHandler(handler) { this.openWindow = handler },
          setWebRTCIPHandlingPolicy() {},
          async loadURL(url) { this.url = url },
          getURL() { return this.url }, navigationHistory: {},
          isDestroyed() { return this.closed },
          close() { this.closed = true },
        })
        guest = this.webContents
      }
      setBounds(rect) { this.rect = rect }
    },
  })
  const preview = createPreview({ window, electron })
  const signal = new AbortController().signal
  const input = { id: 'one', url: 'https://example.org/', bounds: { x: 100, y: 80, width: 500, height: 400 } }
  await preview.request('desktop/previewWeb', input, signal)
  const old = guest
  assert.equal(old.url, input.url)
  // Another window opens beside, and only right after the user acted in the page.
  assert.equal(old.openWindow({ url: 'https://example.org/next' }).action, 'deny')
  assert.deepEqual(told, [])
  for (const url of ['https://example.org/next', 'https://example.org/again', 'file:///etc/hosts']) {
    if (url.endsWith('hosts') || url.endsWith('next')) old.emit('input-event', {}, { type: 'mouseUp' })
    old.openWindow({ url })
  }
  assert.deepEqual(told, [{ type: 'preview.open', url: 'https://example.org/next', id: 'one' }])
  // A public page reaches nothing on this computer or beside it.
  for (const url of ['http://127.0.0.1:4180/', 'http://192.168.1.2/']) {
    old.emit('input-event', {}, { type: 'mouseUp' })
    old.openWindow({ url })
  }
  assert.equal(told.length, 1)
  old.url = 'https://example.org/later'
  await preview.request('desktop/previewNavigate', { id: 'one', action: 'outside' }, signal)
  assert.deepEqual(outside, ['https://example.org/later'])
  assert(blocked)
  await preview.request('desktop/previewWeb', { ...input, id: 'two' }, signal)
  assert(!old.closed)
  assert.equal(views.size, 1)
  await preview.request('desktop/previewBounds', { id: 'two', bounds: null }, signal)
  assert.equal(views.size, 0)
  await preview.request('desktop/previewBounds', input, signal)
  assert.equal([...views][0].webContents, old)
  await preview.request('desktop/previewBounds', { ...input, id: 'two' }, signal)
  await preview.request('desktop/previewBounds', { id: 'one', bounds: null }, signal)
  assert.equal([...views][0].webContents, guest)
  await assert.rejects(preview.request('desktop/previewWeb', input, signal))
  assert.equal(views.size, 1)
  await preview.request('desktop/previewClose', { id: 'one' }, signal)
  assert(old.closed)
  assert.equal(views.size, 1)
  await assert.rejects(preview.request('desktop/previewBounds', { id: 'two', bounds: { ...input.bounds, y: 0 } }, signal))
  await preview.request('desktop/previewClose', { id: 'two' }, signal)
  assert(guest.closed)
  assert.equal(views.size, 0)
  await preview.request('desktop/previewWeb', { ...input, url: 'http://127.0.0.1:9001/' }, signal)
  for (const [url, expected] of [
    ['http://127.0.0.1:9001/path', false], ['http://127.0.0.1:9002/', true], ['https://127.0.0.1:9001/', true],
    ['https://example.org/', true], ['http://localhost:9001/', true],
  ]) policy({ url }, ({ cancel }) => assert.equal(cancel, expected))
  preview.close()
  await assert.rejects(preview.request('desktop/previewWeb', input, AbortSignal.abort()))
  assert.equal(views.size, 0)
})
