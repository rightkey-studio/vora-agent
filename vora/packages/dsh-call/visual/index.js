import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-call-presentation'
export const ASSET_PATH = '/dsh-call-visual/assets'
const ASSET_ROOT = fileURLToPath(new URL('../assets', import.meta.url))
const MAX_ASSET_BYTES = 64 * 1024 * 1024
const MIME = new Map([
  ['.json', 'application/json; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'], ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.webp', 'image/webp'],
  ['.woff', 'font/woff'], ['.woff2', 'font/woff2'],
])
const failure = (code, message) => ({ ok: false, error: { code, message, details: {} } })

function sameOrigin(req, port) {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`])
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !hosts.has(req.headers.host)) return false
  if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return false
  return !req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site'])
}

export function createAssetServer({ port, root = ASSET_ROOT }) {
  let closed = false
  const handler = async (req, res) => {
    const respond = (status, body = '') => {
      if (!res.destroyed && !res.writableEnded) res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(body)
    }
    if (closed) { respond(503); return }
    if (!['GET', 'HEAD'].includes(req.method)) { respond(405); return }
    if (!sameOrigin(req, port)) { respond(403); return }
    let segments
    try {
      // Decode the original request target before URL normalization can hide traversal.
      const target = req.url.split('?')[0]
      if (!target.startsWith(ASSET_PATH + '/')) throw new Error('path')
      const path = decodeURIComponent(target.slice(ASSET_PATH.length + 1))
      if (!path || path.length > 1024 || /[\\%:\u0000-\u001f\u007f]/.test(path)) throw new Error('path')
      segments = path.split('/')
      if (segments.some(segment => !segment || segment.startsWith('.'))) throw new Error('path')
    } catch { respond(400); return }
    const type = MIME.get(extname(segments.at(-1)).toLowerCase())
    if (!type) { respond(404); return }
    let file
    try {
      const canonicalRoot = await realpath(root)
      let path = root
      if ((await lstat(root)).isSymbolicLink()) { respond(404); return }
      for (const segment of segments) {
        path = join(path, segment)
        if ((await lstat(path)).isSymbolicLink()) { respond(404); return }
      }
      const resolved = await realpath(path), fromRoot = relative(canonicalRoot, resolved)
      if (!fromRoot || fromRoot === '..' || fromRoot.startsWith('..' + sep)) { respond(404); return }
      file = await open(resolved, constants.O_RDONLY | constants.O_NOFOLLOW)
      const stat = await file.stat()
      if (!stat.isFile() || stat.size > MAX_ASSET_BYTES) { respond(404); return }
      const bytes = await file.readFile()
      if (closed) { respond(503); return }
      if (bytes.length > MAX_ASSET_BYTES) { respond(404); return }
      const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"'
      const headers = {
        'content-type': type, 'cache-control': 'private, max-age=0, must-revalidate', etag,
        'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin',
      }
      if (req.headers['if-none-match']?.split(',').map(value => value.trim()).includes(etag)) res.writeHead(304, headers).end()
      else res.writeHead(200, { ...headers, 'content-length': bytes.length }).end(req.method === 'HEAD' ? undefined : bytes)
    } catch { respond(404) }
    finally { await file?.close() }
  }
  return { handler, close() { closed = true } }
}

export function createVisualHost(ctx, store) {
  const lifetime = new AbortController()
  const assets = createAssetServer({ port: ctx.webServer.port })
  ctx.effect(() => () => { lifetime.abort(); assets.close() })
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: ASSET_PATH, handler: assets.handler }))
  return { store, async handle(endpoint, payload) {
    if (lifetime.signal.aborted) return failure('disabled', '角色界面已关闭')
    if (endpoint === 'visual/get-view') return { ok: true, value: store.snapshot() }
    if (endpoint === 'visual/set-view') {
      try { return { ok: true, value: await store.update(payload) } }
      catch (error) { return failure('settings-error', error.message) }
    }
    return failure('not-found', '未知角色操作')
  } }
}
