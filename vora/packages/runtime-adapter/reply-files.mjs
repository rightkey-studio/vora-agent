/** What the window may do with a file an answer names or a message of a group brings. Every call goes back to the answer: the page never holds a path it could change. */
import { open, realpath, lstat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, parse, relative, sep } from 'node:path'
import { ApiError } from '../client-api/index.mjs'
import { replyFile } from '../client-api/reply-files.mjs'
import { replyMedia } from './media-types.mjs'
import { external, limit, readText, secret, valid } from './project-files.mjs'

const pages = new Set(['.html', '.htm'])
const documents = new Set(['.pdf', '.rtf', '.docx', '.xlsx', '.pptx'])
// `reply-files/locate` and `reply-files/shrink` are the desktop process's own questions to Host; the window has no use for a path.
const actions = new Set(['look', 'read', 'open', 'reveal', 'save'].map(name => 'reply-files/' + name))
const deny = () => { throw new ApiError('access-denied') }
const parts = path => path.slice(parse(path).root.length).split(sep).filter(Boolean)
// `gh/hosts.yml` is where GitHub's command line keeps its token.
const holdsKeys = path => parts(path).some((name, index, all) => secret(name) || name === 'hosts.yml' && all[index - 1] === 'gh')
const within = (root, path) => { const rel = relative(root, path); return rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep) ? rel : null }

// Text by its first bytes: extensions do not tell for `Makefile`, `.log` or a language nobody listed.
async function readable({ path, info }) {
  if (info.size > limit) return false
  const file = await open(path)
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(4096), 0, 4096, 0)
    const bytes = buffer.subarray(0, bytesRead)
    if (bytes.includes(0)) return false
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true })
    return true
  } catch (error) {
    if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') return false
    throw error
  } finally { await file.close() }
}

/**
 * @param {object} services
 * @param {object} services.workspace Window grants.
 * @param {(payload: object, signal: AbortSignal) => Promise<object>} services.locate Host's `reply-files/locate`.
 * @param {() => Promise<object>} services.shell Native file actions.
 * @param {(fileId: string, name: string, signal: AbortSignal) => Promise<object | null>} services.save Native save dialog.
 * @returns {{ request: Function, page: Function, revoke: () => void }}
 */
export function createReplyFiles({ workspace, locate, shell, save }) {
  const grants = new Set()

  async function resolve(payload, signal, original = false) {
    if (!replyFile(payload)) throw new ApiError('invalid-argument')
    const found = await locate(payload, signal)
    signal.throwIfAborted()
    if (!found.path) throw new ApiError('not-found')
    // The file manager shows the file where it was made, as long as it is there; its copy has no name of its own.
    const path = original && await realpath(found.path).catch(() => null) || await realpath(found.kept ?? found.path)
    if (holdsKeys(found.path) || holdsKeys(path)) deny()
    const info = await lstat(path)
    if (!info.isFile() && !info.isDirectory()) deny()
    // The project folder that holds it, the closest one when folders lie in each other.
    let project = null
    for (const folder of found.folders) {
      const root = await realpath(folder.path).catch(() => null)
      const rel = root && within(root, path)
      // A name the project file service refuses is shown like a file outside the project.
      if (rel && rel.split(sep).every(valid) && (!project || root.length > project.root.length)) project = { id: folder.id, root, path: rel.split(sep).join('/') }
    }
    return { path, info, project, name: payload.image ? null : found.name ?? (found.stored ? null : basename(found.path)), stored: Boolean(found.stored), line: found.line ?? null,
      shown: project?.path ?? (found.stored ? found.name ?? '' : found.path) }
  }

  async function kindOf(file) {
    if (file.info.isDirectory()) return 'directory'
    // What a group keeps lies there under its hash, next to what other messages brought: no page may read around itself there.
    const extension = (extname(file.path) || file.stored && extname(file.name ?? '') || '').toLowerCase()
    // A second name for the same bytes is not opened: it can stand for a file the names above keep out.
    if (file.info.nlink !== 1) return 'other'
    if (replyMedia.has(extension)) return replyMedia.get(extension)
    if (pages.has(extension) && !file.stored) return 'page'
    if (documents.has(extension)) return canOpen(file) ? 'document' : 'other'
    return await readable(file) ? 'text' : 'other'
  }

  function canOpen({ path, info }) {
    const extension = extname(path).toLowerCase()
    return info.isFile() && (external.has(extension) || pages.has(extension) || replyMedia.has(extension)) && (process.platform === 'win32' || !(info.mode & 0o111))
  }

  async function act(operation, payload, signal) {
    if (operation === 'reply-files/release') {
      if (Object.keys(payload).length !== 1 || !grants.delete(payload.fileId)) deny()
      workspace.revokeFile(payload.fileId)
      return {}
    }
    if (!actions.has(operation)) throw new ApiError('unsupported-operation')
    const file = await resolve(payload, signal, operation === 'reply-files/reveal')
    switch (operation) {
      case 'reply-files/look': {
        const kind = await kindOf(file)
        const grant = ['image', 'video', 'audio'].includes(kind) ? workspace.grantFile(file.path, file.stored && file.name || undefined) : null
        if (grant) grants.add(grant.fileId)
        return { kind, name: file.name, shown: file.shown, line: file.line, external: canOpen(file), ...(file.stored && { stored: true }),
          ...(file.project && { workspaceId: file.project.id, path: file.project.path }), ...(grant && { fileId: grant.fileId }) }
      }
      case 'reply-files/read':
        if (await kindOf(file) !== 'text') throw new ApiError('unsupported-operation')
        return readText(workspace, file, signal)
      case 'reply-files/reveal':
        if (file.stored) deny()
        ;(await shell()).showItemInFolder(file.path)
        return {}
      case 'reply-files/open':
        if (!canOpen(file)) deny()
        if (await (await shell()).openPath(file.path)) throw new ApiError('transfer-failed')
        return {}
      case 'reply-files/save': {
        const { fileId } = workspace.grantFile(file.path)
        try { return await save(fileId, file.name ?? 'image' + extname(file.path), signal) }
        finally { workspace.revokeFile(fileId) }
      }
    }
  }

  async function guarded(run, signal) {
    try { return await run() }
    catch (error) {
      if (signal.aborted) throw new ApiError('cancelled')
      if (error instanceof ApiError) throw error
      if (['ENOENT', 'ENOTDIR', 'not-found'].includes(error?.code)) throw new ApiError('not-found')
      throw new ApiError(error?.code === 'access-denied' ? 'access-denied' : 'transfer-failed')
    }
  }

  return {
    request: (operation, payload, signal) => guarded(() => act(operation, payload, signal), signal),
    /** @returns {Promise<{ path: string, root: string, prefix: string }>} A web page of an answer with the folder it may read, and what goes before a path in that folder for the user to know it by. */
    page: (payload, signal) => guarded(async () => {
      const file = await resolve(payload, signal)
      if (await kindOf(file) !== 'page') throw new ApiError('unsupported-operation')
      return { path: file.path, root: file.project?.root ?? dirname(file.path), prefix: file.project ? '' : dirname(file.path) + sep }
    }, signal),
    revoke() {
      for (const fileId of grants) workspace.revokeFile(fileId)
      grants.clear()
    },
  }
}
