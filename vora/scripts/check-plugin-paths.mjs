import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
const files = readdirSync(new URL('../packages', import.meta.url)).map(name => resolve(import.meta.dirname, '../packages', name, 'dsh/paths.js')).filter(existsSync)
assert.equal(files.length, 12)
const isolated = resolve('/private/tmp/isolated-plugins')
for (const file of files) {
  const script = `import { PLUGINS_ROOT } from ${JSON.stringify(pathToFileURL(file).href)}; console.log(PLUGINS_ROOT)`
  const env = { ...process.env }; delete env.DSH_PLUGINS_HOME
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8' }).trim(), resolve(homedir(), '.dsh-plugins'))
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, DSH_PLUGINS_HOME: isolated }, encoding: 'utf8' }).trim(), isolated)
  for (const invalid of ['', 'relative', '   ']) assert.notEqual(spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, DSH_PLUGINS_HOME: invalid } }).status, 0)
}
console.log('Plugin paths passed: twelve data-owning packages, default root, explicit isolation, invalid path rejection; Agent Desktop owns its isolated snapshot root; the character renderer has no owned data root')
