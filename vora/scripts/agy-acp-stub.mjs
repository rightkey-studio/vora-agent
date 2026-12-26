import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

// A scripted `agy` for the Antigravity engine checks. Its answers are those of `agy` 1.6.2, recorded over ACP: the
// order of updates and answers, tool names and arguments, a prompt joining a running one, a stop, a background command
// that speaks up later. What a turn does follows a [mark] in its words. AGY_STUB_LOG gets every message, spawn and end.
const { AGY_STUB_LOG, AGY_STUB_NO_AUTO, AGY_STUB_SIGNED_OUT, AGY_STUB_VERSION = '1.6.2' } = process.env
const args = process.argv.slice(2)
const log = entry => appendFileSync(AGY_STUB_LOG, `${JSON.stringify(entry)}\n`)
const signedOut = () => AGY_STUB_SIGNED_OUT && existsSync(AGY_STUB_SIGNED_OUT)
if (args[0] === '--version') { console.log(AGY_STUB_VERSION); process.exit(0) }
if (args[0] === 'login') process.exit(signedOut() ? 1 : 0)
if (args[0] !== 'acp') process.exit(2)

log({ spawn: { pid: process.pid, args, cwd: process.cwd() } })
const flag = name => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const geminiDir = flag('gemini-dir')
const dataDir = join(geminiDir, flag('app-data-dir') ?? 'antigravity-cli')
const recordOf = id => join(dataDir, 'stub-sessions', `${id}.json`)
const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const MODELS = [
  { value: 'gemini-4-neon', name: 'Gemini Neon', levels: ['low', 'medium', 'high', 'xhigh'], level: 'high' },
  { value: 'gemini-4-hydrogen', name: 'Gemini Hydrogen', levels: ['low', 'medium', 'high'], level: 'medium' },
  { value: 'claude-sonnet-5-5', name: 'Claude Sonnet', levels: [], level: null },
]
const optionsOf = session => {
  const model = MODELS.find(row => row.value === session.model)
  return [
    { id: 'model', name: 'Model', type: 'select', currentValue: session.model, options: MODELS.map(({ value, name }) => ({ value, name })) },
    ...(model.levels.length ? [{ id: 'thought_level', name: 'Thinking', type: 'select', currentValue: session.level, options: model.levels.map(value => ({ value, name: value })) }] : []),
    { id: 'mode', name: 'Mode', type: 'select', currentValue: session.mode, options: [] },
  ]
}
const sessions = new Map()
const asked = new Map()
let nextAsk = 1
let nextSession = 1
const ask = (method, params) => new Promise(resolve => { const id = String(nextAsk++); asked.set(id, resolve); send({ id, method, params }) })
// A closed session's worker is gone and says nothing more.
const update = (session, fields) => sessions.get(session.id) === session && send({ method: 'session/update', params: { sessionId: session.id, update: fields } })
const say = (session, text) => { for (const piece of text.match(/[\s\S]{1,6}/gu)) update(session, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: piece }, messageId: `step-${session.step}` }) }
const think = (session, text) => update(session, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text }, messageId: `step-${session.step}` })
const used = (session, tokens, turnUsage) => update(session, { sessionUpdate: 'usage_update', used: tokens, size: 1048576, ...(turnUsage ? { _meta: { antigravity: { turnUsage } } } : {}) })
const usage = { inputTokens: 100, outputTokens: 20, cachedReadTokens: 30, cachedWriteTokens: 0, thoughtTokens: 5, totalTokens: 150 }
let nextCall = 1
const callOf = (name, args, extra) => ({ toolCallId: `call_${process.pid}_${nextCall++}`, name, args, rawInput: args, kind: 'other', title: `Run ${name}`, ...extra })
const begin = (session, call) => update(session, { sessionUpdate: 'tool_call', ...call, status: 'in_progress' })
const end = (session, call, fields) => update(session, { sessionUpdate: 'tool_call_update', ...call, status: 'completed', ...fields })
const approve = async (session, call) => {
  update(session, { sessionUpdate: 'tool_call_update', ...call, status: 'pending' })
  const answer = await ask('session/request_permission', { sessionId: session.id, toolCall: { sessionUpdate: 'tool_call', ...call, status: 'pending' }, options: [{ optionId: 'allow', name: 'Allow', kind: 'allow_once' }, { optionId: 'deny', name: 'Deny', kind: 'reject_once' }] })
  return answer.result?.outcome?.optionId === 'allow'
}
const command = (line, extra = {}) => callOf('run_command', { CommandLine: line, ...extra }, { kind: 'execute', title: line })
const ran = (output, code = 0) => ({ rawOutput: { output: `Command exited with code ${code}.\n\nCommand output:\n${output}\r\n`, exit_code: code } })
// `agent`: the sub-agent whose command it is.
async function run(session, line, extra, agent = null) {
  const call = command(line, extra)
  if (agent) call.toolCallId = `${agent}:${call.toolCallId}`
  begin(session, call)
  if (!await approve(session, call)) { end(session, call, { status: 'failed', content: [{ type: 'content', content: { type: 'text', text: 'User denied' } }] }); return false }
  end(session, call, ran(line))
  return true
}

async function partnerTool(session, name, toolArgs) {
  const server = session.params.mcpServers.find(row => row.name === 'vora_partner')
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries(server.headers.map(row => [row.name, row.value])) }
  const post = (body, extra = {}) => fetch(server.url, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify({ jsonrpc: '2.0', ...body }) })
  const opened = await post({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stub', version: '1' } } })
  const mcp = { 'Mcp-Session-Id': opened.headers.get('mcp-session-id') }
  const { result: { tools } } = await (await post({ id: 2, method: 'tools/list' }, mcp)).json()
  log({ tools: tools.map(tool => tool.name) })
  const call = callOf(`mcp_vora_partner_${name}`, { ...toolArgs, toolSummary: 'caption' })
  begin(session, call)
  if (!await approve(session, call)) return end(session, call, { status: 'failed' })
  const { result } = await (await post({ id: 3, method: 'tools/call', params: { name, arguments: toolArgs } }, mcp)).json()
  end(session, call, { status: result.isError ? 'failed' : 'completed', content: result.content.map(content => ({ type: 'content', content })) })
}

// What one turn does; `words` is all its text. A turn that waits is let go by a stop or by a prompt that joins it.
async function work(session, words, turn) {
  const mark = /\[([a-z-]+)\]/.exec(words)?.[1]
  switch (mark) {
    case 'full': {
      think(session, '先想一想。')
      say(session, '我来看看。')
      await run(session, 'ls -la')
      const write = callOf('write_file', { Path: join(session.params.cwd, 'a.txt'), Content: 'x' }, { kind: 'edit' })
      begin(session, write)
      end(session, write, { content: [{ type: 'diff', path: join(session.params.cwd, 'a.txt'), newText: 'x' }] })
      const question = callOf('ask_question', { questions: [] })
      begin(session, question)
      const answer = await ask('elicitation/create', { sessionId: session.id, toolCallId: question.toolCallId, mode: 'form', message: 'The agent has 2 questions.', requestedSchema: { type: 'object', properties: {
        q1: { type: 'string', title: '用哪种颜色？', oneOf: [{ const: '1', title: '红' }, { const: '2', title: '蓝' }] }, q1_other: { type: 'string', title: 'Other' },
        q2: { type: 'array', title: '哪些水果？', items: { anyOf: [{ const: '1', title: '苹果' }, { const: '2', title: '梨' }] } }, q2_other: { type: 'string', title: 'Other' } } } })
      end(session, question, { rawOutput: 'ok' })
      say(session, `\n\n做完了：${JSON.stringify(answer.result)}`)
      return
    }
    // Commands in the words, one JSON object of arguments a line; `agent` is the conversation of a sub-agent.
    case 'commands': {
      for (const line of words.split('\n').filter(row => row.startsWith('{'))) {
        const { agent, CommandLine, ...extra } = JSON.parse(line)
        await run(session, CommandLine, extra, agent)
      }
      say(session, '跑完了。')
      return
    }
    case 'run': { say(session, await run(session, 'rm x') ? '跑了。' : '没跑。'); return }
    case 'silent-deny': { await run(session, 'rm x'); return }
    case 'read': {
      const path = /\[read\] (\S+)/.exec(words)[1]
      const call = callOf('read_file', { Path: path }, { kind: 'read', locations: [{ path }] })
      begin(session, call)
      const allowed = await approve(session, call)
      end(session, call, allowed ? { rawOutput: '内容' } : { status: 'failed' })
      say(session, allowed ? '读到了。' : '没读到。')
      return
    }
    case 'wait': {
      say(session, '开始。')
      const call = command('sleep 60')
      begin(session, call)
      const joined = await turn.waiting
      end(session, call, joined ? ran('slept') : { status: 'failed' })
      if (joined) { session.step++; say(session, `补充收到：${/\[note\][^\n]*/.exec(joined)?.[0] ?? ''}`) }
      return
    }
    case 'deaf': { say(session, '不停。'); await sleep(2500); say(session, '迟到的话'); return }
    case 'daemon': {
      const call = command('dev-server', { IsDaemon: true })
      begin(session, call)
      say(session, '已启动。')
      setTimeout(() => {
        end(session, call, ran('crashed', 3))
        setTimeout(() => { session.step++; say(session, '\n\n后台任务已退出。'); used(session, 300) }, 60)
      }, 250)
      return
    }
    case 'image': {
      const path = join(dataDir, 'brain', session.id, 'red.png')
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
      say(session, `画好了：[red.png](${pathToFileURL(path)})，不是 [别处](file:///etc/x.png)`)
      return
    }
    // The prompt returns once they are done. Which call sent one off, and what it reports, are only in the messages kept on disk.
    case 'sub-agents': {
      const message = (to, from, content, tool, at) => {
        const dir = join(dataDir, 'brain', to, '.system_generated', 'messages')
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, `${randomUUID()}.json`), JSON.stringify({ recipient: to, sender: from, timestamp: new Date(at ?? Date.now()).toISOString(), content, sourceMetadata: { tool: { conversationId: from, toolCall: tool } } }))
        writeFileSync(join(dir, 'read.json'), '{}')
      }
      const delegate = (Role, Prompt, sender = null) => {
        const id = randomUUID()
        const plain = callOf('invoke_subagent', { ...(Role ? { Role } : {}), Prompt, TypeName: 'self' })
        const call = sender ? { ...plain, toolCallId: `${sender}:${plain.toolCallId}` } : plain
        begin(session, call)
        message(id, sender ?? session.id, Prompt, { id: plain.toolCallId, name: 'invoke_subagent' })
        end(session, call)
        return id
      }
      const work = (id, line) => run(session, line, {}, id)
      const slow = words.includes('慢慢')
      const first = delegate('查日期', '运行 date')
      const second = delegate('数文件', '数一数')
      say(session, '派出去了。')
      // The later one works first: only its messages tell whose call it is.
      await work(second, slow ? 'sleep 60' : 'ls')
      if (turn.cancelled) return
      const inner = delegate('复核', '再数一次', second)
      await work(inner, 'ls -a')
      message(second, inner, '没错', { id: 'x', name: 'send_message' })
      message(session.id, second, '三个', { id: 'x', name: 'send_message' })
      session.step++
      say(session, '一个好了。')
      await work(first, 'date')
      message(session.id, first, '今天', { id: 'x', name: 'send_message' })
      message(session.id, first, '补充：周六', { id: 'x', name: 'send_message' }, Date.now() + 5)
      session.step++
      say(session, '都好了。')
      return
    }
    case 'tool': { await partnerTool(session, 'memory_write', { type: 'user', name: 'hx-tea', title: 'hx-爱喝茶', description: '口味', body: '用户爱喝乌龙茶。' }); say(session, '记住了。'); return }
    case 'plan': {
      const path = join(dataDir, 'brain', session.id, 'implementation_plan.md')
      const Content = `# 加英文问候\n\n加一个函数。\n\n1. 改 greet.js（${words.split('\n').at(-1)}）\n`
      const call = callOf('write_file', { Path: path, Content, ArtifactMetadata: { RequestFeedback: true, UserFacing: true, Summary: '计划' } }, { kind: 'edit' })
      begin(session, call)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, Content)
      end(session, call)
      say(session, '计划写好了。')
      return
    }
    // agy says nothing of a refused request. It reads what was said meanwhile and calls a tool of the partner's.
    case 'limited': {
      if (words.includes('[wait]')) await turn.waiting
      session.step++
      await partnerTool(session, 'memory_list', {})
      session.step++
      await partnerTool(session, 'memory_list', {})
      say(session, '好了。')
      return
    }
    case 'exit': process.exit(3)
    // eslint-disable-next-line no-fallthrough -- process.exit does not return
    case 'quota': throw { code: -32603, message: 'RESOURCE_EXHAUSTED (code 429): You have exhausted your quota on this model.' }
    case 'auth': throw { code: -32000, message: 'Authentication required' }
    case 'overflow': throw { code: -32603, message: 'The input token count (2000000) exceeds the maximum number of tokens allowed' }
    default: say(session, `收到：${words.split('\n').at(-1)}`)
  }
}

async function prompt(session, params) {
  const words = params.prompt.filter(block => block.type === 'text').map(block => block.text).join('\n')
  if (words === '/compact') { await sleep(30); used(session, 10); return { stopReason: 'end_turn', usage } }
  if (session.turn) {
    // A prompt joins the running one: that one returns at once and this one carries the turn on.
    const { turn } = session
    turn.answer({ stopReason: 'end_turn', usage })
    return new Promise(resolve => { turn.answer = resolve; setTimeout(() => turn.release(words), 15) })
  }
  const turn = {}
  turn.waiting = new Promise(resolve => { turn.release = resolve })
  session.turn = turn
  session.step++
  const answer = new Promise(resolve => { turn.answer = resolve })
  try {
    work(session, words, turn).then(() => {
      if (session.turn !== turn) return
      session.turn = null
      used(session, 200, usage)
      turn.answer({ stopReason: turn.cancelled ? 'cancelled' : 'end_turn', usage })
    }, error => { session.turn = null; turn.answer({ error }) })
    const result = await answer
    if (result.error) throw result.error
    return result
  } finally {
    if (session.turn === turn && turn.cancelled) session.turn = null
  }
}

function open(id, params) {
  const session = { id, params, model: 'gemini-4-neon', level: 'high', mode: 'default', step: 0, turn: null }
  sessions.set(id, session)
  setTimeout(() => update(session, { sessionUpdate: 'available_commands_update', availableCommands: [{ name: 'compact', description: '' }, { name: 'plan', description: '' }, { name: 'hx-project-skill', description: '项目技能' }] }), 5)
  return { sessionId: id, configOptions: optionsOf(session), modes: { currentModeId: session.mode, availableModes: [] } }
}

const missing = id => { throw { code: -32603, message: `Failed to read session ${id}; retry, or load it with session/load` } }
async function handle(method, params) {
  if (method === 'initialize') return { protocolVersion: 1, agentInfo: { name: 'Antigravity ACP Server', version: AGY_STUB_VERSION }, agentCapabilities: {} }
  if (method === 'session/new') {
    if (signedOut()) throw { code: -32000, message: 'Authentication required' }
    mkdirSync(join(dataDir, 'stub-sessions'), { recursive: true })
    const id = `agy-${process.pid}-${nextSession++}`
    writeFileSync(recordOf(id), '{}')
    return open(id, params)
  }
  if (method === 'session/resume') return existsSync(recordOf(params.sessionId)) ? open(params.sessionId, params) : missing(params.sessionId)
  const session = sessions.get(params.sessionId)
  if (!session) throw { code: -32002, message: `Session not found: ${params.sessionId}` }
  if (method === 'session/close') { sessions.delete(session.id); return {} }
  if (method === 'session/set_mode' && params.modeId === 'auto' && AGY_STUB_NO_AUTO) throw { code: -32602, message: 'auto is not available' }
  if (method === 'session/set_mode') { session.mode = params.modeId; return {} }
  if (method === 'session/set_config_option') {
    if (params.configId === 'model') {
      const model = MODELS.find(row => row.value === params.value)
      if (!model) throw { code: -32602, message: `Unknown model ID: ${params.value}` }
      Object.assign(session, { model: model.value, level: model.level })
    } else session.level = params.value
    return { configOptions: optionsOf(session) }
  }
  if (method === 'session/prompt') return prompt(session, params)
  throw { code: -32601, message: `no ${method}` }
}

createInterface({ input: process.stdin }).on('line', line => {
  const message = JSON.parse(line)
  log({ received: message })
  if (message.method === 'session/cancel') {
    const turn = sessions.get(message.params.sessionId)?.turn
    if (turn) { turn.cancelled = true; turn.release(null) }
  } else if (message.method) handle(message.method, message.params).then(result => send({ id: message.id, result }), error => send({ id: message.id, error: { code: error.code ?? -32603, message: error.message } }))
  else { asked.get(message.id)?.(message); asked.delete(message.id) }
}).on('close', () => { log({ ended: process.pid }); process.exit(0) })
