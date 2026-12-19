// The map's Host state: scan cache, marks, update results and the trash, all in
// the plugin's data folder. Reads come from the cached scan; anything that moves
// files runs one at a time.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { OWNERS, PURPOSES, classify } from './classify.js'
import { drop, install, link, makeTrash, probe } from './manage.js'
import { AGENTS, DATA, LOCK, full, pathKey, readSettings, samePath, tilde } from './paths.js'
import { check, sum } from './updates.js'

function resolveWorkerUrl() {
  const url = new URL('./scan-worker.js', import.meta.url)
  if (url.protocol !== 'file:') return url
  const filePath = fileURLToPath(url)
  const marker = `${path.sep}app.asar${path.sep}`
  if (filePath.includes(marker)) {
    const unpacked = filePath.replace(marker, `${path.sep}app.asar.unpacked${path.sep}`)
    if (fs.existsSync(unpacked)) return pathToFileURL(unpacked)
  }
  return url
}

export class SkillMapError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}
const fail = (message) => { throw new SkillMapError('bad-request', message) }

function read(file, fallback) {
  let raw
  try { raw = fs.readFileSync(file, 'utf8') }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error }
  return JSON.parse(raw)
}
function write(file, value) {
  const temp = file + '.tmp'
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n')
  fs.renameSync(temp, file)
}
const clean = (value, max) => String(value).trim().slice(0, max)
const titleOf = (list) => (list.length > 1 ? `${list[0].name} 等 ${list.length} 个` : list[0].name)

// Vora Agent's global layer reads $DSH_HOME/skills and ~/.agents/skills (the skill-filesystem default roots).
// A plugin's own registry view cannot read those folders, so the map answers from where the copies sit.
const VORA_READS = new Set(['vora', 'agents'])

export class SkillMap {
  constructor({ dataDir = DATA } = {}) {
    this.dataDir = dataDir
    this.marksFile = path.join(dataDir, 'marks.json')
    this.cacheFile = path.join(dataDir, 'scan.json')
    this.updatesFile = path.join(dataDir, 'updates.json')
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 })
    fs.rmSync(path.join(dataDir, 'staging'), { recursive: true, force: true }) // Left by an install that did not finish.
    this.trash = makeTrash(dataDir)
    this.workers = new Set()
    this.scanning = null
    this.checking = null
    this.progressValue = null
    this.queue = Promise.resolve()
    this.job = null
    this.closed = false
  }

  close() {
    this.closed = true
    for (const worker of this.workers) worker.terminate()
    if (this.job) drop(this.job)
  }

  runScan(prev) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(resolveWorkerUrl(), { workerData: { prev, options: { projectRoots: readSettings(this.dataDir).projectRoots } } })
      this.workers.add(worker)
      let result = null
      worker.once('message', (value) => { result = value })
      worker.once('error', reject)
      worker.once('exit', () => {
        this.workers.delete(worker)
        if (result) resolve(result)
        else reject(new SkillMapError('interrupted', this.closed ? '技能地图已关闭' : '扫描中断了，再扫描一次'))
      })
    })
  }

  // A quick rescan rereads only the Agents' folders; it waits for a full one in flight.
  rescan(quick) {
    if (quick && this.scanning) return this.scanning.then(() => this.rescan(true))
    this.scanning ||= (async () => {
      try {
        const data = await this.runScan(quick ? read(this.cacheFile, null) : null)
        write(this.cacheFile, data)
        return data
      } finally {
        this.scanning = null
      }
    })()
    return this.scanning
  }

  async cached() {
    return read(this.cacheFile, null) ?? this.rescan()
  }

  // Checking goes online, so one at a time; it rescans first so the comparison uses current local files.
  update() {
    this.checking ||= (async () => {
      try {
        this.progressValue = { done: 0, total: 0 }
        const data = await this.rescan()
        write(this.updatesFile, await check(data, path.join(this.dataDir, 'repos'), (done, total) => { this.progressValue = { done, total } }))
        return data
      } finally {
        this.checking = null
        this.progressValue = null
      }
    })()
    return this.checking
  }

  progress() {
    return this.progressValue
  }

  async view(scan) {
    const marks = read(this.marksFile, {}), ups = read(this.updatesFile, { checkedAt: '', items: {} }), { ownOrgs } = readSettings(this.dataDir)
    const skills = scan.skills.map((s) => {
      const auto = classify(s, ownOrgs)
      const m = Object.hasOwn(marks, s.id) ? marks[s.id] : {}
      const copies = s.copies.map((c) => {
        const u = ups.items[c.path]
        return { ...c, update: u?.hash === c.hash ? u : undefined, vora: c.places.some((p) => VORA_READS.has(p.agent)) }
      })
      return {
        ...s, copies, update: sum(s, ups.items), vora: copies.some((c) => c.vora),
        purpose: m.purpose || auto.purpose, owner: m.owner || auto.owner, tags: m.tags || [], note: m.note || '',
        confirmed: { purpose: !!m.purpose, owner: !!m.owner },
      }
    })
    const uniq = (base, key) => [...new Set([...base, ...skills.map((s) => s[key])])]
    const agents = AGENTS.map(({ id, name, dir }) => ({ id, name, dir: tilde(dir), here: fs.existsSync(path.dirname(dir)) }))
    return { ...scan, agents, checkedAt: ups.checkedAt, skills, purposes: uniq(PURPOSES, 'purpose'), owners: uniq(OWNERS, 'owner') }
  }

  async map() { return this.view(await this.cached()) }
  async scan() { return this.view(await this.rescan()) }
  async checkUpdates() { return this.view(await this.update()) }

  async saveMarks({ ids, set }) {
    const known = new Set(read(this.cacheFile, { skills: [] }).skills.map((s) => s.id))
    if (!ids.every((id) => known.has(id))) fail('找不到要标记的技能，重新扫描试试')
    const marks = read(this.marksFile, {})
    for (const id of ids) {
      const m = Object.hasOwn(marks, id) ? marks[id] : {}
      if (set.purpose !== undefined) m.purpose = clean(set.purpose, 20)
      if (set.owner !== undefined) m.owner = clean(set.owner, 20)
      if (set.note !== undefined) m.note = clean(set.note, 500)
      if (set.tags !== undefined) m.tags = [...new Set(set.tags.map((t) => clean(t, 20)).filter(Boolean))]
      if (set.addTag !== undefined && clean(set.addTag, 20)) m.tags = [...new Set([...(m.tags || []), clean(set.addTag, 20)])]
      m.at = new Date().toISOString()
      marks[id] = m
    }
    write(this.marksFile, marks)
    return this.map()
  }

  text({ path: copyPath }) {
    const copy = read(this.cacheFile, { skills: [] }).skills.flatMap((s) => s.copies).find((c) => c.path === copyPath)
    if (!copy) throw new SkillMapError('not-found', '找不到这份技能，重新扫描试试')
    return { text: fs.readFileSync(path.join(full(copy.path), 'SKILL.md'), 'utf8') }
  }

  trashList() { return this.trash.list() }

  // Moving files: one operation at a time.
  alone(run) {
    const next = this.queue.then(run)
    this.queue = next.catch(() => {}) // The caller gets the failure; the queue moves on.
    return next
  }

  pick(ids) {
    const all = new Map(read(this.cacheFile, { skills: [] }).skills.map((s) => [s.id, s]))
    if (!ids.every((id) => all.has(id))) throw new SkillMapError('not-found', '找不到这个技能，重新扫描试试')
    return ids.map((id) => all.get(id))
  }

  async done(extra) { return { map: await this.view(await this.rescan(true)), ...extra } }

  place({ ids, agent, on }) {
    return this.alone(async () => {
      const placesOf = (s) => s.copies.flatMap((c) => c.places.filter((p) => p.agent === agent).map((p) => full(p.path)))
      const list = this.pick(ids), name = AGENTS.find((a) => a.id === agent)?.name
      if (!name) fail('没有这个 Agent')
      if (!on) return this.done({ undo: this.trash.take(list.flatMap(placesOf), `${titleOf(list)}，从 ${name} 移除`) })
      const bad = []
      let n = 0
      for (const s of list.filter((x) => !placesOf(x).length)) {
        // The installed copy if there is one, else the project copy changed most recently.
        const copy = s.copies.find((c) => c.places.some((p) => p.agent)) || s.copies[0], at = copy.places.find((p) => p.agent)
        try {
          link(full(copy.path), agent, at ? path.basename(at.path) : /^[\p{L}\p{N}][\p{L}\p{N}_.-]*$/u.test(s.name) ? s.name : path.basename(copy.path))
          n++
        } catch (error) { bad.push(error.message) }
      }
      if (bad.length && !n) fail(bad[0])
      return this.done({ n, bad })
    })
  }

  remove({ ids }) {
    return this.alone(async () => {
      const placesOf = (s) => s.copies.flatMap((c) => c.places.filter((p) => p.agent).map((p) => full(p.path)))
      const list = this.pick(ids).filter((s) => placesOf(s).length)
      if (!list.length) fail('没有装到任何 Agent，不用卸载')
      return this.done({ undo: this.trash.take(list.flatMap(placesOf), titleOf(list)), n: list.length })
    })
  }

  restore({ id }) {
    return this.alone(async () => {
      this.trash.restore(id)
      return this.done()
    })
  }

  probe({ source }) {
    return this.alone(async () => {
      const next = await probe(source, this.dataDir)
      if (this.job) drop(this.job)
      this.job = { id: path.basename(next.stage), ...next }
      const from = this.job.src.repo || new URL(this.job.src.base).host
      return { id: this.job.id, from, found: this.job.found.map(({ name, description, files, scripts }) => ({ name, description, files, scripts })) }
    })
  }

  // A fresh install is upstream's latest: record it as current instead of checking online again.
  async fresh(paths, kind, extra) {
    const data = await this.rescan(true), ups = read(this.updatesFile, null), at = new Map(data.skills.flatMap((s) => s.copies).map((c) => [pathKey(full(c.path)), c]))
    if (ups) {
      for (const p of paths) {
        const c = at.get(pathKey(p))
        if (c) ups.items[c.path] = { state: 'current', kind, missing: 0, hash: c.hash }
      }
      write(this.updatesFile, ups)
    }
    return { map: await this.view(data), ...extra }
  }

  install({ id, names, agents }) {
    return this.alone(async () => {
      if (!this.job || this.job.id !== id) throw new SkillMapError('stale', '查找结果过期了，再查找一次')
      try {
        const tick = (done, total) => { this.progressValue = { done, total } }
        const { paths } = await install(this.job, [...new Set(names)], [...new Set(agents)], { trash: this.trash, tick })
        return await this.fresh(paths, this.job.src.type === 'site' ? 'site' : 'cli', { n: paths.length })
      } finally {
        this.progressValue = null
      }
    })
  }

  upgrade({ ids }) {
    return this.alone(async () => {
      const lock = read(LOCK, { skills: {} }).skills, home = AGENTS.find((a) => a.id === 'agents').dir
      const list = this.pick(ids).flatMap((s) => s.copies).map((c) => full(c.path)).filter((p) => samePath(path.dirname(p), home) && Object.hasOwn(lock, path.basename(p)))
      if (!list.length) fail('没有安装记录，不能在这里更新')
      const bad = [], undo = []
      let n = 0, map = null
      try {
        for (const p of list) {
          this.progressValue = { done: n + bad.length, total: list.length }
          const name = path.basename(p), entry = lock[name]
          let job = null
          try {
            const repo = (entry.sourceUrl || '').match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+?)(?:\.git)?$/)?.[1], sub = path.posix.dirname(entry.skillPath || '.')
            if (entry.sourceType === 'github' && repo) job = await probe({ type: 'github', repo, ref: '', sub: sub === '.' ? '' : sub, only: [], exact: name }, this.dataDir)
            else if (entry.sourceType === 'well-known') job = await probe({ type: 'site', base: entry.sourceUrl.replace(/\/\.well-known\/.*$/, ''), only: [name] }, this.dataDir)
            else fail('这种来源还不能在这里更新')
            const out = await install(job, [name], [], { replace: true, trash: this.trash })
            undo.push(...out.undo)
            ;({ map } = await this.fresh(out.paths, job.src.type === 'site' ? 'site' : 'cli'))
            n++
          } catch (error) {
            bad.push(`${name}：${error.message}`)
          } finally {
            if (job) drop(job)
          }
        }
      } finally {
        this.progressValue = null
      }
      if (!n) fail(bad[0])
      return { map, n, bad, undo: undo.length === 1 ? undo[0] : '' }
    })
  }
}
