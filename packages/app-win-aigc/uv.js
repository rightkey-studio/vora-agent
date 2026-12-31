// Four-tier uv executable discovery and SHA-256 verified on-demand download for Windows x64.
// Supports HTTP(S)_PROXY / NO_PROXY and Windows Registry system proxy (KB-314); loopback never uses a proxy.
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  createWriteStream,
  lstatSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { connect as tlsConnect } from 'node:tls'
import { promisify } from 'node:util'
import { WinAigcError } from './errors.js'

export const UV_VERSION = '0.8.13'
export const UV_WINDOWS_X64_URL = `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/uv-x86_64-pc-windows-msvc.zip`
export const UV_WINDOWS_X64_SHA256 = '60870fa18d438737088e533ed06617549e42531c522cc9a8fe4455d8e745dc29'

const IDLE_TIMEOUT_MS = 30 * 1000
const MAX_REDIRECTS = 5
const MAX_ARCHIVE_BYTES = 128 * 1024 * 1024
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])
const TRANSIENT_FS_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES'])
const run = promisify(execFile)

const TAR = process.platform === 'win32'
  ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  : 'tar'

const inFlightDownloads = new Map()

function isRegularFile(filePath) {
  try {
    const info = lstatSync(filePath)
    return info.isFile() || info.isSymbolicLink()
  } catch {
    return false
  }
}

/** Parse Windows Registry Internet Settings `ProxyServer` for one scheme (`http` or `https`). */
export function parseWindowsProxyServer(raw, scheme) {
  const value = String(raw ?? '').trim()
  if (!value) return null
  if (!value.includes('=')) return /^[a-z][a-z0-9+.-]*:\/\//iu.test(value) ? value : `http://${value}`
  const entries = new Map()
  for (const part of value.split(';')) {
    const at = part.indexOf('=')
    if (at <= 0) continue
    entries.set(part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim())
  }
  const picked = entries.get(scheme) || entries.get('http')
  if (!picked) return null
  return /^[a-z][a-z0-9+.-]*:\/\//iu.test(picked) ? picked : `http://${picked}`
}

/** Whether `host` matches a NO_PROXY / Windows ProxyOverride pattern list (loopback always bypassed). */
export function proxyBypassed(host, patterns) {
  const name = String(host ?? '').toLowerCase()
  if (LOOPBACK.has(name)) return true
  for (const raw of patterns) {
    const rule = raw.trim().toLowerCase()
    if (!rule) continue
    if (rule === '*') return true
    if (rule === '<local>') {
      if (!name.includes('.')) return true
      continue
    }
    const cleaned = rule.replace(/:\d+$/u, '')
    if (cleaned.startsWith('*.')) {
      const suffix = cleaned.slice(1)
      if (name === suffix.slice(1) || name.endsWith(suffix)) return true
    } else if (cleaned.startsWith('.')) {
      if (name === cleaned.slice(1) || name.endsWith(cleaned)) return true
    } else if (name === cleaned || name.endsWith('.' + cleaned)) {
      return true
    }
  }
  return false
}

export async function readWindowsSystemProxy(scheme, { platform = process.platform, exec = run } = {}) {
  if (platform !== 'win32') return null
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
    const { stdout } = await exec('reg', ['query', key], { windowsHide: true, timeout: 3000 })
    const enabled = /^\s*ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/imu.exec(stdout)
    if (!enabled || Number.parseInt(enabled[1], 16) === 0) return null
    const server = /^\s*ProxyServer\s+REG_SZ\s+(.+)$/imu.exec(stdout)?.[1]
    const override = /^\s*ProxyOverride\s+REG_SZ\s+(.+)$/imu.exec(stdout)?.[1] ?? ''
    const url = parseWindowsProxyServer(server, scheme)
    return url ? { url, bypass: override.split(';') } : null
  } catch {
    return null
  }
}

export async function resolveProxyFor(target, { env = process.env, platform = process.platform, readSystemProxy = readWindowsSystemProxy } = {}) {
  if (LOOPBACK.has(target.hostname.toLowerCase())) return null
  const scheme = target.protocol.slice(0, -1)
  const envProxy = scheme === 'https'
    ? (env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy)
    : (env.HTTP_PROXY || env.http_proxy)
  if (envProxy?.trim()) {
    const noProxy = (env.NO_PROXY || env.no_proxy || '').split(',')
    if (proxyBypassed(target.hostname, noProxy)) return null
    try {
      const parsed = new URL(envProxy.trim())
      return parsed.protocol === 'http:' ? parsed : null
    } catch {
      return null
    }
  }
  const sys = await readSystemProxy(scheme, { platform })
  if (!sys || proxyBypassed(target.hostname, sys.bypass)) return null
  try {
    const parsed = new URL(sys.url)
    return parsed.protocol === 'http:' ? parsed : null
  } catch {
    return null
  }
}

function proxyAuthHeader(proxy) {
  if (!proxy.username && !proxy.password) return {}
  const token = Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')
  return { 'proxy-authorization': `Basic ${token}` }
}

function openRequest(target, proxy, timeout, offset, signal, onResponse, onError) {
  const headers = { 'cache-control': 'no-cache', 'user-agent': 'vora-agent', ...(offset > 0 && { range: `bytes=${offset}-` }) }
  const attach = (req) => {
    req.setTimeout(timeout, () => req.destroy(new Error(`${target.host}: no data for ${timeout} ms`)))
    req.on('error', onError)
    req.end()
  }
  if (!proxy) {
    return attach((target.protocol === 'https:' ? httpsRequest : httpRequest)(target, { headers, signal }, onResponse))
  }
  const proxyPort = Number(proxy.port) || 80
  if (target.protocol === 'http:') {
    return attach(httpRequest({
      hostname: proxy.hostname,
      port: proxyPort,
      method: 'GET',
      path: target.href,
      signal,
      headers: { host: target.host, ...headers, ...proxyAuthHeader(proxy) },
    }, onResponse))
  }
  const authority = `${target.hostname}:${Number(target.port) || 443}`
  const tunnel = httpRequest({
    hostname: proxy.hostname,
    port: proxyPort,
    method: 'CONNECT',
    path: authority,
    signal,
    headers: { host: authority, ...proxyAuthHeader(proxy) },
  })
  tunnel.setTimeout(timeout, () => tunnel.destroy(new Error(`${proxy.host}: proxy connect timed out after ${timeout} ms`)))
  tunnel.on('error', onError)
  tunnel.on('connect', (response, socket, head) => {
    tunnel.setTimeout(0)
    if (response.statusCode !== 200) {
      socket.destroy()
      return onError(new Error(`${proxy.host}: proxy CONNECT answered ${response.statusCode ?? 0}`))
    }
    if (head.length > 0) socket.unshift(head)
    attach(httpsRequest({
      hostname: target.hostname,
      port: Number(target.port) || 443,
      path: `${target.pathname}${target.search}`,
      method: 'GET',
      headers,
      signal,
      createConnection: () => tlsConnect({ socket, servername: target.hostname }),
    }, onResponse))
  })
  tunnel.end()
}

/**
 * GET through the proxy of the environment or of Windows.
 * @param {string | URL} url
 * @param {{ offset?: number, timeout?: number, redirects?: number, signal?: AbortSignal }} [options] `offset` asks for the file from that byte on. A server
 *   that can do so answers 206; one that cannot answers 200 with the whole file.
 * @returns {Promise<import('node:http').IncomingMessage>} The answer, its body still to be read.
 */
export async function httpGet(url, { offset = 0, timeout = IDLE_TIMEOUT_MS, redirects = MAX_REDIRECTS, env = process.env, platform = process.platform, proxy, readSystemProxy, signal } = {}) {
  const target = new URL(url)
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    throw new Error(`${target.href}: only http(s) is allowed`)
  }
  const resolvedProxy = proxy !== undefined ? proxy : await resolveProxyFor(target, { env, platform, readSystemProxy })
  return new Promise((resolvePromise, reject) => {
    openRequest(target, resolvedProxy, timeout, offset, signal, (response) => {
      const status = response.statusCode ?? 0
      const location = response.headers.location
      if (status >= 300 && status < 400 && location) {
        response.resume()
        const next = new URL(location, target)
        if (redirects === 0) return reject(new Error(`${url}: too many redirects`))
        if (target.protocol === 'https:' && next.protocol !== 'https:') {
          return reject(new Error(`${url}: refusing redirect away from https`))
        }
        return resolvePromise(httpGet(next, { offset, timeout, redirects: redirects - 1, env, platform, proxy, readSystemProxy, signal }))
      }
      if (status !== 200 && !(offset > 0 && status === 206)) {
        response.resume()
        return reject(new Error(`${target.href} answered ${status}`))
      }
      resolvePromise(response)
    }, reject)
  })
}

export async function extractArchive(archiveFile, directory, { tarBin = TAR, timeout = 60000, signal, validate } = {}) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const options = { windowsHide: true, timeout, signal }
  if (validate) {
    const list = async (flag) => (await run(tarBin, [flag, archiveFile], { ...options, maxBuffer: 32 * 1024 * 1024 })).stdout.replace(/\r?\n$/u, '').split(/\r?\n/u)
    validate(await list('-tf'), await list('-tvf'))
  }
  await run(tarBin, ['-xf', archiveFile, '-C', directory], options)
}

function findFileRecursive(root, filename, depth = 3) {
  if (depth < 0) return null
  const entries = readdirSync(root, { withFileTypes: true })
  for (const entry of entries) {
    const full = join(root, entry.name)
    if (entry.isFile() && entry.name.toLowerCase() === filename.toLowerCase()) return full
    if (entry.isDirectory()) {
      const nested = findFileRecursive(full, filename, depth - 1)
      if (nested) return nested
    }
  }
  return null
}

function renameWithRetry(src, dest, retries = 5) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      renameSync(src, dest)
      return
    } catch (error) {
      if (process.platform !== 'win32' || !TRANSIENT_FS_ERRORS.has(error?.code) || attempt === retries) {
        throw error
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60 * (attempt + 1))
    }
  }
}

/**
 * Probe uv across the four tiers:
 * 1. PATH
 * 2. ComfyUI Desktop bundled uv.exe (Windows)
 * 3. %USERPROFILE%\.local\bin\uv.exe and <dataDir>\runtime\bin\uv.exe
 */
export function probeUv({
  dataDir,
  env = process.env,
  platform = process.platform,
  exists = isRegularFile,
} = {}) {
  const binName = platform === 'win32' ? 'uv.exe' : 'uv'
  const pathSep = platform === 'win32' ? ';' : ':'

  // Tier 1: PATH
  const rawPath = env.PATH ?? env.Path ?? ''
  for (const rawEntry of rawPath.split(pathSep)) {
    const dir = rawEntry.trim().replace(/^"(.*)"$/u, '$1')
    if (!dir) continue
    const candidate = join(dir, binName)
    if (exists(candidate)) return { path: resolve(candidate), source: 'path' }
  }

  // Tier 2: ComfyUI Desktop bundled uv.exe (Windows)
  if (platform === 'win32' && env.LOCALAPPDATA?.trim()) {
    const comfyUv = join(env.LOCALAPPDATA.trim(), 'Programs', 'ComfyUI', 'resources', 'uv', 'win', 'uv.exe')
    if (exists(comfyUv)) return { path: resolve(comfyUv), source: 'comfyui' }
  }

  // Tier 3: User-local bin & runtime cache bin
  const userHome = (platform === 'win32' ? (env.USERPROFILE || env.HOME) : (env.HOME || env.USERPROFILE)) || homedir()
  if (userHome?.trim()) {
    const localBin = join(userHome.trim(), '.local', 'bin', binName)
    if (exists(localBin)) return { path: resolve(localBin), source: 'user-local' }
  }
  if (dataDir) {
    const runtimeBin = join(dataDir, 'runtime', 'bin', binName)
    if (exists(runtimeBin)) return { path: resolve(runtimeBin), source: 'runtime-cache' }
  }

  return null
}

/**
 * Tier 4: On-demand download of pinned uv archive with strict SHA-256 verification
 * into `<dataDir>/runtime/bin/uv.exe`.
 */
export async function downloadUv({
  dataDir,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  url = UV_WINDOWS_X64_URL,
  sha256 = UV_WINDOWS_X64_SHA256,
  progress,
  get = httpGet,
  extract = extractArchive,
} = {}) {
  if (!dataDir) throw new WinAigcError('invalid_params', '缺少插件数据目录，无法缓存 uv')
  if (platform !== 'win32' || arch !== 'x64') {
    throw new WinAigcError('uv_not_found', '未找到 uv，请先安装 uv 后再试')
  }

  const binDir = join(dataDir, 'runtime', 'bin')
  const targetExe = join(binDir, 'uv.exe')
  const key = resolve(targetExe).toLowerCase()
  const existingPromise = inFlightDownloads.get(key)
  if (existingPromise) return existingPromise

  const work = (async () => {
    mkdirSync(binDir, { recursive: true, mode: 0o700 })
    const stamp = randomBytes(6).toString('hex')
    const archivePath = join(binDir, `.uv-${UV_VERSION}-${stamp}.zip`)
    const stageDir = join(binDir, `.uv-stage-${stamp}`)

    try {
      const response = await get(url, { env, platform })
      const digest = createHash('sha256')
      let received = 0
      const meter = new Transform({
        transform(chunk, _encoding, done) {
          received += chunk.length
          if (received > MAX_ARCHIVE_BYTES) {
            return done(new WinAigcError('uv_download_failed', 'uv 下载体积异常，已中止'))
          }
          digest.update(chunk)
          progress?.(received, Number(response.headers?.['content-length']) || null)
          done(null, chunk)
        },
      })
      await pipeline(response, meter, createWriteStream(archivePath, { mode: 0o600 }))
      const actualHash = digest.digest('hex')
      if (actualHash !== sha256.toLowerCase()) {
        throw new WinAigcError(
          'uv_checksum_mismatch',
          '自动下载的 uv 校验和不一致，已拒绝安装',
          { expected: sha256, actual: actualHash },
        )
      }

      await extract(archivePath, stageDir)
      const extractedExe = findFileRecursive(stageDir, 'uv.exe')
      if (!extractedExe) {
        throw new WinAigcError('uv_extract_failed', '下载的 uv 压缩包内缺少 uv.exe')
      }

      try { rmSync(targetExe, { force: true, maxRetries: 4, retryDelay: 80 }) } catch {}
      renameWithRetry(extractedExe, targetExe)
      return { path: resolve(targetExe), source: 'downloaded' }
    } catch (error) {
      if (error instanceof WinAigcError) throw error
      throw new WinAigcError('uv_download_failed', '无法自动下载运行组件 uv，请检查网络或代理设置后重试')
    } finally {
      try { rmSync(archivePath, { force: true, maxRetries: 4, retryDelay: 80 }) } catch {}
      try { rmSync(stageDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 }) } catch {}
    }
  })()

  inFlightDownloads.set(key, work)
  try {
    return await work
  } finally {
    if (inFlightDownloads.get(key) === work) inFlightDownloads.delete(key)
  }
}

export async function resolveUv(options = {}) {
  const found = probeUv(options)
  if (found) return found
  const platform = options.platform ?? process.platform
  if (platform === 'win32') return downloadUv(options)
  throw new WinAigcError('uv_not_found', '未找到 uv，请先安装 uv 后重试')
}
