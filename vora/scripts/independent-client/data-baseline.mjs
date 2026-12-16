// M0 tests the shipped Host stores with synthetic data. Only the child loads product code.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs, { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function runIsolated() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'vora-data-')))
  try {
    const code = resolve(import.meta.dirname, '../..')
    const child = spawnSync(process.execPath, [
      '--permission', '--allow-fs-read=' + code, '--allow-fs-read=' + home, '--allow-fs-write=' + home,
      import.meta.filename, '--fixture',
    ], {
      cwd: home, stdio: 'inherit',
      env: {
        HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home, TMP: home,
        DSH_HOME: join(home, '.vora-agent'), DSH_PLUGINS_HOME: join(home, '.dsh-plugins'),
        ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    })
    if (child.error) throw child.error
    assert.equal(child.status, 0, 'M0 product recovery failed')
  } finally {
    rmSync(home, { force: true, recursive: true, maxRetries: 4, retryDelay: 80 })
  }
}

function manifest(root, subdir = '') {
  const result = {}
  for (const entry of readdirSync(join(root, subdir), { withFileTypes: true })) {
    const path = join(subdir, entry.name)
    if (entry.isDirectory()) Object.assign(result, manifest(root, path))
    else {
      assert(entry.isFile(), 'unexpected file type in fixture')
      result[path] = createHash('sha256').update(readFileSync(join(root, path))).digest('hex')
    }
  }
  return result
}

async function exercise() {
  const home = process.cwd()
  assert(process.permission?.has('fs.write', home))
  assert(!process.permission.has('fs.write', resolve(home, '..')))
  assert(!process.permission.has('fs.write', import.meta.dirname))
  // Node's permission model blocks fsync even on private files. These fixtures check bytes after close, not power loss.
  fs.fsyncSync = () => {}
  syncBuiltinESMExports()
  const { VoraSession } = await import('../../packages/dsh-vora/dsh/session.js')
  const { mockProvider } = await import('../../packages/dsh-vora/dsh/mock-provider.js')
  const { WorkbenchStore } = await import('../../packages/dsh-workbench/dsh/model/store.js')
  const { Workbench } = await import('../../packages/dsh-workbench/dsh/model/workbench.js')
  const { NewsStore } = await import('../../packages/dsh-news/dsh/store.js')
  const { ParseService } = await import('../../packages/dsh-content/dsh/parse-service.js')
  const source = join(home, 'source')
  const backup = join(home, 'backup')
  const restored = join(home, 'restored')
  const downloads = join(home, 'Downloads')
  const media = 'a'.repeat(32)
  const clip = join(downloads, 'sample.png')
  const actor = { kind: 'human', ref: 'preview' }
  const session = (base, name) => new VoraSession({
    file: join(base, name, 'vora', 'session.json'), guestFile: join(base, name, 'vora', 'guest.json'),
    provider: mockProvider, now: () => Date.UTC(2026, 11, 17),
  })
  function workbench(base, operation) {
    const folder = join(base, 'signed', 'workbench')
    mkdirSync(folder, { recursive: true })
    const store = new WorkbenchStore(join(folder, 'workbench.sqlite'))
    try {
      const result = operation(new Workbench(store))
      assert.equal(store.db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
      assert.deepEqual(store.db.prepare('PRAGMA foreign_key_check').all(), [])
      for (const table of ['spaces', 'projects', 'work_items']) {
        assert.equal(store.db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 1, table)
      }
      return result
    } finally {
      store.close()
    }
  }
  function news(base, articleId) {
    const store = new NewsStore(join(base, 'signed', 'news', 'news.sqlite'))
    try {
      const source = store.sources()[0]
      const id = articleId ?? store.ingest(source, { title: '发布说明', url: 'https://example.com/release' }).id
      assert.equal(store.one('SELECT count(*) AS n FROM articles').n, 1)
      assert.deepEqual(store.all('PRAGMA foreign_key_check'), [])
      return { id, sources: store.sources().length, article: store.article(id) }
    } finally {
      store.close()
    }
  }
  async function content(base, seed) {
    const root = join(base, 'signed', 'content')
    // Single put event, keyed by URL in the resolver's media directory.
    const journal = join(root, 'parse', 'records.jsonl')
    const files = join(root, 'parse', 'media')
    const mediaPath = url => join(files, createHash('sha256').update(url).digest('hex') + '.media')
    if (seed) {
      mkdirSync(files, { recursive: true })
      const url = 'https://example.com/sample.png'
      const input = 'https://example.com/post'
      const stamp = '2026-12-17T00:00:00Z'
      const variant = { filename: 'sample.png', mime: 'image/png' }
      const put = {
        id: media, platform: 'xiaohongshu', input, state: 'done', createdAt: stamp, updatedAt: stamp,
        media: [{ type: 'image', role: 'main', default: 0, saved: true, variants: [variant] }],
        source: { RawInput: input, Platform: 'xiaohongshu', URL: input, CanonicalURL: input },
        assets: { '0/0': { ...variant, url, referer: input } },
      }
      writeFileSync(journal, JSON.stringify({ put }) + '\n')
      writeFileSync(mediaPath(url), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'))
    }
    const { assets, source: origin, ...record } = JSON.parse(readFileSync(journal, 'utf8')).put
    assert.equal(origin.URL, record.input)
    const bytes = readFileSync(mediaPath(assets['0/0'].url))
    const revealed = []
    const service = new ParseService({ root, downloads, reveal: async path => { revealed.push(path) } })
    service.fetch = async path => {
      if (path === '/records') return Response.json({ records: [record], moved: {} })
      assert.equal(path, '/media/' + media + '/0/0')
      return new Response(bytes)
    }
    try {
      if (seed) {
        const files = [{ id: media, media: 0, variant: 0, name: 'sample.png' }]
        assert.deepEqual((await service.dispatch('export', { files })).saved, [clip])
      }
      assert.deepEqual(readFileSync(clip), bytes)
      const { records } = await service.dispatch('records')
      assert.deepEqual(records.map(record => [record.id, record.downloads]), [[media, [clip]]])
      await service.dispatch('reveal', { path: clip })
      assert.deepEqual(revealed, [clip])
      await assert.rejects(service.dispatch('reveal', { path: join(home, 'other.mp4') }), /找不到这个下载的文件/)
    } finally {
      await service.dispose()
    }
  }

  mkdirSync(join(source, 'blank'), { recursive: true })
  session(source, 'guest').skip()
  await session(source, 'signed').signIn({ method: 'email' })
  const item = workbench(source, board => {
    const space = board.createSpace({ key: 'VOR', name: 'Vora' }, actor).space
    const project = board.createProject({ spaceId: space.id, title: '发布', outcome: '完成发布', status: 'active' }, actor).project
    return board.createItem({ spaceId: space.id, projectId: project.id, title: '核对下载' }, actor).item
  })
  const edition = news(source)
  assert(edition.article)
  await content(source, true)
  const expected = manifest(source)
  const external = manifest(downloads)
  cpSync(source, backup, { recursive: true, force: false, errorOnExist: true })
  assert.deepEqual(manifest(backup), expected)
  cpSync(downloads, join(home, 'external-backup'), { recursive: true })
  renameSync(downloads, join(home, 'external-offline'))
  cpSync(join(home, 'external-backup'), downloads, { recursive: true })
  renameSync(source, join(home, 'offline'))
  cpSync(backup, restored, { recursive: true, force: false, errorOnExist: true })
  assert.deepEqual(manifest(restored), expected)
  assert.deepEqual(readdirSync(join(restored, 'blank')), [])
  assert.deepEqual(session(restored, 'blank').view(), { status: 'signed-out', provider: 'mock' })
  assert.equal(session(restored, 'guest').view().guest, true)
  const signed = session(restored, 'signed').view()
  assert.equal(signed.status, 'signed-in')
  assert.equal(signed.account.id, 'mock-local')
  assert(!('credentials' in signed))
  await session(restored, 'guest').signIn({ method: 'email' })
  assert.equal(session(restored, 'guest').signedIn, true)
  workbench(restored, board => {
    const current = board.getItem({ itemId: item.id }).item
    assert.deepEqual(current, item)
    board.addChecklistItem({ itemId: item.id, expectedVersion: item.version, text: '检查文件' }, actor)
  })
  workbench(restored, board => assert.equal(board.getItem({ itemId: item.id }).item.version, item.version + 1))
  assert.deepEqual(news(restored, edition.id), edition)
  await content(restored, false)
  assert.deepEqual(manifest(downloads), external)
  assert.deepEqual(manifest(backup), expected)
  writeFileSync(join(restored, 'signed', 'content', 'parse-downloads.json'), '{}')
  assert.notEqual(manifest(restored)[join('signed', 'content', 'parse-downloads.json')], expected[join('signed', 'content', 'parse-downloads.json')])
  console.log(JSON.stringify({ blank: 1, guest: 1, mock: 1, spaces: 1, projects: 1, items: 1, records: 1, media: 1, downloads: 1, articles: 1, sources: edition.sources, sha256: { ...expected, ...external } }, null, 2))
}

if (process.argv[2] === '--fixture') await exercise()
else runIsolated()
