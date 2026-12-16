// Storage and Codex discovery must work before the Desktop can register plugin RPCs.
import assert from 'node:assert/strict'
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { findCodex } from '../packages/dsh-assistant/core/codex/discovery.js'
import { PresentationStore } from '../packages/dsh-call/dsh/presentation-store.js'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora desktop ')))
process.env.DSH_PLUGINS_HOME = join(root, 'plugins')
const windows = process.platform === 'win32'
try {
  const { ensureAssistantHome } = await import('../packages/dsh-assistant/dsh/config.js')
  const { ensureWorkbenchRoot } = await import('../packages/dsh-workbench/dsh/model/location.js')
  const { ensureContentRoot, ensureOwnedDirectory } = await import('../packages/dsh-content/dsh/config.js')
  const { loadSessionState, saveSessionState } = await import('../packages/dsh-content/dsh/social-session-state.js')
  const { readHomeConfig } = await import('../packages/dsh-home/dsh/home.js')
  const linked = join(root, 'linked')
  mkdirSync(linked)
  symlinkSync(linked, process.env.DSH_PLUGINS_HOME, windows ? 'junction' : 'dir')
  for (const ensure of [ensureAssistantHome, ensureWorkbenchRoot, ensureContentRoot]) assert.throws(() => ensure())
  rmSync(process.env.DSH_PLUGINS_HOME)
  for (const ensure of [ensureAssistantHome, ensureWorkbenchRoot, ensureContentRoot]) {
    const path = ensure()
    assert(lstatSync(path).isDirectory())
    if (!windows) chmodSync(path, 0o755)
    assert.equal(ensure(), path)
    if (!windows) assert.equal(lstatSync(path).mode & 0o777, 0o700)
  }
  const content = ensureContentRoot()
  const state = { version: 1, account: null, confirmedAt: 1, pause: null }
  saveSessionState(content, 'test', state)
  state.confirmedAt++
  saveSessionState(content, 'test', state)
  assert.deepEqual(loadSessionState(content, 'test').value, state)
  const profile = join(content, 'bad')
  symlinkSync(linked, profile, windows ? 'junction' : 'dir')
  assert.throws(() => ensureOwnedDirectory(profile))
  assert.throws(() => loadSessionState(content, 'bad'))
  const config = join(content, 'config.json')
  writeFileSync(config, '{"home":{"enabled":true}}', { mode: 0o600 })
  assert.deepEqual(await readHomeConfig(config), { enabled: true })
  if (!windows) {
    chmodSync(config, 0o644)
    await assert.rejects(readHomeConfig(config))
    chmodSync(join(content, 'test', 'dsh-auth-state.json'), 0o644)
    assert.throws(() => loadSessionState(content, 'test'))
  }
  const file = join(root, 'presentation.json')
  const saved = await new PresentationStore(file).update({ patch: { appScale: 1.5 } })
  assert.deepEqual((await new PresentationStore(file).load()).snapshot(), saved)

  const bin = join(root, 'OpenAI', 'Codex', 'bin')
  const env = { LOCALAPPDATA: root, PATH: ['relative', root].join(delimiter) }
  const program = path => writeFileSync(path, '', { mode: 0o755 })
  program(join(root, 'codex.cmd'))
  mkdirSync(join(bin, '.staging-test'), { recursive: true })
  program(join(bin, '.staging-test', 'codex.exe'))
  assert.equal(findCodex({ env, platform: 'win32' }).found, false)
  mkdirSync(join(bin, 'build'))
  const exe = join(bin, 'build', 'codex.exe')
  program(exe)
  assert.deepEqual(findCodex({ env, platform: 'win32' }), { found: true, path: exe, source: 'app' })
  assert.equal(findCodex({ env, platform: 'win32', appLocations: [] }).found, false)
  const vendor = join(root, 'node_modules', '@openai', 'codex', 'vendor', process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc', 'codex')
  mkdirSync(vendor, { recursive: true })
  program(join(vendor, 'codex.exe'))
  assert.equal(findCodex({ env: { Path: root }, platform: 'win32' }).path, join(vendor, 'codex.exe'))
  assert.equal(findCodex({ env, platform: 'win32' }).path, exe)
  assert.equal(findCodex({ env, platform: 'darwin', appLocations: [exe] }).path, exe)
  for (const [platform, name] of [['win32', 'codex.exe'], ['darwin', 'codex']]) {
    const path = join(root, name)
    program(path)
    assert.deepEqual(findCodex({ env, platform }), { found: true, path, source: 'path' })
  }
  console.log('Desktop plugin storage and Codex discovery passed on ' + process.platform)
} finally {
  rmSync(root, { recursive: true, force: true })
}
