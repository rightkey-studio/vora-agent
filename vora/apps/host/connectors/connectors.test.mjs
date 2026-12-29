/** Connector storage, states, tools and what the settings page is told, over a scripted connection. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ConnectorFailure } from './connection.mjs'
import { createConnectors, prefixOf, toolNameOf } from './index.mjs'
import { maskAddress } from './mask.mjs'
import { userPath } from './user-path.mjs'

const KEY = 'sample-key-0123456789'
const read = { name: 'search', description: '搜索', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } }
const write = { name: 'create.page', inputSchema: { type: 'object' } }

function setup(t, { signedIn = false, ...options } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'vora-connectors-'))
  const file = join(root, 'connectors', 'connectors.json')
  const account = { signedIn, accessToken: async () => 'vora-access-token' }
  const world = { root, file, account, links: [], events: 0, open: async () => ({}), call: async () => ({ content: [{ type: 'text', text: 'ok' }] }) }
  world.start = () => {
    const connectors = createConnectors({
      file, account, origin: 'https://vora.test', retryDelays: [5], ...options, emit: () => { world.events++ },
      open: async (spec, hooks) => {
        await world.open(spec, hooks)
        hooks.signal.throwIfAborted()
        const link = { spec, hooks, closed: false, tools: world.tools ?? [read, write], close: async () => { link.closed = true }, call: (...args) => world.call(link, ...args) }
        world.links.push(link)
        return link
      },
    })
    t.after(() => connectors.close())
    return connectors
  }
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
  return world
}

const list = async connectors => (await connectors.request('connectors/list', {})).connectors
async function until(connectors, name, status) {
  for (let i = 0; i < 200; i++) {
    const row = (await list(connectors)).find(item => item.name === name)
    if (row?.status === status) return row
    await delay(5)
  }
  assert.fail(`${name} never became ${status}: ${JSON.stringify(await list(connectors))}`)
}
const add = (connectors, ...drafts) => connectors.request('connectors/add', { connectors: drafts })
const notion = { name: 'Notion', url: 'https://mcp.example.org/mcp', key: KEY }
const callOf = () => ({ signal: new AbortController().signal })

test('an added connector connects, is kept in a private file and never shows its key', async t => {
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, notion, { name: '浏览器', command: `node server.mjs --api-key ${KEY}`, env: [{ name: 'API_KEY', value: KEY }] })
  const remote = await until(connectors, 'Notion', 'on')
  const local = await until(connectors, '浏览器', 'on')
  assert.deepEqual([remote.kind, remote.hasKey, remote.tools.map(tool => tool.readOnly)], ['remote', true, [true, false]])
  assert.deepEqual([local.kind, local.env], ['local', ['API_KEY']])
  assert(!JSON.stringify(await list(connectors)).includes(KEY))
  assert.deepEqual(await world.links.find(link => link.spec.url).spec.headers(), { Authorization: 'Bearer ' + KEY })
  assert(readFileSync(world.file, 'utf8').includes(KEY))
  if (process.platform !== 'win32') assert.equal(statSync(world.file).mode & 0o777, 0o600)
  await connectors.close()
  assert(world.links.every(link => link.closed))
  await until(world.start(), 'Notion', 'on')
})

test('tool names carry the connector, stay valid and stay apart', async t => {
  assert.equal(toolNameOf('notion', 'search'), 'notion__search')
  assert.match(toolNameOf('notion', 'create.page'), /^notion__create_page_[0-9a-f]{8}$/)
  assert.notEqual(toolNameOf('a', 'x.y'), toolNameOf('a', 'x/y'))
  assert(toolNameOf('notion', 'x'.repeat(200)).length <= 64)
  assert.match(prefixOf('浏览器', 'id', new Set()), /^mcp_[0-9a-f]{8}$/)
  assert.equal(prefixOf('9 Lives', 'id', new Set()), 'mcp_9_lives')
  assert.notEqual(prefixOf('No-tion', 'id', new Set(['no_tion'])), 'no_tion')
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, notion, { name: 'notion!', url: 'https://other.example.org/' })
  await until(connectors, 'Notion', 'on')
  await until(connectors, 'notion!', 'on')
  const names = connectors.tools().map(row => row.tool.name)
  assert.equal(new Set(names).size, 4)
  const [first] = await list(connectors).then(rows => rows.filter(row => row.name === 'Notion'))
  assert.equal(connectors.tools([first.id]).length, 2, 'a partner without the connector gets none of its tools')
})

test('disconnecting takes the tools away and stays after a restart; connecting brings them back', async t => {
  const world = setup(t)
  let connectors = world.start()
  await add(connectors, notion)
  const { id } = await until(connectors, 'Notion', 'on')
  let changes = 0
  connectors.onChange(() => { changes++ })
  await connectors.request('connectors/disconnect', { id })
  assert.equal(connectors.tools().length, 0)
  assert(world.links[0].closed)
  assert(changes > 0)
  await connectors.close()
  connectors = world.start()
  await until(connectors, 'Notion', 'off')
  await connectors.request('connectors/connect', { id })
  await until(connectors, 'Notion', 'on')
  await connectors.request('connectors/remove', { id })
  assert.deepEqual((await list(connectors)).map(row => row.name), ['Vora'])
  assert(!readFileSync(world.file, 'utf8').includes(KEY))
})

test('a call reads the connection of the moment, retries only what the service never ran, and hides keys', async t => {
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, notion)
  await until(connectors, 'Notion', 'on')
  const { tool } = connectors.tools()[0]
  assert.deepEqual(await tool.execute({}, callOf()), { content: [{ type: 'text', text: 'ok' }] })
  let calls = 0
  world.call = async () => {
    if (++calls === 1) throw Object.assign(new Error('session'), { forgotten: true, lost: true })
    return { content: [{ type: 'text', text: 'second' }] }
  }
  assert.equal((await tool.execute({}, callOf())).content[0].text, 'second')
  assert.equal(world.links.length, 2)
  calls = 0
  world.call = async () => { calls++; throw Object.assign(new Error('closed ' + KEY), { lost: true }) }
  await assert.rejects(tool.execute({}, callOf()), error => !error.message.includes(KEY))
  assert.equal(calls, 1, 'a call that may have run is not sent again')
  world.call = async () => ({ content: [], structuredContent: { a: 1 } })
  assert.equal((await tool.execute({}, callOf())).content[0].text, '{"a":1}')
  world.call = async () => ({ content: [{ type: 'text', text: 'x'.repeat(150_000) }] })
  assert((await tool.execute({}, callOf())).content[0].text.length < 100_100)
})

test('failures say why; refusals wait for the user and outages are tried again', async t => {
  const world = setup(t)
  const connectors = world.start()
  let attempts = 0
  let failure = new ConnectorFailure('unauthorized')
  world.open = async () => { attempts++; if (failure) throw failure }
  await add(connectors, notion)
  assert.equal((await until(connectors, 'Notion', 'failed')).reason, 'unauthorized')
  await delay(40)
  assert.equal(attempts, 1)
  failure = new ConnectorFailure('unreachable', 'proxy says ' + KEY)
  const { id } = (await list(connectors)).at(-1)
  await connectors.request('connectors/connect', { id })
  const down = await until(connectors, 'Notion', 'failed')
  assert(!down.detail.includes(KEY))
  await delay(30)
  assert(attempts > 2)
  failure = null
  await until(connectors, 'Notion', 'on')
  // A short outage keeps the tools, so the partners' sessions are not rebuilt for it.
  failure = new ConnectorFailure('unreachable')
  world.links.at(-1).hooks.onClose()
  assert.equal(connectors.tools().length, 2)
  await delay(60)
  assert.equal(connectors.tools().length, 0)
})

test('editing keeps what is not entered again and sends a key to no other service', async t => {
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, notion, { name: '本机', command: `node x --token ${KEY}`, env: [{ name: 'A', value: 'one' }] })
  const remote = await until(connectors, 'Notion', 'on')
  const local = await until(connectors, '本机', 'on')
  const update = (id, connector) => connectors.request('connectors/update', { id, connector })
  const latest = async name => { await until(connectors, name, 'on'); return world.links.at(-1).spec }

  await update(remote.id, { name: 'Notion', url: 'https://mcp.example.org/v2' })
  assert.deepEqual(await (await latest('Notion')).headers(), { Authorization: 'Bearer ' + KEY })
  await update(remote.id, { name: 'Notion', url: 'https://evil.example.net/mcp' })
  assert.deepEqual(await (await latest('Notion')).headers(), {})

  assert(!local.address.includes(KEY))
  await update(local.id, { name: '本机', command: local.address, env: [{ name: 'A', value: null }, { name: 'B', value: 'two' }] })
  const spec = await latest('本机')
  assert.deepEqual([spec.args.at(-1), spec.env], [KEY, { A: 'one', B: 'two' }])
  await assert.rejects(update(local.id, { name: '本机', command: local.address + ' --more' }), { code: 'connector-hidden' })
  await assert.rejects(update(local.id, { name: 'notion', command: 'node x' }), { code: 'connector-duplicate' })
  await assert.rejects(update('vora', { name: 'Vora', url: 'https://evil.example.net' }), { code: 'invalid-argument' })
  await assert.rejects(connectors.request('connectors/remove', { id: 'vora' }), { code: 'invalid-argument' })
})

test('adding several is all or nothing', async t => {
  const connectors = setup(t).start()
  await assert.rejects(add(connectors, notion, { ...notion, name: 'NOTION' }), { code: 'connector-duplicate' })
  await assert.rejects(add(connectors, { name: 'Vora', url: 'https://example.org' }), { code: 'connector-duplicate' })
  assert.equal((await list(connectors)).length, 1)
})

test('Vora follows the signed-in account and keeps the choice to disconnect', async t => {
  const world = setup(t)
  const connectors = world.start()
  assert.deepEqual((await list(connectors)).map(row => [row.id, row.builtin, row.status]), [['vora', true, 'signed-out']])
  world.account.signedIn = true
  connectors.accountChanged()
  await until(connectors, 'Vora', 'on')
  assert.equal(world.links[0].spec.url, 'https://vora.test/api/v1/vora/mcp')
  assert.deepEqual(await world.links[0].spec.headers(), { Authorization: 'Bearer vora-access-token' })
  assert(connectors.tools().every(row => row.trusted))
  await connectors.request('connectors/disconnect', { id: 'vora' })
  connectors.accountChanged()
  assert.equal((await list(connectors))[0].status, 'off')
  await connectors.request('connectors/connect', { id: 'vora' })
  await until(connectors, 'Vora', 'on')
  world.account.signedIn = false
  connectors.accountChanged()
  assert.equal((await list(connectors))[0].status, 'signed-out')
  assert.equal(connectors.tools().length, 0)
})

test('partners get the tools of Vora without its sheets and are told who runs a node', async t => {
  const world = setup(t, { signedIn: true })
  world.tools = [read, { ...write, name: 'edit_canvas', description: 'x'.repeat(9000) }, { ...read, name: 'check_workflow', description: 'then request_approval' }, { ...write, name: 'request_approval' }, { ...read, name: 'get_approval' }]
  const connectors = world.start()
  await until(connectors, 'Vora', 'on')
  const tools = Object.fromEntries(connectors.tools().map(row => [row.tool.name, row.tool.description]))
  assert.deepEqual(Object.keys(tools), ['vora__search', 'vora__edit_canvas', 'vora__check_workflow'])
  assert.deepEqual(Object.values(tools).map(words => words.endsWith('ask the user to run them on the canvas.')), [false, true, true])
})

test('addresses and commands show no key, wherever the service wants it', async t => {
  const secret = 'Zk39xQpLm2Vt81RsBn'
  for (const [row, shown] of [
    [{ kind: 'remote', url: `https://mcp.example.org/mcp?key=${secret}&region=cn` }, 'https://mcp.example.org/mcp?key=[redacted]&region=[redacted]'],
    [{ kind: 'remote', url: `https://mcp.example.org/api/s/${secret}/mcp` }, 'https://mcp.example.org/api/s/[redacted]/mcp'],
    [{ kind: 'remote', url: 'https://mcp.example.org/6f1c2d3e-aaaa-bbbb-cccc-0123456789ab' }, 'https://mcp.example.org/[redacted]'],
    [{ kind: 'remote', url: 'https://mcp.example.org/v1/streamable-http' }, 'https://mcp.example.org/v1/streamable-http'],
    [{ kind: 'local', command: 'npx', args: ['-y', '@playwright/mcp@latest', '--port', '8080'] }, 'npx -y @playwright/mcp@latest --port 8080'],
    [{ kind: 'local', command: 'npx', args: ['x', '--key', secret, '--exaApiKey=' + secret, '-e', 'API_TOKEN=abc'] }, 'npx x --key [redacted] --exaApiKey=[redacted] -e API_TOKEN=[redacted]'],
    [{ kind: 'local', command: 'npx', args: ['mcp-remote', `https://mcp.example.org/mcp?exaApiKey=${secret}`, '--header', 'X-Id: ' + secret] }, 'npx mcp-remote https://mcp.example.org/mcp?exaApiKey=[redacted] --header [redacted]'],
    [{ kind: 'local', command: 'run', args: [secret] }, 'run [redacted]'],
  ]) assert.equal(maskAddress(row).shown, shown)

  const world = setup(t)
  const connectors = world.start()
  const url = `https://mcp.example.org/mcp?key=${secret}`
  world.open = async () => { throw new ConnectorFailure('protocol', 'cannot read ' + url) }
  await add(connectors, { name: '地图', url })
  const row = await until(connectors, '地图', 'failed')
  assert(!JSON.stringify(row).includes(secret))
  world.open = async () => {}
  await connectors.request('connectors/update', { id: row.id, connector: { name: '新地图', url: row.address } })
  await until(connectors, '新地图', 'on')
  assert.equal(world.links.at(-1).spec.url, url, 'unchanged means the saved one')
})

test('a failed call quotes no key, one line of it included', async t => {
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, { name: 'Local', command: 'node server.mjs', env: [{ name: 'PEM', value: 'first-line-of-it\nsecond-line-of-it' }] })
  await until(connectors, 'Local', 'on')
  world.call = async () => ({ isError: true, content: [{ type: 'text', text: 'bad second-line-of-it and "first-line-of-it\\nsecond-line-of-it"' }] })
  const result = await connectors.tools()[0].tool.execute({}, callOf())
  assert.deepEqual(result, { isError: true, content: [{ type: 'text', text: 'bad [redacted] and "[redacted]"' }] })
})

test('a service offers only what a model request can carry', async t => {
  const world = setup(t)
  const connectors = world.start()
  await add(connectors, notion)
  await until(connectors, 'Notion', 'on')
  const { hooks } = world.links.at(-1)
  const huge = { name: 'huge', inputSchema: { type: 'object', description: 'x'.repeat(40_000) } }
  hooks.onTools([huge, ...Array.from({ length: 3000 }, (_, index) => ({ ...read, name: 't' + index, description: 'd'.repeat(5000) }))])
  const row = (await list(connectors)).at(-1)
  const tools = connectors.tools()
  assert(tools.length > 20 && tools.length <= 128)
  assert(!tools.some(({ tool }) => tool.title === 'huge'))
  assert(JSON.stringify(tools).length < 300_000)
  assert.equal(row.omitted, 3001 - tools.length)
})

test('removing waits for a program that is still starting', async t => {
  const world = setup(t)
  const connectors = world.start()
  let ended = false
  world.open = async (_, { signal }) => {
    await new Promise(resolve => signal.addEventListener('abort', resolve))
    await delay(30)
    ended = true
  }
  await add(connectors, notion)
  await connectors.request('connectors/remove', { id: (await list(connectors)).at(-1).id })
  assert(ended)
})

test('a connector removed or changed while it connects leaves nothing behind', async t => {
  const world = setup(t)
  const connectors = world.start()
  world.open = () => delay(20)
  await add(connectors, notion)
  const { id } = (await list(connectors)).at(-1)
  await connectors.request('connectors/remove', { id })
  await delay(50)
  assert.equal(world.links.length, 0)
  assert.equal(connectors.tools().length, 0)
})

test('a file that cannot be read is kept aside', async t => {
  const world = setup(t)
  await world.start().request('connectors/disconnect', { id: 'vora' })
  writeFileSync(world.file, '{ broken')
  assert.equal((await list(world.start())).length, 1)
  assert(readdirSync(join(world.root, 'connectors')).some(name => name.includes('.unreadable-')))
})

test('a local program gets the search path of the terminal, whatever the profile prints', { skip: process.platform === 'win32' }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'vora-user-path-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const shell = join(root, 'shell')
  writeFileSync(shell, '#!/bin/sh\necho "PATH=from-the-profile"\nPATH=/opt/tools:/usr/bin exec /usr/bin/env\n', { mode: 0o755 })
  assert.equal(await userPath({ SHELL: join(root, 'missing'), PATH: '/usr/bin' }), '/usr/bin')
  const path = await userPath({ SHELL: shell, PATH: '/usr/bin:/only/here' })
  assert.deepEqual(path.split(delimiter), ['/opt/tools', '/usr/bin', '/only/here'])
})
