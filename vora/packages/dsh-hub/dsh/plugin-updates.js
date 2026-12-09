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
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { compareVersions } from './changelog.js'
import { versions } from './updates.js'

const VERSION = /^\d+\.\d+\.\d+$/
const BUNDLE = /^@dsh-plugins\/([a-z0-9][a-z0-9-]*)$/
const SHA256 = /^[0-9a-f]{64}$/
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const FIRST_CHECK_DELAY_MS = 15 * 1000
const run = promisify(execFile)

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
  return { version, shell, required, plugins: plugins.map(({ name, url, sha256, size }) => ({ name, url, sha256, size })) }
}

function readStagedVersion(staging) {
  try {
    const { version } = JSON.parse(readFileSync(join(staging, 'staged', 'update.json'), 'utf8'))
    return VERSION.test(version ?? '') ? version : null
  } catch { return null }
}

async function download(plugin, file, fetchImpl, onBytes) {
  const response = await fetchImpl(plugin.url)
  if (!response.ok || response.body === null) throw Error(`${plugin.name}: download answered ${response.status}`)
  const hash = createHash('sha256')
  const handle = await open(file, 'w', 0o600)
  let received = 0
  try {
    for await (const chunk of response.body) {
      received += chunk.length
      if (received > plugin.size) throw Error(`${plugin.name}: larger than the feed says`)
      hash.update(chunk)
      await handle.write(chunk)
      onBytes(chunk.length)
    }
  } finally {
    await handle.close()
  }
  if (received !== plugin.size) throw Error(`${plugin.name}: ${received} bytes, the feed says ${plugin.size}`)
  if (hash.digest('hex') !== plugin.sha256) throw Error(`${plugin.name}: checksum does not match`)
}

/** npm tarballs hold one top directory, package/; the system tar (bsdtar on macOS, tar.exe on Windows) unpacks it. */
export async function extractTarball(file, directory) {
  mkdirSync(directory, { recursive: true })
  await run('tar', ['-xzf', file, '-C', directory, '--strip-components=1'])
}

const MESSAGES = {
  offline: '暂时连不上更新服务器，稍后会再试',
  failed: '更新下载失败，稍后会再试',
}

export function createPluginUpdater({ environment = process.env, fetchImpl = fetch, extract = extractTarball, log = console } = {}) {
  const shell = VERSION.test(environment.VORA_AGENT_SHELL_VERSION ?? '') ? environment.VORA_AGENT_SHELL_VERSION : null
  const feedUrl = environment.VORA_AGENT_FEED_URL?.trim() || null
  const staging = environment.VORA_AGENT_PLUGIN_STAGING?.trim() || null
  const enabled = shell !== null && feedUrl !== null && staging !== null
  // phase: off | idle | checking | latest | downloading | ready | installer | error
  let state = { phase: enabled ? 'idle' : 'off', version: null, shell: null, required: false, received: 0, total: 0, error: '', checkedAt: null }
  let running = null
  const set = patch => { state = { ...state, ...patch } }

  async function fetchFeed() {
    const base = feedUrl.endsWith('/') ? feedUrl : feedUrl + '/'
    let response
    try { response = await fetchImpl(new URL('plugins.json', base), { cache: 'no-store' }) }
    catch (error) { throw Object.assign(Error(MESSAGES.offline), { cause: error }) }
    if (!response.ok) throw Object.assign(Error(MESSAGES.offline), { cause: Error(`plugins.json answered ${response.status}`) })
    return parseFeed(await response.json())
  }

  async function stage(feed) {
    const incoming = join(staging, `incoming-${randomUUID()}`)
    set({ phase: 'downloading', received: 0, total: feed.plugins.reduce((sum, plugin) => sum + plugin.size, 0) })
    try {
      mkdirSync(incoming, { recursive: true, mode: 0o700 })
      for (const plugin of feed.plugins) {
        const short = BUNDLE.exec(plugin.name)[1]
        const tarball = join(incoming, `${short}.tgz`)
        await download(plugin, tarball, fetchImpl, bytes => set({ received: state.received + bytes }))
        await extract(tarball, join(incoming, short))
        rmSync(tarball, { force: true })
        const manifest = JSON.parse(readFileSync(join(incoming, short, 'package.json'), 'utf8'))
        if (manifest.name !== plugin.name || manifest.version !== feed.version) throw Error(`${plugin.name}: the tarball holds ${manifest.name}@${manifest.version}`)
      }
      writeFileSync(join(incoming, 'update.json'), JSON.stringify({ version: feed.version, plugins: feed.plugins.map(plugin => plugin.name) }) + '\n')
      // The swap at launch reads staged/ only once it is complete.
      rmSync(join(staging, 'staged'), { recursive: true, force: true })
      renameSync(incoming, join(staging, 'staged'))
    } catch (error) {
      rmSync(incoming, { recursive: true, force: true })
      throw Object.assign(Error(MESSAGES.failed), { cause: error })
    }
  }

  async function checkOnce() {
    set({ phase: 'checking', error: '' })
    try {
      const feed = await fetchFeed()
      set({ version: feed.version, shell: feed.shell, required: feed.required, checkedAt: new Date().toISOString() })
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
