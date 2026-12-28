/**
 * The model that recognizes speech on this computer: fetched once when the user asks for it, and kept among the user's
 * data, where an update of the app leaves it alone. A file bears its name only after its content was checked.
 */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, statSync } from 'node:fs'
import { mkdir, open, rm, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { httpGet } from '../../../packages/app-win-aigc/uv.js'
import { renameWithRetry } from '../../desktop/rename.mjs'

const FOLDER = 'sense-voice-small-int8-2024-07-17'
const FILES = [
  { name: 'model.int8.onnx', size: 239_233_841, sha256: 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51' },
  { name: 'tokens.txt', size: 315_894, sha256: 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc' },
]
// The same files at two places, each at a fixed version. ModelScope is quick within China; Hugging Face is where the author keeps them.
const SOURCES = [
  'https://www.modelscope.cn/models/pengzhendong/sherpa-onnx-sense-voice-zh-en-ja-ko-yue/resolve/73eca47697f980daa3d16112404174b6b950b514/',
  'https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/',
]
// Left over on the disk, so that filling it to the last byte is not the model's doing.
const SPARE = 50 * 1024 * 1024
const TELL_MS = 200, SILENT_MS = 20_000, AGAIN_MS = 500

const trouble = (reason, detail) => Object.assign(new Error(`speech model: ${reason}: ${detail}`), { reason })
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
 * @param {(view: object) => void} options.emit Hears every change of `view()`.
 * @returns {object} `view()` is what a page shows: `phase` is `missing`, `downloading`, `checking` or `ready`; `loaded` and `total` are bytes;
 *   `reason` says why the last download ended (`offline`, `unavailable`, `corrupt`, `disk` with `short` bytes, `unwritable`).
 */
export function createModel({ home, emit, files = FILES, sources = SOURCES, get = httpGet, freeBytes = async path => { const { bavail, bsize } = await statfs(path); return bavail * bsize } }) {
  const directory = join(home, 'speech', FOLDER)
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
        console.warn(error.reason ? error.message : `speech model: ${source}: ${error.code ?? error.message}`)
        if (!WEIGHT.includes(reasonOf(error))) throw error
        if (!worst || WEIGHT.indexOf(reasonOf(error)) > WEIGHT.indexOf(reasonOf(worst))) worst = error
        phase = 'downloading'
      }
    }
    throw worst
  }

  async function run(signal) {
    try { await fetchAll(signal) } catch (error) {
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
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    tell()
    return view()
  }

  return {
    directory, view, ready,
    /** Starts or goes on with the download; it runs beside whatever asked for it. */
    download() {
      if (running || ready()) return view()
      stop = new AbortController()
      phase = 'downloading'
      ended = {}
      running = run(stop.signal).then(() => { running = null; tell() })
      tell()
      return view()
    },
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
