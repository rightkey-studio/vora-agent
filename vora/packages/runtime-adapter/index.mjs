/** Per-window filesystem grants. No renderer operation accepts an absolute filesystem path. */
import { randomUUID } from 'node:crypto'
import { closeSync, constants, createReadStream, createWriteStream, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs'
import { link, readdir, unlink } from 'node:fs/promises'
import { basename, extname, isAbsolute, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { ApiError, validate } from '../client-api/index.mjs'
import { maskText } from '../client-api/tool-details.mjs'
import { toWebStream } from '../client-api/web-stream.mjs'
import { mediaTypes } from './media-types.mjs'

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

/** @returns {{ start: number, end: number } | null} The bytes a Range header asks for; null when the file has none of them. */
export function rangeOf(value, size) {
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
  function remember(map, path, name) {
    if (lifetime.signal.aborted) deny()
    const entry = grant(path, map === directories)
    const id = randomUUID()
    map.set(id, name ? { ...entry, name } : entry)
    return map === directories ? id : { fileId: id, name: name ?? basename(entry.path), size: entry.info.size }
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
      const type = mediaTypes.get((extname(entry.path) || extname(entry.name ?? '')).toLowerCase())
      if (!type) return new Response(null, { status: 415 })
      const size = entry.info.size
      const bounds = rangeOf(range, size)
      if (!bounds) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
      const { start, end } = bounds
      const headers = {
        'Accept-Ranges': 'bytes', 'Content-Type': type, 'Content-Length': String(end - start + 1),
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        // An SVG is a document too: drawn as a picture it runs nothing, and opened by itself neither.
        ...(type === 'image/svg+xml' && { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }),
      }
      if (range != null) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
      const body = size ? toWebStream(createReadStream(entry.path, { fd: open(entry), start, end, signal: lifetime.signal })) : null
      return new Response(body, { status: range == null ? 200 : 206, headers })
    } catch {
      return new Response(null, { status: 403 })
    }
  }

  return {
    /** @param {string} [name] What the file is called, when it lies on disk under another name. */
    grantFile: (path, name) => remember(files, path, name),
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

const MAX_SUMMARY_TURNS = 64
const MAX_SUMMARY_FILES = 200
const MAX_DIFF_HUNKS = 120
const MAX_DIFF_LINES = 800
const MAX_DIFF_CHARS = 64_000
const MAX_DIFF_LINE_CHARS = 2_000
const PEM_BEGIN = /-----BEGIN [A-Z0-9 ]{0,64}PRIVATE KEY-----/u
const PEM_END = /-----END [A-Z0-9 ]{0,64}PRIVATE KEY-----/u

function anchorForTurn(sessionId, events, findMessage) {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]
    const ids = []
    if (event.type === 'assistant/message') {
      const blocks = event.data?.message?.content ?? []
      for (let j = blocks.length - 1; j >= 0; j--) {
        if (blocks[j]?.type === 'tool-call' && blocks[j].id) ids.push(`${sessionId}:${event.seq}:call:${blocks[j].id}`)
      }
      ids.push(`${sessionId}:${event.seq}:text`, `${sessionId}:${event.seq}:thinking`)
    } else if (event.type === 'tool/result') {
      ids.push(`${sessionId}:${event.seq}`)
    } else if (event.type === 'user/message' && typeof event.data?.id === 'string') {
      ids.push(event.data.id)
    }
    let best = null
    for (const clientId of ids) {
      const row = findMessage(clientId)
      if (row && (best === null || row.seq > best)) best = row.seq
    }
    if (best !== null) return best
  }
  return null
}

function redactDiffHunks(rawHunks) {
  const hunks = []
  let totalLines = 0
  let totalChars = 0
  let truncated = false
  let inKeyBefore = false
  let inKeyAfter = false

  function redactBody(prefix, body) {
    const isBefore = prefix === '-' || prefix === ' ' || prefix === ''
    const isAfter = prefix === '+' || prefix === ' ' || prefix === ''
    const inKey = (isBefore && inKeyBefore) || (isAfter && inKeyAfter)
    if (PEM_BEGIN.test(body)) {
      if (!PEM_END.test(body)) {
        if (isBefore) inKeyBefore = true
        if (isAfter) inKeyAfter = true
      }
      return maskText(body)
    }
    if (inKey) {
      if (PEM_END.test(body)) {
        if (isBefore) inKeyBefore = false
        if (isAfter) inKeyAfter = false
      }
      return '[redacted]'
    }
    return maskText(body)
  }

  for (const hunk of rawHunks ?? []) {
    if (hunks.length >= MAX_DIFF_HUNKS || totalLines >= MAX_DIFF_LINES || totalChars >= MAX_DIFF_CHARS) {
      truncated = true
      break
    }
    const lines = []
    for (const rawLine of hunk.lines ?? []) {
      if (totalLines >= MAX_DIFF_LINES || totalChars >= MAX_DIFF_CHARS) {
        truncated = true
        break
      }
      const line = typeof rawLine === 'string' ? rawLine : String(rawLine ?? '')
      const prefix = /^[+\- ]/u.test(line) ? line[0] : ''
      const body = prefix ? line.slice(1) : line
      let safe = prefix + redactBody(prefix, body)
      if (safe.length > MAX_DIFF_LINE_CHARS) {
        safe = safe.slice(0, MAX_DIFF_LINE_CHARS) + '…'
        truncated = true
      }
      if (totalChars + safe.length > MAX_DIFF_CHARS && lines.length > 0) {
        truncated = true
        break
      }
      lines.push(safe)
      totalLines++
      totalChars += safe.length
    }
    if (lines.length > 0 || (hunk.lines ?? []).length === 0) {
      hunks.push({
        oldStart: hunk.oldStart, oldLines: hunk.oldLines,
        newStart: hunk.newStart, newLines: hunk.newLines, lines,
      })
    }
    if (truncated) break
  }
  return { hunks, truncated }
}

/**
 * Expose read-only per-turn workspace change summaries and bounded, redacted file diffs.
 * @param {object} options Host context and session/workspace authorization resolver.
 * @returns {object} Request handler for `workspace/changes` and `workspace/changes/diff`.
 */
export function createWorkspaceChanges({ ctx, resolveSession }) {
  return {
    async request(operation, payload, { signal } = {}) {
      validate(operation, payload)
      signal?.throwIfAborted()
      const owner = resolveSession(payload.chatId)
      const service = ctx.get('workspaceChanges')
      if (operation === 'workspace/changes') {
        if (!owner?.session || !service) return { turns: [] }
        const events = owner.session.snapshotEvents()
        const turnEvents = new Map()
        const latestByTurn = new Map()
        let currentTurn = null
        for (const event of events) {
          if (event.type === 'turn/start' && Number.isSafeInteger(event.data?.turn)) {
            currentTurn = event.data.turn
            turnEvents.set(currentTurn, [])
          } else if (event.type === 'workspace/changes' && Number.isSafeInteger(event.data?.turn)) {
            latestByTurn.set(event.data.turn, event.seq)
          } else if (currentTurn !== null && (event.type === 'assistant/message' || event.type === 'tool/result' || event.type === 'user/message')) {
            turnEvents.get(currentTurn).push(event)
          }
        }
        const turns = []
        for (const [turn, seq] of latestByTurn) {
          const summary = service.summary(owner.session.id, seq)
          if (!summary || !summary.files?.length) continue
          const anchorSeq = owner.findMessage ? anchorForTurn(owner.session.id, turnEvents.get(turn) ?? [], owner.findMessage) : null
          turns.push({
            turn: summary.turn,
            seq,
            anchorSeq,
            files: summary.files.slice(0, MAX_SUMMARY_FILES).map(file => ({
              path: maskText(file.path),
              display: maskText(file.display),
              added: file.added,
              deleted: file.deleted,
              ...(file.binary ? { binary: true } : {}),
              ...(file.oversized ? { oversized: true } : {}),
            })),
            total: summary.total,
            added: summary.added,
            deleted: summary.deleted,
          })
        }
        return { turns: turns.length > MAX_SUMMARY_TURNS ? turns.slice(-MAX_SUMMARY_TURNS) : turns }
      }
      if (operation === 'workspace/changes/diff') {
        if (!owner?.session || !service) throw new ApiError('not-found')
        const summary = service.summary(owner.session.id, payload.seq)
        if (!summary || payload.index >= (summary.files?.length ?? 0)) throw new ApiError('not-found')
        const diff = await service.diff(owner.session.id, payload.seq, payload.index, signal ?? new AbortController().signal)
        if (signal?.aborted) throw new ApiError('cancelled')
        const current = resolveSession(payload.chatId)
        if (!current?.session || current.session.id !== owner.session.id) throw new ApiError('access-denied')
        if (!diff) throw new ApiError('not-found')
        const path = maskText(diff.path)
        const display = maskText(diff.display)
        if (diff.kind === 'binary' || diff.kind === 'oversized') return { kind: diff.kind, path, display }
        const { hunks, truncated } = redactDiffHunks(diff.hunks)
        return {
          kind: 'text',
          path,
          display,
          before: Boolean(diff.before),
          after: Boolean(diff.after),
          hunks,
          coarse: Boolean(diff.coarse),
          ...(truncated ? { truncated: true } : {}),
        }
      }
      throw new ApiError('unsupported-operation')
    },
  }
}
