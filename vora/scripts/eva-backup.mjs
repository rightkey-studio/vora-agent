#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'

// Backup, restore and reset of the Assistant data from before the partner
// system (A-126): the old Vora is not migrated. Her data is copied into a
// timestamped directory with an MD5 manifest, and `reset` then clears it so
// the plugin starts a freshly initialized Vora from its package defaults.
//
//   node scripts/eva-backup.mjs backup --to <parent>   copy into <parent>/eva-backup-<time>/, sources only read
//   node scripts/eva-backup.mjs verify <backup>        re-hash the backup against its manifest
//   node scripts/eva-backup.mjs reset <backup>         clear the backed-up data; refuses unless the live data equals the backup
//   node scripts/eva-backup.mjs restore <backup>       put the backup back; what it replaces moves into <backup>/displaced-<time>/
//
// The data is `$DSH_PLUGINS_HOME/assistant/`, the `assistant` key of
// `$DSH_PLUGINS_HOME/config.json` (the whole file is kept), the DSH Sessions
// whose working directory was under that `assistant/` (the old Main and the
// old preset partners), and DSH's `assistant` preset directory. Sessions are
// told by DSH's directory name for their working directory; a copy of real
// data keeps the names of the real paths, so `--legacy-root <path>` names the
// `assistant/` path the sessions were recorded under.
const MANIFEST = 'manifest.md5'
const SOURCES = 'sources.json'
const [command, ...rest] = process.argv.slice(2)
const option = name => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined)
const positional = rest.find((value, index) => !value.startsWith('--') && !rest[index - 1]?.startsWith('--'))

const dshHome = resolve(process.env.DSH_HOME || join(homedir(), '.dsh'))
const pluginsHome = resolve(process.env.DSH_PLUGINS_HOME || join(homedir(), '.dsh-plugins'))
const roots = { dsh: dshHome, plugins: pluginsHome }

const md5 = path => createHash('md5').update(readFileSync(path)).digest('hex')
// Local time, as the user reads it next to the other files of the switch.
const stamp = (now = new Date()) => {
  const two = value => String(value).padStart(2, '0')
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`
}

function filesUnder(root, base = root) {
  if (!existsSync(root)) return []
  const stat = lstatSync(root)
  if (stat.isSymbolicLink()) return []
  if (stat.isFile()) return [relative(base, root)]
  return readdirSync(root).sort().flatMap(name => filesUnder(join(root, name), base))
}

// DSH names a working directory's session folder by its path with every
// separator turned into `-`, wrapped in `--`.
const sessionFolderPrefix = path => `-${resolve(path).split(sep).join('-')}`

function selectSources(legacyRoot) {
  const prefix = sessionFolderPrefix(legacyRoot)
  const sessions = join(dshHome, 'sessions')
  const folders = existsSync(sessions) ? readdirSync(sessions).filter(name => name === `${prefix}--` || name.startsWith(`${prefix}-`)) : []
  const areas = [
    ['plugins', 'assistant'],
    ['plugins', 'config.json'],
    ...folders.map(name => ['dsh', join('sessions', name)]),
    ['dsh', join('.agent-presets', 'assistant')],
  ]
  return areas.flatMap(([area, path]) => filesUnder(join(roots[area], path), roots[area]).map(file => ({ area, path: file })))
}

const manifestLine = entry => `${entry.md5}  ${entry.area}/${entry.path}`
function readManifest(backup) {
  return readFileSync(join(backup, MANIFEST), 'utf8').trim().split('\n').filter(Boolean).map(line => {
    const [, hash, area, path] = /^([0-9a-f]{32}) {2}(dsh|plugins)\/(.+)$/.exec(line) ?? []
    if (!hash) throw Error(`清单行无法解析：${line}`)
    return { md5: hash, area, path }
  })
}
const mismatches = (entries, rootOf) => entries.filter(entry => {
  const path = join(rootOf(entry.area), entry.path)
  return !existsSync(path) || md5(path) !== entry.md5
}).map(entry => `${entry.area}/${entry.path}`)
const backupRoot = backup => area => join(backup, area)

function backup() {
  const parent = option('--to')
  if (!parent) throw Error('backup 需要 --to <备份上级目录>')
  const legacyRoot = option('--legacy-root') ?? join(pluginsHome, 'assistant')
  const before = selectSources(legacyRoot).map(entry => ({ ...entry, md5: md5(join(roots[entry.area], entry.path)) }))
  if (before.length === 0) throw Error('没有找到旧 Assistant 数据')
  const target = join(resolve(parent), `eva-backup-${stamp()}`)
  if (existsSync(target)) throw Error(`${target} 已存在`)
  for (const entry of before) {
    const to = join(target, entry.area, entry.path)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(join(roots[entry.area], entry.path), to)
  }
  writeFileSync(join(target, MANIFEST), `${before.map(manifestLine).join('\n')}\n`)
  writeFileSync(join(target, SOURCES), `${JSON.stringify({ takenAt: new Date().toISOString(), dshHome, pluginsHome, legacyRoot: resolve(legacyRoot), files: before.length }, null, 2)}\n`)
  const changedDuringCopy = mismatches(before, area => roots[area])
  const notCopied = mismatches(before, backupRoot(target))
  return { backup: target, files: before.length, changedDuringCopy, notCopied, consistent: changedDuringCopy.length === 0 && notCopied.length === 0 }
}

function requireBackup() {
  if (!positional) throw Error(`${command} 需要备份目录`)
  const backup = resolve(positional)
  const entries = readManifest(backup)
  const damaged = mismatches(entries, backupRoot(backup))
  if (damaged.length) throw Error(`备份与清单不一致：${damaged.slice(0, 5).join('、')}${damaged.length > 5 ? ` 等 ${damaged.length} 个` : ''}`)
  return { backup, entries, sources: JSON.parse(readFileSync(join(backup, SOURCES), 'utf8')) }
}

// Only what the backup holds is cleared, and only when the live copy is
// byte for byte the backup: a change after the backup refuses the reset.
function reset() {
  const { backup, entries, sources } = requireBackup()
  const live = selectSources(sources.legacyRoot).map(entry => `${entry.area}/${entry.path}`)
  const recorded = new Set(entries.map(entry => `${entry.area}/${entry.path}`))
  const changed = [...mismatches(entries, area => roots[area]), ...live.filter(path => !recorded.has(path))]
  if (changed.length) throw Error(`备份之后数据有变化，先重新备份：${changed.slice(0, 5).join('、')}`)
  const config = join(pluginsHome, 'config.json')
  if (existsSync(config)) {
    const { assistant: _retired, ...kept } = JSON.parse(readFileSync(config, 'utf8'))
    writeFileSync(config, `${JSON.stringify(kept, null, 2)}\n`)
  }
  const folders = [...new Set(entries.filter(entry => entry.area === 'dsh').map(entry => entry.path.split(sep).slice(0, 2).join(sep)))]
  for (const path of [join(pluginsHome, 'assistant'), ...folders.map(folder => join(dshHome, folder))]) rmSync(path, { recursive: true, force: true })
  return { backup, cleared: entries.length }
}

function restore() {
  const { backup, entries } = requireBackup()
  const displaced = join(backup, `displaced-${stamp()}`)
  const moved = []
  // The whole `assistant/` goes back as it was; whatever is there now is kept aside.
  const tops = [...new Set(entries.map(entry => `${entry.area}/${entry.area === 'plugins' ? entry.path.split(sep)[0] : entry.path.split(sep).slice(0, 2).join(sep)}`))]
  for (const top of tops) {
    const [area, ...parts] = top.split('/')
    const live = join(roots[area], ...parts)
    if (!existsSync(live)) continue
    const aside = join(displaced, area, ...parts)
    mkdirSync(dirname(aside), { recursive: true })
    renameSync(live, aside)
    moved.push(top)
  }
  for (const entry of entries) {
    const to = join(roots[entry.area], entry.path)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(join(backup, entry.area, entry.path), to)
  }
  const different = mismatches(entries, area => roots[area])
  return { backup, restored: entries.length, displaced: moved.length ? displaced : null, moved, mismatches: different, consistent: different.length === 0 }
}

const commands = {
  backup,
  verify: () => { const { backup: path, entries } = requireBackup(); return { backup: path, files: entries.length, consistent: true } },
  reset,
  restore,
}
if (!commands[command]) throw Error('用法：eva-backup.mjs backup --to <目录> [--legacy-root <路径>] | verify <备份> | reset <备份> | restore <备份>')
const result = commands[command]()
console.log(JSON.stringify(result, null, 2))
if (result.consistent === false) process.exitCode = 1
