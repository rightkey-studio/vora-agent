import { createHash, randomBytes } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { lstat, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, join, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ensureOwnedDirectory } from './config.mjs'
import { resolveNativeRoot } from './paths.mjs'
import { SocialError } from './social-platforms.mjs'
import { PARSE_MEDIA_PATH } from './parse-state.mjs'

export { PARSE_MEDIA_PATH }

// 内容解析 runs the resolver the app ships (resolver/, built per platform into native/content-parse/) as a child
// process on loopback. The Host is its only client: it holds the child's stdin open, sends a per-run token with every
// request, and re-exposes records, media and downloads to the page. The child exits when stdin closes.
export const PARSE_BINARY = process.platform === 'win32' ? 'content-parse.exe' : 'content-parse'
export const PARSE_TARGET = process.platform + '-' + process.arch
export const PARSE_BUNDLES = join(resolveNativeRoot(), 'content-parse')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const unavailable = () => new SocialError('parse-unavailable', '内容解析没能启动，请重新安装 Vora Agent 后再试')

export async function verifyParseBundle(directory, target = PARSE_TARGET) {
  const binary = join(directory, target === 'win32-x64' ? 'content-parse.exe' : 'content-parse')
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  const info = await lstat(binary)
  if (!info.isFile() || manifest.target !== target || hash(await readFile(binary)) !== manifest.binaryHash) throw Error('内容解析服务校验失败：' + target)
  return binary
}

// A record's file name only ever comes from the platform; it is reduced to one safe name before touching the disk.
function fileName(name, fallback) {
  const cleaned = basename(String(name || '')).replace(/[\u0000-\u001f\\/:*?"<>|]/gu, '_').replace(/^[ .]+|[ .]+$/gu, '').slice(0, 120)
  return cleaned || fallback
}

async function freePath(directory, name) {
  const ext = extname(name), stem = name.slice(0, name.length - ext.length)
  for (let index = 0; index < 1000; index++) {
    const candidate = join(directory, index ? `${stem} (${index})${ext}` : name)
    try { await stat(candidate) } catch (error) { if (error.code === 'ENOENT') return candidate; throw error }
  }
  throw new SocialError('export-failed', '下载文件夹里同名文件太多，整理后再试')
}

const ID = /^[0-9a-f]{32}$/u
const LEDGER_LIMIT = 200

export class ParseService {
  constructor({ root, nativeDir, bundles, downloads = join(homedir(), 'Downloads'), reveal = revealInFolder, startTimeout = 20000 }) {
    this.dataDir = join(root, 'parse')
    // Where each record's files were downloaded, so the page can lead back to them after the toast is gone.
    // The child owns dataDir; this ledger is the Host's own and only ever lists files the Host wrote.
    this.ledgerPath = join(root, 'parse-downloads.json')
    this.ledger = null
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
    const token = randomBytes(32).toString('hex')
    const process_ = spawn(binary, ['-data-dir', this.dataDir], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, CONTENT_PARSE_TOKEN: token } })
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
        fail(code === 2 ? new SocialError('parse-busy', '内容解析正在另一个 Vora Agent 里运行，先关掉那一个') : unavailable())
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
      throw new SocialError('parse-unavailable', '内容解析暂时没有响应，稍后重试')
    }
  }

  async call(path, options = {}) {
    const response = await this.fetch(path, options)
    const value = await response.json().catch(() => null)
    if (!response.ok) throw new SocialError(value?.problem?.code || 'parse-error', value?.problem?.message || '内容解析没能完成这次操作')
    return value
  }

  // The page's commands. Every id is checked here: the child trusts its Host, not the page.
  async dispatch(command, payload, signal) {
    const ids = list => Array.isArray(list) && list.length <= 500 && list.every(id => typeof id === 'string' && ID.test(id))
    const id = payload?.id
    switch (command) {
      case 'records': {
        const value = await this.call('/records', { signal })
        const ledger = await this.readLedger()
        for (const record of value?.records ?? []) record.downloads = ledger[record.id] ?? []
        return value
      }
      case 'submit':
        if (typeof payload?.text !== 'string' || !payload.text.trim() || payload.text.length > 60000) throw new SocialError('bad-request', '粘贴的内容为空或太长')
        return this.call('/parse', { method: 'POST', body: { text: payload.text }, signal })
      case 'stop': case 'reread':
        if (typeof id !== 'string' || !ID.test(id)) throw new SocialError('bad-request', '解析记录无效')
        return this.call(`/records/${id}/${command}`, { method: 'POST', signal })
      case 'delete':
        if (!ids(payload?.ids)) throw new SocialError('bad-request', '要删除的记录无效')
        {
          const value = await this.call('/records/delete', { method: 'POST', body: { ids: payload.ids }, signal })
          await this.updateLedger(ledger => { for (const removed of payload.ids) delete ledger[removed] })
          return value
        }
      case 'export': return this.export(payload?.files, signal)
      case 'reveal': return this.revealExport(payload?.path)
      case 'tiktok-status': return this.call('/tiktok/login', { signal })
      case 'tiktok-login': return this.call('/tiktok/login', { method: 'POST', signal })
      case 'tiktok-logout': return this.call('/tiktok/login', { method: 'DELETE', signal })
      default: throw new SocialError('bad-request', '未知解析操作')
    }
  }

  // Downloads go to the system Downloads folder under the platform's own file names, never overwriting a file.
  async export(files, signal) {
    if (!Array.isArray(files) || !files.length || files.length > 200 || !files.every(file => file && ID.test(file.id) && Number.isInteger(file.media) && Number.isInteger(file.variant) && file.media >= 0 && file.variant >= 0)) {
      throw new SocialError('bad-request', '要下载的文件无效')
    }
    await mkdir(this.downloads, { recursive: true })
    const saved = [], failed = []
    for (const file of files) {
      signal?.throwIfAborted()
      const response = await this.fetch(`/media/${file.id}/${file.media}/${file.variant}`, { signal })
      if (!response.ok || !response.body) { await response.body?.cancel(); failed.push(file); continue }
      const target = await freePath(this.downloads, fileName(file.name, `${file.id.slice(0, 8)}_${file.media + 1}`))
      const partial = target + '.download'
      try {
        await pipeline(Readable.fromWeb(response.body), createWriteStream(partial, { flags: 'wx' }), { signal })
        await rename(partial, target)
        saved.push({ id: file.id, path: target })
      } catch (error) {
        await rm(partial, { force: true })
        if (signal?.aborted) throw error
        failed.push(file)
      }
    }
    if (!saved.length) throw new SocialError('export-failed', '文件没有下载下来：平台的地址可能已过期，先重新保存这条记录')
    await this.updateLedger(ledger => {
      for (const { id, path } of saved) ledger[id] = [...(ledger[id] ?? []).filter(known => known !== path), path].slice(-LEDGER_LIMIT)
    })
    return { saved: saved.map(entry => entry.path), failed: failed.length }
  }

  // Only a file this Host wrote can be shown in the file manager; one that was moved or deleted leaves the ledger.
  async revealExport(path) {
    const ledger = await this.readLedger()
    if (typeof path !== 'string' || !Object.values(ledger).some(paths => paths.includes(path))) throw new SocialError('bad-request', '找不到这个下载的文件')
    try { await stat(path) } catch (error) {
      if (error.code !== 'ENOENT') throw error
      await this.updateLedger(next => { for (const id of Object.keys(next)) { next[id] = next[id].filter(known => known !== path); if (!next[id].length) delete next[id] } })
      throw new SocialError('download-missing', '文件已经不在下载时的位置，可能被移动或删除了')
    }
    await this.reveal(path)
    return { ok: true }
  }

  async readLedger() {
    if (this.ledger) return this.ledger
    let parsed = {}
    try { parsed = JSON.parse(await readFile(this.ledgerPath, 'utf8')) } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error }
    const ledger = {}
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [id, paths] of Object.entries(parsed)) {
        if (ID.test(id) && Array.isArray(paths)) ledger[id] = paths.filter(path => typeof path === 'string' && path.startsWith(this.downloads + sep)).slice(-LEDGER_LIMIT)
      }
    }
    this.ledger = ledger
    return ledger
  }

  // Writes go one after another and land whole: a temporary file renamed over the ledger.
  updateLedger(change) {
    this.ledgerWrite = (this.ledgerWrite ?? Promise.resolve()).catch(() => {}).then(async () => {
      const ledger = await this.readLedger()
      change(ledger)
      await mkdir(join(this.ledgerPath, '..'), { recursive: true })
      const temporary = this.ledgerPath + '.' + randomBytes(4).toString('hex')
      await writeFile(temporary, JSON.stringify(ledger))
      await rename(temporary, this.ledgerPath)
    })
    return this.ledgerWrite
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

  mediaHandler(port) {
    return async (req, res) => {
      const origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`]
      const allowed = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        && origins.includes('http://' + req.headers.host)
        && (!req.headers.origin || origins.includes(req.headers.origin))
        && (!req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
      if (!allowed) { res.writeHead(403).end(); return }
      if (req.method !== 'GET') { res.writeHead(405, { Allow: 'GET' }).end(); return }
      const match = /^\/([0-9a-f]{32})\/(\d{1,4})\/(\d{1,4})$/u.exec(new URL(req.url, origins[0]).pathname.slice(PARSE_MEDIA_PATH.length))
      const range = req.headers.range
      if (!match || (range !== undefined && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u.test(range))) { res.writeHead(404).end(); return }
      const controller = new AbortController()
      const abort = () => { if (!res.writableFinished) controller.abort() }
      res.on('close', abort)
      try {
        const upstream = await this.fetch(`/media/${match[1]}/${match[2]}/${match[3]}`, { signal: controller.signal, headers: range ? { Range: range } : {} })
        const headers = { 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' }
        for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) if (upstream.headers.has(key)) headers[key] = upstream.headers.get(key)
        if (!upstream.ok) { await upstream.body?.cancel(); res.writeHead(upstream.status === 404 ? 404 : 502).end(); return }
        res.writeHead(upstream.status, headers)
        if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res)
        else res.end()
      } catch {
        if (!res.headersSent) res.writeHead(502).end()
        else res.destroy()
      } finally { res.off('close', abort) }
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

function revealInFolder(path) {
  return new Promise((resolve, reject) => {
    const [command, args] = process.platform === 'darwin' ? ['open', ['-R', path]] : process.platform === 'win32' ? ['explorer.exe', ['/select,', path]] : ['xdg-open', [join(path, '..')]]
    // Explorer exits with 1 even when it opened the folder.
    execFile(command, args, error => (error && process.platform !== 'win32' ? reject(new SocialError('reveal-failed', '没能打开下载文件夹')) : resolve()))
  })
}
