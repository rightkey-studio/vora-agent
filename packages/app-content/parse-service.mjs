import { createHash, randomBytes } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { lstat, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { ensureOwnedDirectory } from './config.mjs'
import { resolveNativeRoot } from './paths.mjs'
import { SocialError } from './social-platforms.mjs'
import { PARSE_MEDIA_PATH } from './parse-state.mjs'

export { PARSE_MEDIA_PATH }

// Downloads run the resolver the app ships (resolver/, built per platform into native/content-parse/) as a child
// process on loopback. The Host is its only client: it holds the child's stdin open, sends a per-run token with every
// request, and re-exposes records and media to the page. The child exits when stdin closes.
export const PARSE_BINARY = process.platform === 'win32' ? 'content-parse.exe' : 'content-parse'
export const PARSE_TARGET = process.platform + '-' + process.arch
export const PARSE_BUNDLES = join(resolveNativeRoot(), 'content-parse')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const unavailable = () => new SocialError('parse-unavailable', '下载没能启动，请重新安装 Vora Agent 后再试')

export async function verifyParseBundle(directory, target = PARSE_TARGET) {
  const binary = join(directory, target === 'win32-x64' ? 'content-parse.exe' : 'content-parse')
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  const info = await lstat(binary)
  if (!info.isFile() || manifest.target !== target || hash(await readFile(binary)) !== manifest.binaryHash) throw Error('内容解析服务校验失败：' + target)
  return binary
}

const ID = /^[0-9a-f]{32}$/u
const known = id => { if (typeof id !== 'string' || !ID.test(id)) throw new SocialError('bad-request', '下载记录无效') }
const place = value => Number.isInteger(value) && value >= 0 && value < 1000

export class ParseService {
  /**
   * @param {{ root: string, nativeDir?: string, bundles?: string, downloads?: string | (() => Promise<string>), reveal?: (paths: string[]) => Promise<void>, startTimeout?: number }} options
   *   `downloads` is the folder files are put into, asked for when the service starts.
   */
  constructor({ root, nativeDir, bundles, downloads = join(homedir(), 'Downloads', 'Vora'), reveal = revealInFolder, startTimeout = 20000 }) {
    this.dataDir = join(root, 'parse')
    this.bundles = bundles ?? join(resolveNativeRoot(nativeDir), 'content-parse')
    this.downloads = downloads
    this.reveal = reveal
    this.startTimeout = startTimeout
    this.child = null
    this.starting = null
    this.disposed = false
  }

  // One child per Host; a child that died is started again on the next request.
  ensure() {
    if (this.disposed) return Promise.reject(new SocialError('unavailable', '内容运营已关闭'))
    if (this.child?.ready) return Promise.resolve(this.child)
    this.starting ??= this.start().finally(() => { this.starting = null })
    return this.starting
  }

  async start() {
    let binary
    try { binary = await verifyParseBundle(join(this.bundles, PARSE_TARGET)) } catch { throw unavailable() }
    ensureOwnedDirectory(this.dataDir)
    const downloads = typeof this.downloads === 'function' ? await this.downloads() : this.downloads
    if (this.disposed) throw new SocialError('unavailable', '内容运营已关闭')
    const token = randomBytes(32).toString('hex')
    const process_ = spawn(binary, ['-data-dir', this.dataDir, '-download-dir', downloads], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, CONTENT_PARSE_TOKEN: token } })
    const child = { process: process_, token, url: '', browser: false, ready: false }
    this.child = child
    process_.stderr.on('data', bytes => { for (const line of String(bytes).trim().split('\n')) if (line) console.warn('[app-content] parse:', line) })
    return await new Promise((resolve, reject) => {
      let buffer = '', settled = false
      const fail = error => { if (settled) return; settled = true; clearTimeout(timer); process_.kill(); reject(error) }
      const timer = setTimeout(() => fail(unavailable()), this.startTimeout)
      process_.once('error', () => fail(unavailable()))
      process_.once('exit', code => {
        if (this.child === child) this.child = null
        fail(code === 2 ? new SocialError('parse-busy', '下载正在另一个 Vora Agent 里运行，先关掉那一个') : unavailable())
      })
      process_.stdout.on('data', bytes => {
        if (settled) return
        buffer += bytes
        const end = buffer.indexOf('\n')
        if (end < 0) return
        try {
          const message = JSON.parse(buffer.slice(0, end))
          if (message.type === 'busy') return
          const url = new URL(message.url)
          if (message.type !== 'ready' || url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw Error('bad ready line')
          Object.assign(child, { url: url.origin, browser: message.browser === true, ready: true })
          settled = true; clearTimeout(timer); resolve(child)
        } catch { fail(unavailable()) }
      })
    })
  }

  async fetch(path, { method = 'GET', body, signal, headers = {} } = {}) {
    const child = await this.ensure()
    try {
      return await fetch(child.url + path, { method, signal, headers: { Authorization: 'Bearer ' + child.token, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new SocialError('parse-unavailable', '下载暂时没有响应，稍后重试')
    }
  }

  async call(path, options = {}) {
    const response = await this.fetch(path, options)
    const value = await response.json().catch(() => null)
    if (!response.ok) throw new SocialError(value?.problem?.code || 'parse-error', value?.problem?.message || '下载没能完成这次操作')
    return value
  }

  // The page's commands. Every id is checked here: the child trusts its Host, not the page.
  async dispatch(command, payload, signal) {
    const id = payload?.id
    switch (command) {
      case 'records': return this.call('/records', { signal })
      case 'submit':
        if (typeof payload?.text !== 'string' || !payload.text.trim() || payload.text.length > 60000 || (payload.only !== undefined && !place(payload.only))) throw new SocialError('bad-request', '粘贴的内容为空或太长')
        return this.call('/parse', { method: 'POST', body: { text: payload.text, only: payload.only }, signal })
      case 'stop': known(id); return this.call(`/records/${id}/stop`, { method: 'POST', signal })
      case 'again': {
        known(id)
        const { all, only, variant } = payload
        if ((all !== undefined && typeof all !== 'boolean') || [only, variant].some(value => value !== undefined && !place(value))) throw new SocialError('bad-request', '下载请求无效')
        return this.call(`/records/${id}/again`, { method: 'POST', body: { all, only, variant }, signal })
      }
      case 'delete':
        if (!Array.isArray(payload?.ids) || payload.ids.length > 500) throw new SocialError('bad-request', '要移除的记录无效')
        payload.ids.forEach(known)
        return this.call('/records/delete', { method: 'POST', body: { ids: payload.ids }, signal })
      case 'reveal': {
        const paths = await this.files(id, signal)
        if (!paths.length) throw new SocialError('download-missing', '文件已被移走')
        await this.reveal(paths)
        return { ok: true }
      }
      case 'tiktok-status': return this.call('/tiktok/login', { signal })
      case 'tiktok-login': return this.call('/tiktok/login', { method: 'POST', signal })
      case 'tiktok-logout': return this.call('/tiktok/login', { method: 'DELETE', signal })
      default: throw new SocialError('bad-request', '未知下载操作')
    }
  }

  /** Where a record's files are now. Records themselves name no path, because the page reads them. */
  async files(id, signal) {
    known(id)
    return (await this.call(`/records/${id}/files`, { signal })).paths
  }

  /**
   * Direct in-process media open for Vora Host (no loopback HTTP server required).
   * @param {string} path Path starting with `PARSE_MEDIA_PATH`.
   * @param {{ range?: string, signal?: AbortSignal }} [options]
   * @returns {Promise<{ status: number, headers?: Record<string, string>, body?: ReadableStream }>}
   */
  async openMedia(path, { range, signal } = {}) {
    if (this.disposed || typeof path !== 'string' || !path.startsWith(PARSE_MEDIA_PATH)) return { status: 404 }
    const match = /^\/([0-9a-f]{32})\/(\d{1,4})\/(\d{1,4})$/u.exec(path.slice(PARSE_MEDIA_PATH.length))
    if (!match) return { status: 404 }
    if (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u.test(range)) return { status: 416 }
    try {
      const upstream = await this.fetch(`/media/${match[1]}/${match[2]}/${match[3]}`, { signal, headers: range ? { Range: range } : {} })
      if (!upstream.ok || !upstream.body) {
        await upstream.body?.cancel()
        return { status: [403, 404, 416].includes(upstream.status) ? upstream.status : 502 }
      }
      const headers = {}
      for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        if (upstream.headers.has(key)) headers[key] = upstream.headers.get(key)
      }
      return { status: upstream.status, headers, body: upstream.body }
    } catch {
      return { status: 502 }
    }
  }

  async dispose() {
    this.disposed = true
    const child = this.child ?? await this.starting?.catch(() => null)
    this.child = null
    if (!child?.process || child.process.exitCode !== null) return
    child.process.stdin.end()
    await new Promise(resolve => {
      const timer = setTimeout(() => { child.process.kill(); resolve() }, 6000)
      child.process.once('exit', () => { clearTimeout(timer); resolve() })
    })
  }
}

// Finder selects all of them; Explorer takes one.
function revealInFolder(paths) {
  return new Promise((resolve, reject) => {
    const [command, args] = process.platform === 'darwin' ? ['open', ['-R', ...paths.slice(0, 50)]] : process.platform === 'win32' ? ['explorer.exe', ['/select,', paths[0]]] : ['xdg-open', [dirname(paths[0])]]
    // Explorer exits with 1 even when it opened the folder.
    execFile(command, args, error => (error && process.platform !== 'win32' ? reject(new SocialError('reveal-failed', '没能打开下载文件夹')) : resolve()))
  })
}
