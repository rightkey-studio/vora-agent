// Read-only scan of the skills on this computer: each Agent's global folder and
// the projects under the configured roots. It writes nothing and never runs
// anything inside a skill. Runs in a worker (scan-worker.js): walking the
// project roots is synchronous and takes seconds.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { hostname } from 'node:os'
import path from 'node:path'
import { AGENTS, HOME, LOCK, full, tilde } from './paths.js'

const SKIP = new Set(['node_modules', '.git', 'target', 'dist', 'build', '.next', 'vendor', '.venv', 'venv', '.worktrees', 'worktrees'])
export const SCRIPT = /\.(sh|py|m?js|ts|rb|command|ps1)$/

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

// git is asked once per repository: its remote, and which SKILL.md files are committed.
function gitInfo(repos, dir) {
  let top = dir
  while (!fs.existsSync(path.join(top, '.git'))) {
    const up = path.dirname(top)
    if (up === top || top === HOME) return null
    top = up
  }
  if (!repos.has(top)) {
    const run = (...args) => {
      try { return execFileSync('git', ['-C', top, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8, windowsHide: true }).trim() }
      catch { return '' } // Not a usable repository: the skill is shown as untracked.
    }
    repos.set(top, {
      remote: run('remote', 'get-url', 'origin').replace(/^.*github\.com[:/]/, '').replace(/\.git$/, ''),
      files: new Set(run('-c', 'core.quotepath=off', 'ls-files', '--', 'SKILL.md', '*/SKILL.md').split(/\r?\n/)),
    })
  }
  const repo = repos.get(top)
  return { top: tilde(top), remote: repo.remote, tracked: repo.files.has(path.relative(top, path.join(dir, 'SKILL.md')).replaceAll('\\', '/')) }
}

// A fingerprint of the whole folder, to tell whether two copies really are the same.
function fingerprint(dir) {
  const files = []
  const walk = (d, depth) => {
    if (depth > 6) return
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.DS_Store' || SKIP.has(e.name) || e.name === '__pycache__') continue
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p, depth + 1)
      else if (e.isFile()) files.push(p)
    }
  }
  walk(dir, 0)
  files.sort()
  const hash = createHash('sha1')
  let bytes = 0, scripts = 0
  for (const f of files) {
    const s = fs.statSync(f)
    bytes += s.size
    if (SCRIPT.test(f)) scripts++
    hash.update(path.relative(dir, f).replaceAll('\\', '/') + '\0')
    hash.update(s.size < 2e6 ? fs.readFileSync(f) : String(s.size))
  }
  return { hash: hash.digest('hex').slice(0, 10), files: files.length, bytes, scripts }
}

// Relations between skills, only where a file gives the evidence:
//   refs   other skills the body names
//   parent the skill this one sits inside, or the entry of its family
//   family the family's entry skill, else the shared name prefix
export function relate(list, textOf) {
  const byName = new Map(list.map((s) => [s.name.toLowerCase(), s]))
  const prefix = (s) => s.name.toLowerCase().split('-')[0]
  for (const s of list) {
    const refs = new Set(), me = s.name.toLowerCase(), text = textOf(s).toLowerCase()
    for (const m of text.matchAll(/[a-z0-9]+(?:[-:][a-z0-9]+)*/g)) {
      const name = m[0].split(':').pop()
      if (name === me || !byName.has(name)) continue
      // A one-word name (plan, run) is often just a word: it counts next to "skill", or within the family.
      const near = text.slice(m.index + m[0].length, m.index + m[0].length + 8)
      if (name.includes('-') || prefix(byName.get(name)) === prefix(s) || /^`?\s*(skill|技能)/.test(near)) refs.add(byName.get(name).id)
    }
    s.refs = [...refs]
    s.parent = ''
  }
  const groups = new Map()
  for (const s of list) groups.set(prefix(s), [...(groups.get(prefix(s)) || []), s])
  for (const [name, all] of groups) {
    const ids = new Set(all.map((s) => s.id))
    const inside = (s) => s.refs.filter((id) => ids.has(id)).length
    const named = all.find((s) => s.name.toLowerCase() === name)
    const asked = (s) => all.filter((o) => o.refs.includes(s.id)).length
    // The entry holds both ends: it names at least half its family and is the one named most.
    const most = Math.max(...all.map(asked))
    const main = all.filter((s) => all.length > 3 && inside(s) >= (all.length - 1) / 2 && asked(s) === most && most >= 3).sort((a, b) => inside(b) - inside(a))[0]
    const hub = all.length < 2 ? null : named || main || null
    for (const s of all) {
      s.family = hub ? hub.id : name
      if (hub && s !== hub) s.parent = hub.id
    }
  }
  const insidePath = (child, parent) => {
    const c = child.replaceAll('\\', '/'), p = parent.replaceAll('\\', '/').replace(/\/+$/, '')
    return process.platform === 'win32' ? c.toLowerCase().startsWith(p.toLowerCase() + '/') : c.startsWith(p + '/')
  }
  for (const big of list) for (const s of list) {
    if (s === big || big.parent === s.id) continue
    if (s.copies.some((c) => big.copies.some((b) => insidePath(c.path, b.path)))) {
      s.parent = big.id
      s.family = big.id
    }
  }
}

function readLock() {
  try { return JSON.parse(fs.readFileSync(LOCK, 'utf8')).skills || {} }
  catch { return {} } // No install record yet, or one the skills CLI will rewrite.
}

// `prev`, the last result, makes a quick scan: only the Agents' folders are read
// again and the project skills are carried over. Installs and removals use it.
export function scan(prev, { projectRoots }) {
  const copies = new Map(), texts = new Map(), repos = new Map()
  const broken = []
  const lock = readLock()

  const add = (dir, place) => {
    const real = fs.realpathSync(dir)
    if (!copies.has(real)) {
      const text = fs.readFileSync(path.join(real, 'SKILL.md'), 'utf8')
      const meta = frontmatter(text)
      texts.set(tilde(real), text)
      copies.set(real, {
        path: tilde(real), name: meta.name || path.basename(real), description: meta.description || '',
        version: meta.version || '', mtime: fs.statSync(path.join(real, 'SKILL.md')).mtime.toISOString(),
        ...fingerprint(real), git: gitInfo(repos, real), places: [],
      })
    }
    copies.get(real).places.push(place)
  }

  for (const c of prev ? prev.skills.flatMap((s) => s.copies) : []) {
    const places = c.places.filter((p) => p.kind === 'project'), real = full(c.path)
    if (!places.length || !fs.existsSync(path.join(real, 'SKILL.md'))) continue
    texts.set(c.path, fs.readFileSync(path.join(real, 'SKILL.md'), 'utf8'))
    copies.set(real, { ...c, places })
  }
  for (const a of AGENTS) {
    if (!fs.existsSync(a.dir)) continue
    for (const n of fs.readdirSync(a.dir)) {
      if (n.startsWith('.')) continue
      const dir = path.join(a.dir, n)
      let link = false
      try { link = fs.lstatSync(dir).isSymbolicLink() } catch { continue } // Gone between readdir and lstat.
      if (link && !fs.existsSync(dir)) {
        broken.push({ agent: a.id, name: n, path: tilde(dir), target: tilde(fs.readlinkSync(dir)) })
        continue
      }
      if (fs.existsSync(path.join(dir, 'SKILL.md'))) add(dir, { kind: 'agent', agent: a.id, path: tilde(dir), link })
    }
  }
  for (const root of prev ? [] : projectRoots) {
    const walk = (d, depth) => {
      let list
      try { list = fs.readdirSync(d, { withFileTypes: true }) } catch { return } // Unreadable folder: skipped.
      if (depth > 0 && list.some((e) => e.name === 'SKILL.md' && e.isFile())) {
        const project = path.relative(root, d).split(path.sep)[0]
        add(d, { kind: 'project', project, path: tilde(d), link: false })
      }
      if (depth >= 7) return
      for (const e of list) if (e.isDirectory() && !SKIP.has(e.name)) walk(path.join(d, e.name), depth + 1)
    }
    if (fs.existsSync(root)) walk(root, 0)
  }

  const skills = new Map()
  for (const c of copies.values()) {
    if (!skills.has(c.name)) skills.set(c.name, { id: c.name, name: c.name, copies: [] })
    skills.get(c.name).copies.push(c)
  }
  const list = [...skills.values()].map((s) => {
    const rank = (c) => (c.places.some((p) => p.agent === 'claude') ? 0 : c.places.some((p) => p.kind === 'agent') ? 1 : 2)
    s.copies.sort((a, b) => rank(a) - rank(b) || (a.mtime < b.mtime ? 1 : -1))
    const main = s.copies[0]
    return {
      ...s, description: main.description, version: main.version,
      source: main.git?.tracked && main.git.remote ? main.git.remote : lock[path.basename(main.path)]?.source || '',
      agents: [...new Set(s.copies.flatMap((c) => c.places.filter((p) => p.agent).map((p) => p.agent)))],
      projects: [...new Set(s.copies.flatMap((c) => c.places.filter((p) => p.project).map((p) => p.project)))],
      variants: new Set(s.copies.map((c) => c.hash)).size,
    }
  })
  list.sort((a, b) => a.name.localeCompare(b.name))
  relate(list, (s) => texts.get(s.copies[0].path))
  return { scannedAt: new Date().toISOString(), host: hostname(), skills: list, broken }
}
