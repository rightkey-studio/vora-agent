/**
 * Every name the sources use is declared or imported. Bundling lets an undeclared one through, and it fails only when its line runs.
 * Usage: check-names.mjs [file...], all sources by default.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const linter = join(root, 'node_modules/oxlint/bin/oxlint')
if (!existsSync(linter)) {
  console.error('names: 缺少依赖，先运行 npm ci --prefix vora')
  process.exit(1)
}
const files = process.argv.slice(2).map(file => resolve(file))
const { status, error } = spawnSync(process.execPath, [linter, '-c', join(import.meta.dirname, 'undefined-names.json'),
  ...(files.length ? files : ['apps', 'packages', 'independent', 'scripts'])], { cwd: root, stdio: 'inherit' })
if (error) throw error
process.exitCode = status ?? 1
if (!process.exitCode) console.log('names passed')
