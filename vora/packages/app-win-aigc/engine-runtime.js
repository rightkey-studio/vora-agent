/** Discovery never executes a candidate. Only a verified managed release can be launched here. */
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { catalog } from './catalog.js'
import { WinAigcError } from './errors.js'
import { directory, regular, saveJson } from './install-files.js'
import { pathKey } from './paths.js'

const exec = promisify(execFile)
const local = port => 'http://127.0.0.1:' + port

async function probe(url, route, signal) {
  try {
    const address = new URL(url)
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname)) return null
    const timeout = AbortSignal.timeout(1500)
    const response = await fetch(url + route, { redirect: 'error', signal: signal ? AbortSignal.any([timeout, signal]) : timeout })
    if (response.ok) return await response.json()
    await response.body?.cancel()
  } catch {
    // A stopped engine, a non-ComfyUI listener or an unresponsive port has no usable status.
  }
  return null
}

// The selected server can use several model directories. Only return complete catalog matches.
async function comfyModels(url, products, signal) {
  const models = Object.entries(products).filter(([, item]) => item.engine === 'comfy')
  const categories = new Set(models.flatMap(([, item]) => item.files.map(file => file.target.split('/')[1])))
  const available = new Set()
  await Promise.all([...categories].map(async category => {
    const names = await probe(url, '/models/' + category, signal)
    if (!Array.isArray(names)) return
    for (const name of names) {
      if (typeof name === 'string') available.add('models/' + category + '/' + name.trim().replaceAll('\\', '/').toLowerCase())
    }
  }))
  return models.filter(([, item]) => item.files.every(file => available.has(file.target.toLowerCase()))).map(([id]) => id)
}

/** Probe model names only on the selected loopback server. Never use its responses as file paths for model operations. */
export async function discover(settings, env, signal, products = catalog) {
  const candidates = new Map()
  function add(id, path, url, models) {
    if (!path || (!url && !existsSync(path))) return
    if (id === 'tela' && !statSync(path, { throwIfNoEntry: false })?.isFile()) return
    const key = id + pathKey(path)
    if (!candidates.has(key) || url && (!candidates.get(key).url || url === settings.comfyuiUrl)) {
      candidates.set(key, { id, path, url, models })
    }
  }
  const home = env.USERPROFILE || homedir()
  const localData = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
  const desktop = join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'ComfyUI', 'config.json')
  const places = [settings.comfyuiDir, join(home, 'Documents', 'ComfyUI'), join(home, 'ComfyUI')]
  try {
    const base = JSON.parse(readFileSync(desktop, 'utf8')).basePath
    if (typeof base === 'string' && base) places.push(base)
  } catch {
    // Desktop is optional. A missing or unreadable preference cannot identify an installation.
  }
  for (const dir of places) {
    if (dir && (existsSync(join(dir, 'main.py')) || existsSync(join(dir, 'models')))) add('comfy', dir)
  }
  add('tela', settings.telaBin)
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    if (dir) add('tela', join(dir, 'tela.exe'))
  }
  add('tela', join(localData, 'tela', 'bin', 'tela.exe'))
  const urls = new Set([settings.comfyuiUrl, local(8000), local(8188)])
  await Promise.all([...urls].map(async url => {
    const stats = await probe(url, '/system_stats', signal)
    if (!stats?.system?.comfyui_version) return
    const args = Array.isArray(stats.system.argv) ? stats.system.argv : []
    const at = args.indexOf('--base-directory')
    const base = at >= 0 && typeof args[at + 1] === 'string' ? args[at + 1] : null
    const path = base || (url === settings.comfyuiUrl && settings.comfyuiDir) || url
    const models = url === settings.comfyuiUrl ? await comfyModels(url, products, signal) : []
    add('comfy', path, url, models)
  }))
  return Array.from(candidates.values())
}

async function freePort(preferred) {
  const server = createServer()
  try {
    server.listen(preferred, '127.0.0.1')
    await once(server, 'listening')
    return server.address().port
  } catch (error) {
    if (error.code === 'EADDRINUSE' && preferred) return freePort(0)
    throw error
  } finally {
    server.close()
  }
}

export function mediaEnv(bin) {
  const folder = join(dirname(bin), '..', 'ffmpeg-9.1-essentials_build', 'bin')
  const ffmpeg = join(folder, 'ffmpeg.exe')
  const ffprobe = join(folder, 'ffprobe.exe')
  return existsSync(ffmpeg) && existsSync(ffprobe) ? { TELA_FFMPEG: ffmpeg, TELA_FFPROBE: ffprobe } : {}
}

export async function testTela(bin, log, signal) {
  regular(log)
  const fd = openSync(log, 'a')
  try {
    const { stdout } = await exec(bin, ['doctor', '--json'], {
      cwd: dirname(bin), env: { ...process.env, ...mediaEnv(bin) }, signal,
      timeout: 45000, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
    }).catch(error => {
      // Tela returns a non-zero code before the video checkpoint is installed.
      if (!error.stdout || error.killed) throw error
      return error
    })
    const data = JSON.parse(stdout)
    if (!data.version || !data.media?.ffmpeg || !data.media?.ffprobe) throw new Error('Tela doctor did not find FFmpeg or FFprobe')
  } catch (error) {
    appendFileSync(fd, String(error.stderr || error.message) + '\n')
    throw new WinAigcError('launch_failed', 'Tela 启动检查失败，请查看日志并检查显卡驱动和 FFmpeg')
  } finally {
    closeSync(fd)
  }
}

/** Start on loopback and verify that this child answered before switching the core URL. */
export async function startComfy(bin, modelRoot, extraRoots, log, signal) {
  const cwd = dirname(dirname(bin))
  const main = join(cwd, 'ComfyUI', 'main.py')
  if (!regular(bin) || !regular(main)) throw new WinAigcError('missing_program', 'ComfyUI 文件缺失，请重新安装')
  const port = await freePort(8188)
  const url = local(port)
  regular(log)
  const args = ['-s', main, '--listen', '127.0.0.1', '--port', String(port), '--disable-auto-launch',
    '--windows-standalone-build', '--models-directory', directory(join(modelRoot, 'models'), true)]
  if (extraRoots.length) {
    const config = join(cwd, 'vora-models.yaml')
    const names = ['diffusion_models', 'text_encoders', 'vae', 'upscale_models', 'loras']
    saveJson(config, Object.fromEntries(extraRoots.map((root, i) => ['vora' + i, {
      base_path: join(root, 'models'), ...Object.fromEntries(names.map(name => [name, name])),
    }])))
    args.push('--extra-model-paths-config', config)
  }
  const fd = openSync(log, 'a')
  let child
  try {
    child = spawn(bin, args, { cwd, windowsHide: true, stdio: ['ignore', fd, fd] })
    await once(child, 'spawn')
    child.unref()
    const deadline = Date.now() + 180000
    while (child.exitCode === null && child.signalCode === null && Date.now() < deadline) {
      signal.throwIfAborted()
      const stats = await probe(url, '/system_stats', signal)
      if (stats?.system?.comfyui_version && stats.system.argv?.includes(main)) return { child, url, bin }
      await delay(500, undefined, { signal })
    }
    throw new Error('ComfyUI did not start on the selected port')
  } catch (error) {
    appendFileSync(fd, error.message + '\n')
    if (child?.pid && child.exitCode === null) child.kill()
    throw new WinAigcError('launch_failed', 'ComfyUI 没能打开，请检查显卡驱动并查看启动日志')
  } finally {
    closeSync(fd)
  }
}

/** A missing or ambiguous queue is never evidence that it is safe to close a process. */
export async function idle(url) {
  const queue = await probe(url, '/queue')
  return [queue?.queue_running, queue?.queue_pending].every(items => Array.isArray(items) && items.length === 0)
}

export async function stopIdle(instance) {
  if (!instance || instance.child.exitCode !== null || instance.child.signalCode !== null) return true
  if (!await idle(instance.url)) return false
  const exited = once(instance.child, 'exit', { signal: AbortSignal.timeout(5000) }).then(() => true, () => false)
  if (!instance.child.kill()) return false
  return exited
}
