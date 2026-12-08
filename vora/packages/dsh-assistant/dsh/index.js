// @dsh-plugins/dsh-assistant —— Personal Home 的 Host 半边，也是本包的 DSH 适配层：
// 所有 DSH 调用都在 dsh/ 目录里，core/ 只依赖插件自己的接口。
//
// 伙伴系统（partner-runtime.js）由插件自己的消息库持有时间线，DSH 只是引擎句柄，
// 浏览器经 partner-rpc.js 的端点读写。用户的主助理是 Eva 的主任务：跨插件的
// assistantMain（main-partner.js）、HiEva 页面、维护执行器与上下文预览都只认它。
// 伙伴系统之前的 Assistant Main 已经退役：它的 Session 迁移后是 Eva 的 history，
// 只读；这里只保留它的预设登记（agent.js 让该预设的会话拒绝新轮次）与状态文件读取。
import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { chmod, lstat, open, readFile, rename, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { registerMaintenance } from './maintenance.js'
import { PartnerError } from '../core/partners/errors.js'
import { readBranches, switchBranch } from './git-branch.js'
import { createPartnerRpc, isPartnerEndpoint } from './partner-rpc.js'
import * as partnerRuntime from './partner-runtime.js'
import { ProductCapabilities } from '../core/engine/products.js'
import { createAssistantMain, evaLiveAgent } from './main-partner.js'
import { assistantContext, mainUsage } from './context.js'
import { load } from 'js-yaml'
import { entryListSchema } from '@deepseek-ai/cordis-plugin-include'

import { ASSISTANT_ROOT, cachedAssistantSettings, ensureAssistantHome } from './config.js'

export const name = 'dsh-assistant'
// Only what every plugin page needs: the partner runtime asks DSH for its
// engine services itself, so a DSH without one still opens HiEva (partner-runtime.js).
export const inject = ['webServer', 'connection']

export const ASSISTANT_PRESET = 'assistant'
export const STATE_FILE = join(ASSISTANT_ROOT, 'state.json')
export const PINS_FILE = join(ASSISTANT_ROOT, 'pins.json')
export const NAVIGATION_FILE = join(ASSISTANT_ROOT, 'navigation.json')

const RPC_CHANNEL = '/dsh-assistant'
const AGENT_PLUGIN = '@dsh-plugins/dsh-assistant/agent'
const LEGACY_AGENT_PLUGIN = '@dsh-plugins/assistant/agent'
const TIME_CONTEXT_PLUGIN = '@deepseek-ai/dsh-time-context'
const TIME_CONTEXT_ROW = Object.freeze([
  '- id: assistant-time-context',
  `  name: '${TIME_CONTEXT_PLUGIN}'`,
  '  config:',
  '    refreshIntervalMs: 0',
])
const INITIAL_STATE = Object.freeze({
  version: 1,
  activeSessionId: null,
  candidateSessionId: null,
  retiringSessionId: null,
  generation: 0,
})
const MAX_PINNED_WORKSPACES = 100
const NAVIGATION_VERSION = 2
const APP_ID_PATTERN = /^[a-z][a-z0-9-]{0,63}$/
const MAX_NAVIGATION_APPS = 100
const APP_PLACEMENTS = Object.freeze(['top', 'more'])
const INITIAL_NAVIGATION_STATE = Object.freeze({
  version: NAVIGATION_VERSION,
  collapsed: Object.freeze({ partners: false }),
  apps: Object.freeze({ order: Object.freeze([]), placement: Object.freeze({}) }),
})

class AssistantBadRequestError extends Error {}

function isNullableString(value) {
  return value === null || (typeof value === 'string' && value.length > 0)
}

export function validateAssistantState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Assistant state must be a JSON object')
  }
  if (value.version !== 1) throw new Error('unsupported Assistant state version')
  if (!isNullableString(value.activeSessionId)) throw new Error('activeSessionId must be a non-empty string or null')
  if (!isNullableString(value.candidateSessionId)) throw new Error('candidateSessionId must be a non-empty string or null')
  if (!isNullableString(value.retiringSessionId)) throw new Error('retiringSessionId must be a non-empty string or null')
  if (!Number.isSafeInteger(value.generation) || value.generation < 0) throw new Error('generation must be a non-negative integer')
  if (value.candidateSessionId !== null && value.retiringSessionId !== null) {
    throw new Error('candidateSessionId and retiringSessionId cannot both be set')
  }
  if (value.activeSessionId === null && value.generation !== 0) {
    throw new Error('generation must be zero before the first Main is promoted')
  }
  if (value.activeSessionId !== null && value.generation === 0) {
    throw new Error('generation must be positive when an active Main exists')
  }
  if (value.retiringSessionId !== null && value.activeSessionId === null) {
    throw new Error('retiringSessionId requires an active Main')
  }
  const ids = [value.activeSessionId, value.candidateSessionId, value.retiringSessionId].filter(Boolean)
  if (new Set(ids).size !== ids.length) throw new Error('Assistant state session ids must be distinct')
  return {
    version: 1,
    activeSessionId: value.activeSessionId,
    candidateSessionId: value.candidateSessionId,
    retiringSessionId: value.retiringSessionId,
    generation: value.generation,
  }
}

export async function readAssistantState(path = STATE_FILE) {
  let raw
  try {
    raw = await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { ...INITIAL_STATE }
    throw new Error('cannot read Assistant state: ' + (error?.message ?? error))
  }
  try {
    return validateAssistantState(JSON.parse(raw))
  } catch (error) {
    throw new Error('Assistant state is invalid; refusing to overwrite it: ' + (error?.message ?? error))
  }
}

// The DSH Sessions the retired Assistant Main named. They are Eva's from
// before the partner system, so engine UIs hide them like her own engine
// sessions; a state file that cannot be read hides nothing.
export async function retiredMainSessionIds(path = STATE_FILE) {
  try {
    const state = await readAssistantState(path)
    return [state.activeSessionId, state.candidateSessionId, state.retiringSessionId].filter(Boolean)
  } catch {
    return []
  }
}

export function validatePinnedWorkspaceState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Assistant pins state must be a JSON object')
  }
  if (value.version !== 1) throw new Error('unsupported Assistant pins state version')
  if (!Array.isArray(value.workspaceIds)) throw new Error('workspaceIds must be an array')
  if (value.workspaceIds.length > MAX_PINNED_WORKSPACES) {
    throw new Error(`workspaceIds cannot contain more than ${MAX_PINNED_WORKSPACES} entries`)
  }
  const workspaceIds = value.workspaceIds.map((workspaceId) => {
    if (typeof workspaceId !== 'string' || workspaceId.length === 0 || workspaceId.length > 256) {
      throw new Error('workspaceIds must contain non-empty strings no longer than 256 characters')
    }
    return workspaceId
  })
  if (new Set(workspaceIds).size !== workspaceIds.length) throw new Error('workspaceIds must be unique')
  return { version: 1, workspaceIds }
}

export async function readPinnedWorkspaceState(path = PINS_FILE) {
  let raw
  try {
    raw = await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { version: 1, workspaceIds: [] }
    throw new Error('cannot read Assistant pins state: ' + (error?.message ?? error))
  }
  try {
    return validatePinnedWorkspaceState(JSON.parse(raw))
  } catch (error) {
    throw new Error('Assistant pins state is invalid; refusing to overwrite it: ' + (error?.message ?? error))
  }
}

export function validateNavigationState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Assistant navigation state must be a JSON object')
  }
  if (value.version !== NAVIGATION_VERSION) throw new Error('unsupported Assistant navigation state version')
  if (!isPlainObject(value.collapsed) || Object.keys(value.collapsed).join() !== 'partners' || typeof value.collapsed.partners !== 'boolean') {
    throw new Error('collapsed must contain exactly the boolean group partners')
  }
  return { version: NAVIGATION_VERSION, collapsed: { partners: value.collapsed.partners }, apps: validateAppNavigation(value.apps) }
}

// Where each product entry sits (the top level or 更多) and their shared order. Only what the user changed is kept:
// a product with no saved placement takes the one it declares, and products never ordered follow the saved order.
function validateAppNavigation(apps) {
  if (!isPlainObject(apps) || Object.keys(apps).sort().join() !== 'order,placement') throw new Error('apps must contain exactly order and placement')
  const { order, placement } = apps
  if (!Array.isArray(order) || order.length > MAX_NAVIGATION_APPS || order.some(id => typeof id !== 'string' || !APP_ID_PATTERN.test(id))) {
    throw new Error('apps.order must list at most ' + MAX_NAVIGATION_APPS + ' product ids')
  }
  if (new Set(order).size !== order.length) throw new Error('apps.order must not repeat a product')
  if (!isPlainObject(placement)) throw new Error('apps.placement must be an object')
  const entries = Object.entries(placement)
  if (entries.length > MAX_NAVIGATION_APPS || entries.some(([id, where]) => !APP_ID_PATTERN.test(id) || !APP_PLACEMENTS.includes(where))) {
    throw new Error('apps.placement must map product ids to ' + APP_PLACEMENTS.join(' or '))
  }
  return { order: [...order], placement: Object.fromEntries(entries) }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function initialNavigationState() {
  return validateNavigationState(INITIAL_NAVIGATION_STATE)
}

// Folding is a replaceable view preference, unlike session or pin state: content that does not match the current
// schema (damage, or an earlier Assistant layout under the same name and version) reads as the defaults, and the
// next toggle replaces it. Only an unreadable file is an error.
export async function readNavigationState(path = NAVIGATION_FILE) {
  let raw
  try {
    raw = await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return initialNavigationState()
    throw new Error('cannot read Assistant navigation state: ' + (error?.message ?? error))
  }
  try {
    return validateNavigationState(JSON.parse(raw))
  } catch {
    return initialNavigationState()
  }
}

async function assertPrivateDirectory(path) {
  const info = await lstat(path)
  if (!info.isDirectory()) throw new Error(path + ' is not a directory')
  const uid = typeof process.getuid === 'function' ? process.getuid() : undefined
  if (uid !== undefined && info.uid !== uid) throw new Error(path + ' belongs to another user')
  await chmod(path, 0o700)
}

async function writePrivateJsonState(normalized, path, temporaryPrefix) {
  const parent = dirname(path)
  await assertPrivateDirectory(parent)
  try {
    const existing = await lstat(path)
    if (!existing.isFile()) throw new Error(path + ' is not a regular file')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  const temporary = join(parent, temporaryPrefix + randomUUID() + '.tmp')
  let handle
  try {
    handle = await open(temporary, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600)
    await handle.writeFile(JSON.stringify(normalized, null, 2) + '\n', 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporary, path)
    await chmod(path, 0o600)
  } catch (error) {
    await handle?.close().catch(() => {})
    await unlink(temporary).catch(() => {})
    throw error
  }
}

export async function writePinnedWorkspaceState(state, path = PINS_FILE) {
  return writePrivateJsonState(validatePinnedWorkspaceState(state), path, '.pins-')
}

export async function writeNavigationState(state, path = NAVIGATION_FILE) {
  return writePrivateJsonState(validateNavigationState(state), path, '.navigation-')
}

export function rewriteAssistantComposition(content) {
  if (typeof content !== 'string' || content === '') throw new Error('preset composition is empty')
  const lines = content.split('\n')
  const topLevelRows = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.startsWith('- id: '))
    .map((row, position, rows) => ({
      ...row,
      end: rows[position + 1]?.index ?? lines.length,
    }))
  const rowNames = (row) => lines.slice(row.index + 1, row.end).flatMap((line) => {
    const match = line.match(/^  name:\s*(?:'([^']+)'|"([^"]+)"|([^\s#]+))\s*(?:#.*)?$/)
    return match === null ? [] : [match[1] ?? match[2] ?? match[3]]
  })
  const ensureTimeContext = () => {
    const rows = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.startsWith('- id: '))
      .map((row, position, all) => ({ ...row, end: all[position + 1]?.index ?? lines.length }))
    const timeRows = rows.filter(({ line }) => line === TIME_CONTEXT_ROW[0])
    if (timeRows.length > 1) throw new Error('Assistant preset contains duplicate assistant-time-context rows')
    if (rows.some((row) => row.line !== TIME_CONTEXT_ROW[0] && rowNames(row).includes(TIME_CONTEXT_PLUGIN))) {
      throw new Error('Assistant time context plugin must have exactly one managed top-level row')
    }
    if (timeRows.length === 1) {
      const row = timeRows[0]
      const actual = lines.slice(row.index, row.end)
      while (actual.at(-1) === '') actual.pop()
      if (actual.join('\n') !== TIME_CONTEXT_ROW.join('\n')) {
        throw new Error('assistant-time-context row contains unsupported fields')
      }
      return
    }
    const identity = rows.find(({ line }) => line === '- id: assistant-identity')
    if (identity === undefined) throw new Error('Assistant preset is missing assistant-identity')
    lines.splice(identity.end, 0, ...TIME_CONTEXT_ROW)
  }
  const managedRows = topLevelRows.filter(({ line }) => line === '- id: assistant-identity')
  if (managedRows.length > 1) throw new Error('Assistant preset contains duplicate assistant-identity rows')
  if (managedRows.length === 1) {
    const managed = managedRows[0].index
    if (![AGENT_PLUGIN, LEGACY_AGENT_PLUGIN].some(plugin => lines[managed + 1] === `  name: '${plugin}'`)) {
      throw new Error('assistant-identity row is not owned by @dsh-plugins/dsh-assistant')
    }
    const end = managedRows[0].end
    if (lines.slice(managed + 2, end).some((line) => line.trim() !== '')) {
      throw new Error('assistant-identity row contains unsupported fields')
    }
    if (topLevelRows.some(({ index, line }) => index !== managed && line === '- id: persona')) {
      throw new Error('managed Assistant preset cannot contain another top-level persona')
    }
    if (topLevelRows.some((row) => row.index !== managed && rowNames(row).some(plugin => [AGENT_PLUGIN, LEGACY_AGENT_PLUGIN].includes(plugin)))) {
      throw new Error('Assistant identity plugin must have exactly one top-level row')
    }
    if (topLevelRows.some((row) => row.index !== managed && rowNames(row).includes('@deepseek-ai/dsh-persona'))) {
      throw new Error('managed Assistant preset cannot contain another top-level persona')
    }
    lines[managed + 1] = `  name: '${AGENT_PLUGIN}'`
    ensureTimeContext()
    return lines.join('\n')
  }
  const personaRows = topLevelRows.filter(({ line }) => line === '- id: persona')
  if (personaRows.length !== 1) throw new Error('copied preset must have exactly one top-level persona row')
  const start = personaRows[0].index
  let end = start + 1
  while (end < lines.length && !lines[end].startsWith('- id: ')) end++
  if (lines[start + 1] !== "  name: '@deepseek-ai/dsh-persona'") {
    throw new Error('assistant preset persona row is not the expected DSH standard persona')
  }
  lines.splice(start, end - start, '- id: assistant-identity', `  name: '${AGENT_PLUGIN}'`)
  ensureTimeContext()
  return lines.join('\n')
}

function hasAssistantIdentityRow(content) {
  try {
    rewriteAssistantComposition(content)
  } catch {
    return false
  }
  return content.split('\n').includes('- id: assistant-identity')
}

async function writeAtomicText(path, text, mode = 0o600) {
  const parent = dirname(path)
  const temporary = join(parent, '.' + randomUUID() + '.tmp')
  let handle
  try {
    const existing = await lstat(path)
    if (!existing.isFile()) throw new Error(path + ' is not a regular file')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  try {
    handle = await open(temporary, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, mode)
    await handle.writeFile(text, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporary, path)
    await chmod(path, mode)
  } catch (error) {
    await handle?.close().catch(() => {})
    await unlink(temporary).catch(() => {})
    throw error
  }
}

// Desktop 0.2.1 registers plugin-owned presets; Web 0.1.5 only copies user presets (KB-145).
export async function provisionAssistantPreset(agentPresets, retain = () => {}) {
  if (typeof agentPresets.register === 'function') {
    const existing = (await agentPresets.list()).find(row => row.id === ASSISTANT_PRESET)
    if (existing) {
      const rows = load((await agentPresets.readDocument(ASSISTANT_PRESET)).content, { schema: entryListSchema })
      if (!rows.some(row => row.id === 'assistant-identity' && row.name === AGENT_PLUGIN)) throw Error('Assistant preset id is occupied by an unmanaged preset')
      if (existing.broken) throw Error('Assistant preset is broken: ' + existing.broken)
      return ASSISTANT_PRESET
    }
    const rows = load((await agentPresets.readDocument('standard')).content, { schema: entryListSchema })
    if (!Array.isArray(rows) || rows.filter(row => row.id === 'persona' && row.name === '@deepseek-ai/dsh-persona').length !== 1) throw Error('Standard preset must contain exactly one persona')
    const plugins = rows.map(row => row.id === 'persona' ? { id: 'assistant-identity', name: AGENT_PLUGIN } : row)
    plugins.push({ id: 'assistant-time-context', name: TIME_CONTEXT_PLUGIN, config: { refreshIntervalMs: 0 } })
    const dispose = await agentPresets.register({ id: ASSISTANT_PRESET, name: 'Assistant', description: 'Personal Home 的独立个人助理 Agent。', order: 0, plugins })
    retain(dispose)
    const preset = (await agentPresets.list()).find(row => row.id === ASSISTANT_PRESET)
    if (!preset || preset.broken) throw Error('Assistant preset activation failed: ' + (preset?.broken ?? 'not registered'))
    return ASSISTANT_PRESET
  }
  const source = await agentPresets.read('standard')
  let preset = (await agentPresets.list()).find((row) => row.id === ASSISTANT_PRESET)
  let copied = false
  if (preset === undefined) {
    await agentPresets.copy('standard', ASSISTANT_PRESET, 'Assistant')
    preset = (await agentPresets.list()).find((row) => row.id === ASSISTANT_PRESET)
    copied = true
  }
  if (preset === undefined) throw new Error('Assistant preset copy did not appear in the preset roster')
  if (preset.trust !== 'user') throw new Error('Assistant preset id is occupied by a non-user preset')
  if (preset.broken !== undefined && !copied) throw new Error('Assistant preset is broken: ' + preset.broken)

  const current = await agentPresets.read(ASSISTANT_PRESET)
  let next
  if (hasAssistantIdentityRow(current)) next = rewriteAssistantComposition(current)
  else if (copied || current === source) next = rewriteAssistantComposition(current)
  else throw new Error('Assistant preset already exists and is not managed by @dsh-plugins/dsh-assistant')

  if (next !== current) await writeAtomicText(preset.path, next)
  await writeAtomicText(
    join(dirname(preset.path), 'preset.yml'),
    'name: Assistant\ndescription: Personal Home 的独立个人助理 Agent。\norder: 0\n',
  )
  return preset.path
}

// HiEva's view preferences: pinned projects, the folded partner group and where the product entries sit. Writes
// go out one after another, so the newest request decides what is kept.
export class HiEvaPreferences {
  constructor({ pinsFile = PINS_FILE, navigationFile = NAVIGATION_FILE } = {}) {
    this.pinsFile = pinsFile
    this.navigationFile = navigationFile
    this.tail = Promise.resolve()
  }

  run(operation) {
    const current = this.tail.then(operation, operation)
    this.tail = current.catch(() => {})
    return current
  }

  pinnedWorkspaces() {
    return this.run(async () => ({ workspaceIds: (await readPinnedWorkspaceState(this.pinsFile)).workspaceIds }))
  }

  setPinnedWorkspaces(workspaceIds) {
    return this.run(async () => {
      await readPinnedWorkspaceState(this.pinsFile)
      const state = validatePinnedWorkspaceState({ version: 1, workspaceIds })
      await writePinnedWorkspaceState(state, this.pinsFile)
      return { workspaceIds: state.workspaceIds }
    })
  }

  navigation() {
    return this.run(async () => {
      const { collapsed, apps } = await readNavigationState(this.navigationFile)
      return { collapsed, apps }
    })
  }

  setNavigation({ collapsed, apps }) {
    return this.run(async () => {
      const state = validateNavigationState({ version: NAVIGATION_VERSION, collapsed, apps })
      await writeNavigationState(state, this.navigationFile)
      return { collapsed: state.collapsed, apps: state.apps }
    })
  }
}

function ok(value) {
  return { ok: true, value }
}

function failure(error) {
  if (error instanceof PartnerError) {
    return { ok: false, error: { code: error.code, message: error.message, details: {} } }
  }
  if (error instanceof AssistantBadRequestError) {
    return { ok: false, error: { code: 'bad-request', message: error.message, details: { issues: [] } } }
  }
  return { ok: false, error: { code: 'command-error', message: error?.message ?? String(error), details: {} } }
}

function isEmptyPayload(payload) {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload) && Object.keys(payload).length === 0
}

function exactPayload(endpoint, payload, keys) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AssistantBadRequestError(endpoint + ' payload must be an object')
  }
  if (Object.keys(payload).length !== keys.length || keys.some(key => !Object.hasOwn(payload, key))) {
    throw new AssistantBadRequestError(endpoint + ' payload must contain only ' + keys.join(', '))
  }
  return payload
}

// A validation failure of the stored preference is the caller's bad request.
async function preferenceWrite(write, field) {
  try {
    return await write()
  } catch (error) {
    if (new RegExp(field).test(error?.message ?? '')) throw new AssistantBadRequestError(error.message)
    throw error
  }
}

/**
 * @param {{ preferences: HiEvaPreferences, partners: () => Function, mainSession: () => object | null, settings?: () => object }} options
 *   `partners` serves the partner endpoints once the partner runtime is up;
 *   `mainSession` is the DSH Session Eva's canonical session runs on now, if open.
 */
export function createAssistantRpcHandler({ preferences, partners, mainSession, settings = cachedAssistantSettings }) {
  return async (endpoint, payload, signal) => {
    try {
      if (isPartnerEndpoint(endpoint)) return ok(await partners()(endpoint, payload, signal))
      if (endpoint === 'context/preview') {
        if (!isEmptyPayload(payload)) throw new AssistantBadRequestError('context/preview payload must be empty')
        return ok(assistantContext(settings(), mainSession()))
      }
      if (endpoint === 'context/usage') return ok(mainUsage(mainSession(), payload))
      if (endpoint === 'pins/list') {
        if (!isEmptyPayload(payload)) throw new AssistantBadRequestError('pins/list payload must be an empty object')
        return ok(await preferences.pinnedWorkspaces())
      }
      if (endpoint === 'pins/set') {
        const { workspaceIds } = exactPayload(endpoint, payload, ['workspaceIds'])
        return ok(await preferenceWrite(() => preferences.setPinnedWorkspaces(workspaceIds), 'workspaceIds'))
      }
      if (endpoint === 'git/branches') {
        const { path } = exactPayload(endpoint, payload, ['path'])
        return ok(await readBranches(path))
      }
      if (endpoint === 'git/switch') {
        const { path, branch } = exactPayload(endpoint, payload, ['path', 'branch'])
        if (typeof branch !== 'string') throw new AssistantBadRequestError('git/switch branch must be a string')
        return ok(await switchBranch(path, branch))
      }
      if (endpoint === 'navigation/get') {
        if (!isEmptyPayload(payload)) throw new AssistantBadRequestError('navigation/get payload must be an empty object')
        return ok(await preferences.navigation())
      }
      if (endpoint === 'navigation/set') {
        const { collapsed, apps } = exactPayload(endpoint, payload, ['collapsed', 'apps'])
        return ok(await preferenceWrite(() => preferences.setNavigation({ collapsed, apps }), '^(collapsed|apps)'))
      }
      throw new AssistantBadRequestError('unknown Assistant endpoint: ' + endpoint)
    } catch (error) {
      return failure(error)
    }
  }
}

// `config.codex` says where the partner runtime looks for the user's Codex (partner-runtime.js).
export async function apply(ctx, config = {}) {
  const home = await ensureAssistantHome()
  // The retired Main's preset, so its Session still opens read-only.
  if (cachedAssistantSettings().enabled) ctx.inject(['agentPresets'], scope => provisionAssistantPreset(scope.agentPresets, dispose => scope.effect(() => dispose)))
  // What product plugins give Eva's main task; it outlives a restart of the partner runtime.
  const products = new ProductCapabilities()
  ctx.plugin(partnerRuntime, { root: ASSISTANT_ROOT, products, ...(config?.codex ? { codex: config.codex } : {}) })
  const main = createAssistantMain(ctx, products)
  ctx.provide('assistantMain', main)
  let partnerRpc = null
  const partners = () => {
    const runtime = ctx.get('assistantPartners')
    if (!runtime) throw new PartnerError('runtime-unavailable', '伙伴运行时尚未就绪')
    partnerRpc ??= createPartnerRpc(runtime, { retiredSessionIds: () => retiredMainSessionIds() })
    return partnerRpc
  }
  const mainSession = () => evaLiveAgent(ctx.get('assistantPartners'))?.session ?? null
  ctx.inject(['tools', 'skills', 'webServer', 'sessions'], scope => registerMaintenance(scope, { root: ASSISTANT_ROOT, home, main, mainAgent: () => evaLiveAgent(ctx.get('assistantPartners')) }))
  ctx.connection.register(ctx, RPC_CHANNEL,
    createAssistantRpcHandler({ preferences: new HiEvaPreferences(), partners, mainSession }),
    { authority: 'loopback' },
  )
}

export const __test = {
  INITIAL_STATE,
  INITIAL_NAVIGATION_STATE,
  RPC_CHANNEL,
  AssistantBadRequestError,
}
