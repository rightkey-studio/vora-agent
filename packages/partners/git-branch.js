import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'

// The project's branch for the new-conversation composer (DESIGN.md §7.4): the branch the folder is on and the local
// branches it can switch to. Only existing local branches are switched to, with `git switch`, which refuses to throw
// away uncommitted work; its own reason comes back to the page.
const GIT_TIMEOUT_MS = 5_000

function git(cwd, args) {
  return new Promise((resolve, reject) => {
    execFile('git', ['-C', cwd, ...args], { timeout: GIT_TIMEOUT_MS, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' } }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stderr: String(stderr).trim() }))
      else resolve(String(stdout).trim())
    })
  })
}

async function directory(path) {
  if (typeof path !== 'string' || !isAbsolute(path)) return null
  try { return (await stat(path)).isDirectory() ? path : null } catch { return null }
}

// { repository: false } outside a git work tree; otherwise the current branch (null when detached, with the commit
// instead) and the local branches, current first.
export async function readBranches(path) {
  const cwd = await directory(path)
  if (cwd === null) return { repository: false }
  try {
    if (await git(cwd, ['rev-parse', '--is-inside-work-tree']) !== 'true') return { repository: false }
  } catch {
    return { repository: false }
  }
  const current = await git(cwd, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => null)
  const commit = current === null ? await git(cwd, ['rev-parse', '--short', 'HEAD']).catch(() => null) : null
  const listed = (await git(cwd, ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads']).catch(() => '')).split('\n').filter(Boolean)
  const branches = current === null ? listed : [current, ...listed.filter(name => name !== current)]
  return { repository: true, current, commit, branches }
}

export async function switchBranch(path, branch) {
  const before = await readBranches(path)
  if (!before.repository || !before.branches.includes(branch)) return { ok: false, reason: '这个分支不在本地分支里', state: before }
  if (before.current === branch) return { ok: true, state: before }
  try {
    await git(path, ['switch', branch])
  } catch (error) {
    const reason = /would be overwritten|commit your changes or stash/i.test(error.stderr ?? '')
      ? '有未提交的改动会被覆盖，先提交或暂存后再切换'
      : (error.stderr?.split('\n').find(Boolean) ?? '切换失败')
    return { ok: false, reason, state: await readBranches(path) }
  }
  return { ok: true, state: await readBranches(path) }
}
