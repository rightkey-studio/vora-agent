import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { programAccess, programLink } from '../../program-access.js'
import { antigravityKind, opencodeKind, piKind } from '../../program-kinds.js'
import { piEnv, piExecutable, piVersion } from '../pi/cli.js'
import { checkArchive, windowsProgram } from './windows-program.js'
import { downloadRelease, windowsRelease } from './windows-release.js'

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'vora-install-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 4 }))
  return root
}

test('only the intended stable GitHub release, target architecture and digest are accepted', () => {
  for (const [id, repo, arch, name] of [
    ['opencode', 'anomalyco/opencode', 'x64', 'opencode-windows-x64-baseline.zip'],
    ['opencode', 'anomalyco/opencode', 'arm64', 'opencode-windows-arm64.zip'],
    ['pi', 'earendil-works/pi', 'x64', 'pi-windows-x64.zip'],
    ['pi', 'earendil-works/pi', 'arm64', 'pi-windows-arm64.zip'],
  ]) {
    const release = windowsRelease(id, arch, '1.0.0')
    assert.equal(release.manifest, `https://api.github.com/repos/${repo}/releases/latest`)
    const url = `https://github.com/${repo}/releases/download/v1.2.3/${name}`
    const asset = { name, browser_download_url: url, digest: 'sha256:' + '0'.repeat(64), size: 42 }
    const valid = { tag_name: 'v1.2.3', assets: [asset] }
    assert.equal(release.read(valid).url, url)
    for (const bad of [{ size: 0 }, { size: 2 ** 31 }, { digest: null }, { browser_download_url: url.replace(repo, 'other/fork') }, { name: 'other.zip' }]) {
      assert.throws(() => release.read({ ...valid, assets: [{ ...asset, ...bad }] }))
    }
    assert.throws(() => release.read({ ...valid, prerelease: true }))
    assert.throws(() => release.read({ ...valid, tag_name: 'v0.0.1' }))
  }
  assert.throws(() => windowsRelease('opencode', 'ia32', '1.0.0'))
})

test('Google manifests bind the release to a specific GCS bucket, version and architecture', () => {
  for (const [arch, platform, folder] of [['x64', 'amd64', 'x64'], ['arm64', 'arm64', 'arm']]) {
    const release = windowsRelease('antigravity', arch, '1.6.1')
    assert.ok(release.manifest.endsWith(`/manifests/windows_${platform}.json`))
    const url = `https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.5-123/windows-${folder}/cli_windows_${arch}.exe`
    const data = { version: '1.6.5', url, sha512: 'a'.repeat(128) }
    assert.equal(release.read(data).url, url)
    for (const bad of [{ sha512: null }, { version: '1.6.7' }, { url: url.replace('public', 'other') }, { url: url + '/..' }]) {
      assert.throws(() => release.read({ ...data, ...bad }))
    }
  }
})

test('streamed bytes must match the declared digest and redirects cannot leave the publisher CDN', async t => {
  const root = await temporary(t)
  const release = windowsRelease('antigravity', 'x64', '1.6.1')
  const data = { version: '1.6.5', url: 'https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.5-123/windows-x64/cli_windows_x64.exe',
    sha512: createHash('sha512').update('expected').digest('hex') }
  let payload = 'tampered'
  const stub = t.mock.method(https, 'get', (url, options, receive) => {
    const metadata = url === release.manifest
    const stream = Readable.from([Buffer.from(metadata ? JSON.stringify(data) : payload)])
    stream.statusCode = payload === 'redirect' ? 302 : 200
    stream.headers = { location: 'https://example.org/other' }
    receive(stream)
    return Object.assign(new EventEmitter(), { setTimeout() {} })
  })
  syncBuiltinESMExports()
  t.after(() => { stub.mock.restore(); syncBuiltinESMExports() })
  const download = () => downloadRelease({ release, file: join(root, payload), env: { HTTPS_PROXY: 'http://localhost:1' }, signal: AbortSignal.timeout(2000), onStep() {} })
  await assert.rejects(download(), /校验失败/)
  payload = 'redirect'
  await assert.rejects(download(), /HTTP 302/)
  payload = 'expected'
  assert.equal(await download(), '1.6.5')
  assert.equal(await readFile(join(root, payload), 'utf8'), payload)
})

test('Windows archive extraction rejects paths outside staging, links, duplicates and expanded-size overflow', () => {
  const file = '-rw-r--r--  0 1001  1001  123 Dec 26 02:27 '
  const check = (name, line = file) => checkArchive(['pi.exe', name], [file + 'pi.exe', line + name], 'pi.exe')
  check('native/support.dll')
  for (const bad of ['../x', 'C:/x', '/x', 'x\\..\\file', 'x:y', 'PI.EXE', 'CON.txt', 'x./a', 'abc /a']) assert.throws(() => check(bad))
  assert.throws(() => check('link', 'l' + file.slice(1)))
  assert.throws(() => check('big', file.replace('123', '2147483648')))
})

test('Windows install is offered without Node, including a Pi script with an incompatible Node', async t => {
  const root = await temporary(t)
  for (const create of [piKind, opencodeKind, antigravityKind]) {
    const kind = windowsProgram({ ...create(), find: () => ({ found: false }) }, { root })
    const state = await kind.probe()
    assert.deepEqual(state, { state: 'missing', managed: true, installable: true })
    assert.equal(kind.refusal('install', state), null)
  }
  const pi = windowsProgram({ ...piKind(), find: () => ({ found: true }), probe: () => ({ state: 'missing', node: { ready: false } }) }, { root })
  assert.deepEqual(await pi.probe(), { state: 'missing', managed: true, installable: true })
})

test('cancelling leaves no staging files and a failed attempt can be retried', async t => {
  const root = await temporary(t)
  const started = Promise.withResolvers()
  let calls = 0
  const kind = windowsProgram({ ...piKind(), find: () => ({ found: false }) }, {
    root, arch: 'x64', async download({ signal }) {
      calls++
      if (calls === 2) {
        started.resolve()
        await delay(30_000, null, { signal })
      }
      throw new Error('download failed')
    },
  })
  const access = programAccess({ kind })
  assert.equal((await access.start('install')).state, 'installing')
  await t.waitFor(async () => assert.equal((await access.status()).failure?.kind, 'install'))
  assert.equal((await access.status()).failure.message, 'download failed')
  assert.equal((await access.start('install')).failure, null)
  await started.promise
  await access.start('install')
  assert.equal(calls, 2)
  assert.equal((await access.cancel()).state, 'missing')
  assert.deepEqual(await readdir(join(root, 'programs', 'pi')), [])
})

test('verified updates bind a new engine while leaving the previous program untouched', { skip: process.platform !== 'win32' }, async t => {
  const root = await temporary(t)
  const previous = join(root, 'external', 'agy.exe')
  await mkdir(dirname(previous))
  await writeFile(previous, 'unchanged')
  let closed = 0
  const kind = windowsProgram({
    ...antigravityKind(), find: () => ({ found: true, path: previous }),
    probe: (_link, located) => located.managed ? { state: 'signed-out', path: located.path } : { state: 'outdated', version: '1.0.0', path: previous },
    createEngine: ({ binaryPath }) => ({ binaryPath, renew() {}, forgetModels() {}, shutdown() { closed++ } }),
  }, { root, download: async ({ file }) => { await copyFile(process.execPath, file); return process.versions.node } })
  const link = programLink({ kind, conductor: { attachEngine() {}, detachEngine() {} }, connection: {} })
  link.find()
  assert.equal(link.engine.binaryPath, previous)
  const access = programAccess({ kind, link })
  assert.equal((await access.start('update')).state, 'updating')
  await t.waitFor(() => assert.ok(link.engine?.binaryPath === kind.find().path && kind.find().managed), { timeout: 10_000 })
  assert.equal(closed, 1)
  assert.equal((await access.status()).state, 'signed-out')
  assert.equal((await access.status()).managed, true)
  assert.equal(await readFile(previous, 'utf8'), 'unchanged')
  await access.close()
})

test('script-based Pi uses the selected Node for both its version and RPC without changing the parent Path', { skip: process.platform !== 'win32' }, async t => {
  const root = await temporary(t)
  const script = join(root, 'cli.cjs')
  await writeFile(script, 'console.log(process.versions.node)')
  const env = { Path: dirname(process.execPath), SystemRoot: process.env.SystemRoot, HTTPS_PROXY: 'http://localhost:1' }
  const path = join(root, 'old', 'node.exe')
  const args = [script]
  assert.equal((await piVersion({ path, args }, { env })).version, process.versions.node)
  const child = await piEnv({ env, args, dataDir: root, home: root, binaryPath: path, setup: {} })
  assert.equal(piExecutable(path, args, child), process.execPath)
  assert.equal(env.PATH, undefined)
})

test('a redirected installation directory is refused before download', async t => {
  const root = await temporary(t)
  const destination = join(root, 'user-files')
  const link = join(root, 'programs')
  await mkdir(destination)
  await symlink(destination, link, process.platform === 'win32' ? 'junction' : 'dir')
  let started = false
  try {
    const kind = windowsProgram(piKind(), { root, arch: 'x64', download: () => { started = true } })
    const result = await kind.run('install', { onStep() {} }).done
    assert.equal(result.ok, false)
    assert.equal(started, false)
    assert.deepEqual(await readdir(destination), [])
  } finally {
    await unlink(link)
  }
})

test('an executable reporting the wrong release never replaces an existing installation', { skip: process.platform !== 'win32' }, async t => {
  const root = await temporary(t)
  const previous = join(root, 'programs', 'antigravity', '1.0.0-abcdef', 'agy.exe')
  await mkdir(dirname(previous), { recursive: true })
  await writeFile(previous, 'unchanged')
  const kind = windowsProgram(antigravityKind(), {
    root, download: async ({ file }) => { await copyFile(process.execPath, file); return '1.6.5' },
  })
  const result = await kind.run('update', { onStep() {} }).done
  assert.equal(result.ok, false)
  assert.match(result.message, /版本不匹配/)
  assert.equal(kind.find().path, previous)
  assert.deepEqual(await readdir(dirname(dirname(previous))), ['1.0.0-abcdef'])
})
