import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { copyFile, readFile, lstat, mkdir, rename, rm, symlink, readlink, chmod } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COMPANION_PROTOCOL } from './protocol.js'

const execute = (file, args) => new Promise((resolve, reject) => execFile(file, args, { encoding: 'utf8' }, (error, stdout, stderr) => error ? reject(error) : resolve(stdout + '\n' + stderr)))
export const SOURCE = fileURLToPath(new URL('native/Companion.swift', import.meta.url))
export const BUNDLES = fileURLToPath(new URL('native/binaries/', import.meta.url))
export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const installations = new Map()
export async function statFile(path) {
  return lstat(path).catch(error => { if (error.code === 'ENOENT') return null; throw error })
}
export async function verifyCompanion(directory, { arch = process.arch } = {}) {
  const file = join(directory, 'DSHCallCompanion'), manifestFile = join(directory, 'manifest.json')
  for (const path of [file, manifestFile]) {
    const stat = await statFile(path)
    if (!stat?.isFile()) throw Error('桌面悬浮组件缺失或文件类型无效')
  }
  if (!((await lstat(file)).mode & 0o111)) throw Error('桌面悬浮组件缺少执行权限')
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
  if (manifest.protocol !== COMPANION_PROTOCOL) throw Error('桌面悬浮组件协议不匹配')
  if (manifest.arch !== arch) throw Error('桌面悬浮组件架构不匹配：' + manifest.arch)
  if (hash(await readFile(SOURCE)) !== manifest.sourceHash) throw Error('桌面悬浮源码已更新')
  const binary = await readFile(file)
  if (hash(binary) !== manifest.binaryHash) throw Error('桌面悬浮组件二进制校验失败')
  if (process.platform === 'darwin' && isMachO(binary)) {
    let signature
    try { signature = await execute('/usr/bin/codesign', ['--display', '--verbose=4', file]) } catch { throw Error('桌面悬浮组件代码签名校验失败') }
    if (!/flags=.*runtime/.test(signature)) throw Error('桌面悬浮组件缺少 Hardened Runtime 签名')
  }
  return file
}

function isMachO(bytes) {
  if (bytes.length < 4) return false
  const magic = bytes.readUInt32BE(0)
  return magic === 0xcafebabe || magic === 0xbebafeca || magic === 0xfeedfacf || magic === 0xcffaedfe
}

export function prepareCompanion(current, { bundles = BUNDLES, arch = process.arch } = {}) {
  if (installations.has(current)) return installations.get(current)
  const installation = install(current, bundles, arch).finally(() => installations.delete(current))
  installations.set(current, installation)
  return installation
}

async function install(current, bundles, arch) {
  if (!['arm64', 'x64'].includes(arch)) throw Error('当前设备架构尚不支持桌面悬浮')
  const bundle = join(bundles, 'darwin-' + arch)
  await verifyCompanion(bundle, { arch })
  const root = dirname(current), previous = join(root, 'previous')
  for (const pointer of [current, previous]) {
    const info = await statFile(pointer)
    if (info && !info.isSymbolicLink()) throw Error('桌面悬浮版本目录无效，无法安全恢复')
  }
  await mkdir(root, { recursive: true, mode: 0o700 })
  const stage = join(root, 'release-' + randomUUID()), pointer = current + '.' + randomUUID(), saved = previous + '.' + randomUUID()
  let published = false
  try {
    await mkdir(stage, { mode: 0o700 })
    await copyFile(join(bundle, 'DSHCallCompanion'), join(stage, 'DSHCallCompanion'))
    await chmod(join(stage, 'DSHCallCompanion'), 0o700)
    await copyFile(join(bundle, 'manifest.json'), join(stage, 'manifest.json'))
    await chmod(join(stage, 'manifest.json'), 0o600)
    await verifyCompanion(stage, { arch })
    let prior = null
    if (await statFile(current)) {
      try { await verifyCompanion(current, { arch }); prior = await readlink(current) } catch { /* Preserve the last verified rollback when current is damaged. */ }
    }
    if (prior) {
      await symlink(prior, saved)
      await rename(saved, previous)
    }
    await symlink(stage, pointer)
    await rename(pointer, current)
    published = true
    return join(current, 'DSHCallCompanion')
  } finally {
    await rm(pointer, { force: true })
    await rm(saved, { force: true })
    if (!published) await rm(stage, { recursive: true, force: true })
  }
}
