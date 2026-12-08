import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const app = process.argv[2]
if (!app?.startsWith('/') || !app.endsWith('.app')) throw Error('An absolute official .app path is required')
const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const cli = join(app, 'Contents/Resources/runtime/cli/bin/dsh')
const packages = fs.readdirSync(join(root, 'packages')).filter(name => name.startsWith('dsh-'))
for (const name of packages) {
  execFileSync(cli, ['plugin', '--profile', 'desktop', 'add', join(root, 'packages', name)], { stdio: 'pipe', env: process.env })
  console.log('installed ' + name)
}
console.log(JSON.stringify({ plugins: packages.length }))
