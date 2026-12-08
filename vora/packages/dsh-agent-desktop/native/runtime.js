import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

export const NATIVE_ROOT = fileURLToPath(new URL('.', import.meta.url))
export const UPSTREAM_VERSION = '0.9.4'
export const sha256 = value => createHash('sha256').update(value).digest('hex')

export async function resolveNative(arch, root = NATIVE_ROOT) {
  if (!['arm64', 'x64'].includes(arch)) throw Error('桌面控制原生程序架构无效')
  const directory = join(root, 'binaries', 'darwin-' + arch)
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  const upstream = JSON.parse(await readFile(join(root, 'upstream.json'), 'utf8'))
  const source = await readFile(join(root, 'appkit_bridge.m'))
  if (manifest.version !== UPSTREAM_VERSION || upstream.version !== UPSTREAM_VERSION || manifest.arch !== arch || manifest.sourceSha256 !== sha256(source) || manifest.archiveSha256 !== upstream.archiveSha256) throw Error('桌面控制原生程序与修复源码不一致，请重新构建')
  const runtime = { binary: join(directory, 'agent-desktop'), helper: join(directory, 'agent-desktop-macos-helper') }
  for (const [key, path] of Object.entries(runtime)) {
    await access(path, constants.X_OK)
    if (sha256(await readFile(path)) !== manifest[key + 'Sha256']) throw Error('桌面控制原生程序校验失败，请重新构建')
  }
  return runtime
}
