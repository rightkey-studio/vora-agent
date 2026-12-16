/** Check the staged plugin files and Node resolution independently of Host startup. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { preinstalled } from '../profile/generate.mjs'

const build = join(import.meta.dirname, 'build.mjs')
const modules = resolve(import.meta.dirname, '../../node_modules')
const json = path => JSON.parse(readFileSync(path))
const probe = `
  import assert from 'node:assert/strict'
  import { createRequire } from 'node:module'
  import { join } from 'node:path'
  const root = join(process.cwd(), 'node_modules')
  const { plugins } = createRequire(import.meta.url)('./node_modules/@dsh-plugins/inventory.json')
  for (const name of plugins) {
    const entry = await import(name)
    assert.equal(typeof entry.apply, 'function')
    if (name.endsWith('/dsh-call')) {
      assert.deepEqual(entry.inject, ['connection', 'webServer', 'tools'])
      assert.equal(await entry.apply(), undefined)
    }
  }
  const local = path => createRequire(join(root, '@dsh-plugins', path, 'package.json'))('undici/package.json').version
  assert.equal(local('dsh-news'), '8.11.2')
  assert.equal(local('node_modules/cheerio'), '7.29.1')
`

for (const [platform, target] of [['mac-arm64', 'darwin-arm64'], ['win-x64', 'win32-x64']]) {
  test('stages only the ' + platform + ' Host plugins and resolves both undici versions', t => {
    if (process.platform === 'win32' && platform === 'mac-arm64') return t.skip('macOS file modes and signatures require the Mac build')
    const runtime = mkdtempSync(join(tmpdir(), 'vora-plugin-test-'))
    t.after(() => rmSync(runtime, { recursive: true, force: true, maxRetries: 5 }))
    execFileSync(process.execPath, [build, runtime, platform])
    const profile = join(runtime, 'profile')
    const scope = join(profile, 'node_modules/@dsh-plugins')
    const inventory = json(join(scope, 'inventory.json'))
    assert.deepEqual(inventory.plugins, preinstalled)
    assert.equal(inventory.target, target)
    for (const name of preinstalled) {
      const dir = join(profile, 'node_modules', name)
      const manifest = json(join(dir, 'package.json'))
      assert.ok(manifest.license)
      assert.equal(manifest.dsh.client, undefined)
      assert.equal(manifest.exports['./client'], undefined)
      assert.ok(!existsSync(join(dir, 'dsh/client.js')))
    }
    const native = join(scope, 'dsh-content/native')
    for (const key of ['binaries', 'content-parse']) {
      assert.deepEqual(readdirSync(join(native, key)).filter(f => f !== 'THIRD_PARTY_NOTICES.txt'), [target])
    }
    assert.ok(!existsSync(join(scope, 'node_modules/@deepseek-ai')))
    const run = () => execFileSync(process.execPath, ['--no-global-search-paths', '--input-type=module', '-e', probe], {
      cwd: profile, stdio: 'pipe',
      env: { HOME: runtime, USERPROFILE: runtime, DSH_HOME: join(runtime, 'dsh'), DSH_PLUGINS_HOME: join(runtime, 'plugins'), SystemRoot: process.env.SystemRoot },
    })
    assert.throws(run, /ERR_MODULE_NOT_FOUND.*@deepseek-ai\/cordis-plugin-include/su)
    // Test-only Host peer fixture. The independent runtime provides its own pinned Cordis.
    for (const name of ['@deepseek-ai/cordis-plugin-include', '@deepseek-ai/cordis-plugin-loader', '@deepseek-ai/cordis',
      '@deepseek-ai/schemastery', '@deepseek-ai/cosmokit', '@standard-schema/spec', 'js-yaml', 'argparse']) {
      cpSync(join(modules, name), join(runtime, 'node_modules', name), { recursive: true })
    }
    run()
    renameSync(join(scope, 'node_modules/cheerio'), join(runtime, 'missing'))
    assert.throws(run, /ERR_MODULE_NOT_FOUND.*cheerio/su)
  })
}
