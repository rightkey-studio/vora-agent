import { readdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
for (const name of (await readdir(new URL('.', import.meta.url))).filter(name => /^check-home(?:-[a-z0-9-]+)?\.mjs$/.test(name)).sort()) {
  execFileSync(process.execPath, ['scripts/' + name], { cwd: root, stdio: 'inherit' })
}
