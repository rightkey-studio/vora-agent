// Replay fixtures with product modules from the immutable release, even after the rewrite.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import baseline from './release.json' with { type: 'json' }

assert.equal(process.platform, 'darwin')
const dir = import.meta.dirname
const repo = resolve(dir, '../../..')
const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'vora-baseline-')))
try {
  const archive = join(root, 'release.tar')
  const revision = baseline.revisions.production.commit
  assert.match(revision, /^[a-f0-9]{40}$/)
  execFileSync('git', ['archive', '--output', archive, revision, '--', 'vora/package.json',
    ...['assistant', 'vora', 'workbench', 'news', 'content'].map(name => 'vora/packages/dsh-' + name)], { cwd: repo })
  execFileSync('tar', ['-xf', archive, '-C', root])
  const lock = JSON.parse(execFileSync('git', ['show', revision + ':vora/package-lock.json'], { cwd: repo }))
  for (const name of ['js-yaml', 'argparse']) {
    const path = 'node_modules/' + name
    const dependency = join(repo, 'vora', path)
    assert.equal(JSON.parse(fs.readFileSync(join(dependency, 'package.json'))).version, lock.packages[path].version)
    fs.cpSync(dependency, join(root, 'vora', path), { recursive: true })
  }
  const scripts = join(root, 'vora/scripts')
  fs.mkdirSync(join(scripts, 'independent-client'), { recursive: true })
  for (const file of ['isolated-environment.mjs', 'partner-settings-fixture.mjs', 'codex-app-server-stub.mjs',
    'independent-client/fixtures.mjs', 'independent-client/data-baseline.mjs']) {
    fs.copyFileSync(join(dir, '..', file), join(scripts, file))
  }
  for (const test of ['fixtures', 'data-baseline']) {
    const home = join(root, test)
    fs.mkdirSync(home)
    const rules = '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "LIVE")) (literal "/dev/null"))'
    execFileSync('/usr/bin/sandbox-exec', ['-D', 'LIVE=' + home, '-p', rules, process.execPath,
      join(scripts, 'independent-client', test + '.mjs')], {
      env: { PATH: '/usr/bin:/bin', HOME: home, USERPROFILE: home, TMPDIR: home, CODEX_HOME: join(home, '.codex') },
      cwd: home, stdio: 'inherit', timeout: 60000, killSignal: 'SIGKILL',
    })
  }
  execFileSync(process.execPath, [join(dir, 'native-session.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' })
} finally {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 })
}
