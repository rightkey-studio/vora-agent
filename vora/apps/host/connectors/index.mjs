/**
 * The app's connectors (MCP services): what the user added, their connections, and the tools they give the partners.
 * The partners' conductor reads `tools`, `list` and `onChange`; the settings page works through `request`. No key, header
 * or environment value leaves this module except to the service it belongs to.
 */
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { resolveDataHome } from '../../../packages/data-home/index.mjs'
import { setTimeout as delay } from 'node:timers/promises'
import { connectorOperations, joinCommand, splitCommand } from '../../../packages/client-api/connectors.mjs'
import { maskText } from '../../../packages/client-api/tool-details.mjs'
import { voraOrigin } from '../../../packages/account/config.js'
import { failure } from '../state.mjs'
import { ConnectorFailure } from './connection.mjs'
import { HIDDEN, maskAddress } from './mask.mjs'
import { readConnectors, writeConnectors } from './store.mjs'

export const VORA_CONNECTOR = 'vora'
const VORA_ADDRESS = '/api/v1/vora/mcp'
const TOOL_NAME_MAX = 64
const PREFIX_MAX = 24
const TEXT_MAX = 100_000
const DETAIL_MAX = 300
// What one connector may add to every request of every partner that has it on.
const TOOLS_MAX = 128
const DEFINITION_MAX = 32_000
const DEFINITIONS_MAX = 256_000
const DESCRIPTION_MAX = 4_000
// Shorter values also occur by chance in ordinary words.
const SECRET_MIN = 6
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 60_000, 300_000]
// Lost and not back after two more attempts: the service counts as gone, and its tools with it.
const LASTING_MISSES = 3
const LOCAL_ATTEMPTS = 5
const STABLE_MS = 60_000
const DROP_WAIT_MS = 5_000
const OUTPUT = { type: 'object', additionalProperties: true }

const short = value => createHash('sha256').update(value).digest('hex').slice(0, 8)

/** The part of the tool names that says which connector they belong to; names without Latin letters get a stable stand-in. */
export function prefixOf(name, id, taken) {
  const letters = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/gu, '_').replace(/^_+|_+$/gu, '').slice(0, PREFIX_MAX).replace(/_+$/u, '')
  // Gemini takes no function name that starts with a digit.
  const prefix = !letters ? 'mcp_' + short(id) : /^[0-9]/u.test(letters) ? 'mcp_' + letters : letters
  return taken.has(prefix) ? prefix + '_' + short(id) : prefix
}

/** The model's name for one tool: letters every provider takes, at most 64, and never the same for two tools. */
export function toolNameOf(prefix, name) {
  const joined = prefix + '__' + name
  const safe = joined.replace(/[^A-Za-z0-9_-]/gu, '_')
  if (safe === joined && safe.length <= TOOL_NAME_MAX) return safe
  const hash = short(joined)
  return safe.slice(0, TOOL_NAME_MAX - hash.length - 1) + '_' + hash
}

/** The tools a connector offers, in the service's order, within what a model request can carry. */
function offered(tools) {
  let left = DEFINITIONS_MAX
  const kept = []
  for (const tool of tools) {
    const description = String(tool.description ?? '').slice(0, DESCRIPTION_MAX)
    const size = description.length + JSON.stringify(tool.inputSchema).length
    if (kept.length === TOOLS_MAX || size > DEFINITION_MAX || size > left) continue
    left -= size
    kept.push({ ...tool, description: description || undefined })
  }
  return { tools: kept, omitted: tools.length - kept.length }
}

// Vora has an agent ask for a run with a sheet, which its website shows on the canvas. This app has no such sheet: the user runs the nodes beside the conversation.
const SHEETS = new Set(['request_approval', 'get_approval'])
const RUNS = ' In this app there is no request_approval. Only the user runs nodes: when they are ready, say in the conversation which ones you laid out and ask the user to run them on the canvas.'
/** Vora's own tools as partners here have them. */
const withoutSheets = tools => tools.filter(tool => !SHEETS.has(tool.name)).map(tool => tool.name === 'edit_canvas' || tool.description?.includes('request_approval')
  ? { ...tool, description: (tool.description ?? '').slice(0, DESCRIPTION_MAX - RUNS.length) + RUNS } : tool)

/** A result no longer than a model should be handed at once. Pictures stay whole. */
function clipped(result) {
  let left = TEXT_MAX
  const content = (Array.isArray(result?.content) ? result.content : []).map(block => {
    const text = block?.type === 'text' ? block.text : block?.type === 'resource' ? block.resource?.text : undefined
    if (typeof text !== 'string') return block
    const kept = text.length > left ? text.slice(0, left) + `\n（内容过长，只保留了前 ${left} 个字符）` : text
    left = Math.max(0, left - text.length)
    return { type: 'text', text: kept }
  })
  // Some services answer only in structured form.
  if (!content.length && result?.structuredContent !== undefined) return clipped({ ...result, content: [{ type: 'text', text: JSON.stringify(result.structuredContent) }] })
  return { content, ...(result?.isError === true ? { isError: true } : {}) }
}

/**
 * @param {object} options
 * @param {string} [options.file] Where the connectors are kept.
 * @param {{ signedIn: boolean, accessToken: () => Promise<string> }} options.account The Vora session the built-in connector uses.
 * @param {(spec: object, hooks: object) => Promise<object>} options.open Connects one connector (connection.mjs).
 * @param {() => void} [options.emit] Told whenever what `connectors/list` answers may have changed.
 * @param {number[]} [options.retryDelays]
 */
export function createConnectors({ dataHome, file = join(resolveDataHome(dataHome), 'connectors', 'connectors.json'),
  account, open, emit = () => {}, origin = voraOrigin(), retryDelays = RETRY_DELAYS_MS }) {
  const stored = readConnectors(file)
  const listeners = new Set()
  const entries = new Map()
  let closed = false
  let announced = false

  const entry = row => ({ row, status: 'off', reason: null, detail: '', link: null, opening: null, tools: [], omitted: 0, controller: null, timer: null, attempts: 0, misses: 0, since: 0, served: false })
  entries.set(VORA_CONNECTOR, entry({ id: VORA_CONNECTOR, name: 'Vora', prefix: VORA_CONNECTOR, kind: 'remote', builtin: true, url: origin + VORA_ADDRESS, enabled: !stored.disconnected.includes(VORA_CONNECTOR) }))
  for (const row of stored.connectors) entries.set(row.id, entry(row))

  const rows = () => [...entries.values()].map(item => item.row)
  function save(next = rows()) {
    writeConnectors(file, { connectors: next.filter(row => !row.builtin), disconnected: next.filter(row => row.builtin && !row.enabled).map(row => row.id) })
  }

  function changed() {
    if (announced || closed) return
    announced = true
    queueMicrotask(() => {
      announced = false
      if (closed) return
      for (const listener of listeners) listener()
      emit()
    })
  }

  function set(item, status, failed = null) {
    Object.assign(item, { status, reason: failed?.reason ?? null, detail: failed?.detail ? hide(item.row, failed.detail).slice(0, DETAIL_MAX) : '' })
    changed()
  }

  function hide(row, text) {
    // A program may print a value of several lines one by one, or as JSON.
    const secrets = [row.key, ...Object.values(row.headers ?? {}), ...Object.values(row.env ?? {}), ...maskAddress(row).secrets]
      .flatMap(value => value ? [value, JSON.stringify(value).slice(1, -1), ...value.split(/\r?\n/u)] : [])
      .filter(value => value.length >= SECRET_MIN).sort((a, b) => b.length - a.length)
    return maskText(secrets.reduce((out, secret) => out.replaceAll(secret, HIDDEN), String(text)))
  }

  // What went wrong often quotes the key; an ordinary result is the service's to word.
  function readable(row, result) {
    if (result.isError !== true) return result
    return { ...result, content: result.content.map(block => typeof block?.text === 'string' ? { ...block, text: hide(row, block.text) } : block) }
  }

  function specOf(row) {
    if (row.kind === 'local') return { command: row.command, args: row.args, env: row.env }
    if (!row.builtin) return { url: row.url, headers: async () => ({ ...row.headers, ...(row.key ? { Authorization: 'Bearer ' + row.key } : {}) }) }
    return { url: row.url, headers: async () => {
      try { return { Authorization: 'Bearer ' + await account.accessToken() } } catch (error) {
        throw new ConnectorFailure(error?.code === 'signed-out' ? 'signed-out' : 'unreachable', '')
      }
    } }
  }

  const serves = (item, tools) => offered(item.row.id === VORA_CONNECTOR ? withoutSheets(tools) : tools)

  // Ends whatever the entry is doing. The program of a local connector is gone before the next one starts.
  async function drop(item) {
    clearTimeout(item.timer)
    item.controller?.abort(new Error('connector closed'))
    const { link, opening } = item
    Object.assign(item, { controller: null, link: null, opening: null, timer: null })
    await link?.close()
    // One still starting ends its program too; the terminal's path, read before that, may take longer than anyone waits.
    if (opening) await Promise.race([opening, delay(DROP_WAIT_MS, undefined, { ref: false })])
  }

  async function connect(item, { quiet = false } = {}) {
    const ended = drop(item)
    const controller = item.controller = new AbortController()
    const current = () => item.controller === controller && !closed
    if (item.row.builtin && !account.signedIn) {
      item.controller = null
      item.tools = []
      set(item, 'signed-out')
      return ended
    }
    if (!quiet) set(item, 'connecting')
    await ended
    if (!current()) return
    let link
    try {
      const opening = open(specOf(item.row), {
        signal: controller.signal,
        onClose: () => { if (current()) lost(item) },
        onTools: tools => { if (current()) { Object.assign(item, serves(item, tools)); changed() } },
      })
      item.opening = opening.then(late => { if (!current()) return late.close() }, () => {})
      link = await opening
    } catch (error) {
      if (!current()) return
      const failed = error instanceof ConnectorFailure ? error : new ConnectorFailure('protocol', error?.message)
      if (!(error instanceof ConnectorFailure)) console.error('connectors: connecting failed:', hide(item.row, error?.stack ?? error))
      if (failed.reason === 'signed-out') {
        item.tools = []
        return set(item, 'signed-out')
      }
      return retry(item, failed)
    }
    if (!current()) return
    Object.assign(item, { link, opening: null, ...serves(item, link.tools), since: Date.now(), served: true, misses: 0 })
    set(item, 'on')
  }

  function lost(item, failed = new ConnectorFailure(item.row.kind === 'local' ? 'exited' : 'unreachable')) {
    item.link = null
    if (Date.now() - item.since > STABLE_MS) item.attempts = 0
    retry(item, failed)
  }

  // A service that may come back is asked again, ever less often. A refusal or a program that never ran waits for the user.
  function retry(item, failed) {
    const passing = item.row.kind === 'local' ? item.served && ['exited', 'timeout'].includes(failed.reason) && item.attempts < LOCAL_ATTEMPTS
      : ['unreachable', 'timeout'].includes(failed.reason)
    item.attempts += 1
    item.misses += 1
    if (!passing || item.misses >= LASTING_MISSES) item.tools = []
    if (passing) {
      item.timer = setTimeout(() => { run(connect(item, { quiet: true })) }, retryDelays[Math.min(item.attempts, retryDelays.length) - 1])
      item.timer.unref?.()
    }
    set(item, 'failed', failed)
  }

  const run = work => { work.catch(error => console.error('connectors:', error?.message)) }
  function start(item) {
    Object.assign(item, { attempts: 0, misses: 0, served: false })
    run(connect(item))
  }

  async function call(id, name, args, signal) {
    const item = entries.get(id)
    for (let again = false; ; again = true) {
      signal?.throwIfAborted()
      const link = item?.link
      if (!link) throw new Error(`连接器「${item?.row.name ?? id}」现在没有连上，请告诉用户在设置的「连接器」里查看`)
      const tool = item.tools.find(row => row.name === name)
      if (!tool) throw new Error(`连接器「${item.row.name}」已经没有 ${name} 这个工具`)
      try { return readable(item.row, clipped(await link.call(tool, args, signal))) } catch (error) {
        if (signal?.aborted) throw signal.reason
        if (error.lost && item.link === link) await connect(item, { quiet: true })
        if (error.forgotten && !again && item.link) continue
        throw new Error(hide(item.row, error?.message ?? error))
      }
    }
  }

  function view({ row, status, reason, detail, tools, omitted }) {
    return {
      id: row.id, name: row.name, kind: row.kind, builtin: Boolean(row.builtin), status, reason, detail,
      address: maskAddress(row).shown,
      hasKey: Boolean(row.key || Object.keys(row.headers ?? {}).length),
      env: Object.keys(row.env ?? {}),
      omitted: tools.length ? omitted : 0,
      tools: tools.map(tool => ({ name: tool.name, description: String(tool.description ?? '').slice(0, 500), readOnly: tool.annotations?.readOnlyHint === true })),
    }
  }

  const known = id => entries.get(id) ?? (() => { throw failure('not-found') })()
  function owned(id) {
    const item = known(id)
    if (item.row.builtin) throw failure('invalid-argument')
    return item
  }

  // What the page shows of an address hides the keys in it. Sent back unchanged it means the saved one.
  function address(shown, saved, original) {
    if (saved && shown === maskAddress(saved).shown) return original
    if (shown.includes(HIDDEN)) throw failure('connector-hidden')
    return shown
  }

  function rowOf(draft, others, previous) {
    if (others.some(row => row.name.toLowerCase() === draft.name.toLowerCase())) throw failure('connector-duplicate')
    const id = previous?.id ?? randomUUID()
    const base = { id, name: draft.name, prefix: prefixOf(draft.name, id, new Set(others.map(row => row.prefix))), enabled: true }
    if (draft.command !== undefined) {
      const saved = previous?.kind === 'local' ? previous : undefined
      const [command, ...args] = splitCommand(address(draft.command, saved, saved && joinCommand([saved.command, ...saved.args])))
      const env = {}
      for (const { name, value } of draft.env ?? []) {
        if (value === null && !Object.hasOwn(saved?.env ?? {}, name)) throw failure('invalid-argument')
        env[name] = value ?? saved.env[name]
      }
      return { ...base, kind: 'local', command, args, env }
    }
    const saved = previous?.kind === 'remote' ? previous : undefined
    const url = address(draft.url, saved, saved?.url)
    // A key goes only to the service it was entered for.
    const same = saved && new URL(saved.url).origin === new URL(url).origin ? saved : { key: '', headers: {} }
    const headers = draft.headers ? Object.fromEntries(draft.headers.map(row => [row.name, row.value])) : { ...same.headers }
    if (draft.key) for (const name of Object.keys(headers)) if (name.toLowerCase() === 'authorization') delete headers[name]
    return { ...base, kind: 'remote', url, key: draft.key ?? (draft.headers ? '' : same.key), headers }
  }

  const actions = {
    list: () => {},
    add({ connectors }) {
      const added = []
      for (const draft of connectors) added.push(rowOf(draft, [...rows(), ...added]))
      save([...rows(), ...added])
      for (const row of added) {
        entries.set(row.id, entry(row))
        start(entries.get(row.id))
      }
    },
    update({ id, connector }) {
      const item = owned(id)
      const row = rowOf(connector, rows().filter(other => other.id !== id), item.row)
      save(rows().map(other => other.id === id ? row : other))
      item.row = row
      item.tools = []
      start(item)
    },
    connect({ id }) {
      const item = known(id)
      if (!item.row.enabled) {
        const row = { ...item.row, enabled: true }
        save(rows().map(other => other.id === id ? row : other))
        item.row = row
      }
      start(item)
    },
    async disconnect({ id }) {
      const item = known(id)
      const row = { ...item.row, enabled: false }
      save(rows().map(other => other.id === id ? row : other))
      Object.assign(item, { row, tools: [], attempts: 0 })
      set(item, item.row.builtin && !account.signedIn ? 'signed-out' : 'off')
      await drop(item)
    },
    async remove({ id }) {
      const item = owned(id)
      save(rows().filter(row => row.id !== id))
      entries.delete(id)
      item.tools = []
      changed()
      await drop(item)
    },
  }

  for (const item of entries.values()) {
    if (item.row.enabled) start(item)
    else if (item.row.builtin && !account.signedIn) item.status = 'signed-out'
  }

  return {
    /** @returns {{ id: string, name: string, kind: string, builtin: boolean, status: string, count: number }[]} Every connector, for a partner's list. */
    list: () => [...entries.values()].map(({ row, status, tools }) => ({ id: row.id, name: row.name, kind: row.kind, builtin: Boolean(row.builtin), status, count: tools.length })),

    /** @returns {{ id: string, owner: string, trusted: boolean, tool: object }[]} What a partner that switched these connectors off still has. */
    tools: (disabled = []) => [...entries.values()].filter(({ row }) => row.enabled && !disabled.includes(row.id)).flatMap(({ row, tools }) => tools.map(tool => ({
      id: row.id, owner: row.name, trusted: Boolean(row.builtin),
      tool: {
        name: toolNameOf(row.prefix, tool.name), title: tool.name, description: `「${row.name}」${tool.description ?? tool.name}`,
        parameters: tool.inputSchema, output: OUTPUT, mcp: true, readOnly: tool.annotations?.readOnlyHint === true,
        execute: (args, { signal }) => call(row.id, tool.name, args, signal),
      },
    }))),

    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    /** The user may have signed in to Vora or out of it. */
    accountChanged() {
      const item = entries.get(VORA_CONNECTOR)
      if (closed || account.signedIn === (item.status !== 'signed-out')) return
      if (account.signedIn && item.row.enabled) return start(item)
      item.tools = []
      set(item, account.signedIn ? 'off' : 'signed-out')
      run(drop(item))
    },

    async request(operation, payload) {
      if (!Object.hasOwn(connectorOperations, operation) || !connectorOperations[operation](payload)) throw failure('invalid-argument')
      await actions[operation.slice('connectors/'.length)](payload)
      return { connectors: [...entries.values()].map(view) }
    },

    async close() {
      closed = true
      listeners.clear()
      await Promise.allSettled([...entries.values()].map(drop))
    },
  }
}
