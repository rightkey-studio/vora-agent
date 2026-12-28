/**
 * The five engines of 接引擎: what the Host answers about each becomes one row, one sentence of Vora's and one
 * recommendation. An engine nobody has answered for yet is null.
 */
import { labels } from './labels.mjs'

export const ENGINES = [['dsh', 'DeepSeek Harness'], ['chatgpt', 'ChatGPT'], ['opencode', 'OpenCode'], ['antigravity', 'Antigravity'], ['pi', 'Pi']]
export const nameOf = id => ENGINES.find(([known]) => known === id)[1]

/** A task of the engine's own that goes on by itself; `signing-in` waits for the user in the browser. */
const RUNNING = ['installing', 'updating', 'signing-in']
export const isRunning = engine => RUNNING.includes(engine?.state)

/**
 * DeepSeek Harness as an engine like the others.
 * @param {object} account State of the DeepSeek account and its keys (models/account.mjs).
 * @param {boolean} asked Whether the user's last step there was to sign in: only then a request that failed means the sign-in did.
 */
export function harnessOf({ status, catalog, attempt, error, requestError }, asked) {
  if (status === 'unavailable') return requestError ? { state: 'unread' } : null
  if (attempt) return { state: 'signing-in' }
  const keys = (catalog?.entries ?? []).filter(entry => (entry.engine ?? 'dsh') === 'dsh' && entry.configured !== false).length
  if (status === 'signed-in' || keys) return { state: 'connected', signedIn: status === 'signed-in', keys }
  return { state: 'signed-out', failure: (requestError ? asked : error) ? { kind: 'login', message: null } : null }
}

/** Pi brings no models: it can answer only once one of the user's keys runs on it. */
export const isUsable = (id, { engines, defaults }) => engines[id]?.state === 'connected' && (id !== 'pi' || Boolean(defaults?.sources.some(source => source.engine === 'pi')))
export const usableOf = view => ENGINES.map(([id]) => id).filter(id => isUsable(id, view))

/** Whether an engine works and still has not named a model after several reads. */
export const isStuck = ({ unlisted, defaults }) => unlisted > 4 && !defaults?.current

/** The shortest way to a first model: an update needs no account, then what is installed and only has to be signed in to, then OpenCode, which needs neither. */
export function recommended({ engines, defaults, last }) {
  if (usableOf({ engines, defaults }).length || ENGINES.some(([id]) => isRunning(engines[id]))) return null
  // Whoever just installed one goes on with that one, and what failed is tried again.
  if (last && (engines[last]?.failure || last !== 'dsh' && engines[last]?.state === 'signed-out')) return last
  if (engines.opencode?.state === 'outdated') return 'opencode'
  const installed = ['chatgpt', 'opencode', 'antigravity'].find(id => engines[id]?.state === 'signed-out')
  return installed ?? (engines.opencode?.state === 'missing' ? 'opencode' : null)
}

const FAILED = { install: 'installFailed', update: 'updateFailed', login: 'loginFailed' }
const failureOf = (t, failure) => t[FAILED[failure.kind]](failure.message)

/**
 * One engine as its row shows it.
 * @param {string} id
 * @param {object} view The store's state (store.mjs).
 * @param {'zh' | 'en'} lang
 * @returns {{ sub: string, status: [string, 'ok' | 'warn' | 'off'], action: { label: string, task: string } | null }} `task` is what the store runs for it.
 */
export function rowOf(id, view, lang) {
  const t = labels[lang], engine = view.engines[id], name = nameOf(id), { state, failure } = engine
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
    return row(t.connected[id](engine), state, 'ok')
  }
  if (id === 'chatgpt') {
    const app = engine.program?.app
    if (state === 'missing') return row(view.waiting ? t.afterDownload : t.missing.chatgpt, view.waiting ? 'waiting' : state, 'off', 'download')
    if (app) return row(view.waiting ? t.afterOpen(app) : t.signedOut.chatgpt, view.waiting ? 'waiting' : state, view.waiting ? 'off' : 'warn', 'open', t.open(app))
    return row(t.loginByCommand, state, 'warn', 'copy', t.copyLogin)
  }
  if (state === 'signed-out') return row(failed ?? t.signedOut[id], state, id === 'dsh' && !failed ? 'off' : 'warn', 'login')
  // Where Vora cannot run the publisher's script (Windows, or a copy it did not install) the user runs the command.
  const copies = engine.installable === false
  if (state === 'outdated') return row(failed ?? t.outdated(engine.version, engine.minimum), state, 'warn', copies ? 'copy' : 'update', copies ? t.copyUpdate : undefined)
  return row(failed ?? (copies ? t.installByCommand : engine.app ? t.missingWithApp : t.missing[id]), 'missing', failed ? 'warn' : 'off',
    copies ? 'copy' : 'install', copies ? t.copyInstall : failed ? t.retry : undefined)
}

/**
 * What Vora says, with ==the part that matters== marked.
 * @param {object} view The store's state; `looking` is whether the page still reveals what was found.
 */
export function lineOf({ looking, mode, ...view }, lang) {
  const t = labels[lang].lines, { engines, last, defaults, waiting } = view
  if (looking) return t.looking[mode]
  const now = last && engines[last], name = last && nameOf(last), usable = usableOf(view)
  if (isRunning(now)) return now.state === 'signing-in' ? t.signingIn(last === 'dsh' ? 'DeepSeek' : last === 'opencode' ? 'OpenCode' : 'Google') : t[now.state](name, last === 'opencode')
  if (now?.failure) return t.failed(name, now.failure.kind)
  if (last === 'chatgpt' && waiting) return t.waiting
  if (usable.length) {
    const own = usable.includes(last)
    if (!defaults?.current) return t[isStuck(view) ? 'stuck' : 'reading'](own ? name : nameOf(usable[0]))
    return own ? t.done(name) : t.found(usable.map(nameOf))
  }
  const best = recommended(view), state = engines[best]?.state
  if (best) return state === 'outdated' ? t.update(nameOf(best)) : state === 'signed-out' ? t.login(nameOf(best)) : t.install
  return t.none
}
