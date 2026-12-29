import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { resolveCheckEnvironment } from './run-checks.mjs'

const directory = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-check-environment-')))
const root = join(directory, 'release/runtime/node_modules/@deepseek-ai/dsh')
const llm = join(root, '../dsh-llm')
const writePackage = (path, value) => { mkdirSync(path, { recursive: true }); writeFileSync(join(path, 'package.json'), JSON.stringify(value)) }
try {
  writePackage(root, { name: '@deepseek-ai/dsh', version: '0.1.5-rc.2' })
  writePackage(llm, { name: '@deepseek-ai/dsh-llm', version: '0.1.5-rc.2', main: 'index.js' })
  writeFileSync(join(llm, 'index.js'), '')
  const home = join(directory, 'home'), links = join(home, '.dsh/profiles/web/node_modules/@deepseek-ai')
  mkdirSync(links, { recursive: true })
  symlinkSync(root, join(links, 'dsh'), process.platform === 'win32' ? 'junction' : 'dir')
  const options = { home, env: { PATH: process.env.PATH }, nodeVersion: process.version.slice(1) }
  const detected = resolveCheckEnvironment(options)
  assert.equal(detected.root, root, 'default discovery follows the Web profile link without starting a Host')
  assert.equal(detected.node, realpathSync(process.execPath))
  assert.equal(detected.env.DSH_RUNTIME_ROOT, root)
  assert.equal(detected.env.PATH.split(delimiter)[0], dirname(detected.node))
  assert.equal(execFileSync('node', ['--version'], { env: detected.env, encoding: 'utf8' }).trim(), process.version, 'nested node commands inherit the selected executable')
  const explicit = { ...options, env: { ...options.env, DSH_RUNTIME_ROOT: root, DSH_CHECK_NODE: process.execPath } }
  assert.equal(resolveCheckEnvironment(explicit).root, root)
  for (const invalid of ['relative', join(directory, 'missing')]) {
    assert.throws(() => resolveCheckEnvironment({ ...options, env: { DSH_RUNTIME_ROOT: invalid } }), /检查环境/)
  }
  assert.throws(() => resolveCheckEnvironment({ ...explicit, nodeVersion: '0.0.0' }), /要求 Node 0.0.0/)
  assert.throws(() => resolveCheckEnvironment({ ...options, env: { DSH_RUNTIME_ROOT: root, DSH_CHECK_NODE: 'node' } }), /绝对路径/)
  writePackage(root, { name: '@deepseek-ai/dsh', version: '0.2.0-rc.2' })
  assert.throws(() => resolveCheckEnvironment(options), /Desktop 检查/)
  writePackage(root, { name: '@deepseek-ai/dsh', version: '0.1.5-rc.2' })
  writePackage(llm, { name: '@deepseek-ai/dsh-llm', version: '0.2.0-rc.2', main: 'index.js' })
  assert.throws(() => resolveCheckEnvironment(options), /版本.*不一致/)
  rmSync(llm, { recursive: true })
  assert.throws(() => resolveCheckEnvironment(options), /指定 Runtime 无法解析官方模型服务/)
  const rejected = spawnSync(process.execPath, ['scripts/run-checks.mjs', 'check:context'], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, DSH_RUNTIME_ROOT: join(directory, 'missing') }, encoding: 'utf8' })
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /检查环境：找不到官方 Web Runtime/)
  assert.doesNotMatch(rejected.stdout, /[Cc]ontext modules.*passed/, 'invalid configuration is rejected before product tests')
  console.log('check environment passed: profile discovery, inherited Node, explicit overrides, missing runtime, version mismatch and early rejection')
} finally { rmSync(directory, { recursive: true, force: true }) }
