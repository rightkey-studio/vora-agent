// Host-side lifecycle manager for the win-aigc Python core child process,
// loopback HTTP client (direct node:http, bypassing any proxy), and same-origin media proxy.
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { WinAigcError, sanitizeText } from './errors.js'
import { DATA_DIR, ensureOwnedDirectory, migrateAssetsDir, normalizeSettings, readSettings, samePath } from './paths.js'
import { resolveUv } from './uv.js'

export const MEDIA_PATH = '/dsh-win-aigc/media'
export const CORE_DIR = fileURLToPath(new URL('../core', import.meta.url))
  .replace(/([\\/])app\.asar(?=[\\/])/u, '$1app.asar.unpacked')

const ASSET_ID_RE = /^[A-Za-z0-9_-]{4,64}$/u
const RANGE_RE = /^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u
const LOOPBACK_REMOTE = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const CORE_UNAVAILABLE_MSG = '本地生成核心未能启动，请检查运行环境后重试'
const ALREADY_RUNNING_MSG = '本地生成已在另一个窗口运行'

function loopbackRequest(baseUrl, path, { method = 'GET', headers = {}, body, signal } = {}) {
  const target = new URL(path, baseUrl)
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1') {
    return Promise.reject(new WinAigcError('core_unavailable', '本地生成核心地址无效'))
  }
  return new Promise((resolvePromise, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      return
    }
    const req = httpRequest({
      hostname: '127.0.0.1',
      port: Number(target.port),
      path: `${target.pathname}${target.search}`,
      method,
      headers,
      agent: false,
    }, (res) => {
      cleanup()
      resolvePromise(res)
    })
    const onAbort = () => {
      req.destroy(signal.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    req.on('error', (error) => {
      cleanup()
      reject(error)
    })
    if (body !== undefined && body !== null) req.write(body)
    req.end()
  })
}

async function readStreamBuffer(stream, maxBytes = 16 * 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of stream) {
    total += chunk.length
    if (total > maxBytes) {
      stream.destroy()
      throw new WinAigcError('response_too_large', '本地生成核心返回的数据过大')
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export class CoreProcess {
  constructor({
    dataDir = DATA_DIR,
    coreDir = CORE_DIR,
    readConfig = () => readSettings({ dataDir }),
    resolveUvFn = resolveUv,
    startTimeout,
    env = process.env,
    platform = process.platform,
    log = console,
  } = {}) {
    this.dataDir = dataDir
    this.coreDir = coreDir
    this.readConfig = readConfig
    this.resolveUvFn = resolveUvFn
    this.customStartTimeout = startTimeout
    this.env = env
    this.platform = platform
    this.log = log

    this.child = null
    this.starting = null
    this.stopping = null
    this.settingsQueue = Promise.resolve()
    this.disposed = false
  }

  engineMode() {
    return String(this.env.DSH_WIN_AIGC_ENGINE ?? '').trim().toLowerCase() === 'mock' ? 'mock' : 'real'
  }

  isSupportedPlatform() {
    return this.platform === 'win32' || this.engineMode() === 'mock'
  }

  assertSupportedPlatform() {
    if (!this.isSupportedPlatform()) {
      throw new WinAigcError('unsupported_platform', '本地生成需要 Windows 系统与 NVIDIA 显卡')
    }
  }

  /**
   * Kick off core startup asynchronously on plugin load (Windows or mock mode)
   * so queued/interrupted jobs resume immediately after Vora Agent restarts.
   * Failures never block plugin load.
   */
  startBackground() {
    if (this.disposed || !this.isSupportedPlatform()) return
    void this.ensure().catch((error) => {
      this.log.warn('[dsh-win-aigc] background core start skipped:', error?.message ?? error)
    })
  }

  ensure() {
    if (this.disposed) return Promise.reject(new WinAigcError('unavailable', '本地生成插件已停用'))
    if (!this.isSupportedPlatform()) {
      return Promise.reject(new WinAigcError('unsupported_platform', '本地生成需要 Windows 系统与 NVIDIA 显卡'))
    }
    if (this.child?.ready) return Promise.resolve(this.child)
    this.starting ??= this.start().finally(() => { this.starting = null })
    return this.starting
  }

  async start() {
    this.assertSupportedPlatform()
    if (this.stopping) await this.stopping
    if (this.disposed) throw new WinAigcError('unavailable', '本地生成插件已停用')

    ensureOwnedDirectory(this.dataDir)
    const runtimeDir = ensureOwnedDirectory(join(this.dataDir, 'runtime'))
    const venvDir = join(runtimeDir, 'venv')
    const settings = this.readConfig()

    const uvInfo = await this.resolveUvFn({ dataDir: this.dataDir, env: this.env, platform: this.platform })
    if (this.disposed) throw new WinAigcError('unavailable', '本地生成插件已停用')

    const token = randomBytes(32).toString('hex')
    const childEnv = {
      ...this.env,
      UV_PROJECT_ENVIRONMENT: venvDir,
      PYTHONUTF8: '1',
      WIN_AIGC_TOKEN: token,
      WIN_AIGC_DATA_DIR: this.dataDir,
      WIN_AIGC_COMFY_URL: settings.comfyuiUrl,
      DSH_WIN_AIGC_ENGINE: this.engineMode(),
    }
    if (settings.assetsDir) childEnv.WIN_AIGC_ASSETS_DIR = settings.assetsDir
    else delete childEnv.WIN_AIGC_ASSETS_DIR
    if (settings.comfyuiDir) childEnv.WIN_AIGC_COMFY_DIR = settings.comfyuiDir
    else delete childEnv.WIN_AIGC_COMFY_DIR
    if (settings.telaBin) childEnv.WIN_AIGC_TELA_BIN = settings.telaBin
    else delete childEnv.WIN_AIGC_TELA_BIN
    if (settings.telaModelsDir) childEnv.WIN_AIGC_TELA_MODELS = settings.telaModelsDir
    else delete childEnv.WIN_AIGC_TELA_MODELS

    const args = ['run', '--project', this.coreDir, 'win-aigc', 'serve', '--host', '127.0.0.1', '--port', '0', '--watch-stdin']
    const proc = spawn(uvInfo.path, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: childEnv,
    })

    const child = {
      process: proc,
      token,
      url: '',
      apiVersion: 'v1',
      ready: false,
      settings,
      uvSource: uvInfo.source,
    }
    this.child = child

    // Prevent EPIPE unhandled error when child exits before stdin.end() completes.
    proc.stdin.on('error', () => {})
    proc.stderr.on('data', (bytes) => {
      for (const line of String(bytes).trim().split(/\r?\n/u)) {
        if (line) this.log.warn('[dsh-win-aigc] core:', sanitizeText(line))
      }
    })

    const timeoutMs = this.customStartTimeout ?? (existsSync(venvDir) ? 45000 : 180000)

    return await new Promise((resolvePromise, reject) => {
      let buffer = ''
      let settled = false
      let busyDetected = false

      const fail = (error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (this.child === child) this.child = null
        try { proc.stdin.end() } catch {}
        try { proc.kill() } catch {}
        reject(error)
      }

      const timer = setTimeout(() => fail(new WinAigcError('core_start_timeout', '本地生成核心启动超时，请稍后重试')), timeoutMs)
      proc.once('error', () => fail(new WinAigcError('core_unavailable', CORE_UNAVAILABLE_MSG)))
      proc.once('exit', (code) => {
        if (this.child === child) this.child = null
        if (!settled) {
          if (code === 2 || busyDetected) {
            fail(new WinAigcError('already_running', ALREADY_RUNNING_MSG))
          } else {
            fail(new WinAigcError('core_unavailable', CORE_UNAVAILABLE_MSG))
          }
        }
      })

      proc.stdout.on('data', (bytes) => {
        if (settled) return
        buffer += bytes.toString('utf8')
        let newlineIdx
        while ((newlineIdx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newlineIdx).trim()
          buffer = buffer.slice(newlineIdx + 1)
          if (!line) continue
          let msg
          try {
            msg = JSON.parse(line)
          } catch {
            continue
          }
          if (msg.type === 'busy') {
            busyDetected = true
            fail(new WinAigcError('already_running', ALREADY_RUNNING_MSG))
            return
          }
          if (msg.type === 'ready') {
            try {
              const parsed = new URL(msg.url)
              if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') {
                throw new Error('non-loopback ready url')
              }
              child.url = parsed.origin
              child.apiVersion = typeof msg.api_version === 'string' ? msg.api_version : 'v1'
              child.ready = true
              settled = true
              clearTimeout(timer)
              resolvePromise(child)
              return
            } catch {
              fail(new WinAigcError('core_unavailable', CORE_UNAVAILABLE_MSG))
              return
            }
          }
        }
      })
    })
  }

  async stopChild() {
    const work = (async () => {
      const child = this.child ?? await this.starting?.catch(() => null)
      this.child = null
      if (!child?.process || child.process.exitCode !== null) return
      const proc = child.process
      try { proc.stdin.end() } catch {}
      await new Promise((resolvePromise) => {
        const timer = setTimeout(() => {
          try { proc.kill() } catch {}
          resolvePromise()
        }, 6000)
        proc.once('exit', () => {
          clearTimeout(timer)
          resolvePromise()
        })
      })
    })()
    this.stopping = work
    try {
      await work
    } finally {
      if (this.stopping === work) this.stopping = null
    }
  }

  async restart() {
    await this.stopChild()
    if (!this.disposed && this.isSupportedPlatform()) {
      await this.ensure()
    }
  }

  /**
   * Handle settings changes from Hub's pluginSettings store.
   * - Changing `assetsDir` requires an empty queue, stops core, safely migrates files,
   *   and reverts via `revertAssetsDir` if blocked or migration fails.
   * - Changing engine settings gracefully restarts the running core.
   */
  applySettingsChange({ previous = {}, value = {} }, { revertAssetsDir } = {}) {
    const runChange = async () => {
      if (this.disposed) return
      const prev = normalizeSettings(previous, { dataDir: this.dataDir })
      const next = normalizeSettings(value, { dataDir: this.dataDir })
      const assetsChanged = !samePath(prev.effectiveAssetsDir, next.effectiveAssetsDir, this.platform)
      const engineChanged =
        prev.comfyuiUrl !== next.comfyuiUrl ||
        prev.comfyuiDir !== next.comfyuiDir ||
        prev.telaBin !== next.telaBin ||
        prev.telaModelsDir !== next.telaModelsDir

      if (!assetsChanged && !engineChanged) return

      if (assetsChanged) {
        if (this.child?.ready) {
          const status = await this.callJson('/v1/status')
          const queued = Number(status?.queue?.queued ?? 0)
          const running = Number(status?.queue?.running ?? 0)
          if (queued > 0 || running > 0) {
            revertAssetsDir?.(previous.assetsDir ?? '')
            throw new WinAigcError('queue_not_empty', '队列不为空，无法修改成品目录，已保留原目录设置')
          }
        }
        await this.stopChild()
        try {
          migrateAssetsDir(prev.effectiveAssetsDir, next.effectiveAssetsDir, { platform: this.platform })
        } catch (error) {
          revertAssetsDir?.(previous.assetsDir ?? '')
          if (this.isSupportedPlatform() && !this.disposed) this.startBackground()
          throw error
        }
        if (this.isSupportedPlatform() && !this.disposed) {
          await this.ensure()
        }
        return
      }

      if (this.child || this.starting) {
        await this.restart()
      }
    }

    const queued = this.settingsQueue.catch(() => {}).then(runChange)
    this.settingsQueue = queued.catch(() => {})
    return queued
  }

  async requestRaw(path, { method = 'GET', json, rawBody, headers = {}, signal } = {}) {
    const child = await this.ensure()
    let body = rawBody
    const reqHeaders = {
      Authorization: 'Bearer ' + child.token,
      ...headers,
    }
    if (json !== undefined) {
      body = Buffer.from(JSON.stringify(json), 'utf8')
      reqHeaders['Content-Type'] = 'application/json; charset=utf-8'
      reqHeaders['Content-Length'] = String(body.length)
    } else if (Buffer.isBuffer(rawBody)) {
      reqHeaders['Content-Length'] = String(rawBody.length)
    }
    try {
      return await loopbackRequest(child.url, path, { method, headers: reqHeaders, body, signal })
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      throw new WinAigcError('core_unavailable', '本地生成核心暂时无响应，请稍后重试')
    }
  }

  async callJson(path, options = {}) {
    const response = await this.requestRaw(path, options)
    const status = response.statusCode ?? 500
    const raw = await readStreamBuffer(response)
    let parsed = null
    if (raw.length > 0) {
      try {
        parsed = JSON.parse(raw.toString('utf8'))
      } catch {
        parsed = null
      }
    }
    if (status < 200 || status >= 300) {
      const code = typeof parsed?.code === 'string' && parsed.code ? parsed.code : 'core_error'
      const message = typeof parsed?.message === 'string' && parsed.message ? parsed.message : '本地生成核心执行失败'
      const details = parsed?.details && typeof parsed.details === 'object' ? parsed.details : {}
      throw new WinAigcError(code, message, details)
    }
    return parsed
  }

  /**
   * Same-origin loopback media proxy for `/dsh-win-aigc/media/<asset_id>/<file|thumb>`.
   * Never exposes core token or port to the browser; forwards Range/206/416/ETag and HEAD.
   */
  mediaHandler(port) {
    return async (req, res) => {
      const origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`]
      const remote = req.socket?.remoteAddress ?? ''
      const host = req.headers?.host ?? ''
      const origin = req.headers?.origin
      const fetchSite = req.headers?.['sec-fetch-site']
      const allowed =
        LOOPBACK_REMOTE.has(remote) &&
        origins.includes('http://' + host) &&
        (!origin || origins.includes(origin)) &&
        (!fetchSite || fetchSite === 'same-origin' || fetchSite === 'none')
      if (!allowed) {
        res.writeHead(403).end()
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end()
        return
      }

      const parsedUrl = new URL(req.url, origins[0])
      if (!parsedUrl.pathname.startsWith(MEDIA_PATH + '/')) {
        res.writeHead(404).end()
        return
      }
      const subPath = parsedUrl.pathname.slice(MEDIA_PATH.length)
      const match = /^\/([A-Za-z0-9_-]{4,64})\/(file|thumb)$/u.exec(subPath)
      const range = req.headers?.range
      if (!match || !ASSET_ID_RE.test(match[1]) || (range !== undefined && !RANGE_RE.test(range))) {
        res.writeHead(404).end()
        return
      }
      const includeDeleted = parsedUrl.searchParams.get('include_deleted')
      const suffix = includeDeleted === '1' || includeDeleted === 'true' ? '?include_deleted=1' : ''
      const upstreamPath = `/v1/assets/${encodeURIComponent(match[1])}/${match[2]}${suffix}`

      const controller = new AbortController()
      const onClose = () => {
        if (!res.writableFinished) controller.abort()
      }
      res.on('close', onClose)
      try {
        const upstream = await this.requestRaw(upstreamPath, {
          method: req.method,
          headers: range ? { Range: range } : {},
          signal: controller.signal,
        })
        const status = upstream.statusCode ?? 502
        const outHeaders = {
          'Cache-Control': 'private, no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
          'Referrer-Policy': 'no-referrer',
        }
        for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
          if (upstream.headers[key] !== undefined) outHeaders[key] = upstream.headers[key]
        }
        if (status !== 200 && status !== 206) {
          upstream.resume()
          const mapped = status === 404 ? 404 : status === 416 ? 416 : 502
          const errHeaders = mapped === 416 && outHeaders['content-range']
            ? { 'Content-Range': outHeaders['content-range'] }
            : {}
          res.writeHead(mapped, errHeaders).end()
          return
        }
        res.writeHead(status, outHeaders)
        if (req.method === 'HEAD') {
          upstream.resume()
          res.end()
          return
        }
        await pipeline(upstream, res)
      } catch {
        if (!res.headersSent) res.writeHead(502).end()
        else res.destroy()
      } finally {
        res.off('close', onClose)
      }
    }
  }

  async dispose() {
    this.disposed = true
    await this.stopChild()
  }
}
