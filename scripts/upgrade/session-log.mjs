import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'

// Reads DSH Session logs as the Host left them on disk, without the DSH
// runtime, for diagnosing data snapshots after the compatibility patches that
// let the Host open old sessions are removed (partners-plan §10.1), so it
// depends only on the frozen file layout:
//   <DSH_HOME>/sessions/<cwd slug>/<session dir>/session.v<N>.jsonl[.zstd]
// The first line is the session header, every further line one event. A
// `.zstd` log is a run of independent Zstandard frames, each a batch of
// lines; Node's one-shot decoder stops after one frame, so frame boundaries
// are found from the frame headers (RFC 8878 §3.1) and each frame is decoded
// on its own. A final frame cut short by a crash is not part of the log.

export const SUPPORTED_SESSION_VERSION = 4

const ZSTD_MAGIC = 0xfd2fb528
const SKIPPABLE_MASK = 0xfffffff0
const SKIPPABLE_MAGIC = 0x184d2a50
const LOG_FILE = /^session\.v(\d+)\.jsonl(\.zstd)?$/

export class SessionLogError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.name = 'SessionLogError'
    this.code = code
  }
}

// [start, end) of every complete frame, and where an incomplete last frame starts.
export function zstdFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 8) return { frames, tornAt: start }
    const magic = buffer.readUInt32LE(offset)
    if (((magic & SKIPPABLE_MASK) >>> 0) === SKIPPABLE_MAGIC) {
      offset += 8 + buffer.readUInt32LE(offset + 4)
      if (offset > buffer.length) return { frames, tornAt: start }
      continue
    }
    if (magic !== ZSTD_MAGIC) throw new SessionLogError('corrupt-log', `Zstandard 帧头无效（第 ${offset} 字节）`)
    const descriptor = buffer[offset + 4]
    if (descriptor & 0x08) throw new SessionLogError('corrupt-log', `Zstandard 帧头保留位不为 0（第 ${offset + 4} 字节）`)
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    offset += 5 + (singleSegment ? 0 : 1) + [0, 1, 2, 4][descriptor & 0x03] + (contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag)
    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornAt: start }
      const header = buffer.readUIntLE(offset, 3)
      const type = (header >>> 1) & 0x03
      if (type === 3) throw new SessionLogError('corrupt-log', `Zstandard 块类型无效（第 ${offset} 字节）`)
      offset += 3 + (type === 1 ? 1 : header >>> 3)
      if (offset > buffer.length) return { frames, tornAt: start }
      if (header & 0x01) break
    }
    if (checksum) offset += 4
    if (offset > buffer.length) return { frames, tornAt: start }
    frames.push([start, offset])
  }
  return { frames, tornAt: null }
}

function logLines(path, compressed) {
  const buffer = readFileSync(path)
  if (!compressed) return { text: buffer.toString('utf8'), tornBytes: 0 }
  const { frames, tornAt } = zstdFrames(buffer)
  const text = frames.map(([start, end]) => zstdDecompressSync(buffer.subarray(start, end)).toString('utf8')).join('')
  return { text, tornBytes: tornAt === null ? 0 : buffer.length - tornAt }
}

// The log a session directory holds in the newest format.
function newestLog(directory) {
  let newest = null
  for (const name of readdirSync(directory)) {
    const match = LOG_FILE.exec(name)
    if (match && (!newest || Number(match[1]) > newest.version)) newest = { version: Number(match[1]), path: join(directory, name), compressed: Boolean(match[2]) }
  }
  return newest
}

/**
 * @returns {{ header: object, events: object[], path: string, tornBytes: number }}
 */
export function readSessionLog(directory) {
  const log = newestLog(directory)
  if (!log) throw new SessionLogError('no-log', `目录里没有会话记录：${directory}`)
  const { text, tornBytes } = logLines(log.path, log.compressed)
  const lines = text.split('\n')
  // '' when the log ends with a newline; otherwise a line a crash cut short, which is not part of the log either.
  const tail = lines.pop()
  const rows = lines.filter(line => line.length > 0).map((line, index) => {
    try { return JSON.parse(line) } catch (error) { throw new SessionLogError('corrupt-log', `会话记录第 ${index + 1} 行不是 JSON：${log.path}`, { cause: error }) }
  })
  const [header, ...events] = rows
  if (header?.type !== 'session' || typeof header.id !== 'string') throw new SessionLogError('corrupt-log', `会话记录缺少标头：${log.path}`)
  if (header.version !== SUPPORTED_SESSION_VERSION || log.version !== SUPPORTED_SESSION_VERSION) {
    throw new SessionLogError('unsupported-format', `会话 ${header.id} 的记录格式是 v${header.version}，迁移只读 v${SUPPORTED_SESSION_VERSION}`)
  }
  return { header, events, path: log.path, tornBytes: tornBytes + Buffer.byteLength(tail) }
}

// Every session directory under DSH_HOME/sessions with its header, read from
// the newest log; a directory whose log cannot be read is reported, not skipped silently.
export function listSessionLogs(dshHome) {
  const root = join(dshHome, 'sessions')
  const sessions = []
  const unreadable = []
  let groups
  try { groups = readdirSync(root, { withFileTypes: true }) } catch (error) {
    if (error.code === 'ENOENT') return { sessions, unreadable }
    throw error
  }
  for (const group of groups.filter(entry => entry.isDirectory())) {
    for (const entry of readdirSync(join(root, group.name), { withFileTypes: true }).filter(item => item.isDirectory())) {
      const directory = join(root, group.name, entry.name)
      try {
        const { header } = readSessionHeader(directory)
        sessions.push({ id: header.id, directory, header })
      } catch (error) {
        unreadable.push({ directory, code: error.code ?? 'unreadable', message: error.message })
      }
    }
  }
  return { sessions, unreadable }
}

// The header alone: the first line of the first frame.
function readSessionHeader(directory) {
  const log = newestLog(directory)
  if (!log) throw new SessionLogError('no-log', `目录里没有会话记录：${directory}`)
  let first
  if (log.compressed) {
    const buffer = readFileSync(log.path)
    const { frames } = zstdFrames(buffer)
    if (!frames.length) throw new SessionLogError('corrupt-log', `会话记录为空：${log.path}`)
    first = zstdDecompressSync(buffer.subarray(...frames[0])).toString('utf8')
  } else first = readFileSync(log.path, 'utf8')
  const header = JSON.parse(first.split('\n')[0])
  if (header?.type !== 'session' || typeof header.id !== 'string') throw new SessionLogError('corrupt-log', `会话记录缺少标头：${log.path}`)
  return { header }
}
