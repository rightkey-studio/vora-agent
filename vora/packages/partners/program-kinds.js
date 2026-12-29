// The official programs the partners can run on, described for
// program-access.js: how each is found, asked for its state, installed,
// updated and signed in to.

import { AGY_MINIMUM_VERSION, findAgy, probeAntigravity, startAgyInstall, startAgyLogin, startAgyUpdate } from './core/antigravity/cli.js'
import { ANTIGRAVITY_ENGINE_ID, ANTIGRAVITY_SOURCE, AntigravityEngine } from './core/antigravity/engine.js'
import { agyArguments } from './core/antigravity/host.js'
import { OPENCODE_MINIMUM_VERSION, findOpencode, startOpencodeInstall } from './core/opencode/cli.js'
import { OPENCODE_ENGINE_ID, OPENCODE_SOURCE, OpencodeEngine } from './core/opencode/engine.js'
import { probeOpencode } from './core/opencode/probe.js'
import { PartnerError } from './core/partners/errors.js'
import { PI_MINIMUM_VERSION, PI_NODE_MISSING, findPi, probePi, startPiInstall, startPiUpdate } from './core/pi/cli.js'
import { PI_ENGINE_ID, PI_SOURCE, PiEngine } from './core/pi/engine.js'

/**
 * @param {{ env?: NodeJS.ProcessEnv, locations?: readonly string[], appLocations?: readonly string[], install?: typeof startAgyInstall }} [options] -
 *   `env` is laid over this process's own; the rest narrows where the program is looked for, for checks.
 */
export function antigravityKind({ env = {}, locations, appLocations, install = startAgyInstall } = {}) {
  const environment = { ...process.env, ...env }
  const needs = { install: 'missing', update: 'outdated', login: 'signed-out' }
  const refused = { install: 'Antigravity CLI 已经装好', update: '现在不需要更新', login: '现在不能登录' }
  return {
    id: ANTIGRAVITY_ENGINE_ID, source: ANTIGRAVITY_SOURCE, program: 'Antigravity CLI', minimum: AGY_MINIMUM_VERSION,
    find: () => findAgy({ env: environment, ...(locations ? { locations } : {}) }),
    createEngine: options => new AntigravityEngine({ ...options, env: environment }),
    probe: (_link, located) => probeAntigravity({ env: environment, locations, appLocations, located }),
    refusal: (task, state) => (state.state !== needs[task] || (task === 'install' && !state.installable) ? refused[task] : null),
    run: (task, { state, onStep }) => (task === 'install' ? install({ env: environment, onStep })
      : task === 'update' ? startAgyUpdate(state.path, { env: environment }) : startAgyLogin(state.path, { env: environment })),
    assertOwnConfig(dataDir) {
      if (!agyArguments({ dataDir, ownConfig: true })) throw new PartnerError('own-config-unavailable', '你的 Antigravity 配置和 Vora 的数据不在同一个磁盘，不能沿用')
    },
  }
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, locations?: readonly string[], install?: typeof startOpencodeInstall, timeouts?: object, openUrl?: (url: string) => Promise<void> }} [options] -
 *   as for Antigravity; `openUrl` opens the sign-in page in the user's browser.
 */
export function opencodeKind({ env = {}, locations, install = startOpencodeInstall, timeouts, openUrl = async () => { throw new Error('无法打开浏览器') } } = {}) {
  const environment = { ...process.env, ...env }
  const find = () => findOpencode({ env: environment, ...(locations ? { locations } : {}) })
  const refusals = {
    install: state => (state.state === 'missing' && state.installable ? null : 'OpenCode 已经装好'),
    update: state => (state.state === 'outdated' && state.installable ? null : '现在不能更新'),
    login: (state, link) => (link?.engine && (state.state === 'signed-out' || (state.state === 'connected' && !state.account)) ? null : '现在不能登录'),
  }
  return {
    id: OPENCODE_ENGINE_ID, source: OPENCODE_SOURCE, program: 'OpenCode', minimum: OPENCODE_MINIMUM_VERSION,
    // Its account is asked through the engine's own server, so a disconnected one is not asked.
    asksEngine: true,
    find,
    createEngine: options => new OpencodeEngine({ ...options, env: environment, ...(timeouts ? { timeouts } : {}) }),
    probe: (link, located = find()) => probeOpencode({ located, env: environment, service: link?.engine?.service ?? null, ...(locations ? { locations } : {}) }),
    refusal: (task, state, link) => refusals[task](state, link),
    run: (task, { link, onStep }) => (task === 'login' ? link.engine.service.login({ onStep, open: openUrl }) : install({ env: environment, onStep })),
  }
}

/**
 * @param {{ env?: NodeJS.ProcessEnv, locations?: readonly string[], install?: typeof startPiInstall, timeouts?: object, keys?: () => Promise<import('./core/pi/engine.js').PiKey[]>, wanted?: () => boolean }} [options] -
 *   as for Antigravity; `keys` are the API keys the user gave to Pi, and `wanted` says whether there are any: without
 *   one a missing Pi is no failure to show.
 */
export function piKind({ env = {}, locations, install = startPiInstall, timeouts, keys = async () => [], wanted = () => false } = {}) {
  const environment = { ...process.env, ...env }
  const find = () => findPi({ env: environment, ...(locations ? { locations } : {}) })
  const needs = { install: 'missing', update: 'outdated' }
  return {
    id: PI_ENGINE_ID, source: PI_SOURCE, program: 'Pi', minimum: PI_MINIMUM_VERSION, wanted, find,
    createEngine: ({ args, ...options }) => new PiEngine({ ...options, args, keys, env: environment, ...(timeouts ? { timeouts } : {}) }),
    probe: (_link, located = find()) => probePi({ located, env: environment }),
    refusal(task, state) {
      if (state.state !== needs[task] || !state.installable) return task === 'install' ? 'Pi 已经装好' : '现在不能更新'
      return task === 'install' && state.node?.ready === false ? PI_NODE_MISSING : null
    },
    run: (task, { onStep }) => (task === 'install' ? install({ env: environment, onStep }) : startPiUpdate(find(), { env: environment })),
  }
}
