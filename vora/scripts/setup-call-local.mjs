import { mkdtemp, mkdir, readFile, copyFile, rm, rename, writeFile, lstat, link } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { buildCallEcho } from './build-call-echo.mjs'
import { nativeSourceHash, nativeDirectory, NATIVE_FILES } from '../packages/dsh-call/dsh/native-build.js'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { LOCAL_RUNTIME, KWS_MODEL, KWS_ARCHIVE_SHA256, KWS_FILES } from '../packages/dsh-call/dsh/local-assets.js'

const execute = promisify(execFile)
const sha256 = data => createHash('sha256').update(data).digest('hex')
const regular = async (file, directory = false) => {
  const stat = await lstat(file)
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) throw new Error('本机音频组件路径必须为普通' + (directory ? '目录' : '文件'))
}
async function existingModels(directory) {
  await regular(directory, true); await regular(join(directory, KWS_MODEL), true)
  await regular(join(directory, 'build.json')); await regular(join(directory, 'audio-bridge'))
  const record = await readFile(join(directory, 'build.json'), 'utf8')
  const build = JSON.parse(record)
  if (build.arch !== process.arch || build.model !== KWS_MODEL || build.archiveSha256 !== KWS_ARCHIVE_SHA256) throw new Error('现有本机音频组件的架构或唤醒模型版本不匹配，未更新音频桥')
  for (const file of KWS_FILES) {
    const path = join(directory, KWS_MODEL, file)
    await regular(path)
    if (!/^[a-f0-9]{64}$/.test(build.modelHashes?.[file] || '') || sha256(await readFile(path)) !== build.modelHashes[file]) throw new Error('现有唤醒模型校验失败，未更新音频桥')
  }
  return { build, record }
}

export function parseSetupOptions(args) {
  const options = {}
  for (let index = 0; index < args.length; index++) {
    const key = args[index]
    if (key === '--audio-only') { options.audioOnly = true; continue }
    if (!['--directory', '--archive', '--aec-archive'].includes(key)) throw new Error('未知安装参数：' + key)
    const value = args[++index]
    if (!value || value.startsWith('--')) throw new Error(key + ' 缺少路径')
    options[key === '--directory' ? 'directory' : key === '--aec-archive' ? 'aecArchive' : 'archive'] = value
  }
  if (options.audioOnly && options.archive) throw new Error('--audio-only 只复用现有模型，不能与 --archive 同用')
  return options
}

export async function setupCallLocal({ directory = LOCAL_RUNTIME, archive, aecArchive, audioOnly = false, run = execute, replace = rename, buildEcho = buildCallEcho } = {}) {
  if (process.platform !== 'darwin') throw new Error('本机常驻音频当前需要 macOS')
  if (audioOnly && archive) throw new Error('--audio-only 只复用现有模型，不能与 --archive 同用')
  const destination = resolve(directory)
  // Model validation is read-only: this mode cannot repair or replace an installed model.
  const installed = audioOnly ? await existingModels(destination) : null
  const temporary = await mkdtemp(join(tmpdir(), 'dsh-call-setup-'))
  let staging, retainRecovery = false
  try {
    const source = join(temporary, 'audio.swift'), plist = join(temporary, 'Info.plist')
    for (const file of NATIVE_FILES) await copyFile(new URL(file, nativeDirectory), join(temporary, file))
    if (!audioOnly) {
      const archivePath = archive ? resolve(archive) : join(temporary, 'model.tar.bz2')
      if (!archive) await run('curl', ['--fail', '--location', '--silent', '--show-error', '--max-time', '180', `https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/${KWS_MODEL}.tar.bz2`, '--output', archivePath], { timeout: 190000 })
      if (sha256(await readFile(archivePath)) !== KWS_ARCHIVE_SHA256) throw new Error('唤醒模型校验失败，未安装')
      await run('tar', ['-xjf', archivePath, '-C', temporary, ...KWS_FILES.map(file => `${KWS_MODEL}/${file}`)])
    }
    const echoLibrary = await buildEcho(temporary, run, aecArchive)
    await run('xcrun', ['swiftc', '-O', '-module-cache-path', join(temporary, 'swift-cache'), source, echoLibrary, '-import-objc-header', join(temporary, 'echo-cancellation.h'), '-lc++', '-o', join(temporary, 'audio-bridge'), '-framework', 'AVFoundation', '-framework', 'CoreAudio', '-framework', 'CoreFoundation', '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist', '-Xlinker', plist], { timeout: 180000, maxBuffer: 1024 * 1024 })
    await run('codesign', ['--force', '--sign', '-', '--identifier', 'local.dsh.call.audio', join(temporary, 'audio-bridge')])
    const compiledSourceHash = await nativeSourceHash(pathToFileURL(temporary + '/'))
    if (compiledSourceHash !== await nativeSourceHash()) throw new Error('编译期间音频源码发生变化，未安装')
    let build
    if (audioOnly) {
      const current = await existingModels(destination)
      if (current.record !== installed.record) throw new Error('编译期间安装记录发生变化，未更新音频桥')
      build = { ...installed.build }
    } else {
      await mkdir(join(destination, KWS_MODEL), { recursive: true, mode: 0o700 })
      for (const file of KWS_FILES) await copyFile(join(temporary, KWS_MODEL, file), join(destination, KWS_MODEL, file))
      const modelHashes = Object.fromEntries(await Promise.all(KWS_FILES.map(async file => [file, sha256(await readFile(join(temporary, KWS_MODEL, file)))])))
      build = { modelHashes, arch: process.arch, model: KWS_MODEL, archiveSha256: KWS_ARCHIVE_SHA256 }
    }
    build.sourceHash = compiledSourceHash; build.binaryHash = sha256(await readFile(join(temporary, 'audio-bridge')))
    staging = await mkdtemp(join(destination, '.audio-install-'))
    await copyFile(join(temporary, 'audio-bridge'), join(staging, 'audio-bridge'))
    await writeFile(join(staging, 'build.json'), JSON.stringify(build) + '\n', { flag: 'wx', mode: 0o600 })
    if (audioOnly) await link(join(destination, 'audio-bridge'), join(staging, 'previous-bridge'))
    let bridgeReplaced = false
    try {
      await replace(join(staging, 'audio-bridge'), join(destination, 'audio-bridge')); bridgeReplaced = true
      await replace(join(staging, 'build.json'), join(destination, 'build.json'))
    } catch (error) {
      if (audioOnly && bridgeReplaced) {
        try { await rename(join(staging, 'previous-bridge'), join(destination, 'audio-bridge')) }
        catch (recovery) { retainRecovery = true; throw new AggregateError([error, recovery], '音频桥回滚失败，原组件保留在：' + staging) }
      }
      throw error
    }
    return { directory: destination, audioOnly, sourceHash: build.sourceHash, binaryHash: build.binaryHash }
  } finally {
    if (staging && !retainRecovery) await rm(staging, { recursive: true, force: true })
    await rm(temporary, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await setupCallLocal(parseSetupOptions(process.argv.slice(2)))
  console.log((result.audioOnly ? '本地音频桥已更新，现有离线唤醒模型保持原样：' : '本地音频组件和离线唤醒模型已安装：') + result.directory)
}
