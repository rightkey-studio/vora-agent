/** Export an immutable upstream commit into an empty directory, without fork patches. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  COMMIT_PATTERN,
  DEFAULT_LOCK_PATH,
  DEFAULT_RELEASE_PATH,
  UPSTREAM_TAG_PATTERN,
  loadApprovedUpstream,
} from './upgrade/lock.mjs'

const repo = resolve(import.meta.dirname, '../..')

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
  assert.ok(opts.dest, 'Usage: node vora/independent/export.mjs <dest> [--candidate <ref>]')
  return opts
}

function resolveUpstreamTarget(opts) {
  if (!opts.candidate) {
    const { upstream } = loadApprovedUpstream({ lockPath: opts.lockPath, releasePath: opts.releasePath })
    const { commit, tag } = upstream
    assert.match(commit, COMMIT_PATTERN)
    assert.match(tag, UPSTREAM_TAG_PATTERN)
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd: repo })
    return { tag, commit, candidate: false }
  }
  const commit = execFileSync('git', ['rev-parse', `${opts.candidate}^{commit}`], {
    cwd: repo,
    encoding: 'utf8',
  }).trim()
  assert.match(commit, COMMIT_PATTERN)
  let tag = opts.candidate
  if (!UPSTREAM_TAG_PATTERN.test(tag)) {
    try {
      const exact = execFileSync('git', ['describe', '--tags', '--exact-match', commit], {
        cwd: repo,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (exact) tag = exact
    } catch (error) {
      // Candidate ref may be a raw commit SHA without an exact tag.
      void error
    }
  }
  return { tag, commit, candidate: true }
}

const opts = parseArgs(process.argv.slice(2))
const { tag, commit, candidate } = resolveUpstreamTarget(opts)
mkdirSync(opts.dest)
using temp = mkdtempDisposableSync(join(tmpdir(), 'vora-source-'))
const archive = join(temp.path, 'dsh.tar')
execFileSync('git', ['archive', '--output', archive, commit], { cwd: repo })
// Windows extraction can deny symlink creation for guide aliases and test fixtures.
const links = execFileSync('git', ['ls-tree', '-r', commit], { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
  .split('\n').filter(row => row.startsWith('120000 ')).map(row => '--exclude=' + row.split('\t')[1])
execFileSync('tar', ['-xf', archive, '-C', opts.dest, ...links])
console.log(candidate ? 'DSH candidate' : 'DSH', tag, commit)
