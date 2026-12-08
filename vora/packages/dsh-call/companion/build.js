import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SOURCE, BUNDLES, hash, verifyCompanion } from './artifact.js'
import { COMPANION_PROTOCOL } from './protocol.js'

const execute = promisify(execFile)
export async function probeCompanion(binary) {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, DSH_COMPANION_TEST_PASSIVE: '1' } })
  await new Promise((resolve, reject) => {
    let buffer = '', hello = false, settled = false
    const finish = error => { if (settled) return; settled = true; clearTimeout(timer); error ? reject(error) : resolve() }
    const timer = setTimeout(() => { child.kill('SIGKILL'); finish(Error('桌面悬浮组件握手超时')) }, 10000)
    child.once('error', finish)
    child.once('exit', code => finish(hello && code === 0 ? null : Error('桌面悬浮组件握手失败')))
    child.stdin.on('error', error => { child.kill(); finish(error) })
    child.stderr.resume()
    child.stdout.on('data', bytes => {
      if (hello) return
      buffer += bytes
      if (buffer.length > 1048576) { child.kill(); finish(Error('桌面悬浮组件握手消息超限')); return }
      if (!buffer.includes('\n')) return
      try {
        const message = JSON.parse(buffer.split('\n')[0])
        if (message.type !== 'hello' || message.protocol !== COMPANION_PROTOCOL) throw Error('桌面悬浮组件握手协议无效')
        hello = true; child.stdin.end()
      } catch (error) { child.kill(); finish(error) }
    })
  })
}

export async function buildCompanionBundles({ check = false } = {}) {
  for (const arch of ['arm64', 'x64']) {
    const directory = join(BUNDLES, 'darwin-' + arch)
    try { await verifyCompanion(directory, { arch }); continue } catch (error) { if (check) throw error }
    if (process.platform !== 'darwin') throw Error('请在 macOS 构建插件内置桌面悬浮组件')
    const stage = await mkdtemp(join(tmpdir(), 'dsh-companion-build-'))
    try {
      const binary = join(stage, 'DSHCallCompanion'), sourceFile = join(stage, 'Companion.swift'), source = await readFile(SOURCE)
      await writeFile(sourceFile, source)
      await execute('/usr/bin/xcrun', ['swiftc', '-O', '-target', (arch === 'arm64' ? 'arm64' : 'x86_64') + '-apple-macosx13.0', '-module-cache-path', join(stage, 'module-cache'), sourceFile, '-o', binary, '-framework', 'AppKit', '-framework', 'WebKit'], { timeout: 120000 })
      // macOS taskgated rejects an ad-hoc child process without the runtime
      // flag on current system releases, even when codesign verification passes.
      await execute('/usr/bin/codesign', ['--force', '--sign', '-', '--options', 'runtime', binary])
      await execute('/usr/bin/codesign', ['--verify', '--strict', binary])
      const actual = (await execute('/usr/bin/lipo', ['-archs', binary])).stdout.trim()
      if (actual !== (arch === 'arm64' ? 'arm64' : 'x86_64')) throw Error('桌面悬浮组件架构校验失败')
      await writeFile(join(stage, 'manifest.json'), JSON.stringify({ protocol: COMPANION_PROTOCOL, arch, sourceHash: hash(source), binaryHash: hash(await readFile(binary)) }, null, 2) + '\n')
      await verifyCompanion(stage, { arch })
    if (arch === process.arch) await probeCompanion(binary)
      await mkdir(directory, { recursive: true })
      for (const name of ['DSHCallCompanion', 'manifest.json']) {
        const candidate = join(directory, name + '.next')
        await writeFile(candidate, await readFile(join(stage, name)), { mode: name === 'DSHCallCompanion' ? 0o755 : 0o644 })
        await rename(candidate, join(directory, name))
      }
      console.log('built desktop companion: darwin-' + arch)
    } finally { await rm(stage, { recursive: true, force: true }) }
  }
}
