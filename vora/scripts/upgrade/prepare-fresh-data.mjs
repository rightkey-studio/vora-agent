import { constants, createReadStream } from 'node:fs'
import { copyFile, lstat, mkdir, open, readFile, readdir, readlink, realpath, rename, rm, symlink, unlink } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { planWorkspaces } from './workspace-plan.mjs'
import { DSH_VERSION } from '../dsh-runtime.mjs'

const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const exists = path => lstat(path).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error })
function inside(root, path) {
  const part = relative(root, path)
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep)
}
const transient = new Set(['SingletonLock', 'SingletonSocket', 'SingletonCookie', 'DevToolsActivePort', '.DS_Store'])
const dshEntries = ['settings.yaml', '.credentials.yaml', '.agent-presets', 'attachments', 'pet.json']
const pluginEntries = ['config.json', 'assistant/home', 'home', 'vision', 'dsh-remote', 'content', 'dsh-call/runtime', 'dsh-call/usage']
async function json(path, value) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const file = await open(path, 'wx', 0o600)
  try { await file.writeFile(JSON.stringify(value, null, 2) + '\n'); await file.sync() } finally { await file.close() }
}
async function hash(path) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path)) digest.update(chunk)
  return digest.digest('hex')
}
async function tree(root) {
  const entries = []
  async function visit(dir) {
    for (const item of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, item.name), name = relative(root, path)
      if (item.isDirectory()) await visit(path)
      else if (item.isSymbolicLink()) entries.push({ name, link: await readlink(path) })
      else if (item.isFile()) entries.push({ name, sha256: await hash(path) })
      else throw Error('Unsupported snapshot entry: ' + name)
    }
  }
  await visit(root)
  return entries
}
// Input must be an archived snapshot. No live source is changed or published in place.
export async function prepareFreshData({ sourceDsh, sourcePlugins, output, originalPlugins, workspaces, afterCopy = async () => {} }) {
  if (![sourceDsh, sourcePlugins, output, originalPlugins].every(p => p && isAbsolute(p))) throw Error('All paths must be absolute')
  for (const path of [sourceDsh, sourcePlugins]) if ((await lstat(path)).isSymbolicLink()) throw Error('Snapshot inputs cannot be symlinks')
  sourceDsh = await realpath(sourceDsh); sourcePlugins = await realpath(sourcePlugins)
  output = join(await realpath(dirname(output)), resolve(output).split(sep).at(-1))
  for (const source of [sourceDsh, sourcePlugins, resolve(originalPlugins)]) if (inside(source, output) || inside(output, source)) throw Error('Source and output overlap')
  const oldState = JSON.parse(await readFile(join(sourcePlugins, 'dsh-call/state.json'), 'utf8'))
  if (![1, 2].includes(oldState.version) || !['calls', 'tasks', 'notices'].every(key => Array.isArray(oldState[key]))) throw Error('Unknown Call ledger schema')
  const allowed = new Set(['version', 'sessionFormatVersion', 'calls', 'tasks', 'notices', 'microphoneId', 'wakeCalibration'])
  if (Object.keys(oldState).some(key => !allowed.has(key))) throw Error('Unclassified Call settings; review required before initialization')
  const workspacePlan = await planWorkspaces(sourceDsh, sourcePlugins, workspaces)
  const sourceManifest = { dsh: await tree(sourceDsh), plugins: await tree(sourcePlugins), workspacePlan }
  const sourceHash = fingerprint(sourceManifest)
  if (await exists(output)) {
    if ((await lstat(output)).isSymbolicLink()) throw Error('Output cannot be a symlink')
    const marker = JSON.parse(await readFile(join(output, 'FRESH_VALIDATION.json'), 'utf8'))
    const inventory = (await tree(output)).filter(row => row.name !== 'FRESH_VALIDATION.json')
    if (marker.sourceHash !== sourceHash || marker.runtime !== DSH_VERSION || marker.outputHash !== fingerprint(inventory)) throw Error('Published candidate changed; refusing to overwrite')
    return marker
  }
  const stage = output + '.incomplete', lockPath = output + '.lock'
  const lock = await open(lockPath, 'wx', 0o600)
  try {
    if (await exists(stage)) {
      if ((await lstat(stage)).isSymbolicLink()) throw Error('Stage cannot be a symlink')
      const source = JSON.parse(await readFile(join(stage, 'SOURCE.json'), 'utf8'))
      if (source.hash !== sourceHash) throw Error('Interrupted candidate belongs to another snapshot')
      await rm(stage, { recursive: true })
    }
    await mkdir(stage, { mode: 0o700 })
    await json(join(stage, 'SOURCE.json'), { hash: sourceHash, runtime: DSH_VERSION })
    const copied = [], links = []
    async function copy(source, destination) {
      const info = await lstat(source)
      if (info.isSymbolicLink()) {
        const target = resolve(dirname(source), await readlink(source))
        const mapped = inside(sourcePlugins, target) ? join(stage, 'plugins', relative(sourcePlugins, target))
          : inside(resolve(originalPlugins), target) ? join(stage, 'plugins', relative(resolve(originalPlugins), target)) : null
        if (!mapped) throw Error('External symlink cannot enter candidate: ' + relative(sourcePlugins, source))
        links.push({ destination, mapped })
      } else if (info.isDirectory()) {
        await mkdir(destination, { recursive: true, mode: 0o700 })
        for (const entry of await readdir(source)) if (!transient.has(entry)) await copy(join(source, entry), join(destination, entry))
      } else if (info.isFile()) {
        await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
        await copyFile(source, destination, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)
        if (await hash(source) !== await hash(destination)) throw Error('Copy verification failed')
        copied.push(relative(stage, destination))
      } else throw Error('Unexpected input file type')
    }
    for (const entry of dshEntries) if (await exists(join(sourceDsh, entry))) await copy(join(sourceDsh, entry), join(stage, 'dsh', entry))
    for (const entry of pluginEntries) if (await exists(join(sourcePlugins, entry))) await copy(join(sourcePlugins, entry), join(stage, 'plugins', entry))
    const relativeLinks = []
    for (const { destination, mapped } of links) {
      // A junction stores an absolute path. It must point into the published copy after the stage is renamed.
      if (process.platform === 'win32' && !await exists(mapped)) throw Error('Symlink escapes or points to excluded data')
      if (process.platform === 'win32' && (await lstat(mapped)).isDirectory()) {
        const target = join(output, relative(stage, mapped))
        if (!inside(stage, await realpath(mapped))) throw Error('Symlink escapes or points to excluded data')
        await symlink(target, destination, 'junction')
        if (await readlink(destination) !== target) throw Error('Junction target changed')
      } else {
        await symlink(relative(dirname(destination), mapped), destination)
        relativeLinks.push(destination)
      }
    }
    for (const destination of relativeLinks) {
      if (!inside(stage, await realpath(destination))) throw Error('Symlink escapes or points to excluded data')
    }
    if (workspacePlan) {
      await json(join(stage, 'dsh/storages/workspace.json'), workspacePlan.registry)
      if (workspacePlan.pins) await json(join(stage, 'plugins/assistant/pins.json'), workspacePlan.pins)
    }
    const fresh = { version: 2, sessionFormatVersion: 3, calls: [], tasks: [], notices: [] }
    for (const key of ['microphoneId', 'wakeCalibration']) if (key in oldState) fresh[key] = oldState[key]
    await json(join(stage, 'plugins/dsh-call/state.json'), fresh)
    const terminal = new Set(['completed', 'canceled', 'error'])
    const reconciliation = {
      archived: Object.fromEntries(['calls', 'tasks', 'notices'].map(key => [key, oldState[key].length])),
      outstandingTasks: oldState.tasks.filter(task => !terminal.has(task.status)).map(({ id, status, sessionId }) => ({ id, status, sessionId, disposition: 'archived-not-replayed' })),
      taskStatuses: oldState.tasks.reduce((counts, task) => ({ ...counts, [task.status]: (counts[task.status] ?? 0) + 1 }), {}),
      newMain: 'created-by-assistant-on-first-resolve',
      history: 'archive-only', workspaceRegistry: workspacePlan ? { mode: workspacePlan.mode, retained: workspacePlan.registry.global.workspaceIds.length, archivedSessionReferences: workspacePlan.archivedSessionReferences } : null, cutoverReady: false,
    }
    await json(join(stage, 'RECONCILIATION.json'), reconciliation)
    await afterCopy()
    if (fingerprint({ dsh: await tree(sourceDsh), plugins: await tree(sourcePlugins), workspacePlan }) !== sourceHash) throw Error('Source snapshot changed')
    for (const path of ['dsh/sessions', 'dsh/task-board', 'plugins/assistant/state.json', 'plugins/assistant/maintenance']) if (await exists(join(stage, path))) throw Error('Execution history leaked into fresh candidate')
    const marker = { runtime: DSH_VERSION, sourceHash, outputHash: fingerprint(await tree(stage)), sessionFormatVersion: 3, copiedFiles: copied.length, oldHistoryLoaded: false, cutoverReady: false }
    await json(join(stage, 'FRESH_VALIDATION.json'), marker)
    await rename(stage, output)
    return marker
  } finally { await lock.close(); await unlink(lockPath) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [sourceDsh, sourcePlugins, output, originalPlugins, workspaceConfig] = process.argv.slice(2)
  try { console.log(JSON.stringify(await prepareFreshData({ sourceDsh, sourcePlugins, output, originalPlugins, workspaces: workspaceConfig ? JSON.parse(await readFile(workspaceConfig, 'utf8')) : undefined }))) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
