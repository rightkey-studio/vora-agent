import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { BINARY, BUNDLES, SOURCE, WIRE_PROTOCOL, hash, verifyBrowserBundle, verifyWindowsBrowser } from '../dsh/social-browser.js'

const execute = promisify(execFile)

// Starts the binary passively and waits for its hello, proving it launches under the current macOS.
async function probe(binary) {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, DSH_SOCIAL_BROWSER_TEST_PASSIVE: '1' } })
  await new Promise((resolve, reject) => {
    let buffer = '', hello = false
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(Error('内容运营连接窗口握手超时')) }, 10000)
    child.once('error', error => { clearTimeout(timer); reject(error) })
    child.once('exit', code => { clearTimeout(timer); hello && code === 0 ? resolve() : reject(Error('内容运营连接窗口握手失败')) })
    child.stdout.on('data', bytes => {
      if (hello) return
      buffer += bytes
      if (!buffer.includes('\n')) return
      try {
        const message = JSON.parse(buffer.split('\n')[0])
        if (message.type !== 'hello' || message.protocol !== WIRE_PROTOCOL) throw Error('内容运营连接窗口握手协议无效')
        hello = true; child.stdin.end()
      } catch (error) { child.kill(); reject(error) }
    })
  })
}

export async function buildBrowserBundles({ check = false } = {}) {
  await verifyWindowsBrowser()
  if (process.platform === 'win32') return
  for (const arch of ['arm64', 'x64']) {
    const directory = join(BUNDLES, 'darwin-' + arch)
    try { await verifyBrowserBundle(directory, { arch }); continue } catch (error) { if (check) throw error }
    if (process.platform !== 'darwin') throw Error('请在 macOS 构建内容运营连接窗口')
    const stage = await mkdtemp(join(tmpdir(), 'dsh-social-browser-build-'))
    try {
      const binary = join(stage, BINARY), sourceFile = join(stage, 'SocialBrowser.swift'), source = await readFile(SOURCE)
      await writeFile(sourceFile, source)
      // WKWebsiteDataStore(forIdentifier:) needs macOS 14.
      await execute('/usr/bin/xcrun', ['swiftc', '-O', '-target', (arch === 'arm64' ? 'arm64' : 'x86_64') + '-apple-macosx14.0', '-module-cache-path', join(stage, 'module-cache'), sourceFile, '-o', binary])
      // macOS rejects an ad-hoc child process without the runtime flag on current releases.
      await execute('/usr/bin/codesign', ['--force', '--sign', '-', '--options', 'runtime', binary])
      await execute('/usr/bin/codesign', ['--verify', '--strict', binary])
      const actual = (await execute('/usr/bin/lipo', ['-archs', binary])).stdout.trim()
      if (actual !== (arch === 'arm64' ? 'arm64' : 'x86_64')) throw Error('内容运营连接窗口架构校验失败')
      await writeFile(join(stage, 'manifest.json'), JSON.stringify({ protocol: WIRE_PROTOCOL, arch, sourceHash: hash(source), binaryHash: hash(await readFile(binary)) }, null, 2) + '\n')
      await verifyBrowserBundle(stage, { arch })
      if (arch === process.arch) await probe(binary)
      await mkdir(directory, { recursive: true })
      for (const name of [BINARY, 'manifest.json']) {
        const candidate = join(directory, name + '.next')
        await writeFile(candidate, await readFile(join(stage, name)), { mode: name === BINARY ? 0o755 : 0o644 })
        await rename(candidate, join(directory, name))
      }
      console.log('built content connection window: darwin-' + arch)
    } finally { await rm(stage, { recursive: true, force: true }) }
  }
}
