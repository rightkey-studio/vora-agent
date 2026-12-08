import { access, readFile, lstat, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { rewriteAssistantComposition } from '../packages/dsh-assistant/dsh/index.js'

export const renamedPlugins = Object.freeze({
  assistant: 'dsh-assistant', hub: 'dsh-hub',
  home: 'dsh-home',
  todolist: 'dsh-workbench', 'eva-immersive': 'dsh-call',
  'dsh-skin': 'dsh-theme', 'dsh-inspiration': 'dsh-content',
})

export function migrateOverrides(text) {
  return text.replace(/^(- id: )dsh-plugins-(assistant|hub|home|todolist|eva-immersive)\s*$/gm,
    (_match, prefix, id) => prefix + renamedPlugins[id])
}

async function replaceFile(file, before, after) {
  if (before === after) return
  const stat = await lstat(file)
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('拒绝迁移非普通文件：' + file)
  if (await readFile(file, 'utf8') !== before) throw Error('文件在迁移期间发生变化：' + file)
  const temporary = file + '.' + randomUUID() + '.tmp'
  await writeFile(temporary, after, { mode: stat.mode & 0o777, flag: 'wx' })
  await rename(temporary, file)
}

// Each profile must be managed by the CLI of the runtime that owns it: the `dsh` on PATH is the Web CLI (its own DSH
// and pnpm), and letting it rewrite the Desktop profile's lockfile can re-resolve official dependencies. Desktop's
// CLI ships inside the app and may only run while the app is fully quit.
export const DESKTOP_APP = '/Applications/DeepSeek Harness.app'
export function profileCli(profile, env = process.env) {
  if (profile !== 'desktop') return 'dsh'
  return join(env.DSH_DESKTOP_APP || DESKTOP_APP, 'Contents/Resources/runtime/cli/bin/dsh')
}

export function desktopRunning(env = process.env) {
  return spawnSync('pgrep', ['-f', join(env.DSH_DESKTOP_APP || DESKTOP_APP, 'Contents/MacOS') + '/'], { stdio: 'ignore' }).status === 0
}

// A package counts as installed only when it is both a dependency and a loaded bundle. The CLI can exit cleanly after
// writing one and not the other, and a later `add` then reports "Already up to date", so success is read back here.
export function profileState(manifest) {
  return { dependencies: new Set(Object.keys(manifest.dependencies || {})), bundles: new Set(manifest.dsh?.profile?.bundles || []) }
}

async function pruneDanglingLinks(directory, names) {
  for (const name of names) {
    const link = join(directory, 'node_modules', name)
    const stat = await lstat(link).catch(error => { if (error.code === 'ENOENT') return null; throw error })
    if (stat?.isSymbolicLink() && !(await access(link).then(() => true, () => false))) await unlink(link)
  }
}

export async function migrateProfile(profile, { env = process.env, cli = profileCli(profile, env), running = () => profile === 'desktop' && desktopRunning(env) } = {}) {
  if (!/^[a-zA-Z0-9_-]+$/.test(profile || '')) throw Error('请指定有效的 profile 名称')
  if (profile === 'desktop' && !(await access(cli).then(() => true, () => false))) throw Error('找不到 Desktop 内置 CLI：' + cli + '；可用 DSH_DESKTOP_APP 指定应用路径')
  if (running()) throw Error('DeepSeek Harness 正在运行；完全退出应用后再迁移 Desktop Profile')
  const dshHome = env.DSH_HOME || join(homedir(), '.dsh')
  const directory = join(dshHome, 'profiles', profile)
  const readManifest = async () => JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'))
  const { dependencies } = profileState(await readManifest())
  const old = Object.keys(renamedPlugins).filter(id => dependencies.has('@dsh-plugins/' + id))
  const destinations = new Set(old.map(id => renamedPlugins[id]))
  if (dependencies.has('@dsh-plugins/todolist') || dependencies.has('@dsh-plugins/dsh-workbench')) destinations.add('dsh-content')
  const repository = resolve(import.meta.dirname, '..')
  for (const id of destinations) {
    const pkg = JSON.parse(await readFile(join(repository, 'packages', id, 'package.json'), 'utf8'))
    if (pkg.name !== '@dsh-plugins/' + id) throw Error('包名与目录不一致：' + id)
  }
  const patchPath = join(directory, 'cordis.patch.yml')
  const patch = await readFile(patchPath, 'utf8')
  const presetPath = join(dshHome, '.agent-presets', 'assistant', 'agent.cordis.yml')
  const preset = await readFile(presetPath, 'utf8').catch(error => { if (error.code !== 'ENOENT') throw error; return null })
  const nextPreset = preset === null ? null : rewriteAssistantComposition(preset)
  const run = args => {
    const result = spawnSync(cli, ['plugin', '--profile', profile, ...args], { stdio: 'inherit', env })
    if (result.error || result.status !== 0) throw result.error || Error('DSH 插件安装失败；修复错误后可重新运行迁移')
  }
  const names = ids => [...ids].map(id => '@dsh-plugins/' + id)
  // The CLI resolves every listed bundle on each change, so an old package whose source directory is gone (renamed
  // in this repository) would fail the `add` below. It cannot serve as a fallback anyway and leaves first; old
  // packages that still resolve stay until their replacements are fully written.
  const gone = []
  for (const id of old) if (!(await access(join(directory, 'node_modules', '@dsh-plugins', id)).then(() => true, () => false))) gone.push(id)
  if (gone.length) run(['remove', ...names(gone)])
  // A dependency left without its bundle by an earlier interrupted run is removed first, so `add` writes both again.
  const before = profileState(await readManifest())
  const half = names(destinations).filter(name => before.dependencies.has(name) && !before.bundles.has(name))
  if (half.length) run(['remove', ...half])
  if (destinations.size) run(['add', '--offline', ...[...destinations].map(id => join(repository, 'packages', id))])
  const added = profileState(await readManifest())
  const missing = names(destinations).filter(name => !added.dependencies.has(name) || !added.bundles.has(name))
  if (missing.length) throw Error('新包未完整写入 Profile，已停止且未移除旧包：' + missing.join('、') + '；可直接重新运行迁移')
  const kept = old.filter(id => !gone.includes(id))
  if (kept.length) run(['remove', ...names(kept)])
  const removed = profileState(await readManifest())
  const remaining = names(old).filter(name => removed.dependencies.has(name) || removed.bundles.has(name))
  if (remaining.length) throw Error('旧包仍在 Profile 中：' + remaining.join('、') + '；可直接重新运行迁移')
  await pruneDanglingLinks(directory, names(old))
  await replaceFile(patchPath, patch, migrateOverrides(patch))
  if (preset !== null) await replaceFile(presetPath, preset, nextPreset)
  console.log('Super DSH 插件安装与命名迁移完成；请在主会话和通话空闲时重启 Host。')
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await migrateProfile(process.argv[2])
