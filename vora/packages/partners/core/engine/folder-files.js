import { readdir, realpath } from 'node:fs/promises'
import { resolve } from 'node:path'

// The composer's `@` picker lists a bounded, breadth-first slice of every
// folder a chat works in: the shallow entries people mention most come first,
// and a huge tree costs a fixed amount of work. Dependency, build and VCS
// folders are never listed.
const LISTING_MAX = 2000
const LISTING_DEPTH_MAX = 8
const LISTING_SKIPPED = new Set(['.git', 'node_modules', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.cache', '__pycache__', '.venv', 'venv', 'target'])

/**
 * Files and folders inside `folders`, with `/`-separated paths relative to
 * their folder. Only real directories are descended (a link is neither listed
 * nor followed), and nothing is opened. A folder that cannot be read is
 * skipped. Every folder gets an equal share of the listing, so one large
 * folder does not crowd out the others.
 * @param {{ name: string, path: string, base: string }[]} folders - `base` is how a mention names a path in the folder.
 * @returns {Promise<{ files: { folder: string, path: string, kind: 'directory' | 'file', base: string }[], truncated: boolean }>}
 */
export async function listFolderFiles(folders) {
  const files = []
  let truncated = false
  const share = Math.floor(LISTING_MAX / Math.max(folders.length, 1))
  for (const { name, path: location, base } of folders) {
    let root
    try { root = await realpath(location) } catch { continue }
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
        files.push({ folder: name, path, kind: directory ? 'directory' : 'file', base })
        if (directory && folder.depth + 1 < LISTING_DEPTH_MAX) queue.push({ path: resolve(folder.path, entry.name), prefix: `${path}/`, depth: folder.depth + 1 })
        else if (directory) truncated = true
      }
    }
  }
  return { files, truncated }
}
