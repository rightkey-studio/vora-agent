/** Native navigation, IPC, and local resource policy. */
import { appMedia, mediaNamespace } from './app-media.mjs'
import { isAbsolute, join, relative, sep } from 'node:path'
import { readFile, realpath } from 'node:fs/promises'
import { linkedConversation } from '../../packages/partners/core/conversations/link.js'
import { rangeOf } from '../../packages/runtime-adapter/index.mjs'

/** Only this top-level document owns desktop IPC. */
export const entry = 'vora-ui://app/index.html'

/**
 * Accept delivered legacy open requests without changing the legacy protocol owner.
 * @param {unknown} value OS-supplied argument.
 * @returns {boolean} Whether the request may activate the application: the link of a conversation does as well.
 */
export function isOpenLink(value) {
  return typeof value === 'string' && /^(?:vora-agent|dsh):\/\/open\/?$/u.test(value) || linkedConversation(value) !== null
}

/**
 * @param {Electron.WebContents} owner Current primary content.
 * @param {Electron.IpcMainInvokeEvent} event Incoming invocation.
 * @returns {boolean} Whether the sender is the current, trusted main frame.
 */
export function ownsFrame(owner, event) {
  return Boolean(owner && !owner.isDestroyed() && event.sender === owner && event.senderFrame &&
    event.senderFrame === owner.mainFrame && event.senderFrame.url.split('#')[0] === entry)
}

/**
 * @param {unknown} error Local request failure.
 * @returns {{ok:false,code:string}} Safe client error without raw transport details.
 */
export function failure(error) {
  const code = error?.code
  return { ok: false, code: typeof code === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(code) ? code : 'request-failed' }
}

/**
 * Restore only a usable window on a connected display.
 * @param {object} state Persisted normal bounds and maximized state.
 * @param {Array<object>} displays Available work areas.
 * @returns {object} Initial window bounds.
 */
export function bounds(state, displays) {
  const { x, y, width, height } = state ?? {}
  if ([x, y, width, height].every(Number.isSafeInteger) && width >= 640 && height >= 440 &&
      displays.some(area => area.x <= x && area.y <= y && x + width <= area.x + area.width &&
        y + height <= area.y + area.height)) return { x, y, width, height }
  return { width: Math.min(1180, displays[0].width), height: Math.min(800, displays[0].height) }
}

/** The documents of the app: the main window, the desktop companion and its menu. */
const pages = new Set(['index.html', 'startup.html', 'companion.html', 'companion-menu.html'])
const types = new Map(Object.entries({
  html: 'text/html', css: 'text/css', mjs: 'text/javascript', js: 'text/javascript', json: 'application/json',
  png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', svg: 'image/svg+xml',
  ico: 'image/x-icon', ttf: 'font/ttf', woff2: 'font/woff2', woff: 'font/woff', mp3: 'audio/mpeg', mp4: 'video/mp4',
}))
/**
 * Serve the offered update's highlight clip (update-service.mjs). The updater bounds its size, so it is read whole.
 * @param {{ path: string, type: string } | null | undefined} media The clip on disk, if the update has one.
 * @param {Request} request Custom-protocol request from the window.
 * @returns {Promise<Response>} The bytes asked for, or a generic failure.
 */
export async function updateMedia(media, request) {
  if (!media || request.method !== 'GET') return new Response(null, { status: 404 })
  let bytes
  try { bytes = await readFile(media.path) }
  catch { return new Response(null, { status: 404 }) /* The update was withdrawn or installed meanwhile. */ }
  const range = request.headers.get('range')
  const span = rangeOf(range, bytes.length)
  if (!span) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } })
  return new Response(bytes.subarray(span.start, span.end + 1), { status: range === null ? 200 : 206, headers: {
    'Content-Type': media.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes',
    ...(range !== null && { 'Content-Range': `bytes ${span.start}-${span.end}/${bytes.length}` }),
  } })
}

const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

/**
 * Serve packaged client files and per-window media capabilities. All other paths fail closed.
 * @param {string} directory Packaged client directory.
 * @param {object} workspace Window file grants.
 * @param {Request} request Custom-protocol request.
 * @param {object} supervisor Desktop Host for authorized media streams.
 * @returns {Promise<Response>} Local content or a generic failure.
 */
export async function resource(directory, workspace, request, supervisor) {
  const url = new URL(request.url)
  if (url.protocol !== 'vora-ui:' || url.host !== 'app' || url.username || url.password ||
      request.method !== 'GET' || url.search) return new Response(null, { status: 403 })
  try {
    if (supervisor && mediaNamespace(url.pathname)) {
      const origin = request.headers.get('origin')
      if (origin && origin !== 'vora-ui://app') return new Response(null, { status: 403 })
      return await appMedia(request, supervisor)
    }
    const media = /^\/media\/([a-f\d-]{36})$/iu.exec(url.pathname)
    if (media) return await workspace.media(media[1], request.headers.get('range'))
    const name = decodeURIComponent(url.pathname.slice(1))
    const type = types.get(name.split('.').at(-1))
    if (!type || (type === 'text/html' && !pages.has(name)) ||
        !name.split('/').every(part => /^[\w-][\w.-]*$/u.test(part))) return new Response(null, { status: 404 })
    const file = await realpath(join(directory, name))
    const rel = relative(await realpath(directory), file)
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return new Response(null, { status: 403 })
    return new Response(await readFile(file), { headers: {
      'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': policy,
      'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    } })
  } catch (error) {
    // A page may ask again after a passing failure, never for a file that is gone.
    return new Response(null, { status: { INVALID_RANGE: 416, offline: 503, 'vora-unavailable': 503 }[error?.code] ?? 404 })
  }
}
