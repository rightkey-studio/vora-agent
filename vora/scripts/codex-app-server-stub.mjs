import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'

// A scripted stand-in for `codex app-server`: NDJSON JSON-RPC over stdio,
// shaped like the schema the installed Codex generates. CODEX_STUB_MODE picks
// the behavior; every spawn and incoming message is appended to CODEX_STUB_LOG.
//   ready            signed in with ChatGPT, two pages of models (one hidden)
//   signed-out       nobody signed in
//   hang-initialize  never answers initialize
//   hang-models      never answers model/list
//   exit-on-account  exits with code 3 when asked for the account
//   server-request   before answering account/read, sends a request and a notification of its own
//   ignore-eof       stays alive after stdin closes and ignores SIGTERM
// In every mode threads, turns and skills work (thread/start, thread/resume,
// thread/inject_items, thread/unsubscribe, thread/compact/start, turn/start, turn/steer,
// turn/settings/update, turn/interrupt, skills/list, config/read, account/rateLimits/read). A turn plays the script named by
// a `[tag]` in the user's text (the last text item of its input); see
// TURN_SCRIPTS and the turns startTurn answers late or never. A thread whose
// config mounts an MCP server over HTTP has it connected as Codex would (the
// official MCP SDK client of the DSH runtime at DSH_RUNTIME_ROOT, the bearer
// token from the variable the config names) on its first `[mcp]` turn, and
// disconnected when the thread is unsubscribed or stdin closes.
const mode = process.env.CODEX_STUB_MODE || 'ready'
const record = entry => appendFileSync(process.env.CODEX_STUB_LOG, `${JSON.stringify(entry)}\n`)
// Lines held back to leave in one write; null writes each at once.
let together = null
const send = message => {
  const line = `${JSON.stringify(message)}\n`
  if (together) together.push(line)
  else process.stdout.write(line)
}
// What `work` sends before it first waits reaches the client in one read.
const inOneWrite = work => {
  together = []
  work()
  const lines = together.join('')
  together = null
  process.stdout.write(lines)
}
record({ spawn: process.pid, argv: process.argv.slice(2), mode })

if (mode === 'ignore-eof') process.on('SIGTERM', () => record({ sigterm: process.pid }))
// A banner line that is not JSON, and a stderr warning, as real servers sometimes print.
process.stdout.write('codex app-server stub starting\n')
process.stderr.write('WARN stub: diagnostics only\n')

const models = [
  { id: 'gpt-5.5-codex', model: 'gpt-5.5-codex', displayName: 'GPT-5.5 Codex', description: '默认模型', hidden: false, isDefault: true, defaultReasoningEffort: 'medium', supportedReasoningEfforts: [{ reasoningEffort: 'low', description: '' }, { reasoningEffort: 'medium', description: '' }, { reasoningEffort: 'high', description: '' }] },
  { id: 'gpt-5.5-mini', model: 'gpt-5.5-mini', displayName: 'GPT-5.5 Mini', description: '更快', hidden: false, isDefault: false, defaultReasoningEffort: 'low', supportedReasoningEfforts: [{ reasoningEffort: 'minimal', description: '' }, { reasoningEffort: 'low', description: '' }] },
  { id: 'internal-preview', model: 'internal-preview', displayName: 'Hidden', description: '', hidden: true, isDefault: false, defaultReasoningEffort: 'low', supportedReasoningEfforts: [] },
  { id: 'gpt-5.4', model: 'gpt-5.4', displayName: '', description: '上一代', hidden: false, isDefault: false, defaultReasoningEffort: 'high', supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }] },
]

// What `skills/list` finds for any working directory: installed user and repo
// skills (two of one name), Codex's own, a plugin's internal one, an
// administrator's, and one the user switched off in their own config.
const skills = [
  { name: 'hx-shared', description: '共享技能', shortDescription: null, interface: { shortDescription: '共享的短说明', defaultPrompt: '按默认来' }, path: '/stub/home/.agents/skills/hx-shared/SKILL.md', scope: 'user', enabled: true },
  { name: 'hx-off', description: '要关掉的', path: '/stub/home/.codex/skills/hx-off/SKILL.md', scope: 'user', enabled: true },
  { name: 'hx-off', description: '仓库里同名的', path: '/stub/repo/.agents/skills/hx-off/SKILL.md', scope: 'repo', enabled: true },
  { name: 'hx-brew', description: '与伙伴自己的技能同名', path: '/stub/home/.codex/skills/hx-brew/SKILL.md', scope: 'user', enabled: true },
  { name: 'skill-creator', description: 'Codex 自带', path: '/stub/codex-home/skills/.system/skill-creator/SKILL.md', scope: 'system', enabled: true },
  { name: 'imagegen', description: 'Codex 自带的其他技能', path: '/stub/codex-home/skills/.system/imagegen/SKILL.md', scope: 'system', enabled: true },
  { name: 'plugin-inner', description: '插件内部', path: '/stub/codex-home/plugins/cache/market/plugin/1.0.0/skills/plugin-inner/SKILL.md', scope: 'user', enabled: true },
  { name: 'admin-only', description: '管理员的', path: '/etc/codex/skills/admin-only/SKILL.md', scope: 'admin', enabled: true },
  { name: 'native-off', description: '用户自己关掉的', path: '/stub/home/.codex/skills/native-off/SKILL.md', scope: 'user', enabled: false },
]
// The user's own `skills.config` entries, as `config/read` reports them.
const userSkillEntries = [
  { path: '/stub/home/.codex/skills/native-off/SKILL.md', enabled: false },
  { path: '/stub/home/.codex/skills/hx-off/SKILL.md', enabled: true },
]

// The user's own MCP servers, as `config/read` reports them; one name needs quoting in a config key.
const userMcpServers = { hx_user_memory: { url: 'http://127.0.0.1:1/mcp' }, 'hx.dotted': { command: 'true' } }

// ── MCP servers of threads ─────────────────────────────────────────────────
// Thread ID → { name → { url, token } } from its thread/start or thread/resume config.
const threadMcp = new Map()
// Thread ID → { name → connected SDK client }.
const mcpClients = new Map()

function rememberMcp(threadId, config = {}) {
  const servers = {}
  for (const [key, value] of Object.entries(config)) {
    const match = /^mcp_servers\.([A-Za-z0-9_-]+)\.url$/.exec(key)
    if (!match) continue
    const tokenVariable = config[`mcp_servers.${match[1]}.bearer_token_env_var`]
    servers[match[1]] = { url: value, token: tokenVariable ? process.env[tokenVariable] : undefined }
  }
  threadMcp.set(threadId, servers)
  if (Object.keys(servers).length) record({ mcpServers: { threadId, servers } })
}

async function mcpClient(threadId, name) {
  const open = mcpClients.get(threadId) ?? new Map()
  mcpClients.set(threadId, open)
  if (open.has(name)) return open.get(name)
  const server = threadMcp.get(threadId)?.[name]
  if (!server) throw new Error(`thread ${threadId} mounts no MCP server ${name}`)
  const runtime = createRequire(join(process.env.DSH_RUNTIME_ROOT, 'package.json'))
  const { Client } = await import(runtime.resolve('@modelcontextprotocol/sdk/client/index.js'))
  const { StreamableHTTPClientTransport } = await import(runtime.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js'))
  const client = new Client({ name: 'codex-app-server-stub', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers: server.token ? { Authorization: `Bearer ${server.token}` } : {} } }))
  open.set(name, client)
  return client
}

async function disconnectMcp(threadId) {
  const open = mcpClients.get(threadId)
  mcpClients.delete(threadId)
  for (const [name, client] of open ?? []) {
    await client.transport?.terminateSession?.().catch(() => {})
    await client.close().catch(() => {})
    record({ mcpDisconnected: { threadId, name } })
  }
}

// ── threads and turns ──────────────────────────────────────────────────────
let threads = 0
let turns = 0
let serverRequests = 0
let subTurns = 0
// The running turn: { threadId, turnId, steered, interrupted }.
let active = null
// Turns accepted without an answer to turn/start, and the orphans they became
// once they reported: the client never learned their ids.
const unanswered = []
const orphans = new Map()
const answers = new Map()
const notify = (method, params) => send({ method, params })
// A server request of our own; resolves with the client's answer.
const ask = (method, params) => new Promise(resolve => {
  const id = `srv-${++serverRequests}`
  answers.set(id, resolve)
  send({ id, method, params })
})
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const item = (phase, turn, value) => notify(`item/${phase}`, { threadId: turn.threadId, turnId: turn.turnId, item: value, ...(phase === 'completed' ? { completedAtMs: Date.now() } : { startedAtMs: Date.now() }) })
const delta = (turn, itemId, text) => notify('item/agentMessage/delta', { threadId: turn.threadId, turnId: turn.turnId, itemId, delta: text })
const complete = (turn, status, error = null) => {
  if (active === turn) active = null
  notify('turn/completed', { threadId: turn.threadId, turn: { id: turn.turnId, status, items: [], error } })
}
const userMessage = (turn, params) => {
  const value = { type: 'userMessage', id: `user-${params.clientUserMessageId}`, clientId: params.clientUserMessageId ?? null, content: params.input }
  item('started', turn, value)
  item('completed', turn, value)
}
const usage = (turn, input, cached, output) => notify('thread/tokenUsage/updated', { threadId: turn.threadId, turnId: turn.turnId, tokenUsage: { last: { totalTokens: input + output, inputTokens: input, cachedInputTokens: cached, outputTokens: output, reasoningOutputTokens: 0 }, total: { totalTokens: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0 } } })
const reply = (turn, itemId, text) => {
  delta(turn, itemId, text.slice(0, 3))
  delta(turn, itemId, text.slice(3))
  item('completed', turn, { type: 'agentMessage', id: itemId, text, phase: 'final_answer' })
}

const askAlong = turn => item('completed', turn, { type: 'agentMessage', id: `ask-${turn.turnId}`, text: '用哪种颜色？\n- 红（推荐）\n- 蓝\n\n写给谁？', phase: 'final_answer', delivery: 'async', questions: [{ title: '用哪种颜色？', options: ['红（推荐）', '蓝'] }, { title: '写给谁？', options: null }] })

// A turn of a sub-agent's own thread.
function subAgent(root, threadId) {
  const turn = { threadId, turnId: `turn-${threadId}-${++subTurns}` }
  notify('turn/started', { threadId, turn: { id: turn.turnId, rootTurnId: root.turnId, status: 'inProgress', items: [], error: null } })
  return turn
}

const TURN_SCRIPTS = {
  // Every kind of work: thinking, commentary, an approved command, a question, an answer, usage, a retried error.
  plan(turn) {
    item('started', turn, { type: 'plan', id: `plan-${turn.turnId}`, text: '' })
    item('completed', turn, { type: 'plan', id: `plan-${turn.turnId}`, text: '# 加英文问候\n\n加一个函数。\n\n1. 改 greet.js' })
    complete(turn, 'completed')
  },
  async full(turn) {
    notify('item/reasoning/summaryPartAdded', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'rs-1', summaryIndex: 0 })
    notify('item/reasoning/summaryTextDelta', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'rs-1', summaryIndex: 0, delta: '先看看' })
    notify('item/reasoning/summaryPartAdded', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'rs-1', summaryIndex: 1 })
    notify('item/reasoning/summaryTextDelta', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'rs-1', summaryIndex: 1, delta: '再动手' })
    item('completed', turn, { type: 'reasoning', id: 'rs-1', summary: ['先看看', '再动手'], content: ['raw chain'] })
    reply(turn, 'msg-1', '我先列一下目录。')
    notify('error', { threadId: turn.threadId, turnId: turn.turnId, willRetry: true, error: { message: 'stream disconnected, retrying 1/5', codexErrorInfo: null } })
    const approval = await ask('item/commandExecution/requestApproval', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'cmd-1', startedAtMs: Date.now(), command: 'ls -la', cwd: '/stub', reason: '需要读取目录' })
    const declined = approval.decision !== 'accept'
    item('started', turn, { type: 'commandExecution', id: 'cmd-1', command: 'ls -la', cwd: '/stub', commandActions: [], status: 'inProgress', aggregatedOutput: null, exitCode: null })
    item('completed', turn, { type: 'commandExecution', id: 'cmd-1', command: 'ls -la', cwd: '/stub', commandActions: [], status: declined ? 'declined' : 'completed', aggregatedOutput: declined ? '' : '\u001b[32mREADME.md\u001b[0m\n', exitCode: declined ? null : 0 })
    usage(turn, 120, 20, 30)
    const answer = await ask('item/tool/requestUserInput', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'ask-1', isBlocking: true, questions: [{ id: 'q-color', header: '颜色', question: '用哪种颜色？', isOther: true, options: [{ label: '红', description: '暖色' }, { label: '蓝', description: '' }] }] })
    item('started', turn, { type: 'mcpToolCall', id: 'mcp-1', server: 'docs', tool: 'search', arguments: { q: 'readme' }, status: 'inProgress', result: null, error: null })
    item('completed', turn, { type: 'mcpToolCall', id: 'mcp-1', server: 'docs', tool: 'search', arguments: { q: 'readme' }, status: 'completed', result: { content: [{ type: 'text', text: '找到 1 条' }] }, error: null })
    item('completed', turn, { type: 'fileChange', id: 'fc-1', status: 'completed', changes: [{ path: '/stub/notes.md', kind: { type: 'add' }, diff: '+hi' }] })
    notify('turn/plan/updated', { threadId: turn.threadId, turnId: turn.turnId, explanation: null, plan: [{ step: '列目录', status: 'completed' }, { step: '回答', status: 'inProgress' }] })
    item('started', turn, { type: 'agentMessage', id: 'msg-2', text: '' })
    reply(turn, 'msg-2', `选了${JSON.stringify(answer.answers['q-color']?.answers ?? [])}，见 :codex-file-citation{path="/stub/README.md" line_range_start=1}`)
    usage(turn, 200, 50, 40)
    complete(turn, 'completed')
  },
  // Asks without waiting (request_user_input_async): the item carries the questions beside their words. Works on, and
  // answers what comes while it does; `[ask-along-late]` is done before anyone answers.
  async 'ask-along'(turn) {
    askAlong(turn)
    reply(turn, 'msg-along', '我先做别的。')
    turn.onSteer = (text, read) => {
      read()
      reply(turn, 'msg-along-2', '知道了')
      complete(turn, 'completed')
    }
  },
  async 'ask-along-late'(turn) {
    askAlong(turn)
    reply(turn, `msg-late-${turn.turnId}`, '等你选。')
    complete(turn, 'completed')
  },
  // Generated images: bytes inline, a saved file only, a spent quota, bytes that are no image, one from an MCP tool.
  async image(turn) {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==', 'base64')
    const saved = join(dirname(process.env.CODEX_STUB_LOG), 'hx-codex-generated.png')
    writeFileSync(saved, Buffer.concat([png, Buffer.from('saved')]))
    item('started', turn, { type: 'imageGeneration', id: 'ig-1', status: 'inProgress', revisedPrompt: null, result: '' })
    item('completed', turn, { type: 'imageGeneration', id: 'ig-1', status: 'completed', revisedPrompt: '紫色头像', result: png.toString('base64'), savedPath: '/stub/ig-1.png' })
    item('completed', turn, { type: 'imageGeneration', id: 'ig-2', status: 'completed', revisedPrompt: '另一张', fileId: 'file-2', savedPath: saved })
    item('completed', turn, { type: 'imageGeneration', id: 'ig-3', status: 'failed', revisedPrompt: null, result: '', failure: { type: 'usageLimitExceeded', limitId: 'images', resetsAt: null } })
    item('completed', turn, { type: 'imageGeneration', id: 'ig-4', status: 'completed', revisedPrompt: null, result: Buffer.from('not an image').toString('base64') })
    item('completed', turn, { type: 'mcpToolCall', id: 'mcp-ig', server: 'draw', tool: 'sketch', arguments: {}, status: 'completed', result: { content: [{ type: 'text', text: '画了一张' }, { type: 'image', data: Buffer.concat([png, Buffer.from('mcp')]).toString('base64'), mimeType: 'image/png' }] }, error: null })
    reply(turn, 'msg-ig', '画好了')
    complete(turn, 'completed')
  },
  // Codex gives up on the turn: the account's usage limit.
  async error(turn) {
    notify('error', { threadId: turn.threadId, turnId: turn.turnId, willRetry: false, error: { message: "You've hit your usage limit. Authorization: Bearer abc.def-ghi", codexErrorInfo: 'usageLimitExceeded' } })
    complete(turn, 'failed', { message: "You've hit your usage limit. Authorization: Bearer abc.def-ghi", codexErrorInfo: 'usageLimitExceeded' })
  },
  async overflow(turn) {
    complete(turn, 'failed', { message: 'Codex ran out of room in the model context window.', codexErrorInfo: 'contextWindowExceeded' })
  },
  // Codex compacts the thread by itself in the middle of the turn, then answers.
  async 'auto-compact'(turn) {
    item('started', turn, { type: 'contextCompaction', id: `cc-${turn.turnId}` })
    item('completed', turn, { type: 'contextCompaction', id: `cc-${turn.turnId}` })
    notify('thread/compacted', { threadId: turn.threadId, turnId: turn.turnId })
    reply(turn, `msg-ac-${turn.turnId}`, '压缩以后接着答')
    complete(turn, 'completed')
  },
  // Two sub-agents, one named by each of Codex's two items: the first asks and sends off one of its own, the second fails.
  // The partner speaks while they work, and is done before them.
  async 'sub-agents'(turn) {
    const collab = value => ({ type: 'collabAgentToolCall', senderThreadId: turn.threadId, receiverThreadIds: [], prompt: null, model: null, agentsStates: {}, ...value })
    item('started', turn, collab({ id: 'sp-1', tool: 'spawnAgent', status: 'inProgress', prompt: '查日期\n只报结果' }))
    item('completed', turn, collab({ id: 'sp-1', tool: 'spawnAgent', status: 'completed', prompt: '查日期\n只报结果', model: 'hx-sub', receiverThreadIds: ['sub-1'] }))
    const first = subAgent(turn, 'sub-1')
    item('completed', turn, { type: 'subAgentActivity', id: 'sp-2', kind: 'started', agentThreadId: 'sub-2', agentPath: '/root/reader', model: 'hx-sub' })
    const second = subAgent(turn, 'sub-2')
    item('completed', turn, collab({ id: 'sp-3', tool: 'spawnAgent', status: 'failed', prompt: '起不来' }))
    reply(turn, 'msg-sa', '派出去了')
    item('started', turn, collab({ id: 'wait-1', tool: 'wait', status: 'inProgress' }))
    reply(first, 'sub-msg-1', '我来查')
    const command = { type: 'commandExecution', id: 'sub-cmd', command: 'date', status: 'inProgress' }
    item('started', first, command)
    const approval = await ask('item/commandExecution/requestApproval', { threadId: 'sub-1', turnId: first.turnId, itemId: 'sub-cmd', command: 'date' })
    record({ subAgentApproval: approval })
    item('completed', first, { ...command, status: 'completed', aggregatedOutput: '今天', exitCode: 0 })
    item('completed', first, collab({ id: 'sp-4', senderThreadId: 'sub-1', tool: 'spawnAgent', status: 'completed', prompt: '再查一遍', receiverThreadIds: ['sub-3'] }))
    const nested = subAgent(turn, 'sub-3')
    reply(nested, 'sub-msg-3', '没错')
    complete(nested, 'completed')
    complete(second, 'failed', { message: '子任务出错', codexErrorInfo: null })
    reply(turn, 'msg-sb', '等它们')
    complete(turn, 'completed')
    await pause(60)
    reply(first, 'sub-msg-2', '今天')
    complete(first, 'completed')
  },
  // A sub-agent waits for an approval while the partner does, and one more starts after the stop.
  async 'hang-sub-agent'(turn) {
    item('completed', turn, { type: 'subAgentActivity', id: 'sp-h', kind: 'started', agentThreadId: 'sub-h', agentPath: '/root/slow' })
    const slow = subAgent(turn, 'sub-h')
    record({ subAgentStopped: await ask('item/commandExecution/requestApproval', { threadId: 'sub-h', turnId: slow.turnId, itemId: 'sub-h-cmd', command: 'sleep 9' }) })
    record({ lateSubAgent: subAgent(turn, 'sub-h').turnId })
  },
  // A sub-agent asks before Codex names it, as a real one may: each thread is reported on its own.
  async 'sub-agent-first'(turn) {
    const spawn = { type: 'collabAgentToolCall', id: `sp-${turn.turnId}`, senderThreadId: turn.threadId, tool: 'spawnAgent', status: 'inProgress', prompt: '抢先的\n只报结果', model: null, agentsStates: {}, receiverThreadIds: [] }
    item('started', turn, spawn)
    const early = subAgent(turn, 'sub-e')
    reply(early, 'sub-e-msg', '先说一句')
    const asked = ask('item/commandExecution/requestApproval', { threadId: 'sub-e', turnId: early.turnId, itemId: 'sub-e-cmd', command: 'pwd' })
    await pause(60)
    item('completed', turn, { ...spawn, status: 'completed', receiverThreadIds: ['sub-e'] })
    record({ earlySubAgent: await asked })
    reply(early, 'sub-e-end', '抢先的结果')
    complete(early, 'completed')
    complete(turn, 'completed')
  },
  // A sub-agent asks and is never named.
  async 'sub-agent-unnamed'(turn) {
    const nameless = subAgent(turn, 'sub-n')
    const asked = ask('item/commandExecution/requestApproval', { threadId: 'sub-n', turnId: nameless.turnId, itemId: 'sub-n-cmd', command: 'sleep 9' })
    delta(turn, `msg-n-${turn.turnId}`, '问过了')
    record({ namelessSubAgent: await asked })
  },
  // Codex answers turn/start, sends a sub-agent off (the same one each time) and lets it ask, all in one write (startTurn).
  async 'sub-agent-at-once'(turn) {
    item('completed', turn, { type: 'subAgentActivity', id: `sp-${turn.turnId}`, kind: 'started', agentThreadId: 'sub-o', agentPath: '/root/swift' })
    const swift = subAgent(turn, 'sub-o')
    record({ swiftSubAgent: await ask('item/commandExecution/requestApproval', { threadId: 'sub-o', turnId: swift.turnId, itemId: `sub-o-${swift.turnId}`, command: 'uptime' }) })
    reply(swift, `sub-o-end-${swift.turnId}`, '很快')
    complete(swift, 'completed')
    complete(turn, 'completed')
  },
  // Writes part of a reply, then waits for a stop.
  async hang(turn) {
    delta(turn, `msg-h-${turn.turnId}`, '写到一半')
  },
  // Waits for a stop, on a Codex that cannot change a running turn's settings.
  async 'hang-fixed'(turn) {
    turn.fixed = true
  },
  // Asks for an approval, then waits: the stop answers it.
  async 'hang-approval'(turn) {
    const approval = await ask('item/commandExecution/requestApproval', { threadId: turn.threadId, turnId: turn.turnId, itemId: 'cmd-h', startedAtMs: Date.now(), command: 'rm -rf build' })
    record({ hangApproval: approval })
  },
  async crash(turn) {
    delta(turn, 'msg-c', '马上')
    await pause(20)
    process.exit(7)
  },
  // Waits for a steer and answers with what it said.
  async steer(turn) {
    turn.onSteer = (text, read) => {
      read()
      reply(turn, 'msg-s', `插话：${text}`)
      complete(turn, 'completed')
    }
  },
  // Drops the reply it is writing to read a steer, and begins another.
  async 'steer-cut'(turn) {
    delta(turn, 'msg-cut', '写到一半')
    turn.onSteer = (text, read) => {
      read()
      reply(turn, 'msg-anew', `重写：${text}`)
      complete(turn, 'completed')
    }
  },
  // Accepts a steer and never reads it: only a stop ends the turn.
  async 'steer-unread'() {},
  async plain(turn, text) {
    reply(turn, `msg-${turn.turnId}`, `收到：${text}`)
    usage(turn, 10, 0, 2)
    complete(turn, 'completed')
  },
  // Answers in full, then keeps the turn running until it is interrupted.
  async linger(turn, text) {
    reply(turn, `msg-${turn.turnId}`, `一句：${text}`)
  },
  // `[mcp] <server> <tool> <JSON arguments>`: calls the tool through the
  // thread's MCP server, reports the call, and answers with its result.
  async mcp(turn, text) {
    const [, server, tool, args] = /\[mcp\]\s+(\S+)\s+(\S+)\s*([\s\S]*)$/.exec(text)
    const itemId = `mcp-${turn.turnId}`
    const call = { type: 'mcpToolCall', id: itemId, server, tool, arguments: args ? JSON.parse(args) : {}, status: 'inProgress', result: null, error: null }
    item('started', turn, call)
    try {
      const client = await mcpClient(turn.threadId, server)
      const result = await client.callTool({ name: tool, arguments: call.arguments })
      record({ mcpCall: { threadId: turn.threadId, server, tool, result } })
      item('completed', turn, { ...call, status: 'completed', result: { content: result.content, structuredContent: result.structuredContent ?? null, isError: result.isError === true } })
      reply(turn, `msg-${turn.turnId}`, result.isError ? '工具拒绝了。' : '工具调好了。')
    } catch (error) {
      record({ mcpCall: { threadId: turn.threadId, server, tool, failed: error.message } })
      item('completed', turn, { ...call, status: 'failed', error: { message: error.message } })
      reply(turn, `msg-${turn.turnId}`, '工具连不上。')
    }
    complete(turn, 'completed')
  },
  // Refused for the rate limit once, then reads what was said meanwhile and calls a tool of the partner's.
  async limited(turn, text) {
    notify('error', { threadId: turn.threadId, turnId: turn.turnId, willRetry: true, error: { message: 'Reconnecting... 1/5', codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: 429 } } } })
    if (text.includes('[wait]')) await new Promise(resolve => { turn.onSteer = (_, read) => { read(); resolve() } })
    await TURN_SCRIPTS.mcp(turn, '[mcp] vora_partner memory_list {}')
  },
  // Gives up on the rate limit.
  async 'limited-out'(turn) {
    complete(turn, 'failed', { message: 'exceeded retry limit, last status: 429 Too Many Requests', codexErrorInfo: { responseTooManyFailedAttempts: { httpStatusCode: 429 } } })
  },
  // Ends the turn without a word.
  async silent(turn) {
    complete(turn, 'completed')
  },
  // Writes part of a reply and never answers the stop: the reply goes on
  // when the next turn is asked for.
  async 'deaf-stop'(turn) {
    turn.deaf = true
    delta(turn, 'msg-d', '停不下')
  },
}

// An accepted turn whose turn/start was never answered reports: it started,
// it writes, and it runs until it is interrupted.
function reveal(turn) {
  orphans.set(turn.turnId, turn)
  notify('turn/started', { threadId: turn.threadId, turn: { id: turn.turnId, status: 'inProgress', items: [], error: null } })
  delta(turn, `msg-${turn.turnId}`, '孤儿')
  item('completed', turn, { type: 'agentMessage', id: `msg-${turn.turnId}`, text: '孤儿的回复', phase: 'final_answer' })
  record({ orphanRevealed: turn.turnId })
}

// `[late-start]`: Codex takes the turn and never answers; the turn reports
// once the next turn is asked for, before that one is answered.
// `[late-start-idle]`: the same, reporting after CODEX_STUB_LATE_MS on its own.
// A deaf turn the client gave up on finishes before a new one starts.
function startTurn(id, params) {
  const texts = params.input.filter(entry => entry.type === 'text').map(entry => entry.text)
  const words = texts.at(-1) ?? ''
  const tag = /\[([a-z-]+)\]/.exec(words)?.[1]
  const turn = { threadId: params.threadId, turnId: `turn-${++turns}` }
  if (tag === 'late-start' || tag === 'late-start-idle') {
    unanswered.push(turn)
    if (tag === 'late-start-idle') {
      setTimeout(() => {
        const index = unanswered.indexOf(turn)
        if (index !== -1) reveal(unanswered.splice(index, 1)[0])
      }, Number(process.env.CODEX_STUB_LATE_MS ?? 1200))
    }
    return
  }
  if (active?.deaf) {
    reply(active, 'msg-d', '停不下，聋了的回复')
    complete(active, 'completed')
  }
  for (const orphan of unanswered.splice(0)) reveal(orphan)
  if (active) {
    send({ id, error: { code: -32600, message: 'a turn is already running' } })
    return
  }
  active = turn
  // `[hang-slow]`: Codex is slow to say which turn it started.
  if (tag === 'hang-slow') {
    setTimeout(() => send({ id, result: { turn: { id: turn.turnId, status: 'inProgress', items: [], error: null } } }), 100)
    return
  }
  const play = () => {
    send({ id, result: { turn: { id: turn.turnId, status: 'inProgress', items: [], error: null } } })
    notify('turn/started', { threadId: turn.threadId, turn: { id: turn.turnId, status: 'inProgress', items: [], error: null } })
    userMessage(turn, params)
    const script = TURN_SCRIPTS[tag] ?? TURN_SCRIPTS.plain
    void script(turn, words)
  }
  if (tag === 'sub-agent-at-once') inOneWrite(play)
  else play()
}

// `thread/compact/start` plays the mode written in the file CODEX_STUB_COMPACT
// (read each time; `ok` when there is none): `ok` compacts as a turn of its
// own, `fail` fails that turn, `hang` runs until it is interrupted, `silent`
// accepts the request and never starts a turn.
function compact(id, params) {
  let behavior = 'ok'
  try { behavior = readFileSync(process.env.CODEX_STUB_COMPACT, 'utf8').trim() || 'ok' } catch {}
  if (active) {
    send({ id, error: { code: -32600, message: 'a turn is already running' } })
    return
  }
  send({ id, result: {} })
  record({ compact: { threadId: params.threadId, behavior } })
  if (behavior === 'silent') return
  const turn = { threadId: params.threadId, turnId: `turn-${++turns}` }
  active = turn
  notify('turn/started', { threadId: turn.threadId, turn: { id: turn.turnId, status: 'inProgress', items: [], error: null } })
  item('started', turn, { type: 'contextCompaction', id: `cc-${turn.turnId}` })
  if (behavior === 'hang') return
  if (behavior === 'fail') {
    complete(turn, 'failed', { message: 'compaction failed upstream', codexErrorInfo: null })
    return
  }
  usage(turn, 900, 0, 120)
  item('completed', turn, { type: 'contextCompaction', id: `cc-${turn.turnId}` })
  notify('thread/compacted', { threadId: turn.threadId, turnId: turn.turnId })
  complete(turn, 'completed')
}

const listed = file => {
  try { return readFileSync(file, 'utf8').split('\n').filter(Boolean) } catch { return [] }
}
// Threads Codex no longer has, and threads another process writes to: those named in the files CODEX_STUB_FORGET and
// CODEX_STUB_HELD, one per line.
const forgotten = () => listed(process.env.CODEX_STUB_FORGET)
const held = () => listed(process.env.CODEX_STUB_HELD)

let pendingAccount = null
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', line => {
  const message = JSON.parse(line)
  record({ received: message })
  if (!('method' in message)) {
    // Our own server request was answered: now answer the account request it held back.
    if (message.id === 'stub-request' && pendingAccount !== null) {
      send({ id: pendingAccount, result: { account: { type: 'chatgpt', email: 'stub@example.invalid', planType: 'plus' }, requiresOpenaiAuth: true } })
      pendingAccount = null
    }
    const waiting = answers.get(message.id)
    if (waiting) {
      answers.delete(message.id)
      waiting(message.result ?? message.error)
    }
    return
  }
  const { id, method, params } = message
  if (method === 'thread/start') {
    const threadId = `thread-${process.pid}-${++threads}`
    rememberMcp(threadId, params.config)
    send({ id, result: { thread: { id: threadId }, model: params.model ?? 'gpt-5.5-codex', modelProvider: 'openai', cwd: params.cwd, approvalPolicy: params.approvalPolicy, approvalsReviewer: params.approvalsReviewer, sandbox: { type: 'workspaceWrite' } } })
    notify('thread/started', { threadId, thread: { id: threadId } })
  } else if (method === 'thread/resume') {
    if (params.threadId.startsWith('missing-') || forgotten().includes(params.threadId)) send({ id, error: { code: -32600, message: `no rollout found for thread id ${params.threadId}` } })
    else if ((params.threadId.startsWith('busy-') || held().includes(params.threadId))) send({ id, error: { code: -32600, message: `thread ${params.threadId} already has an active writer` } })
    else {
      rememberMcp(params.threadId, params.config)
      send({ id, result: { thread: { id: params.threadId }, model: params.model ?? 'gpt-5.5-codex', modelProvider: 'openai', cwd: params.cwd, approvalPolicy: params.approvalPolicy, approvalsReviewer: params.approvalsReviewer, sandbox: { type: 'workspaceWrite' } } })
    }
  } else if (method === 'thread/read') {
    send({ id, result: { thread: { id: params.threadId, path: `/hx/${params.threadId}.jsonl` } } })
  } else if (method === 'thread/inject_items') {
    send({ id, result: {} })
  } else if (method === 'thread/unsubscribe') {
    // Codex unloads a thread nobody follows, and its MCP connections with it.
    void disconnectMcp(params.threadId).then(() => send({ id, result: { status: 'unsubscribed' } }))
  } else if (method === 'turn/start') {
    startTurn(id, params)
  } else if (method === 'thread/compact/start') {
    compact(id, params)
  } else if (method === 'turn/steer') {
    if (!active || active.turnId !== params.expectedTurnId) send({ id, error: { code: -32600, message: `expected active turn id ${params.expectedTurnId} but found ${active?.turnId ?? 'none'}` } })
    else {
      send({ id, result: { turnId: active.turnId } })
      // Codex records the message when it reads it, which is before the model answers it.
      active.onSteer?.(params.input.map(entry => entry.text).join(''), () => userMessage(active, params))
    }
  } else if (method === 'turn/settings/update') {
    const unknown = Object.keys(params).find(key => !['threadId', 'turnId', 'approvalsReviewer', 'environments', 'model', 'effort', 'summary', 'serviceTier'].includes(key))
    if (active?.fixed) send({ id, error: { code: -32601, message: `unknown method ${method}` } })
    else if (unknown) send({ id, error: { code: -32600, message: `Invalid request: unknown field \`${unknown}\`` } })
    else send({ id, result: { status: active?.turnId === params.turnId ? 'applied' : 'targetUnavailable' } })
  } else if (method === 'turn/interrupt') {
    const orphan = orphans.get(params.turnId)
    if (active?.deaf && active.turnId === params.turnId) record({ deafInterrupt: params.turnId })
    else send({ id, result: {} })
    if (orphan) {
      orphans.delete(params.turnId)
      notify('turn/completed', { threadId: orphan.threadId, turn: { id: orphan.turnId, status: 'interrupted', items: [], error: null } })
      record({ orphanInterrupted: params.turnId })
    } else if (active && !active.deaf && active.turnId === params.turnId) complete(active, 'interrupted')
  } else if (method === 'initialize') {
    if (mode === 'hang-initialize') return
    send({ id, result: { userAgent: `vora/${params.clientInfo.version} (stub)`, codexHome: '/nonexistent/codex-home', platformFamily: 'unix', platformOs: 'macos' } })
  } else if (method === 'account/rateLimits/read') {
    send({ id, result: { rateLimits: { limitId: 'codex', primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 1900500000 }, planType: 'plus' } } })
  } else if (method === 'account/read') {
    if (mode === 'exit-on-account') process.exit(3)
    if (mode === 'signed-out') send({ id, result: { account: null, requiresOpenaiAuth: true } })
    else if (mode === 'server-request') {
      pendingAccount = id
      send({ method: 'thread/status/changed', params: { threadId: 'stub-thread' } })
      send({ id: 'stub-request', method: 'item/tool/call', params: { threadId: 'stub-thread', tool: 'nothing' } })
    } else send({ id, result: { account: { type: 'chatgpt', email: 'stub@example.invalid', planType: 'plus' }, requiresOpenaiAuth: true } })
  } else if (method === 'skills/list') {
    send({ id, result: { data: params.cwds.map(cwd => ({ cwd, skills, errors: [] })) } })
  } else if (method === 'config/read') {
    send({ id, result: { config: { model: 'gpt-5.5-codex', skills: { config: userSkillEntries }, mcp_servers: userMcpServers }, origins: {} } })
  } else if (method === 'model/list') {
    if (mode === 'hang-models') return
    if (params.cursor == null) send({ id, result: { data: models.slice(0, 2), nextCursor: 'page-2' } })
    else send({ id, result: { data: models.slice(2), nextCursor: null } })
  } else send({ id, error: { code: -32601, message: `unknown method ${method}` } })
})
rl.on('close', async () => {
  record({ eof: process.pid })
  if (mode === 'ignore-eof') setInterval(() => {}, 1000)
  else {
    await Promise.all([...mcpClients.keys()].map(disconnectMcp))
    process.exit(0)
  }
})
