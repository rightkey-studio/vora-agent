import { spawn } from 'node:child_process'
import { readFile, realpath } from 'node:fs/promises'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runtimeBin, NODE_VERSION } from '../dsh-runtime.mjs'

export function launchEnvironment(env, config) {
  const result = { ...env }
  const address = config?.home?.baseUrl || 'http://homeassistant.local'
  const url = new URL(address.includes('://') ? address : 'http://' + address)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('Invalid Home Assistant address')
  const host = url.hostname.toLowerCase()
  const local = host === 'localhost' || host === '[::1]' || host.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(host)
  if (local) {
    const existing = (env.no_proxy?.trim() || env.NO_PROXY?.trim() || '').split(/[\s,]+/).filter(Boolean)
    const noProxy = [...new Set([...existing, host])].join(',')
    result.no_proxy = noProxy
    result.NO_PROXY = noProxy
  }
  const nodeDirectory = dirname(process.execPath)
  const windows = process.platform === 'win32'
  const search = env.PATH ?? (windows ? env.Path : '') ?? ''
  if (windows) delete result.Path
  const sameDirectory = path => windows ? path.toLowerCase() === nodeDirectory.toLowerCase() : path === nodeDirectory
  result.PATH = [nodeDirectory, ...search.split(delimiter).filter(path => path && !sameDirectory(path))].join(delimiter)
  return result
}

async function launch() {
  for (const name of ['DSH_HOME', 'DSH_PLUGINS_HOME']) {
    if (!process.env[name] || !isAbsolute(process.env[name])) throw Error(`${name} must be an explicit absolute directory`)
    if (await realpath(process.env[name]) !== process.env[name]) throw Error(`${name} must be a canonical directory`)
  }
  const port = Number(process.env.DSH_PORT)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('DSH_PORT must be explicit and between 1024 and 65535')
  const profile = process.env.DSH_PROFILE
  if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) throw Error('DSH_PROFILE must name one explicit profile')
  const config = JSON.parse(await readFile(join(process.env.DSH_PLUGINS_HOME, 'config.json'), 'utf8'))
  const env = launchEnvironment(process.env, config)
  console.log(`Starting DSH 0.1.5-rc.2 with Node ${NODE_VERSION} on loopback port ${port}`)
  const child = spawn(process.execPath, [runtimeBin, '--profile', profile, '--no-open', '--host', '127.0.0.1', '--port', String(port)], { env, stdio: 'inherit', windowsHide: true })
  const stop = signal => { if (child.exitCode === null) child.kill(signal) }
  process.on('SIGINT', () => stop('SIGINT'))
  process.on('SIGTERM', () => stop('SIGTERM'))
  child.on('error', error => { console.error(error.message); process.exitCode = 1 })
  child.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0) })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await launch()
