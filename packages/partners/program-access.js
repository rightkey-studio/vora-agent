// How the partners reach an official program the user installed (Antigravity,
// OpenCode, Pi): `programLink` is the engine on it, `programAccess` the settings
// row's side, its state and the task the user started there. What differs per
// program is a description of it (program-kinds.js).

import { PartnerError } from './core/partners/errors.js'

export const RESTORE_ACTION = '在设置的「模型引擎」里恢复'

const missingMessage = kind => `没找到 ${kind.program}。在设置的「模型引擎」里安装后再试`
const disconnectedMessage = kind => `${kind.source.name} 已断开。在设置的「模型引擎」里恢复后再用`

/**
 * The engine on the user's own program: attached while the program is there and the user has not disconnected it.
 * @param {object} options
 * @param {ReturnType<typeof import('./program-kinds.js').antigravityKind>} options.kind
 * @param {import('./core/engine/conductor.js').PartnerConductor} options.conductor
 * @param {import('./core/engine/connection.js').EngineConnection} options.connection
 * @param {import('./core/engine/default-model.js').DefaultModelChoice} options.defaultChoice
 * @param {object} options.engineOptions - what every engine on a program takes: `dataDir`, `logger`, `shrinkImage`.
 */
export function programLink({ kind, conductor, connection, defaultChoice, engineOptions }) {
  let engine = null
  const find = () => {
    if (engine || conductor.closed || connection.disconnected) return
    const located = kind.find()
    if (!located.found) return
    engine = kind.createEngine({
      ...engineOptions, binaryPath: located.path, args: located.args,
      ownConfig: () => connection.ownConfig,
      preferredModel: () => {
        const chosen = defaultChoice.read()
        return chosen?.engine === kind.id ? chosen : null
      },
    })
    conductor.attachEngine(engine)
  }
  const detach = async () => {
    if (!engine) return
    const leaving = engine
    engine = null
    await conductor.detachEngine(kind.id)
    await leaving.shutdown()
  }
  const absent = (code, message, action) => ({ engine: kind.id, ...kind.source, code, message, action })
  return {
    find,
    unavailable: () => (connection.disconnected ? disconnectedMessage(kind) : missingMessage(kind)),
    absent() {
      if (kind.wanted?.() === false) return []
      if (connection.disconnected) return [absent('disconnected', disconnectedMessage(kind), RESTORE_ACTION)]
      find()
      return engine ? [] : [absent('missing', missingMessage(kind), '在设置的「模型引擎」里安装后再打开')]
    },
    get engine() { return engine },
    get disconnected() { return connection.disconnected },
    get ownConfig() { return connection.ownConfig },
    async disconnect() {
      connection.disconnected = true
      await detach()
    },
    restore() {
      connection.disconnected = false
      find()
    },
    setOwnConfig(enabled) {
      if (enabled) kind.assertOwnConfig?.(engineOptions.dataDir)
      connection.ownConfig = enabled
      engine?.renew()
    },
    // The settings row saw who is signed in, or finished a task: what the engine knew of the program may be over.
    learned(state) {
      if (state === 'signed-out') engine?.forgetModels()
      else if (state === 'connected') find()
    },
    changed() {
      find()
      engine?.renew()
    },
    close: detach,
  }
}

const TASK_STATES = Object.freeze({ install: 'installing', update: 'updating', login: 'signing-in' })

/**
 * The settings row's side of a program: its state and the task the user started there.
 * @param {{ kind: ReturnType<typeof import('./program-kinds.js').antigravityKind>, link?: ReturnType<typeof programLink> | null }} options
 */
export function programAccess({ kind, link = null }) {
  let task = null
  let failure = null
  // What the program last said of itself. Asking takes seconds, and the choices about the connection change none of it.
  let seen = null
  const probe = async () => { seen = await kind.probe(link); return seen }
  const view = state => {
    if (task) return { ...state, state: TASK_STATES[task.kind], step: task.step, failure: null }
    if (!link) return { ...state, failure }
    return { ...state, ...(state.state === 'connected' && link.disconnected ? { state: 'disconnected' } : {}), ownConfig: link.ownConfig, failure }
  }
  const chosen = async () => view(seen ?? await probe())
  const stop = async () => {
    const running = task
    running?.cancel()
    if (running?.finishing) await running.finishing
    if (task === running) task = null
  }
  return {
    async status() {
      // A running task changes what the program says only when it ends.
      if (task) return chosen()
      const state = await probe()
      if (!task) link?.learned(state.state)
      return view(state)
    },
    async start(name) {
      if (!Object.hasOwn(TASK_STATES, name)) throw new PartnerError('invalid-argument', `unknown ${kind.program} task ${name}`)
      if (task) return chosen()
      const state = await probe()
      if (task) return chosen()
      const refused = kind.refusal(name, state, link)
      if (refused) throw new PartnerError(`${kind.id}-task-refused`, refused)
      failure = null
      const entry = { kind: name, step: null, cancel: () => {} }
      task = entry
      const running = kind.run(name, { state, link, onStep: step => { entry.step = step } })
      entry.cancel = running.cancel
      const settled = running.done.then(async result => {
        if (task !== entry) return
        // A Windows update publishes a different executable. Release the old
        // engine before the next status request can see the new version.
        if (result.replaced) await link?.close()
        task = null
        failure = result.ok || !result.message ? null : { kind: name, message: result.message }
        if (result.ok) link?.changed()
      }).catch(error => {
        if (task === entry) task = null
        failure = { kind: name, message: error.message }
      })
      if (state.managed && name !== 'login') entry.finishing = settled
      return chosen()
    },
    async disconnect() { await link.disconnect(); return chosen() },
    // A program disconnected may not have been asked for its account; it is now.
    async restore() { link.restore(); return kind.asksEngine ? this.status() : chosen() },
    async setOwnConfig(enabled) { link.setOwnConfig(enabled); return chosen() },
    async cancel() { await stop(); return this.status() },
    async close() { await stop(); await link?.close() },
  }
}
