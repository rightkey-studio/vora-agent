/** One live MCP connection, on the client the bundled runtime ships. */
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { userPath } from './user-path.mjs'

const CONNECT_TIMEOUT_MS = 60_000
// A local program that ignores the version question is asked the older way after this long.
const PROBE_TIMEOUT_MS = 10_000
const CALL_TIMEOUT_MS = 5 * 60_000
const REDIRECTS = 3
const STDERR_TAIL = 16384
// What this process was started with concerns nobody the user starts.
const OWN_ENVIRONMENT = ['ELECTRON_RUN_AS_NODE', 'NODE_OPTIONS', 'NODE_PATH', 'NODE_CHANNEL_FD', 'NODE_CHANNEL_SERIALIZATION_MODE']

/** Why a connection could not be made: `reason` names it for the page, `detail` is what the other side said. */
export class ConnectorFailure extends Error {
  constructor(reason, detail = '') {
    super(detail || reason)
    this.name = 'ConnectorFailure'
    this.reason = reason
    this.detail = detail
  }
}

const sameOrigin = (left, right) => new URL(left).origin === new URL(right).origin

/**
 * Fetch with the connector's own headers, read again for every request. They never follow a redirect to another origin.
 * @param {() => Promise<Record<string, string>>} headers
 * @param {(status: number, challenge: string) => void} refused hears of every answer that asks for authorization.
 */
function authorizedFetch(headers, refused) {
  return async (input, init = {}) => {
    let url = String(input)
    for (let hop = 0; ; hop++) {
      const sent = new Headers(init.headers)
      for (const [name, value] of Object.entries(await headers())) sent.set(name, value)
      const response = await fetch(url, { ...init, headers: sent, redirect: 'manual' })
      if (response.status === 401 || response.status === 403) refused(response.status, response.headers.get('www-authenticate') ?? '')
      const location = [307, 308].includes(response.status) && response.headers.get('location')
      if (!location) return response
      const next = new URL(location, url).href
      if (hop >= REDIRECTS || !sameOrigin(url, next)) return response
      await response.body?.cancel()
      url = next
    }
  }
}

function causes(error) {
  const list = []
  for (let cause = error; cause && !list.includes(cause); cause = cause.cause) list.push(cause)
  return list
}

/**
 * Load the MCP client of the runtime, so the App ships no second copy.
 * @param {string} runtime Runtime directory.
 * @returns {Promise<(spec: object, hooks: object) => Promise<object>>} `open`, which connects one connector.
 */
export async function loadMcp(runtime) {
  const require = createRequire(join(runtime, 'package.json'))
  const { Client, StreamableHTTPClientTransport } = require('@modelcontextprotocol/client')
  const { StdioClientTransport } = require('@modelcontextprotocol/client/stdio')
  const { scrubbedParentEnv } = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-subprocess')))

  async function localTransport({ command, args, env }) {
    const base = scrubbedParentEnv()
    for (const name of Object.keys(base)) if (OWN_ENVIRONMENT.includes(name.toUpperCase()) || name.toUpperCase().startsWith('VORA_')) delete base[name]
    // Windows names the variable `Path`; two spellings in one environment would leave the winner to chance.
    const pathName = Object.keys(base).find(name => name.toUpperCase() === 'PATH') ?? 'PATH'
    base[pathName] = await userPath(base)
    return new StdioClientTransport({ command, args, env: { ...base, ...env }, cwd: homedir(), stderr: 'pipe' })
  }

  /**
   * @param {{ url: string, headers: () => Promise<Record<string, string>> } | { command: string, args: string[], env: object }} spec
   * @param {{ signal: AbortSignal, onClose: () => void, onTools: (tools: object[]) => void }} hooks `onClose` is told once, only
   * after the connection had been made and not when `close` ended it.
   * @returns {Promise<{ tools: object[], call: Function, close: () => Promise<void> }>}
   * @throws {ConnectorFailure}
   */
  return async function open(spec, { signal, onClose, onTools }) {
    signal.throwIfAborted()
    const local = Object.hasOwn(spec, 'command')
    let refusal = null
    let startError = null
    let stderr = ''
    let live = false
    let ended = false
    const transport = local ? await localTransport(spec)
      : new StreamableHTTPClientTransport(new URL(spec.url), { fetch: authorizedFetch(spec.headers, (status, challenge) => { refusal = { status, challenge } }) })
    if (local) transport.stderr?.on('data', chunk => { stderr = (stderr + chunk).slice(-STDERR_TAIL) })
    // A line cut at its start could show the rest of a key nobody recognizes any more.
    const lastWords = () => (stderr.length < STDERR_TAIL ? stderr : stderr.slice(stderr.indexOf('\n') + 1 || STDERR_TAIL)).trim().split('\n').at(-1).trim()

    const client = new Client({ name: 'vora-agent', version: '1.0.0' }, {
      capabilities: {},
      versionNegotiation: { mode: 'auto', ...(local ? { probe: { timeoutMs: PROBE_TIMEOUT_MS } } : {}) },
      listChanged: { tools: { autoRefresh: false, debounceMs: 200, onChanged: () => {
        if (live) list().then(tools => { if (live) onTools(tools) }, error => console.error('connectors: reading the changed tools failed:', error?.code ?? error?.name))
      } } },
    })
    // On Windows a missing program is found out only when the shell started for it ends; `connect` then fails for the closed pipe.
    client.onerror = error => { if (error?.syscall?.startsWith('spawn')) startError = error }
    // Tools that only run as background tasks need a protocol extension no engine here speaks.
    const list = async () => client.getServerCapabilities()?.tools === undefined ? []
      : (await client.listTools(undefined, { cacheMode: 'refresh', timeout: CONNECT_TIMEOUT_MS })).tools.filter(tool => tool.execution?.taskSupport !== 'required')

    async function close() {
      if (ended) return
      ended = true
      live = false
      // A server that keeps sessions is told this one is over; one that is gone cannot be.
      if (!local) await Promise.race([transport.terminateSession(), new Promise(resolve => setTimeout(resolve, 1000).unref())]).catch(() => {})
      await client.close().catch(() => {})
      await transport.close().catch(() => {})
    }

    function explain(error) {
      const chain = [...causes(startError), ...causes(error)]
      const known = chain.find(item => item instanceof ConnectorFailure)
      if (known) return known
      if (refusal) return new ConnectorFailure(/resource_metadata=/iu.test(refusal.challenge) ? 'sign-in' : 'unauthorized')
      const codes = chain.flatMap(item => [item.code, ...(item.errors ?? []).map(row => row.code)])
      if (local) {
        if (codes.includes('ENOENT')) return new ConnectorFailure('command-missing', spec.command)
        if (codes.includes('EACCES')) return new ConnectorFailure('command-refused', spec.command)
        if (codes.includes('REQUEST_TIMEOUT')) return new ConnectorFailure('timeout', lastWords())
        return new ConnectorFailure('exited', lastWords() || error?.message)
      }
      if (codes.includes('REQUEST_TIMEOUT')) return new ConnectorFailure('timeout')
      const status = chain.map(item => item.data?.status ?? item.status).find(Number.isInteger)
      if (status >= 500) return new ConnectorFailure('unreachable', 'HTTP ' + status)
      if (status) return new ConnectorFailure('protocol', 'HTTP ' + status)
      if (chain.some(item => item instanceof TypeError)) return new ConnectorFailure('unreachable', codes.find(code => typeof code === 'string' && /^(?:E[A-Z]+$|UND_|CERT_|DEPTH_|SELF_|UNABLE_)/u.test(code)) ?? '')
      return new ConnectorFailure('protocol', error?.message)
    }

    const stop = () => { void close() }
    signal.addEventListener('abort', stop, { once: true })
    let tools
    try {
      await client.connect(transport, { timeout: CONNECT_TIMEOUT_MS, signal })
      tools = await list()
      signal.throwIfAborted()
      if (ended) throw new ConnectorFailure('exited', lastWords())
    } catch (error) {
      const failure = signal.aborted ? signal.reason : explain(error)
      await close()
      throw failure
    } finally { signal.removeEventListener('abort', stop) }
    live = true
    client.onclose = () => {
      if (!live) return
      live = false
      ended = true
      onClose()
    }

    return {
      tools,
      close,
      /** @returns {Promise<object>} The MCP result as the service gave it. `error.lost` marks a connection that has to be made again. */
      async call(tool, args, callSignal) {
        refusal = null
        try {
          return await client.callTool({ name: tool.name, arguments: args }, { signal: callSignal, timeout: CALL_TIMEOUT_MS, resetTimeoutOnProgress: true, toolDefinition: tool })
        } catch (error) {
          if (callSignal?.aborted) throw callSignal.reason
          const chain = causes(error)
          const status = chain.map(item => item.data?.status ?? item.status).find(Number.isInteger)
          // The service forgot this session, so it ran nothing: the call may be made again on a new one.
          const forgotten = !local && status === 404 && Boolean(transport.sessionId)
          throw Object.assign(new Error(error?.message ?? String(error), { cause: error }), {
            forgotten,
            refused: refusal !== null,
            lost: forgotten || refusal !== null || chain.some(item => ['CONNECTION_CLOSED', 'NOT_CONNECTED'].includes(item.code)),
          })
        }
      },
    }
  }
}
