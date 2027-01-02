/**
 * The five engines of 接引擎: what the Host answers about each becomes one row, one sentence of Vora's and one
 * recommendation; and once the user is in the app, what stands above the composer until a model can answer. An engine
 * nobody has answered for yet is null.
 */
import { NODE_DOWNLOAD } from '../models/about.mjs'
import { labels } from './labels.mjs'

/** In the order they are shown, here and in the settings: what comes with Vora, what needs no account, then by how many have an account for it. */
export const ENGINES = [['dsh', 'DeepSeek Harness'], ['opencode', 'OpenCode'], ['chatgpt', 'ChatGPT'], ['antigravity', 'Antigravity CLI'], ['pi', 'Pi']]
export const nameOf = id => ENGINES.find(([known]) => known === id)[1]

/** Where their makers do not offer them, by their own lists on 2026-12-29 (docs/onboarding/README.md): Google leaves out the mainland only. */
const CLOSED = { chatgpt: ['OpenAI', ['CN', 'HK', 'MO']], antigravity: ['Google', ['CN']] }
/** Whether an engine is not offered where this computer's network comes out. An unknown region closes nothing. */
export const isClosed = (id, region) => CLOSED[id]?.[1].includes(region) ?? false

/** A task of the engine's own that goes on by itself; `signing-in` waits for the user in the browser. */
const RUNNING = ['installing', 'updating', 'signing-in']
export const isRunning = engine => RUNNING.includes(engine?.state)

/** Whether an engine answers. OpenCode goes on with its free models while its user signs in: it still names what is connected in it. */
export const isConnected = engine => engine?.state === 'connected' || engine?.state === 'signing-in' && Array.isArray(engine.names)

/**
 * DeepSeek Harness as an engine like the others.
 * @param {object} account State of the DeepSeek account and its keys (models/account.mjs).
 * @param {boolean} asked Whether the user's last step there was to sign in: only then a request that failed means the sign-in did.
 */
export function harnessOf({ status, catalog, attempt, error, requestError }, asked) {
  if (status === 'unavailable') return requestError ? { state: 'unread' } : null
  if (attempt) return { state: 'signing-in' }
  const keys = (catalog?.entries ?? []).filter(entry => (entry.engine ?? 'dsh') === 'dsh' && entry.configured !== false).length
  if (status === 'signed-in' || keys || catalog?.vora) return { state: 'connected', signedIn: status === 'signed-in', keys }
  return { state: 'signed-out', failure: (requestError ? asked : error) ? { kind: 'login', message: null } : null }
}

/** Pi brings no models: it can answer only once one of the user's keys runs on it. */
export const isUsable = (id, { engines, defaults }) => isConnected(engines[id]) && (id !== 'pi' || Boolean(defaults?.sources.some(source => source.engine === 'pi')))
export const usableOf = view => ENGINES.map(([id]) => id).filter(id => isUsable(id, view))

/** Whether an engine works and still has not named a model after several reads. */
export const isStuck = ({ unlisted, defaults }) => unlisted > 4 && !defaults?.current

/** Whether a model can answer now. */
export const isReady = view => usableOf(view).length > 0 && Boolean(view.defaults?.current)

/** Whether an engine works and its models are still being read. */
export const isReading = view => usableOf(view).length > 0 && !view.defaults?.current && !isStuck(view)
const isSettingUp = engine => engine?.state === 'installing' || engine?.state === 'updating'

/** The shortest way to a first model: an update needs no account, then what is installed and only has to be signed in to, then OpenCode, which needs neither. */
export function recommended({ engines, defaults, last, region }) {
  if (usableOf({ engines, defaults }).length || ENGINES.some(([id]) => isRunning(engines[id]))) return null
  // Whoever just installed one goes on with that one, and what failed is tried again.
  if (last && !isClosed(last, region) && (engines[last]?.failure || last !== 'dsh' && engines[last]?.state === 'signed-out')) return last
  if (engines.opencode?.state === 'outdated') return 'opencode'
  const installed = ['chatgpt', 'opencode', 'antigravity'].find(id => engines[id]?.state === 'signed-out' && !isClosed(id, region))
  return installed ?? (engines.opencode?.state === 'missing' ? 'opencode' : null)
}

const FAILED = { install: 'installFailed', update: 'updateFailed', login: 'loginFailed' }
const failureOf = (t, failure) => t[FAILED[failure.kind]](failure.message)

/**
 * One engine as its row shows it.
 * @param {string} id
 * @param {object} view The store's state (store.mjs).
 * @param {'zh' | 'en'} lang
 * @returns {{ sub: string, status: [string, 'ok' | 'warn' | 'off'], action: { label: string, task: string, url?: string } | null }} `task` is what the store runs for it, `url` the page it opens.
 */
export function rowOf(id, view, lang) {
  const t = labels[lang], engine = view.engines[id], name = nameOf(id), { state, failure } = engine, waiting = view.waiting === id
  const row = (sub, status, tone, task, label = t.actions[task]) => ({ sub, status: [t.states[status], tone], action: task ? { label, task } : null })
  const failed = failure ? failureOf(t, failure) : null
  if (state === 'unread') return row(t.unread, 'unread', 'warn', 'check')
  if (state === 'unavailable') return row(engine.message ?? t.unread, 'unavailable', 'warn', 'check')
  if (state === 'disconnected') return row(t.disconnected(name), 'disconnected', 'off', 'restore')
  if (state === 'installing') return row(t.step(engine.step ?? t.preparing), state, 'off', 'cancel')
  if (state === 'updating') return row(t.step(engine.step ?? t.updating), state, 'off', 'cancel')
  if (state === 'signing-in') return row(t.signingIn, state, 'off', 'cancel')
  if (state === 'connected') {
    if (id === 'pi' && !isUsable(id, view)) return row(t.piNeedsKey, 'installed', 'ok')
    // Its free models need no account, and with one there are more.
    if (id === 'opencode' && !engine.account) return row(failed ?? t.connected.opencode(engine), state, 'ok', 'login')
    return row(t.connected[id](engine), state, 'ok')
  }
  const closed = isClosed(id, view.region) && !failed && !waiting && t.closed(CLOSED[id][0], t.regions[view.region])
  if (id === 'chatgpt') {
    const app = engine.program?.app
    if (state === 'missing') return row(closed || (waiting ? t.afterDownload : t.missing.chatgpt), waiting ? 'waiting' : state, 'off', 'download')
    if (app) return row(closed || (waiting ? t.afterOpen(app) : t.signedOut.chatgpt), waiting ? 'waiting' : state, waiting ? 'off' : 'warn', 'open', t.open(app))
    return row(closed || t.loginByCommand, state, 'warn', 'copy', t.copyLogin)
  }
  if (state === 'signed-out') return row(failed ?? (closed || t.signedOut[id]), state, id === 'dsh' && !failed ? 'off' : 'warn', 'login')
  // Native Pi has no Node.js prerequisite.
  if (id === 'pi' && state === 'missing' && engine.node?.ready === false) {
    const { version } = engine.node
    const { action, ...rest } = row(waiting ? t.afterNode : version ? t.nodeOutdated(version) : t.nodeMissing, waiting ? 'waitingNode' : state, version && !waiting ? 'warn' : 'off', 'node')
    return { ...rest, action: { ...action, url: NODE_DOWNLOAD[lang] } }
  }
  // A copy installed outside Vora can require a manual update.
  const copies = engine.installable === false
  if (state === 'outdated') return row(failed ?? t.outdated(engine.version, engine.minimum), state, 'warn', copies ? 'copy' : 'update', copies ? t.copyUpdate : failed && engine.managed ? t.retry : undefined)
  const hint = copies ? t.installByCommand : engine.managed ? t.managed[id] : engine.app ? t.missingWithApp : t.missing[id]
  return row(failed ?? (closed || hint), 'missing', failed ? 'warn' : 'off',
    copies ? 'copy' : 'install', copies ? t.copyInstall : failed ? t.retry : undefined)
}

const accountOf = id => ({ dsh: 'DeepSeek', opencode: 'OpenCode' })[id] ?? 'Google'

/**
 * What Vora says, with ==the part that matters== marked.
 * @param {object} view The store's state; `looking` is whether the page still reveals what was found.
 */
export function lineOf({ looking, mode, ...view }, lang) {
  const t = labels[lang].lines, { engines, last, waiting } = view
  if (looking) return t.looking[mode]
  const now = last && engines[last], name = last && nameOf(last), usable = usableOf(view)
  if (isRunning(now)) return now.state === 'signing-in' ? t.signingIn(accountOf(last)) : t[now.state](name, last === 'opencode')
  if (now?.failure && !usable.includes(last)) return t.failed(name, now.failure.kind)
  if (last && waiting === last) return t.waiting[last]
  if (usable.length) {
    const own = usable.includes(last)
    if (!isReady(view)) return t[isStuck(view) ? 'stuck' : 'reading'](own ? name : nameOf(usable[0]))
    return own ? t.done(name) : t.found(usable.map(nameOf))
  }
  const best = recommended(view), state = engines[best]?.state
  if (best) return state === 'outdated' ? t.update(nameOf(best)) : state === 'signed-out' ? t.login(nameOf(best)) : t.install
  return t.none
}

/**
 * The button that goes on into the app. Its words say whether one can begin there, its weight whether now is the moment.
 * @param {object} view The store's state; `looking` is whether the rows are still being gone through.
 * @returns {{ words: 'enter' | 'enterEarly' | 'later', primary: boolean } | null} Null while what it would say is not known yet.
 */
export function buttonOf({ looking, mode, ...view }) {
  if (looking) return null
  if (isReady(view)) return { words: 'enter', primary: true }
  if (ENGINES.some(([id]) => view.engines[id]?.managed && isSettingUp(view.engines[id]))) return { words: 'enterEarly', primary: false }
  // A model comes without anything more from the user, or the canvas is where they go: its pictures are made with Vora's own.
  return { words: isSettingUp(view.engines.opencode) || isReading(view) || mode === 'canvas' ? 'enter' : 'later', primary: false }
}

/**
 * What stands above the composer while no model can answer: how far what was begun is, and the one step that goes on.
 * @returns {{ text: string, busy: boolean, action: { label: string, id?: string, task?: string } } | null} An action without a
 *   task opens the settings. Null while nothing is known yet.
 */
export function noticeOf(view, lang) {
  const { engines, last, region, waiting } = view, t = labels[lang], n = t.notice
  if (ENGINES.every(([id]) => !engines[id])) return null
  const say = (text, action, busy = false) => ({ text, busy, action }), look = { label: n.look }
  if (isReading(view)) return say(n.reading(nameOf(usableOf(view)[0])), look, true)
  function of(id) {
    const { state, failure, node, installable } = engines[id], name = nameOf(id)
    if (failure) return say(n.failed(name, failure.kind), { label: t.retry, id, task: failure.kind })
    if (state === 'installing') return say(n.installing(name, id), look, true)
    if (state === 'updating') return say(n.updating(name), look, true)
    if (state === 'signing-in') return say(t.signingIn, { label: t.actions.cancel, id, task: 'cancel' }, true)
    if (waiting === id) return say(id === 'pi' ? n.afterNode : state === 'missing' ? n.afterDownload : n.afterOpen, look, true)
    if (state === 'signed-out' && id !== 'dsh' && !isClosed(id, region)) return say(n.signedOut(name), { ...rowOf(id, view, lang).action, id })
    if (id === 'pi' && state === 'connected') return say(n.piNeedsKey, { label: n.addKey })
    if (id === 'pi' && state === 'missing' && node?.ready && installable) return say(n.nodeReady, { label: t.actions.install, id, task: 'install' })
    return null
  }
  // What brings a model by itself, what the user was at, whatever else goes on, and what only has to be signed in to.
  const order = [isSettingUp(engines.opencode) && 'opencode', last, ...ENGINES.map(([id]) => id).filter(id => isRunning(engines[id])), 'chatgpt', 'antigravity']
  for (const id of order) {
    const said = id && engines[id] && of(id)
    if (said) return said
  }
  return say(n.none, { label: n.setUp })
}

/** What Vora says in her chat until a model can answer: she knows what is on its way. */
export function waitingLine(view, lang) {
  const t = labels[lang].chat, { engines, last } = view
  if (isSettingUp(engines.opencode)) return t.installing
  if (isReading(view)) return t.reading
  return engines[last]?.state === 'signing-in' ? t.signingIn : t.none
}
