// Plugin hot updates (vora/docs/dsh-plugin/updates.md): read plugins.json from the update feed, download the plugin
// set when it is newer than the running one and fits this installer, verify every tarball, and stage the extracted
// packages where the Desktop swaps them into the profile at its next launch. Nothing here touches the running copies.
//
// The Desktop passes three values; without them (Web, CLI) updates are off:
//   VORA_AGENT_SHELL_VERSION    the installer's product version
//   VORA_AGENT_FEED_URL         the update feed in effect, holding plugins.json
//   VORA_AGENT_PLUGIN_STAGING   the staging directory, on the profile's volume
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createWriteStream, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { compareVersions, parseEntry } from './changelog.js'
import { versions } from './updates.js'

const VERSION = /^\d+\.\d+\.\d+$/
const BUNDLE = /^@dsh-plugins\/([a-z0-9][a-z0-9-]*)$/
const SHA256 = /^[0-9a-f]{64}$/
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const FIRST_CHECK_DELAY_MS = 15 * 1000
const IDLE_TIMEOUT_MS = 30 * 1000
const MAX_REDIRECTS = 5
const MAX_FEED_BYTES = 1024 * 1024
const MAX_CHANGELOG_CHARACTERS = 4096
const run = promisify(execFile)
const TAR = process.platform === 'win32'
  ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  : 'tar'
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

/** Parse Windows Registry Internet Settings `ProxyServer` for one scheme (`http` or `https`). */
export function parseWindowsProxyServer(raw, scheme) {
  const value = String(raw ?? '').trim()
  if (!value) return null
  if (!value.includes('=')) return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`
  const entries = new Map()
  for (const part of value.split(';')) {
    const at = part.indexOf('=')
    if (at <= 0) continue
    entries.set(part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim())
  }
  const picked = entries.get(scheme) || entries.get('http')
  if (!picked) return null
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(picked) ? picked : `http://${picked}`
}

/** Whether `host` matches a NO_PROXY / Windows ProxyOverride pattern list. */
export function proxyBypassed(host, patterns) {
  const name = host.toLowerCase()
  if (LOOPBACK.has(name)) return true
  for (const raw of patterns) {
    const rule = raw.trim().toLowerCase()
    if (!rule) continue
    if (rule === '*') return true
    if (rule === '<local>') { if (!name.includes('.')) return true; continue }
    const cleaned = rule.replace(/:\d+$/, '')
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

async function readWindowsSystemProxy(scheme) {
  if (process.platform !== 'win32') return null
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
    const { stdout } = await run('reg', ['query', key], { windowsHide: true, timeout: 3000 })
    const enabled = /^\s*ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/im.exec(stdout)
    if (!enabled || Number.parseInt(enabled[1], 16) === 0) return null
    const server = /^\s*ProxyServer\s+REG_SZ\s+(.+)$/im.exec(stdout)?.[1]
    const override = /^\s*ProxyOverride\s+REG_SZ\s+(.+)$/im.exec(stdout)?.[1] ?? ''
    const url = parseWindowsProxyServer(server, scheme)
    return url ? { url, bypass: override.split(';') } : null
  } catch { return null }
}

async function resolveProxyFor(target, environment = process.env) {
  if (LOOPBACK.has(target.hostname.toLowerCase())) return null
  const scheme = target.protocol.slice(0, -1)
  const envProxy = scheme === 'https'
    ? (environment.HTTPS_PROXY || environment.https_proxy || environment.HTTP_PROXY || environment.http_proxy)
    : (environment.HTTP_PROXY || environment.http_proxy)
  if (envProxy?.trim()) {
    const noProxy = (environment.NO_PROXY || environment.no_proxy || '').split(',')
    if (proxyBypassed(target.hostname, noProxy)) return null
    try {
      const parsed = new URL(envProxy.trim())
      return parsed.protocol === 'http:' ? parsed : null
    } catch { return null }
  }
  const sys = await readWindowsSystemProxy(scheme)
  if (!sys || proxyBypassed(target.hostname, sys.bypass)) return null
  try {
    const parsed = new URL(sys.url)
    return parsed.protocol === 'http:' ? parsed : null
  } catch { return null }
}

function proxyAuthHeader(proxy) {
  if (!proxy.username && !proxy.password) return {}
  const token = Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')
  return { 'proxy-authorization': `Basic ${token}` }
}

function openRequest(target, proxy, timeout, onResponse, onError) {
  const headers = { 'cache-control': 'no-cache' }
  const attach = req => {
    // The idle timeout covers the body too: a stalled download fails instead of holding the check forever.
    req.setTimeout(timeout, () => req.destroy(Error(`${target.host}: no data for ${timeout} ms`)))
    req.on('error', onError)
    req.end()
  }
  if (!proxy) {
    return attach((target.protocol === 'https:' ? httpsRequest : httpRequest)(target, { headers }, onResponse))
  }
  const proxyPort = Number(proxy.port) || 80
  if (target.protocol === 'http:') {
    return attach(httpRequest({
      hostname: proxy.hostname,
      port: proxyPort,
      method: 'GET',
      path: target.href,
      headers: { host: target.host, ...headers, ...proxyAuthHeader(proxy) },
    }, onResponse))
  }
  const authority = `${target.hostname}:${Number(target.port) || 443}`
  const tunnel = httpRequest({
    hostname: proxy.hostname,
    port: proxyPort,
    method: 'CONNECT',
    path: authority,
    headers: { host: authority, ...proxyAuthHeader(proxy) },
  })
  tunnel.setTimeout(timeout, () => tunnel.destroy(Error(`${proxy.host}: proxy connect timed out after ${timeout} ms`)))
  tunnel.on('error', onError)
  tunnel.on('connect', (response, socket, head) => {
    tunnel.setTimeout(0)
    if (response.statusCode !== 200) {
      socket.destroy()
      return onError(Error(`${proxy.host}: proxy CONNECT answered ${response.statusCode ?? 0}`))
    }
    if (head.length > 0) socket.unshift(head)
    attach(httpsRequest({
      hostname: target.hostname,
      port: Number(target.port) || 443,
      path: `${target.pathname}${target.search}`,
      method: 'GET',
      headers,
      socket,
      servername: target.hostname,
      agent: false,
    }, onResponse))
  })
  tunnel.end()
}

/** plugins.json, checked field by field; anything else in the feed is refused. */
export function parseFeed(value) {
  const fail = reason => { throw Error('plugins.json: ' + reason) }
  if (value === null || typeof value !== 'object') fail('not an object')
  const { version, shell, required, plugins } = value
  if (!VERSION.test(version ?? '') || !VERSION.test(shell ?? '')) fail('version and shell must be x.y.z')
  if (compareVersions(shell, version) > 0) fail('shell is newer than version')
  if (typeof required !== 'boolean') fail('required must be a boolean')
  if (!Array.isArray(plugins) || plugins.length === 0) fail('plugins must list the plugin set')
  const names = new Set()
  for (const plugin of plugins) {
    if (!BUNDLE.test(plugin?.name ?? '') || names.has(plugin.name)) fail('a plugin name is invalid or repeated')
    names.add(plugin.name)
    let url
    try { url = new URL(plugin.url) } catch { fail(`${plugin.name} has no valid url`) }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') fail(`${plugin.name} must be downloaded over http(s)`)
    if (!SHA256.test(plugin.sha256 ?? '') || !Number.isSafeInteger(plugin.size) || plugin.size <= 0) fail(`${plugin.name} has no valid sha256 and size`)
  }
  // The new version's changelog entry, as its Markdown file; the running copy has no entry for a version it lacks.
  let entry = null
  if (value.changelog !== undefined) {
    if (typeof value.changelog !== 'string' || value.changelog.length > MAX_CHANGELOG_CHARACTERS) fail('changelog must be the entry text')
    try { entry = parseEntry(value.changelog, `${version}.md`) } catch (error) { fail(`changelog: ${error.message}`) }
  }
  return { version, shell, required, entry, plugins: plugins.map(({ name, url, sha256, size }) => ({ name, url, sha256, size })) }
}

function readStagedVersion(staging) {
  try {
    const { version } = JSON.parse(readFileSync(join(staging, 'staged', 'update.json'), 'utf8'))
    return VERSION.test(version ?? '') ? version : null
  } catch { return null }
}

/**
 * GET over node:http(s), following redirects (release assets answer with one to their CDN) and resolving with the
 * 200 response stream. Not fetch: undici in the Host's Node (24.21, undici 7.29) can fail an internal assertion when a
 * server closes the connection while a large body is paused for backpressure, and that exception kills the Host.
 */
export async function httpGet(url, { timeout = IDLE_TIMEOUT_MS, redirects = MAX_REDIRECTS, environment = process.env, proxy } = {}) {
  const target = new URL(url)
  if (target.protocol !== 'https:' && target.protocol !== 'http:') throw Error(`${target.href}: only http(s) is allowed`)
  const resolvedProxy = proxy !== undefined ? proxy : await resolveProxyFor(target, environment)
  return new Promise((resolve, reject) => {
    openRequest(target, resolvedProxy, timeout, response => {
      const status = response.statusCode ?? 0
      const location = response.headers.location
      if (status >= 300 && status < 400 && location) {
        response.resume()
        const next = new URL(location, target)
        if (redirects === 0) return reject(Error(`${url}: too many redirects`))
        if (target.protocol === 'https:' && next.protocol !== 'https:') return reject(Error(`${url}: refusing a redirect away from https`))
        return resolve(httpGet(next, { timeout, redirects: redirects - 1, environment, proxy }))
      }
      if (status !== 200) {
        response.resume()
        return reject(Error(`${target.href} answered ${status}`))
      }
      resolve(response)
    }, reject)
  })
}

async function readFeed(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response) {
    size += chunk.length
    if (size > MAX_FEED_BYTES) { response.destroy(); throw Error('plugins.json is too large') }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function download(plugin, file, get, onBytes) {
  const response = await get(plugin.url)
  const hash = createHash('sha256')
  let received = 0
  const meter = new Transform({
    transform(chunk, _encoding, done) {
      received += chunk.length
      if (received > plugin.size) return done(Error(`${plugin.name}: larger than the feed says`))
      hash.update(chunk)
      onBytes(chunk.length)
      done(null, chunk)
    },
  })
  await pipeline(response, meter, createWriteStream(file, { mode: 0o600 }))
  if (received !== plugin.size) throw Error(`${plugin.name}: ${received} bytes, the feed says ${plugin.size}`)
  if (hash.digest('hex') !== plugin.sha256) throw Error(`${plugin.name}: checksum does not match`)
}

/** npm tarballs hold one top directory, package/; the system tar (bsdtar on macOS, System32\tar.exe on Windows) unpacks it. */
export async function extractTarball(file, directory) {
  mkdirSync(directory, { recursive: true })
  await run(TAR, ['-xzf', file, '-C', directory, '--strip-components=1'], { windowsHide: true })
}

const MESSAGES = {
  offline: '暂时连不上更新服务器，稍后会再试',
  failed: '更新下载失败，稍后会再试',
}

export function createPluginUpdater({ environment = process.env, get = httpGet, extract = extractTarball, log = console } = {}) {
  const shell = VERSION.test(environment.VORA_AGENT_SHELL_VERSION ?? '') ? environment.VORA_AGENT_SHELL_VERSION : null
  const feedUrl = environment.VORA_AGENT_FEED_URL?.trim() || null
  const staging = environment.VORA_AGENT_PLUGIN_STAGING?.trim() || null
  const enabled = shell !== null && feedUrl !== null && staging !== null
  // phase: off | idle | checking | latest | downloading | ready | installer | error
  let state = { phase: enabled ? 'idle' : 'off', version: null, shell: null, required: false, entry: null, received: 0, total: 0, error: '', checkedAt: null }
  let running = null
  const set = patch => { state = { ...state, ...patch } }

  async function fetchFeed() {
    const base = feedUrl.endsWith('/') ? feedUrl : feedUrl + '/'
    let value
    try { value = await readFeed(await get(new URL('plugins.json', base))) }
    catch (error) { throw Object.assign(Error(MESSAGES.offline), { cause: error }) }
    return parseFeed(value)
  }

  async function stage(feed) {
    const incoming = join(staging, `incoming-${randomUUID()}`)
    set({ phase: 'downloading', received: 0, total: feed.plugins.reduce((sum, plugin) => sum + plugin.size, 0) })
    try {
      mkdirSync(staging, { recursive: true, mode: 0o700 })
      // A download cut short by a crash or quit leaves its incoming directory behind; one check runs at a time.
      const rmOpts = { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }
      for (const entry of readdirSync(staging)) if (entry.startsWith('incoming-')) rmSync(join(staging, entry), rmOpts)
      mkdirSync(incoming, { mode: 0o700 })
      for (const plugin of feed.plugins) {
        const short = BUNDLE.exec(plugin.name)[1]
        const tarball = join(incoming, `${short}.tgz`)
        await download(plugin, tarball, get, bytes => set({ received: state.received + bytes }))
        await extract(tarball, join(incoming, short))
        rmSync(tarball, { force: true, maxRetries: 4, retryDelay: 100 })
        const manifest = JSON.parse(readFileSync(join(incoming, short, 'package.json'), 'utf8'))
        if (manifest.name !== plugin.name || manifest.version !== feed.version) throw Error(`${plugin.name}: the tarball holds ${manifest.name}@${manifest.version}`)
      }
      writeFileSync(join(incoming, 'update.json'), JSON.stringify({ version: feed.version, plugins: feed.plugins.map(plugin => plugin.name) }) + '\n')
      // The swap at launch reads staged/ only once it is complete.
      rmSync(join(staging, 'staged'), rmOpts)
      renameSync(incoming, join(staging, 'staged'))
    } catch (error) {
      rmSync(incoming, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
      throw Object.assign(Error(MESSAGES.failed), { cause: error })
    }
  }

  async function checkOnce() {
    set({ phase: 'checking', error: '' })
    try {
      const feed = await fetchFeed()
      set({ version: feed.version, shell: feed.shell, required: feed.required, entry: feed.entry, checkedAt: new Date().toISOString() })
      if (compareVersions(feed.version, versions(environment).current) <= 0) return set({ phase: 'latest' })
      if (compareVersions(feed.shell, shell) > 0) return set({ phase: 'installer' })
      if (readStagedVersion(staging) !== feed.version) await stage(feed)
      set({ phase: 'ready' })
    } catch (error) {
      log.error('[dsh-hub] plugin update:', error.cause ?? error)
      set({ phase: 'error', error: error.message, checkedAt: new Date().toISOString() })
    }
  }

  let timers = []
  return {
    enabled,
    snapshot: () => ({ ...state }),
    /** One check at a time; a request during a check waits for that check. */
    check() {
      if (!enabled) return Promise.resolve(state)
      running ??= checkOnce().finally(() => { running = null })
      return running.then(() => ({ ...state }))
    },
    start() {
      if (!enabled) return
      const first = setTimeout(() => { void this.check() }, FIRST_CHECK_DELAY_MS)
      const periodic = setInterval(() => { void this.check() }, CHECK_INTERVAL_MS)
      first.unref?.(); periodic.unref?.()
      timers = [first, periodic]
    },
    stop() {
      for (const timer of timers) clearTimeout(timer)
      timers = []
    },
  }
}
