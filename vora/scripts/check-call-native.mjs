import { randomUUID, createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
const origin = process.argv[2]
if (origin !== 'http://127.0.0.1:19391') throw Error('此检查仅接受专属模拟预览端口 19391')
const out = resolve(import.meta.dirname, '../output/companion-isolation'), results = []
const get = async () => (await fetch(origin + '/metrics')).json()
const action = async (name, extra = {}) => (await fetch(origin + '/fixture', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: name, ...extra }) })).json()
const rpc = async (endpoint, payload = {}) => {
 const value = await (await fetch(origin + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ namespace: '/dsh-call', endpoint, payload }) })).json()
 assert.equal(value.ok, true, value.error?.message); return value.value
}
async function until(test, timeout = 10000) {
 const start = Date.now()
 while (Date.now() - start < timeout) { const value = await get(); if (test(value)) return value; await new Promise(resolve => setTimeout(resolve, 100)) }
 throw Error('native acceptance timeout')
}
async function evaluate(script) {
 const requestId = randomUUID()
 const wrapped = `JSON.stringify({ requestId: ${JSON.stringify(requestId)}, result: eval(${JSON.stringify(script)}) })`
 await action('native-test', { test: { script: wrapped } })
 const result = await until(value => { try { return JSON.parse(value.nativeTest?.testResult).requestId === requestId } catch { return false } })
 return JSON.parse(result.nativeTest.testResult).result
}
const before = await get()
assert.ok(before.directory.startsWith(out + '/voice-ui-preview-'))
assert.equal(before.autoListen, false); assert.equal(before.phase, 'idle')
await until(value => value.companion.phase === 'running' && value.nativeMetrics?.renderedFrames > 30)
assert.ok(before.surfaceId, 'a real test page must own the sole question surface')
const surface = before.surfaceId
assert.equal(await evaluate(`const prior = window.DSHCompanion.diagnostics(); window.DSHCompanion.receive({ protocol: 'companion/1', type: 'snapshot', generation: prior.generation, sequence: prior.sequence - 1 }); window.DSHCompanion.diagnostics().sequence === prior.sequence`), true, 'old snapshot ignored before reading its payload')
await evaluate(`document.querySelector('[aria-label="开始通话"]').click(); 'start'`)
await until(value => value.phase === 'active' && value.providerCreated === before.providerCreated + 1)
await action('speak')
await until(value => value.nativeMetrics?.mouth > .02)
results.push('actual WKWebView sprite and playback talk render')
await evaluate(`document.querySelector('[aria-label="静音助理声音"]').click(); 'mute'`)
await until(value => value.muted === true)
await evaluate(`document.querySelector('[aria-label="禁用麦克风输入"]').click(); 'microphone'`)
await until(value => value.micOff === true)
await evaluate(`document.querySelector('[aria-label="启用麦克风"]').click(); 'microphone-on'`)
await until(value => value.micOff === false)
const muteCommands = (await get()).muteCommands
await action('drop-receipts')
await evaluate(`document.querySelector('[aria-label="取消静音"]').click(); 'lost-receipt-mute'`)
await until(value => value.muted === false)
await new Promise(resolve => setTimeout(resolve, 6000))
assert.match(await evaluate(`window.DSHCompanion.diagnostics().commandError`), /回执未收到/)
assert.match(await evaluate(`document.body.textContent`), /核对当前状态/)
assert.equal((await get()).muteCommands, muteCommands + 1, 'missing receipt cannot replay a toggle')
assert.equal((await get()).muted, false)
await action('restore-receipts')
await evaluate(`document.querySelector('[aria-label="回到聆听模式"]').click(); 'listen'`)
await until(value => value.attention === 'listening')
await evaluate(`document.querySelector('[aria-label="进入连续对话"]').click(); 'conversation'`)
await until(value => value.attention === 'conversation')
results.push('old snapshot rejected; lost receipt reads current state and never replays; listening controls share voice owner')
await action('speak')
for (const id of ['idle', 'talk', 'happy', 'smile', 'angry', 'sad', 'acknowledge', 'question']) {
 await rpc('visual/set-view', { patch: { view: { action: id } } })
 await until(value => value.nativeMetrics?.action === id)
 await action('native-test', { test: { action: 'snapshot', path: join(out, 'native-' + id + '.png') } })
 await new Promise(resolve => setTimeout(resolve, 500))
}
const hashes = await Promise.all(['happy', 'sad', 'angry'].map(async id => createHash('sha256').update(await readFile(join(out, 'native-' + id + '.png'))).digest('hex')))
assert.equal(new Set(hashes).size, 3, 'distinct action snapshots must differ')
await rpc('visual/set-view', { patch: { view: { action: 'idle' } } })
results.push('eight sprite actions switch during one mock voice instance')
let value = await get()
assert.equal(value.mediaCreated, before.mediaCreated + 1); assert.equal(value.activeProviders, 1); assert.equal(value.surfaceId, surface)
await action('visual-off'); await rpc('companion/ensure')
await new Promise(resolve => setTimeout(resolve, 500)); value = await get()
assert.equal(value.phase, 'active'); assert.equal(value.mediaCreated, before.mediaCreated + 1)
await action('visual-on'); await rpc('companion/ensure')
await until(value => value.nativeMetrics?.renderedFrames > 30)
results.push('visual off/on preserves audio and native question lease owner')
let generation = (await get()).companion.generation
await action('native-crash')
await until(value => value.companion.generation !== generation && value.companion.phase === 'running' && value.nativeMetrics?.renderedFrames > 30, 10000)
value = await get(); assert.equal(value.mediaCreated, before.mediaCreated + 1); assert.equal(value.phase, 'active'); assert.equal(value.surfaceId, surface)
results.push('native crash/restart preserves voice and question ownership')
generation = (await get()).companion.generation
await action('native-test', { test: { action: 'terminate-page' } })
await until(value => value.companion.generation !== generation && value.companion.phase === 'running' && value.nativeMetrics?.renderedFrames > 30, 10000)
assert.equal((await get()).phase, 'active')
results.push('page termination/restart preserves voice')
await action('asset-fail'); await rpc('companion/ensure', { retry: true })
let fallback
const start = Date.now()
do {
 fallback = JSON.parse(await evaluate(`JSON.stringify({ fallback: !!document.querySelector('.orb'), controls: document.querySelectorAll('button').length })`))
 if (fallback.fallback && fallback.controls > 0) break
} while (Date.now() - start < 10000)
assert.equal(fallback.fallback, true); assert.ok(fallback.controls > 0)
value = await get(); assert.equal(value.phase, 'active'); assert.equal(value.mediaCreated, before.mediaCreated + 1)
await action('asset-restore'); await rpc('companion/ensure', { retry: true })
await until(value => value.nativeMetrics?.renderedFrames > 30)
results.push('resource failure keeps simple native control surface and active voice')
await evaluate(`window.DSHCompanion.stop(); 'stop'`)
await until(value => value.phase === 'idle' && value.activeProviders === 0)
await mkdir(out, { recursive: true })
await writeFile(join(out, 'native-acceptance.json'), JSON.stringify({ results, baseline: { mediaCreated: before.mediaCreated, providerCreated: before.providerCreated }, final: await get() }, null, 2))
console.log('native acceptance passed: ' + results.join('; '))
