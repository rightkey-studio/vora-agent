// Install, uninstall, restore. Two guarantees:
//   removal only moves things into the map's trash, never deletes them, so they can always come back
//   an install first gathers and checks everything in a staging folder and only then puts it in place, never half.
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { AGENTS, LOCK, pathKey, samePath, tilde } from './paths.js'
import { SCRIPT, frontmatter } from './scan.js'
import { digest } from './updates.js'

const root = (id) => { const a = AGENTS.find((x) => x.id === id); if (!a) throw new Error('没有这个 Agent'); return a.dir }
const agentName = (id) => AGENTS.find((a) => a.id === id).name
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false })
const safe = (n) => { if (!/^[\p{L}\p{N}][\p{L}\p{N}_.-]*$/u.test(n)) throw new Error(`名字「${n}」不能用作文件夹名`); return n }

const readLock = () => { try { return JSON.parse(fs.readFileSync(LOCK, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return { version: 3, skills: {} }; throw new Error('安装记录 .skill-lock.json 读不出来，先修好它'); } }
function saveLock(lock) { fs.mkdirSync(path.dirname(LOCK), { recursive: true }); const t = LOCK + '.tmp'; fs.writeFileSync(t, JSON.stringify(lock, null, 2)); fs.renameSync(t, LOCK); }

const WINDOWS = process.platform === 'win32'
// Windows junctions require an absolute target and work without Developer Mode or elevation.
function createLink(target, at) {
  if (WINDOWS) fs.symlinkSync(path.resolve(path.dirname(at), target), at, 'junction')
  else fs.symlinkSync(target, at)
}
function sameLinkTarget(baseDir, a, b) {
  const left = path.resolve(baseDir, a).replace(/[\\/]+$/, '')
  const right = path.resolve(baseDir, b).replace(/[\\/]+$/, '')
  return WINDOWS ? left.toLowerCase() === right.toLowerCase() : left === right
}
function moveDir(from, to) {
  try {
    fs.renameSync(from, to)
  } catch (error) {
    if (error?.code !== 'EXDEV') throw error
    fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true })
    fs.rmSync(from, { recursive: true, force: true })
  }
}

// Other links that point straight at a location: moving it away would break them.
function pointing(target) {
  const out = []
  const expected = path.join(fs.realpathSync(path.dirname(target)), path.basename(target))
  for (const a of AGENTS) {
    const dir = a.dir; if (!fs.existsSync(dir)) continue
    for (const n of fs.readdirSync(dir)) {
      const p = path.join(dir, n); if (samePath(p, target) || !stat(p)?.isSymbolicLink()) continue
      if (samePath(path.resolve(fs.realpathSync(dir), fs.readlinkSync(p)), expected)) out.push({ agent: a.id, path: p })
    }
  }
  return out
}

export function makeTrash(data) {
  const dir = path.join(data, 'trash')
  const file = (id) => { if (!/^[\w-]+$/.test(id)) throw new Error('找不到这次移除'); return path.join(dir, id, 'manifest.json'); }

  // `places`: the locations to move away. Links first, then the real folders; a restore goes the other way.
  function take(places, title) {
    const list = [...new Set(places)].map((p) => ({ p, s: stat(p) })).filter((x) => x.s)
    if (!list.length) throw new Error('文件已经不在了，重新扫描试试')
    const going = new Set(list.map((x) => pathKey(x.p)))
    for (const { p } of list) {
      const left = pointing(p).filter((d) => !going.has(pathKey(d.path)))
      if (left.length) throw new Error(`${[...new Set(left.map((d) => agentName(d.agent)))].join('、')} 里的是指向这一份的链接，先移除那边，或者整个卸载`)
    }
    list.sort((a, b) => b.s.isSymbolicLink() - a.s.isSymbolicLink())
    const id = new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + randomUUID().slice(0, 8), box = path.join(dir, id)
    fs.mkdirSync(box, { recursive: true })
    const lock = readLock(), entry = { id, at: new Date().toISOString(), title, items: [], lock: {} }
    const save = () => fs.writeFileSync(path.join(box, 'manifest.json'), JSON.stringify(entry, null, 2))
    list.forEach(({ p, s }, i) => {
      const name = path.basename(p), item = s.isSymbolicLink() ? { path: p, link: fs.readlinkSync(p) } : { path: p, stored: `${i}-${name}` }
      if (item.stored && samePath(path.dirname(p), root('agents')) && Object.hasOwn(lock.skills || {}, name)) entry.lock[name] = lock.skills[name]
      entry.items.push(item); save(); // Recorded before it moves, so an interrupted removal can still be restored.
      if (item.link) fs.unlinkSync(p); else moveDir(p, path.join(box, item.stored))
    })
    if (Object.keys(entry.lock).length) { for (const n of Object.keys(entry.lock)) delete lock.skills[n]; saveLock(lock); }
    return id
  }

  // For an update: the old version goes to the trash and its place is free for the new one.
  function swap(at, name, old) {
    if (stat(at).isSymbolicLink()) throw new Error(`${name} 是指向别处的链接，请到原来的位置更新`)
    const id = new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + randomUUID().slice(0, 8), box = path.join(dir, id)
    fs.mkdirSync(box, { recursive: true })
    fs.writeFileSync(path.join(box, 'manifest.json'), JSON.stringify({ id, at: new Date().toISOString(), title: `${name} 更新前的版本`, swap: name, items: [{ path: at, stored: name }], lock: old ? { [name]: old } : {} }, null, 2))
    moveDir(at, path.join(box, name))
    return id
  }

  function list() {
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir).sort().reverse().flatMap((id) => {
      try { const e = JSON.parse(fs.readFileSync(path.join(dir, id, 'manifest.json'), 'utf8')); return [{ id, at: e.at, title: e.title, places: e.items.map((i) => tilde(i.path)) }]; } catch { return []; }
    })
  }

  function restore(id) {
    const f = file(id); if (!fs.existsSync(f)) throw new Error('这次移除已经恢复过了')
    const entry = JSON.parse(fs.readFileSync(f, 'utf8'))
    // Going back to an old version: the current one goes to the trash first, the two swap.
    if (entry.swap && stat(entry.items[0].path)) swap(entry.items[0].path, entry.swap, readLock().skills?.[entry.swap])
    const back = entry.items.filter((i) => (i.stored ? fs.existsSync(path.join(dir, id, i.stored)) : true))
    const taken = back.filter((i) => stat(i.path) && !(i.link && stat(i.path).isSymbolicLink() && sameLinkTarget(path.dirname(i.path), fs.readlinkSync(i.path), i.link)))
    if (taken.length) throw new Error(`${tilde(taken[0].path)} 已经有同名的了，先把它移除再恢复`)
    for (const i of back.filter((x) => x.stored)) { fs.mkdirSync(path.dirname(i.path), { recursive: true }); moveDir(path.join(dir, id, i.stored), i.path); }
    for (const i of back.filter((x) => x.link)) if (!stat(i.path)) { fs.mkdirSync(path.dirname(i.path), { recursive: true }); createLink(i.link, i.path); }
    if (Object.keys(entry.lock).length) { const lock = readLock(); lock.skills = { ...lock.skills, ...entry.lock }; saveLock(lock); }
    fs.rmSync(path.join(dir, id), { recursive: true }); // Everything is back; only the manifest is left.
  }
  return { take, swap, list, restore }
}

// Install into another Agent: a link, the real folder stays where it is.
export function link(real, agent, name) {
  const dir = root(agent), at = path.join(dir, safe(name)), now = stat(at)
  if (now && !(now.isSymbolicLink() && !fs.existsSync(at))) throw new Error(`${agentName(agent)} 里已经有同名的 ${name}`)
  if (!fs.existsSync(path.join(real, 'SKILL.md'))) throw new Error('原文件已经不在了，重新扫描试试')
  if (now) fs.unlinkSync(at); // A broken old link.
  fs.mkdirSync(dir, { recursive: true })
  createLink(WINDOWS ? fs.realpathSync(real) : path.relative(fs.realpathSync(dir), real), at)
}

// Understood sources: owner/repo, owner/repo@skill, a GitHub link (with a folder), a website, or a whole `npx skills add` command.
export function parse(input) {
  const words = input.trim().split(/\s+/), only = []
  let src = words[0] || ''
  const add = words.indexOf('add')
  if (/^(npx|bunx|pnpm|yarn|skills)$/.test(src) && add > 0) {
    const rest = words.slice(add + 1); src = rest.find((w) => !w.startsWith('-')) || ''
    const s = rest.findIndex((w) => w === '--skill' || w === '-s')
    if (s >= 0) for (const w of rest.slice(s + 1)) { if (w.startsWith('-')) break; only.push(w.replace(/^["']|["']$/g, '')); }
  } else if (words.length > 1) throw new Error('认不出这个来源，一次填一个仓库或网址')
  src = src.replace(/^["']|["']$/g, '').replace(/^github\.com\//, 'https://github.com/')
  let m = src.match(/^([\w-]+\/[\w.-]+?)(?:\.git)?(?:@([\w.-]+))?$/)
  if (m) return { type: 'github', repo: m[1], sub: '', ref: '', only: m[2] ? [m[2]] : only }
  m = src.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*?))?)?\/?(?:[?#].*)?$/)
  if (m) return { type: 'github', repo: m[1], ref: m[2] || '', sub: decodeURIComponent(m[3] || '').replace(/\/?SKILL\.md$/, ''), only }
  if (/^https:\/\/[^/]+/.test(src) && !/^https:\/\/([\w.-]+\.)?github\.com/.test(src)) return { type: 'site', base: src.replace(/[?#].*$/, '').replace(/\/(\.well-known\/.*)?$/, ''), only }
  throw new Error('认不出这个来源，填 owner/repo、GitHub 链接，或提供 skill 的网址')
}

const ENV = () => ({ ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/true', GIT_LFS_SKIP_SMUDGE: '1', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes -oConnectTimeout=10' })
const git = (dir, args, input) => new Promise((ok, fail) => {
  const c = execFile('git', ['-C', dir, '-c', 'core.symlinks=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', maxBuffer: 2e8, timeout: 300000, env: ENV(), windowsHide: true }, (e, out, err) => (e ? fail(new Error(/not found|Authentication|could not read|Permission denied/i.test(err) ? '找不到这个仓库，或者没有权限' : '下载没完成，检查网络后重试')) : ok(out)))
  if (input != null) c.stdin.end(input)
})

// Ask for all these files at once; otherwise checkout sends one request per file and hundreds of files take minutes.
// noop: the remote must not learn we hold this commit, or it assumes we hold the files too and sends none.
async function grab(dir, files) {
  const ids = [...new Set(files.filter((f) => f.mode !== '160000').map((f) => f.id))]
  if (ids.length) await git(dir, ['-c', 'fetch.negotiationAlgorithm=noop', 'fetch', '-q', '--no-tags', '--no-write-fetch-head', '--filter=blob:none', '--stdin', 'origin'], ids.join('\n') + '\n')
}

async function fetchOk(url) {
  for (let i = 0; ; i++) {
    let hard
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (res.ok) return Buffer.from(await res.arrayBuffer())
      hard = res.status === 404 || res.status === 403
    } catch { /* Network trouble: retried. */ }
    if (hard || i >= 5) throw Object.assign(new Error(`${new URL(url).host} 上的 ${path.posix.basename(new URL(url).pathname)} 下载失败`), { hard })
    await new Promise((r) => setTimeout(r, 400 * 2 ** i))
  }
}
const inside = (f) => typeof f === 'string' && f && !path.posix.isAbsolute(f) && !f.includes('\\') && !f.split('/').some((x) => x === '..' || x === '' || x === '.git')

// A repository often copies a skill into .claude, .agents and so on; only the canonical one is kept.
const rankDir = (d) => (/^skills(\/|$)/.test(d) ? 0 : d === '' ? 1 : d.startsWith('.') || d.includes('/.') ? 3 : 2)

export async function probe(input, data) {
  const src = typeof input === 'string' ? parse(input) : input, stage = path.join(data, 'staging', randomUUID())
  fs.mkdirSync(stage, { recursive: true })
  try {
    let found
    if (src.type === 'github') {
      const url = `https://github.com/${src.repo}.git`, dir = path.join(stage, 'repo'); fs.mkdirSync(dir)
      await git(dir, ['init', '-q']); await git(dir, ['remote', 'add', 'origin', url])
      if (src.ref) { const h = await git(dir, ['ls-remote', '--symref', 'origin', 'HEAD']); if (!h.includes(`refs/heads/${src.ref}\t`)) throw new Error('只能从默认分支安装，去掉链接里的分支再试'); }
      await git(dir, ['fetch', '-q', '--no-tags', '--depth', '1', '--filter=blob:none', 'origin', 'HEAD'])
      await git(dir, ['update-ref', 'HEAD', 'FETCH_HEAD'])
      const files = (await git(dir, ['ls-tree', '-r', '-z', 'HEAD'])).split('\0').map((l) => l.match(/^(\d+) \w+ (\w+)\t([\s\S]+)$/)).filter(Boolean).map((m) => ({ mode: m[1], id: m[2], path: m[3] }))
      const heads = files.filter((f) => /(^|\/)SKILL\.md$/.test(f.path) && f.mode !== '120000' && (!src.sub || f.path.startsWith(src.sub.replace(/\/$/, '') + '/')) && !/(^|\/)node_modules\//.test(f.path))
      if (!heads.length) throw new Error('这里面没有 SKILL.md，不是 skill 仓库')
      await grab(dir, heads)
      await git(dir, ['checkout', '-q', 'HEAD', '--pathspec-from-file=-', '--pathspec-file-nul'], heads.map((h) => ':(literal)' + h.path).join('\0'))
      found = heads.map((h) => {
        const sub = h.path === 'SKILL.md' ? '' : path.posix.dirname(h.path), meta = frontmatter(fs.readFileSync(path.join(dir, h.path), 'utf8'))
        const mine = files.filter((f) => !sub || f.path.startsWith(sub + '/'))
        return { name: meta.name || path.posix.basename(sub) || src.repo.split('/')[1], description: meta.description || '', sub, all: mine, files: mine.length, scripts: mine.filter((f) => SCRIPT.test(f.path)).length, linked: mine.some((f) => f.mode === '120000' || f.mode === '160000') }
      }).sort((a, b) => rankDir(a.sub) - rankDir(b.sub) || a.sub.length - b.sub.length)
      const seen = new Set(); found = src.exact ? found.filter((f) => f.sub === src.sub).map((f) => ({ ...f, name: src.exact })) : found.filter((f) => !seen.has(f.name) && seen.add(f.name))
      if (!found.length) throw new Error('上游已经没有这个 skill 了')
    } else {
      let index = null
      for (const p of ['/.well-known/agent-skills/', '/.well-known/skills/']) {
        try { const x = JSON.parse(await fetchOk(src.base + p + 'index.json')); if (Array.isArray(x.skills) && x.skills.some((s) => Array.isArray(s.files))) { index = x.skills; src.root = src.base + p; break; } } catch { /* Not here: try the next well-known location. */ }
      }
      if (!index) throw new Error('这个网站没有提供 skill 目录')
      found = index.filter((s) => typeof s.name === 'string' && /^[\w.-]+$/.test(s.name) && Array.isArray(s.files) && s.files.every(inside) && s.files.includes('SKILL.md'))
        .map((s) => ({ name: s.name, description: String(s.description || ''), list: [...new Set(s.files)], files: s.files.length, scripts: s.files.filter((f) => SCRIPT.test(f)).length }))
    }
    if (src.only.length && !src.only.includes('*')) { found = found.filter((f) => src.only.includes(f.name)); if (!found.length) throw new Error(`来源里没有 ${src.only.join('、')}`); }
    return { src, stage, found: found.sort((a, b) => a.name.localeCompare(b.name)) }
  } catch (e) { fs.rmSync(stage, { recursive: true, force: true }); throw e; }
}

function walk(dir, out = []) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
// Gather one skill in the staging folder; returns the folder and the install record to write.
async function prepare(job, item) {
  const out = path.join(job.stage, 'ready', safe(item.name)), now = new Date().toISOString()
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.dirname(out), { recursive: true })
  if (job.src.type === 'github') {
    if (item.linked) throw new Error(`${item.name} 里有符号链接或子仓库，装不完整`)
    const dir = path.join(job.stage, 'repo')
    await grab(dir, item.all)
    await git(dir, ['checkout', '-q', 'HEAD', '--', item.sub ? ':(literal)' + item.sub : '.'])
    fs.cpSync(path.join(dir, item.sub), out, { recursive: true, filter: (s) => path.basename(s) !== '.git' })
    if (walk(out).length !== item.files) throw new Error(`${item.name} 没有下载完整，重试一次`)
    const hash = (await git(dir, ['rev-parse', item.sub ? `HEAD:${item.sub}` : 'HEAD^{tree}'])).trim()
    return { out, record: { source: job.src.repo, sourceType: 'github', sourceUrl: `https://github.com/${job.src.repo}.git`, skillPath: path.posix.join(item.sub, 'SKILL.md'), skillFolderHash: hash, installedAt: now, updatedAt: now } }
  }
  const files = new Map(); let at = 0
  await Promise.all([0, 1].map(async () => { while (at < item.list.length) { const f = item.list[at++]; files.set(f, await fetchOk(job.src.root + item.name + '/' + f.split('/').map(encodeURIComponent).join('/'))); } }))
  if (!/^---\r?\n/.test(files.get('SKILL.md').toString('utf8', 0, 8))) throw new Error(`${item.name} 的 SKILL.md 内容不对，没有安装`)
  for (const [f, b] of files) { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); }
  return { out, record: { source: new URL(job.src.base).host, sourceType: 'well-known', sourceUrl: job.src.root + item.name + '/SKILL.md', skillFolderHash: '', sourceBaseUrl: job.src.base, wellKnownDigest: digest(files), installedAt: now, updatedAt: now } }
}

// The real folder goes to the shared folder, each chosen Agent gets a link. `replace` is for updates: the old version goes to the trash.
export async function install(job, names, agents, { replace = false, trash, tick = () => {} } = {}) {
  const items = names.map((n) => { const f = job.found.find((x) => x.name === n); if (!f) throw new Error(`来源里没有 ${n}`); return f; })
  const links = agents.filter((a) => a !== 'agents'); links.forEach(root)
  if (!replace) for (const { name } of items) for (const a of ['agents', ...links]) { const p = path.join(root(a), safe(name)); if (fs.existsSync(p)) throw new Error(`${agentName(a)} 里已经有同名的 ${name}`); }
  const ready = []; tick(0, items.length)
  for (const i of items) { ready.push({ i, ...(await prepare(job, i)) }); tick(ready.length, items.length); }
  // Every file is here: only now are the local folders touched.
  fs.mkdirSync(root('agents'), { recursive: true })
  const undo = []
  for (const { i, out, record } of ready) {
    const at = path.join(root('agents'), i.name), tmp = path.join(root('agents'), `.${i.name}.new`)
    fs.rmSync(tmp, { recursive: true, force: true }); fs.cpSync(out, tmp, { recursive: true })
    const lock = readLock(), old = lock.skills?.[i.name]
    if (replace && stat(at)) undo.push(trash.swap(at, i.name, old))
    else if (stat(at)) fs.unlinkSync(at)
    fs.renameSync(tmp, at)
    lock.skills = { ...lock.skills, [i.name]: { ...record, installedAt: old?.installedAt || record.installedAt } }; saveLock(lock)
    for (const a of links) link(at, a, i.name)
  }
  return { paths: ready.map(({ i }) => path.join(root('agents'), i.name)), undo }
}
export const drop = (job) => fs.rmSync(job.stage, { recursive: true, force: true })
