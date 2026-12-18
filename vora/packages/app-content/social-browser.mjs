import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, renameSync, rmdirSync } from 'node:fs'
import { lstat, readFile, readdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, isAbsolute } from 'node:path'
import { promisify } from 'node:util'
import { resolveNativeRoot } from './paths.mjs'
import { SocialError } from './social-platforms.mjs'
import { PLATFORM_CATALOG } from './social-catalog.mjs'

// The connection window is a native system WebView (WKWebView on macOS) that the app ships and verifies,
// so no separate browser has to be installed. This module launches one per platform and gives the library
// the small part of a browser context it uses: one page that navigates, reports its URL and runs a function.
export const WIRE_PROTOCOL = 'dsh-social-browser/1'
export const BINARY = 'DSHContentBrowser'
export const SOURCE = join(resolveNativeRoot(), 'SocialBrowser.swift')
export const BUNDLES = join(resolveNativeRoot(), 'binaries')
export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const execute = promisify(execFile)
const USER_AGENT_SUFFIX = 'Version/26.4 Safari/605.1.15'
const TITLES = { douyin: '抖音 · 内容运营', xiaohongshu: '小红书 · 内容运营' }
const unavailable = () => new SocialError('browser-unavailable', '无法打开内容运营连接窗口，请重新安装 Vora Agent 后重试')

export const WEBKIT_ROOT = join(homedir(), 'Library', 'WebKit')

function namedIdentifier(namespace, platform) {
  const hex = hash(namespace + ':' + platform).slice(0, 32)
  return [hex.slice(0, 8), hex.slice(8, 12), '5' + hex.slice(13, 16), ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17, 20), hex.slice(20, 32)].join('-').toUpperCase()
}

// A stable store per platform: the system keeps it under ~/Library/WebKit/<binary>/WebsiteDataStore/<id>.
// Namespace 'dsh-content' and binary 'DSHContentBrowser' MUST NOT change so existing macOS logins survive upgrade/rollback.
export const storeIdentifier = platform => namedIdentifier('dsh-content', platform)
export const storeDirectory = (store, binary = BINARY, webkit = WEBKIT_ROOT) => join(webkit, binary, 'WebsiteDataStore', store.toLowerCase())

// Under its former name 灵感来源 the plugin shipped the window as DSHInspirationBrowser with stores named after
// dsh-inspiration. A store keeps its cookies when its directory moves to another program and identifier, so each
// login moves over instead of asking for a new scan. A store already in use under the new name is left as it is.
export function adoptPreviousStores({ webkit }) {
  const previousRoot = join(webkit, 'DSHInspirationBrowser')
  if (!existsSync(previousRoot)) return
  for (const platform of Object.keys(PLATFORM_CATALOG)) {
    const previous = storeDirectory(namedIdentifier('dsh-inspiration', platform), 'DSHInspirationBrowser', webkit)
    const target = storeDirectory(storeIdentifier(platform), BINARY, webkit)
    if (!existsSync(previous) || existsSync(target)) continue
    mkdirSync(dirname(target), { recursive: true })
    renameSync(previous, target)
  }
  for (const directory of [join(previousRoot, 'WebsiteDataStore'), previousRoot]) {
    try { rmdirSync(directory) } catch (error) { if (!['ENOENT', 'ENOTEMPTY'].includes(error.code)) throw error }
  }
}

export async function verifyBrowserBundle(directory, { arch = process.arch, source = join(directory, '..', '..', 'SocialBrowser.swift') } = {}) {
  const file = join(directory, BINARY), manifestFile = join(directory, 'manifest.json')
  for (const path of [file, manifestFile]) {
    const stat = await lstat(path).catch(() => null)
    if (!stat?.isFile()) throw Error('内容运营连接窗口缺失或文件类型无效')
  }
  if (!((await lstat(file)).mode & 0o111)) throw Error('内容运营连接窗口缺少执行权限')
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'))
  if (manifest.protocol !== WIRE_PROTOCOL) throw Error('内容运营连接窗口协议不匹配')
  if (manifest.arch !== arch) throw Error('内容运营连接窗口架构不匹配：' + manifest.arch)
  if (hash(await readFile(source)) !== manifest.sourceHash) throw Error('内容运营连接窗口源码已更新')
  if (hash(await readFile(file)) !== manifest.binaryHash) throw Error('内容运营连接窗口二进制校验失败')
  if (process.platform === 'darwin') {
    const signature = await execute('/usr/bin/codesign', ['--display', '--verbose=4', file]).then(({ stdout, stderr }) => stdout + stderr, () => '')
    if (!/flags=.*runtime/.test(signature)) throw Error('内容运营连接窗口签名校验失败')
  }
  return file
}

/** Verify the packaged source and manifest alongside the three unpacked Windows executables. */
export async function verifyWindowsBrowser(directory = join(resolveNativeRoot(), 'binaries', 'win32-x64')) {
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  const source = await readFile(join(directory, '../../SocialBrowser.cs'))
  if (manifest.protocol !== WIRE_PROTOCOL || manifest.arch !== 'x64' || manifest.sourceHash !== hash(source)) throw Error('内容运营连接窗口版本不匹配')
  for (const name of ['DSHContentBrowser.exe', 'Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll']) {
    const path = join(directory, name)
    if (!(await lstat(path)).isFile() || hash(await readFile(path)) !== manifest.files[name]) throw Error('内容运营连接窗口校验失败：' + name)
  }
  return join(directory, 'DSHContentBrowser.exe')
}

async function binary(nativeDir) {
  const bundles = join(resolveNativeRoot(nativeDir), 'binaries')
  if (process.platform === 'win32' && process.arch === 'x64') {
    try { return await verifyWindowsBrowser(join(bundles, 'win32-x64')) } catch { throw unavailable() }
  }
  if (process.platform !== 'darwin' || !['arm64', 'x64'].includes(process.arch)) throw new SocialError('browser-unavailable', '当前系统暂不支持内容运营连接窗口')
  try { return await verifyBrowserBundle(join(bundles, 'darwin-' + process.arch)) } catch { throw unavailable() }
}

// One running connection window and the line protocol to it.
class Connection extends EventEmitter {
  constructor(child) {
    super()
    this.child = child; this.next = 1; this.pending = new Map(); this.closed = false; this.buffer = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', text => {
      this.buffer += text
      if (this.buffer.length > 16 * 1024 * 1024) { child.kill(); return }
      let index
      while ((index = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, index); this.buffer = this.buffer.slice(index + 1)
        let message
        try { message = JSON.parse(line) } catch { continue }
        if (message.protocol !== WIRE_PROTOCOL) continue
        if (message.id !== undefined && message.id !== null && this.pending.has(message.id)) {
          const { resolve, reject } = this.pending.get(message.id); this.pending.delete(message.id)
          message.ok ? resolve(message.value) : reject(new Error(message.error || 'connection window error'))
        } else this.emit(message.type, message)
      }
    })
    child.stdin.on('error', () => {})
    child.once('exit', () => {
      this.closed = true
      for (const { reject } of this.pending.values()) reject(new Error('connection window closed'))
      this.pending.clear()
      this.emit('exit')
    })
  }
  send(op, fields = {}, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error('connection window closed'))
    const id = this.next++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('connection window timeout')) }, timeout)
      this.pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value) }, reject: error => { clearTimeout(timer); reject(error) } })
      this.child.stdin.write(JSON.stringify({ id, op, ...fields }) + '\n')
    })
  }
}

async function start(nativeDir) {
  const file = await binary(nativeDir)
  const child = spawn(file, [], { stdio: ['pipe', 'pipe', 'ignore'] })
  const connection = new Connection(child)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(unavailable()) }, 10000)
    connection.once('hello', () => { clearTimeout(timer); resolve() })
    child.once('error', () => { clearTimeout(timer); reject(unavailable()) })
    connection.once('exit', () => { clearTimeout(timer); reject(unavailable()) })
  })
  return connection
}

class Page {
  constructor(connection) {
    this.connection = connection; this.current = 'about:blank'
    connection.on('url', message => { if (message.url) this.current = message.url })
  }
  url() { return this.current }
  isClosed() { return this.connection.closed }
  async goto(url, { timeout = 30000 } = {}) { this.current = await this.connection.send('goto', { url }, timeout) || this.current }
  async evaluate(fn, argument) {
    const text = await this.connection.send('evaluate', { source: String(fn), argument: JSON.stringify(argument ?? null) }, 60000)
    return JSON.parse(text)
  }
  // True when the window ends up where it was asked to be: on a screen when shown, off every screen when hidden.
  async setVisible(visible) { const { onScreen } = await this.connection.send('visible', { visible }); return onScreen === visible }
  async bringToFront() { await this.setVisible(true) }
}

// The Chrome profiles of the previous connector stored cookies under Playwright's mock keychain. Their
// login moves into the WebKit store once, so nobody has to scan again; the Chrome files are then removed.
const LEGACY_KEY = () => pbkdf2Sync('mock_password', 'saltysalt', 1003, 16, 'sha1')
const CHROME_EPOCH_SECONDS = 11644473600

export async function legacyCookies(profile, domain) {
  const database = join(profile, 'Default', 'Cookies')
  if (!(await lstat(database).catch(() => null))?.isFile()) return null
  const query = async sql => (await execute('/usr/bin/sqlite3', ['-readonly', '-separator', '\u001f', 'file:' + database + '?immutable=1', sql], { maxBuffer: 16 * 1024 * 1024 })).stdout.split('\n').filter(Boolean)
  const version = Number((await query("select value from meta where key='version'"))[0] || 0)
  const key = LEGACY_KEY(), cookies = []
  for (const row of await query(`select host_key,name,hex(encrypted_value),path,expires_utc,is_secure,is_httponly from cookies where host_key like '%${domain}'`)) {
    const [host, name, encrypted, path, expires, secure, httpOnly] = row.split('\u001f')
    const blob = Buffer.from(encrypted, 'hex')
    if (blob.subarray(0, 3).toString() !== 'v10') continue
    try {
      const decipher = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20))
      let plain = Buffer.concat([decipher.update(blob.subarray(3)), decipher.final()])
      // From database version 24 Chrome prefixes the value with a SHA-256 of the host.
      if (version >= 24) plain = plain.subarray(32)
      const micros = Number(expires)
      cookies.push({ domain: host, name, value: plain.toString('utf8'), path, secure: secure === '1', httpOnly: httpOnly === '1', expires: micros > 0 ? micros / 1e6 - CHROME_EPOCH_SECONDS : 0 })
    } catch {}
  }
  return cookies
}

const COOKIE_DOMAINS = { douyin: 'douyin.com', xiaohongshu: 'xiaohongshu.com' }
const KEEP = new Set(['dsh-auth-state.json'])

async function migrateLegacyProfile(connection, platform, profile) {
  const cookies = await legacyCookies(profile, COOKIE_DOMAINS[platform]).catch(() => null)
  if (cookies === null) return
  if (cookies.length) await connection.send('cookies', { cookies })
  for (const name of await readdir(profile)) if (!KEEP.has(name)) await rm(join(profile, name), { recursive: true, force: true })
}

/** Opens a platform's connection window and returns a context with its single page. */
export async function launchConnection({ platform, path, store = storeIdentifier(platform), nativeDir }) {
  const windows = process.platform === 'win32'
  if (windows && (!Object.hasOwn(TITLES, platform) || !isAbsolute(path) || !(await lstat(path)).isDirectory())) throw unavailable()
  const connection = await start(nativeDir)
  const context = new EventEmitter(), page = new Page(connection)
  connection.once('exit', () => context.emit('close'))
  connection.on('terminated', () => connection.child.kill())
  connection.on('hidden', () => context.emit('hidden'))
  context.pages = () => connection.closed ? [] : [page]
  context.newPage = async () => { if (connection.closed) throw unavailable(); return page }
  context.close = async () => {
    if (connection.closed) return
    connection.child.stdin.end()
    await new Promise(resolve => { const timer = setTimeout(() => { connection.child.kill('SIGKILL'); resolve() }, 3000); connection.once('exit', () => { clearTimeout(timer); resolve() }) })
  }
  try {
    if (windows) {
      const profile = join(path, 'WebView2')
      try { mkdirSync(profile) } catch (error) { if (error.code !== 'EEXIST') throw error }
      if (!(await lstat(profile)).isDirectory()) throw unavailable()
      await connection.send('open', { profile, title: TITLES[platform] })
    } else {
      await connection.send('open', { store, title: TITLES[platform], userAgentSuffix: USER_AGENT_SUFFIX })
      await migrateLegacyProfile(connection, platform, path)
    }
  } catch (error) {
    await context.close()
    if (windows && error.message === 'runtime-missing') throw new SocialError('browser-unavailable', '请安装或修复 Microsoft Edge WebView2 运行时后重试')
    throw error instanceof SocialError ? error : unavailable()
  }
  return context
}

/** Deletes a platform's WebKit store: its website data first, then its directory once the window has exited. */
export async function clearConnection(platform, store = storeIdentifier(platform), { nativeDir } = {}) {
  if (process.platform !== 'darwin') return
  const connection = await start(nativeDir)
  try { await connection.send('clear', { store }) }
  finally {
    connection.child.stdin.end()
    if (!connection.closed) await new Promise(resolve => connection.once('exit', resolve))
  }
  await rm(storeDirectory(store), { recursive: true, force: true })
}
