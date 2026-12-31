/**
 * What 接引擎 knows and does. It asks the Host about every engine at once, follows the tasks the user starts there, and
 * reads the default model again whenever an engine starts or stops being usable. The page and the chats share one: what
 * was begun there goes on in the app, and is told there.
 */
import { harnessOf, isConnected, isReading, isRunning, usableOf } from './engines.mjs'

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
 */
export function createSetup({ request, account, accountText }) {
  let view = { engines: { dsh: null, chatgpt: null, opencode: null, antigravity: null, pi: null }, defaults: null, failed: false, unlisted: 0, last: null, waiting: null, stopping: null, region: null }
  const listeners = new Set()
  const timers = {}
  // An answer counts only while nothing newer was asked or started for that engine.
  const asked = {}
  // What the user does to one program goes to the Host in order: stopped before it has started, it would start after all.
  const queue = {}, pending = new Set()
  let running = false, watchers = 0, signingIn = false, following = null, usable = '', told = '[[],null]', notify = () => {}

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
    let { defaults } = view, failed = false
    try { defaults = await request('preferences/default-model', {}) } catch { failed = true }
    if (!running || turn !== asked.defaults) return
    const waits = usableOf({ ...view, defaults }).length > 0 && !defaults?.current
    set({ defaults, failed, unlisted: waits ? view.unlisted + 1 : 0 })
    if (waits) later('defaults', MODELS_MS, readDefaults)
    const now = JSON.stringify([usableOf(view), defaults?.current ?? null])
    if (now !== told) {
      told = now
      account.modelsChanged()
    }
    settle()
  }

  /** With nobody looking it goes on only for what ends by itself: an installation, and the models it brings. */
  function settle() {
    if (!watchers && !PROGRAMS.some(id => isRunning(view.engines[id])) && !isReading(view)) stop()
  }

  function put(id, engine) {
    const before = view.engines[id]
    // Installed but not signed in to is another state than before: the user goes on from there.
    const waiting = view.waiting === id && engine.state === before?.state && !engine.node?.ready
    // Every return to the window asks again; the same answer redraws nothing.
    if (JSON.stringify(engine) !== JSON.stringify(before) || view.waiting === id && !waiting) {
      set({ engines: { ...view.engines, [id]: engine }, ...(view.waiting === id && !waiting && { waiting: null }) })
    }
    if (isRunning(engine) && id !== 'dsh') later(id, TASK_MS, () => read(id))
    else if (waiting && id === 'chatgpt') later(id, OUTSIDE_MS, () => read(id))
    // Pi is asked for as installed: whether one of the keys runs on it is what the default models say.
    const now = JSON.stringify(Object.entries(view.engines).filter(([, engine]) => isConnected(engine)).map(([id, { signedIn, keys, plan, account, names, ownConfig }]) => [id, signedIn, keys, plan, account, names, ownConfig]))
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
  /** Where the network comes out can change while the app is open. Not known is no reason to say anything. */
  async function readRegion() {
    const turn = asked.region = (asked.region ?? 0) + 1
    const region = await request('desktop/region', {}).catch(() => null)
    if (turn === asked.region) set({ region })
  }
  function readAll() {
    void readRegion()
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
    set({ waiting: task === 'restore' ? null : 'chatgpt' })
    void read('chatgpt')
  }

  async function copy(id) {
    const engine = view.engines[id]
    try { await navigator.clipboard.writeText(id === 'chatgpt' ? engine.program.loginCommand : engine.command) }
    catch { return notify('failed') }
    notify('copied')
    if (id === 'chatgpt') { set({ waiting: id }); void read(id) }
  }

  /** Node.js is the user's own to install: they come back from its page, and Pi is looked at again. */
  async function node(url) {
    try { await request('desktop/openExternal', { url }) }
    catch { return notify('failed') }
    set({ waiting: 'pi' })
  }

  function begin() {
    running = true
    const offAccount = account.subscribe(readHarness)
    const offHost = window.vora.subscribe(event => { if (event.type === 'host.status' && event.state === 'ready') readAll() })
    window.addEventListener('focus', readAll)
    following = () => { offAccount(); offHost(); window.removeEventListener('focus', readAll) }
    readHarness()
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
    /** @param {(kind: 'failed' | 'keyFailed' | 'copied') => void} listener Who tells the user what became of a step. */
    tell(listener) { notify = listener },
    /** Reads everything, and keeps up with it while somebody looks. @returns {() => void} Ends that. */
    watch() {
      watchers++
      // Models may have come or gone while nobody asked.
      usable = ''
      if (!running) begin()
      readAll()
      let looking = true
      return () => {
        if (!looking) return
        looking = false
        watchers--
        settle()
      }
    },
    /** @param {string} id Engine. @param {string} task What its row offers (`rowOf`). @param {string} [url] The page it opens. */
    run(id, task, url) {
      if (task !== 'check') set({ last: task === 'cancel' ? null : id })
      if (task === 'copy') return copy(id)
      if (id === 'dsh') signingIn = task === 'login'
      if (id === 'dsh') return task === 'login' ? account.signIn() : task === 'cancel' ? account.cancel() : account.refresh()
      if (task === 'check') return read(id)
      if (id === 'chatgpt') return chatgpt(task)
      if (task === 'node') return node(url)
      if (task === 'cancel' || task === 'restore') return program(id, task, {})
      return program(id, 'start', { task }, task)
    },
    /**
     * What the settings do with an engine besides.
     * @param {string} id Any engine but DeepSeek Harness.
     * @param {'disconnect' | 'own-config'} path
     * @param {object} [payload]
     */
    async change(id, path, payload = {}) {
      if (id !== 'chatgpt') return program(id, path, payload)
      try { await request('partners/engines/codex/' + path, payload) }
      catch { return notify('failed') }
      return read(id)
    },
    /** Something else than an engine changed what can be chosen: a key, or the choice itself. */
    readDefaults,
    async star(route, favorite) {
      const { favorites } = await request('partners/model/favorite', { ...route, favorite })
      if (view.defaults) set({ defaults: { ...view.defaults, favorites } })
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
