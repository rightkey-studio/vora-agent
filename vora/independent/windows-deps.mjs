// Cross-build the Windows distribution on macOS from the same locked npm tarballs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { basename, join, resolve } from 'node:path'
import yaml from 'js-yaml'

const source = resolve(process.argv[2])
const lock = yaml.load(fs.readFileSync(join(source, 'pnpm-lock.yaml'), 'utf8'))
for (const name of ['@deepseek-ai/libreoffice-kit-win32-x64', '@img/sharp-win32-x64', '@koromix/koffi-win32-x64',
  '@vscode/ripgrep-win32-x64', 'node-addon-require-builtin-win32-x64-msvc']) {
  const keys = Object.keys(lock.packages).filter(key => key.startsWith(name + '@'))
  assert.equal(keys.length, 1, name)
  const [key] = keys
  const version = key.slice(name.length + 1)
  const out = join(source, '.windows', name)
  fs.mkdirSync(out, { recursive: true })
  const url = 'https://registry.npmjs.org/' + name + '/-/' + basename(name) + '-' + version + '.tgz'
  const data = execFileSync('curl', ['--fail', '--silent', '--show-error', '--max-time', '180', url], { maxBuffer: 256 * 1024 ** 2 })
  assert.equal('sha512-' + createHash('sha512').update(data).digest('base64'), lock.packages[key].resolution.integrity)
  execFileSync('tar', ['-xzf', '-', '--strip-components=1', '-C', out], { input: data })
  console.log('Verified', key)
}
