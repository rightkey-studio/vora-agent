/** Every name the sources use is declared or imported. Bundling lets an undeclared one through, and it fails only when its line runs. */
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const { status, error } = spawnSync(process.execPath, [join(root, 'node_modules/oxlint/bin/oxlint'),
  '-c', join(import.meta.dirname, 'undefined-names.json'), 'apps', 'packages', 'independent', 'scripts'], { cwd: root, stdio: 'inherit' })
if (error) throw error
process.exitCode = status ?? 1
if (!process.exitCode) console.log('names passed')
