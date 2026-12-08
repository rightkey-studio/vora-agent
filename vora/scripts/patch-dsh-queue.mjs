import fs from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hash, patchedText } from './patch-content.mjs'

// An optional source patch for ordinary project sessions (D-091): a failed
// turn lets the next queued input go (after 1 s, then 2 s; the third failure
// in a row stops), and a Host stop keeps the queued inputs instead of
// discarding them. Partner sessions do not need it: their queue is the
// conductor's (KB-227). It is never applied by default and the checks run on
// the official packages; applying it is the user's choice when switching the
// daily Profile, with its upgrade costs (KB-230, architecture.md 零补丁运行).
//
//   node scripts/patch-dsh-queue.mjs [--apply | --revert]
//       Web: the dsh-agent-loop of the runtime at DSH_RUNTIME_ROOT, in place.
//   ELECTRON_RUN_AS_NODE=1 "<App>/Contents/MacOS/<executable>" scripts/patch-dsh-queue.mjs --desktop <App.app> <profile> [--apply | --revert]
//       Desktop: a patched copy of the application's dsh-agent-loop in the
//       profile's runtime-overrides, linked as the profile's dependency.
//
// Without --apply or --revert it only verifies that the patch matches the
// installed package. Every file is verified before anything is written.
export const queueManifests = JSON.parse(fs.readFileSync(new URL('../patches/dsh-agent-loop-queue.json', import.meta.url), 'utf8'))
const PACKAGE = '@deepseek-ai/dsh-agent-loop'

export function queueManifest(version) {
  const manifest = queueManifests.find(row => row.dshVersion === version)
  if (!manifest) throw Error(`队列补丁没有 DSH ${version} 的版本`)
  return manifest
}

// The patched (or, reverting, the official) text of each file of `root`, a dsh-agent-loop package directory.
export function queueFiles(root, manifest, { revert = false } = {}) {
  const metadata = JSON.parse(fs.readFileSync(join(root, 'package.json'), 'utf8'))
  if (metadata.name !== PACKAGE || metadata.version !== manifest.packageVersion) throw Error(`${root}: 不是 ${PACKAGE}@${manifest.packageVersion}`)
  return manifest.files.map(file => {
    const path = join(root, file.path), source = fs.readFileSync(path, 'utf8')
    return { file, path, source, output: patchedText(source, file, revert) }
  })
}

function writeAtomically(path, text) {
  const temporary = `${path}.queue-patch-${process.pid}`
  fs.writeFileSync(temporary, text, { mode: fs.statSync(path).mode, flag: 'wx' })
  fs.renameSync(temporary, path)
  if (hash(fs.readFileSync(path, 'utf8')) !== hash(text)) throw Error(`${path}: 写入后校验失败`)
}

async function patchWeb({ apply, revert }) {
  const { DSH_VERSION, requireDSH } = await import('./dsh-runtime.mjs')
  const root = dirname(dirname(requireDSH.resolve(PACKAGE)))
  const files = queueFiles(root, queueManifest(DSH_VERSION), { revert })
  if (apply || revert) for (const { path, source, output } of files) if (source !== output) writeAtomically(path, output)
  return { version: DSH_VERSION, root, changed: files.filter(row => row.source !== row.output).length, written: apply || revert }
}

function copyDirectory(source, destination) {
  fs.mkdirSync(destination, { recursive: true, mode: 0o700 })
  for (const item of fs.readdirSync(source, { withFileTypes: true })) {
    const from = join(source, item.name), to = join(destination, item.name)
    if (item.isDirectory()) copyDirectory(from, to)
    else if (item.isFile()) fs.writeFileSync(to, fs.readFileSync(from))
    else throw Error(`安装包里有意外的条目：${from}`)
  }
}

async function patchDesktop(app, profile, { apply, revert }) {
  const { desktopRuntime, desktopVersion } = await import('./desktop/runtime.mjs')
  if (!isAbsolute(profile) || !profile.endsWith('/profiles/desktop')) throw Error('目标必须是明确的 Desktop Profile 目录')
  const runtime = desktopRuntime(app)
  const source = join(runtime, 'node_modules', PACKAGE)
  const target = join(profile, 'runtime-overrides', PACKAGE.split('/')[1])
  const files = queueFiles(source, queueManifest(desktopVersion))
  const boot = await import(pathToFileURL(join(runtime, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')))
  const manifestPath = join(profile, 'package.json'), metadata = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const link = join(profile, 'node_modules', PACKAGE)
  if (revert) {
    if (metadata.dependencies?.[PACKAGE] !== undefined && metadata.dependencies[PACKAGE] !== 'link:' + target) throw Error(`Profile 的 ${PACKAGE} 指向别处：${metadata.dependencies[PACKAGE]}`)
    delete metadata.dependencies?.[PACKAGE]
    boot.writeProfileManifest(profile, metadata)
    if (fs.existsSync(link)) fs.unlinkSync(link)
    fs.rmSync(target, { recursive: true, force: true })
    if (fs.existsSync(join(profile, 'runtime-overrides')) && fs.readdirSync(join(profile, 'runtime-overrides')).length === 0) fs.rmdirSync(join(profile, 'runtime-overrides'))
    return { version: desktopVersion, profile, removed: true }
  }
  if (!apply) return { version: desktopVersion, profile, verified: files.length }
  const stage = `${target}.stage-${process.pid}`
  try {
    fs.rmSync(target, { recursive: true, force: true })
    copyDirectory(source, stage)
    for (const { file, output } of files) fs.writeFileSync(join(stage, file.path), output)
    fs.mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
    fs.renameSync(stage, target)
  } finally { fs.rmSync(stage, { recursive: true, force: true }) }
  metadata.dependencies = { ...metadata.dependencies, [PACKAGE]: 'link:' + target }
  boot.writeProfileManifest(profile, metadata)
  fs.mkdirSync(dirname(link), { recursive: true })
  if (fs.existsSync(link)) {
    if (fs.realpathSync(link) !== fs.realpathSync(target)) throw Error(`另一个依赖占用了 ${PACKAGE}`)
  } else fs.symlinkSync(target, link)
  for (const { file } of files) if (hash(fs.readFileSync(join(target, file.path), 'utf8')) !== file.afterSha256) throw Error(`覆盖包校验失败：${file.path}`)
  const loaded = boot.loadProfileDirectory('dsh', profile, join(runtime, 'node_modules/@deepseek-ai/dsh/package.json'))
  if (loaded.skippedBundles.length > 0) throw Error(`Desktop Profile 有不兼容的包：${JSON.stringify(loaded.skippedBundles)}`)
  return { version: desktopVersion, profile, override: target }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const options = { apply: args.includes('--apply'), revert: args.includes('--revert') }
  if (options.apply && options.revert) throw Error('--apply 与 --revert 只能选一个')
  const desktop = args.indexOf('--desktop')
  const result = desktop >= 0 ? await patchDesktop(args[desktop + 1], args[desktop + 2], options) : await patchWeb(options)
  console.log(JSON.stringify(result))
}
