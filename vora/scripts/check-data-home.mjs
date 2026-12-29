/** Only `packages/data-home` decides where the user's data lies. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const vora = resolve(import.meta.dirname, '..')
// The engine that brings 0.1.7 and 0.1.8 to today's layout knows the layout of then.
const allowed = /^packages\/(?:data-home|migration)\//u
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'apps', 'packages'], { cwd: vora, encoding: 'utf8' }).split('\n')
  .filter(name => /\.(?:m?js|jsx|py)$/u.test(name) && !/(?:\.test|smoke)\.mjs$|\/tests?\//u.test(name) && !allowed.test(name))
assert.ok(files.length > 300, `the sources were found: ${files.length}`)
const own = files.filter(name => {
  let text
  try { text = readFileSync(resolve(vora, name), 'utf8') } catch (error) { if (error.code === 'ENOENT') return false; throw error }
  return /\.dsh-plugins|['"]\.vora-agent['"]/u.test(text)
})
// The generation engine runs as a program of its own; the Host always tells it where to work.
assert.deepEqual(own, ['packages/app-win-aigc/core/win_aigc/config.py'], 'take the directory from packages/data-home')
console.log(`Data directory passed: ${files.length} sources take it from packages/data-home`)
