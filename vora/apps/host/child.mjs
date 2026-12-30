/** Private Electron child. Renderer processes have no handle to this channel. */
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, readFileSync } from 'node:fs'
import { ApiError, operations, validate } from '../../packages/client-api/index.mjs'
import { verifyRuntimeAsync } from './runtime-check.mjs'

const active = new Map()
const asked = new Map()
let app, service, closing, lock
const send = message => { if (process.connected) process.send(message) }

async function close() {
  if (closing) return
  closing = true
  const timer = setTimeout(() => process.exit(1), 10000)
  for (const controller of active.values()) controller.abort()
  try {
    await service?.close()
    await app?.shutdown.shutdown(0)
  } finally {
    clearTimeout(timer)
    lock?.close()
    if (process.connected) process.disconnect()
  }
}
process.once('disconnect', () => { if (!closing) void close() })

process.once('message', async ({ type, nonce, protocol, runtime, home, testMode, hostPool, withInterface, withDesktop }) => {
  const reply = message => send({ nonce, ...message })
  if (type !== 'init' || !nonce || home !== process.env.DSH_HOME || protocol !== 1) {
    reply({ type: 'failure', code: 'protocol-mismatch' })
    return
  }
  const desktop = withDesktop ? (operation, payload) => new Promise((resolve, reject) => {
    const id = randomUUID()
    asked.set(id, ({ code, value }) => code ? reject(Object.assign(new Error(code), { code })) : resolve(value))
    reply({ type: 'ask', id, operation, payload })
  }) : undefined
  let stage = 'invalid-runtime'
  try {
    const manifest = JSON.parse(readFileSync(join(runtime, 'runtime.json')))
    const target = { 'darwin-arm64': 'mac-arm64', 'win32-x64': 'win-x64' }[process.platform + '-' + process.arch]
    if (!target || manifest.target !== target || !/^[0-9a-f]{64}$/.test(manifest.sha256)) throw Error(stage)
    const contract = JSON.parse(readFileSync(new URL('./protocol.json', import.meta.url)))
    if (contract.protocol !== protocol) { reply({ type: 'failure', code: 'protocol-mismatch' }); return }
    const allowedEngine = testMode && manifest.mode === 'candidate' && process.env.VORA_CANDIDATE_ENGINE === manifest.upstream.commit
      ? manifest.upstream.commit
      : contract.engine
    if (manifest.upstream.commit !== allowedEngine || (contract.digest && contract.digest !== manifest.sha256)) throw Error(stage)
    stage = 'home-in-use'
    lock = new DatabaseSync(join(home, 'vora-host-lock.sqlite'))
    lock.exec('BEGIN EXCLUSIVE')
    stage = 'runtime-integrity'
    // The service definitions ship with the desktop. Only the engine needs the verified runtime.
    const [, { createService }] = await Promise.all([
      verifyRuntimeAsync(runtime, manifest.sha256),
      import('./service.mjs').catch(error => { stage = 'host-startup'; throw error }),
    ])
    if (closing) return
    // The pool is initialized. Programs launched by the engine inherit the user's settings.
    if (hostPool) delete process.env.UV_THREADPOOL_SIZE
    reply({ type: 'verified' })
    stage = 'host-startup'
    mkdirSync(process.env.VORA_DATA_HOME, { recursive: true })
    const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
    app = await start({ home })
    await app.ctx.loader.await()
    stage = 'missing-service'
    const { entries } = await app.ctx.get('pluginInventory').list()
    for (const plugin of JSON.parse(readFileSync(join(runtime, 'profile/node_modules/@vora/inventory.json'))).plugins) {
      if (!entries.some(entry => entry.moduleName === plugin && entry.enabled && entry.fiberPhase === 'active')) throw Error(stage)
    }
    service = await createService({ ctx: app.ctx, runtime, home, testMode, desktop, emit: event => reply({ type: 'event', event }),
      ...(withInterface && { onInterface: change => reply({ type: 'interface', change }) }) })
    if (closing) return
    process.on('message', async message => {
      if (message.type === 'shutdown') return close()
      if (message.type === 'answer') { asked.get(message.id)?.(message); asked.delete(message.id); return }
      if (message.type === 'cancel') { active.get(message.id)?.abort(); return }
      if (closing || message.type !== 'request' || active.has(message.id)) return
      const { id, operation, payload } = message
      const controller = new AbortController()
      active.set(id, controller)
      try {
        validate(operation, payload)
        const value = await service.request(operation, payload, controller.signal)
        reply({ type: 'reply', id, value })
      } catch (error) {
        reply({ type: 'reply', id, code: new ApiError(error.code).code })
      } finally { active.delete(id) }
    })
    reply({ type: 'ready', protocol: 1, capabilities: operations.filter(op => !/^(files|canvas)\//.test(op)) })
  } catch (error) {
    console.error('vora host: startup failed at', stage, error)
    reply({ type: 'failure', code: stage })
  }
})
