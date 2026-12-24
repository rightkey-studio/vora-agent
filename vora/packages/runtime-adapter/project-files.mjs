/** Project file access for one trusted desktop window. All renderer paths are relative. */
import { createHash, randomUUID } from 'node:crypto'
import { access, constants, lstat, open, readdir, realpath, rename, unlink, watch } from 'node:fs/promises'
import { extname, isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { ApiError } from '../client-api/index.mjs'

/** The largest text the workspace opens. */
export const limit = 1024 * 1024
const media = new Map([
  ...['png','webp','jpg','jpeg','gif'].map(ext => ['.' + ext, 'image']),
  ...['mp4','m4v','webm','mov'].map(ext => ['.' + ext, 'video']),
  ...['mp3','m4a','wav','ogg'].map(ext => ['.' + ext, 'audio']),
])
/** Types the page may hand to a system application: ones that hold no program. */
export const external = new Set([...media.keys(), '.txt', '.md', '.pdf', '.rtf', '.csv', '.docx', '.xlsx', '.pptx'])
/** @returns {string} A mark that changes when the file does. */
export const version = info => [info.dev, info.ino, info.ctimeMs, info.size].join(':')
const deny = () => { throw new ApiError('access-denied') }
/** @returns {boolean} Whether a file or folder of this name holds keys, passwords or what was typed into a shell. */
export const secret = name =>
  /^(?:\.git|\.env|\.envrc|\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.npmrc|\.pypirc|\.netrc|_netrc|\.pgpass|\.my\.cnf|\.git-credentials|\.credentials|credentials\.json|application_default_credentials\.json|auth\.json|id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?|\.(?:bash|zsh|sh|python|node_repl|psql|mysql)_history)(?:\.|$)|\.(?:pem|key|p12|pfx|jks|keystore|kdbx|keychain|keychain-db)$/iu.test(name)
/** @returns {boolean} Whether the window may touch a file or folder of this name: not one that holds keys, nor a name Windows refuses. */
export const valid = name => name.length && name.length <= 255 && !/[\\/:*?"<>|\x00-\x1f]|[. ]$/u.test(name) &&
  !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(name) && !secret(name) && !/^\.vora-(?:upload|edit)-/iu.test(name)

async function resolveEntry(root, name, directory) {
  if (!isAbsolute(root) || typeof name !== 'string' || name.length > 4096 || (!directory && !name)) deny()
  const parts = name ? name.split('/') : []
  if (!parts.every(valid)) deny()
  let path = root
  let info = await lstat(path)
  if (!info.isDirectory() || await realpath(path) !== path) deny()
  for (const part of parts) {
    if (!info.isDirectory()) deny()
    path = join(path, part)
    info = await lstat(path)
    if (info.isSymbolicLink()) deny()
  }
  if (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1) deny()
  if (await realpath(path) !== path) deny()
  return { path, info }
}

/**
 * @param {object} workspace Window grants.
 * @param {{ path: string, info: import('node:fs').Stats }} entry A file already checked by its caller.
 * @returns {Promise<{ kind: 'text', text: string, version: string, revision: string }>} Its UTF-8 text; anything else is refused.
 */
export async function readText(workspace, entry, signal) {
  if (entry.info.size > limit) throw new ApiError('unsupported-operation')
  const { fileId, size } = workspace.grantFile(entry.path)
  try {
    const bytes = await workspace.request('files/read', { fileId, offset: 0, length: limit }, { signal })
    if (bytes.length !== size || bytes.includes(0)) throw new ApiError('unsupported-operation')
    let text
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }
    catch { throw new ApiError('unsupported-operation') }
    return { kind: 'text', text, version: version(entry.info), revision: createHash('sha256').update(version(entry.info)).update(bytes).digest('hex') }
  } finally { workspace.revokeFile(fileId) }
}

async function listing(entry, signal) {
  const names = await readdir(entry.path, { withFileTypes: true })
  const entries = []
  for (const item of names) {
    signal.throwIfAborted()
    if (!valid(item.name) || !(item.isFile() || item.isDirectory())) continue
    const info = await lstat(join(entry.path, item.name)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!info || !(info.isDirectory() || (info.isFile() && info.nlink === 1))) continue
    entries.push({ name: item.name, directory: info.isDirectory(), version: version(info) })
  }
  return entries.sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name))
}

/**
 * @param {object} services Window grants, current project resolver and native file actions.
 * @returns {object} Project operations and per-project grant revocation.
 */
export function createProjectFiles({ workspace, lookup, shell }) {
  const grants = new Map()
  const saving = new Set()

  function release(fileId) {
    if (grants.delete(fileId)) workspace.revokeFile(fileId)
  }

  async function request(operation, payload, signal) {
    const { workspaceId, path: name, fileId, text, revision } = payload
    if (operation === 'project-files/release') {
      if (typeof fileId !== 'string') deny()
      release(fileId)
      return {}
    }
    if (typeof workspaceId !== 'string' || !workspaceId) deny()
    const root = await lookup(workspaceId, signal)
    const directory = operation === 'project-files/tree' || operation === 'project-files/watch' ||
      (operation === 'project-files/reveal' && name === '')
    const entry = await resolveEntry(root, name, directory)
    const check = async () => {
      const current = await resolveEntry(root, name, directory)
      signal.throwIfAborted()
      if (version(entry.info) !== version(current.info)) throw new ApiError('conflict')
    }
    signal.throwIfAborted()
    const ext = extname(entry.path).toLowerCase()
    switch (operation) {
      case 'project-files/watch': {
        // Refresh on timeout too: not every volume delivers native change events.
        const wait = AbortSignal.any([signal, AbortSignal.timeout(15000)])
        try {
          for await (const event of watch(entry.path, { signal: wait, persistent: false })) {
            if (event.filename && !valid(event.filename)) continue
            return { changed: true }
          }
        } catch (error) {
          if (signal.aborted) throw error
          if (!wait.aborted) {
            if (!['EMFILE', 'ENFILE', 'ENOSPC', 'ENOSYS', 'EPERM', 'ENOTSUP'].includes(error.code)) throw error
            // Some volumes and restricted desktops do not expose native file events.
            await delay(1500, undefined, { signal })
            return { changed: version(entry.info) !== version((await resolveEntry(root, name, true)).info) }
          }
        }
        return { changed: false }
      }
      case 'project-files/tree': {
        const entries = await listing(entry, signal)
        await check()
        return entries
      }
      case 'project-files/reveal':
      case 'project-files/open': {
        const native = await shell()
        await check()
        if (operation === 'project-files/reveal') native.showItemInFolder(entry.path)
        else {
          if (!external.has(ext) || (process.platform !== 'win32' && (entry.info.mode & 0o111))) deny()
          if (await native.openPath(entry.path)) throw new ApiError('transfer-failed')
        }
        return {}
      }
      case 'project-files/preview':
        if (!media.has(ext)) {
          const doc = await readText(workspace, entry, signal)
          await check()
          return doc
        }
        // Media previews use the same window-local grants as task attachments.
      case 'project-files/grant': {
        await check()
        const grant = workspace.grantFile(entry.path)
        grants.set(grant.fileId, workspaceId)
        return operation === 'project-files/grant' ? grant : { ...grant, kind: media.get(ext), version: version(entry.info) }
      }
      case 'project-files/save': {
        if (typeof text !== 'string' || text.includes('\0') || Buffer.byteLength(text) > limit ||
          typeof revision !== 'string' || media.has(ext)) throw new ApiError('invalid-argument')
        if (!(entry.info.mode & 0o222)) deny()
        await access(entry.path, constants.W_OK)
        if (saving.has(entry.path)) throw new ApiError('conflict')
        saving.add(entry.path)
        const temp = join(entry.path, '..', '.vora-edit-' + randomUUID())
        let created = false
        try {
          if ((await readText(workspace, entry, signal)).revision !== revision) throw new ApiError('conflict')
          await check()
          const output = await open(temp, 'wx', entry.info.mode & 0o777)
          created = true
          try {
            await output.writeFile(text, { signal })
            await output.sync()
          } finally { await output.close() }
          if (await lookup(workspaceId, signal) !== root) deny()
          await check()
          await rename(temp, entry.path)
          created = false
          const saved = await resolveEntry(root, name, false)
          return await readText(workspace, saved, signal)
        } finally {
          saving.delete(entry.path)
          if (created) await unlink(temp)
        }
      }
      default: throw new ApiError('unsupported-operation')
    }
  }
  return {
    async request(operation, payload, signal) {
      try { return await request(operation, payload, signal) }
      catch (error) {
        if (signal.aborted) throw new ApiError('cancelled')
        if (error instanceof ApiError) throw error
        if (error?.code === 'ENOENT') throw new ApiError('not-found')
        throw new ApiError('transfer-failed')
      }
    },
    revoke(workspaceId) {
      for (const [id, owner] of grants) if (!workspaceId || owner === workspaceId) release(id)
    },
  }
}
