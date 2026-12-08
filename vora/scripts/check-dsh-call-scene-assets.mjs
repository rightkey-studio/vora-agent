import { normalizeView } from '../packages/dsh-call/visual/preferences.js'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { validateModelManifest } from '../packages/dsh-call/visual/model-manifest.js'
import { DEFAULT_SKIN_ID, SKINS, skinManifest, skinOf } from '../packages/dsh-call/visual/skins.js'

const repository = fileURLToPath(new URL('../', import.meta.url))
const assets = join(repository, 'packages/dsh-call/assets')
const json = async path => JSON.parse(await readFile(path, 'utf8'))
const inventory = await json(join(assets, 'asset-manifest.json'))
const paths = new Set()
for (const entry of inventory.assets) {
  assert.ok(!paths.has(entry.path), `duplicate asset: ${entry.path}`)
  paths.add(entry.path)
  const data = await readFile(join(assets, entry.path))
  assert.equal(data.length, entry.bytes, `asset size: ${entry.path}`)
  assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256, `asset SHA-256: ${entry.path}`)
  if (entry.upstreamGitBlob) assert.equal(createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex'), entry.upstreamGitBlob, `original upstream bytes: ${entry.path}`)
  assert.ok(entry.source || (entry.sourceArchivePath && inventory.modelArchive?.url), `asset provenance: ${entry.path}`)
}
async function files(directory) {
  const result = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) result.push(...await files(path))
    else if (entry.isFile()) result.push(relative(assets, path))
    else assert.fail(`unsupported asset type: ${path}`)
  }
  return result
}
assert.deepEqual((await files(assets)).filter(path => !paths.has(path)).sort(), ['asset-manifest.json', 'companion.html', 'companion.js', 'mobile-renderer.js', 'renderer.js'], 'owned page and generated bundles are verified by the client build check')

assert.deepEqual(SKINS.map(entry => entry.id), ['eva', 'eva-painted'])
assert.equal(skinOf(null).id, DEFAULT_SKIN_ID)
assert.equal(skinOf('../../other').id, DEFAULT_SKIN_ID)
assert.ok(Object.isFrozen(SKINS) && SKINS.every(Object.isFrozen))
const manifest = await json(join(assets, skinOf(DEFAULT_SKIN_ID).manifest))
assert.equal(validateModelManifest(manifest), manifest)
for (const preset of SKINS) {
  assert.equal(normalizeView({ model: preset.id }).model, preset.id)
  const model = await json(join(assets, preset.manifest))
  validateModelManifest(model)
  // A skin is its directory: the registry reads who it is from the manifest and nowhere else.
  assert.deepEqual([preset.id, preset.name, preset.shortName, preset.credit, preset.palette, preset.base, preset.preview], [model.id, model.name, model.shortName, model.credit, model.palette, `sprites/${model.id}/`, `sprites/${model.id}/${model.preview.file}`])
  assert.equal(skinManifest(preset, model), model)
  assert.throws(() => skinManifest(preset, { ...model, id: 'someone-else' }), /角色配置无效：id/)
  const preview = await readFile(join(assets, preset.preview))
  assert.equal(createHash('sha256').update(preview).digest('hex'), model.preview.sha256)
  assert.deepEqual([preview.readUInt32BE(16), preview.readUInt32BE(20)], [model.preview.width, model.preview.height])
  for (const entry of [model.illustration, ...model.actions, ...model.directions, model.transitions]) {
    const data = await readFile(join(assets, dirname(preset.manifest), entry.file))
    assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256)
    const width = entry === model.illustration ? entry.width : model.layout.frameWidth * model.layout.columns
    const height = entry === model.illustration ? entry.height : model.layout.frameHeight * model.layout.rows
    assert.equal(data.readUInt32BE(16), width); assert.equal(data.readUInt32BE(20), height)
  }
}
for (const value of [null, [], {}, { ...manifest, version: 1 }, { ...manifest, type: 'other' }, { ...manifest, actions: {} }, { ...manifest, directions: [] }, { ...manifest, frameDurations: [1] }, { ...manifest, transitionMs: Infinity }, { ...manifest, layout: {} }]) assert.throws(() => validateModelManifest(value), /角色配置无效/)
for (const file of ['../secret.png', '/remote.png', 'https://evil.test/file.png', 'a\\b.png', 'a/%2e%2e/x.png', 'a//b.png', 'a/.hidden.png', 'a/file.png?x', 'wrong.json']) {
  const value = structuredClone(manifest); value.actions[0].file = file
  assert.throws(() => validateModelManifest(value), /角色配置无效/)
}
for (const mutate of [
  v => { delete v.illustration },
  v => { v.smoothing = 'painted' },
  v => { v.id = '../eva' },
  v => { v.shortName = '' },
  v => { v.palette.accent = 'orange' },
  v => { delete v.preview },
  v => { v.preview.height = v.preview.width + 1 },
  v => { v.preview.file = '../preview.png' },
  v => { v.layout.frameHeight = NaN },
  v => { v.layout.frameWidth = 0 },
  v => { v.layout.anchor = [Infinity, 400] },
  v => { v.layout.anchor = [128, 9999] },
  v => { v.illustration.file = '../invalid.png' },
  v => { v.illustration.width = 256 },
  v => { v.actions[1] = v.actions[0] },
  v => { v.actions[0].fps = NaN },
  v => { v.actions[0].sha256 = 'bad' },
  v => { v.directions[0].coordinate = [0,0] },
  v => { v.transitions.coordinates[1] = v.transitions.coordinates[0] },
  v => { v.transitions.coordinates[0] = [99,99] },
]) { const value = structuredClone(manifest); mutate(value); assert.throws(() => validateModelManifest(value), /角色配置无效/) }

// Exercise the real fetch/effect/retry path without owning an audio session or a WebGL context.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:3080/' })
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment', 'Event', 'MouseEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage']) globalThis[key] = dom.window[key]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { CallDock } = await import('../packages/dsh-call/dsh/capsule.js')
const require = createRequire(import.meta.url)
const React = require('react'), { createRoot } = require('react-dom/client'), { act } = React
const sourcePath = join(repository, 'packages/dsh-call/visual/client.source.js')
const built = await build({ stdin: { contents: await readFile(sourcePath, 'utf8') + '\nexport { Experience };', resolveDir: dirname(sourcePath), sourcefile: 'client.source.js' }, bundle: true, write: false, format: 'cjs', external: ['react', 'react-dom', 'radix-ui'] })
let response, starts = 0, releases = 0
const voiceCommands = [], caught = []
const context = {
  module: { exports: {} }, require, console, document, window, HTMLElement, AbortController, crypto, Intl,
  innerWidth: 1200, localStorage, setTimeout, clearTimeout, setInterval, clearInterval,
  addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window),
  fetch: async () => response,
}
runInNewContext(built.outputFiles[0].text, context)
class Boundary extends React.Component {
  constructor(props) { super(props); this.state = { error: false } }
  static getDerivedStateFromError() { return { error: true } }
  componentDidCatch(error) { caught.push(error.message) }
  render() { return this.state.error ? React.createElement('p', null, 'unexpected crash') : this.props.children }
}
const presentationSnapshot = { view: normalizeView(), companion: { characterEnabled: true } }
const voice = Object.freeze({ phase: 'idle' })
const voiceApi = { getSnapshot: () => voice, subscribe: () => () => {} }
for (const name of ['start', 'stop', 'mic', 'mute', 'setAttention', 'control']) voiceApi[name] = () => voiceCommands.push(name)
voiceApi.Dock = props => React.createElement(CallDock, { ...props, state: voiceApi.getSnapshot(), client: { ...voiceApi, inputDevices: async () => [] } })
const runtime = { load: async () => ({ createStage: async ({ onStatus }) => { starts++; onStatus('ready'); return { dispose() { releases++ }, expression() { return true } } } }) }
try {
  for (const failure of [
    { ok: true, json: async () => ({}) },
    { ok: true, json: async () => ({ ...manifest, actions: {} }) },
    { ok: false },
    { ok: true, json: async () => { throw new SyntaxError('invalid JSON') } },
  ]) {
    response = failure
    const root = createRoot(document.getElementById('root'))
    try {
      await act(async () => root.render(React.createElement(Boundary, null, React.createElement(context.module.exports.Experience, {
        voiceApi, runtime, close() {}, rpc: async () => ({ messages: [] }),
        ctx: { callPresentation: { snapshot: () => presentationSnapshot, subscribe: () => () => {}, set: async () => {} }, connection: { rpc: { call: async () => ({ ok: true, value: { enabled: false } }) } } },
      }))))
      assert.equal(document.querySelector('.eva-experience')?.dataset.stage, 'error', 'a broken manifest remains inside the recoverable scene')
      assert.ok(document.querySelector('.eva-model-status[role="alert"]'))
      assert.equal(starts, releases, 'invalid resources never enter the renderer')
      response = { ok: true, json: async () => manifest }
      await act(async () => document.querySelector('.eva-model-status button').click())
      assert.equal(document.querySelector('.eva-experience')?.dataset.stage, 'ready', 'retry recovers after the manifest is repaired')
      assert.equal(document.querySelector('.eva-model-status'), null)
      assert.equal(document.querySelector('.eva-chat-panel'), null, 'chat is hidden by default')
      assert.ok(document.querySelector('.eva-dock .dsh-call-rail'), 'voice controls remain outside the hidden chat panel')
      assert.equal(document.querySelector('input[aria-label="X"], input[aria-label="Y"], button[aria-label="调整 X 轴"], button[aria-label="调整 Y 轴"]'), null, 'position sliders are replaced by direct dragging')
    } finally { await act(async () => root.unmount()) }
    assert.equal(starts, releases, 'recovered stages dispose when closed')
  }
  assert.deepEqual(caught, [], 'resource errors must not reach the React boundary')
  assert.deepEqual(voiceCommands, [], 'failure, retry and teardown never control voice')
} finally { dom.window.close() }
console.log('Sprite assets: integrity inventory, strict manifest rejection and four React retry recoveries passed')
