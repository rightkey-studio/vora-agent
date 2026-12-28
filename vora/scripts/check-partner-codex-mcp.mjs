import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { requireDSH } from './dsh-runtime.mjs'
import { createCheckEnvironment } from './isolated-environment.mjs'

// A partner's own tools reach Codex as an MCP server (P3), against the
// scripted app-server (scripts/codex-app-server-stub.mjs), which connects to
// the server a thread's config names the way Codex does; the real Codex is
// never started. The check speaks to the same server with the official MCP
// SDK client. AC1: the tools listed are the partner's tools, one for one, and
// a memory written through them is a file in the partner's memories/. AC2:
// one partner's server neither reads nor writes another partner's memories,
// and a URL, session or token of the wrong kind is refused. AC3: a session
// that ends stops serving its tools, and once the engine shuts down nothing
// listens and no process is left.
const isolation = createCheckEnvironment('check-partner-codex-mcp')
const stub = resolve(import.meta.dirname, 'codex-app-server-stub.mjs')
const log = join(isolation.root, 'stub.log')
writeFileSync(log, '')
const program = join(isolation.root, 'codex')
writeFileSync(program, `#!/bin/sh\nexec "${process.execPath}" "${stub}" "$@"\n`)
chmodSync(program, 0o755)
const entries = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
const received = () => entries().filter(entry => entry.received).map(entry => entry.received)
const requests = method => received().filter(message => message.method === method)
const spawned = () => entries().filter(entry => entry.spawn).map(entry => entry.spawn)
const seen = key => entries().filter(entry => entry[key]).map(entry => entry[key])
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' } }
const children = () => { try { return execFileSync('pgrep', ['-P', String(process.pid)], { encoding: 'utf8' }).trim().split('\n').filter(Boolean) } catch { return [] } }
const until = async (condition, what, timeoutMs = 5000) => {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise(resolveWait => setTimeout(resolveWait, 10))
  }
}

const sdk = path => import(requireDSH.resolve(`@modelcontextprotocol/sdk/${path}`))
const { Client } = await sdk('client/index.js')
const { StreamableHTTPClientTransport } = await sdk('client/streamableHttp.js')
const connect = async (url, token) => {
  const client = new Client({ name: 'check-partner-codex-mcp', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  return client
}
const structured = result => {
  assert.equal(result.isError, false, result.content?.[0]?.text)
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, 'the text is the structured result, for clients that read only text')
  return result.structuredContent
}
const refusal = result => {
  assert.equal(result.isError, true, 'a refusal is the tool’s answer')
  return result.content[0].text
}
const post = (url, { token, session, body, headers = {} }) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(session ? { 'Mcp-Session-Id': session } : {}), ...headers },
  body: JSON.stringify(body),
})
const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } }

let conductor = null
let engine = null
let registry = null
const clients = []
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { withApp } = await import('../packages/partners/core/engine/capabilities.js')
  const { partnerTools } = await import('../packages/partners/core/engine/tools.js')
  const { CodexEngine, CODEX_ENGINE_ID } = await import('../packages/partners/core/codex/engine.js')
  const { PartnerMcpBridge, PARTNER_MCP_SERVER, PARTNER_MCP_TOKEN_ENV } = await import('../packages/partners/core/engine/partner-mcp.js')

  engine = new CodexEngine({ binaryPath: program, env: { ...process.env, CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: log } })
  assert.equal(engine.tools.server, null, 'constructing the engine listens on nothing')

  registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const route = { engine: CODEX_ENGINE_ID, provider: 'codex', model: 'gpt-5.5-codex' }
  const jia = registry.create({ name: 'hx-甲', soul: 'hx-SOUL：你是甲。\n', capabilities: { models: [route] } })
  const yi = registry.create({ name: 'hx-乙', soul: 'hx-SOUL：你是乙。\n', capabilities: { models: [route] } })
  const secret = registry.memory(yi.id).write({ type: 'user', name: 'hx-secret', title: 'hx-乙的秘密', description: '只属于乙', body: 'hx-乙的秘密：用户的生日是三月。' })
  const yiMemories = () => readdirSync(join(registry.home(yi.id).root, 'memories')).sort()
  const yiBefore = yiMemories()
  conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: CODEX_ENGINE_ID },
    rules: () => ({ partnerPersona: 'hx-人设规则', partnerMemory: 'hx-记忆规则', mainRules: '' }),
    report: () => {},
  })
  const events = []
  for (const partner of [jia, yi]) conductor.subscribe(partner.id, event => events.push({ partnerId: partner.id, ...event }))
  const turnEnds = partnerId => events.filter(event => event.partnerId === partnerId && event.type === 'turn-end')
  const turnOf = async (partner, text) => {
    const ended = turnEnds(partner.id).length
    await conductor.send(partner.id, { text, timeZone: 'Asia/Shanghai' })
    await until(() => turnEnds(partner.id).length > ended, `the turn of ${text}`)
    await until(() => !conductor.activity(partner.id).running, 'idle')
    return turnEnds(partner.id).at(-1)
  }
  const threadOf = partner => registry.session(partner.canonicalSessionId).engineSessionId
  const rows = partner => registry.messages(partner.canonicalSessionId)

  // The thread config mounts the partner's tools: a loopback URL of its own,
  // the token by the name of a variable, Cindy's timeouts, no approval asked.
  assert.equal((await turnOf(jia, 'hx-甲的话题：乌龙茶')).outcome, 'completed')
  assert.equal((await turnOf(yi, 'hx-乙的话题：三月的生日')).outcome, 'completed')
  const configOf = partner => requests('thread/start').find(message => message.params.cwd === registry.home(partner.id).workspace).params.config
  const key = name => `mcp_servers.${PARTNER_MCP_SERVER}.${name}`
  const jiaUrl = configOf(jia)[key('url')]
  const yiUrl = configOf(yi)[key('url')]
  assert.deepEqual(configOf(jia), {
    'features.image_generation': true,
    'tools.update_plan': { enabled: true },
    [key('url')]: jiaUrl, [key('bearer_token_env_var')]: PARTNER_MCP_TOKEN_ENV, [key('enabled')]: true,
    [key('startup_timeout_sec')]: 600, [key('tool_timeout_sec')]: 600, [key('default_tools_approval_mode')]: 'approve',
  })
  for (const url of [jiaUrl, yiUrl]) assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/vora_partner\?route=[0-9a-f-]{36}$/)
  assert.notEqual(jiaUrl, yiUrl, 'each partner session has a URL of its own')
  // What Codex was given: the token in its environment, never in its arguments or a thread's config.
  const token = seen('mcpServers').find(entry => entry.threadId === threadOf(jia)).servers[PARTNER_MCP_SERVER].token
  assert.match(token, /^[0-9a-f]{64}$/)
  assert.ok(!JSON.stringify(received()).includes(token) && !JSON.stringify(entries().filter(entry => entry.spawn)).includes(token), 'the token is in no request and no argument')

  // AC1: the listing is the partner's tools, one for one, as the DSH engine mounts them, then the chat's own.
  const jiaClient = await connect(jiaUrl, token)
  clients.push(jiaClient)
  const listed = (await jiaClient.listTools()).tools
  const expected = partnerTools(registry, jia.id, () => {})
  assert.deepEqual(listed.filter(tool => tool.name !== 'chat_clear').map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema })),
    expected.map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.parameters })))
  assert.deepEqual(listed.map(tool => tool.name), ['memory_list', 'memory_search', 'memory_read', 'memory_write', 'memory_delete', 'skill_save', 'history_search', 'history_read', 'conversation_read', 'chat_clear'])

  // AC1: Codex (the stub) writes a memory through the thread's server; it is a file in the partner's memories/.
  const write = { type: 'user', name: 'hx-oolong', title: 'hx-爱喝乌龙', body: 'hx-用户爱喝冻顶乌龙。' }
  const before = rows(jia).length
  assert.equal((await turnOf(jia, `[mcp] ${PARTNER_MCP_SERVER} memory_write ${JSON.stringify(write)}`)).outcome, 'completed')
  const memoryFile = join(registry.home(jia.id).root, 'memories', 'user_hx-oolong.md')
  assert.ok(existsSync(memoryFile), 'the memory is a file in the partner’s memories/')
  assert.ok(readFileSync(memoryFile, 'utf8').includes('hx-用户爱喝冻顶乌龙。'))
  assert.equal(registry.memory(jia.id).read('user_hx-oolong.md').title, 'hx-爱喝乌龙')
  const call = rows(jia).slice(before)
  assert.deepEqual(call.map(row => row.role), ['user', 'tool_use', 'tool_result', 'assistant'])
  assert.deepEqual(call[1].content, { name: 'memory_write', arguments: write }, 'the partner’s own tool reads as under DSH')
  assert.equal(call[2].content.isError, false)
  assert.equal(JSON.parse(call[2].content.text).saved.filename, 'user_hx-oolong.md')
  // The check's own client reads it back and gets the refusals a DSH tool gives.
  assert.equal(structured(await jiaClient.callTool({ name: 'memory_read', arguments: { filename: 'user_hx-oolong.md' } })).body, 'hx-用户爱喝冻顶乌龙。')
  assert.match(refusal(await jiaClient.callTool({ name: 'memory_write', arguments: { type: 'user', name: 'x', title: 't' } })), /缺少字段 body（invalid-arguments）/)
  await assert.rejects(jiaClient.callTool({ name: 'no_such_tool', arguments: {} }), /Unknown tool: no_such_tool/)
  // A refusal reaching Codex shows as a failed step.
  const refused = rows(jia).length
  await turnOf(jia, `[mcp] ${PARTNER_MCP_SERVER} memory_read {"filename":"user_hx-none.md"}`)
  assert.equal(rows(jia).slice(refused).find(row => row.role === 'tool_result').content.isError, true)

  // AC2: through 甲's server, 乙's memories and conversations do not exist, and nothing is written to them.
  const jiaList = structured(await jiaClient.callTool({ name: 'memory_list', arguments: {} })).entries.map(entry => entry.filename)
  assert.ok(jiaList.includes('user_hx-oolong.md') && !jiaList.includes(secret.filename), '甲 lists only its own')
  assert.deepEqual(structured(await jiaClient.callTool({ name: 'memory_search', arguments: { query: 'hx-乙的秘密' } })).hits, [])
  assert.match(refusal(await jiaClient.callTool({ name: 'memory_read', arguments: { filename: secret.filename } })), /（[a-z-]+）$/)
  assert.match(refusal(await jiaClient.callTool({ name: 'memory_delete', arguments: { filename: secret.filename } })), /（[a-z-]+）$/)
  assert.match(refusal(await jiaClient.callTool({ name: 'memory_read', arguments: { filename: `../${yi.id}/memories/${secret.filename}` } })), /（unsafe-path）$/)
  assert.deepEqual(structured(await jiaClient.callTool({ name: 'history_search', arguments: { query: 'hx-乙的话题' } })).hits, [])
  const ownHits = structured(await jiaClient.callTool({ name: 'history_search', arguments: { query: 'hx-甲的话题' } })).hits
  assert.ok(ownHits.length > 0 && ownHits.every(hit => hit.sessionId === jia.canonicalSessionId), '甲 finds its own conversation')
  await turnOf(jia, `[mcp] ${PARTNER_MCP_SERVER} memory_read {"filename":"${secret.filename}"}`)
  assert.equal(seen('mcpCall').at(-1).result.isError, true, 'Codex in 甲’s thread cannot read 乙’s memory')
  assert.deepEqual(yiMemories(), yiBefore, '乙’s memories/ is untouched')
  assert.equal(registry.memory(yi.id).read(secret.filename).body, 'hx-乙的秘密：用户的生日是三月。')
  // 乙's server serves 乙's memories only.
  const yiClient = await connect(yiUrl, token)
  clients.push(yiClient)
  const yiList = structured(await yiClient.callTool({ name: 'memory_list', arguments: {} })).entries.map(entry => entry.filename)
  assert.ok(yiList.includes(secret.filename) && !yiList.includes('user_hx-oolong.md'), '乙 lists only its own')
  // The route decides whose tools answer, and a session belongs to its route.
  const jiaSession = jiaClient.transport.sessionId
  const list = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }
  assert.equal((await post(yiUrl, { token, session: jiaSession, body: list })).status, 404, '甲’s session is unknown at 乙’s URL')
  assert.equal((await post(jiaUrl, { token, session: jiaSession, body: list })).status, 200)
  assert.equal((await post(jiaUrl.replace(/route=[^&]+/, 'route=00000000-0000-4000-8000-000000000000'), { token, body: initialize })).status, 404, 'an unknown route serves nobody')
  assert.equal((await post(jiaUrl.replace(/\?.*$/, ''), { token, body: initialize })).status, 404, 'no route serves nobody')
  assert.equal((await post(jiaUrl, { body: initialize })).status, 401, 'no token')
  assert.equal((await post(jiaUrl, { token: 'f'.repeat(64), body: initialize })).status, 401, 'a wrong token')
  assert.equal((await post(jiaUrl, { token, body: initialize, headers: { Origin: 'https://example.invalid' } })).status, 403, 'a web page')
  assert.equal((await post(jiaUrl, { token, body: list })).status, 400, 'a request outside a session')
  assert.equal((await fetch(jiaUrl, { headers: { Authorization: `Bearer ${token}` } })).status, 405, 'no stream of server messages')

  // A new Codex process (the old one exited) reaches the same tools at the same URL.
  const firstPid = spawned()[0]
  await turnOf(yi, '[crash] 退出')
  await until(() => !alive(firstPid), 'the exited process')
  assert.equal((await turnOf(yi, `[mcp] ${PARTNER_MCP_SERVER} memory_list {}`)).outcome, 'completed')
  assert.equal(requests('thread/resume').at(-1).params.config[key('url')], yiUrl)
  assert.ok(seen('mcpCall').at(-1).result.structuredContent.entries.some(entry => entry.filename === secret.filename))
  assert.equal((await turnOf(jia, `[mcp] ${PARTNER_MCP_SERVER} memory_list {}`)).outcome, 'completed')
  assert.equal(requests('thread/resume').at(-1).params.config[key('url')], jiaUrl)
  assert.ok(seen('mcpCall').at(-1).result.structuredContent.entries.some(entry => entry.filename === 'user_hx-oolong.md'))

  // AC3: 甲's session ends. Codex lets go of its connection, and the URL serves nothing any more.
  await conductor.release(jia.id)
  assert.ok(seen('mcpDisconnected').some(entry => entry.threadId === threadOf(jia)), 'Codex disconnected when the thread was unsubscribed')
  await assert.rejects(jiaClient.callTool({ name: 'memory_list', arguments: {} }), { code: 404 }, 'an open client of the ended session is refused')
  assert.equal((await post(jiaUrl, { token, body: initialize })).status, 404, 'the ended route takes no new session')
  assert.equal(structured(await yiClient.callTool({ name: 'memory_list', arguments: {} })).total, 1, '乙’s tools still answer')
  // The next message resumes 甲's thread with its tools at a new URL.
  assert.equal((await turnOf(jia, `[mcp] ${PARTNER_MCP_SERVER} memory_read {"filename":"user_hx-oolong.md"}`)).outcome, 'completed')
  const resumedUrl = requests('thread/resume').at(-1).params.config[key('url')]
  assert.notEqual(resumedUrl, jiaUrl)
  assert.equal(seen('mcpCall').at(-1).result.structuredContent.body, 'hx-用户爱喝冻顶乌龙。')

  // Product tools reach Vora's main task on Codex as well (KB-250). Provided
  // after her thread was opened, they come with the next turn, which loads the
  // thread again so Codex lists them; a call is told the session and the
  // turn's inputs, the user's own words granting everything; another partner
  // has none of them, and a withdrawn tool is gone the turn after.
  const eva = registry.create({ name: 'hx-Vora', kind: 'default', soul: 'hx-SOUL：你是 Vora。\n', capabilities: { models: [route] } })
  conductor.subscribe(eva.id, event => events.push({ partnerId: eva.id, ...event }))
  assert.equal((await turnOf(eva, 'hx-在吗')).outcome, 'completed')
  const productCalls = []
  const withdraw = conductor.products.provide('hx-工作台', { tools: [{
    name: 'hx_product_note', description: '记一条待办', parameters: { type: 'object', properties: { note: { type: 'string' } }, required: ['note'], additionalProperties: false },
    execute: (args, call) => { productCalls.push({ args, sessionId: call.sessionId, partner: call.partner, turn: call.turn }); return { saved: args.note } },
  }] })
  const resumesBefore = requests('thread/resume').length
  const noteTurn = `[mcp] ${PARTNER_MCP_SERVER} hx_product_note {"note":"买牛奶"}`
  assert.equal((await turnOf(eva, noteTurn)).outcome, 'completed')
  assert.equal(requests('thread/resume').length, resumesBefore + 1, 'the thread is loaded again so Codex lists the product tool')
  assert.deepEqual(seen('mcpCall').at(-1).result.structuredContent, { saved: '买牛奶' })
  assert.deepEqual(productCalls.map(({ args, sessionId, turn }) => [args, sessionId, turn.inputs]), [[{ note: '买牛奶' }, registry.get(eva.id).canonicalSessionId, [{ text: noteTurn, grants: { userTask: true, todo: true } }]]])
  await turnOf(yi, `[mcp] ${PARTNER_MCP_SERVER} hx_product_note {"note":"也记一条"}`)
  assert.deepEqual([productCalls.at(-1).partner, productCalls.length], [{ id: yi.id, name: yi.name }, 2], 'any partner uses it, and the App is told which')
  registry.update(yi.id, { capabilities: capabilities => withApp(capabilities, 'hx-工作台', false) })
  conductor.refresh(yi.id)
  await turnOf(yi, `[mcp] ${PARTNER_MCP_SERVER} hx_product_note {"note":"偷偷记"}`)
  assert.match(seen('mcpCall').at(-1).failed, /Unknown tool/, 'a partner whose App is switched off is not offered it')
  // A linked project's folders reach the loaded thread the same way.
  const project = registry.createProject({ name: 'hx-项目', folders: [isolation.root], partners: [yi.id] })
  conductor.refresh(yi.id)
  await turnOf(yi, 'hx-看项目')
  assert.deepEqual(requests('thread/resume').at(-1).params.config['sandbox_workspace_write.writable_roots'], [isolation.root])
  registry.setPartnerProject(yi.id, project.id, false)
  conductor.refresh(yi.id)
  await turnOf(yi, 'hx-不看了')
  assert.equal(requests('thread/resume').at(-1).params.config['sandbox_workspace_write.writable_roots'], undefined)
  withdraw()
  await turnOf(eva, `[mcp] ${PARTNER_MCP_SERVER} hx_product_note {"note":"撤回之后"}`)
  assert.match(seen('mcpCall').at(-1).failed, /Unknown tool/, 'a withdrawn product tool is gone the next turn')
  assert.equal(productCalls.length, 2)

  // AC3: the engine shuts down. Nothing listens and no process is left.
  const port = new URL(yiUrl).port
  await conductor.close()
  conductor = null
  await engine.shutdown()
  assert.equal(engine.tools.server, null)
  for (const url of [yiUrl, resumedUrl]) await assert.rejects(post(url, { token, body: initialize }), /fetch failed/, `nothing listens on port ${port}`)
  engine = null
  for (const pid of spawned()) assert.equal(alive(pid), false, `stub ${pid} has exited`)
  await until(() => children().length === 0, 'no child process left')
  // A shutdown while the first session is still opening the listener leaves nothing listening.
  const racing = new PartnerMcpBridge()
  const mounting = racing.mount(expected)
  await racing.close()
  await assert.rejects(mounting, /closed/)
  assert.deepEqual([racing.server, racing.routes.size], [null, 0])
  console.log(`partner codex mcp passed: the thread config mounting each partner session's tools at a loopback URL of its own with the token in Codex's environment only, the ${listed.length} tools one for one with the partner's, a memory written by Codex landing in memories/ and shown under its own name, refusals as tool answers, one partner's server unable to read, search, delete or write the other's memories or history, wrong routes, sessions, tokens and origins refused, the same URL on a new Codex process, an ended session's URL serving nothing, product tools reaching only Vora's main task with the turn's inputs and coming and going with a reload of her thread, and nothing listening or running after shutdown`)
} finally {
  for (const client of clients) await client.close().catch(() => {})
  await conductor?.close().catch(() => {})
  await engine?.shutdown().catch(() => {})
  registry?.close()
  isolation.remove()
}
