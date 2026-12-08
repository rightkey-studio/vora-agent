import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm, mkdir, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import { createHash } from 'node:crypto'
import { PresentationRemote } from '../packages/dsh-call/dsh/presentation-remote.js'
import { PresentationStore } from '../packages/dsh-call/dsh/presentation-store.js'
import { CompanionManager, verifyCompanion, SOURCE } from '../packages/dsh-call/companion/manager.js'
import { decodeMessage } from '../packages/dsh-call/companion/protocol.js'

const directory = await mkdtemp(join(tmpdir(), 'call-companion-check-'))
try {
 const companionSource = await readFile(join(import.meta.dirname, '../packages/dsh-call/companion/client.source.js'), 'utf8')
 const stylesSource = await readFile(join(import.meta.dirname, '../packages/dsh-call/dsh/styles.js'), 'utf8')
 const nativeSource = await readFile(join(import.meta.dirname, '../packages/dsh-call/companion/native/Companion.swift'), 'utf8')
 const buildSource = await readFile(join(import.meta.dirname, '../packages/dsh-call/companion/build.js'), 'utf8')
 assert.match(companionSource, /CallCapsule/)
 assert.match(companionSource, /phaseLabel/)
 assert.match(companionSource, /MessageBubble/)
 assert.match(companionSource, /useLiveTranscript\(voice\)/)
 assert.match(companionSource, /id: 'main'/)
 assert.match(companionSource, /type: 'main'/)
 assert.match(companionSource, /pointer\(x, y, inside\)/)
 assert.match(companionSource, /data-pointer-hover/)
 assert.match(companionSource, /requestAnimationFrame\(updateHover\)/)
 assert.match(companionSource, /var\(--call-wash\)/)
 assert.doesNotMatch(companionSource + stylesSource, /#303746|#6879af|inset 0 1px 0/)
 assert.match(companionSource, /bridgeHover\(target, x, y\)/)
 assert.doesNotMatch(companionSource, /\[title\]|title:/)
 assert.match(companionSource, /viewport\(roomTop, roomSide, top, right, bottom, left\)/)
 assert.match(companionSource, /\.companion \.dsh-call-controls\{[^}]*opacity:0;visibility:hidden;pointer-events:none/)
 assert.match(companionSource, /\.companion\[data-pointer-inside=true\] \.dsh-call-controls/)
 assert.match(companionSource, /\.dsh-call-control\[data-pointer-hover=true\]:not\(:disabled\)/)
 assert.match(companionSource, /look: \{ model: presentation\.view\?\.model/)
 assert.match(companionSource, /menu\(\) \{ setMenu\(true\) \}, dismiss\(\) \{ setMenu\(false\) \}/)
 assert.match(nativeSource, /window\.DSHCompanion\?\.menu\(\)/)
 assert.match(nativeSource, /addGlobalMonitorForEvents[\s\S]*window\.DSHCompanion\?\.dismiss\(\)/)
 assert.doesNotMatch(nativeSource, /popUpContextMenu/)
 assert.match(companionSource, /\[role=menu\]/)
 assert.match(companionSource, /\[role=slider\]/)
 assert.match(companionSource, /synced = generation !== ''/)
 assert.match(companionSource, /padding:10px 10px 40px/)
 assert.match(stylesSource, /\.dsh-call-message-layer\{position:absolute;top:calc\(220px - var\(--call-character-height/)
 assert.match(stylesSource, /\.dsh-message-text\[data-tail=true\]\{flex-direction:column-reverse/)
 assert.doesNotMatch(stylesSource, /line-clamp|\[title\]::after/)
 assert.match(stylesSource, /\.dsh-call-tip\{[^}]*transform-origin:var\(--radix-tooltip-content-transform-origin\)/)
 assert.match(nativeSource, /300 \* scale \+ 120 \+ roomTop/)
 assert.match(nativeSource, /max\(260, 240 \* scale \+ 20\) \+ roomSide \* 2/)
 assert.match(nativeSource, /window\.DSHCompanion\?\.viewport\(/)
 assert.match(nativeSource, /frame\.maxY - box\.height - bubbleRoom/)
 assert.match(nativeSource, /body\.contains\(point\) \|\| rectangles\.contains/)
 assert.match(nativeSource, /\["x": body\.minX, "y": body\.minY/)
 assert.match(nativeSource, /centerX = panel\.frame\.midX/)
 assert.doesNotMatch(nativeSource, /setContentSize/)
 assert.match(nativeSource, /pressedMouseButtons & 1 != 0 \{ fitPending = true \}/)
 assert.match(nativeSource, /fitPending && NSEvent\.pressedMouseButtons & 1 == 0/)
 assert.match(companionSource, /voice\/start' \|\| endpoint === 'voice\/attention' \? 25000 : 5000/)
 assert.doesNotMatch(companionSource, /dsh-call-scale-value|nesw-resize|data-dragging|dsh-call-scale-panel\{top:auto/)
 assert.match(companionSource, /tone: 'error', role: 'alert' \}, failure \|\| null/)
 assert.doesNotMatch(companionSource, /className: 'status'/)
 assert.doesNotMatch(companionSource, /className: 'status', onClick/)
 assert.match(companionSource, /hint = inside && !menuOpen && statusVisible/)
assert.match(companionSource, /\.companion \.dsh-call-message-layer\{top:var\(--head-top/)
assert.match(companionSource, /:is\(\.dsh-message-bubble,\.dsh-call-menu\)\{background:var\(--call-bg\)/)
 assert.doesNotMatch(companionSource, /\.companion:is\(:hover/)
 assert.doesNotMatch(companionSource, /\.companion \.dsh-call-surface:hover/)
 assert.doesNotMatch(companionSource, /\.companion \.dsh-call-scale:hover/)
 assert.doesNotMatch(companionSource, /\.companion \.dsh-call-control:hover/)
 assert.doesNotMatch(companionSource, /\.companion \.status:hover/)
 assert.doesNotMatch(companionSource, /@media\(hover:none\)/)
 assert.match(nativeSource, /panel\.frame\.height - row\[1\] - row\[3\]/)
 assert.match(nativeSource, /point\.y - panel\.frame\.minY/)
 assert.match(nativeSource, /DSHCompanion\?\.pointer/)
 assert.match(nativeSource, /reloadIgnoringLocalCacheData/)
 assert.match(buildSource, /'--options', 'runtime'/)
 const store = await new PresentationStore(join(directory, 'presentation.json')).load()
 assert.equal(store.snapshot().initialized, false)
 const legacy = { view: { model: 'eva', scale: 1.3, tracking: false, action: 'smile' }, appPosition: { x: .2, y: .4 }, appScale: 1.24 }
 const saved = await store.update({ migrate: true, patch: legacy })
 assert.equal(saved.revision, 1); assert.equal(saved.view.tracking, false); assert.equal(saved.appScale, 1.24)
 const first = await readFile(store.file, 'utf8')
 await store.update({ migrate: true, patch: { view: { model: 'eva' } } })
 assert.equal(await readFile(store.file, 'utf8'), first)
 await assert.rejects(store.update({ expectedRevision: 0, patch: { view: {} } }), /已更新/)
 await Promise.all([store.update({ patch: { view: { motion: false } } }), store.update({ patch: { appPosition: { x: .8, y: .1 } } })])
 assert.equal(store.snapshot().view.motion, false); assert.equal(store.snapshot().view.tracking, false)
 assert.equal((await new PresentationStore(store.file).load()).snapshot().appPosition.x, .8)
 await assert.rejects(store.update({ patch: { apiKey: 'invalid' } }), /未知/)
 const hash = bytes => createHash('sha256').update(bytes).digest('hex')
 const binaryDirectory = join(directory, 'binary'), binary = join(binaryDirectory, 'DSHCallCompanion'), manifestFile = join(binaryDirectory, 'manifest.json')
 await mkdir(binaryDirectory)
 await writeFile(binary, 'fixture binary', { mode: 0o700 })
 const manifest = { protocol: 'companion/1', arch: process.arch, sourceHash: hash(await readFile(SOURCE)), binaryHash: hash(await readFile(binary)) }
 const saveManifest = async patch => writeFile(manifestFile, JSON.stringify({ ...manifest, ...patch }))
 await saveManifest({}); assert.equal(await verifyCompanion(binaryDirectory), binary)
 await saveManifest({ protocol: 'companion/9' }); await assert.rejects(verifyCompanion(binaryDirectory), /协议不匹配/)
 await saveManifest({ arch: 'wrong' }); await assert.rejects(verifyCompanion(binaryDirectory), /架构不匹配/)
 await saveManifest({ sourceHash: 'changed' }); await assert.rejects(verifyCompanion(binaryDirectory), /源码已更新/)
 await saveManifest({ binaryHash: 'changed' }); await assert.rejects(verifyCompanion(binaryDirectory), /二进制校验失败/)
 await saveManifest({}); await chmod(binary, 0o600); await assert.rejects(verifyCompanion(binaryDirectory), /执行权限/)

 const browserStore = await new PresentationStore(join(directory, 'browser-presentation.json')).load()
 const keys = new Map([['eva-immersive-view-v1', JSON.stringify(legacy.view)], ['dsh-call-position', JSON.stringify(legacy.appPosition)], ['dsh-call-character-scale', JSON.stringify(legacy.appScale)]])
 const browserStorage = { getItem: key => keys.get(key) ?? null, removeItem: key => keys.delete(key) }
 let external = null, releaseWrite = null, delayWrite = false
 const rpc = async (endpoint, payload) => {
   if (endpoint === 'visual/get-view') return browserStore.snapshot()
   if (endpoint === 'visual/set-view') { if (delayWrite) await new Promise(resolve => { releaseWrite = resolve }); return browserStore.update(payload) }
   if (endpoint === 'companion/state' || endpoint === 'companion/ensure') return { phase: 'running', presentation: external || browserStore.snapshot() }
   throw Error('unexpected ' + endpoint)
 }
 const remote = new PresentationRemote(rpc, browserStorage); clearInterval(remote.timer)
 await remote.startup; assert.equal(keys.size, 0, 'legacy keys clear only after verified readback')
 keys.set('eva-immersive-view-v1', JSON.stringify({ model: 'unknown' }))
 const second = new PresentationRemote(rpc, browserStorage); clearInterval(second.timer); await second.startup
 assert.equal(second.snapshot().view.model, 'eva'); assert.equal(keys.size, 1, 'initialized target does not consume another legacy copy')
 second.dispose()
 external = { ...browserStore.snapshot(), revision: 0, appScale: .5 }
 await remote.refresh(); assert.equal(remote.snapshot().appScale, 1.24, 'old companion preference snapshot rejected')
 delayWrite = true
 const pending = remote.set({ appScale: 1.4 }); await Promise.resolve()
 external = { ...browserStore.snapshot(), revision: 5, appScale: .7 }
 await remote.refresh(); assert.equal(remote.snapshot().appScale, 1.24, 'external snapshot cannot overwrite a pending local save')
 releaseWrite(); await pending; assert.equal(remote.snapshot().appScale, 1.4)
 external = { ...browserStore.snapshot(), revision: 5, appScale: .7 }
 await remote.refresh(); assert.equal(remote.snapshot().appScale, .7, 'native preference changes sync back to app')
 remote.dispose()
 const retainedKeys = new Map([['eva-immersive-view-v1', JSON.stringify(legacy.view)]])
 const mismatch = new PresentationRemote(async (endpoint, payload) => endpoint === 'visual/get-view' ? { ...browserStore.snapshot(), initialized: false } : endpoint === 'visual/set-view' ? browserStore.snapshot() : { phase: 'app' }, { getItem: key => retainedKeys.get(key), removeItem: key => retainedKeys.delete(key) })
 clearInterval(mismatch.timer); await mismatch.startup; assert.equal(retainedKeys.size, 1, 'failed readback cannot clear legacy settings'); mismatch.dispose()

 let time = 100000, starts = 0, operations = [], openRequests = 0, children = []
 let run = null
 const local = { state: () => ({ state: { phase: run ? 'active' : 'idle' }, run, events: [{ type: 'question' }] }), async handle(endpoint) { operations.push(endpoint); if (endpoint === 'voice/start') run = { callId: 'fake', runtimeRevision: 2, epoch: 1 }; if (endpoint === 'voice/devices') return [{ deviceId: 'built-in', label: '内置麦克风' }]; return this.state() } }
 function launch() {
  const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.messages = []
  child.stdin.on('data', bytes => child.messages.push(...bytes.toString().trim().split('\n').map(JSON.parse)))
  child.kill = () => { child.emit('exit', 1) }
  children.push(child); starts++; return child
 }
 const manager = new CompanionManager({ local, presentation: store, directory, pageURL: 'http://127.0.0.1:19991/dsh-call-visual/assets/companion.html', settings: async () => ({ characterEnabled: true, presentationMode: 'auto' }), desktop: true, launch, verify: async () => '/fake/companion', now: () => time, openUI: () => { openRequests++ } })
 clearInterval(manager.timer)
 await manager.ensure(); let child = children.at(-1)
 const incoming = body => child.stdout.write(JSON.stringify({ protocol: 'companion/1', ...body }) + '\n')
 incoming({ type: 'hello' }); incoming({ type: 'ready' })
 assert.equal(manager.state().phase, 'running')
 incoming({ type: 'main' })
 assert.equal(openRequests, 1, 'the DSH logo opens the main Harness window directly')
 assert.equal(manager.state().uiRequest, null, 'opening the main Harness window does not request immersive mode')
 const snapshot = child.messages.find(message => message.type === 'snapshot')
 assert.deepEqual(snapshot.voice.events, [], 'native never receives question events')
 assert.equal(snapshot.voice.surfaceId, undefined)
 const control = { id: '1', endpoint: 'voice/start', generation: manager.generation, run: null, payload: { attention: 'listening' } }
 await Promise.all([manager.control(control), manager.control(control)])
 assert.deepEqual(operations, ['voice/start'], 'duplicate command executes once')
 await manager.control({ ...control, id: '2', endpoint: 'voice/mute' })
 assert.deepEqual(operations, ['voice/start'], 'old run cannot toggle a new call')
 await manager.control({ ...control, id: '3', endpoint: 'voice/attach', run })
 assert.deepEqual(operations, ['voice/start'])
 assert.equal(child.messages.at(-2).ok, false)
 await manager.control({ ...control, id: '4', endpoint: 'voice/mute', run, payload: {} })
 assert.deepEqual(operations, ['voice/start', 'voice/mute'])
 manager.publish(); assert.equal(operations.length, 2, 'missing receipt does not replay control')
 await manager.control({ ...control, id: '5', endpoint: 'voice/devices', run, payload: {} })
 assert.deepEqual(child.messages.at(-2).value, [{ deviceId: 'built-in', label: '内置麦克风' }], 'device enumeration keeps its array response across the native bridge')
 await manager.requestUI(); const request = manager.state().uiRequest
 assert.equal(openRequests, 2)
 assert.throws(() => manager.ack({ ...request, clientId: 'one', stage: 'open' }), /顺序/)
 manager.ack({ ...request, clientId: 'one', stage: 'claim' })
 assert.throws(() => manager.ack({ ...request, clientId: 'two', stage: 'claim' }), /另一个/)
 manager.ack({ ...request, clientId: 'one', stage: 'open' })
 assert.equal(child.messages.at(-1).visible, false, 'confirmed immersive entry hides the system companion')
 manager.heartbeat({ clientId: 'one', immersive: false })
 assert.equal(child.messages.at(-1).visible, true)
 await manager.requestUI(); time += 16000; await manager.tick()
 assert.equal(manager.state().uiRequest, null)
 for (let index = 0; index < 3; index++) {
   child.kill(); if (index < 2) { await manager.ensure(); child = children.at(-1) }
 }
 assert.equal(manager.state().phase, 'blocked'); assert.equal(starts, 3)
 await manager.ensure(); assert.equal(starts, 3)
 await manager.ensure({ retry: true }); assert.equal(starts, 4)
 // An operation already accepted by the old child may finish after replacement. Its receipt belongs only to that child.
 child = children.at(-1); incoming({ type: 'hello' }); incoming({ type: 'ready' })
 let releaseControl
 const handle = local.handle
 local.handle = async () => { await new Promise(resolve => { releaseControl = resolve }); return local.state() }
 const delayed = manager.control({ id: '1', endpoint: 'voice/mute', generation: manager.generation, run })
 child.kill(); await manager.ensure({ retry: true }); child = children.at(-1)
 incoming({ type: 'hello' }); incoming({ type: 'ready' })
 const receipts = child.messages.filter(message => message.type === 'receipt').length
 releaseControl(); await delayed
 assert.equal(child.messages.filter(message => message.type === 'receipt').length, receipts, 'new child cannot receive old control receipt')
 local.handle = handle
 await manager.close(); assert.equal(manager.process, null)

 const webOnly = new CompanionManager({ local, presentation: store, directory, pageURL: manager.pageURL, desktop: false, settings: async () => ({ presentationMode: 'auto', characterEnabled: true }), launch })
 clearInterval(webOnly.timer); const webState = await webOnly.ensure()
 assert.equal(webState.phase, 'app', 'Web always uses the in-app floating surface')
 assert.equal(webState.systemAvailable, false)
 await webOnly.close()
 const webSystemRequest = new CompanionManager({ local, presentation: store, directory, pageURL: manager.pageURL, desktop: false, settings: async () => ({ presentationMode: 'system', characterEnabled: true }), launch })
 clearInterval(webSystemRequest.timer); const unsupported = await webSystemRequest.ensure()
 assert.equal(unsupported.phase, 'app')
 assert.match(unsupported.reason, /当前桌面版本暂不支持/)
 await webSystemRequest.close()

 const failed = new CompanionManager({ local, presentation: store, directory, pageURL: manager.pageURL, desktop: true, settings: manager.settings, verify: manager.verify, launch })
 clearInterval(failed.timer); await failed.ensure(); const failedChild = children.at(-1)
 failedChild.emit('error', Error('spawn fixture failure'))
 assert.equal(failed.process, null); assert.equal(failed.phase, 'fallback'); assert.match(failed.reason, /spawn fixture failure/)
 await failed.close()
 let releaseVerify, mode = 'system'
 const switching = new CompanionManager({ local, presentation: store, directory, pageURL: manager.pageURL, desktop: true, settings: async () => ({ presentationMode: mode, characterEnabled: true }), verify: () => new Promise(resolve => { releaseVerify = resolve }), launch })
 clearInterval(switching.timer)
 const starting = switching.ensure(); await Promise.resolve(); mode = 'app'; await switching.ensure()
 const launchCount = starts; releaseVerify('/fake/companion'); await starting
 assert.equal(starts, launchCount, 'late verification cannot launch a disabled system window'); await switching.close()
 assert.throws(() => decodeMessage('{"protocol":"companion/9"}'), /协议/)
 assert.throws(() => decodeMessage('x'.repeat(1048577)), /限制/)
 await writeFile(store.file, '{broken')
 await assert.rejects(new PresentationStore(store.file).load())
 console.log('call companion: verified migration/readback, native preference sync, binary/protocol/architecture rejection, observer ownership, delayed/duplicate/stale controls, UI leases, spawn failure, crash circuit and cleanup passed')
} finally { await rm(directory, { recursive: true, force: true }) }
