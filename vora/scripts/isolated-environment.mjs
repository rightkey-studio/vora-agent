import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'

// Each variable and the directory under the user's home that holds the real data it names.
const REAL_DIRECTORIES = Object.freeze({ DSH_HOME: '.dsh', DSH_PLUGINS_HOME: '.dsh-plugins' })

// Resolves a path the way the OS will when it is used (KB-203). The longest
// existing prefix goes through realpath(3), so links, `..` after a link and
// letter case are settled by the filesystem: path.resolve and the JS
// realpathSync drop `link/..` lexically, and the JS version keeps the caller's
// case. The rest are names still to be created. Directories are identified by
// device and inode, so case variants and macOS firmlinks of one directory match.
function locate(path) {
  const missing = []
  for (let current = path; ; current = dirname(current)) {
    let existing
    try { existing = realpathSync.native(current) } catch (error) {
      if (error.code !== 'ENOENT' || dirname(current) === current) throw error
      missing.unshift(basename(current))
      continue
    }
    // `..` after a missing name would climb from wherever that name is created later.
    if (missing.some(name => name === '.' || name === '..')) throw Error('不存在的部分不能含 . 或 ..')
    const { dev, ino } = statSync(existing)
    return { path, existing, dev, ino, missing }
  }
}

function locateVariable(name, value) {
  if (!isAbsolute(value)) throw Error(`隔离环境：${name} 必须设置为本项目副本的绝对路径`)
  try { return locate(value) } catch (error) {
    throw Error(`隔离环境：无法解析 ${name}（${value}）：${error.code ?? error.message}，拒绝运行`, { cause: error })
  }
}

function realRoots(home) {
  return Object.fromEntries(Object.entries(REAL_DIRECTORIES).map(([name, directory]) => [name, locate(join(home, directory))]))
}

const sameDirectory = (a, b) => a.dev === b.dev && a.ino === b.ino
// Missing names compare the way a case- and normalization-insensitive volume
// would treat them once created; on a case-sensitive volume this only errs
// towards refusing.
const sameName = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase()
const startsWithNames = (names, prefix) => prefix.length <= names.length && prefix.every((name, index) => sameName(names[index], name))

// Whether `target` is `root` itself.
function isSame(target, root) {
  return sameDirectory(target, root) && target.missing.length === root.missing.length && startsWithNames(target.missing, root.missing)
}

// Whether `target` is `root` or lies inside it. Nothing exists inside a root
// that is still missing, so only its own path extended by more names can be.
function isWithin(target, root) {
  if (root.missing.length) return sameDirectory(target, root) && startsWithNames(target.missing, root.missing)
  for (let directory = target.existing; ; directory = dirname(directory)) {
    if (sameDirectory(statSync(directory), root)) return true
    if (dirname(directory) === directory) return false
  }
}

const display = located => join(located.existing, ...located.missing)

// For scripts that run against the caller's copy, such as Host and Desktop
// launches: both variables must be set, and neither may be or lie inside the
// user's real ~/.dsh or ~/.dsh-plugins.
export function assertIsolatedEnvironment({ env = process.env, home = homedir() } = {}) {
  const roots = realRoots(home)
  const copy = {}
  for (const name of Object.keys(REAL_DIRECTORIES)) {
    if (!env[name]) throw Error(`隔离环境：${name} 必须设置为本项目副本的绝对路径`)
    const target = locateVariable(name, env[name])
    for (const [owner, root] of Object.entries(roots)) {
      if (isWithin(target, root)) throw Error(`隔离环境：${name}（${env[name]}）位于用户真实的 ${owner}（${display(root)}）之内，拒绝运行`)
    }
    copy[name] = display(target)
  }
  return { dshHome: copy.DSH_HOME, pluginsHome: copy.DSH_PLUGINS_HOME }
}

// For checks, which never use the caller's directories: every run builds a
// fresh copy under the system temp directory with dsh/ and plugins/, and
// points both variables at it before any product module is loaded. A caller
// whose variable names the user's real ~/.dsh or ~/.dsh-plugins is refused.
// Any other value is replaced, including the scratch folders the plugin
// maintenance sandbox creates inside ~/.dsh-plugins (`maintenance-runner.js`).
export function createCheckEnvironment(prefix, { env = process.env, home = homedir(), parent = tmpdir() } = {}) {
  const roots = realRoots(home)
  for (const name of Object.keys(REAL_DIRECTORIES)) {
    if (!env[name]) continue
    const target = locateVariable(name, env[name])
    for (const [owner, root] of Object.entries(roots)) {
      if (isSame(target, root)) throw Error(`隔离环境：${name}（${env[name]}）就是用户真实的 ${owner}（${display(root)}），检查拒绝运行`)
    }
  }
  const root = realpathSync.native(mkdtempSync(join(parent, `${prefix}-`)))
  const copy = { root, dshHome: join(root, 'dsh'), pluginsHome: join(root, 'plugins') }
  mkdirSync(copy.dshHome, { mode: 0o700 })
  mkdirSync(copy.pluginsHome, { mode: 0o700 })
  env.DSH_HOME = copy.dshHome
  env.DSH_PLUGINS_HOME = copy.pluginsHome
  // DSH also reads shared agent skills from ~/.agents; a check sees none of the user's.
  env.DSH_AGENTS_HOME = join(root, 'agents')
  return { ...copy, remove: () => rmSync(root, { recursive: true, force: true }) }
}
