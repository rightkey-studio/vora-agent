/** Files of the user's cloud kept on this computer, one by one or as an archive. A file is only in its place once it is whole. */
import { randomBytes } from 'node:crypto'
import { open, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { failure } from '../../host/state.mjs'
import { createZip } from './zip.mjs'

const STILL_MS = 60_000
const RETRIES_MS = [500, 2000]
const TOLD_MS = 200
// So many files in a row that the network did not bring: the others would only fail one after another.
const HOPELESS = 3
const extensions = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
  'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/flac': '.flac' }
const PASSING = new Set(['offline', 'vora-unavailable'])
const typeOf = headers => (headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()

/** @returns {string} A name every system takes, without its extension when it already ends in it. */
export function safeName(name, extension = '') {
  // eslint-disable-next-line no-control-regex -- Control characters are what is taken out.
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/gu, ' ').replace(/\s+/gu, ' ').trim().replace(/^\.+/u, '')
  const same = extension && [extension, extension === '.jpg' && '.jpeg'].find(end => end && clean.toLowerCase().endsWith(end))
  const base = [...(same ? clean.slice(0, -same.length) : clean)].slice(0, 80).join('').replace(/[. ]+$/u, '')
  // Windows keeps these names for devices.
  return !base || /^(?:con|prn|aux|nul|com\d|lpt\d)$/iu.test(base) ? 'vora' + (base && '-' + base) : base
}

const written = error => failure({ ENOSPC: 'disk-full', EDQUOT: 'disk-full' }[error?.code] ?? 'write-failed')
async function onDisk(work) {
  try { return await work() } catch (error) { throw /^[a-z]/u.test(error?.code ?? '') ? error : written(error) }
}

/**
 * @param {object} options
 * @param {{ openMedia(path: string, options: object): Promise<{ status: number, headers?: object, body?: ReadableStream<Uint8Array> }> }} options.pictures Reads a file of the account (pictures.mjs).
 * @param {(name: string) => Promise<string | null>} options.choosePath Asks where a file goes; null when the user changed their mind.
 * @param {(event: object) => void} options.emit Tells the page how far a download is.
 * @returns {{ actions: object }}
 */
export function createDownloads({ pictures, choosePath, emit, still = STILL_MS, retries = RETRIES_MS }) {
  /** Reads a whole file. A connection that breaks is taken up again where it broke. */
  async function read(path, signal, take, told = () => {}) {
    let at = 0
    let total = null
    for (let attempt = 0; ; attempt++) {
      const stop = new AbortController()
      const both = AbortSignal.any([signal, stop.signal])
      let watch = setTimeout(() => stop.abort(), still)
      try {
        const { status, headers = {}, body } = await pictures.openMedia(path, { signal: both, ...(at && { range: `bytes=${at}-` }) })
        if (status === 404) throw failure('not-found')
        // Storage that does not go on from there sends the file from its start.
        if (status !== 206 && status !== 200 || at && status !== 206) { await body?.cancel(); throw failure('vora-unavailable') }
        const length = Number(headers['content-length'])
        if (total === null && Number.isSafeInteger(length) && length >= 0 && headers['content-length'] !== undefined) total = length
        const reader = body.getReader()
        try {
          for (;;) {
            let piece
            try { piece = await reader.read() } catch { throw failure('offline') }
            if (piece.done) break
            clearTimeout(watch)
            await take(piece.value)
            at += piece.value.byteLength
            told(at, total)
            attempt = 0
            watch = setTimeout(() => stop.abort(), still)
          }
        } finally { void reader.cancel().catch(() => { /* It had already ended. */ }) }
        if (total !== null && at !== total) throw failure('offline')
        return
      } catch (error) {
        if (signal.aborted) throw failure('cancelled')
        if (total !== null && at === total) return
        const why = stop.signal.aborted ? failure('offline') : error
        if (!PASSING.has(why.code) || attempt >= retries.length) throw why
        await sleep(retries[attempt], undefined, { signal }).catch(() => { throw failure('cancelled') })
      } finally { clearTimeout(watch) }
    }
  }

  async function typed(path, signal) {
    const { status, headers = {}, body } = await pictures.openMedia(path, { range: 'bytes=0-0', signal })
    await body?.cancel()
    if (status === 404) throw failure('not-found')
    if (status !== 206 && status !== 200) throw failure('vora-unavailable')
    return extensions[typeOf(headers)] ?? ''
  }

  /** Writes beside the chosen place and moves there at the end, so a download that fails leaves what was there. */
  async function keep(target, fill) {
    const part = join(dirname(target), '.' + basename(target).slice(0, 60) + '.' + randomBytes(4).toString('hex') + '.part')
    const file = await onDisk(() => open(part, 'wx'))
    let done = false
    try {
      try { await fill(file) } finally { await onDisk(() => file.close()) }
      await onDisk(() => rename(part, target))
      done = true
    } finally { if (!done) await rm(part, { force: true }).catch(() => { /* EPERM: something else holds it; the failure is told already. */ }) }
  }

  function teller(transferId) {
    let last = 0
    return (done, total, always = false) => {
      const now = Date.now()
      if (!always && now - last < TOLD_MS) return
      last = now
      emit({ type: 'canvas.transfer', transferId, done, total })
    }
  }

  const actions = {
    /** One file. `saved` is null when the user put the question away. */
    async 'files/save'({ transferId, path, name }, signal) {
      const extension = await typed(path, signal)
      const target = await choosePath(safeName(name, extension) + extension)
      if (signal.aborted) throw failure('cancelled')
      if (!target) return { saved: null }
      const tell = teller(transferId)
      tell(0, null, true)
      await keep(target, async file => { await read(path, signal, bytes => onDisk(async () => { await file.write(bytes) }), tell) })
      return { saved: basename(target) }
    },
    /** Several files as one archive, numbered in the order given. What cannot be read is left out and counted. */
    async 'files/pack'({ transferId, files, name }, signal) {
      const target = await choosePath(safeName(name, '.zip') + '.zip')
      if (signal.aborted) throw failure('cancelled')
      if (!target) return { saved: null, packed: 0, failed: 0 }
      const tell = teller(transferId)
      tell(0, files.length, true)
      const digits = Math.max(2, String(files.length).length)
      let packed = 0
      let lost = 0
      await keep(target, async file => {
        const zip = createZip(file)
        let why = null
        for (const [index, item] of files.entries()) {
          try {
            const extension = await typed(item.path, signal)
            await zip.add(String(index + 1).padStart(digits, '0') + '-' + safeName(item.name, extension) + extension, write => read(item.path, signal, bytes => onDisk(() => write(bytes))))
            packed++
            lost = 0
          } catch (error) {
            if (signal.aborted) throw failure('cancelled')
            if (!PASSING.has(error.code) && error.code !== 'not-found') throw error
            why = error
            lost = PASSING.has(error.code) ? lost + 1 : 0
            if (lost === HOPELESS) throw error
          }
          tell(index + 1, files.length, true)
        }
        if (!packed) throw why
        await onDisk(() => zip.end())
      })
      return { saved: basename(target), packed, failed: files.length - packed }
    },
  }
  return { actions }
}
