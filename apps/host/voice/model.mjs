/**
 * A model that works on this computer: fetched once when the user asks for it, and kept among the user's data, where an
 * update of the app leaves it alone. A file bears its name only after its content was checked. What was asked for is
 * noted on the disk until it is there, so a download goes on when the app is opened again.
 */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, open, rm, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { httpGet } from '../../../packages/app-win-aigc/uv.js'
import { renameWithRetry } from '../../desktop/rename.mjs'
import { createLine } from './line.mjs'

// Left over on the disk, so that filling it to the last byte is not the model's doing.
const SPARE = 50 * 1024 * 1024
const TELL_MS = 200, SILENT_MS = 20_000, AGAIN_MS = 500, OFFLINE_MS = 10_000

const trouble = (reason, detail) => Object.assign(new Error(`speech model: ${reason}: ${detail}`), { reason })
const bytesFree = async path => { const { bavail, bsize } = await statfs(path); return bavail * bsize }
/** @param {string} path A directory. @returns {Promise<number>} How many bytes models may take there. */
export const roomFor = async path => Math.max(0, await bytesFree(path) - SPARE)
const sizeOf = path => statSync(path, { throwIfNoEntry: false })?.size ?? 0
// The least passing trouble is the one worth telling when every source had some.
const WEIGHT = ['offline', 'unavailable', 'corrupt']

function reasonOf(error) {
  if (error.reason) return error.reason
  if (error.code === 'ENOSPC' || error.code === 'EDQUOT') return 'disk'
  if (['EACCES', 'EPERM', 'EROFS', 'EIO', 'ENOTDIR'].includes(error.code)) return 'unwritable'
  return / answered \d+$/u.test(error.message) ? 'unavailable' : 'offline'
}

async function sha256(path, signal) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(path, { signal })) hash.update(bytes)
  return hash.digest('hex')
}

/**
 * @param {object} options
 * @param {string} options.home Where the Host keeps the user's data.
 * @param {{ folder: string, files: { name: string, size: number, sha256: string }[], sources: string[] }} options.source What it consists of and where
 *   that is found: every source holds the same files at a fixed version, and is asked in turn. `folder` names this version among the user's data.
 * @param {(view: object) => void} options.emit Hears every change of `view()`.
 * @param {ReturnType<typeof createLine>} [options.line] Shared by the models that are downloaded one after the other, by `rank`.
 * @param {number} [options.offlineMs] How long it waits for the network before it tries again.
 * @returns {object} `view()` is what a page shows: `phase` is `missing`, `queued`, `downloading`, `waiting` for the network, `checking` or `ready`;
 *   `loaded` and `total` are bytes; `reason` says why the last download ended (`unavailable`, `corrupt`, `disk` with `short` bytes, `unwritable`).
 */
export function createModel({ home, source: { folder, files, sources }, emit, line = createLine(), rank = 0, offlineMs = OFFLINE_MS, get = httpGet, freeBytes = bytesFree }) {
  const directory = join(home, 'speech', folder), wanted = directory + '.wanted'
  const total = files.reduce((sum, { size }) => sum + size, 0)
  const kept = file => join(directory, file.name), part = file => kept(file) + '.part'
  const installed = file => sizeOf(kept(file)) === file.size
  const ready = () => files.every(installed)
  let running = null, stop = null, phase = 'missing', ended = {}, last = 0

  const loaded = () => files.reduce((sum, file) => sum + (installed(file) ? file.size : Math.min(file.size, sizeOf(part(file)))), 0)
  const view = () => running ? { phase, loaded: loaded(), total } : ready() ? { phase: 'ready', loaded: total, total } : { phase: 'missing', loaded: loaded(), total, ...ended }
  function tell(always = true) {
    if (!always && Date.now() - last < TELL_MS) return
    last = Date.now()
    emit(view())
  }

  async function room() {
    const short = total - loaded() + SPARE - await freeBytes(directory)
    if (short > 0) throw Object.assign(trouble('disk', `${short} bytes short`), { short })
  }

  async function append(file, source, signal) {
    const from = sizeOf(part(file))
    const response = await get(source + file.name, { offset: from, timeout: SILENT_MS })
    phase = 'downloading'
    const onward = response.statusCode === 206
    if (onward && !response.headers['content-range']?.startsWith(`bytes ${from}-`)) {
      response.destroy()
      throw trouble('unavailable', `${source} sent another part than the one asked for`)
    }
    let size = onward ? from : 0
    await pipeline(response, new Transform({ transform(bytes, _, done) {
      size += bytes.length
      if (size > file.size) return done(trouble('corrupt', `${file.name} is longer than it should be`))
      tell(false)
      done(null, bytes)
    } }), createWriteStream(part(file), { flags: onward ? 'a' : 'w', mode: 0o600 }), { signal })
    if (size < file.size) throw trouble('offline', `${file.name} broke off at ${size}`)
  }

  async function take(file, source, signal) {
    while (sizeOf(part(file)) !== file.size) {
      const before = sizeOf(part(file))
      try { await append(file, source, signal) } catch (error) {
        signal.throwIfAborted()
        if (reasonOf(error) === 'corrupt') await rm(part(file), { force: true })
        // A line that breaks off gets another try as long as it brings something.
        if (reasonOf(error) !== 'offline' || sizeOf(part(file)) <= before) throw error
        await delay(AGAIN_MS, null, { signal })
      }
    }
    phase = 'checking'
    tell()
    const written = await open(part(file), 'r+')
    try { await written.sync() } finally { await written.close() }
    if (await sha256(part(file), signal) !== file.sha256) {
      await rm(part(file), { force: true })
      throw trouble('corrupt', `${source}${file.name} is not the file it should be`)
    }
    signal.throwIfAborted()
    renameWithRetry(part(file), kept(file))
    phase = 'downloading'
  }

  // The same trouble comes again as long as the network is away.
  let warned = ''
  function warn(message) {
    if (message === warned) return
    warned = message
    console.warn(message)
  }

  async function fetchAll(signal) {
    await mkdir(directory, { recursive: true, mode: 0o700 })
    await room()
    let worst
    for (const source of sources) {
      try {
        for (const file of files) if (!installed(file)) await take(file, source, signal)
        return
      } catch (error) {
        signal.throwIfAborted()
        warn(error.reason ? error.message : `speech model: ${source}: ${error.code ?? error.message}`)
        if (!WEIGHT.includes(reasonOf(error))) throw error
        if (!worst || WEIGHT.indexOf(reasonOf(error)) > WEIGHT.indexOf(reasonOf(worst))) worst = error
      }
    }
    throw worst
  }

  /** A network that is away comes back without the user's doing; any other trouble ends the download. */
  async function persist(signal) {
    for (;;) {
      try { return await fetchAll(signal) } catch (error) {
        signal.throwIfAborted()
        if (reasonOf(error) !== 'offline') throw error
      }
      phase = 'waiting'
      tell()
      await delay(offlineMs, null, { signal })
    }
  }

  /** Waits for its turn, again whenever another goes before it. */
  async function inTurn(signal, first) {
    const place = line(rank, first), ended = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    try {
      for (;;) {
        phase = place.first ? 'downloading' : 'queued'
        if (running) tell()
        const lost = await Promise.race([place.turn(), ended])
        if (phase === 'queued') {
          phase = 'downloading'
          tell()
        }
        try { return await persist(AbortSignal.any([signal, lost])) } catch (error) {
          if (signal.aborted || !lost.aborted) throw error
        }
      }
    } finally { place.leave() }
  }

  async function run(signal, first) {
    try {
      await inTurn(signal, first)
      rmSync(wanted, { force: true })
    } catch (error) {
      if (signal.aborted) return
      const reason = reasonOf(error)
      ended = { reason, ...(reason === 'disk' && { short: error.short ?? Math.max(1, total - loaded() + SPARE - await freeBytes(directory).catch(() => 0)) }) }
    }
  }
  async function halt() {
    stop?.abort()
    await running
  }
  async function clear() {
    await halt()
    ended = {}
    await rm(wanted, { force: true })
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    tell()
    return view()
  }

  function download({ first = false } = {}) {
    if (running || ready()) return view()
    try {
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      writeFileSync(wanted, '', { mode: 0o600 })
    } catch { /* A disk that cannot be written to is told by the download itself. */ }
    stop = new AbortController()
    ended = {}
    warned = ''
    running = run(stop.signal, first).then(() => { running = null; tell() })
    tell()
    return view()
  }

  return {
    directory, view, ready,
    /** Starts or goes on with the download; it runs beside whatever asked for it. `first` puts it before the others, for a user who waits for it. */
    download,
    /** Goes on with what was asked for before the app was closed. */
    resume() { if (existsSync(wanted)) download() },
    /** Ends a download under way and drops what it brought, or removes the model. */
    remove: clear,
    /** Drops files that are not what they were when they were checked. @returns {Promise<boolean>} Whether all are sound. */
    async check() {
      let sound = true
      for (const file of files) if (!installed(file) || await sha256(kept(file)) !== file.sha256) { sound = false; await rm(kept(file), { force: true }) }
      if (!sound) { ended = { reason: 'corrupt' }; tell() }
      return sound
    },
    /** Ends a download under way; what it brought stays for the next time. */
    close: halt,
  }
}
