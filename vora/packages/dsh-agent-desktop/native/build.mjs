import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile, copyFile, mkdir, chmod, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { NATIVE_ROOT, sha256 } from './runtime.js'

const upstream = JSON.parse(await readFile(join(NATIVE_ROOT, 'upstream.json'), 'utf8'))
const cargo = process.env.CARGO ?? 'cargo'
const run = (file, args, options = {}) => execFileSync(file, args, { stdio: 'inherit', ...options })
const temporary = await mkdtemp(join(tmpdir(), 'dsh-agent-desktop-build-'))
try {
  const archive = process.argv[2] ? resolve(process.argv[2]) : join(temporary, 'source.tar.gz')
  if (!process.argv[2]) run('curl', ['--fail', '--location', '--max-time', '120', upstream.sourceUrl, '--output', archive])
  if (sha256(await readFile(archive)) !== upstream.archiveSha256) throw Error('上游源码发行包校验失败')
  const source = join(temporary, 'source')
  await mkdir(source)
  run('tar', ['-xzf', archive, '-C', source, '--strip-components=1'])
  const bridge = join(source, upstream.sourcePath)
  if (sha256(await readFile(bridge)) !== upstream.originalSourceSha256) throw Error('上游 AppKit 源码与固定版本不符')
  await copyFile(join(NATIVE_ROOT, 'appkit_bridge.m'), bridge)
  const env = { ...process.env, MACOSX_DEPLOYMENT_TARGET: upstream.deploymentTarget }
  for (const [arch, target] of [['arm64', 'aarch64-apple-darwin'], ['x64', 'x86_64-apple-darwin']]) {
    run(cargo, ['+' + upstream.rustVersion, 'build', '--locked', '--release', '--target', target, '-p', 'agent-desktop', '-p', 'agent-desktop-macos', '--bins'], { cwd: source, env })
    const directory = join(NATIVE_ROOT, 'binaries', 'darwin-' + arch)
    await mkdir(directory, { recursive: true })
    const manifest = { version: upstream.version, arch, target, rustVersion: upstream.rustVersion, deploymentTarget: upstream.deploymentTarget, archiveSha256: upstream.archiveSha256, sourceSha256: sha256(await readFile(bridge)) }
    for (const [key, name] of [['binary', 'agent-desktop'], ['helper', 'agent-desktop-macos-helper']]) {
      const path = join(directory, name)
      await copyFile(join(source, 'target', target, 'release', name), path)
      await chmod(path, 0o755)
      run('/usr/bin/codesign', ['--force', '--sign', '-', path])
      manifest[key + 'Sha256'] = sha256(await readFile(path))
    }
    await writeFile(join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  }
} finally { await rm(temporary, { recursive: true, force: true }) }
