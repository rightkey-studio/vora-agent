// Resolves proxy environment variables for the spawned `codex app-server`
// process on Windows. Codex's HTTP calls read WinINet / models cache, whereas
// its Responses WebSocket transport only reads standard proxy env vars and
// stalls indefinitely behind a Windows system proxy when none are set.
// Loopback hosts are always kept in NO_PROXY so Codex reaches the local
// PartnerMcpBridge directly.

import { execFileSync } from 'node:child_process'

const INTERNET_SETTINGS_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
const REG_TIMEOUT_MS = 2_000
const LOOPBACK_HOSTS = Object.freeze(['127.0.0.1', 'localhost', '::1'])

function envKey(env, target) {
  const lower = target.toLowerCase()
  return Object.keys(env).find(key => key.toLowerCase() === lower) ?? null
}

function envValue(env, target) {
  const key = envKey(env, target)
  const value = key ? env[key] : undefined
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function normalizeProxyUrl(raw, fallbackScheme = 'http') {
  const value = String(raw ?? '').trim()
  if (!value) return null
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `${fallbackScheme}://${value}`
}

/**
 * Parses the Windows Registry `ProxyServer` value into protocol-scoped URLs.
 * Supports both bare `host:port` (shared across HTTP/HTTPS) and semicolon-
 * separated `http=...;https=...;socks=...` maps.
 * @param {string | null | undefined} raw
 * @returns {{ http: string | null, https: string | null, all: string | null }}
 */
export function parseWindowsProxyServer(raw) {
  const value = String(raw ?? '').trim()
  if (!value) return { http: null, https: null, all: null }
  if (!value.includes('=')) {
    const url = normalizeProxyUrl(value)
    if (!url) return { http: null, https: null, all: null }
    if (/^socks/i.test(url)) return { http: null, https: null, all: url }
    return { http: url, https: url, all: null }
  }
  const entries = new Map()
  for (const part of value.split(';')) {
    const at = part.indexOf('=')
    if (at <= 0) continue
    entries.set(part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim())
  }
  const http = normalizeProxyUrl(entries.get('http'))
  const https = normalizeProxyUrl(entries.get('https')) ?? http
  const all = normalizeProxyUrl(entries.get('socks'), 'socks5')
  return { http, https, all }
}

/**
 * Parses Windows `ProxyOverride` into NO_PROXY host entries, dropping the
 * WinINet-only `<local>` sentinel that standard NO_PROXY parsers ignore.
 * @param {string | null | undefined} raw
 * @returns {string[]}
 */
export function parseWindowsProxyOverride(raw) {
  return String(raw ?? '')
    .split(';')
    .map(item => item.trim())
    .filter(item => item && item.toLowerCase() !== '<local>')
}

/**
 * Merges NO_PROXY lists while guaranteeing loopback entries stay bypassed so
 * Codex's local PartnerMcpBridge is never sent through an outbound proxy.
 * @param {string | null | undefined} existing
 * @param {readonly string[]} [extra]
 * @returns {string}
 */
export function mergeNoProxy(existing, extra = []) {
  const seen = new Set()
  const result = []
  const add = item => {
    const trimmed = String(item ?? '').trim()
    if (!trimmed) return
    const key = trimmed.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    result.push(trimmed)
  }
  for (const item of String(existing ?? '').split(',')) add(item)
  for (const item of extra) add(item)
  for (const host of LOOPBACK_HOSTS) add(host)
  return result.join(',')
}

/**
 * Reads the active Windows user system proxy from WinINet registry settings.
 * Returns null when disabled, unconfigured, or unreadable.
 * @param {{ query?: () => string }} [options]
 * @returns {{ http: string | null, https: string | null, all: string | null, bypass: string[] } | null}
 */
export function readWindowsSystemProxy({ query } = {}) {
  try {
    const stdout = query
      ? query()
      : execFileSync('reg', ['query', INTERNET_SETTINGS_KEY], { encoding: 'utf8', windowsHide: true, timeout: REG_TIMEOUT_MS })
    const enabled = /^\s*ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/im.exec(stdout)
    if (!enabled || Number.parseInt(enabled[1], 16) === 0) return null
    const server = /^\s*ProxyServer\s+REG_SZ\s+(.+)$/im.exec(stdout)?.[1]
    const override = /^\s*ProxyOverride\s+REG_SZ\s+(.+)$/im.exec(stdout)?.[1] ?? ''
    const parsed = parseWindowsProxyServer(server)
    if (!parsed.http && !parsed.https && !parsed.all) return null
    return { ...parsed, bypass: parseWindowsProxyOverride(override) }
  } catch {
    return null
  }
}

/**
 * Returns the environment for a spawned `codex app-server` child. Preserves
 * explicit proxy env vars when present; on Windows without them, forwards the
 * active system proxy. Whenever any proxy is active, ensures loopback hosts
 * stay in NO_PROXY for the local PartnerMcpBridge.
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{ platform?: NodeJS.Platform, readSystemProxy?: () => ReturnType<typeof readWindowsSystemProxy> }} [options]
 * @returns {NodeJS.ProcessEnv}
 */
export function resolveCodexProxyEnv(env = process.env, { platform = process.platform, readSystemProxy = readWindowsSystemProxy } = {}) {
  const hasExplicit = Boolean(envValue(env, 'HTTP_PROXY') || envValue(env, 'HTTPS_PROXY') || envValue(env, 'ALL_PROXY'))
  const noProxyKey = envKey(env, 'NO_PROXY') ?? 'NO_PROXY'
  const existingNoProxy = envValue(env, 'NO_PROXY')
  if (hasExplicit) {
    const merged = mergeNoProxy(existingNoProxy)
    return merged === existingNoProxy ? env : { ...env, [noProxyKey]: merged }
  }
  if (platform !== 'win32') return env
  const system = readSystemProxy()
  if (!system) return env
  return {
    ...env,
    ...(system.http ? { HTTP_PROXY: system.http } : {}),
    ...(system.https ? { HTTPS_PROXY: system.https } : {}),
    ...(!system.http && !system.https && system.all ? { ALL_PROXY: system.all } : {}),
    [noProxyKey]: mergeNoProxy(existingNoProxy, system.bypass),
  }
}
