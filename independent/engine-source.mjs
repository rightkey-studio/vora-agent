/**
 * The source of DeepSeek Harness (DSH), the engine Vora Agent ships, downloaded from the DSH repository.
 *
 * This repository keeps no copy of it. A commit id names its whole content, so git itself rejects a download that
 * differs from the commit in `runtime-lock.json`. Downloads stay in `vora/.build` and are reused.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const UPSTREAM_TAG_PATTERN = /^dsh-v\d+\.\d+\.\d+(?:-rc\.\d+)?$/
export const COMMIT_PATTERN = /^[a-f0-9]{40}$/
export const DSH_REMOTE = 'https://github.com/deepseek-ai/deepseek-harness.git'
/** The second one serves the approved commit when the DSH repository cannot; it has no DSH release tags. */
const REMOTES = [DSH_REMOTE, 'https://github.com/rightkey-studio/vora-agent.git']
const BUILD_ROOT = resolve(import.meta.dirname, '../.build')
/** How git fails when another process downloads into the same repository. */
const BUSY = /\.lock|shallow file has changed/
const BUSY_WAIT_SECONDS = 120

function createRepository(path) {
  if (existsSync(path)) return
  mkdirSync(BUILD_ROOT, { recursive: true })
  const fresh = mkdtempSync(path + '-')
  execFileSync('git', ['init', '--quiet', fresh])
  try {
    renameSync(fresh, path)
  } catch (error) {
    rmSync(fresh, { recursive: true, force: true })
    // Another process created the repository first.
    if (!existsSync(path)) throw error
  }
}

function download(repository, refspecs, limit) {
  const failures = []
  for (const remote of REMOTES) {
    let result
    for (let waited = 0; ; waited++) {
      result = spawnSync('git', ['fetch', '--quiet', '--no-tags', limit, remote, ...refspecs], {
        cwd: repository, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' }, windowsHide: true,
      })
      if (result.error) throw result.error
      if (result.status === 0) return
      if (!BUSY.test(result.stderr) || waited === BUSY_WAIT_SECONDS) break
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)
    }
    failures.push(`${remote}: ${result.stderr.trim()}`)
  }
  throw new Error(`Cannot download the DSH source (${refspecs.join(', ')})\n${failures.join('\n')}`)
}

function repositoryWith(name, refs, limit) {
  const repository = join(BUILD_ROOT, name)
  createRepository(repository)
  const missing = refs.map(ref => {
    if (UPSTREAM_TAG_PATTERN.test(ref)) return { source: `refs/tags/${ref}`, target: `refs/tags/${ref}` }
    if (COMMIT_PATTERN.test(ref)) return { source: ref, target: `refs/engine/${ref}` }
    throw new Error(`Name a DSH version by its rc or stable tag, or by its full commit id: ${ref}`)
  }).filter(({ target }) => spawnSync('git', ['rev-parse', '--verify', '--quiet', target], { cwd: repository }).status !== 0)
  if (missing.length) download(repository, [...new Set(missing.map(({ source, target }) => `${source}:${target}`))], limit)
  return repository
}

/**
 * Get a local Git repository with the files of the given DSH versions, without their history.
 * @param {...string} refs Release tags (`dsh-v…`) or full commit ids; the missing ones are downloaded.
 * @returns {string} Repository path, for `git show`, `git archive`, `git diff` and the like.
 */
export function engineRepository(...refs) {
  return repositoryWith('engine-source', refs, '--depth=1')
}

/**
 * Get a local Git repository with the commit messages and ancestry of the given DSH versions, without any files.
 * It is separate because a repository without history cannot tell which commits lie between two versions.
 * @param {...string} refs Release tags (`dsh-v…`) or full commit ids; the missing ones are downloaded.
 * @returns {string} Repository path, for `git log`.
 */
export function engineHistory(...refs) {
  return repositoryWith('engine-history', refs, '--filter=tree:0')
}
