import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

// A scripted `pi` for the Pi engine checks: its RPC mode, written after the docs and source of 1.10.0 and what that
// release does. It loads Vora's extension as Pi does. What a turn does follows a [mark] in its words. VORA_STUB_LOG gets every
// command, spawn and end.
const { VORA_STUB_LOG, VORA_STUB_VERSION = '1.10.0' } = process.env
const args = process.argv.slice(2)
const log = entry => appendFileSync(VORA_STUB_LOG, `${JSON.stringify(entry)}\n`)
if (args[0] === '--version') { console.log(VORA_STUB_VERSION); process.exit(0) }
if (args[0] === 'update') { log({ update: args }); process.exit(0) }
const option = name => { const at = args.indexOf(name); return at === -1 ? null : args[at + 1] }
log({ spawn: { pid: process.pid, args, cwd: process.cwd(), agentDir: process.env.PI_CODING_AGENT_DIR ?? null, mine: process.env.PI_MINE ?? null } })

const send = message => process.stdout.write(`${JSON.stringify(message)}\n`)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const providers = new Map()
const handlers = {}
const commands = []
let mcp = null
let serial = 0
const asked = new Map()
const ui = { confirm: (title, message) => new Promise(resolve => { const id = `ui-${++serial}`; asked.set(id, resolve); send({ type: 'extension_ui_request', id, method: 'confirm', title, message }) }) }
const { default: extension } = createRequire(process.execPath)(args.findLast((_, index) => args[index - 1] === '-e'))
if (!process.env.VORA_STUB_BARE) extension({
  registerProvider: (id, config) => providers.set(id, config),
  registerMcpServer: (name, config) => { mcp = { name, ...config } },
  registerCommand: name => commands.push({ name, source: 'extension' }),
  on: (event, handler) => { handlers[event] = handler },
})
log({ loaded: { providers: Object.fromEntries(providers), mcp, setupLeft: Object.keys(process.env).filter(key => key.startsWith('VORA_PI')) } })

const level = (id, map = {}) => ({ id, name: id === 'deepseek-v4-pro' ? 'DeepSeek V4 Pro' : 'DeepSeek Flash', provider: 'deepseek', reasoning: true, thinkingLevelMap: map })
const known = { deepseek: [level('deepseek-flash', { minimal: null, medium: null, max: 'max' }), level('deepseek-v4-pro', { minimal: null, low: null, medium: null, max: 'max' })] }
const models = () => [...providers].flatMap(([id, { models: own }]) => own ? own.map(model => ({ ...model, provider: id })) : known[id] ?? [])

const directory = option('--session-dir')
const sessionId = option('--session-id') ?? 'ephemeral'
const sessionFile = directory && join(directory, `${sessionId}.json`)
let messages = sessionFile && existsSync(sessionFile) ? JSON.parse(readFileSync(sessionFile, 'utf8')) : []
const keep = () => { if (!sessionFile) return; mkdirSync(directory, { recursive: true }); writeFileSync(sessionFile, JSON.stringify(messages)) }
let state = { model: null, level: 'medium' }
let queue = []
let run = null
const usage = { input: 100, output: 20, cacheRead: 30, cacheWrite: 0, totalTokens: 150 }

async function reply(text, { stopReason = 'stop', errorMessage, thinking } = {}) {
  send({ type: 'message_start', message: { role: 'assistant', content: [] } })
  const update = event => send({ type: 'message_update', assistantMessageEvent: event })
  if (thinking) { update({ type: 'thinking_start', contentIndex: 0 }); update({ type: 'thinking_delta', contentIndex: 0, delta: thinking }); update({ type: 'thinking_end', contentIndex: 0, content: thinking }) }
  const index = thinking ? 1 : 0
  if (text) {
    for (const piece of text.slice(0, -1).match(/[\s\S]{1,6}/gu) ?? []) update({ type: 'text_delta', contentIndex: index, delta: piece })
    // The last piece comes with the end only.
    update({ type: 'text_end', contentIndex: index, content: text })
  }
  send({ type: 'message_end', message: { role: 'assistant', content: text ? [{ type: 'text', text }] : [], stopReason, errorMessage, usage } })
  messages.push({ role: 'assistant', text })
  keep()
}
async function call(name, input, result = 'ok', images = []) {
  const id = `call_${process.pid}_${++serial}`
  send({ type: 'tool_execution_start', toolCallId: id, toolName: name, args: input })
  const verdict = await handlers.tool_call({ toolCallId: id, toolName: name, input }, { ui })
  const content = verdict?.block ? [{ type: 'text', text: verdict.reason }] : [{ type: 'text', text: typeof result === 'function' ? await result() : result }, ...images]
  send({ type: 'tool_execution_end', toolCallId: id, toolName: name, result: { content }, isError: Boolean(verdict?.block) })
  return !verdict?.block
}
async function partnerTool(name, toolArgs) {
  const post = (body, extra = {}) => fetch(mcp.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...mcp.headers, ...extra }, body: JSON.stringify({ jsonrpc: '2.0', ...body }) })
  const opened = await post({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stub', version: '1' } } })
  const { result } = await (await post({ id: 2, method: 'tools/call', params: { name, arguments: toolArgs } }, { 'Mcp-Session-Id': opened.headers.get('mcp-session-id') })).json()
  return result.content[0].text
}
const asks = message => { send({ type: 'message_start', message: { role: 'user', content: message } }); messages.push({ role: 'user', text: message }) }

async function turn(message) {
  const mine = run = { aborted: false }
  const options = { sections: {} }
  await handlers.before_agent_start({ systemPromptOptions: options })
  log({ turn: { message, system: options.forceSystemPrompt ?? null, partner: options.sections.partner ?? null, model: state.model, level: state.level } })
  asks(message)
  const said = message.split('\n\n').at(-1)
  if (message.includes('[tools]')) {
    await reply('看一下', { stopReason: 'toolUse', thinking: '想一想' })
    await call('read', { path: 'a.txt' })
    await call('write', { path: 'new/b.txt', content: 'x' })
    await call('read', { path: '/etc/hosts' })
    await call('bash', { command: 'ls' }, 'a\u2028b')
    await call('mcp__vora_partner__memory_list', {}, () => partnerTool('memory_list', {}))
    await reply('好了')
  } else if (message.includes('[slow]')) {
    send({ type: 'message_start', message: { role: 'assistant', content: [] } })
    send({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: '慢慢' } })
    while (!queue.length && !mine.aborted) await sleep(5)
    if (mine.aborted) send({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: '慢慢' }], stopReason: 'aborted', usage: { ...usage, totalTokens: 0 } } })
    else {
      await reply('慢慢来')
      // [late] settles with the input still waiting, as one that came too late does.
      if (!message.includes('[late]')) { asks(queue.shift()); await reply('收到插话') }
    }
  } else if (message.includes('[limited]')) {
    // Refused for the rate limit once, then reads what was said meanwhile and calls a tool of the partner's.
    await reply('', { stopReason: 'error', errorMessage: '429 rate limit exceeded' })
    send({ type: 'auto_retry_start', attempt: 1, maxAttempts: 3, delayMs: 4000, errorMessage: '429 rate limit exceeded' })
    while (message.includes('[wait]') && !queue.length) await sleep(5)
    for (const words of queue.splice(0)) asks(words)
    await reply('看一下', { stopReason: 'toolUse' })
    send({ type: 'auto_retry_end', success: true, attempt: 1 })
    await call('mcp__vora_partner__memory_list', {}, () => partnerTool('memory_list', {}))
    await reply('好了。')
  } else if (message.includes('[bash]')) { const ran = await call('bash', { command: 'rm x' }); await reply(ran ? '跑了' : '没跑') }
  else if (message.includes('[key]')) await reply('', { stopReason: 'error', errorMessage: '401 Incorrect API key provided' })
  else if (message.includes('[long]')) await reply('写不完', { stopReason: 'length' })
  else if (message.includes('[die]')) process.exit(3)
  else await reply(`收到：${said}`)
  run = null
  send({ type: 'agent_settled', aborted: mine.aborted })
}

const answers = {
  get_state: () => ({ sessionId, sessionFile, messageCount: messages.length, thinkingLevel: state.level }),
  get_commands: () => ({ commands }),
  get_available_models: () => ({ models: models() }),
  set_model({ provider, modelId }) {
    if (!models().some(model => model.provider === provider && model.id === modelId)) throw new Error(`Model not found: ${provider}/${modelId}`)
    state.model = `${provider}/${modelId}`
  },
  set_thinking_level({ level: next }) { state.level = next },
  steer({ message }) { queue.push(message) },
  clear_queue() { const cleared = queue; queue = []; return { steering: cleared } },
  abort() { if (run) run.aborted = true; for (const resolve of asked.values()) resolve(false); asked.clear() },
  prompt({ message }) { void turn(message); return { disposition: 'started' } },
  compact() { if (messages.length < 6) throw new Error('Nothing to compact (session too small)'); messages = messages.slice(-2); keep(); return { summary: 'x' } },
}
let rest = ''
process.stdin.setEncoding('utf8').on('data', chunk => {
  const lines = (rest + chunk).split('\n')
  rest = lines.pop()
  for (const line of lines.filter(Boolean)) {
    const command = JSON.parse(line)
    log({ received: command })
    if (command.type === 'extension_ui_response') { asked.get(command.id)?.(command.confirmed === true); asked.delete(command.id); continue }
    try { send({ type: 'response', id: command.id, command: command.type, success: true, data: answers[command.type](command) }) } catch (error) { send({ type: 'response', id: command.id, command: command.type, success: false, error: error.message }) }
  }
}).on('end', () => { log({ ended: process.pid }); process.exit(0) })
