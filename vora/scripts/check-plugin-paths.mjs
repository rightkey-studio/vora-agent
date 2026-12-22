import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
// Every package that owns user data declares its root in one paths module, at the package root or in dsh/.
const packages = resolve(import.meta.dirname, '../packages')
const files = readdirSync(packages, { recursive: true }).filter(name => /^[^/\\]+[/\\](?:dsh[/\\])?paths\.m?js$/.test(name)).map(name => resolve(packages, name))
  .filter(file => /export const PLUGINS_ROOT\b/.test(readFileSync(file, 'utf8')))
assert.ok(files.length >= 9, `the data-owning packages were found: ${files.length}`)
const isolated = resolve('/private/tmp/isolated-plugins')
for (const file of files) {
  const script = `import { PLUGINS_ROOT } from ${JSON.stringify(pathToFileURL(file).href)}; console.log(PLUGINS_ROOT)`
  const env = { ...process.env }; delete env.DSH_PLUGINS_HOME
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8' }).trim(), resolve(homedir(), '.dsh-plugins'))
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, DSH_PLUGINS_HOME: isolated }, encoding: 'utf8' }).trim(), isolated)
  for (const invalid of ['', 'relative', '   ']) assert.notEqual(spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, DSH_PLUGINS_HOME: invalid } }).status, 0)
}
console.log(`Plugin paths passed: ${files.length} data-owning packages, default root, explicit isolation, invalid path rejection`)
