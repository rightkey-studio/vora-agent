// Update check: compare every local copy with its upstream. Read-only: it changes no skill and never fetches
// inside the person's own repositories. Upstream listings go to bare cache repositories under the map's data
// folder, as directory listings without file contents.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { HOME, LOCK, full } from './paths.js'

const ENV = () => ({ ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/true', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_SSH_COMMAND: 'ssh -oBatchMode=yes -oConnectTimeout=10' })
const git = (dir, ...args) => new Promise((ok, fail) => {
  execFile('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 2e8, timeout: 120000, env: ENV(), windowsHide: true }, (e, out, err) => (e ? fail(new Error(gitProblem(e, err))) : ok(out)))
})
// What went wrong, in words a person can act on; git's own message stays out of the interface.
function gitProblem(error, stderr) {
  if (error.killed) return '上游响应太慢，稍后再查'
  if (/not found|Authentication|could not read|Permission denied/i.test(stderr)) return '找不到上游仓库，或者没有权限'
  return '连不上上游仓库，检查网络后再查'
}
const quiet = (p) => p.then((v) => v.trim(), () => '')

// Three listings (file name -> content hash): local, the version installed or last pulled, upstream now.
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)
export function judge(local, base, remote) {
  if (!remote?.size) return { state: 'gone' }
  if (same(local, remote)) return { state: 'current' }
  const diff = {
    changed: [...remote].filter(([k, v]) => local.has(k) && local.get(k) !== v).length,
    added: [...remote.keys()].filter((k) => !local.has(k)).length,
    removed: [...local.keys()].filter((k) => !remote.has(k)).length,
  }
  if (base && same(base, remote)) return { state: 'ahead', ...diff }
  return { state: 'behind', edited: base ? !same(local, base) : null, ...diff }
}

async function tree(dir, rev, sub) {
  const pre = sub && sub !== '.' ? sub.replace(/\/*$/, '/') : '', out = new Map()
  for (const line of (await git(dir, 'ls-tree', '-r', '-z', rev, ...(pre ? ['--', pre] : []))).split('\0')) {
    const m = line.match(/^\d+ \w+ (\w+)\t([\s\S]+)$/); if (m) out.set(m[2].slice(pre.length), m[1])
  }
  return out
}
function disk(dir) {
  const out = new Map()
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { if (e.name !== '.git') walk(p); } else if (e.isFile()) out.set(path.relative(dir, p).split(path.sep).join('/'), fs.readFileSync(p))
  } }
  walk(dir); return out
}
// Files the installers skip themselves are not a difference.
const trim = (map) => new Map([...map].filter(([k]) => !/(^|\/)(\.DS_Store|metadata\.json|__pycache__\/.*)$/.test(k)))
const blob = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex')
const blobs = (files) => new Map([...files].map(([k, v]) => [k, blob(v)]))
export function digest(files) {
  const h = createHash('sha256')
  for (const k of [...files.keys()].sort()) h.update(k).update('\0').update(files.get(k)).update('\0')
  return 'sha256:' + h.digest('hex')
}

// Files upstream has and the local body already refers to, but that are missing here: the install was
// incomplete. The skills CLI skips a file whose download fails without saying so.
export function missing(files, remote) {
  const text = [...files].filter(([k]) => /\.md$/i.test(k)).map(([, v]) => v).join('\n')
  return [...remote.keys()].filter((k) => !files.has(k) && k.includes('/') && text.includes(path.posix.basename(k))).length
}

async function head(url) {
  const out = await git(HOME, 'ls-remote', '--symref', url, 'HEAD')
  const sha = out.match(/^([0-9a-f]{40,})\tHEAD/m)?.[1]; if (!sha) throw new Error('远程仓库是空的')
  return { sha, branch: out.match(/^ref: refs\/heads\/(\S+)\tHEAD/m)?.[1] || '' }
}
async function store(cache, url, sha) {
  const dir = path.join(cache, createHash('sha1').update(url).digest('hex').slice(0, 16) + '.git')
  if (!fs.existsSync(path.join(dir, 'HEAD'))) { fs.mkdirSync(dir, { recursive: true }); await git(dir, 'init', '-q', '--bare'); await git(dir, 'remote', 'add', 'origin', url); }
  if (!(await quiet(git(dir, 'cat-file', '-t', sha)))) await git(dir, 'fetch', '-q', '--no-tags', '--depth', '1', '--filter=blob:none', 'origin', sha)
  return dir
}

// Committed to a git repository.
async function fromRepo(top, copies, cache) {
  const dir = full(top), url = (await git(dir, 'remote', 'get-url', 'origin')).trim()
  const { sha, branch } = await head(url)
  const has = await quiet(git(dir, 'cat-file', '-t', sha))
  const where = has ? dir : await store(cache, url, sha)
  const base = await quiet(git(dir, 'merge-base', 'HEAD', has ? sha : 'refs/remotes/origin/' + branch)) || 'HEAD'
  const on = await quiet(git(dir, 'branch', '--show-current'))
  const clean = !(await git(dir, 'status', '--porcelain', '--untracked-files=no')).trim() && !Number(await quiet(git(dir, 'rev-list', '--count', base + '..HEAD')))
  return Promise.all(copies.map(async (c) => {
    const sub = path.relative(dir, full(c.path)).replaceAll('\\', '/') || '.'
    const r = judge(await tree(dir, 'HEAD', sub), await tree(dir, base, sub), await tree(where, sha, sub))
    if (r.state === 'gone' && !(await tree(dir, base, sub)).size) r.state = 'ahead'; // Written here and not pushed yet.
    if (await quiet(git(dir, 'status', '--porcelain', '--', sub))) r.edited = true
    // A pull command only when it fast-forwards; anything else needs a person to merge.
    return { ...r, kind: 'repo', top, branch, pull: clean && on === branch }
  }))
}
// Installed by the skills CLI from GitHub.
async function fromGit(url, list, cache) {
  const { sha } = await head(url), dir = await store(cache, url, sha)
  return Promise.all(list.map(async ({ copy, entry }) => {
    const files = trim(disk(full(copy.path))), local = blobs(files), remote = trim(await tree(dir, sha, path.posix.dirname(entry.skillPath)))
    let base = null
    if (/^[0-9a-f]{40}$/.test(entry.skillFolderHash)) try {
      if (!(await quiet(git(dir, 'cat-file', '-t', entry.skillFolderHash)))) await git(dir, 'fetch', '-q', '--no-tags', '--filter=blob:none', 'origin', entry.skillFolderHash)
      base = trim(await tree(dir, entry.skillFolderHash))
    } catch { /* The installed version is gone upstream: whether the copy was edited stays unknown. */ }
    return { ...judge(local, base, remote), missing: missing(files, remote), kind: 'cli' }
  }))
}
// Installed by the skills CLI from a website (well-known index), such as Lark.
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!res.ok) throw new Error(`${new URL(url).host} 返回 ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}
async function pool(list, size, run) {
  const out = []; let at = 0
  await Promise.all(Array.from({ length: size }, async () => { while (at < list.length) { const i = at++; out[i] = await run(list[i]); } }))
  return out
}
async function fromSite(root, list) {
  if (!root.startsWith('https://')) throw new Error('来源不是 https 地址')
  const index = JSON.parse(await get(root + 'index.json')).skills
  if (!Array.isArray(index)) throw new Error('目录格式认不出来')
  return pool(list, 4, async ({ copy, entry, name }) => {
    const item = index.find((s) => s.name === name)
    if (!item) return { state: 'gone', kind: 'site' }
    const one = (f) => get(root + name + '/' + f.split('/').map(encodeURIComponent).join('/'))
    try {
      const files = new Map(await pool(item.files, 4, async (f) => [f, await one(f)]))
      const local = trim(disk(full(copy.path)))
      // Sites occasionally serve a wrong body: a file that differs is fetched again and the second answer counts.
      await pool(item.files.filter((f) => local.has(f) && !local.get(f).equals(files.get(f))), 2, async (f) => files.set(f, await one(f)))
      const remote = trim(files), was = entry.wellKnownDigest
      const base = digest(local) === was ? local : digest(files) === was ? remote : null
      return { ...judge(blobs(local), base && blobs(base), blobs(remote)), missing: missing(local, remote), kind: 'site' }
    } catch (e) { return { state: 'failed', kind: 'site', why: e.message }; }
  })
}

export async function check(scan, cache, tick = () => {}) {
  let lock = {}
  try { lock = JSON.parse(fs.readFileSync(LOCK, 'utf8')).skills || {}; } catch { /* No install record. */ }
  const jobs = new Map(), put = (key, run, item) => { if (!jobs.has(key)) jobs.set(key, { run, items: [] }); jobs.get(key).items.push(item); }
  for (const copy of scan.skills.flatMap((s) => s.copies)) {
    const norm = copy.path.replaceAll('\\', '/'), name = path.posix.basename(norm)
    const entry = path.posix.dirname(norm) === '~/.agents/skills' && Object.hasOwn(lock, name) ? lock[name] : null
    if (copy.git?.tracked) { if (copy.git.remote) put('repo ' + copy.git.top, (l) => fromRepo(copy.git.top, l.map((i) => i.copy), cache), { copy }); }
    else if (entry?.sourceType === 'github') put('git ' + entry.sourceUrl, (l) => fromGit(entry.sourceUrl, l, cache), { copy, entry })
    else if (entry?.sourceType === 'well-known') { const root = entry.sourceUrl.replace(/[^/]+\/SKILL\.md$/i, ''); put('site ' + root, (l) => fromSite(root, l), { copy, entry, name }); }
  }
  const items = {}; let done = 0; tick(0, jobs.size)
  await pool([...jobs.values()], 6, async ({ run, items: list }) => {
    let out; try { out = await run(list); } catch (e) { out = list.map(() => ({ state: 'failed', why: e.message })); }
    // The fingerprint at check time: once the local files change, the result no longer applies.
    list.forEach((it, i) => { items[it.copy.path] = { ...out[i], hash: it.copy.hash }; })
    tick(++done, jobs.size)
  })
  return { checkedAt: new Date().toISOString(), items }
}

// A skill can have several copies: the installed ones decide, project copies only when none is installed.
const ORDER = ['behind', 'gone', 'failed', 'ahead', 'current']
export function sum(skill, items) {
  const ups = skill.copies.map((c) => ({ c, u: items[c.path] })).filter(({ c, u }) => u && u.hash === c.hash)
  const on = ups.filter(({ c }) => c.places.some((p) => p.agent)), use = on.length ? on : ups
  return ORDER.find((s) => use.some(({ u }) => u.state === s)) || ''
}
