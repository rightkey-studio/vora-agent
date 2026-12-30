import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Quick replies and a question on the DSH the app ships. The other partner checks run on the older Web runtime (runtime/), and the two
// lines assemble a session differently. A stub model answers; the runtime is the one packaging builds:
//   node scripts/check-shipped-engine.mjs [runtime directory]
// Without a directory it takes this checkout's own build, and is skipped where nothing was packaged.
const target = { 'darwin-arm64': 'mac-arm64', 'win32-x64': 'win-x64' }[`${process.platform}-${process.arch}`]
const runtime = resolve(process.argv[2] ?? join(import.meta.dirname, `../.build/independent/${target}/runtime`))
if (!process.argv[2] && !fs.existsSync(join(runtime, 'boot.mjs'))) {
  console.log('shipped engine: skipped, no packaged runtime here (npm run dev:mac builds one)')
  process.exit(0)
}

const home = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'vora-shipped-engine-')))
const PROVIDER = 'hx-stub'
fs.writeFileSync(join(home, 'settings.yaml'), `agent-default-model:\n  provider: ${PROVIDER}\n  model: main\n`)
for (const key of ['DSH_HOME', 'VORA_DATA_HOME']) delete process.env[key]

const boot = pathToFileURL(join(runtime, 'boot.mjs'))
const { start } = await import(boot)
const { ctx } = await start({ home })
const { LlmAdapter } = await import(pathToFileURL(createRequire(boot).resolve('@deepseek-ai/dsh-llm')))
const { createPartnersHost } = await import('../packages/runtime-adapter/partners-host.mjs')

const flat = message => (message.content ?? []).map(block => block.text ?? '').join('')
const requests = []
const said = text => [{ type: 'block-start', index: 0, blockType: 'text' }, { type: 'text-delta', index: 0, text }, { type: 'block-end', index: 0, block: { type: 'text', text } }, { type: 'finish', reason: { kind: 'stop' } }]
const called = (name, args = '{}') => [{ type: 'block-start', index: 0, blockType: 'tool-call' }, { type: 'tool-call-delta', index: 0, id: 'call-1', name, argumentsDelta: args }, { type: 'block-end', index: 0, block: { type: 'tool-call', id: 'call-1', name, arguments: args } }, { type: 'finish', reason: { kind: 'tool-calls' } }]
const asks = [{ id: 'layout', question: 'hx-哪种布局？', options: [{ label: 'hx-左右 (Recommended)', description: '两栏', preview: '┌──┬──┐\n└──┴──┘' }, { label: 'hx-上下' }] }, { id: 'name', question: 'hx-叫什么？' }]
// What each model says next, in order.
const script = { quick: [said('hx-你好'), called('start_work'), said('hx-好，我来做')], main: [called('ask_user_question', JSON.stringify({ questions: asks })), said('hx-做完了')] }
class Stub extends LlmAdapter {
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model, context: { contextWindow: 200_000 } }) }
  listModels(provider) { return Promise.resolve(['main', 'quick'].map(id => ({ provider, id, name: id }))) }
  async *stream({ model, system, messages, tools = [] }) {
    const own = [system, ...messages.filter(message => message.role === 'system').map(flat)].filter(Boolean).join('\n')
    // Other requests of the Host, such as a session title, name no partner.
    const partner = own.includes('hx-伙伴')
    if (partner) requests.push({ model, system: own, tools: tools.map(tool => tool.name).sort(), ask: tools.find(tool => tool.name === 'ask_user_question'), messages })
    yield* (partner && script[model]?.shift()) || said('hx-没有安排')
  }
}
await ctx.plugin({ inject: ['llm'], apply(scope) { scope.llm.registerAdapter([PROVIDER], new Stub()) } })

const partners = createPartnersHost({ ctx, root: join(home, 'partners'), codex: { searchPath: false, appLocations: [] }, antigravity: { env: { PATH: '' }, locations: [], appLocations: [] }, opencode: { env: { PATH: '' }, locations: [] }, pi: { env: { PATH: '' }, locations: [] } })
const { registry, conductor } = partners
const route = model => ({ engine: 'dsh', provider: PROVIDER, model })
const partner = registry.create({ name: 'hx-伙伴', capabilities: { models: [{ ...route('main'), preset: 'standard' }], quick: { enabled: true, route: route('quick') } } })
const rows = () => registry.messages(registry.get(partner.id).canonicalSessionId)
const until = async (test, label) => {
  for (const deadline = Date.now() + 20_000; Date.now() < deadline; await new Promise(done => setTimeout(done, 20))) if (test()) return
  assert.fail(`timed out waiting for ${label}: ${JSON.stringify(rows().map(row => [row.role, row.content.kind ?? row.content.text]))}`)
}
const settled = () => !conductor.replying(partner.id) && !conductor.work(partner.id).length

await conductor.converse(partner.id, { text: 'hx-在吗', clientId: 'one' })
await until(() => rows().some(row => row.role === 'assistant') && settled(), 'a reply')
await conductor.converse(partner.id, { text: 'hx-查一下日志', clientId: 'two' })
await until(() => conductor.pendingInteractions(partner.id).length, 'the question')
const [question] = conductor.pendingInteractions(partner.id)
conductor.respond(partner.id, question.id, { answers: [{ id: 'layout', selected: ['hx-左右 (Recommended)'] }, { id: 'name', selected: [] }] })
await until(() => rows().some(row => row.content.kind === 'work-end') && settled(), 'the task')

assert.deepEqual(rows().filter(row => ['quick-unavailable', 'relay'].includes(row.content.kind)), [], 'the quick model answered every message itself')
assert.deepEqual(rows().filter(row => row.role === 'assistant').map(row => [row.model, row.content.text]), [['quick', 'hx-你好'], ['quick', 'hx-好，我来做'], ['main', 'hx-做完了']])
const quick = requests.filter(request => request.model === 'quick')
assert.equal(quick.length, 3)
for (const { tools, system } of quick) {
  assert.deepEqual(tools.filter(name => !/^(?:start_work|add_to_work|stop_work|memory_|history_|conversation_read$|self_profile$)/.test(name)), [], 'a session that only talks has the partner\'s tools alone')
  assert(tools.includes('start_work'))
  // Vora's own rules name the engine once, to say that the partner does not go by it.
  assert.doesNotMatch(system.replace('不自称 DeepSeek Harness', ''), /DeepSeek Harness|`?present`? to publish/i, 'and reads nothing about the tools it lacks')
}
const main = requests.find(request => request.model === 'main')
// An option may bring an example. What was skipped reaches the model as nothing chosen, and the tool says what that means.
assert.equal(main.ask.parameters.properties.questions.items.properties.options.items.properties.preview.type, 'string')
assert.equal(main.tools.filter(name => name === 'ask_user_question').length, 1)
assert.match(main.ask.description, /empty selected and no custom means the user skipped that question/)
assert.deepEqual(question.questions.map(({ options }) => options), [asks[0].options, []])
const answer = requests.findLast(request => request.model === 'main').messages.findLast(message => message.role === 'tool')
assert.deepEqual(JSON.parse(flat(answer)), { answers: [{ id: 'layout', selected: ['hx-左右 (Recommended)'] }, { id: 'name', selected: [] }] })
const shell = process.platform === 'win32' ? 'pwsh' : 'bash'
assert(main.tools.includes(shell), `the primary model keeps its work mode: ${main.tools.join(', ')}`)
assert.deepEqual(main.tools.filter(name => /schedule/.test(name)), ['scheduled_task_change', 'scheduled_task_create', 'scheduled_task_list', 'scheduled_task_result'], 'Vora keeps the scheduled tasks, not the engine')
assert.doesNotMatch(main.system, /schedule_create/, 'nor is the partner told of the engine\'s own')

// What the model read for a message, from what was kept as it went and from the session's own log.
const asked = rows().filter(row => row.role === 'user')
const contexts = await Promise.all(asked.map(row => conductor.contexts.read(partner.id, row.id)))
for (const [index, context] of contexts.entries()) {
  assert.deepEqual([context.recorded, context.complete], [true, true])
  const input = context.rows.filter(row => row.section === 'now' && row.kind === 'input')
  assert.deepEqual(input.map(row => [row.source, row.text]), [['vora', asked[index].content.text]])
  for (const kind of ['identity', 'memory-rules', 'quick-rules']) assert(context.rows.some(row => row.kind === kind && row.source === 'vora'), `${kind} is shown as Vora's`)
  assert(context.rows.some(row => row.kind === 'tool' && row.name === 'start_work'))
  assert(context.rows.some(row => row.section === 'after'), 'what the turn added is told apart')
}
assert(contexts.at(-1).rows.some(row => row.section === 'before' && row.kind === 'input' && row.text === asked[0].content.text), 'the history is there')
console.log('shipped engine: quick replies and a question passed')
await partners.close?.()
fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 })
process.exit(0)
