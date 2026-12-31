// Read-only scan of the folders skills are kept in. It writes nothing and never runs anything inside a skill. Runs in a
// worker (scan-worker.js): walking a project is synchronous and can take seconds.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const SKIP = new Set(['node_modules', '.git', 'target', 'dist', 'build', '.next', 'vendor', '.venv', 'venv', '__pycache__', '.worktrees', 'worktrees'])
const DEPTH = 7
export const FILE = 'SKILL.md'

/**
 * A folder skills are kept in.
 * @typedef {object} SkillHome
 * @property {string} id
 * @property {'agent' | 'partner' | 'project' | 'app'} kind - a tool's own folder, a partner's, a project they may lie anywhere in, or what came with the app.
 * @property {string} name
 * @property {string} [ownerId] - the partner or the project.
 * @property {string} dir
 * @property {string[]} [only] - the skill folders themselves, where not everything in `dir` is one.
 */

/**
 * @typedef {object} Skill
 * @property {string} name - of its folder, which is what it is called by.
 * @property {string} description
 * @property {string} dir - where it stands in its home.
 * @property {string} real - where its files are; differs from `dir` for a link.
 * @property {string} hash - of all its files, to tell whether two copies are the same.
 * @property {number} files
 * @property {string} modified
 * @property {('differs' | 'undescribed')[]} problems
 * @property {string[]} others - the homes that keep one of the same name with other content.
 */

export function frontmatter(text) {
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!block) return {}
  const out = {}
  const lines = block[1].split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([\w-]+):\s*(.*)$/)
    if (!kv) continue
    let value = kv[2].trim()
    if (/^[>|][+-]?$/.test(value) || value === '') {
      const rest = []
      while (i + 1 < lines.length && /^\s+\S|^\s*$/.test(lines[i + 1])) rest.push(lines[++i].trim())
      value = rest.join(' ').trim()
    }
    out[kv[1]] = value.replace(/^(["'])([\s\S]*)\1$/, '$2')
  }
  return out
}

function filesIn(dir, depth = 0) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.DS_Store' || SKIP.has(entry.name)) return []
    const at = path.join(dir, entry.name)
    return entry.isDirectory() ? depth < DEPTH ? filesIn(at, depth + 1) : [] : entry.isFile() ? [at] : []
  })
}

function fingerprint(dir) {
  const files = filesIn(dir).sort(), hash = createHash('sha256')
  for (const file of files) {
    const { size } = fs.statSync(file)
    hash.update(path.relative(dir, file).replaceAll('\\', '/') + '\0').update(size < 2e6 ? fs.readFileSync(file) : String(size))
  }
  return { hash: hash.digest('hex'), files: files.length }
}

function read(dir) {
  const real = fs.realpathSync(dir), file = path.join(real, FILE)
  const { description = '' } = frontmatter(fs.readFileSync(file, 'utf8'))
  return { name: path.basename(dir), description, dir, real, ...fingerprint(real), modified: fs.statSync(file).mtime.toISOString() }
}

// Entries of a folder that cannot be read are left out; the rest is still worth showing.
function entries(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }) } catch { return [] } }

function inside(dir, depth = 0) {
  const list = entries(dir)
  return [
    ...(depth && list.some(entry => entry.name === FILE && entry.isFile()) ? [dir] : []),
    ...(depth < DEPTH ? list.filter(entry => entry.isDirectory() && !SKIP.has(entry.name)).flatMap(entry => inside(path.join(dir, entry.name), depth + 1)) : []),
  ]
}

function look(home) {
  const at = home.only ?? (home.kind === 'project' ? inside(home.dir) : entries(home.dir).filter(entry => !entry.name.startsWith('.')).map(entry => path.join(home.dir, entry.name)))
  const skills = [], broken = []
  for (const dir of at) {
    // A link whose target is gone; anything else without a SKILL.md is no skill.
    if (!fs.existsSync(dir)) { if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) broken.push({ name: path.basename(dir), dir, target: fs.readlinkSync(dir) }) }
    else if (fs.existsSync(path.join(dir, FILE))) { try { skills.push(read(dir)) } catch { continue /* Changed under the scan, or not readable. */ } }
  }
  return { ...home, skills: skills.sort((a, b) => a.name.localeCompare(b.name)), broken }
}

/**
 * @param {SkillHome[]} homes
 * @returns {(SkillHome & { skills: Skill[], broken: { name: string, dir: string, target: string }[] })[]} those that hold something.
 */
export function scan(homes) {
  const found = homes.map(look).filter(home => home.skills.length || home.broken.length)
  const named = Map.groupBy(found.flatMap(home => home.skills.map(skill => ({ home: home.id, skill }))), ({ skill }) => skill.name)
  return found.map(home => ({ ...home, skills: home.skills.map(skill => {
    const others = [...new Set(named.get(skill.name).filter(other => other.home !== home.id && other.skill.hash !== skill.hash).map(other => other.home))]
    return { ...skill, others, problems: [...(others.length ? ['differs'] : []), ...(skill.description.trim() ? [] : ['undescribed'])] }
  }) }))
}
