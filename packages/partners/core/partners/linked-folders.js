import { randomUUID } from 'node:crypto'
import { basename, isAbsolute, join } from 'node:path'
import { readOwnedText } from './files.js'

// Before version 5 a partner's links were folders, listed in the
// `workbench.json` of its home. Reaching version 5 turns each into a link to a
// project: the one that is just this folder, else one that has it among its
// folders, else a new project of that folder under the name the link had.
const LINKS_FILE = 'workbench.json'
const NAME_MAX_LENGTH = 80

function linkedFolders(file) {
  let directories
  // A damaged or foreign file names no links that can be trusted; it stays as it is.
  try { directories = JSON.parse(readOwnedText(file))?.directories } catch { return null }
  if (!Array.isArray(directories)) return null
  return directories.filter(row => typeof row?.path === 'string' && isAbsolute(row.path) && !row.path.includes('\0'))
}

function projectOf(db, { path, name }, now) {
  const projects = db.all('SELECT id, folders_json FROM projects WHERE archived_at IS NULL ORDER BY created_at, id').map(row => ({ id: row.id, folders: JSON.parse(row.folders_json) }))
  const found = projects.find(project => project.folders.length === 1 && project.folders[0] === path) ?? projects.find(project => project.folders.includes(path))
  if (found) return found.id
  const id = randomUUID()
  const title = (typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim() || basename(path) || path
  db.run('INSERT INTO projects (id, name, folders_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, [...title].slice(0, NAME_MAX_LENGTH).join(''), JSON.stringify([path]), now, now)
  return id
}

/**
 * @param {import('./database.js').PartnerDatabase} db - inside the transaction that reaches version 5.
 * @param {string} partnersRoot
 * @param {number} now
 * @returns {string[]} the files whose links the database holds from here on, to remove once it is committed.
 */
export function adoptLinkedFolders(db, partnersRoot, now) {
  const adopted = []
  for (const { id } of db.all("SELECT id FROM partner_profiles WHERE status != 'deleting' ORDER BY created_at, id")) {
    const file = join(partnersRoot, id, LINKS_FILE)
    const folders = linkedFolders(file)
    if (!folders) continue
    for (const folder of folders) db.run('INSERT OR IGNORE INTO partner_projects (partner_id, project_id, created_at) VALUES (?, ?, ?)', id, projectOf(db, folder, now), now)
    adopted.push(file)
  }
  return adopted
}
