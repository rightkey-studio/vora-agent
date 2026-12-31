// A partner's own tools for Codex, mounted the way Cindy mounts its tools for
// Codex: an in-process MCP server on the loopback interface, spoken to over
// streamable HTTP, that Codex authenticates to with a bearer token it reads
// from its environment, and a URL per session in the thread's config that
// names whose tools answer. Modified from Cindy's codexHttpBridge and
// codexEnvironment (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE): written
// in JavaScript on node:http instead of the MCP SDK; kept are the random
// token passed through `bearer_token_env_var`, the localhost-only listener,
// the per-session route identity in the URL that fails closed when unknown,
// the per-thread `mcp_servers.<name>.*` overrides with Cindy's ten-minute
// startup and tool timeouts, and tools approved without asking, as Cindy
// configures its host tools. Cindy's provider registry, remote tunnels,
// persistent and per-session tokens, App servers, plugin policies and
// `_meta.threadId` routing are not ported: every route here serves the tools
// of one partner session, bound to that partner when the session is composed.
// Antigravity mounts the same routes as an ACP session's HTTP MCP server.

import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { codedToolMessage } from './tools.js'
import { silentLogger } from '../codex/app-server/client.js'

/** The MCP server name an engine knows the partner's tools by. */
export const PARTNER_MCP_SERVER = 'vora_partner'
/** The environment variable that carries the token to the Codex process. */
export const PARTNER_MCP_TOKEN_ENV = 'VORA_PARTNER_MCP_TOKEN'
// Cindy's MCP_TIMEOUT_SEC: a tool may take as long as Codex lets a turn wait.
const MCP_TIMEOUT_SEC = 10 * 60
const PATH = `/mcp/${PARTNER_MCP_SERVER}`
// Newest first; an initialize asking for another version is answered with the newest.
const PROTOCOL_VERSIONS = Object.freeze(['2025-06-18', '2025-03-26', '2024-11-05'])
const SERVER_INFO = Object.freeze({ name: 'vora-partner', version: '1.0.0' })
const BODY_LIMIT = 4 * 1024 * 1024
const SESSION_HEADER = 'mcp-session-id'

const RpcError = Object.freeze({ parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602 })

const isLoopback = address => address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
const isLoopbackOrigin = origin => {
  try { return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname) } catch { return false }
}

function sameSecret(presented, token) {
  const left = Buffer.from(presented)
  const right = Buffer.from(token)
  return left.length === right.length && timingSafeEqual(left, right)
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', chunk => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        reject(Object.assign(new Error('request body too large'), { status: 413 }))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

const isRequest = message => message !== null && typeof message === 'object' && typeof message.method === 'string' && 'id' in message
const failure = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })
const success = (id, result) => ({ jsonrpc: '2.0', id, result })

// A connector's result already is one of MCP. Its pictures stay pictures.
function toolResult(value, mcp) {
  if (mcp) return { content: value.content, isError: value.isError === true }
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError: false }
}

// A refusal is the tool's answer, so the model reads it, as with DSH.
function toolFailure(error) {
  return { content: [{ type: 'text', text: codedToolMessage(error) ?? error?.message ?? String(error) }], isError: true }
}

/**
 * The tools of one partner session at one URL. Closing it ends its MCP
 * sessions and stops its running calls; its URL answers nothing afterwards.
 */
class PartnerMcpRoute {
  constructor(bridge, tools, turn) {
    this.bridge = bridge
    this.id = randomUUID()
    this.tools = new Map(tools.map(tool => [tool.name, tool]))
    // The session's running turn, which a tool reads when it needs it (interface.js ToolCall).
    this.turn = turn
    // MCP session ID → the calls running in it, by JSON-RPC request ID.
    this.sessions = new Map()
  }

  get url() { return `${this.bridge.origin}${PATH}?route=${this.id}` }

  /** The MCP server entry that mounts these tools in an ACP session. */
  acpServer() {
    return { type: 'http', name: PARTNER_MCP_SERVER, url: this.url, headers: [{ name: 'Authorization', value: `Bearer ${this.bridge.token}` }] }
  }

  /** The server entry that mounts these tools in a Pi session, each shown to the model by its own name. */
  piServer() {
    return { name: PARTNER_MCP_SERVER, config: { url: this.url, headers: { Authorization: `Bearer ${this.bridge.token}` }, exposure: 'direct', timeout: MCP_TIMEOUT_SEC } }
  }

  /** The thread config that mounts these tools in Codex. */
  threadConfig() {
    const key = name => `mcp_servers.${PARTNER_MCP_SERVER}.${name}`
    return {
      [key('url')]: this.url,
      [key('bearer_token_env_var')]: PARTNER_MCP_TOKEN_ENV,
      [key('enabled')]: true,
      [key('startup_timeout_sec')]: MCP_TIMEOUT_SEC,
      [key('tool_timeout_sec')]: MCP_TIMEOUT_SEC,
      [key('default_tools_approval_mode')]: 'approve',
    }
  }

  openSession() {
    const id = randomUUID()
    this.sessions.set(id, new Map())
    return id
  }

  endSession(id) {
    const calls = this.sessions.get(id)
    if (!calls) return false
    this.sessions.delete(id)
    for (const call of calls.values()) call.abort(new Error('MCP session ended'))
    return true
  }

  close() {
    if (this.bridge.routes.get(this.id) !== this) return
    this.bridge.routes.delete(this.id)
    for (const id of [...this.sessions.keys()]) this.endSession(id)
  }

  /** Serves these tools from now on; a thread lists them again when it is next loaded. */
  setTools(tools) {
    this.tools = new Map(tools.map(tool => [tool.name, tool]))
  }

  listing() {
    return { tools: [...this.tools.values()].map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.parameters })) }
  }

  async call(sessionId, message) {
    const { name, arguments: args = {} } = message.params ?? {}
    const tool = this.tools.get(name)
    if (!tool) return failure(message.id, RpcError.invalidParams, `Unknown tool: ${name}`)
    const calls = this.sessions.get(sessionId)
    const controller = new AbortController()
    calls.set(message.id, controller)
    try {
      return success(message.id, toolResult(await tool.execute(args, { signal: controller.signal, callId: `${sessionId}:${message.id}`, turn: this.turn }), tool.mcp))
    } catch (error) {
      return success(message.id, toolFailure(error))
    } finally {
      if (calls.get(message.id) === controller) calls.delete(message.id)
    }
  }
}

/**
 * One loopback MCP endpoint for every partner session of one engine.
 * The token exists from construction, so the Codex process can be given it
 * when it starts; the listener opens on the first mount.
 */
export class PartnerMcpBridge {
  constructor({ logger = silentLogger } = {}) {
    this.logger = logger
    this.token = randomBytes(32).toString('hex')
    this.routes = new Map()
    this.server = null
    this.listening = null
    this.origin = null
    this.sockets = new Set()
    this.closed = false
  }

  /** The variables the Codex process needs to reach the partner tools. */
  environment() {
    return { [PARTNER_MCP_TOKEN_ENV]: this.token }
  }

  /** Serves `tools` at a URL of their own, listening first if nothing listens yet. */
  async mount(tools, turn) {
    await this.listen()
    if (this.closed) throw new Error('partner MCP bridge closed')
    const route = new PartnerMcpRoute(this, tools, turn)
    this.routes.set(route.id, route)
    return route
  }

  listen() {
    if (this.closed) return Promise.reject(new Error('partner MCP bridge closed'))
    this.listening ??= new Promise((resolve, reject) => {
      const server = createServer((request, response) => {
        this.handle(request, response).catch(error => {
          this.logger.error('partner MCP request failed', { message: error?.message ?? String(error) })
          if (!response.headersSent) response.writeHead(error?.status ?? 500)
          response.end()
        })
      })
      server.on('connection', socket => {
        this.sockets.add(socket)
        socket.on('close', () => this.sockets.delete(socket))
      })
      server.once('error', error => {
        this.listening = null
        reject(error)
      })
      server.listen(0, '127.0.0.1', () => {
        this.server = server
        this.origin = `http://127.0.0.1:${server.address().port}`
        resolve()
      })
    })
    return this.listening
  }

  /** Ends every route and stops listening; open connections are dropped. */
  async close() {
    this.closed = true
    for (const route of [...this.routes.values()]) route.close()
    // A listener still opening is closed once it is open.
    await this.listening?.catch(() => {})
    const server = this.server
    this.server = null
    if (!server) return
    const stopped = new Promise(resolve => server.close(() => resolve()))
    for (const socket of this.sockets) socket.destroy()
    await stopped
  }

  async handle(request, response) {
    const refuse = (status, headers = {}) => {
      response.writeHead(status, headers)
      response.end()
    }
    if (!isLoopback(request.socket.remoteAddress ?? '')) return refuse(403)
    // A web page cannot reach a partner's tools through the user's browser.
    if (request.headers.origin && !isLoopbackOrigin(request.headers.origin)) return refuse(403)
    const presented = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1]
    if (!presented || !sameSecret(presented, this.token)) {
      this.logger.warn('partner MCP request without the token refused')
      return refuse(401)
    }
    const url = new URL(request.url, this.origin)
    if (url.pathname !== PATH) return refuse(404)
    // An unknown route, or one whose session closed, serves nobody's tools.
    const route = this.routes.get(url.searchParams.get('route') ?? '')
    if (!route) return refuse(404)
    const version = request.headers['mcp-protocol-version']
    if (version && !PROTOCOL_VERSIONS.includes(version)) return refuse(400)
    const sessionId = request.headers[SESSION_HEADER]

    if (request.method === 'DELETE') return refuse(sessionId && route.endSession(sessionId) ? 204 : 404)
    // No stream of server-initiated messages: the tools never call back.
    if (request.method !== 'POST') return refuse(405, { Allow: 'POST, DELETE' })
    if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) return refuse(415)

    let body
    try {
      body = JSON.parse(await readBody(request))
    } catch (error) {
      if (error?.status) return refuse(error.status)
      return this.reply(response, 400, failure(null, RpcError.parse, 'Parse error'))
    }
    const batch = Array.isArray(body)
    const messages = batch ? body : [body]
    const initialize = messages.find(message => message?.method === 'initialize')
    if (initialize) {
      if (messages.length > 1) return this.reply(response, 400, failure(null, RpcError.invalidRequest, 'initialize must be sent alone'))
      const requested = initialize.params?.protocolVersion
      const opened = route.openSession()
      return this.reply(response, 200, success(initialize.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      }), { [SESSION_HEADER]: opened })
    }
    if (!sessionId) return this.reply(response, 400, failure(null, RpcError.invalidRequest, 'Mcp-Session-Id header required'))
    if (!route.sessions.has(sessionId)) return refuse(404)

    const answers = (await Promise.all(messages.map(message => this.answer(route, sessionId, message)))).filter(Boolean)
    if (answers.length === 0) return refuse(202)
    return this.reply(response, 200, batch ? answers : answers[0])
  }

  reply(response, status, payload, headers = {}) {
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers })
    response.end(JSON.stringify(payload))
  }

  // A notification or a response to us gets no answer.
  async answer(route, sessionId, message) {
    if (message?.method === 'notifications/cancelled') {
      route.sessions.get(sessionId)?.get(message.params?.requestId)?.abort(new Error('cancelled by the client'))
      return null
    }
    if (!isRequest(message)) return null
    switch (message.method) {
      case 'ping': return success(message.id, {})
      case 'tools/list': return success(message.id, route.listing())
      case 'tools/call': return route.call(sessionId, message)
      default: return failure(message.id, RpcError.methodNotFound, `Method not found: ${message.method}`)
    }
  }
}
