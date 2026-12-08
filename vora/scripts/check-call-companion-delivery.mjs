import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, readlink, rm, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { JSDOM } from 'jsdom'
import { SOURCE, hash, prepareCompanion, verifyCompanion } from '../packages/dsh-call/companion/artifact.js'
import { CompanionManager } from '../packages/dsh-call/companion/manager.js'
import { PresentationRemote } from '../packages/dsh-call/dsh/presentation-remote.js'
import { PresentationNotice } from '../packages/dsh-call/dsh/presentation-notice.js'

const root = await mkdtemp(join(tmpdir(), 'companion-delivery-'))
const arch = process.arch, bundles = join(root, 'bundles'), bundle = join(bundles, 'darwin-' + arch), current = join(root, 'install/current')
try {
  await mkdir(bundle, { recursive: true })
  const bytes = 'verified fixture binary', manifest = { protocol: 'companion/1', arch, sourceHash: hash(await readFile(SOURCE)), binaryHash: hash(bytes) }
  await writeFile(join(bundle, 'DSHCallCompanion'), bytes, { mode: 0o700 })
  await writeFile(join(bundle, 'manifest.json'), JSON.stringify(manifest))
  const prepare = directory => prepareCompanion(directory, { bundles })
  const first = prepare(current), simultaneous = prepare(current)
  assert.equal(first, simultaneous, 'concurrent preparation shares one publication')
  await first; await verifyCompanion(current)
  const original = await readlink(current)
  await prepare(current)
  assert.equal(await readlink(join(root, 'install/previous')), original)
  await writeFile(join(current, 'DSHCallCompanion'), 'damaged')
  await prepare(current); await verifyCompanion(current)
  assert.notEqual(await readlink(current), original)
  assert.equal(await readlink(join(root, 'install/previous')), original)
  const installed = await readlink(current)
  await writeFile(join(bundle, 'manifest.json'), '{broken')
  await assert.rejects(prepare(current))
  assert.equal(await readlink(current), installed, 'bad bundled artifact preserves current')
  await verifyCompanion(current)
  await writeFile(join(bundle, 'manifest.json'), JSON.stringify(manifest))
  const unsafe = join(root, 'unsafe/current')
  await mkdir(unsafe, { recursive: true }); await writeFile(join(unsafe, 'preserve'), 'original')
  await assert.rejects(prepare(unsafe), /目录无效/)
  assert.equal(await readFile(join(unsafe, 'preserve'), 'utf8'), 'original')
  assert.ok((await readdir(join(root, 'install'))).every(name => !name.startsWith('current.') && !name.startsWith('previous.')))

  const local = { state: () => ({ state: { phase: 'idle' } }), handle: () => { throw Error('window recovery must not operate voice') } }, presentation = { snapshot: () => ({ revision: 1, initialized: true }) }
  let prepared = 0, started = 0, release, child, time = 100000, mode = 'auto'
  const directory = join(root, 'automatic/current')
  const launch = () => {
    started++; child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
    child.kill = () => child.emit('exit', 0)
    child.stdin.on('finish', () => child.emit('exit', 0))
    return child
  }
  const manager = new CompanionManager({ local, presentation, directory, desktop: true, pageURL: 'http://127.0.0.1:19999/dsh-call-visual/assets/companion.html', settings: async () => ({ presentationMode: mode }), launch,
    prepare: async target => { prepared++; await new Promise(resolve => { release = resolve }); return prepare(target) }, now: () => time })
  clearInterval(manager.timer)
  const initializing = manager.ensure()
  while (!release) await new Promise(resolve => setImmediate(resolve))
  assert.equal(manager.state().phase, 'preparing')
  const retry = manager.ensure({ retry: true }); release(); await Promise.all([initializing, retry])
  assert.equal(prepared, 1); assert.equal(started, 1)
  await manager.ensure({ retry: true })
  assert.equal(started, 1, 'recovery during page initialization reuses the starting process')
  assert.equal(manager.state().systemAvailable, false)
  child.stdout.write(JSON.stringify({ protocol: 'companion/1', type: 'hello' }) + '\n')
  child.stdout.write(JSON.stringify({ protocol: 'companion/1', type: 'ready' }) + '\n')
  assert.equal(manager.state().phase, 'running'); assert.equal(manager.state().systemAvailable, true)
  await manager.close()

  let failures = 0
  const failure = new CompanionManager({ local, presentation, directory: join(root, 'missing/current'), desktop: true, pageURL: manager.pageURL, launch, settings: manager.settings, now: () => time, prepare: async () => { failures++; throw Error('fixture denied') } })
  clearInterval(failure.timer); await failure.ensure()
  assert.equal(failure.phase, 'fallback'); assert.match(failure.reason, /fixture denied/)
  time += 2100; await failure.tick(); await failure.ensure()
  assert.equal(failures, 1, 'failed preparation does not loop in background')
  failure.prepare = prepare; await failure.ensure({ retry: true }); assert.equal(failure.phase, 'starting')
  await failure.close()

  const switching = new CompanionManager({ local, presentation, directory: join(root, 'switch/current'), desktop: true, pageURL: manager.pageURL, launch, settings: manager.settings,
    prepare: async target => { await new Promise(resolve => { release = resolve }); return prepare(target) } })
  clearInterval(switching.timer); release = null
  const pending = switching.ensure()
  while (!release) await new Promise(resolve => setImmediate(resolve))
  mode = 'app'; await switching.ensure(); const count = started; release(); await pending
  assert.equal(started, count, 'mode change during preparation prevents late launch'); assert.equal(switching.phase, 'app')
  await switching.close()
  const web = new CompanionManager({ local, presentation, directory, desktop: false, settings: async () => ({ presentationMode: 'auto' }), prepare: () => { throw Error('web cannot prepare native') } })
  clearInterval(web.timer); assert.equal((await web.ensure()).phase, 'app'); await web.close()

  let requests = 0, resolveRetry, rejectRetry
  const remote = new PresentationRemote(async endpoint => {
    if (endpoint === 'visual/get-view') return presentation.snapshot()
    if (endpoint === 'companion/ensure' && requests++ > 0) return new Promise((resolve, reject) => { resolveRetry = resolve; rejectRetry = reject })
    return { phase: 'fallback', canRecover: true, reason: 'fixture unavailable', presentation: presentation.snapshot() }
  }, { getItem: () => null })
  clearInterval(remote.timer); await remote.startup
  const recovery = remote.retry(); assert.equal(remote.retry(), recovery)
  await Promise.resolve(); assert.equal(remote.snapshot().recovering, true)
  rejectRetry(Error('connection lost')); await recovery
  assert.equal(remote.snapshot().recovering, false); assert.equal(remote.snapshot().recoveryError, 'connection lost')
  const recovered = remote.retry(); await Promise.resolve(); resolveRetry({ phase: 'running' }); await recovered
  assert.equal(remote.snapshot().recoveryError, ''); assert.equal(remote.snapshot().companion.phase, 'running'); remote.dispose()

  const render = display => renderToStaticMarkup(React.createElement(PresentationNotice, { display, recover: () => {}, reload: () => {} }))
  const fallback = render({ companion: { phase: 'fallback', canRecover: true, reason: 'fixture unavailable' } })
  assert.match(fallback, /助手已显示在应用内/); assert.match(fallback, /<details>/); assert.match(fallback, /恢复桌面悬浮/)
  assert.doesNotMatch(fallback, /安装命令|重试系统窗口/)
  assert.match(render({ companion: { phase: 'preparing', canRecover: true } }), /disabled/)
  assert.match(render({ companion: { phase: 'starting', canRecover: true } }), /正在打开桌面悬浮/)
  const settings = render({ error: 'fixture settings failure' }); assert.match(settings, /重新同步/); assert.doesNotMatch(settings, /恢复桌面悬浮/)
  const dom = new JSDOM('<div id="root"></div>')
  const savedGlobals = { window: globalThis.window, document: globalThis.document, ResizeObserver: globalThis.ResizeObserver, getComputedStyle: globalThis.getComputedStyle }
  globalThis.window = dom.window; globalThis.document = dom.window.document
  // The notice is a bubble: it measures its text and reads its own animation; jsdom has no layout to observe.
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.getComputedStyle = node => dom.window.getComputedStyle(node)
  const node = dom.window.document.getElementById('root'), ui = createRoot(node)
  let clicks = 0, reloads = 0
  const show = display => flushSync(() => ui.render(React.createElement(PresentationNotice, { display, recover: () => { clicks++ }, reload: () => { reloads++ } })))
  try {
    show({ companion: { phase: 'fallback', canRecover: true, reason: 'fixture missing' } })
    node.querySelector('button').click(); assert.equal(clicks, 1)
    show({ recovering: true, companion: { phase: 'preparing', canRecover: true } })
    node.querySelector('button').click(); assert.equal(clicks, 1, 'disabled recovery cannot dispatch another request')
    assert.match(node.textContent, /正在准备/)
    show({ companion: { phase: 'fallback', canRecover: true }, recoveryError: 'fixture connection failure' })
    assert.equal(node.querySelector('details').open, false, 'technical details stay collapsed')
    assert.match(node.textContent, /fixture connection failure/)
    show({ companion: { phase: 'running' } }); assert.equal(node.textContent, '')
    show({ error: 'fixture settings failure' }); node.querySelector('button').click()
    assert.equal(reloads, 1); assert.equal(clicks, 1, 'settings recovery does not restart the window')
  } finally { flushSync(() => ui.unmount()); Object.assign(globalThis, savedGlobals); dom.window.close() }
  console.log('companion delivery: fresh install, damaged artifact repair, atomic preservation, preparation deduplication, mode change, bounded failure, recovery feedback and setting-specific action passed')
} finally { await rm(root, { recursive: true, force: true }) }
