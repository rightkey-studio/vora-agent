import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

// A scripted `opencode` for the OpenCode engine checks: its ACP agent and its local server, written after the source of
// 2.6.7 (packages/cli/src/acp, packages/protocol). What a turn does follows a [mark] in its words. OC_STUB_LOG gets every
// message, request, spawn and end; OC_STUB_HOME holds what the real one keeps in its database: sessions and sign-ins.
const { OC_STUB_LOG, OC_STUB_HOME, OC_STUB_VERSION = '2.6.7', OPENCODE_CONFIG_CONTENT, OPENCODE_CONFIG_DIR, OPENCODE_DISABLE_PROJECT_CONFIG, OPENCODE_PASSWORD } = process.env
const args = process.argv.slice(2)
const log = entry => appendFileSync(OC_STUB_LOG, `${JSON.stringify(entry)}\n`)
const kept = name => join(OC_STUB_HOME, name)
const has = name => existsSync(kept(name))
if (args[0] === '--version') { console.log(OC_STUB_VERSION); process.exit(0) }
if (args[0] !== 'acp' && args[0] !== 'serve') process.exit(2)
const config = JSON.parse(OPENCODE_CONFIG_CONTENT)
log({ spawn: { pid: process.pid, args, cwd: process.cwd(), config, configDir: OPENCODE_CONFIG_DIR ?? null, projectConfig: !OPENCODE_DISABLE_PROJECT_CONFIG } })

const free = [{ input: 0, output: 0, cache: { read: 0, write: 0 } }]
const paid = [{ input: 1, output: 4, cache: { read: 0, write: 0 } }]
const modelOf = (providerID, id, name, { variants = [], cost = paid, released = 1, ...extra } = {}) => ({ providerID, id, name, enabled: true, status: 'active', capabilities: { tools: true }, variants: variants.map(variant => ({ id: variant })), time: { released }, cost, ...extra })
// `anthropic` is always connected; the paid models of `opencode` need the account; `empty` leaves nothing at all.
const models = () => (has('empty') ? [] : [
  modelOf('anthropic', 'claude-sonnet-5-5', 'Claude Sonnet', { variants: ['low', 'medium', 'high'], released: 5, experimental: { defaultVariant: 'medium' } }),
  modelOf('anthropic', 'claude-haiku-5', 'Claude Haiku', { variants: ['low', 'high'], released: 4 }),
  modelOf('opencode', 'big-pickle', 'Big Pickle', { cost: free, released: 2 }),
  ...(has('account') ? [modelOf('opencode', 'team/glm-6', 'GLM 6', { released: 3 })] : []),
  modelOf('claude-agent', 'claude-opus', 'Claude Code'),
  modelOf('anthropic', 'claude-old', 'Old', { status: 'deprecated' }),
  modelOf('anthropic', 'claude-words', 'No tools', { capabilities: { tools: false } }),
  modelOf('anthropic', 'claude-off', 'Off', { enabled: false }),
])
if (args[0] === 'serve') serve()
else acp()

function serve() {
  let listed = 0
  let polls = 0
  const routes = {
    // The plugins, and with them the models, are there a moment after the server is.
    'GET /api/plugin': () => (listed++ < 1 ? [] : [{ id: 'core' }]),
    'GET /api/model': () => models(),
    'GET /api/model/default': () => models()[0] ?? null,
    'GET /api/provider': () => [{ id: 'anthropic', name: 'Anthropic' }, { id: 'opencode', name: 'OpenCode' }],
    'GET /api/skill': () => [{ id: 's', name: 'hx-project-skill', description: '项目技能', path: '/x/SKILL.md', content: '' }],
    'GET /api/integration': () => [
      { id: 'opencode', name: 'OpenCode', methods: [], connections: has('account') ? [{ id: 'c' }] : [] },
      { id: 'anthropic', name: 'Anthropic', methods: [], connections: has('empty') ? [] : [{ id: 'a' }] },
      { id: 'claude-agent', name: 'Claude Code', methods: [], connections: [{ id: 'l' }] },
    ],
    'GET /api/integration/opencode': () => ({ id: 'opencode', name: 'OpenCode', methods: [{ type: 'key', id: 'key' }, { type: 'oauth', id: 'device' }], connections: [] }),
    'GET /api/experimental/usage/limits': () => (has('account') ? { workspace: { id: 'w', usageURL: 'https://opencode.ai/usage' }, go: { rolling: { percent: 12.5, limited: false, resetsAt: 2_000_000_000_500 }, weekly: { percent: 40, limited: false, resetsAt: 2_000_100_000_000 }, monthly: { percent: 100, limited: true, resetsAt: 2_000_200_000_000 } }, budgets: [{ id: 'b', limit: 20, spent: 5, resetsAt: 2_000_200_000_000 }] } : null),
    'POST /api/integration/opencode/connect/oauth': () => ({ attemptID: 'att 1', url: 'https://opencode.ai/device', instructions: 'Enter code: HX-42', mode: 'auto' }),
    'GET /api/integration/opencode/connect/oauth/att%201': () => {
      if (has('refuse')) return { status: 'failed', message: 'denied by the user' }
      if (!has('confirmed') || polls++ < 1) return { status: 'pending' }
      writeFileSync(kept('account'), '')
      return { status: 'complete' }
    },
    'DELETE /api/integration/opencode/connect/oauth/att%201': () => null,
    'POST /api/experimental/generate/text': ({ prompt, model }) => (prompt.includes('[wait]') ? new Promise(() => {}) : { text: `收到：${prompt.split('\n').at(-1)}（${model.providerID}/${model.id}/${model.variant ?? ''}）` }),
  }
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const { pathname, searchParams } = new URL(request.url, 'http://stub')
    const answer = (status, value) => response.writeHead(status, { 'content-type': 'application/json' }).end(value === undefined ? '' : JSON.stringify(value))
    if (request.headers.authorization !== `Basic ${Buffer.from(`opencode:${OPENCODE_PASSWORD}`).toString('base64')}`) return answer(401, { message: 'Unauthorized' })
    log({ request: { route: `${request.method} ${pathname}`, directory: searchParams.get('location[directory]'), body: body ? JSON.parse(body) : null } })
    const route = routes[`${request.method} ${pathname}`]
    if (!route) return answer(404, { message: `no ${pathname}` })
    return answer(200, { data: await route(body ? JSON.parse(body) : null) })
  })
  server.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ url: `http://127.0.0.1:${server.address().port}` })))
  process.stdin.resume().on('end', () => { log({ ended: process.pid }); process.exit(0) })
}

function acp() {
  const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const recordOf = id => kept(`${id}.json`)
  const sessions = new Map()
  const asked = new Map()
  let serial = 0
  const next = kind => `${kind}_${process.pid}_${++serial}`
  const ask = (method, params) => new Promise(resolve => { const id = next('ask'); asked.set(id, resolve); send({ id, method, params }) })
  const update = (session, fields) => sessions.has(session.id) && send({ method: 'session/update', params: { sessionId: session.id, update: fields } })
  const step = session => { session.message = next('msg') }
  const say = (session, text) => { for (const piece of text.match(/[\s\S]{1,6}/gu)) update(session, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: piece }, messageId: session.message }) }
  const think = (session, text) => update(session, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text }, messageId: `${session.message}:reasoning:0` })
  const usage = { inputTokens: 100, outputTokens: 20, cachedReadTokens: 30, cachedWriteTokens: 0, thoughtTokens: 5, totalTokens: 150 }
  const optionsOf = session => {
    const { variants } = models().find(model => `${model.providerID}/${model.id}` === session.model)
    return [
      { id: 'model', category: 'model', type: 'select', currentValue: session.model, options: [] },
      ...(variants.length ? [{ id: 'effort', category: 'thought_level', type: 'select', currentValue: session.effort, options: ['default', ...variants.map(({ id }) => id)].map(value => ({ value, name: value })) }] : []),
      { id: 'mode', category: 'mode', type: 'select', currentValue: session.mode, options: [] },
    ]
  }
  // A call is announced without arguments, runs with them, and its later updates carry no name.
  const announce = (session, name, kind) => { const call = { toolCallId: next('call'), name, kind }; update(session, { sessionUpdate: 'tool_call', ...call, title: name, status: 'pending', rawInput: name === 'shell' ? { cwd: '/' } : {} }); return call }
  const running = (session, call, rawInput) => update(session, { sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, kind: call.kind, status: 'in_progress', title: Object.values(rawInput)[0], rawInput })
  const end = (session, call, text, metadata = {}) => update(session, { sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, kind: call.kind, status: 'completed', content: [{ type: 'content', content: { type: 'text', text } }], rawOutput: { output: text, metadata } })
  const fail = (session, call, error) => update(session, { sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, kind: call.kind, status: 'failed', content: [{ type: 'content', content: { type: 'text', text: error } }], rawOutput: { error } })
  const approve = async (session, call, rawInput, extra = {}) => {
    const { result } = await ask('session/request_permission', { sessionId: session.id, toolCall: { ...call, title: Object.values(rawInput)[0], status: 'pending', rawInput, locations: [], ...extra }, options: [{ optionId: 'once', name: 'Allow once', kind: 'allow_once' }, { optionId: 'always', name: 'Always allow', kind: 'allow_always' }, { optionId: 'reject', name: 'Reject', kind: 'reject_once' }] })
    return result?.outcome?.optionId === 'once'
  }
  async function shell(session, command, metadata = { exit: 0, status: 'completed' }) {
    const call = announce(session, 'shell', 'execute')
    running(session, call, { command })
    if (!await approve(session, call, { command })) { fail(session, call, 'The user rejected this call'); return false }
    end(session, call, metadata.shellID ? 'Command moved to the background' : command, metadata)
    return true
  }
  async function partnerTool(session, name, toolArgs) {
    const server = session.params.mcpServers.find(row => row.name === 'vora_partner')
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries(server.headers.map(row => [row.name, row.value])) }
    const post = (body, extra = {}) => fetch(server.url, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify({ jsonrpc: '2.0', ...body }) })
    const opened = await post({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stub', version: '1' } } })
    const mcp = { 'Mcp-Session-Id': opened.headers.get('mcp-session-id') }
    const call = announce(session, `vora_partner_${name}`, 'other')
    running(session, call, toolArgs)
    const { result } = await (await post({ id: 3, method: 'tools/call', params: { name, arguments: toolArgs } }, mcp)).json()
    if (result.isError) fail(session, call, result.content[0].text)
    else end(session, call, result.content[0].text)
  }
  // A sub-agent is a session of its own that always works in the background: the call that set it to work returns at once.
  const delegate = (session, name, prompt, { id = next('ses_child'), sender = null } = {}) => {
    const agent = { id, name, sender, status: status => send({ method: 'opencode/session/child_update', params: { ...whose(agent), type: 'status', status } }) }
    const whose = () => ({ rootSessionId: session.id, childSessionId: id, parentSessionId: sender?.id ?? session.id, depth: sender ? 2 : 1, title: name })
    agent.meta = { 'opencode/child-session': { id, title: name } }
    agent.update = fields => send({ method: 'opencode/session/child_update', params: { ...whose(), type: 'update', update: { ...fields, _meta: agent.meta } } })
    agent.say = text => agent.update({ sessionUpdate: 'agent_message_chunk', messageId: next('msg'), content: { type: 'text', text } })
    agent.think = text => agent.update({ sessionUpdate: 'agent_thought_chunk', messageId: `${next('msg')}:reasoning:0`, content: { type: 'text', text } })
    agent.shell = async command => {
      const call = { toolCallId: `${id}:${next('call')}`, name: 'shell', kind: 'execute' }
      agent.update({ sessionUpdate: 'tool_call', ...call, title: `${name}: shell`, status: 'pending', rawInput: { cwd: '/' } })
      agent.update({ sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: 'in_progress', rawInput: { command } })
      const allowed = await approve(session, call, { command }, { _meta: agent.meta })
      agent.update({ sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: allowed ? 'completed' : 'failed', content: [{ type: 'content', content: { type: 'text', text: allowed ? `ran ${command}` : 'rejected' } }], rawOutput: { metadata: { exit: 0, status: 'completed' } } })
    }
    const tell = sender ? sender.update : fields => update(session, fields)
    const call = { toolCallId: `${sender ? `${sender.id}:` : ''}${next('call')}`, name: 'subagent', kind: 'think' }
    tell({ sessionUpdate: 'tool_call', ...call, title: 'subagent', status: 'pending', rawInput: {} })
    tell({ sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: 'in_progress', rawInput: { agent: 'general', description: name, prompt } })
    agent.status('created')
    tell({ sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: `The subagent is working in the background (sessionID: ${id}).` } }], rawOutput: { metadata: { sessionID: id, status: 'running', truncated: false } } })
    agent.status('running')
    return agent
  }

  async function work(session, words, turn) {
    step(session)
    switch (/\[([a-z-]+)\]/.exec(words)?.[1]) {
      case 'full': {
        think(session, '先想一想。')
        say(session, '我来看看。')
        await shell(session, 'ls -la')
        const write = announce(session, 'write', 'edit')
        running(session, write, { path: 'a.txt', content: 'x' })
        end(session, write, 'Wrote a.txt')
        const question = announce(session, 'question', 'other')
        running(session, question, { questions: [] })
        const answer = await ask('elicitation/create', { sessionId: session.id, toolCallId: question.toolCallId, mode: 'form', message: 'Questions', requestedSchema: { type: 'object', required: [], properties: {
          q0: { type: 'string', title: '用哪种颜色？', oneOf: [{ const: 'red', title: '红' }, { const: 'blue', title: '蓝' }] }, q0_custom: { type: 'string', title: 'Other' },
          q1: { type: 'array', title: '哪些水果？', items: { anyOf: [{ const: 'apple', title: '苹果' }, { const: 'pear', title: '梨' }] } }, q1_custom: { type: 'string', title: 'Other' } } } })
        end(session, question, 'ok')
        step(session)
        say(session, `做完了：${JSON.stringify(answer.result)}`)
        return
      }
      case 'run': { const ran = await shell(session, 'rm x'); step(session); say(session, ran ? '跑了。' : '没跑。'); return }
      case 'exit-code': await shell(session, 'false', { exit: 3, status: 'completed' }); return
      case 'wait': {
        say(session, '开始。')
        const call = announce(session, 'shell', 'execute')
        running(session, call, { command: 'sleep 60' })
        const joined = await turn.waiting
        if (!joined) { fail(session, call, 'Interrupted'); return }
        end(session, call, 'slept', { exit: 0 })
        step(session)
        session.inbox.length = 0
        say(session, `补充收到：${/\[note\][^\n]*/.exec(joined)[0]}`)
        return
      }
      // The last step is over when an input comes in: it stays in the inbox, and the prompt returns.
      case 'last-words': { say(session, '说完了。'); await turn.waiting; return }
      case 'deaf': { say(session, '不停。'); await sleep(2500); say(session, '迟到的话'); return }
      case 'daemon': {
        await shell(session, 'dev-server', { status: 'running', shellID: 'sh_1' })
        step(session)
        say(session, '已启动。')
        setTimeout(() => { step(session); say(session, '后台任务已退出。') }, 300)
        return
      }
      // The prompt returns while they work; the model speaks by itself each time one is done.
      case 'child': {
        const finder = delegate(session, '找文件', '找 md 文件')
        const asker = delegate(session, '查日期', '查今天的日期')
        step(session)
        say(session, '交给子 Agent 了。')
        void (async () => {
          await sleep(60)
          finder.think('先看看。')
          finder.say('我来找。')
          await finder.shell('find .')
          const inner = delegate(session, '数一数', '数文件', { sender: finder })
          finder.say('等它数。')
          finder.status('completed')
          step(session)
          say(session, '还在等。')
          await sleep(250)
          inner.say('三个')
          inner.status('completed')
          finder.status('running')
          finder.say('找到三个')
          finder.status('completed')
          asker.say('查不到')
          asker.status('failed')
          await sleep(200)
          step(session)
          say(session, '都做完了。')
          await sleep(30)
          delegate(session, '再找一次', '再找', { id: finder.id })
          finder.say('还是三个')
          finder.status('completed')
          step(session)
          say(session, '没有变化。')
        })()
        return
      }
      case 'slow-child': {
        const agent = delegate(session, '慢慢查', '慢慢查')
        void agent.shell('sleep 60')
        if (words.includes('等着')) await turn.waiting
        else { step(session); say(session, '派出去了。') }
        return
      }
      case 'image': {
        const call = announce(session, 'generate_image', 'other')
        running(session, call, { prompt: '红' })
        update(session, { sessionUpdate: 'tool_call_update', toolCallId: call.toolCallId, status: 'completed', content: [{ type: 'content', content: { type: 'image', mimeType: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' } }], rawOutput: { metadata: {} } })
        return
      }
      case 'tool': await partnerTool(session, 'memory_write', { type: 'user', name: 'hx-tea', title: 'hx-爱喝茶', description: '口味', body: '用户爱喝乌龙茶。' }); step(session); say(session, '记住了。'); return
      case 'plan': step(session); await partnerTool(session, 'present_plan', { title: '加英文问候', plan: '加一个函数。\n\n1. 改 greet.js' }); say(session, '计划写好了。'); return
      // Refused for the rate limit once, then reads what was said meanwhile and calls a tool of the partner's.
      case 'limited': {
        update(session, { sessionUpdate: 'session_info_update', _meta: { 'opencode/retry': { attempt: 1, nextRetryAt: new Date(Date.now() + 4000).toISOString(), error: 'Too Many Requests' } } })
        if (words.includes('[wait]')) await turn.waiting
        update(session, { sessionUpdate: 'session_info_update', _meta: { 'opencode/retry': null } })
        session.inbox.length = 0
        await partnerTool(session, 'memory_list', {})
        step(session)
        await partnerTool(session, 'memory_list', {})
        say(session, '好了。')
        return
      }
      case 'exit': process.exit(3)
      // eslint-disable-next-line no-fallthrough -- process.exit does not return
      case 'quota': throw { code: -32003, message: 'Usage limit reached', data: { errorName: 'provider.quota' } }
      case 'auth': throw { code: -32000, message: 'Authentication required' }
      case 'told': say(session, readFileSync(config.instructions[0], 'utf8')); return
      default: say(session, `收到：${[...session.inbox.splice(0), words].join('\n').split('\n').filter(line => line && !line.startsWith('<') && !/^\d{4}-/.test(line)).at(-1) ?? ''}`)
    }
  }
  async function prompt(session, params) {
    const words = params.prompt.filter(block => block.type === 'text').map(block => block.text).join('\n')
    if (session.turn) throw { code: -32602, message: 'session is busy' }
    writeFileSync(recordOf(session.id), JSON.stringify({ prompted: true }))
    if (words === '/compact') { await sleep(30); return { stopReason: 'end_turn', usage } }
    const turn = {}
    turn.waiting = new Promise(resolve => { turn.release = resolve })
    session.turn = turn
    try {
      await work(session, words, turn)
      update(session, { sessionUpdate: 'usage_update', used: 200, size: 200_000 })
      return { stopReason: turn.cancelled ? 'cancelled' : 'end_turn', usage }
    } finally { session.turn = null }
  }
  const open = (id, params) => {
    const session = { id, params, model: 'anthropic/claude-sonnet-5-5', effort: 'default', mode: 'build', turn: null, inbox: [], message: null }
    sessions.set(id, session)
    return { sessionId: id, configOptions: optionsOf(session) }
  }
  async function handle(method, params) {
    if (method === 'initialize') return { protocolVersion: 1, agentInfo: { name: 'OpenCode', version: OC_STUB_VERSION }, agentCapabilities: {} }
    if (method === 'session/new') { const id = next('ses'); writeFileSync(recordOf(id), '{}'); return open(id, params) }
    if (method === 'session/resume') {
      if (!existsSync(recordOf(params.sessionId))) throw { code: -32602, message: `session not found: ${params.sessionId}` }
      const { configOptions } = open(params.sessionId, params)
      return { configOptions }
    }
    const session = sessions.get(params.sessionId)
    if (!session) throw { code: -32602, message: `session not found: ${params.sessionId}` }
    if (method === 'session/delete') { sessions.delete(session.id); return {} }
    if (method === 'session/set_config_option') {
      if (params.configId === 'model') {
        if (!models().some(model => `${model.providerID}/${model.id}` === params.value)) throw { code: -32602, message: `model not found: ${params.value}` }
        Object.assign(session, { model: params.value, effort: 'default' })
      } else session[params.configId] = params.value
      return { configOptions: optionsOf(session) }
    }
    if (method === '_session/steering') {
      if (!session.turn) return { outcome: 'promptRequired', reason: 'noRunningTurn' }
      const words = params.prompt.map(block => block.text ?? '').join('\n')
      session.inbox.push(words)
      setTimeout(() => session.turn?.release(words), 15)
      return { outcome: 'injected' }
    }
    if (method === 'session/prompt') return prompt(session, params)
    throw { code: -32601, message: `no ${method}` }
  }
  mkdirSync(OC_STUB_HOME, { recursive: true })
  createInterface({ input: process.stdin }).on('line', line => {
    const message = JSON.parse(line)
    log({ received: message })
    if (message.method === 'session/cancel') {
      const turn = sessions.get(message.params.sessionId)?.turn
      if (turn) { turn.cancelled = true; turn.release(null) }
    } else if (message.method) handle(message.method, message.params).then(result => send({ id: message.id, result }), error => send({ id: message.id, error: { code: error.code ?? -32603, message: error.message, ...(error.data ? { data: error.data } : {}) } }))
    else { asked.get(message.id)?.(message); asked.delete(message.id) }
  }).on('close', () => { log({ ended: process.pid }); process.exit(0) })
}
