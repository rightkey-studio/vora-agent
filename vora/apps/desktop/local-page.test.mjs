/** A page on this computer reads its own folder and loads published libraries, nothing else. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempDisposableSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLocalPage, pageAddress, pageResource } from './local-page.mjs'

test('a page is served from its folder with its types and ranges', async t => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'vora-page-'))
  t.after(() => temp[Symbol.dispose]())
  const top = realpathSync.native(temp.path), root = join(top, 'project')
  for (const path of ['.out/图 1', '.git', 'docs']) mkdirSync(join(root, path), { recursive: true })
  const files = { '.out/图 1/index.html': '<p>页</p><a href="https://example.org/?a=1&amp;b=2">x</a><a href=\'https://example.com\'>y</a>', '.out/图 1/a.js': 'run()', '.git/config': 'x', '.env': 'x', 'docs/index.html': 'docs', 'v.mp4': '0123456789', '../secret.txt': 'x' }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text)
  const page = createLocalPage({ root, path: join(root, '.out', '图 1', 'index.html'), prefix: '' })
  t.after(page.close)
  assert(pageAddress(page.url))
  assert.equal(page.name(page.url), '.out/图 1/index.html')
  const get = (path, options) => page.respond(new Request(new URL(path, page.url), options))
  const first = await get('')
  assert.equal(first.headers.get('content-type'), 'text/html; charset=utf-8')
  assert.equal(await first.text(), files['.out/图 1/index.html'])
  assert.equal((await get('a.js')).headers.get('content-type'), 'text/javascript; charset=utf-8')
  assert.equal(await (await get('/docs/')).text(), 'docs')
  const part = await get('/v.mp4', { headers: { range: 'bytes=2-4' } })
  assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, 'bytes 2-4/10', '234'])
  assert.equal((await get('/v.mp4', { headers: { range: 'bytes=99-' } })).status, 416)
  assert.equal((await get('/v.mp4', { method: 'POST' })).status, 405)
  for (const path of ['/.env', '/.git/config', '/none.js', '/%2e%2e%2fsecret.txt', '/..%2fsecret.txt', '/%xx']) assert((await get(path)).status >= 400, path)
  // Only a link the page is written with may be followed without the user seeing it first.
  for (const url of ['https://example.org/?a=1&b=2', 'https://example.com/']) assert(await page.links(page.url, url), url)
  for (const url of ['https://example.org/?a=1&b=secret', 'https://example.org/', 'https://example.net/']) assert(!await page.links(page.url, url), url)
  assert.equal(await page.file(page.url), join(root, '.out', '图 1', 'index.html'))
  await assert.rejects(page.file(new URL('/v.mp4', page.url).href))
  assert(first.headers.get('connection-allowlist'))
  if (process.platform === 'win32') return
  symlinkSync(join(top, 'secret.txt'), join(root, 'link.txt'))
  assert.equal((await get('/link.txt')).status, 403)
})

test('a page may load published libraries and reach no other host', () => {
  for (const url of ['vora-page://page/a.js', 'data:text/css,x', 'blob:vora-page://page/1', 'https://cdn.jsdelivr.net/npm/three', 'https://fonts.gstatic.com/a']) assert(pageResource(url), url)
  for (const url of ['https://example.org/', 'http://127.0.0.1:4180/', 'http://unpkg.com/a', 'https://unpkg.com:444/a', 'https://a@unpkg.com/', 'file:///etc/hosts', 'vora-ui://app/', 'vora-page://other/a']) assert(!pageResource(url), url)
})
