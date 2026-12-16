/** Export the immutable upstream commit into an empty directory, without fork patches. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import release from '../release.json' with { type: 'json' }

const repo = resolve(import.meta.dirname, '../..')
const { commit, tag } = release.upstream
assert.match(commit, /^[a-f0-9]{40}$/)
assert.match(tag, /^dsh-v[0-9.]+(?:-rc\.\d+)?$/)
execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd: repo })
const dest = resolve(process.argv[2])
mkdirSync(dest)
using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-source-'))
const archive = join(temp.path, 'dsh.tar')
execFileSync('git', ['archive', '--output', archive, commit], { cwd: repo })
// Windows extraction can deny symlink creation for guide aliases and test fixtures.
const links = execFileSync('git', ['ls-tree', '-r', commit], { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
  .split('\n').filter(row => row.startsWith('120000 ')).map(row => '--exclude=' + row.split('\t')[1])
execFileSync('tar', ['-xf', archive, '-C', dest, ...links])
console.log('DSH', tag, commit)
