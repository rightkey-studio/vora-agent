/**
 * Git hooks of this repository. `lefthook.yml` lists what each one checks; Git starts them from `scripts/hooks`.
 * Usage: git-hooks.mjs install | git-hooks.mjs run <hook> [arguments Git passes]
 *
 * The npm package `lefthook` is left out on purpose: installing it writes hooks with an absolute path into `.git`,
 * shared by every worktree, and those let everything through once that path is gone. Its programs come without that.
 */
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const HOOKS = 'scripts/hooks'
/** What this repository used before: hooks written by the DSH tooling, then the folder in `vora/`. */
const FORMER = /[\\/]dsh-hooks$|^vora\/scripts\/hooks$/
const git = (...args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' })

function install() {
  const top = git('rev-parse', '--show-toplevel')
  // A build machine, a source archive, or a copy inside another repository.
  if (process.env.CI || top.status !== 0 || realpathSync(top.stdout.trim()) !== realpathSync(ROOT)) return
  const current = git('config', 'core.hooksPath').stdout.trim()
  if (current === HOOKS) return
  if (current && !FORMER.test(current)) {
    console.log(`git-hooks: 已有自己的 core.hooksPath（${current}），没有改动。要用本仓库的检查，运行 git config core.hooksPath ${HOOKS}`)
    return
  }
  // The path is relative, so every worktree runs the hooks of its own checkout.
  const scope = git('config', '--type=bool', 'extensions.worktreeConfig').stdout.trim() === 'true' ? '--worktree' : '--local'
  const set = git('config', scope, 'core.hooksPath', HOOKS)
  if (set.status !== 0) throw new Error(`git-hooks: ${set.stderr.trim()}`)
  console.log(`git-hooks: 提交和推送时会运行 lefthook.yml 里的检查`)
}

function run(hook, args) {
  const windows = process.platform === 'win32'
  const name = `lefthook-${windows ? 'windows' : process.platform}-${process.arch}/bin/lefthook${windows ? '.exe' : ''}`
  let program
  try {
    program = createRequire(import.meta.url).resolve(name)
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    console.error('git-hooks: 缺少依赖，先运行 npm ci')
    process.exit(1)
  }
  // In a linked worktree Git passes GIT_DIR, and a check that runs git in a folder below then takes that folder for the top.
  const { GIT_DIR, GIT_WORK_TREE, GIT_PREFIX, ...env } = process.env
  const { status, error } = spawnSync(program, ['run', '--no-auto-install', hook, ...args], { cwd: ROOT, env, stdio: 'inherit' })
  if (error) throw error
  process.exitCode = status ?? 1
}

const [command, hook, ...args] = process.argv.slice(2)
if (command === 'install') install()
else if (command === 'run' && hook) run(hook, args)
else throw new Error('Usage: git-hooks.mjs install | git-hooks.mjs run <hook>')
