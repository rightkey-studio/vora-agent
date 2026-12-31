import { cp, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, unlink } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { requireDSH, DSH_VERSION } from '../dsh-runtime.mjs'

export async function inventory(root) {
  if ((await lstat(root)).isSymbolicLink()) throw Error('Snapshot roots cannot be symlinks')
  const files = []
  async function visit(dir) {
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      const file = join(dir, entry.name)
      if (entry.isSymbolicLink()) throw Error('Session snapshots cannot contain symlinks')
      if (entry.isDirectory()) await visit(file)
      else if (entry.isFile()) {
        const hash = createHash('sha256')
        for await (const chunk of createReadStream(file)) hash.update(chunk)
        files.push({ file: relative(root, file), sha256: hash.digest('hex') })
      } else throw Error('Unexpected snapshot entry')
    }
  }
  await visit(root)
  return files
}
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const exists = async path => lstat(path).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error })
async function json(path, value) {
  const handle = await open(path, 'w', 0o600)
  try { await handle.writeFile(JSON.stringify(value, null, 2) + '\n'); await handle.sync() } finally { await handle.close() }
}

// Publishes only validated Session copies. It intentionally cannot authorize a Host cutover.
export async function migrateSessionCopy({ source, output, afterSession = async () => {} }) {
  if (![source, output].every(path => path && isAbsolute(path))) throw Error('Source and output must be absolute paths')
  const sourceInfo = await lstat(source)
  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) throw Error('Source must be a real snapshot directory')
  source = await realpath(source)
  output = join(await realpath(dirname(output)), resolve(output).split(sep).at(-1))
  if (source === output || source.startsWith(output + sep) || output.startsWith(source + sep)) throw Error('Source and destination overlap')
  const before = await inventory(source), sourceHash = fingerprint(before)
  if (await exists(output)) {
    if ((await lstat(output)).isSymbolicLink()) throw Error('Output cannot be a symlink')
    const marker = JSON.parse(await readFile(join(output, 'SESSION_VALIDATION.json'), 'utf8'))
    if (marker.runtime !== DSH_VERSION || marker.sourceHash !== sourceHash || marker.outputHash !== fingerprint(await inventory(join(output, 'sessions')))) throw Error('Existing output does not match the validated snapshot')
    return marker
  }
  const lockPath = output + '.lock', stage = output + '.incomplete'
  const lock = await open(lockPath, 'wx', 0o600)
  try {
    await lock.writeFile(JSON.stringify({ pid: process.pid, sourceHash }) + '\n'); await lock.sync()
    if (await exists(stage)) {
      if ((await lstat(stage)).isSymbolicLink()) throw Error('Incomplete stage cannot be a symlink')
      const prior = JSON.parse(await readFile(join(stage, 'SOURCE.json'), 'utf8'))
      if (prior.sourceHash !== sourceHash || prior.runtime !== DSH_VERSION) throw Error('Incomplete stage belongs to another snapshot')
      if (await exists(join(stage, 'sessions'))) {
        await inventory(join(stage, 'sessions'))
        await rm(join(stage, 'sessions'), { recursive: true })
      }
    } else {
      await mkdir(stage, { mode: 0o700 })
      await json(join(stage, 'SOURCE.json'), { sourceHash, runtime: DSH_VERSION, files: before })
    }
    // Rebuild interrupted attempts from the frozen source. A valid but altered V3
    // file in an unfinished attempt must never bypass the original conversion.
    await cp(source, join(stage, 'sessions'), { recursive: true, errorOnExist: true, force: false })
    if (fingerprint(await inventory(join(stage, 'sessions'))) !== sourceHash) throw Error('Snapshot copy verification failed')
    const load = name => import(pathToFileURL(requireDSH.resolve(name)))
    const { Context } = await load('@deepseek-ai/cordis')
    const { default: JsonlSessionPersistence } = await load('@deepseek-ai/dsh-session-persistence-jsonl')
    const context = new Context(), report = { runtime: DSH_VERSION, sourceHash, results: [], status: 'incomplete' }
    try {
      const backend = new JsonlSessionPersistence(context, { root: join(stage, 'sessions') })
      const rows = await backend.list()
      const directories = new Set(before.map(entry => entry.file.split(sep)).filter(parts => parts.length >= 3).map(parts => parts.slice(0, 2).join(sep)))
      if (new Set(rows.map(row => row.header.id)).size !== directories.size || rows.length !== directories.size) throw Error('Official inventory omitted or duplicated a session')
      for (const row of rows) {
        let handle
        try {
          handle = await backend.open(row.header.id, 'write')
          await handle.read(); await handle.flush(); await handle.close(); handle = undefined
          handle = await backend.open(row.header.id, 'read')
          const restored = await handle.read()
          if (handle.header.version !== 3) throw Error('Official migration did not produce format V3')
          report.results.push({ id: row.header.id, status: 'passed', version: 3, events: restored.events.length })
        } catch (error) {
          report.results.push({ id: row.header.id, status: 'failed', error: error.message })
        } finally { await handle?.close() }
        await json(join(stage, 'REPORT.json'), report)
        await afterSession(report.results.length)
      }
    } finally { await context.fiber.dispose() }
    if (fingerprint(await inventory(source)) !== sourceHash) throw Error('Source snapshot changed during migration')
    report.status = report.results.some(row => row.status !== 'passed') ? 'blocked' : 'passed'
    await json(join(stage, 'REPORT.json'), report)
    if (report.status !== 'passed') throw Error(`Official migration rejected ${report.results.filter(row => row.status === 'failed').length}/${report.results.length} sessions; no output published`)
    const marker = { runtime: DSH_VERSION, sourceHash, outputHash: fingerprint(await inventory(join(stage, 'sessions'))), sessions: report.results.length, sessionFormatVersion: 3, cutoverReady: false }
    await json(join(stage, 'SESSION_VALIDATION.json'), marker)
    await rename(stage, output)
    return marker
  } finally { await lock.close(); await unlink(lockPath) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [source, output] = process.argv.slice(2)
  try { const result = await migrateSessionCopy({ source, output }); console.log(JSON.stringify(result)) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
