import assert from 'node:assert/strict'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import {
  MEDIA_PATH,
  PARSE_MEDIA_PATH,
  createContentApp,
  createHttpsMediaFetch,
  ensureContentRoot,
  loadSessionState,
  resolveNativeRoot,
  safeMediaUrl,
  saveSessionState,
} from './index.mjs'

test('the data directory moves along from its former name, never over another one, and is a real directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-paths-'))
  try {
    const data = join(root, 'data')
    mkdirSync(join(data, 'inspiration', 'parse'), { recursive: true, mode: 0o700 })
    writeFileSync(join(data, 'inspiration', 'parse', 'kept'), '')

    const resolved = ensureContentRoot(data)
    assert.equal(resolved, join(data, 'content'))
    assert.equal(existsSync(join(data, 'inspiration')), false)
    assert.equal(existsSync(join(resolved, 'parse', 'kept')), true)
    if (process.platform !== 'win32') assert.equal(lstatSync(resolved).mode & 0o777, 0o700)

    mkdirSync(join(data, 'inspiration'), { recursive: true, mode: 0o700 })
    assert.throws(() => ensureContentRoot(data), /同时存在/)

    const linkBase = join(root, 'link-data')
    mkdirSync(linkBase, { mode: 0o700 })
    symlinkSync(resolved, join(linkBase, 'content'), process.platform === 'win32' ? 'junction' : 'dir')
    assert.throws(() => ensureContentRoot(linkBase), /真实目录/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('sign-ins made in the former connection window are removed once, and a sign-in of the app itself stays', () => {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-former-'))
  try {
    const data = join(root, 'data'), webkit = join(root, 'webkit'), content = ensureContentRoot(data)
    const store = join(webkit, 'DSHContentBrowser', 'WebsiteDataStore')
    for (const path of [store, join(webkit, 'other.app'), join(content, 'douyin'), join(content, 'xiaohongshu', 'WebView2'), join(content, 'parse')]) mkdirSync(path, { recursive: true })
    writeFileSync(join(content, 'douyin', 'dsh-auth-state.json'), '{}')
    ensureContentRoot(data, { webkit })
    assert.deepEqual(readdirSync(webkit), ['other.app'])
    assert.deepEqual(readdirSync(content), ['parse'])

    saveSessionState(content, 'douyin', { version: 1, account: null, confirmedAt: 1, pause: null })
    mkdirSync(store, { recursive: true })
    ensureContentRoot(data, { webkit })
    assert.equal(loadSessionState(content, 'douyin').hasSavedSession, true)
    assert.ok(existsSync(store), 'nothing former is left here, so nothing is looked for')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('what is known of a sign-in is kept in a private file', () => {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-auth-'))
  try {
    const contentRoot = ensureContentRoot(root)
    assert.deepEqual(loadSessionState(contentRoot, 'douyin'), {
      hasSavedSession: false,
      value: { version: 1, account: null, confirmedAt: null, pause: null },
    })
    saveSessionState(contentRoot, 'douyin', { version: 1, account: { id: 'sec-1', name: '演示账号' }, confirmedAt: 1700000000000, pause: null })
    const stateFile = join(contentRoot, 'douyin', 'login.json')
    if (process.platform !== 'win32') {
      assert.equal(lstatSync(stateFile).mode & 0o777, 0o600)
      chmodSync(stateFile, 0o644)
      assert.throws(() => loadSessionState(contentRoot, 'douyin'), { code: 'state-unavailable' })
      chmodSync(stateFile, 0o600)
    }
    const loaded = loadSessionState(contentRoot, 'douyin')
    assert.equal(loaded.hasSavedSession, true)
    assert.equal(loaded.value.account.id, 'sec-1')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the native helper is looked for where it was named, then in the packaged app, then in the checkout', () => {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-native-'))
  const prevEnv = process.env.VORA_CONTENT_NATIVE_DIR
  const prevResources = process.resourcesPath
  try {
    const explicit = join(root, 'explicit')
    assert.equal(resolveNativeRoot(explicit), resolve(explicit))

    const envDir = join(root, 'env-native')
    process.env.VORA_CONTENT_NATIVE_DIR = envDir
    assert.equal(resolveNativeRoot(), resolve(envDir))
    delete process.env.VORA_CONTENT_NATIVE_DIR

    const packaged = join(root, 'resources', 'apps', 'content', 'native')
    mkdirSync(packaged, { recursive: true })
    Object.defineProperty(process, 'resourcesPath', { value: join(root, 'resources'), configurable: true })
    assert.equal(resolveNativeRoot(), packaged)

    Object.defineProperty(process, 'resourcesPath', { value: undefined, configurable: true })
    assert.equal(resolve(resolveNativeRoot()), join(import.meta.dirname, 'native'))
  } finally {
    if (prevEnv === undefined) delete process.env.VORA_CONTENT_NATIVE_DIR
    else process.env.VORA_CONTENT_NATIVE_DIR = prevEnv
    Object.defineProperty(process, 'resourcesPath', { value: prevResources, configurable: true })
    rmSync(root, { recursive: true, force: true })
  }
})

test('Media URL allowlist, node:https fetcher abort/cleanup, and createContentApp lifecycle', async () => {
  assert.equal(safeMediaUrl('douyin', 'https://p3.douyinpic.com/a.png'), 'https://p3.douyinpic.com/a.png')
  assert.equal(safeMediaUrl('xiaohongshu', 'http://sns-webpic.xhscdn.com/a.jpg'), 'https://sns-webpic.xhscdn.com/a.jpg')
  assert.equal(safeMediaUrl('douyin', 'https://evil.example/a.png'), null)
  assert.equal(safeMediaUrl('douyin', 'http://p3.douyinpic.com/a.png'), null)

  const media = createHttpsMediaFetch({ maxSockets: 2 })
  const aborted = AbortSignal.abort(new Error('cancelled'))
  await assert.rejects(() => media.fetch('https://p3.douyinpic.com/a.png', { signal: aborted }), /cancelled/)
  media.destroy()

  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-app-'))
  try {
    const app = createContentApp({ dataHome: root, downloads: join(root, 'downloads') })
    const status = await app.dispatch('social/status', {})
    assert.equal(status.ok, true)
    assert.equal(status.value.length, 2)
    assert.equal((await app.openMedia(MEDIA_PATH + '/' + 'a'.repeat(64))).status, 404)
    assert.equal((await app.openMedia(PARSE_MEDIA_PATH + '/invalid')).status, 404)
    await app.close()
    assert.equal((await app.dispatch('social/status', {})).ok, false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('app-content contains zero Cordis or DSH imports', () => {
  const dir = import.meta.dirname
  for (const rel of readdirSync(dir, { recursive: true })) {
    if (!/\.(?:m?js|jsx)$/u.test(rel) || rel.startsWith('resolver')) continue
    const text = readFileSync(join(dir, rel), 'utf8')
    assert.doesNotMatch(text, /@deepseek-ai\/(?:cordis|dsh-)/u, rel)
    assert.doesNotMatch(text, /from\s+['"]undici['"]/u, rel)
  }
})

test('createHttpsMediaFetch does not reject fake-IP proxy (198.18.0.0/15) DNS answers', async () => {
  const { default: https } = await import('node:https')
  const { execFileSync } = await import('node:child_process')
  const dir = mkdtempSync(join(tmpdir(), 'vora-content-tls-'))
  try {
    const keyPath = join(dir, 'key.pem')
    const certPath = join(dir, 'cert.pem')
    // Git for Windows ships OpenSSL outside the default PATH.
    const bundled = process.platform === 'win32' && process.env.ProgramFiles && join(process.env.ProgramFiles, 'Git/usr/bin/openssl.exe')
    execFileSync(bundled && existsSync(bundled) ? bundled : 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-keyout', keyPath, '-out', certPath,
      '-days', '1', '-nodes', '-subj', '/CN=127.0.0.1',
    ], { stdio: 'ignore', windowsHide: true })
    const server = https.createServer({ key: readFileSync(keyPath), cert: readFileSync(certPath) }, (req, res) => {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end(Buffer.from([1, 2, 3, 4]))
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    const media = createHttpsMediaFetch({ maxSockets: 2 })
    // Verify createHttpsMediaFetch has no private/fake-IP (198.18.0.0/15) rejection logic and connects cleanly.
    const prevReject = process.env.NODE_TLS_REJECT_UNAUTHORIZED
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
    try {
      const response = await media.fetch(`https://127.0.0.1:${port}/media.png`, { method: 'GET' })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/png')
      const chunks = []
      for await (const chunk of response.body) chunks.push(Buffer.from(chunk))
      assert.deepEqual(Buffer.concat(chunks), Buffer.from([1, 2, 3, 4]))
      // Also verify HEAD drains cleanly without hanging the socket pool.
      const head = await media.fetch(`https://127.0.0.1:${port}/media.png`, { method: 'HEAD' })
      assert.equal(head.status, 200)
      assert.equal(head.body, null)
    } finally {
      if (prevReject === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED
      else process.env.NODE_TLS_REJECT_UNAUTHORIZED = prevReject
      media.destroy()
      server.closeAllConnections()
      await new Promise(resolve => server.close(resolve))
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the dialogs of content take the layers every App shares, so a shared menu opens above them', async () => {
  const { CSS } = await import('./ui/styles.js')
  for (const layer of ['scrim', 'modal', 'float']) assert.ok(CSS.includes(`--org-layer-${layer}:var(--vora-z-${layer})`), layer)
})
