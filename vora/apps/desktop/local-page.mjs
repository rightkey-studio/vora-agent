/** A web page on this computer, served to one preview guest from its own folder and from nowhere else. */
import { createReadStream } from 'node:fs'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
import { rangeOf } from '../../packages/runtime-adapter/index.mjs'
import { mediaTypes } from '../../packages/runtime-adapter/media-types.mjs'
import { limit, valid } from '../../packages/runtime-adapter/project-files.mjs'
import { toWebStream } from '../../packages/client-api/web-stream.mjs'

export const pageScheme = 'vora-page'
const origin = pageScheme + '://page'
const types = new Map([...mediaTypes, ...Object.entries({
  '.html': 'text/html', '.htm': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.map': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm',
  '.txt': 'text/plain', '.md': 'text/plain', '.csv': 'text/csv', '.xml': 'application/xml',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
})])

// Hosts that serve published libraries and fonts. A page may load from these and send nothing anywhere else.
const libraries = new Set(['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com', 'esm.sh', 'cdn.tailwindcss.com', 'code.jquery.com',
  'd3js.org', 'cdn.plot.ly', 'fonts.googleapis.com', 'fonts.gstatic.com'])

/** @returns {boolean} Whether a page from this computer may load this address. */
export function pageResource(input) {
  if (!URL.canParse(input)) return false
  const url = new URL(input)
  return url.protocol === 'data:' || url.protocol === 'blob:' || pageAddress(input) ||
    (url.protocol === 'https:' && !url.port && !url.username && !url.password && libraries.has(url.hostname))
}

/** @returns {boolean} Whether this is a page of the guest's own folder. */
export const pageAddress = input => typeof input === 'string' && input.startsWith(origin + '/')

// WebRTC opens connections that no request filter sees. Under any such list Chromium allows none (`main.mjs` turns the
// list on). Requests and links pass it: the preview's own filter decides about those.
const connections = '(response-origin "*://*:*/*")'
const hidden = new Error('access-denied')

const refused = status => new Response(null, { status })

/**
 * @param {{ root: string, path: string, prefix: string }} page Real paths of the page and of the folder it may read, and what `name` puts before a path in it.
 * @returns {{ url: string, name: (url: string) => string, file: Function, links: Function, respond: (request: Request) => Promise<Response>, close: () => void }}
 */
export function createLocalPage({ root, path, prefix }) {
  const home = relative(root, path).split(sep)
  const lifetime = new AbortController()

  /** The file an address of this folder stands for. Throws `hidden` for what the page may not see. */
  async function find(url) {
    const pieces = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean)
    // Hidden folders hold settings and histories; the one the page itself lies in is meant to be read.
    if (!pieces.every((piece, index) => valid(piece) && (!piece.startsWith('.') || piece === home[index]))) throw hidden
    let file = await realpath(join(root, ...pieces))
    let info = await lstat(file)
    if (info.isDirectory()) { file = await realpath(join(file, 'index.html')); info = await lstat(file) }
    const rel = relative(root, file)
    if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || !rel.split(sep).every(valid) || !info.isFile() || info.nlink !== 1) throw hidden
    return { file, info }
  }

  async function respond(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return refused(405)
    try {
      const { file, info } = await find(request.url)
      const type = types.get(extname(file).toLowerCase()) ?? 'application/octet-stream'
      const range = request.headers.get('range')
      const span = rangeOf(range, info.size)
      if (!span) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + info.size } })
      const headers = { 'Connection-Allowlist': connections, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Type': type.startsWith('text/') ? type + '; charset=utf-8' : type, 'Content-Length': String(span.end - span.start + 1),
        ...(range != null && { 'Content-Range': `bytes ${span.start}-${span.end}/${info.size}` }) }
      const body = info.size && request.method === 'GET' ? toWebStream(createReadStream(file, { ...span, signal: lifetime.signal })) : null
      return new Response(body, { status: range == null ? 200 : 206, headers })
    } catch (error) { return refused(error === hidden ? 403 : 404) /* Not there, not readable or not a path: the page sees a missing file. */ }
  }
  return {
    url: origin + '/' + home.map(encodeURIComponent).join('/'),
    /** The folder's own path of an address, for the address field. */
    name: url => {
      const path = new URL(url).pathname.slice(1)
      try { return prefix + decodeURIComponent(path) } catch { return prefix + path /* URIError: a page may link to anything. */ }
    },
    /** @returns {Promise<string>} The page at this address, as a file the system browser may be handed. */
    async file(url) {
      const { file, info } = await find(url)
      if (!/\.html?$/iu.test(file) || process.platform !== 'win32' && info.mode & 0o111) throw hidden
      return file
    },
    /** @returns {Promise<boolean>} Whether the page itself is written with this link, so that following it tells nobody anything the page read. */
    async links(url, target) {
      try {
        const { file, info } = await find(url)
        const text = info.size > limit ? '' : (await readFile(file, 'utf8')).replaceAll('&amp;', '&')
        return [target, target.replace(/\/$/u, '')].some(address => ['"', "'"].some(quote => text.includes(quote + address + quote)))
      } catch { return false /* The page is gone: nothing says it had the link. */ }
    },
    respond, close: () => lifetime.abort(),
  }
}
