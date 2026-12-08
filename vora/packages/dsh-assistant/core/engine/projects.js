import { constants } from 'node:fs'
import { lstat, open, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { PartnerError } from '../partners/errors.js'

// Reading a linked project, for the partner's project_read tool and the
// composer's `@` file picker. A linked project is a reading entry: names
// resolve inside the project's real directory only, links are never followed
// out of it, and only a regular file is ever opened.

const PROJECT_READ_MAX_BYTES = 256 * 1024
export const PROJECT_TEXT_MAX_LENGTH = 20_000
const PROJECT_ENTRIES_MAX = 200
// The `@` picker lists a bounded, breadth-first slice of every linked project:
// the shallow entries people mention most come first, and a huge tree costs a
// fixed amount of work. Dependency, build and VCS folders are never listed.
const LISTING_MAX = 2000
const LISTING_DEPTH_MAX = 8
const LISTING_SKIPPED = new Set(['.git', 'node_modules', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.cache', '__pycache__', '.venv', 'venv', 'target'])

// Opening never waits and never follows a link swapped in after the path was
// resolved: with O_NONBLOCK a FIFO opens at once instead of waiting for a writer.
const PROJECT_OPEN_FLAGS = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0)

export async function insideProject(project, path) {
  if (typeof path !== 'string' || isAbsolute(path) || path.includes('\0')) throw new PartnerError('unsafe-path', '路径要写成相对于项目根目录的路径')
  let root, target
  try {
    root = await realpath(project.path)
    target = await realpath(resolve(root, path || '.'))
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw new PartnerError('not-found', `项目里没有 ${path || '根目录'}`)
    throw error
  }
  const offset = relative(root, target)
  if (offset === '..' || offset.startsWith(`..${sep}`) || isAbsolute(offset)) throw new PartnerError('unsafe-path', '只能读取关联项目目录里的内容')
  return target
}

const notRegularFile = () => new PartnerError('not-a-file', '这不是普通文件，只能读取文本文件和目录列表')

// Partner tools run in the Host process with every partner and the Web
// server, so only a regular file is ever opened: a FIFO, socket or device
// could hold the read forever or act on being opened. The type is checked
// before opening and again on the open descriptor, which must be the same file.
async function readProjectFile(target, expected) {
  let handle
  try {
    handle = await open(target, PROJECT_OPEN_FLAGS)
  } catch (error) {
    if (error.code === 'ELOOP') throw new PartnerError('unsafe-path', '只能读取关联项目目录里的内容')
    if (error.code === 'ENOENT') throw new PartnerError('not-found', '这个文件已经不在了')
    throw error
  }
  try {
    const stats = await handle.stat()
    if (!stats.isFile() || stats.dev !== expected.dev || stats.ino !== expected.ino) throw notRegularFile()
    const buffer = Buffer.alloc(Math.min(stats.size, PROJECT_READ_MAX_BYTES))
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
    const bytes = buffer.subarray(0, bytesRead)
    if (bytes.includes(0)) throw new PartnerError('not-text', '这不是文本文件')
    const text = bytes.toString('utf8')
    const truncated = stats.size > bytesRead || text.length > PROJECT_TEXT_MAX_LENGTH
    return { kind: 'file', size: stats.size, text: text.slice(0, PROJECT_TEXT_MAX_LENGTH), truncated }
  } finally { await handle.close() }
}

// What a listing calls an entry, so the model can tell what project_read will open.
const entryKind = entry => (entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : entry.isSymbolicLink() ? 'link' : 'other')

export async function projectEntry(target) {
  const stats = await lstat(target)
  if (stats.isFile()) return readProjectFile(target, stats)
  if (!stats.isDirectory()) throw notRegularFile()
  const entries = (await readdir(target, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
  return {
    kind: 'directory',
    entries: entries.slice(0, PROJECT_ENTRIES_MAX).map(entry => ({ name: entry.name, kind: entryKind(entry) })),
    truncated: entries.length > PROJECT_ENTRIES_MAX,
  }
}

// Files and folders of the linked projects that project_read can open, as
// `{ project, path, kind }` with `/`-separated paths relative to the project.
// Only real directories are descended (a link is neither listed nor
// followed), and nothing is opened. A project that cannot be read is skipped.
// Every project gets an equal share of the listing, so one large project
// does not crowd out the others.
export async function listProjectFiles(projects) {
  const files = []
  let truncated = false
  const share = Math.floor(LISTING_MAX / Math.max(projects.length, 1))
  for (const project of projects) {
    let root
    try { root = await realpath(project.path) } catch { continue }
    const limit = files.length + share
    const queue = [{ path: root, prefix: '', depth: 0 }]
    walk: while (queue.length) {
      const folder = queue.shift()
      let entries
      try { entries = await readdir(folder.path, { withFileTypes: true }) } catch { continue }
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        const directory = entry.isDirectory()
        if (!directory && !entry.isFile()) continue
        if (directory && LISTING_SKIPPED.has(entry.name)) continue
        if (files.length === limit) { truncated = true; break walk }
        const path = `${folder.prefix}${entry.name}`
        files.push({ project: project.name, path, kind: directory ? 'directory' : 'file' })
        if (directory && folder.depth + 1 < LISTING_DEPTH_MAX) queue.push({ path: resolve(folder.path, entry.name), prefix: `${path}/`, depth: folder.depth + 1 })
        else if (directory) truncated = true
      }
    }
  }
  return { files, truncated }
}
