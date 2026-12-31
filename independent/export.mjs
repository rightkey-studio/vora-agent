/** Export the files of one DSH version into an empty directory, to be compiled there. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { engineRepository } from './engine-source.mjs'
import { DEFAULT_LOCK_PATH, DEFAULT_RELEASE_PATH, loadApprovedUpstream } from './upgrade/lock.mjs'

function parseArgs(argv) {
  const opts = {
    dest: null,
    candidate: null,
    lockPath: DEFAULT_LOCK_PATH,
    releasePath: DEFAULT_RELEASE_PATH,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--candidate') opts.candidate = argv[++i]
    else if (arg === '--lock') opts.lockPath = resolve(argv[++i])
    else if (arg === '--release') opts.releasePath = resolve(argv[++i])
    else if (arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`)
    else if (!opts.dest) opts.dest = resolve(arg)
    else throw new Error(`Unexpected positional argument: ${arg}`)
  }
  assert.ok(opts.dest, 'Usage: node vora/independent/export.mjs <dest> [--candidate <tag or commit>]')
  return opts
}

const opts = parseArgs(process.argv.slice(2))
const approved = opts.candidate ? null : loadApprovedUpstream({ lockPath: opts.lockPath, releasePath: opts.releasePath }).upstream
const ref = opts.candidate ?? approved.commit
const cwd = engineRepository(ref)
const commit = execFileSync('git', ['rev-parse', `${ref}^{commit}`], { cwd, encoding: 'utf8' }).trim()
mkdirSync(opts.dest)
using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-source-'))
const archive = join(temp.path, 'dsh.tar')
execFileSync('git', ['archive', '--output', archive, commit], { cwd })
// Windows extraction can deny symlink creation for guide aliases and test fixtures.
const links = execFileSync('git', ['ls-tree', '-r', commit], { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
  .split('\n').filter(row => row.startsWith('120000 ')).map(row => '--exclude=' + row.split('\t')[1])
execFileSync('tar', ['-xf', archive, '-C', opts.dest, ...links])
console.log(approved ? 'DSH' : 'DSH candidate', approved?.tag ?? ref, commit)
