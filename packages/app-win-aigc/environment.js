/** One local installation queue shared by page windows and the partner confirmation flow. */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, statfsSync, statSync } from 'node:fs'
import { rm, unlink } from 'node:fs/promises'
import { basename, dirname, join, parse } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { catalog } from './catalog.js'
import { discover, idle, startComfy, stopIdle, testTela } from './engine-runtime.js'
import { WinAigcError } from './errors.js'
import {
  directory, download, existingModel, finishPublish, publish, readJson, regular, relocate, removeFiles, saveJson, sha256, unpack,
} from './install-files.js'
import { samePath } from './paths.js'

const invalid = () => new WinAigcError('invalid_params', '安装选项无效，请刷新环境后重试')
const busy = () => new WinAigcError('busy', '请先暂停或结束当前安装')
const noSpace = () => new WinAigcError('no_space', '当前位置放不下这一项，请换个盘或清理空间后继续')
const sum = (files, field) => files.reduce((n, f) => n + (f[field] || 0), 0)
const token = value => typeof value === 'string' && /^[a-f0-9-]{36}$/u.test(value)
const partName = part => join(part.root, '.vora-' + part.token + '.part')
const empty = path => !existsSync(path)
const sizeOf = path => lstatSync(path, { throwIfNoEntry: false })?.size || 0
const sharedFile = file => file.target.slice('models/'.length)

function freeBytes(path) {
  while (empty(path)) {
    if (path === dirname(path)) throw invalid()
    path = dirname(path)
  }
  const info = statfsSync(path)
  return info.bavail * info.bsize
}

function telaModelDirectory(env) {
  if (!env.TELA_MODELS?.trim()) return ''
  try {
    return directory(env.TELA_MODELS.trim())
  } catch {
    // Discovery can only inspect local absolute directories.
    return ''
  }
}

function drives() {
  if (process.platform !== 'win32') return []
  const result = []
  for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const drive = letter + ':\\'
    try {
      if (existsSync(drive)) result.push({ letter, directory: join(drive, 'VoraAI'), free: freeBytes(drive) })
    } catch {
      // Disconnected network drives and empty removable devices are unusable destinations.
    }
  }
  return result
}

function message(error, state) {
  if (error instanceof WinAigcError) return error.message
  if (error.code === 'ENOSPC') return noSpace().message
  if (['EACCES', 'EPERM', 'EBUSY'].includes(error.code)) return '文件被占用或无法写入，请检查权限后重试'
  if (state === 'extracting') return '解压失败，请检查安装位置、剩余空间和系统 tar'
  if (state === 'starting') return '程序没能启动，请查看启动日志后重试'
  return '下载中断，请检查网络或代理设置后继续'
}

/** The catalog and platform adapters are injectable only by local offline tests. */
export function createEnvironment({ dataDir, settings, core, env, platform, arch = process.arch, products = catalog, space = freeBytes,
  launch = startComfy, verifyTela = testTela, scan = discover, listDrives = drives }) {
  const record = join(dataDir, 'environment.json')
  const log = join(dataDir, 'engines.log')
  const ids = Object.keys(products)
  const lifetime = new AbortController()
  const fresh = () => ({
    directory: join(dataDir, 'engines'), ids: [], status: 'idle', autoStart: true, owned: {}, tasks: [],
    revision: 0, error: '', configured: false,
  })
  let state = fresh(), lock, worker, controller, startup, current, scanWork, candidates = [], volumes = []
  let failure, approval, opening = false, launchError = '', closed = false, chain = Promise.resolve()
  const supported = platform === 'win32' && arch === 'x64'
  const active = () => ['running', 'paused', 'failed'].includes(state.status)
  const updatingComfy = () => worker && state.tasks.some(task => task.id === 'comfy' && task.state !== 'done')
  const known = id => typeof id === 'string' && Object.hasOwn(products, id)
  const program = id => known(id) && !!products[id].executable
  const auditFile = item => join(dataDir, 'release-' + item.token + '.json')
  const executable = (id, release) => join(release.root, products[id].executable)
  const values = () => settings.get().values
  const save = () => saveJson(record, state)

  function acquire(required = true) {
    if (lock) return true
    const db = new DatabaseSync(join(directory(dataDir, true), 'environment-lock.sqlite'))
    try {
      db.exec('BEGIN IMMEDIATE')
      lock = db
    } catch (error) {
      db.close()
      if (error.errcode !== 5) throw error // SQLITE_BUSY
      if (!required) return false
      throw new WinAigcError('busy', '另一个 Vora 窗口正在管理环境，请在那里操作')
    }
    // Another host may have completed or paused a batch since our last read.
    try {
      load()
    } catch (error) {
      db.close()
      lock = null
      throw error
    }
    if (state.status === 'running' && env.WIN_AIGC_ENGINE !== 'mock') resume()
    return true
  }

  function load() {
    if (!supported || empty(record)) return
    const saved = readJson(record)
    directory(saved.directory)
    if (!saved.ids.every(known) || !['idle', 'running', 'paused', 'failed', 'completed'].includes(saved.status)) throw invalid()
    for (const [id, ref] of Object.entries(saved.owned)) {
      if (!known(id) || !token(ref.token)) throw invalid()
      directory(ref.root)
      if (program(id) && !/^vora-[a-zA-Z0-9]{6}$/u.test(basename(ref.root))) throw invalid()
    }
    for (const task of saved.tasks) {
      if (!known(task.id) || products[task.id].manual) throw invalid()
      if (task.retired) {
        const current = saved.owned[task.id]
        if (!current || !program(task.id) || !task.activated || !task.update || !token(task.retired.token) ||
          samePath(directory(task.retired.root), current.root) || !/^vora-[a-zA-Z0-9]{6}$/u.test(basename(task.retired.root))) throw invalid()
      }
      if (task.version !== products[task.id].version && task.state !== 'done') {
        saved.status = 'failed'
        saved.error = '安装清单已更新，请取消旧任务并重新确认'
      }
      for (const part of task.parts) {
        if (!token(part.token)) throw invalid()
        directory(part.root)
      }
    }
    state = saved
  }

  function selected(id, config) {
    const ref = state.owned[id]
    if (!ref) return false
    return id === 'comfy' ? samePath(config.comfyuiDir, ref.modelRoot) && config.comfyuiUrl === ref.url
      : samePath(config.telaBin, executable(id, ref))
  }

  function target(engine, config = values()) {
    const configured = engine === 'comfy' ? config.comfyuiDir : config.telaModelsDir
    if (configured && !selected(engine, config)) return configured
    return join(state.directory, engine === 'comfy' ? 'ComfyUI' : 'H3')
  }

  function describe(id, config, connected) {
    const item = products[id]
    const { files, executable: entry, ...meta } = item
    const ref = state.owned[id]
    const managed = ref && (entry ? executable(id, ref) : ref.root)
    let path, installed, owned, shared = false
    if (entry) {
      owned = !!managed && existsSync(managed) && selected(id, config)
      if (owned) {
        path = ref.root
        installed = true
      } else if (id === 'comfy') {
        path = config.comfyuiDir
        installed = !!connected || !!path && existsSync(path)
      } else {
        path = config.telaBin || candidates.find(c => c.id === 'tela')?.path || ''
        installed = !!path && statSync(path, { throwIfNoEntry: false })?.isFile()
      }
    } else {
      const configured = item.engine === 'comfy' ? config.comfyuiDir : config.telaModelsDir || telaModelDirectory(env)
      const roots = [selected(item.engine, config) && managed, configured, target(item.engine, config)].filter(Boolean)
      path = [...new Set(roots)].find(root => files.every(file => existingModel(join(root, file.target), file)))
      if (!path && item.engine === 'comfy' && configured && !existsSync(join(configured, 'models'))) {
        shared = files.every(file => existingModel(join(configured, sharedFile(file)), file))
        if (shared) path = configured
      }
      installed = !!path || item.engine === 'comfy' && connected?.models?.includes(id)
      owned = !shared && !!ref?.files?.length && managed === path
      path ||= installed ? '' : target(item.engine, config)
    }
    const bytes = sum(files, 'bytes')
    const expanded = sum(files, 'expanded') || bytes
    return { ...meta, path, shared, installed: !!installed, owned: !!owned, installedVersion: owned ? ref.version : '', bytes, expanded }
  }

  function selections(items) {
    if (state.configured) return state.ids.filter(id => !items[id].installed)
    if (items.tela.installed && !items.minimax_h3.installed && !items.comfy.installed) return ['minimax_h3']
    return ['comfy', 'krea2_turbo'].filter(id => !items[id].installed)
  }

  function estimate(id, task) {
    const item = products[id]
    const root = item.engine ? target(item.engine) : state.directory
    if (task?.activated) return { root, bytes: 0, peak: 0, installed: 0 }
    let bytes = 0
    item.files.forEach((file, index) => {
      if (file.target && existingModel(join(root, file.target), file)) return
      const part = task?.parts[index]
      bytes += file.bytes - (part && samePath(part.root, root) ? Math.min(file.bytes, sizeOf(partName(part))) : 0)
    })
    const expanded = sum(item.files, 'expanded')
    return { root, bytes, peak: bytes + expanded + 16 * 1024 * 1024, installed: expanded || bytes }
  }

  function get() {
    if (failure) throw failure
    if (!lock) load()
    const config = values()
    const connected = candidates.find(c => c.id === 'comfy' && c.url && c.url === config.comfyuiUrl)
    const items = Object.fromEntries(ids.map(id => [id, describe(id, config, connected)]))
    const picked = selections(items)
    const pending = active() ? state.tasks.filter(t => t.state !== 'done')
      : picked.filter(id => !items[id].manual).map(id => ({ id }))
    const engine = pending.length && products[pending[0].id].engine
    const firstRoot = engine ? target(engine, config) : state.directory
    const fixedDestination = !!engine && !selected(engine, config) &&
      !!(engine === 'comfy' ? config.comfyuiDir : config.telaModelsDir)
    const needsComfyDir = items.comfy.installed && !config.comfyuiDir && pending.some(t => products[t.id].engine === 'comfy')
    const free = space(firstRoot)
    const revision = createHash('sha256').update(JSON.stringify([
      state.revision, state.directory, config, picked, picked.map(id => [id, items[id].path, items[id].installed, items[id].version]),
    ])).digest('hex')
    let peak = 0, installed = 0, bytes = 0
    for (const task of pending) {
      const cost = estimate(task.id, task.parts ? task : null)
      if (samePath(parse(cost.root).root, parse(firstRoot).root)) {
        peak = Math.max(peak, installed + cost.peak)
        installed += cost.installed
      }
      bytes += cost.bytes
    }
    const comfy = opening ? 'starting' : connected || current?.url === config.comfyuiUrl ? 'running' : launchError ? 'failed'
      : items.comfy.installed ? 'stopped' : 'missing'
    return {
      items, ids: [...picked], directory: state.directory, destination: firstRoot, free, peak, remaining: free - installed, bytes,
      status: state.status, autoStart: state.autoStart, revision, error: state.error || launchError, fixedDestination, needsComfyDir,
      candidates, drives: volumes, comfy, log, runtime: core.runtime, batch: state.batch ?? null, approval: approval?.id ?? null,
      tasks: state.tasks.map(task => {
        const { id, state: stage, bytes, done, error } = task
        if (!lock && state.status === 'running' && task === pending[0] && !task.activated) {
          const transferred = bytes - estimate(id, task).bytes
          if (transferred > done) return { id, state: 'downloading', bytes, done: transferred, error }
        }
        return { id, state: stage, bytes, done, error }
      }),
    }
  }

  function refresh() {
    scanWork ??= scan(values(), env, lifetime.signal, products).then(found => {
      candidates = found
      volumes = listDrives()
    }).finally(() => { scanWork = null })
    return scanWork
  }

  function release(id, item) {
    const audit = readJson(auditFile(item))
    if (!audit || audit.id !== id || audit.root !== item.root || !token(item.token)) throw invalid()
    return audit
  }

  async function discard(id, item) {
    const audit = release(id, item)
    await removeFiles(item.root, audit.files)
    await unlink(auditFile(item))
  }

  async function waitForQueue(signal) {
    while (core.child?.ready) {
      const status = await core.callJson('/v1/status', { signal })
      if (!status.queue?.running) break
      await delay(1000, undefined, { signal })
    }
    signal.throwIfAborted()
  }

  async function activate(item, modelRoot, signal) {
    const bin = executable('comfy', item)
    const extra = new Set()
    for (const [id, ref] of Object.entries(state.owned)) {
      if (products[id].engine === 'comfy' && !samePath(ref.root, modelRoot)) extra.add(ref.root)
    }
    opening = true
    launchError = ''
    let next
    try {
      if (await sha256(bin, signal) !== item.digest) throw new WinAigcError('digest_error', 'ComfyUI 启动文件已改变，请重新安装')
      next = await launch(bin, modelRoot, [...extra], log, signal)
      await waitForQueue(signal)
      await settings.update({ comfyuiDir: modelRoot, comfyuiUrl: next.url })
      const previous = current
      current = next
      next.child.once('exit', () => {
        if (current === next) {
          current = null
          candidates = candidates.filter(c => c.url !== next.url)
        }
      })
      item.modelRoot = modelRoot
      item.url = next.url
      if (previous) await stopIdle(previous)
    } catch (error) {
      if (next && next !== current) await stopIdle(next)
      launchError = message(error, 'starting')
      throw error
    } finally {
      opening = false
    }
  }

  function ensureComfy() {
    if (startup) return startup
    if (current || closed) return Promise.resolve()
    const item = state.owned.comfy
    if (!item || !get().items.comfy.owned) throw new WinAigcError('external', '请先自行打开已有的 ComfyUI')
    // The core may restart with a different port. Hold its FIFO across discovery and that restart.
    const signal = join(dataDir, 'comfy-start.json')
    const host = core.hostId
    const url = item.url
    opening = true
    launchError = ''
    startup = (async () => {
      try {
        saveJson(signal, { host, url, until: Date.now() + 240_000 })
        await refresh()
        if (closed || !selected('comfy', values()) || candidates.some(c => c.url === url)) return
        release('comfy', item)
        await activate(item, item.modelRoot, lifetime.signal)
        save()
      } catch (error) {
        launchError = message(error, 'starting')
        throw new WinAigcError('launch_failed', launchError)
      } finally {
        opening = false
        saveJson(signal, { host, url, error: launchError })
      }
    })().finally(() => { startup = null })
    return startup
  }

  async function installProgram(task, signal) {
    const id = task.id
    const previous = task.update ? state.owned[id] : null
    const previousComfy = id === 'comfy' && current
    if (task.update && !selected(id, values())) throw new WinAigcError('external', '引擎配置已改变，请重新确认更新')
    if (previous && id === 'comfy' && !previousComfy) {
      await refresh()
      if (get().comfy === 'running') throw new WinAigcError('busy', '请先自行关闭已打开的 ComfyUI')
    }
    if (previousComfy && !await idle(previousComfy.url)) {
      throw new WinAigcError('busy', 'ComfyUI 还有任务，请完成后再继续更新')
    }
    task.state = 'extracting'
    const { root, files } = await unpack(task.parts.map(partName), state.directory, signal)
    const next = { root, token: randomUUID(), version: task.version }
    const bin = executable(id, next)
    saveJson(auditFile(next), { root, id, files })
    try {
      task.state = 'starting'
      if (!regular(bin)) throw invalid()
      next.digest = await sha256(bin, signal)
      if (id === 'comfy') await activate(next, previous?.modelRoot || target('comfy'), signal)
      else {
        await verifyTela(bin, log, signal)
        await waitForQueue(signal)
        await settings.update({ telaBin: bin })
      }
    } catch (error) {
      await discard(id, next)
      throw error
    }
    state.owned[id] = next
    if (previous && !samePath(previous.root, root) && (!previousComfy || previousComfy.child.exitCode !== null || previousComfy.child.signalCode !== null)) {
      task.retired = previous
    }
  }

  async function installModel(task, root, downloads, signal) {
    const { id } = task
    const item = products[id]
    const claimed = task.claimed
    for (const index of downloads) {
      const file = item.files[index]
      const part = partName(task.parts[index])
      const dest = join(root, file.target)
      signal.throwIfAborted()
      await publish(part, dest)
      claimed.push({ target: file.target, created: regular(dest).birthtimeMs })
      save()
    }
    if (item.engine === 'comfy') {
      if (startup) await startup
      const comfy = state.owned.comfy
      if (comfy && selected('comfy', values()) && !samePath(comfy.modelRoot, root)) await activate(comfy, root, signal)
    } else if (!values().telaModelsDir || !samePath(values().telaModelsDir, root)) {
      await waitForQueue(signal)
      await settings.update({ telaModelsDir: root })
    }
    state.owned[id] = { root, version: task.version, token: randomUUID(), files: [...claimed] }
  }

  async function install(task, signal) {
    if (task.activated) return finish(task)
    const item = products[task.id]
    if (item.engine === 'comfy' && !values().comfyuiDir) {
      throw new WinAigcError('missing_directory', '请先在环境中填写现有 ComfyUI 的安装目录，再继续安装模型')
    }
    const { root, peak } = estimate(task.id, task)
    directory(root)
    if (space(root) < peak) throw noSpace()
    const downloads = []
    let prior = 0
    for (const [index, file] of item.files.entries()) {
      signal.throwIfAborted()
      let part = task.parts[index]
      const target = file.target && join(root, file.target)
      if (target && await finishPublish(partName(part), target)) task.claimed.push({ target: file.target, created: regular(target).birthtimeMs })
      const existing = target && regular(target)
      if (existing) {
        if (!existingModel(target, file, existing)) throw new WinAigcError('conflict', '同名模型与清单不符，请检查文件后重试')
        task.done = prior += file.bytes
        continue
      }
      if (!samePath(part.root, root)) {
        const dest = { root, token: randomUUID() }
        await relocate(partName(part), partName(dest), signal, () => {
          task.parts[index] = part = dest
          save()
        })
      }
      await download(file, partName(part), { env, signal, progress(stage, offset) {
        task.state = stage
        task.done = prior + offset
      } })
      downloads.push(index)
      task.done = prior += file.bytes
    }
    signal.throwIfAborted()
    if (item.engine) await installModel(task, root, downloads, signal)
    else await installProgram(task, signal)
    task.activated = true
    save()
    await finish(task)
  }

  async function finish(task) {
    if (task.retired) {
      if (!empty(auditFile(task.retired))) await discard(task.id, task.retired)
      delete task.retired
    }
    await clean(task)
    task.state = 'done'
    save()
  }

  async function clean(task) {
    for (const part of task.parts) {
      const path = partName(part)
      if (regular(path)) await rm(path, { force: true, maxRetries: 5 })
    }
  }

  async function run(signal) {
    for (const task of state.tasks) {
      if (task.state === 'done') continue
      task.error = ''
      task.state = 'waiting'
      try {
        await install(task, signal)
      } catch (error) {
        if (signal.aborted) {
          task.state = 'paused'
        } else {
          state.status = 'failed'
          state.error = task.error = task.activated ? '已安装，旧文件暂时无法清理，请关闭占用文件的程序后重试' : message(error, task.state)
          task.state = 'failed'
        }
        save()
        return
      }
    }
    state.status = 'completed'
    state.configured = true
    const { items } = get()
    state.ids = items.tela.installed && !items.minimax_h3.installed ? ['minimax_h3']
      : items.comfy.installed && !items.krea2_turbo.installed && !items.z_image_turbo.installed ? ['krea2_turbo'] : []
    save()
  }

  function resume() {
    if (worker) throw busy()
    if (state.tasks.some(task => task.state !== 'done' && task.version !== products[task.id].version)) {
      throw new WinAigcError('stale_plan', '安装清单已更新，请取消旧任务并重新确认')
    }
    state.status = 'running'
    state.error = ''
    save()
    controller = new AbortController()
    worker = run(controller.signal).catch(() => {
      failure = new WinAigcError('install_record', '无法保存安装记录，请检查数据目录')
    }).finally(() => { controller = worker = null })
  }

  async function pause() {
    state.status = 'paused'
    save()
    controller?.abort()
    await worker
    save()
  }

  function begin(selected, update = false) {
    if (active()) throw busy()
    if (!selected.length) throw invalid()
    state.batch = randomUUID()
    state.tasks = selected.map(id => {
      const item = products[id]
      return { id, state: 'waiting', done: 0, bytes: sum(item.files, 'bytes'), version: item.version,
        parts: item.files.map(() => ({ root: item.engine ? target(item.engine) : state.directory, token: randomUUID() })),
        claimed: [], update }
    })
    state.revision++
    resume()
  }

  function destination(drive) {
    const chosen = volumes.find(row => row.letter === drive)
    if (!chosen || get().fixedDestination) throw new WinAigcError('invalid_drive', '请从可用的安装盘中选择')
    return chosen.directory
  }

  // Registration is serialized with edits, but the queue remains free while the user chooses.
  function ask({ action, ids, drive }, call) {
    call?.signal?.throwIfAborted()
    if (failure || closed || !supported || !call?.approve) throw failure || invalid()
    if (approval) throw new WinAigcError('busy', '请先处理已有的安装确认卡')
    acquire()
    const card = { id: randomUUID(), action }
    let reason
    if (action === 'install') {
      if (active()) return {}
      if (ids !== undefined) {
        plan({ ids })
      }
      reason = '安装本地 AI 创作环境'
    } else if (action === 'move') {
      if (worker) throw busy()
      destination(drive)
      card.drive = drive
      reason = '换到 ' + drive + ' 盘' + (active() ? '并继续安装' : '')
    } else if (action === 'resume' && ['paused', 'failed'].includes(state.status)) {
      reason = '继续安装本地 AI 创作环境'
    } else throw invalid()
    return { waiting: call.approve({ reason, card, bind(callbacks) {
      approval = { ...card, ...callbacks }
      return () => { approval = null }
    } }) }
  }

  async function remove(id) {
    if (!known(id) || !get().items[id].owned) throw new WinAigcError('external', '只能删除由 Vora 安装的文件')
    const ref = state.owned[id]
    await waitForQueue(lifetime.signal)
    if (program(id)) {
      if (id === 'comfy') {
        if (!current) await refresh()
        if (!current && get().comfy === 'running') throw new WinAigcError('busy', '请先自行关闭已打开的 ComfyUI')
        if (!await stopIdle(current)) throw new WinAigcError('busy', 'ComfyUI 还有任务，请完成后再删除')
        await settings.update({ comfyuiDir: '', comfyuiUrl: '' })
      } else await settings.update({ telaBin: '' })
      await discard(id, ref)
    } else {
      for (const file of products[id].files) {
        const claim = ref.files.find(entry => entry.target === file.target)
        if (!claim) continue
        const path = join(ref.root, file.target)
        if (regular(path)?.birthtimeMs === claim.created && await sha256(path, lifetime.signal) === file.sha256) await unlink(path)
      }
    }
    delete state.owned[id]
    save()
  }

  function plan({ ids: next, directory: root, autoStart }) {
    if (autoStart !== undefined && typeof autoStart !== 'boolean') throw invalid()
    if (root !== undefined && worker) throw busy()
    const location = root === undefined ? state.directory : directory(root)
    if (next !== undefined) {
      if (active()) throw busy()
      if (!Array.isArray(next) || next.length > ids.length || next.some(id => !known(id) || products[id].manual)) throw invalid()
      const { items } = get()
      const picked = new Set(next)
      for (const id of next) {
        const engine = products[id].engine
        if (engine && !items[engine].installed) picked.add(engine)
      }
      state.configured = true
      state.ids = ids.filter(id => picked.has(id) && !items[id].installed)
    }
    state.directory = location
    if (autoStart !== undefined) state.autoStart = autoStart
    state.revision++
    save()
  }

  function folder(id) {
    if (id !== undefined && !known(id)) throw invalid()
    const item = id && get().items[id]
    if (item && !item.path) throw new WinAigcError('missing_directory', '请先在环境中填写本机安装目录')
    let path = item?.path || state.directory
    if (item?.engine) {
      const file = products[id].files[0]
      path = dirname(join(path, item.shared ? sharedFile(file) : file.target))
    }
    if (id === 'tela' && !item.owned && item.installed) path = dirname(path)
    directory(path, true)
    const child = spawn(join(env.SystemRoot || 'C:\\Windows', 'explorer.exe'), [path], { windowsHide: true, stdio: 'ignore' })
    child.unref()
    return new Promise((resolve, reject) => child.once('error', reject).once('spawn', resolve))
  }

  async function dispatch(action, payload) {
    if (!supported) throw new WinAigcError('unsupported_platform', '本地安装需要 Windows x64 系统')
    if (scanWork && (action === 'get' || action === 'plan')) await scanWork
    if (closed || failure) throw failure || invalid()
    if (action === 'get') return get()
    if (action === 'refresh') {
      await refresh()
      const snapshot = get()
      if (!closed && snapshot.autoStart && snapshot.items.comfy.owned && snapshot.comfy === 'stopped' && acquire(false) && !updatingComfy()) {
        void ensureComfy().catch(error => { launchError = message(error, 'starting') })
        return get()
      }
      return snapshot
    }
    if (action === 'folder') {
      await folder(payload.id)
      return get()
    }
    acquire()
    const { id } = payload
    if (action === 'confirm') {
      if (!approval || approval.id !== id || payload.revision !== get().revision) {
        throw new WinAigcError('stale_plan', '确认已结束或安装内容已改变，请核对后重试')
      }
      if (approval.action === 'install') return dispatch('start', { revision: payload.revision })
      if (approval.action === 'move') {
        plan({ directory: destination(approval.drive) })
        if (!active()) {
          approval.allow({})
          return get()
        }
      }
      return dispatch('resume', {})
    }
    switch (action) {
      case 'plan':
        plan(payload)
        break
      case 'start': {
        await refresh()
        if (closed) throw invalid()
        const { items, ids, revision, needsComfyDir } = get()
        if (revision !== payload.revision) throw new WinAigcError('stale_plan', '安装内容或位置已改变，请重新确认')
        if (needsComfyDir) throw new WinAigcError('missing_directory', '请先在环境中填写现有 ComfyUI 的安装目录')
        begin(ids.filter(id => !items[id].installed && !items[id].manual))
        if (approval?.action === 'install') approval.allow({ batch: state.batch })
        else approval?.cancel()
        break
      }
      case 'update':
        if (startup) throw busy()
        if (!program(id) || !get().items[id].owned) throw invalid()
        begin([id], true)
        approval?.cancel()
        break
      case 'pause':
        if (!worker) throw invalid()
        await pause()
        break
      case 'resume':
        if (!['paused', 'failed'].includes(state.status)) throw invalid()
        resume()
        if (approval?.action === 'resume' || approval?.action === 'move' && volumes.some(row => row.letter === approval.drive && row.directory === state.directory)) approval.allow({})
        else approval?.cancel()
        break
      case 'cancel':
        if (!active()) throw invalid()
        if (worker) await pause()
        for (const task of state.tasks) await clean(task)
        state.tasks = []
        approval?.cancel()
        state.status = 'idle'
        state.error = ''
        save()
        break
      case 'remove':
        if (active() || startup) throw busy()
        await remove(id)
        break
      case 'launch':
        if (updatingComfy() || opening && !startup) throw busy()
        void ensureComfy().catch(error => { launchError = message(error, 'starting') })
        break
      case 'use': {
        if (active() || startup) throw busy()
        const choice = candidates.find(c => c.id === id && c.path === payload.path)
        if (!choice) throw invalid()
        const path = choice.url === choice.path ? '' : choice.path
        await settings.update(id === 'comfy' ? { comfyuiDir: path, comfyuiUrl: choice.url || '' } : { telaBin: path })
        state.configured = false
        save()
        break
      }
      default: throw invalid()
    }
    return get()
  }

  try {
    if (supported && env.WIN_AIGC_ENGINE !== 'mock') {
      const owner = !empty(record) && acquire(false)
      const check = owner && !updatingComfy() && state.autoStart && state.owned.comfy && get().items.comfy.owned ? ensureComfy() : refresh()
      void check.catch(error => { launchError = message(error, 'starting') })
    }
  } catch (error) {
    failure = error instanceof WinAigcError ? error : new WinAigcError('install_record', '安装记录损坏，请检查数据目录')
  }

  function enqueue(run) {
    const next = chain.then(run)
    chain = next.catch(() => {})
    return next
  }

  return {
    async guide(request, call) {
      const { waiting } = await enqueue(async () => {
        if (scanWork) await scanWork
        return ask(request, call)
      })
      await waiting
      return get()
    },
    request(action, payload = {}) {
      const run = () => dispatch(action, payload)
      if (action === 'get') return run()
      return enqueue(run)
    },
    updateSettings(patch) {
      return enqueue(() => {
        if (closed || failure) throw failure || invalid()
        if (supported) acquire()
        if (worker || startup) throw busy()
        return settings.update(patch)
      })
    },
    async close() {
      if (closed) return
      closed = true
      approval?.cancel()
      lifetime.abort()
      controller?.abort()
      await Promise.allSettled([chain, worker, startup, scanWork])
      await stopIdle(current)
      lock?.close()
    },
  }
}
