/** The pictures a phone gets: a small copy to stand in the conversation, the whole one in parts when it is opened. */
import { lstat, open, readFile, realpath } from 'node:fs/promises'
import { extname } from 'node:path'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { mediaTypes } from '../../../packages/runtime-adapter/media-types.mjs'

/** What phones can draw. */
const PICTURES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
// As base64 it has to fit into one message of the connection (remote-link, MAX_MESSAGE_BYTES).
const MESSAGE_BYTES = 5.5 * 1024 * 1024
// Up to this size a picture travels as it is.
const SMALL_BYTES = 200 * 1024
// A phone shows a picture at most 288 points high, at three pixels a point.
const SMALL_EDGE = 960
// A phone keeps the whole picture in memory; one above this comes as a copy that is still sharp when enlarged.
const WHOLE_BYTES = 20 * 1024 * 1024
const LARGE_EDGE = 3072
// Divides by three, so the parts join as base64.
const PART_BYTES = 3 * 128 * 1024

const encoded = bytes => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')

async function partOf(path, from, size) {
  if (!Number.isSafeInteger(from) || from < 0 || from >= size || from % 3) throw new ApiError('invalid-argument')
  const file = await open(path)
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(Math.min(PART_BYTES, size - from)), 0, null, from)
    const next = from + bytesRead
    // The file shrank under the reader.
    if (next < size && bytesRead < PART_BYTES) throw new ApiError('transfer-failed')
    return { data: encoded(buffer.subarray(0, bytesRead)), ...(next < size && { next }) }
  } finally { await file.close() }
}

/**
 * @param {{ request(operation: string, payload: object): Promise<any> }} host
 * @param {{ path: string | null, kept?: string, name?: string, stored?: boolean }} found Where the Host says the picture is.
 * @param {{ small?: boolean, from?: number }} [want] `small` asks for a copy to stand in the conversation, `from` for the part of the whole that
 *   begins there. A phone from before asks for neither and gets the whole at once.
 * @returns {Promise<{ mediaType: string, data: string, bytes?: number, small?: true, stamp?: string, next?: number }>} `bytes` is the size of the whole, `small` says that
 *   this is less than it, `next` where the next part begins and `stamp` changes with the file.
 */
export async function readPicture(host, found, { small = false, from } = {}) {
  const path = found.path && await realpath(found.kept ?? found.path).catch(() => null)
  if (!path) throw new ApiError('not-found')
  // What a group keeps lies there without its name.
  const mediaType = mediaTypes.get(extname(found.stored && !extname(path) ? found.name ?? '' : path).toLowerCase())
  const info = await lstat(path)
  if (!PICTURES.has(mediaType) || !info.isFile() || info.nlink !== 1) throw new ApiError('access-denied')
  const bytes = info.size
  const copy = async edge => {
    const { data, mediaType } = await host.request('reply-files/shrink', { path, edge })
    return { mediaType, data: encoded(data), bytes, small: true }
  }
  if (small && bytes > SMALL_BYTES) {
    try { return await copy(SMALL_EDGE) }
    catch (error) { console.warn('remote: a picture was not made smaller:', error.code ?? error.message) }
  }
  if (from !== undefined) {
    if (bytes > WHOLE_BYTES) return copy(LARGE_EDGE)
    return { mediaType, bytes, stamp: `${info.mtimeMs}-${bytes}`, ...await partOf(path, from, bytes) }
  }
  if (bytes > MESSAGE_BYTES) throw new ApiError('unsupported-operation')
  return { mediaType, data: (await readFile(path)).toString('base64') }
}
