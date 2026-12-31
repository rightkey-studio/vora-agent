// The skills of this computer: the last scan, and the text of one skill, read and saved.
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { FILE } from './scan.js'

const TEXT_MAX_BYTES = 1024 * 1024
/** The folders agents keep their skills in; `~/.agents/skills` is the one several of them share. */
export const agentHomes = (home = homedir(), dshHome = process.env.DSH_HOME || join(home, '.dsh')) => [
  ['agents', '', join(home, '.agents/skills')], ['vora', 'Vora Agent', join(dshHome, 'skills')], ['codex', 'Codex', join(home, '.codex/skills')], ['claude', 'Claude', join(home, '.claude/skills')],
  ['cursor', 'Cursor', join(home, '.cursor/skills')], ['gemini', 'Gemini', join(home, '.gemini/skills')], ['openclaw', 'OpenClaw', join(home, '.openclaw/skills')],
].map(([id, name, dir]) => ({ id, kind: 'agent', name, dir }))

const failure = code => Object.assign(new Error(code), { code })
const revisionOf = text => createHash('sha256').update(text).digest('hex')

// Electron cannot start a worker from inside its archive.
function workerUrl() {
  const file = fileURLToPath(new URL('./scan-worker.js', import.meta.url)), unpacked = file.replace(`${sep}app.asar${sep}`, `${sep}app.asar.unpacked${sep}`)
  return pathToFileURL(existsSync(unpacked) ? unpacked : file)
}

export class LocalSkills {
  /** @param {() => import('./scan.js').SkillHome[]} homes - read again for every scan. */
  constructor(homes) {
    this.homes = homes
    this.found = null
    this.scanning = null
    this.worker = null
  }

  /** @returns {Promise<ReturnType<typeof import('./scan.js').scan>>} what is there now. Asked while it looks, it looks once. */
  scan() {
    this.scanning ??= new Promise((resolve, reject) => {
      const worker = this.worker = new Worker(workerUrl(), { workerData: this.homes() })
      worker.once('message', found => { this.found = found; resolve(found) })
      worker.once('error', reject)
      worker.once('exit', () => reject(failure('cancelled')))
    }).finally(() => { this.scanning = this.worker = null })
    return this.scanning
  }

  // Only a skill the scan found can be read or written.
  async fileOf(dir) {
    const found = this.found ?? await this.scan()
    for (const home of found) {
      const skill = home.skills.find(row => row.dir === dir)
      if (skill && existsSync(join(skill.real, FILE))) return { home, file: realpathSync(join(skill.real, FILE)) }
    }
    throw failure('not-found')
  }

  /** @returns {Promise<{ text: string, revision: string }>} */
  async read(dir) {
    const { file } = await this.fileOf(dir)
    if (statSync(file).size > TEXT_MAX_BYTES) throw failure('too-large')
    const text = readFileSync(file, 'utf8')
    return { text, revision: revisionOf(text) }
  }

  /** @param {string} revision - of the text that was read; one changed since is not overwritten. */
  async save(dir, text, revision) {
    const { home, file } = await this.fileOf(dir)
    if (home.kind === 'app') throw failure('access-denied')
    if ((await this.read(dir)).revision !== revision) throw failure('conflict')
    const staged = `${file}.${randomUUID()}.tmp`
    try {
      writeFileSync(staged, text, { flag: 'wx', mode: statSync(file).mode & 0o777 })
      renameSync(staged, file)
    } finally { rmSync(staged, { force: true }) }
    return { text, revision: revisionOf(text) }
  }

  close() { void this.worker?.terminate() }
}
