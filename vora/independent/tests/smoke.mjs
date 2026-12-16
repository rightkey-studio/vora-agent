// M1 exercises an assembled runtime twice, with separate processes and a shared disposable home.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { checkModule, verifyHost } from './verify-host.mjs'

function run(runtime) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-host-')))
  try {
    const home = join(root, 'dsh')
    const plugins = join(root, 'plugins')
    for (const directory of [home, plugins, join(root, 'workspace')]) mkdirSync(directory)
    writeFileSync(join(plugins, 'config.json'), JSON.stringify({ assistant: { backgroundMaintenance: false, autoRecall: false } }))
    for (const mode of ['seed', 'resume']) {
      const command = [process.execPath, import.meta.filename, runtime, mode]
      if (process.platform === 'darwin') {
        const rules = '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "HOME")) (literal "/dev/null"))'
        command.unshift('/usr/bin/sandbox-exec', '-D', 'HOME=' + root, '-p', rules)
      }
      const child = spawnSync(command[0], command.slice(1), {
        cwd: root, encoding: 'utf8', timeout: 90000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024,
        env: {
          PATH: process.platform === 'win32' ? process.env.PATH : [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter),
          SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT,
          HOME: root, USERPROFILE: root, APPDATA: join(root, 'roaming'), LOCALAPPDATA: join(root, 'local'),
          TEMP: root, TMP: root, TMPDIR: root, CODEX_HOME: join(root, '.codex'),
          DSH_HOME: home, DSH_PLUGINS_HOME: plugins, DSH_VORA_PROVIDER: 'mock',
        },
      })
      if (child.error) throw child.error
      if (child.status !== 0) {
        throw Error(mode + ' failed: ' + (child.stderr || child.stdout).slice(-3600))
      }
      const report = JSON.parse(readFileSync(join(root, mode + '.json'), 'utf8'))
      assert.equal(report.mode, mode)
      console.log(JSON.stringify(report))
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}

async function child(runtime, mode) {
  assert(['seed', 'resume'].includes(mode))
  const root = process.cwd()
  const home = join(root, 'dsh')
  assert.equal(process.env.DSH_HOME, home)
  assert.equal(process.env.DSH_PLUGINS_HOME, join(root, 'plugins'))
  const files = new Set()
  const violations = new Set()
  registerHooks({
    load(url, context, next) {
      if (url.startsWith('file:')) {
        const path = relative(runtime, realpathSync(fileURLToPath(url)))
        if (isAbsolute(path) || path === '..' || path.startsWith('..' + sep)) {
          violations.add(path)
          throw Error('module outside runtime: ' + path)
        }
        files.add(path)
        try { checkModule(path) } catch (error) { violations.add(path); throw error }
      }
      return next(url, context)
    },
  })
  const request = globalThis.fetch
  globalThis.fetch = (resource, init) => {
    const url = new URL(resource instanceof Request ? resource.url : resource)
    if (url.hostname !== '127.0.0.1') return Promise.reject(Error('non-loopback request blocked by Host smoke'))
    return request(resource, { ...init, redirect: 'manual' })
  }
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const report = await verifyHost(app.ctx, runtime, mode, root)
    assert.deepEqual([...violations], [])
    assert(files.size > 1)
    writeFileSync(join(root, mode + '.json'), JSON.stringify({ mode, loadedFiles: files.size, ...report }), { flag: 'wx' })
    code = 0
  } catch (error) {
    console.error(error)
    throw error
  } finally {
    await app.shutdown.shutdown(code)
  }
}

assert(process.argv[2], 'usage: node smoke.mjs <runtime>')
const runtime = realpathSync(resolve(process.argv[2]))
if (process.argv[3]) await child(runtime, process.argv[3])
else run(runtime)
