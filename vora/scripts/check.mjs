// 语法检查所有插件源码（不执行、不安装）。
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const packages = readdirSync(join(root, 'packages')).filter((name) => !name.startsWith('.'))
const nativeSelectPatterns = [
  /(?:\bh|createElement|jsx|jsxs)\s*\(\s*['"]select['"]/,
  /(?:jsx|jsxs)\s*\)\s*\(\s*['"]select['"]/,
  /<select(?:\s|>)/i,
]
const handwrittenSelectPatterns = [
  /role:\s*['"]combobox['"]/,
  /aria-activedescendant/,
  /role:\s*['"]listbox['"]/,
]
let failed = 0
for (const name of packages) {
  for (const file of ['dsh/index.js', 'dsh/client.source.js', 'dsh/client.js']) {
    const path = join(root, 'packages', name, file)
    if (!existsSync(path)) continue
    const result = spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' })
    if (result.status !== 0) failed += 1
    if (file === 'dsh/client.js' || file === 'dsh/client.source.js') {
      const source = readFileSync(path, 'utf8')
      const generated = source.startsWith('// Generated from ')
      if (nativeSelectPatterns.some((pattern) => pattern.test(source))) {
        console.error(path + ': native <select> is forbidden; use a package-local wrapper over a maintained primitive')
        failed += 1
      }
      if (!generated && handwrittenSelectPatterns.some((pattern) => pattern.test(source))) {
        console.error(path + ': handwritten Select interaction logic is forbidden; use Radix UI or another maintained accessibility primitive')
        failed += 1
      }
    }
  }
}
for (const file of ['package.json']) {
  const path = join(root, file)
  const result = spawnSync(process.execPath, ['-e', 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))', path], { stdio: 'inherit' })
  if (result.status !== 0) failed += 1
}
const { buildClient } = await import('../independent/client.mjs')
await Promise.all([buildClient(undefined, { canvas: false }), buildClient(undefined, { canvas: true })])
if (failed > 0) {
  console.error(failed + ' file(s) failed checks')
  process.exit(1)
}
console.log('all checks passed (' + packages.join(', ') + ')')
