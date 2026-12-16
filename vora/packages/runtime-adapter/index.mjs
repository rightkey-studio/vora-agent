/** Per-window filesystem grants. No renderer operation accepts an absolute filesystem path. */
import { randomUUID } from 'node:crypto'
import { closeSync, constants, createReadStream, createWriteStream, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs'
import { link, readdir, unlink } from 'node:fs/promises'
import { basename, extname, isAbsolute, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ApiError, validate } from '../client-api/index.mjs'

const mediaTypes = new Map(Object.entries({
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
}))
function deny() { throw new ApiError('forbidden') }
function grant(path, directory) {
  try {
    if (!isAbsolute(path) || lstatSync(path).isSymbolicLink()) deny()
    const canonical = realpathSync.native(path)
    const info = lstatSync(canonical)
    if (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1) deny()
    return { path: canonical, info }
  } catch {
    deny()
  }
}
function check(entry, directory = false) {
  if (!entry) deny()
  const { path, info } = grant(entry.path, directory)
  if (path !== entry.path || info.dev !== entry.info.dev || info.ino !== entry.info.ino ||
    (!directory && (info.size !== entry.info.size || info.ctimeMs !== entry.info.ctimeMs))) deny()
  return entry
}
function open(entry) {
  const { path, info } = check(entry)
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
  const stat = fstatSync(fd)
  if (stat.dev === info.dev && stat.ino === info.ino && stat.isFile() && stat.nlink === 1) return fd
  closeSync(fd)
  deny()
}

function rangeOf(value, size) {
  if (value == null) return { start: 0, end: size - 1 }
  const parts = /^bytes=(\d*)-(\d*)$/u.exec(value)
  if (!parts || !size || (!parts[1] && !parts[2])) return null
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]))
  const end = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1
  return end >= start ? { start, end } : null
}

/**
 * Create one window's file capabilities. Grant methods are for native selections only.
 * @returns {object} File and directory grants, transfer operations, media responses and disposal.
 */
export function createWorkspace() {
  const files = new Map()
  const directories = new Map()
  const lifetime = new AbortController()
  function remember(map, path) {
    if (lifetime.signal.aborted) deny()
    const entry = grant(path, map === directories)
    const id = randomUUID()
    map.set(id, entry)
    return map === directories ? id : { fileId: id, name: basename(entry.path), size: entry.info.size }
  }

  async function upload(project, source, name, signal) {
    const temp = join(project.path, '.vora-upload-' + randomUUID())
    const destination = join(project.path, name)
    const fd = openSync(temp, 'wx', 0o600)
    let output
    try {
      const input = createReadStream(source.path, { fd: open(source), signal })
      output = createWriteStream(temp, { fd, signal })
      await pipeline(input, output, { signal })
      check(project, true)
      check(source)
      signal.throwIfAborted()
      await link(temp, destination)
      return { name, size: source.info.size }
    } finally {
      if (!output) closeSync(fd)
      await unlink(temp)
    }
  }

  async function request(operation, payload, options = {}) {
    validate(operation, payload)
    const signal = options.signal ? AbortSignal.any([options.signal, lifetime.signal]) : lifetime.signal
    try {
      signal.throwIfAborted()
      if (operation === 'files/read') {
        const source = check(files.get(payload.fileId))
        const { offset, length } = payload
        if (offset >= source.info.size) return new Uint8Array()
        const input = createReadStream(source.path, { fd: open(source), signal, start: offset, end: offset + Math.min(length, source.info.size - offset) - 1 })
        const chunks = []
        for await (const chunk of input) chunks.push(chunk)
        return new Uint8Array(Buffer.concat(chunks))
      }
      const project = check(directories.get(payload.projectId), true)
      if (operation === 'files/upload') return await upload(project, files.get(payload.fileId), payload.name, signal)
      if (operation === 'files/download') return remember(files, join(project.path, payload.name))
      if (operation === 'files/list') {
        const entries = await readdir(project.path, { withFileTypes: true })
        check(project, true)
        signal.throwIfAborted()
        return entries.filter(item => item.isFile() && !item.name.startsWith('.vora-upload-')).map(item => item.name)
      }
      deny()
    } catch (error) {
      if (signal.aborted) throw new ApiError('cancelled')
      throw error instanceof ApiError ? error : new ApiError('transfer-failed')
    }
  }

  async function media(fileId, range) {
    try {
      const entry = check(files.get(fileId))
      const type = mediaTypes.get(extname(entry.path).toLowerCase())
      if (!type) return new Response(null, { status: 415 })
      const size = entry.info.size
      const bounds = rangeOf(range, size)
      if (!bounds) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
      const { start, end } = bounds
      const headers = {
        'Accept-Ranges': 'bytes', 'Content-Type': type, 'Content-Length': String(end - start + 1),
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      }
      if (range != null) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
      const body = size ? Readable.toWeb(createReadStream(entry.path, { fd: open(entry), start, end, signal: lifetime.signal })) : null
      return new Response(body, { status: range == null ? 200 : 206, headers })
    } catch {
      return new Response(null, { status: 403 })
    }
  }

  return {
    grantFile: path => remember(files, path),
    fileName: fileId => basename(check(files.get(fileId)).path),
    revokeDirectory: projectId => directories.delete(projectId),
    revokeFile: fileId => files.delete(fileId),
    grantDirectory: path => remember(directories, path),
    request, media,
    close() {
      lifetime.abort()
      files.clear()
      directories.clear()
    },
  }
}
