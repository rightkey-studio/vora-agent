import assert from 'node:assert/strict'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import {
  BINARY,
  MEDIA_PATH,
  PARSE_MEDIA_PATH,
  createContentApp,
  createHttpsMediaFetch,
  ensureContentRoot,
  loadSessionState,
  resolveNativeRoot,
  resolvePluginsRoot,
  safeMediaUrl,
  saveSessionState,
  storeDirectory,
  storeIdentifier,
  verifyBrowserBundle,
  verifyWindowsBrowser,
} from './index.mjs'

test('app-content preserves exact data paths, legacy inspiration adoption, conflict halt and symlink rejection', () => {
  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-paths-'))
  try {
    const plugins = join(root, 'plugins')
    const webkit = join(root, 'webkit')
    mkdirSync(join(plugins, 'inspiration', 'douyin'), { recursive: true, mode: 0o700 })
    writeFileSync(join(plugins, 'inspiration', 'parse-downloads.json'), '{}', { mode: 0o600 })
    const oldStore = join(webkit, 'DSHInspirationBrowser', 'WebsiteDataStore', 'legacy-check')
    mkdirSync(oldStore, { recursive: true })

    const resolved = ensureContentRoot(plugins, { webkit })
    assert.equal(resolved, join(plugins, 'content'))
    assert.equal(existsSync(join(plugins, 'inspiration')), false)
    assert.equal(existsSync(join(plugins, 'content', 'parse-downloads.json')), true)
    if (process.platform !== 'win32') {
      assert.equal(lstatSync(resolved).mode & 0o777, 0o700)
    }

    // Conflict when both legacy inspiration and content exist
    mkdirSync(join(plugins, 'inspiration'), { recursive: true, mode: 0o700 })
    assert.throws(() => ensureContentRoot(plugins, { webkit }), /同时存在/)
    rmSync(join(plugins, 'inspiration'), { recursive: true, force: true })

    // Symlink rejection
    const linkBase = join(root, 'link-plugins')
    mkdirSync(linkBase, { mode: 0o700 })
    symlinkSync(resolved, join(linkBase, 'content'))
    assert.throws(() => ensureContentRoot(linkBase, { webkit }), /真实目录/)

    // Relative DSH_PLUGINS_HOME rejection
    assert.throws(() => resolvePluginsRoot('relative/path'), /absolute/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('WebKit store identifiers and auth state file format remain byte-compatible with dsh-content', () => {
  assert.equal(BINARY, 'DSHContentBrowser')
  assert.match(storeIdentifier('douyin'), /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/u)
  assert.equal(storeIdentifier('douyin'), storeIdentifier('douyin'))
  assert.notEqual(storeIdentifier('douyin'), storeIdentifier('xiaohongshu'))
  assert.ok(storeDirectory(storeIdentifier('douyin'), BINARY, '/tmp/webkit').endsWith(join('DSHContentBrowser', 'WebsiteDataStore', storeIdentifier('douyin').toLowerCase())))

  const root = mkdtempSync(join(tmpdir(), 'vora-app-content-auth-'))
  try {
    const contentRoot = ensureContentRoot(root)
    assert.deepEqual(loadSessionState(contentRoot, 'douyin'), {
      hasSavedSession: false,
      value: { version: 1, account: null, confirmedAt: null, pause: null },
    })
    saveSessionState(contentRoot, 'douyin', {
      version: 1,
      account: { id: 'sec-1', name: '演示账号' },
      confirmedAt: 1700000000000,
      pause: null,
    })
    const stateFile = join(contentRoot, 'douyin', 'dsh-auth-state.json')
    assert.equal(existsSync(stateFile), true)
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

test('Native binary discovery order and prebuilt browser bundles verify cleanly', async () => {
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
    const fallback = resolveNativeRoot()
    assert.ok(fallback.endsWith(join('packages', 'app-content', 'native')) || fallback.endsWith(join('packages', 'app-content', 'native') + '/'))

    await verifyWindowsBrowser(join(fallback, 'binaries', 'win32-x64'))
    if (process.platform === 'darwin' && ['arm64', 'x64'].includes(process.arch)) {
      const bin = await verifyBrowserBundle(join(fallback, 'binaries', 'darwin-' + process.arch), { arch: process.arch })
      assert.ok(existsSync(bin))
    }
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
    const app = createContentApp({ pluginsRoot: root })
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
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-keyout', keyPath, '-out', certPath,
      '-days', '1', '-nodes', '-subj', '/CN=127.0.0.1',
    ], { stdio: 'ignore' })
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

test('content RPCs, openMedia and workbenchCapture v2 behave identically under DSH and Codex engine configs', async () => {
  const { createWorkbenchApp } = await import('../app-workbench/index.mjs')
  const { createContent } = await import('../../apps/host/content/index.mjs')
  const { SocialLibrary, ParseService } = await import('./index.mjs')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=', 'base64')

  async function runWithEngine(engineName) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), `vora-content-parity-${engineName}-`)))
    try {
      const capabilities = {
        provideCapabilities: () => () => {},
        resolveMainModel: () => ({ engine: engineName, provider: engineName === 'codex' ? 'openai' : 'deepseek-official', model: 'test-model' }),
        completeMainText: async () => ({ text: '{}', model: `${engineName}/test-model` }),
      }
      const workbench = createWorkbenchApp({ pluginsRoot: root, capabilities })
      const { space: createdSpace } = workbench.workbench.createSpace({ key: 'PARITY', name: '引擎对等' }, { kind: 'human', ref: 'ui' })
      const spaceId = createdSpace.id
      const work = { aweme_id: '999', desc: '对等测试作品', author: { nickname: '作者' }, video: {
        cover: { url_list: ['https://p3.douyinpic.com/parity.png'] }, play_addr: { url_list: ['https://v.douyinvod.com/parity.mp4'] },
      } }
      const page = {
        url: () => 'https://www.douyin.com/', goto: async () => {}, isClosed: () => false,
        evaluate: async (fn, input) => {
          if (fn.name === 'officialPageLoaded') return true
          if (!input) return null
          if (input.path.includes('/user/profile/')) return { status: 200, json: { status_code: 0, user: { sec_uid: 'u-parity', nickname: '对等用户' } } }
          return { status: 200, json: { status_code: 0, aweme_list: [work], has_more: false, cursor: '0' } }
        },
      }
      const library = new SocialLibrary({
        root: join(root, 'content'), pollInterval: 10, requestInterval: 0, clearConnectionData: async () => {},
        launch: async () => ({ pages: () => [page], on() {}, close: async () => {} }),
        authPage: { visibility: async () => true, inspect: async () => ({ loggedIn: true }), prepare: async () => ({ bytes: png }) },
        mediaFetch: async () => new Response(png, { headers: { 'content-type': 'image/png' } }),
      })
      const parse = new ParseService({ root: join(root, 'content'), downloads: join(root, 'downloads') })
      parse.call = async path => (path === '/records' ? { records: [], moved: {} } : {})
      const contentApp = createContentApp({ library, parse, workbenchCapture: workbench.capture })
      const content = createContent({ app: contentApp })
      try {
        const status = await content('content/social/status', {})
        await content('content/social/connect', { platform: 'douyin' })
        for (let n = 0; n < 50; n++) {
          const cur = await content('content/social/status', {})
          const dy = cur.value.find(p => p.platform === 'douyin')
          if (dy?.state === 'connected' && !dy.auth) break
          await new Promise(resolve => setTimeout(resolve, 10))
        }
        const works = await content('content/social/works', { platform: 'douyin', scope: 'likes' })
        assert.equal(works.ok, true, JSON.stringify(works.error))
        const mediaOpen = await content('content/media/open', { path: works.value.items[0].cover })
        const mediaChunk = await content('content/media/read', { streamId: mediaOpen.streamId })
        await content('content/media/close', { streamId: mediaOpen.streamId })
        const cap1 = await content('content/social/capture', { platform: 'douyin', id: '999', spaceId })
        const cap2 = await content('content/social/capture', { platform: 'douyin', id: '999', spaceId })
        const records = await content('content/parse/records', {})
        const space = await workbench.dispatch('space/get', { spaceId }, new AbortController().signal)
        return {
          platforms: status.value.map(p => ({ platform: p.platform, open: p.open })),
          workId: works.value.items[0].id,
          mediaStatus: mediaOpen.status,
          mediaBytes: mediaChunk.data,
          captureIdempotent: cap1.value.item.id === cap2.value.item.id,
          capturedCount: space.value.items.length,
          capturedTitle: space.value.items[0].title,
          recordsCount: records.value.records.length,
        }
      } finally {
        await content.close()
        await contentApp.close()
        await workbench.close()
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  const dsh = await runWithEngine('dsh')
  const codex = await runWithEngine('codex')
  assert.deepEqual(codex, dsh)
  assert.equal(dsh.mediaStatus, 200)
  assert.equal(dsh.mediaBytes, png.toString('base64'))
  assert.equal(dsh.captureIdempotent, true)
  assert.equal(dsh.capturedCount, 1)
})

test('a delivered work reaches the task board (workbenchCapture v3) with its title, words and link; an unknown version takes nothing', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-content-capture-')))
  try {
    const sent = []
    const at = workbenchCapture => { const library = { root }; createContentApp({ library, parse: {}, workbenchCapture }); return library.submitCapture }
    // As SocialLibrary.execute hands it over.
    const payload = { spaceId: 's', originKind: 'connector', contentBlocks: [{ type: 'text', text: '露营清单\n带帐篷' }, { type: 'url', url: 'https://www.douyin.com/video/999' }], contextText: '抖音 · 作者', externalRefs: [], idempotencyKey: 'social:douyin:u:999' }
    at({ version: 3, submit: thing => sent.push(thing) })(payload)
    at({ version: 2, submit: thing => sent.push(thing) })(payload)
    assert.deepEqual(sent, [{ title: '露营清单', text: '露营清单\n带帐篷\n\n抖音 · 作者', links: ['https://www.douyin.com/video/999'], key: 'social:douyin:u:999' }, payload])
    assert.equal(at({ version: 4, submit: () => {} }), undefined)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
