import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { APPEARANCE_GLOBAL, CONFIG_SECTION, ROUTE, UPLOAD_MAX_BYTES, UPLOAD_TYPES, findPreset, resolveAppearance, uploadUrl } from './appearance.js'
import { PLUGINS_ROOT } from './paths.js'
import { UploadError, createWallpaperStore } from './wallpapers.js'

export const name = 'dsh-theme'
const PRESET_DIRECTORY = fileURLToPath(new URL('../assets/wallpapers/', import.meta.url))
export const inject = []

// The official theme plugin owns the light/dark/system preference and defaults to `system`; Vora defaults to dark
// (DESIGN.md §11). A user who never chose has no `preference` in their own section, and only that user gets `dark`
// written once. An explicit choice, `system` included, is never touched.
export const THEME_NAMESPACE = 'ui-theme'

export async function applyDarkDefault(settings) {
  if (!settings?.writable) return 'unavailable'
  const section = settings.describe().find(row => row.ns === THEME_NAMESPACE)
  if (!section) return 'unregistered'
  if (section.user && Object.hasOwn(section.user, 'preference')) return 'chosen'
  await settings.update(THEME_NAMESPACE, { preference: 'dark' }, section.revision)
  return 'written'
}

// The Hub owns writes to the shared config file; the theme only reads its own section. A missing or unreadable file
// means defaults, so a damaged config never blocks the page.
export function readThemeConfig(file) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8'))?.[CONFIG_SECTION]
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('[dsh-theme] config ignored:', error.message)
    return {}
  }
}

function isLoopbackHost(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4 && parts[0] === '127' && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

// Plugin routes are not behind DSH's page token. Wallpapers are personal images, so reads and writes alike require a
// loopback Host (which also defeats DNS rebinding) and a same-origin or direct request.
export function isTrustedRequest(req) {
  const host = req.headers?.host
  if (typeof host !== 'string' || host === '') return false
  let hostUrl
  try { hostUrl = new URL('http://' + host) } catch { return false }
  if (!isLoopbackHost(hostUrl.hostname)) return false
  if (req.headers?.['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers?.origin
  if (origin === undefined) return true
  try { return new URL(origin).host === hostUrl.host } catch { return false }
}

const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)) }

async function readBody(req, limit) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new UploadError('图片超过 20 MB')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

const listing = store => store.list().map(upload => ({ id: upload.id, url: uploadUrl(upload) }))

export function themeState({ configFile, store }) {
  const uploads = listing(store)
  return { appearance: resolveAppearance(readThemeConfig(configFile), uploads), uploads }
}

// `<` is escaped so no stored value can close the script element it is rendered into.
export function appearanceInjection(state) {
  return { kind: 'script', text: `globalThis[${JSON.stringify(APPEARANCE_GLOBAL)}]=${JSON.stringify(state).replace(/</g, '\\u003c')}` }
}

export function createThemeHandler({ configFile, store }) {
  return async (req, res) => {
    const path = new URL(req.url, 'http://local').pathname.slice(ROUTE.length)
    if (!isTrustedRequest(req)) { json(res, 403, { error: 'forbidden: theme routes are loopback + same-origin only' }); return }
    try {
      if (path === '/state' && req.method === 'GET') { json(res, 200, themeState({ configFile, store })); return }
      if (path === '/wallpapers' && req.method === 'POST') {
        const upload = store.save(await readBody(req, UPLOAD_MAX_BYTES))
        json(res, 200, { upload: { id: upload.id, url: uploadUrl(upload) }, uploads: listing(store) })
        return
      }
      const file = /^\/wallpapers\/([0-9a-f]{32})\.([a-z]+)$/.exec(path)
      if (file && ['GET', 'HEAD'].includes(req.method)) {
        const upload = store.find(file[1], file[2])
        if (!upload) { res.writeHead(404).end(); return }
        // The name is a digest of the bytes, so a URL never changes meaning and can be cached for good.
        const bytes = await readFile(store.path(upload))
        res.writeHead(200, { 'Content-Type': UPLOAD_TYPES[upload.ext], 'Content-Length': bytes.length, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' })
        res.end(req.method === 'HEAD' ? undefined : bytes)
        return
      }
      // The presets ship inside the package and change only with it, so a day of caching is safe across upgrades.
      const shipped = /^\/presets\/([a-z-]+)(\.thumb)?\.webp$/.exec(path)
      if (shipped && ['GET', 'HEAD'].includes(req.method)) {
        const preset = findPreset(shipped[1])
        if (!preset) { res.writeHead(404).end(); return }
        const bytes = await readFile(join(PRESET_DIRECTORY, `${preset.id}${shipped[2] ?? ''}.webp`))
        res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': bytes.length, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' })
        res.end(req.method === 'HEAD' ? undefined : bytes)
        return
      }
      const removal = /^\/wallpapers\/([0-9a-f]{32})$/.exec(path)
      if (removal && req.method === 'DELETE') {
        if (!store.remove(removal[1])) { json(res, 404, { error: '壁纸不存在' }); return }
        json(res, 200, { uploads: listing(store) })
        return
      }
      json(res, 404, { error: 'not found' })
    } catch (error) {
      if (error instanceof UploadError) { req.resume(); json(res, 400, { error: error.message }); return }
      console.error('[dsh-theme]', error)
      json(res, 500, { error: '壁纸操作失败' })
    }
  }
}

export function apply(ctx, { configFile = join(PLUGINS_ROOT, 'config.json'), wallpaperDirectory = join(PLUGINS_ROOT, 'theme', 'wallpapers') } = {}) {
  const store = createWallpaperStore(wallpaperDirectory)
  // idle → running → done; back to idle only while the official section is not registered yet.
  let state = 'idle'
  const ensureDark = () => {
    if (state !== 'idle') return
    state = 'running'
    applyDarkDefault(ctx.get('settings')).then(
      outcome => { state = outcome === 'unregistered' ? 'idle' : 'done' },
      error => { state = 'done'; console.error('[dsh-theme] dark default not written:', error.message) },
    )
  }
  // Tried as soon as settings exist and again on every page render, whichever first sees the official section.
  ctx.inject(['settings'], ensureDark)
  ctx.on('webserver/index-inject', table => {
    ensureDark()
    table.push(appearanceInjection(themeState({ configFile, store })))
  })
  ctx.inject(['webServer'], scope => {
    scope.effect(() => scope.webServer.register({ name: 'dsh-theme', kind: 'prefix', path: ROUTE, handler: createThemeHandler({ configFile, store }) }))
  })
}
