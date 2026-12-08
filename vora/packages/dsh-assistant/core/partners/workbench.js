import { isAbsolute } from 'node:path'
import { PartnerError } from './errors.js'
import { readOwnedText, writeTextAtomic } from './files.js'

export const WORKBENCH_FILE = 'workbench.json'
const PROJECT_NAME_MAX_LENGTH = 120
const PROJECT_PATH_MAX_LENGTH = 4096

// Modified from Cindy's linked projects (Apache-2.0, Copyright 2026 XD Inc.;
// see NOTICE): its rules are ported and the code is written for this project.
// The rules:
// `workbench.json` keeps `directories`, each a project the partner may read on
// demand. A link is a reading entry only: it moves neither the default working
// directory nor any permission. A file that cannot be read is never replaced
// by an empty list, so a damaged file does not silently lose every link.
function parse(raw) {
  let value
  try { value = JSON.parse(raw) } catch {
    throw new PartnerError('workbench-damaged', '关联项目文件已损坏，修复或删除 workbench.json 后再改')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.directories)) {
    throw new PartnerError('workbench-damaged', '关联项目文件已损坏，修复或删除 workbench.json 后再改')
  }
  return value
}

function entry(row) {
  if (!row || typeof row !== 'object' || typeof row.path !== 'string' || !isAbsolute(row.path)) return null
  return { path: row.path, name: typeof row.name === 'string' && row.name ? row.name : row.path.split(/[\\/]/).filter(Boolean).at(-1) ?? row.path, addedAt: typeof row.addedAt === 'string' ? row.addedAt : null }
}

// The links a partner is told about and may read: those whose project the
// host still registers. A link whose project left the registry, or one written
// into workbench.json by other means, shows only in the settings, to be removed.
export function readableProjects(workbench, registered) {
  const paths = new Set(registered.map(project => project.path))
  return workbench.projects().filter(row => paths.has(row.path))
}

export class PartnerWorkbench {
  constructor(path, { now = () => Date.now() } = {}) {
    this.path = path
    this.now = now
  }

  // The whole document, unknown fields included, so a write keeps what it does not know.
  document() {
    const raw = readOwnedText(this.path)
    return raw === null ? { directories: [] } : parse(raw)
  }

  // Linked projects in the order they were linked; entries this version cannot read are skipped, not dropped.
  projects() {
    return this.document().directories.map(entry).filter(Boolean)
  }

  link({ path, name }) {
    if (typeof path !== 'string' || !isAbsolute(path) || path.length > PROJECT_PATH_MAX_LENGTH) throw new PartnerError('invalid-project', '项目路径无效')
    if (typeof name !== 'string' || !name.trim()) throw new PartnerError('invalid-project', '项目名称不能为空')
    const document = this.document()
    if (document.directories.some(row => row?.path === path)) return this.projects()
    const next = { ...document, directories: [...document.directories, { path, name: [...name.trim()].slice(0, PROJECT_NAME_MAX_LENGTH).join(''), addedAt: new Date(this.now()).toISOString() }] }
    writeTextAtomic(this.path, `${JSON.stringify(next, null, 2)}\n`)
    return this.projects()
  }

  unlink(path) {
    const document = this.document()
    const directories = document.directories.filter(row => row?.path !== path)
    if (directories.length !== document.directories.length) writeTextAtomic(this.path, `${JSON.stringify({ ...document, directories }, null, 2)}\n`)
    return this.projects()
  }
}
