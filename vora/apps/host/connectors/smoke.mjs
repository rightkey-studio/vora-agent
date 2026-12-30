/** The Host with real MCP services: a local program and a remote address that wants a key, from the page's requests to a partner's tool call. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const KEY = 'fixture-key-0123456789'
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const inputSchema = { type: 'object', properties: { title: { type: 'string' } } }

function answer({ method, params }) {
  if (method === 'initialize') return { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1.0.0' } }
  if (method === 'ping') return {}
  if (method === 'tools/list') return { tools: [
    { name: 'search', description: '搜索页面', inputSchema, annotations: { readOnlyHint: true } },
    { name: 'create', description: '新建页面', inputSchema },
  ] }
  if (method !== 'tools/call') return null
  if (params.name === 'search') return { content: [{ type: 'text', text: '找到 ' + params.arguments.title }, { type: 'image', data: PNG, mimeType: 'image/png' }] }
  appendFileSync(process.env.FIXTURE_LOG, params.arguments.title + '\n')
  return { content: [{ type: 'text', text: '已新建 ' + params.arguments.title }] }
}
const reply = message => {
  const result = answer(message)
  return { jsonrpc: '2.0', id: message.id, ...(result ? { result } : { error: { code: -32601, message: 'Method not supported' } }) }
}

if (process.argv[2] === '--server') {
  assert.equal(process.env.FIXTURE_KEY, KEY)
  assert.equal(process.env.DSH_HOME, undefined, 'the Host keeps its own environment from the programs it starts')
  for await (const line of createInterface({ input: process.stdin })) {
    const message = JSON.parse(line)
    if (message.id !== undefined) process.stdout.write(JSON.stringify(reply(message)) + '\n')
  }
  process.exit(0)
}

const { createSupervisor } = await import('../supervisor.mjs')
const runtime = realpathSync(process.argv[2])
const root = realpathSync(mkdtempSync(join(tmpdir(), 'vora-connectors-host-')))
const home = join(root, 'home')
const log = join(root, 'created.log')
for (const key of Object.keys(process.env)) if (!/^(PATH|SYSTEMROOT|WINDIR|PATHEXT|COMSPEC|SHELL)$/iu.test(key)) delete process.env[key]
Object.assign(process.env, { HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root, TMPDIR: root, TMP: root, TEMP: root,
  CODEX_HOME: join(root, 'codex'), DSH_HOME: home, VORA_DATA_HOME: join(home, 'data'), DSH_VORA_PROVIDER: 'mock', FIXTURE_LOG: log })

let challenge = 'Bearer'
const http = createServer(async (request, response) => {
  if (request.headers.authorization !== 'Bearer ' + KEY) return response.writeHead(401, { 'www-authenticate': challenge }).end()
  if (request.method !== 'POST') return response.writeHead(405).end()
  let body = ''
  for await (const chunk of request) body += chunk
  const message = JSON.parse(body)
  if (message.id === undefined) return response.writeHead(202).end()
  response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply(message)))
})
await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
const url = `http://127.0.0.1:${http.address().port}/mcp`

const events = []
const host = createSupervisor({ runtime, home, testMode: true, emit: event => events.push(event) })
async function until(read, check, what) {
  let state
  for (let i = 0; i < 160; i++) {
    state = await read()
    if (check(state)) return state
    await delay(125)
  }
  throw new Error(`${what} timed out: ${JSON.stringify(state).slice(-1500)}`)
}
const connectors = async () => (await host.request('connectors/list')).connectors
const settled = (name, status) => until(connectors, rows => rows.find(row => row.name === name)?.status === status, `${name} ${status}`).then(rows => rows.find(row => row.name === name))

try {
  await host.start()
  assert.deepEqual((await connectors()).map(row => [row.name, row.status]), [['Vora', 'signed-out']])

  await host.request('connectors/add', { connectors: [
    { name: 'Local', command: `"${process.execPath}" "${import.meta.filename}" --server`, env: [{ name: 'FIXTURE_KEY', value: KEY }, { name: 'FIXTURE_LOG', value: log }] },
    { name: 'Remote', url },
    { name: 'Missing', command: 'vora-no-such-program --flag' },
    { name: 'Broken', command: `"${process.execPath}" -e "console.error('no config');process.exit(2)"` },
  ] })
  const local = await settled('Local', 'on')
  assert.deepEqual(local.tools.map(tool => [tool.name, tool.readOnly]), [['search', true], ['create', false]])
  assert.equal((await settled('Missing', 'failed')).reason, 'command-missing')
  const broken = await settled('Broken', 'failed')
  assert.deepEqual([broken.reason, broken.detail], ['exited', 'no config'])

  let remote = await settled('Remote', 'failed')
  assert.equal(remote.reason, 'unauthorized')
  challenge = 'Bearer resource_metadata="https://example.org/.well-known/oauth-protected-resource"'
  await host.request('connectors/connect', { id: remote.id })
  await until(connectors, rows => rows.some(row => row.id === remote.id && row.reason === 'sign-in'), 'sign-in challenge')
  await host.request('connectors/update', { id: remote.id, connector: { name: 'Remote', url, key: KEY } })
  remote = await settled('Remote', 'on')
  assert(remote.hasKey)
  assert(!JSON.stringify(await connectors()).includes(KEY))
  assert(events.some(event => event.type === 'connectors.changed'))
  assert(events.every(event => event.type !== 'connectors.changed' || Object.keys(event).length === 1))

  // A partner on the DSH engine, which mounts and unmounts the tools itself.
  const { id: partnerId } = await host.request('partners/create', { name: '小满', disabledConnectors: [remote.id] })
  // A new partner answers from its quick model first, which has no tools; the offline model never passes a message on.
  await host.request('partners/quick-model/set', { partnerId, enabled: false })
  const chatId = partnerId
  const chat = () => host.request('partners/chat', { chatId })
  const say = async text => {
    const { messages } = await chat()
    const seen = messages.length
    await host.request('partners/send', { chatId, clientId: randomUUID(), text })
    return seen
  }
  const results = (state, seen) => state.messages.slice(seen).filter(row => row.role === 'tool_result')
  const answered = seen => until(chat, state => results(state, seen).length > 0 && state.messages.at(-1).content.text === 'offline-ok', 'the tool call').then(state => results(state, seen)[0].content.text)

  assert.match(await answered(await say('#工具 local__search')), /找到 周报/)
  let seen = await say('#工具 local__create')
  let state = await until(chat, value => value.interactions.length > 0, 'the approval')
  assert.match(state.interactions[0].reason, /「Local」执行 create.*周报/)
  assert(!existsSync(log))
  await host.request('partners/respond', { chatId, interactionId: state.interactions[0].id, answer: { decision: 'reject' } })
  assert.match(await answered(seen), /没有批准/)
  assert(!existsSync(log))
  seen = await say('#工具 local__create')
  state = await until(chat, value => value.interactions.length > 0, 'the second approval')
  await host.request('partners/respond', { chatId, interactionId: state.interactions[0].id, answer: { decision: 'allow' } })
  assert.match(await answered(seen), /已新建 周报/)
  assert.equal(readFileSync(log, 'utf8'), '周报\n')

  assert.doesNotMatch(await answered(await say('#工具 remote__search')), /找到/, 'a connector switched off for the partner is not there')
  await host.request('partners/connectors/set', { partnerId, connectors: [remote.id], enabled: true })
  await host.request('partners/connectors/set', { partnerId, connectors: [local.id], enabled: false })
  assert.match(await answered(await say('#工具 remote__search')), /找到 周报/)
  assert.doesNotMatch(await answered(await say('#工具 local__search')), /找到/)

  // A connector that comes up while the model writes leaves the step the tools it began with.
  seen = await say('#稍后 remote__search')
  await delay(500)
  await host.request('connectors/add', { connectors: [{ name: 'Late', url, key: KEY }] })
  await settled('Late', 'on')
  assert.equal(results(await chat(), seen).length, 0, 'the step is still running')
  assert.match(await answered(seen), /找到 周报/)
  assert.match(await answered(await say('#工具 late__search')), /找到 周报/)

  await host.request('connectors/disconnect', { id: remote.id })
  assert.doesNotMatch(await answered(await say('#工具 remote__search')), /找到/)
  console.log('connectors: local and remote services, keys, states, approval, per-partner switches and a change under a running step passed')
} finally {
  await host.stop()
  http.closeAllConnections()
  http.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
}
