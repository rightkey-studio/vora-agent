/** Run the independent Host against one disposable local stdio MCP server. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const name = 'vora_fixture'
const tool = 'mcp__vora_fixture__marker'

async function server(root) {
  const stop = setInterval(() => { if (existsSync(join(root, 'disconnect'))) process.exit(0) }, 100)
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const { id, method, params } = JSON.parse(line)
      if (id === undefined) continue
      let result
      if (method === 'initialize') {
        result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version: '1.0.0' } }
      } else if (method === 'tools/list') {
        result = { tools: [{ name: 'marker', description: 'Return a test marker', inputSchema: { type: 'object', properties: {} } }] }
      } else if (method === 'tools/call') {
        assert.equal(params.name, 'marker')
        assert(!existsSync(join(root, 'called')))
        const text = randomUUID()
        writeFileSync(join(root, 'called'), text)
        result = { content: [{ type: 'text', text }] }
      } else if (method === 'ping') result = {}
      const value = result === undefined ? { error: { code: -32601, message: 'Method not supported' } } : { result }
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...value }) + '\n')
    }
  } finally { clearInterval(stop) }
}

async function until(read, check) {
  let state
  for (let i = 0; i < 80; i++) {
    state = await read()
    if (check(state)) return state
    await delay(125)
  }
  throw Error('MCP test timed out ' + JSON.stringify(state).slice(-1200))
}

async function verify(ctx, request, root, events) {
  const { id: chatId } = await request('tasks/draft', {})
  const send = text => request('partners/send', { chatId, clientId: randomUUID(), text })
  const chat = () => request('partners/chat', { chatId })
  const catalog = () => request('tools/mcp', { chatId })
  await send('hello')
  await until(chat, state => !state.task.running && state.messages.some(row => row.content.text === 'offline-ok'))
  assert(!(await catalog()).tools.includes(tool))
  const dispose = ctx.mcpManager.register(name, {
    transport: 'stdio', command: process.execPath, args: [import.meta.filename, '--server', root], cwd: root,
    reconnect: { enabled: false }, startupTimeoutMs: 6000,
  })
  try {
    const connected = await until(catalog, state => state.servers.some(item => item.name === name && item.state === 'connected'))
    assert.deepEqual(connected.servers.find(item => item.name === name), { name, state: 'connected', count: 1 })
    assert(connected.tools.includes(tool))
    assert(events.length)
    await send('#MCP')
    const complete = state => state.messages.some(row => row.role === 'tool_result')
    let result = await until(chat, state => state.interactions.length > 0 || complete(state))
    if (result.interactions.length) {
      assert.equal(result.interactions.length, 1)
      await request('partners/respond', { chatId, interactionId: result.interactions[0].id, answer: { decision: 'allow' } })
    }
    result = await until(chat, state => complete(state) && !state.task.running)
    const marker = readFileSync(join(root, 'called'), 'utf8')
    assert.equal(result.messages.filter(row => row.role === 'tool_use' && row.content.name === tool).length, 1)
    assert.equal(result.messages.filter(row => row.role === 'tool_result' && row.content.text.includes(marker)).length, 1)
    events.length = 0
    writeFileSync(join(root, 'disconnect'), 'disconnect')
    await until(catalog, state => state.servers.some(item => item.name === name && item.state === 'failed'))
    assert(events.length, 'Host did not send the disconnect event')
    assert(events.every(event => Object.keys(event).length === 1 && event.type === 'mcp.changed'))
  } finally { dispose() }
  await until(catalog, state => !state.tools.includes(tool) && !state.servers.some(item => item.name === name))
}

async function host(runtime) {
  const root = process.cwd()
  const home = join(root, 'home')
  assert.equal(process.env.DSH_HOME, home)
  const { start } = await import(pathToFileURL(join(runtime, 'boot.mjs')))
  const { createService } = await import('../apps/host/service.mjs')
  const app = await start({ home, port: 0 })
  let code = 1
  try {
    const events = []
    const emit = event => { if (event.type === 'mcp.changed') events.push(event) }
    const service = await createService({ ctx: app.ctx, home, runtime, emit, testMode: true })
    try { await verify(app.ctx, service.request, root, events) } finally { await service.close() }
    writeFileSync(join(root, 'mcp.ok'), 'ok')
    code = 0
  } catch (error) { console.error(error) }
  finally { await app.shutdown.shutdown(code) }
}

if (process.argv[2] === '--server') {
  await server(process.argv[3])
} else if (process.argv[2] === '--host') {
  await host(process.argv[3])
} else {
  const runtime = realpathSync(process.argv[2])
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'vora-mcp-test-')))
  try {
    mkdirSync(join(root, 'home'))
    const result = spawnSync(process.execPath, [import.meta.filename, '--host', runtime], {
      cwd: root, timeout: 45000, killSignal: 'SIGKILL', stdio: 'inherit',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: root, USERPROFILE: root,
        TMPDIR: root, TEMP: root, TMP: root, APPDATA: root, LOCALAPPDATA: root, CODEX_HOME: join(root, '.codex'),
        DSH_HOME: join(root, 'home'), DSH_PLUGINS_HOME: join(root, 'plugins'), DSH_VORA_PROVIDER: 'mock' },
    })
    if (result.error) throw result.error
    assert.equal(result.status, 0)
    assert.equal(readFileSync(join(root, 'mcp.ok'), 'utf8'), 'ok')
    console.log('MCP stdio discovery, tool execution, disconnect event and removal passed')
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 })
  }
}
