/**
 * What 接引擎 knows and does. It asks the Host about every engine at once, follows the tasks the user starts there, and
 * reads the default model again whenever an engine starts or stops being usable.
 */
import { harnessOf, isRunning, isStuck, usableOf } from './engines.mjs'

const PROGRAMS = ['opencode', 'antigravity', 'pi']
/** As often as the settings row asks a running task for its step. */
const TASK_MS = 1000
/** ChatGPT signs in in its own window, which may stand beside this one: no focus tells when it is done. */
const OUTSIDE_MS = 3000
/** A program that was just installed may need a moment before it lists its models. */
const MODELS_MS = 3000
const TASKS = { install: 'installing', update: 'updating', login: 'signing-in' }

/**
 * @param {object} options
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {ReturnType<typeof import('../models/account.mjs').modelAccount>} options.account The DeepSeek account and the user's keys.
 * @param {(account: object) => string} options.accountText A ChatGPT account in words.
 * @param {(kind: 'failed' | 'keyFailed' | 'copied') => void} options.notify
 */
export function createSetup({ request, account, accountText, notify }) {
  let view = { engines: { dsh: null, chatgpt: null, opencode: null, antigravity: null, pi: null }, defaults: null, unlisted: 0, last: null, waiting: false, stopping: null }
  const listeners = new Set()
  const timers = {}
  // An answer counts only while nothing newer was asked or started for that engine.
  const asked = {}
  // What the user does to one program goes to the Host in order: stopped before it has started, it would start after all.
  const queue = {}, pending = new Set()
  let running = false, left = false, signingIn = false, following = null, usable = ''

  function set(patch) {
    view = { ...view, ...patch }
    for (const listener of listeners) listener()
  }
  function later(id, ms, run) {
    clearTimeout(timers[id])
    timers[id] = running ? setTimeout(run, ms) : null
  }

  async function readDefaults() {
    const turn = asked.defaults = (asked.defaults ?? 0) + 1
    clearTimeout(timers.defaults)
    let { defaults } = view
    try { defaults = await request('preferences/default-model', {}) } catch { /* Asked again below, and the page says when that does not help. */ }
    if (!running || turn !== asked.defaults) return
    const waits = usableOf({ ...view, defaults }).length > 0 && !defaults?.current
    set({ defaults, unlisted: waits ? view.unlisted + 1 : 0 })
    if (waits) later('defaults', MODELS_MS, readDefaults)
    settle()
  }

  /** Once the user has gone on, an installation may still be running: the rest of the app learns of its models when it is done. */
  function settle() {
    if (!left || PROGRAMS.some(id => isRunning(view.engines[id])) || usableOf(view).length && !view.defaults?.current && !isStuck(view)) return
    stop()
    account.modelsChanged()
  }

  function put(id, engine) {
    const before = view.engines[id]
    // Installed but not signed in to is another state than before: the user goes on from there.
    const waiting = id === 'chatgpt' && view.waiting && engine.state === before?.state
    set({ engines: { ...view.engines, [id]: engine }, ...(id === 'chatgpt' && { waiting }) })
    if (isRunning(engine) && id !== 'dsh') later(id, TASK_MS, () => read(id))
    else if (waiting) later(id, OUTSIDE_MS, () => read(id))
    // Pi is asked for as installed: whether one of the keys runs on it is what the default models say.
    const now = JSON.stringify(Object.entries(view.engines).filter(([, engine]) => engine?.state === 'connected').map(([id, { signedIn, keys, plan, names }]) => [id, signedIn, keys, plan, names]))
    if (now === usable) return settle()
    usable = now
    set({ unlisted: 0 })
    void readDefaults()
  }

  const ask = id => id === 'chatgpt'
    ? request('partners/engines', {}).then(({ codex }) => ({ ...codex, plan: codex.account && accountText(codex.account) }))
    : request('partners/engines/' + id, {})

  async function read(id) {
    if (pending.has(id)) return
    const turn = asked[id] = (asked[id] ?? 0) + 1
    clearTimeout(timers[id])
    let engine
    try { engine = await ask(id) }
    catch { engine = isRunning(view.engines[id]) ? view.engines[id] : { state: 'unread' } }
    if (running && turn === asked[id]) put(id, engine)
  }

  const readHarness = () => {
    const engine = harnessOf(account.getSnapshot(), signingIn)
    if (engine && JSON.stringify(engine) !== JSON.stringify(view.engines.dsh)) put('dsh', engine)
  }
  function readAll() {
    void account.refresh()
    for (const id of ['chatgpt', ...PROGRAMS]) void read(id)
  }

  /** A task of a program: the row says at once that it runs, and the Host's answer takes over. */
  async function program(id, path, payload, task) {
    const { failure: _failure, ...before } = view.engines[id]
    asked[id] = (asked[id] ?? 0) + 1
    clearTimeout(timers[id])
    pending.add(id)
    if (task) set({ engines: { ...view.engines, [id]: { ...before, state: TASKS[task], step: null } } })
    else if (path === 'cancel') set({ stopping: id })
    const turn = queue[id] = (queue[id] ?? Promise.resolve()).then(async () => {
      try { return await request(`partners/engines/${id}/${path}`, payload) }
      catch {
        const now = await ask(id).catch(() => before)
        if (!task) notify('failed')
        return { ...now, failure: now.failure ?? (task && now.state === before.state ? { kind: task, message: null } : null) }
      }
    })
    const engine = await turn
    if (turn !== queue[id]) return
    pending.delete(id)
    if (view.stopping === id) set({ stopping: null })
    if (running) put(id, engine)
  }

  async function chatgpt(task) {
    try {
      if (task === 'download') await request('desktop/codex/download', {})
      else await request('partners/engines/codex/' + (task === 'open' ? 'open-app' : task), {})
    } catch { return notify('failed') }
    set({ waiting: task !== 'restore' })
    void read('chatgpt')
  }

  async function copy(id) {
    const engine = view.engines[id]
    try { await navigator.clipboard.writeText(id === 'chatgpt' ? engine.program.loginCommand : engine.command) }
    catch { return notify('failed') }
    notify('copied')
    if (id === 'chatgpt') { set({ waiting: true }); void read(id) }
  }

  function stop() {
    running = false
    following?.()
    following = null
    for (const id of Object.keys(timers)) clearTimeout(timers[id])
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => view,
    /** Starts asking. The answers are shown when the page is ready for them. */
    start() {
      if (running) return
      running = true
      const offAccount = account.subscribe(readHarness)
      const offHost = window.vora.subscribe(event => { if (event.type === 'host.status' && event.state === 'ready') readAll() })
      window.addEventListener('focus', readAll)
      following = () => { offAccount(); offHost(); window.removeEventListener('focus', readAll) }
      readHarness()
      readAll()
    },
    stop,
    /** The user goes on into the app, with or without a model. */
    leave() {
      left = true
      settle()
      if (running) account.modelsChanged()
    },
    /** @param {string} id Engine. @param {string} task What its row offers (`rowOf`). */
    run(id, task) {
      if (task !== 'check') set({ last: task === 'cancel' ? null : id })
      if (task === 'copy') return copy(id)
      if (id === 'dsh') signingIn = task === 'login'
      if (id === 'dsh') return task === 'login' ? account.signIn() : task === 'cancel' ? account.cancel() : account.refresh()
      if (task === 'check') return read(id)
      if (id === 'chatgpt') return chatgpt(task)
      if (task === 'cancel' || task === 'restore') return program(id, task, {})
      return program(id, 'start', { task }, task)
    },
    /** @returns {Promise<boolean>} Whether the key was kept. */
    async saveKey(key) {
      signingIn = false
      const kept = Boolean(await account.update('key', { key }))
      if (kept) set({ last: 'dsh' })
      else { notify('keyFailed'); void account.refresh() }
      return kept
    },
    async choose(route) {
      if (!await account.update('model/select', route)) { notify('failed'); void account.refresh() }
      await readDefaults()
    },
  }
}
