import assert from 'node:assert/strict'
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { createStdioTransport } from '../packages/partners/core/engine/stdio-transport.js'

// The Codex engine behind the partner conductor, against the scripted
// app-server (scripts/codex-app-server-stub.mjs); the real Codex is never
// started. One turn of every kind of work becomes the same timeline rows the
// DSH engine writes; the partner's identity reaches thread/start; its own
// skills and the shared ones it switched off reach the thread config, a
// `/name` loads a skill and changed skills reload the thread; a stop, a
// failed turn and an exited process leave the main task and its Codex thread
// in place; turns a failed turn/start or turn/interrupt left running never
// reach a later turn and are stopped; the capabilities say what Codex does;
// the auxiliary model answers once in a thread of its own and stops there.
const isolation = createCheckEnvironment('check-partner-codex-engine')
const stub = resolve(import.meta.dirname, 'codex-app-server-stub.mjs')
const log = join(isolation.root, 'stub.log')
writeFileSync(log, '')
const program = join(isolation.root, 'codex')
writeFileSync(program, `#!/bin/sh\nexec "${process.execPath}" "${stub}" "$@"\n`)
chmodSync(program, 0o755)
const entries = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
const received = () => entries().filter(entry => entry.received).map(entry => entry.received)
const requests = method => received().filter(message => message.method === method)
const replies = () => received().filter(message => !('method' in message) && String(message.id).startsWith('srv-'))
const spawned = () => entries().filter(entry => entry.spawn).map(entry => entry.spawn)
const alive = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' } }
const until = async (condition, what, timeoutMs = 5000) => {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise(resolveWait => setTimeout(resolveWait, 10))
  }
}

let conductor = null
let engine = null
let registry = null
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { assertEngine } = await import('../packages/partners/core/engine/interface.js')
  const { withSkill } = await import('../packages/partners/core/engine/capabilities.js')
  const { CodexEngine, CODEX_CHAT_CONFIG, CODEX_ENGINE_ID, CODEX_ISOLATED_THREAD_CONFIG, CODEX_THREAD_POLICIES, instructionsItem } = await import('../packages/partners/core/codex/engine.js')
  const { IMAGE_SHRINK_BYTES } = await import('../packages/partners/core/engine/turn-input.js')
  const { eventRows } = await import('../packages/partners/session-events.js')
  const { buildTimeline } = await import('../packages/partners/ui/timeline.js')

  const forget = join(isolation.root, 'forget')
  const held = join(isolation.root, 'held')
  // Short turn and control limits, so a turn/start or turn/interrupt Codex never answers fails within the check.
  // The host's shrink (partner-runtime: DSH's attachment store) is recorded and answers with a small picture.
  const shrunk = []
  const shrinkImage = async image => { shrunk.push(image.mediaType); return { mediaType: 'image/webp', data: Buffer.from('hx-shrunk').toString('base64') } }
  engine = new CodexEngine({ binaryPath: program, env: { ...process.env, CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: log, CODEX_STUB_FORGET: forget, CODEX_STUB_HELD: held, CODEX_STUB_LATE_MS: '1200' }, timeouts: { turn: 800, control: 800 }, shrinkImage })
  assertEngine(engine)
  // AC4: what Codex does, declared.
  assert.deepEqual(engine.capabilities, { steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: true })
  assert.equal(spawned().length, 0, 'constructing the engine starts no process')

  registry = new PartnerRegistry(join(isolation.dataHome, 'assistant'))
  const route = { engine: CODEX_ENGINE_ID, provider: 'codex', model: 'gpt-5.5-codex', reasoningEffort: 'high' }
  const partner = registry.create({ name: 'hx-test-码', soul: 'hx-SOUL：你是测试伙伴码，说话简短。\n', capabilities: { models: [route] } })
  registry.user.update({ about: 'hx-USER：用户叫小徐，在上海。' })
  registry.memory(partner.id).write({ type: 'user', name: 'hx-tea', title: 'hx-记忆：爱喝乌龙茶', description: '用户的口味', body: '用户爱喝乌龙茶。' })
  conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: CODEX_ENGINE_ID },
    rules: () => ({ partnerPersona: 'hx-人设规则', partnerMemory: 'hx-记忆规则', mainRules: '' }),
    report: () => {},
  })
  const events = []
  conductor.subscribe(partner.id, event => events.push(event))
  const turnEnds = () => events.filter(event => event.type === 'turn-end')
  const sessionId = partner.canonicalSessionId
  const rows = () => registry.messages(sessionId)
  const send = async (text, extra = {}) => {
    const ended = turnEnds().length
    await conductor.send(partner.id, { text, timeZone: 'Asia/Shanghai', ...extra })
    return () => turnEnds().length > ended
  }
  const turnOf = async text => {
    const ended = await send(text)
    await until(ended, `the turn of ${text}`)
    await until(() => !conductor.activity(partner.id).running, 'idle')
    return turnEnds().at(-1)
  }

  // AC2: the partner's identity is the thread's developer instructions; the
  // thread runs in the partner's workspace under Cindy's approval policy.
  const plain = await turnOf('你好')
  assert.equal(plain.outcome, 'completed')
  const [threadStart] = requests('thread/start')
  const instructions = threadStart.params.developerInstructions
  for (const part of ['hx-人设规则', 'hx-SOUL：你是测试伙伴码', 'hx-记忆规则', 'hx-USER：用户叫小徐', 'hx-记忆：爱喝乌龙茶']) assert.ok(instructions.includes(part), `developerInstructions has ${part}`)
  assert.ok(instructions.indexOf('hx-SOUL') < instructions.indexOf('hx-USER'), 'persona before memory')
  assert.deepEqual({ cwd: threadStart.params.cwd, approvalPolicy: threadStart.params.approvalPolicy, approvalsReviewer: threadStart.params.approvalsReviewer, sandbox: threadStart.params.sandbox, model: threadStart.params.model },
    { cwd: registry.home(partner.id).workspace, ...CODEX_THREAD_POLICIES.ask, model: 'gpt-5.5-codex' })
  const threadId = registry.session(sessionId).engineSessionId
  assert.ok(threadId.startsWith('thread-'), 'the Codex thread is the session handle')
  assert.equal(registry.session(sessionId).engine, CODEX_ENGINE_ID)
  const [firstTurn] = requests('turn/start')
  assert.equal(firstTurn.params.threadId, threadId)
  assert.deepEqual([firstTurn.params.model, firstTurn.params.effort], ['gpt-5.5-codex', 'high'])
  assert.match(firstTurn.params.input[0].text, /^<current-time time-zone="Asia\/Shanghai">.+<\/current-time>$/, 'the turn carries the clock in the input zone')
  assert.deepEqual(firstTurn.params.input.slice(1), [{ type: 'text', text: '你好', text_elements: [] }])
  assert.equal(requests('thread/inject_items').length, 0, 'a new thread already has the current instructions')
  assert.deepEqual(Object.keys(threadStart.params.config).filter(key => !key.startsWith('mcp_servers.vora_partner.')), ['features.image_generation', 'tools.update_plan'], 'a partner that changes no skill leaves Codex its own skill config; its tools are mounted')
  assert.equal(threadStart.params.config['features.image_generation'], true, 'a partner draws even where the user turned image generation off')
  assert.deepEqual(threadStart.params.config['tools.update_plan'], { enabled: true }, 'a partner may keep a list of steps')
  assert.deepEqual([requests('skills/list').length, requests('config/read').length], [0, 0])
  const plainReply = rows().at(-1)
  assert.deepEqual([plainReply.role, plainReply.content, plainReply.engine, plainReply.model], ['assistant', { text: '收到：你好', usage: { inputTokens: 10, cacheReadTokens: 0, outputTokens: 2 } }, 'codex', 'gpt-5.5-codex'])

  // AC1: one turn with thinking, commentary, an approved command, a question,
  // tools, a plan, usage and a retried error. The approval and the question go
  // through the partner interface and their answers back to Codex.
  const before = rows().length
  const fullEnded = await send('[full] 做点事')
  await until(() => conductor.pendingInteractions(partner.id).length === 1, 'the approval')
  const [approval] = conductor.pendingInteractions(partner.id)
  assert.deepEqual({ kind: approval.kind, toolName: approval.toolName, toolUseId: approval.toolUseId }, { kind: 'approval', toolName: 'exec', toolUseId: 'cmd-1' })
  assert.ok(approval.reason.includes('需要读取目录') && approval.reason.includes('ls -la'), 'the approval says what runs and why')
  conductor.respond(partner.id, approval.id, { decision: 'allow' })
  await until(() => conductor.pendingInteractions(partner.id).length === 1 && conductor.pendingInteractions(partner.id)[0].kind === 'question', 'the question')
  const [question] = conductor.pendingInteractions(partner.id)
  assert.deepEqual(question.questions, [{ id: 'q-color', question: '用哪种颜色？', header: '颜色', options: [{ label: '红', description: '暖色' }, { label: '蓝' }], multiSelect: false }])
  conductor.respond(partner.id, question.id, { answers: [{ id: 'q-color', selected: ['蓝'], custom: '深一点' }] })
  await until(fullEnded, 'the full turn')
  assert.equal(turnEnds().at(-1).outcome, 'completed', 'a retried error does not end the turn')
  assert.deepEqual(replies().map(reply => reply.result), [{ decision: 'accept' }, { answers: { 'q-color': { answers: ['蓝', '深一点'] } } }])
  const full = rows().slice(before)
  assert.deepEqual(full.map(row => row.role), ['user', 'thinking', 'assistant', 'tool_use', 'approval', 'tool_result', 'ask_user', 'tool_use', 'tool_result', 'tool_use', 'tool_result', 'tool_use', 'tool_result', 'assistant'])
  const byRole = role => full.filter(row => row.role === role)
  assert.deepEqual(byRole('thinking')[0].content, { text: '先看看\n\n再动手' }, 'the reasoning summary, not the raw content')
  assert.deepEqual(byRole('assistant')[0].content, { text: '我先列一下目录。' }, 'commentary before the approval reads before it')
  assert.deepEqual(byRole('approval')[0].content, { toolName: 'exec', reason: approval.reason, outcome: 'allowed' })
  assert.equal(byRole('approval')[0].toolUseId, 'cmd-1')
  assert.deepEqual(byRole('ask_user')[0].content, { questions: question.questions, outcome: 'answered', answer: { answers: [{ id: 'q-color', selected: ['蓝'], custom: '深一点' }] } })
  assert.deepEqual(byRole('tool_use').map(row => [row.toolUseId, row.content.name]), [['cmd-1', 'exec'], ['mcp-1', 'mcp:docs:search'], ['fc-1', 'file_change'], [byRole('tool_use')[3].toolUseId, 'update_plan']])
  assert.deepEqual(byRole('tool_use')[0].content.arguments, { command: 'ls -la', cwd: '/stub' })
  assert.deepEqual(byRole('tool_result').map(row => row.content), [
    { text: 'README.md\n', isError: false },
    { text: '找到 1 条', isError: false },
    { text: 'add /stub/notes.md', isError: false },
    { text: '[completed] 列目录\n[inProgress] 回答', isError: false },
  ], 'command output without terminal colours; MCP text; changed files; plan steps')
  assert.deepEqual(byRole('tool_result').map(row => row.toolUseId), byRole('tool_use').map(row => row.toolUseId), 'each result pairs with its call')
  assert.deepEqual(byRole('assistant')[1].content, { text: '选了["蓝","深一点"]，见 `/stub/README.md`', usage: { inputTokens: 250, cacheReadTokens: 70, outputTokens: 70 } }, 'file citations as inline code; the turn usage on its last reply')
  assert.ok(full.slice(1).every(row => row.engine === 'codex'))
  const deltas = events.filter(event => event.type === 'delta')
  assert.deepEqual(deltas.filter(event => event.block === 'reasoning').map(event => event.text), ['先看看', '\n\n', '再动手'])
  assert.ok(deltas.filter(event => event.block === 'text').map(event => event.text).join('').includes('我先列一下目录。'))

  // The same row types as the DSH engine: every Codex row's content uses the
  // fields DSH's translation writes for that role.
  const dshContext = { model: 'm' }
  const dshRows = [
    ...eventRows({ type: 'assistant/message', seq: 1, data: { message: { id: 'a', content: [{ type: 'reasoning', text: 'r' }, { type: 'text', text: 't' }, { type: 'tool-call', id: 'c', name: 'n', arguments: {} }] }, usage: { inputTokens: 1, cacheReadTokens: 0, outputTokens: 1 }, interrupted: true } }, 'dsh', dshContext),
    ...eventRows({ type: 'tool/result', seq: 2, data: { message: { id: 'r', toolCallId: 'c', isError: false, content: [{ type: 'text', text: 'ok' }] } } }, 'dsh', dshContext),
  ]
  const dshFields = Object.fromEntries(dshRows.map(row => [row.role, new Set(Object.keys(row.content))]))
  const dshUsage = new Set(Object.keys(dshRows.find(row => row.role === 'assistant').content.usage))
  for (const row of full.filter(row => dshFields[row.role])) {
    for (const key of Object.keys(row.content)) assert.ok(dshFields[row.role].has(key), `${row.role}.${key} is a field DSH rows have`)
    if (row.content.usage) for (const key of Object.keys(row.content.usage)) assert.ok(dshUsage.has(key), `usage.${key} is a DSH usage field`)
  }
  // The chat folds the turn's work the way it folds DSH work.
  const items = buildTimeline(full)
  assert.deepEqual(items.map(item => item.kind), ['user', 'work', 'assistant', 'work', 'question', 'work', 'assistant'])
  assert.deepEqual(items[3].steps.map(step => [step.kind, step.use.content.name, Boolean(step.result)]), [['tool', 'exec', true]])
  const granted = full.find(row => row.role === 'approval')
  assert.equal(granted.content.outcome, 'allowed')
  assert.ok(items[3].seqs.includes(granted.seq), 'the approval joins the command it was asked for')
  assert.deepEqual(items[3].decisions, [], 'granted, it leaves no line of its own')
  assert.deepEqual(items[5].steps.map(step => [step.use.content.name, Boolean(step.result)]), [['mcp:docs:search', true], ['file_change', true], ['update_plan', true]])

  // A question the model does not wait for is asked like any other, never told as words. The answer reaches it as the
  // message Codex's own app writes, with the label as Codex wrote it and a skipped question named as such.
  const alongAnswers = asked => [
    { questionItemId: JSON.stringify(['request_user_input_async', `ask-${asked}`, 0]), question: '用哪种颜色？', answer: '红（推荐）' },
    { questionItemId: JSON.stringify(['request_user_input_async', `ask-${asked}`, 1]), question: '写给谁？', answer: '（用户跳过了这个问题，没有给出答案。这不代表同意，不要再问同一个问题。）' },
  ]
  const alongItem = asked => ({ type: 'text', text: `<send_user_message_question_reply>\n${JSON.stringify(alongAnswers(asked))}\n</send_user_message_question_reply>`, text_elements: [] })
  const askedAlong = async () => {
    await until(() => conductor.pendingInteractions(partner.id).length === 1, 'the question asked along')
    const [asked] = conductor.pendingInteractions(partner.id)
    assert.deepEqual(asked.questions, [{ id: 'question-1', question: '用哪种颜色？', options: [{ label: '红（推荐）' }, { label: '蓝' }], multiSelect: false }, { id: 'question-2', question: '写给谁？', options: [], multiSelect: false }])
    return asked
  }
  const alongAnswer = { answers: [{ id: 'question-1', selected: ['红（推荐）'] }, { id: 'question-2', selected: [] }] }
  const alongRows = from => rows().slice(from).map(row => row.role === 'ask_user' ? [row.role, row.content.outcome] : [row.role, row.content.text])
  let alongFrom = rows().length
  const alongEnded = await send('[ask-along] 选颜色')
  const alongAsk = await askedAlong()
  const nativeTurn = `turn-${requests('turn/start').length}`
  conductor.respond(partner.id, alongAsk.id, alongAnswer)
  await until(alongEnded, 'the turn that went on with the answer')
  assert.deepEqual(requests('turn/steer').at(-1).params, { threadId, expectedTurnId: nativeTurn, input: [alongItem(nativeTurn)] })
  assert.deepEqual(alongRows(alongFrom), [['user', '[ask-along] 选颜色'], ['assistant', '我先做别的。'], ['ask_user', 'answered'], ['assistant', '知道了']])
  assert.deepEqual(rows().at(-2).content.answer, alongAnswer)
  // Done before anyone answered, the partner's turn waits, and the answer opens Codex's next one.
  alongFrom = rows().length
  const answerEnded = await send('[ask-along-late] 选颜色')
  const lateAsk = await askedAlong()
  const lateTurn = `turn-${requests('turn/start').length}`
  await until(() => rows().at(-1).content.text === '等你选。', 'what the partner says before it is done')
  assert.ok(conductor.activity(partner.id).running && !answerEnded(), 'the question keeps the turn')
  conductor.respond(partner.id, lateAsk.id, alongAnswer)
  await until(answerEnded, 'the turn the answer opened')
  assert.equal(turnEnds().at(-1).outcome, 'completed')
  const opened = requests('turn/start').at(-1).params
  assert.deepEqual([opened.threadId, opened.input, opened.clientUserMessageId, opened.model], [threadId, [alongItem(lateTurn)], undefined, 'gpt-5.5-codex'])
  assert.deepEqual(alongRows(alongFrom).map(([role]) => role), ['user', 'assistant', 'ask_user', 'assistant'])
  // A stop takes it back.
  const droppedEnded = await send('[ask-along-late] 不选了')
  await askedAlong()
  await until(() => rows().at(-1).content.text === '等你选。', 'the partner is done')
  const startsBefore = requests('turn/start').length
  await conductor.interrupt(partner.id)
  await until(droppedEnded, 'the stopped question')
  assert.deepEqual([turnEnds().at(-1).outcome, rows().findLast(row => row.role === 'ask_user').content.outcome, requests('turn/start').length], ['interrupted', 'cancelled', startsBefore])
  await conductor.resumeQueue(partner.id)

  // Generated images: a tool call whose result keeps the image in the
  // partner's own attachments, shown with the folded work; a saved file is read
  // when no bytes came inline; a spent quota and bytes that are no image are
  // said in the result instead of failing the turn.
  const imageStart = rows().length
  await turnOf('[image] 画个头像')
  const drawn = rows().slice(imageStart)
  const drawnUses = drawn.filter(row => row.role === 'tool_use')
  const drawnResults = drawn.filter(row => row.role === 'tool_result')
  assert.deepEqual(drawnUses.map(row => [row.toolUseId, row.content.name]), [['ig-1', 'image_generation'], ['ig-2', 'image_generation'], ['ig-3', 'image_generation'], ['ig-4', 'image_generation'], ['mcp-ig', 'mcp:draw:sketch']])
  assert.deepEqual(drawnUses[1].content.arguments, { prompt: '另一张' })
  const attachments = registry.home(partner.id).attachments
  const [inline, fromFile, spent, broken, sketch] = drawnResults.map(row => row.content)
  assert.equal(inline.text, '图片已保存到 /stub/ig-1.png')
  assert.deepEqual([inline.images.length, inline.images[0].mediaType, inline.isError], [1, 'image/png', false], 'inline bytes are stored even when the saved path is not this computer\'s')
  assert.match(attachments.read(inline.images[0]), /^iVBORw0KGgo/)
  assert.equal(fromFile.images[0].mediaType, 'image/png', 'with no bytes inline the saved file is read')
  assert.notEqual(fromFile.images[0].id, inline.images[0].id)
  assert.deepEqual([spent.isError, spent.text, spent.images], [true, '生图额度已用完。', undefined])
  assert.deepEqual([broken.isError, broken.images], [false, undefined])
  assert.match(broken.text, /图片没能保存/, 'bytes that are no image are named, not stored')
  assert.deepEqual([sketch.text, sketch.images.length, sketch.images[0].mediaType], ['画了一张', 1, 'image/png'])
  const drawnWork = buildTimeline(drawn).find(item => item.kind === 'work')
  assert.equal(drawnWork.steps.flatMap(step => step.result?.content.images ?? []).length, 3, 'the chat finds every image in the folded work')

  // Errors: Codex's error tag becomes the code, credentials never reach the
  // timeline, and a full context window rebuilds the context from the
  // timeline in a new thread of the same main task.
  const limit = await turnOf('[error] 再来')
  assert.deepEqual([limit.outcome, limit.error.code, limit.fault], ['error', 'codex-usage-limit-exceeded', undefined])
  const failure = rows().at(-1)
  assert.deepEqual([failure.role, failure.content.kind, failure.content.code], ['error', 'turn-failed', 'codex-usage-limit-exceeded'])
  assert.ok(failure.content.message.includes('usage limit') && !failure.content.message.includes('abc.def-ghi'), 'the bearer token is redacted')
  const overflow = await turnOf('[overflow] 太长了')
  assert.equal(overflow.fault, 'context-overflow')
  await until(() => registry.session(sessionId).engineSessionId !== threadId, 'the rebuilt thread')
  const rebuiltThread = registry.session(sessionId).engineSessionId
  assert.equal(registry.get(partner.id).canonicalSessionId, sessionId, 'the main task stays')
  assert.equal(requests('thread/start').length, 2)
  assert.equal(rows().at(-1).role, 'agent_switch')
  await turnOf('接着说')
  const afterRebuild = requests('turn/start').at(-1)
  assert.equal(afterRebuild.params.threadId, rebuiltThread)
  assert.ok(afterRebuild.params.input[0].text.includes('你好') && afterRebuild.params.input[0].text.includes('选了'), 'the handoff opens the first turn of the new thread')
  assert.deepEqual(afterRebuild.params.input.at(-1), { type: 'text', text: '接着说', text_elements: [] })
  assert.equal(rows().at(-2).content.text, '接着说', 'the timeline keeps the user’s own words')
  await turnOf('再接着说')
  assert.ok(!requests('turn/start').at(-1).params.input[0].text.includes('选了'), 'the handoff goes once')

  // A changed identity reaches the next turn of the running thread as a marked developer item.
  registry.update(partner.id, { soul: 'hx-SOUL：你改名叫码二。\n' })
  await turnOf('改了吗')
  const injected = requests('thread/inject_items').at(-1)
  assert.equal(injected.params.threadId, rebuiltThread)
  assert.ok(injected.params.items[0].content[0].text.includes('hx-SOUL：你改名叫码二'))
  assert.deepEqual(injected.params.items, [instructionsItem(conductor.prompt(partner.id).persona + '\n\n' + conductor.prompt(partner.id).memory)])
  const injections = requests('thread/inject_items').length
  await turnOf('没再改')
  assert.equal(requests('thread/inject_items').length, injections, 'unchanged instructions are not sent again')
  // A compaction rebuilds the developer context from the thread's settings,
  // which predate the change: the next turn tells it the current ones again, once.
  await turnOf('[auto-compact] 聊久了')
  await turnOf('压缩后')
  assert.equal(requests('thread/inject_items').length, injections + 1, 'instructions newer than the thread settings come back after a compaction')
  assert.deepEqual(requests('thread/inject_items').at(-1).params.items, injected.params.items)
  await turnOf('压缩后第二轮')
  assert.equal(requests('thread/inject_items').length, injections + 1, 'and only once')

  // AC3: a stop ends the turn as interrupted, keeps what was written, and the
  // thread takes the next turn. A pending approval is cancelled back to Codex.
  const hangEnded = await send('[hang] 等着')
  await until(() => events.some(event => event.type === 'delta' && event.text === '写到一半'), 'the partial reply')
  assert.deepEqual(await conductor.interrupt(partner.id), { interrupted: true })
  await until(hangEnded, 'the stopped turn')
  assert.equal(turnEnds().at(-1).outcome, 'interrupted')
  assert.deepEqual(rows().slice(-2).map(row => [row.role, row.content]), [['assistant', { text: '写到一半', interrupted: true }], ['notice', { kind: 'interrupted' }]])
  assert.deepEqual(requests('turn/interrupt').at(-1).params, { threadId: rebuiltThread, turnId: requests('turn/start').length && `turn-${requests('turn/start').length}` })
  await conductor.resumeQueue(partner.id)
  const approvalEnded = await send('[hang-approval] 删点东西')
  await until(() => conductor.pendingInteractions(partner.id).length === 1, 'the pending approval')
  await conductor.interrupt(partner.id)
  await until(approvalEnded, 'the stopped approval turn')
  await until(() => entries().some(entry => entry.hangApproval), 'Codex hears the cancellation')
  assert.deepEqual(entries().find(entry => entry.hangApproval).hangApproval, { decision: 'cancel' })
  assert.equal(rows().filter(row => row.role === 'approval').at(-1).content.outcome, 'cancelled')
  assert.equal(conductor.pendingInteractions(partner.id).length, 0)
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('停了还能说吗')).outcome, 'completed')
  assert.equal(requests('turn/start').at(-1).params.threadId, rebuiltThread, 'the same thread goes on')

  // A sub-agent's turn is a call with its work under it; what it asks reaches the user, and the turn lasts until the
  // last of them is done, whatever the partner said meanwhile.
  const subFrom = rows().at(-1).seq
  const subEnded = await send('[sub-agents] 分头查')
  await until(() => conductor.pendingInteractions(partner.id).length === 1, 'what the sub-agent asks')
  const [subAsk] = conductor.pendingInteractions(partner.id)
  assert.deepEqual([subAsk.toolName, subAsk.reason, subAsk.toolUseId], ['exec', '来自子 Agent「查日期」\n命令：date', 'sub-cmd'])
  conductor.respond(partner.id, subAsk.id, { decision: 'allow' })
  await until(subEnded, 'the end of the last sub-agent')
  assert.ok(events.findLastIndex(event => event.message?.content.text === '今天') < events.findLastIndex(event => event.type === 'turn-end'), 'the turn goes on after the partner is done')
  assert.equal(turnEnds().at(-1).outcome, 'completed')
  assert.deepEqual(entries().find(entry => entry.subAgentApproval).subAgentApproval, { decision: 'accept' })
  const subRows = rows().filter(row => row.seq > subFrom)
  assert.deepEqual(subRows.filter(row => row.role === 'assistant').map(row => row.content.text), ['派出去了', '等它们'], 'only the partner speaks as itself')
  const subItems = buildTimeline(subRows)
  assert.deepEqual(subItems.map(item => item.kind), ['user', 'work', 'assistant', 'assistant'])
  const outline = steps => steps.map(step => step.kind === 'tool'
    ? [step.use.content.arguments.description ?? step.use.content.name, step.result?.content.text, step.result?.content.isError, ...(step.children ? [outline(step.children)] : [])] : step.message.content.text)
  assert.deepEqual(outline(subItems[1].steps), [
    ['查日期', '今天', false, ['我来查', ['exec', '今天', false], ['再查一遍', '没错', false, []]]],
    ['reader', '子任务出错', true, []],
    ['起不来', '子 Agent 没能启动。', true, []],
  ])
  assert.deepEqual(subItems.flatMap(item => item.seqs), subRows.map(row => row.seq), 'every row is accounted for, in order')
  // A stop reaches the sub-agents too, which Codex leaves running, and one that starts afterwards.
  const slowEnded = await send('[hang-sub-agent] 慢慢查')
  await until(() => conductor.pendingInteractions(partner.id).length === 1, 'what the slow sub-agent asks')
  await conductor.interrupt(partner.id)
  await until(slowEnded, 'the stopped turn with a sub-agent')
  assert.equal(turnEnds().at(-1).outcome, 'interrupted')
  await until(() => entries().some(entry => entry.lateSubAgent), 'the late sub-agent')
  assert.deepEqual(entries().find(entry => entry.subAgentStopped).subAgentStopped, { decision: 'cancel' })
  await until(() => requests('turn/interrupt').filter(({ params }) => params.threadId === 'sub-h').length === 2, 'both turns of the sub-agent asked to stop')
  assert.equal(conductor.pendingInteractions(partner.id).length, 0)
  await conductor.resumeQueue(partner.id)

  // What a sub-agent asks reaches the user in whatever order Codex's messages come (KB-374). First, all read together with
  // the answer to turn/start; the second time the sub-agent is one known from before.
  const answered = key => entries().filter(entry => entry[key]).map(entry => entry[key])
  const asksOnce = async (words, reason) => {
    const from = rows().at(-1).seq
    const ended = await send(words)
    await until(() => conductor.pendingInteractions(partner.id).length === 1, `what the sub-agent of ${words} asks`)
    const [ask] = conductor.pendingInteractions(partner.id)
    assert.equal(ask.reason, reason)
    conductor.respond(partner.id, ask.id, { decision: 'allow' })
    await until(ended, `the end of ${words}`)
    assert.equal(turnEnds().at(-1).outcome, 'completed')
    return outline(buildTimeline(rows().filter(row => row.seq > from)).find(item => item.kind === 'work').steps)
  }
  for (const times of [1, 2]) {
    assert.deepEqual(await asksOnce('[sub-agent-at-once] 快查', '来自子 Agent「swift」\n命令：uptime'), [['swift', '很快', false, [['exec', undefined, undefined]]]])
    assert.deepEqual(answered('swiftSubAgent'), Array(times).fill({ decision: 'accept' }))
  }
  // Then a sub-agent that starts, speaks and asks before Codex names it: its work waits for the name, in order.
  assert.deepEqual(await asksOnce('[sub-agent-first] 抢先查', '来自子 Agent「抢先的」\n命令：pwd'), [['抢先的', '抢先的结果', false, ['先说一句', ['exec', undefined, undefined]]]])
  assert.deepEqual(answered('earlySubAgent'), [{ decision: 'accept' }])
  // One never named is stopped with the turn, and what it asked refused.
  const namelessEnded = await send('[sub-agent-unnamed] 没有名字')
  await until(() => events.some(event => event.type === 'delta' && event.text === '问过了'), 'what the partner says after the nameless sub-agent asked')
  assert.deepEqual([conductor.pendingInteractions(partner.id).length, answered('namelessSubAgent').length], [0, 0], 'it waits for its name')
  await conductor.interrupt(partner.id)
  await until(namelessEnded, 'the stopped turn with a nameless sub-agent')
  await until(() => answered('namelessSubAgent').length === 1, 'the refusal of what the nameless sub-agent asked')
  assert.deepEqual(answered('namelessSubAgent'), [{ decision: 'decline' }])
  await until(() => requests('turn/interrupt').some(({ params }) => params.threadId === 'sub-n'), 'the nameless sub-agent asked to stop')
  assert.equal(conductor.pendingInteractions(partner.id).length, 0)
  await conductor.resumeQueue(partner.id)

  // Steering joins the running turn once Codex has given it an id.
  const steerEnded = await send('[steer] 等插话')
  await until(() => requests('turn/start').at(-1).params.input.at(-1).text === '[steer] 等插话' && conductor.activity(partner.id).running, 'the steerable turn')
  await conductor.steer(partner.id, { text: '加一句', clientId: 'hx-steer' })
  await until(steerEnded, 'the steered turn')
  assert.deepEqual(requests('turn/steer').at(-1).params, { threadId: rebuiltThread, expectedTurnId: `turn-${requests('turn/start').length}`, clientUserMessageId: 'hx-steer', input: [{ type: 'text', text: '加一句', text_elements: [] }] })
  assert.deepEqual(rows().slice(-2).map(row => [row.role, row.content.text]), [['user', '加一句'], ['assistant', '插话：加一句']])
  assert.deepEqual([rows().at(-2).clientId, rows().at(-2).content.steer], ['hx-steer', true])

  // A reply Codex drops to read the steered input stays as far as it was written, before that input.
  const cutEnded = await send('[steer-cut] 写长文')
  const streamed = []
  const stopStream = conductor.subscribe(partner.id, event => { if (event.type === 'delta' || event.type === 'message') streamed.push(event.type === 'delta' ? event.text : event.message.role) })
  await until(() => streamed.includes('写到一半'), 'the reply being written')
  await conductor.steer(partner.id, { text: '换个题目', clientId: 'hx-cut' })
  await until(cutEnded, 'the turn that began its reply again')
  stopStream()
  assert.deepEqual(rows().slice(-3).map(row => [row.role, row.content.text, row.content.interrupted === true]), [['assistant', '写到一半', false], ['user', '换个题目', false], ['assistant', '重写：换个题目', false]])
  assert.deepEqual(streamed.slice(streamed.indexOf('写到一半') + 1).slice(0, 2), ['assistant', 'user'], 'the row closes the stream before the new reply begins')

  // An image goes with a steered input; one the turn accepted but never read waits in the queue after a stop.
  const unreadEnded = await send('[steer-unread] 不看插话')
  await until(() => requests('turn/start').at(-1).params.input.at(-1).text === '[steer-unread] 不看插话' && conductor.activity(partner.id).running, 'the turn that reads no steer')
  const steeredPixel = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64')
  await conductor.steer(partner.id, { text: '看这张', clientId: 'hx-unread', images: [{ mediaType: 'image/png', data: steeredPixel }] })
  assert.deepEqual(requests('turn/steer').at(-1).params.input, [{ type: 'text', text: '看这张', text_elements: [] }, { type: 'image', url: `data:image/png;base64,${steeredPixel}` }])
  const [unread] = conductor.queue(partner.id).inputs
  assert.deepEqual([unread.clientId, unread.steering], ['hx-unread', true])
  await conductor.interrupt(partner.id)
  await until(unreadEnded, 'the stopped turn')
  const kept = conductor.queue(partner.id)
  assert.deepEqual([kept.paused, kept.inputs.map(input => [input.clientId, input.steering])], [true, [['hx-unread', undefined]]])
  assert.ok(!rows().some(row => row.clientId === 'hx-unread'))
  conductor.removeQueued(partner.id, unread.id)
  // With no turn to join, the engine refuses.
  await assert.rejects(engine.handles.get(rebuiltThread).steer({ clientId: 'hx-none', text: '没有一轮在跑' }), { code: 'steer-refused' })

  // Images go in as data URLs; a type Codex does not take is refused before anything is sent.
  const pixel = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64')
  const imageEnded = await send('看图', { images: [{ mediaType: 'image/png', data: pixel }] })
  await until(imageEnded, 'the image turn')
  assert.deepEqual(requests('turn/start').at(-1).params.input.at(-1), { type: 'image', url: `data:image/png;base64,${pixel}` })
  const handle = engine.handles.get(rebuiltThread)
  await assert.rejects(handle.stageImages([{ mediaType: 'image/bmp', data: pixel }]), { code: 'invalid-image' })
  // A still picture over IMAGE_SHRINK_BYTES goes shrunk; a small one and a GIF go as they are.
  const large = Buffer.alloc(IMAGE_SHRINK_BYTES + 1).toString('base64')
  assert.deepEqual(await handle.stageImages([{ mediaType: 'image/png', data: large }, { mediaType: 'image/png', data: pixel }, { mediaType: 'image/gif', data: large }]), [
    { type: 'image', url: `data:image/webp;base64,${Buffer.from('hx-shrunk').toString('base64')}` },
    { type: 'image', url: `data:image/png;base64,${pixel}` },
    { type: 'image', url: `data:image/gif;base64,${large}` },
  ])
  assert.deepEqual(shrunk, ['image/png'])

  // Skills (Cindy): the partner's own skills are the thread's by path, the
  // shared ones it switched off or shadows are disabled over the user's own
  // entries, a leading `/name` becomes a skill input, and a refresh reloads
  // the thread with the changed set before the next turn.
  const text = value => ({ type: 'text', text: value, text_elements: [] })
  const conversation = partnerId => {
    const seen = []
    conductor.subscribe(partnerId, event => seen.push(event))
    return async words => {
      const ended = seen.filter(event => event.type === 'turn-end').length
      await conductor.send(partnerId, { text: words, timeZone: 'Asia/Shanghai' })
      await until(() => seen.filter(event => event.type === 'turn-end').length > ended, `the turn of ${words}`)
      await until(() => !conductor.activity(partnerId).running, 'idle')
      return seen.filter(event => event.type === 'turn-end').at(-1)
    }
  }
  const skilled = registry.create({ name: 'hx-test-技', soul: 'hx-SOUL：你是会泡茶的伙伴。\n', capabilities: { models: [route] } })
  const skilledHome = registry.home(skilled.id)
  const brew = skilledHome.ownSkills.save({ name: 'hx-brew', description: '泡茶的步骤', content: '先温杯。' })
  registry.update(skilled.id, { capabilities: capabilities => withSkill(capabilities, 'hx-off', false) })
  const skillTurn = conversation(skilled.id)
  const skillWords = () => requests('turn/start').at(-1).params.input.slice(1)
  assert.equal((await skillTurn('/hx-brew 泡一壶')).outcome, 'completed')
  const skilledThread = registry.session(skilled.canonicalSessionId).engineSessionId
  const skilledStart = requests('thread/start').at(-1)
  assert.equal(skilledStart.params.cwd, skilledHome.workspace)
  const byPath = (a, b) => a.path.localeCompare(b.path)
  assert.deepEqual(skilledStart.params.config['skills.config'], [
    { path: brew.path, enabled: true },
    { path: '/stub/home/.codex/skills/hx-brew/SKILL.md', enabled: false },
    { path: '/stub/home/.codex/skills/hx-off/SKILL.md', enabled: false },
    { path: '/stub/home/.codex/skills/native-off/SKILL.md', enabled: false },
    { path: '/stub/repo/.agents/skills/hx-off/SKILL.md', enabled: false },
  ].sort(byPath), 'own skill on; both switched-off ones and the shadowed one off; the user’s own entry kept')
  assert.deepEqual(requests('config/read').at(-1).params, { cwd: skilledHome.workspace, includeLayers: false })
  assert.deepEqual(requests('skills/list').at(-1).params, { cwds: [skilledHome.workspace], forceReload: true }, 'skills installed while Codex runs are found')
  assert.deepEqual(skillWords(), [{ type: 'skill', name: 'hx-brew', path: brew.path }, text('泡一壶')], 'the partner’s own skill before a shared one of the name')
  assert.equal(registry.messages(skilled.canonicalSessionId).filter(row => row.role === 'user').at(-1).content.text, '/hx-brew 泡一壶', 'the timeline keeps what the user typed')
  await skillTurn('/hx-shared')
  assert.deepEqual(skillWords(), [{ type: 'skill', name: 'hx-shared', path: '/stub/home/.agents/skills/hx-shared/SKILL.md' }, text('按默认来')], 'a shared skill with its default prompt')
  await skillTurn('/HX-Shared 大写也行')
  assert.deepEqual(skillWords(), [{ type: 'skill', name: 'hx-shared', path: '/stub/home/.agents/skills/hx-shared/SKILL.md' }, text('大写也行')])
  await skillTurn('/skill-creator')
  assert.deepEqual(skillWords(), [{ type: 'skill', name: 'skill-creator', path: '/stub/codex-home/skills/.system/skill-creator/SKILL.md' }])
  for (const literal of ['/hx-off 关了的', '/没有这个 技能', '先说 /hx-brew']) {
    await skillTurn(literal)
    assert.deepEqual(skillWords(), [text(literal)], `${literal} goes as written`)
  }
  assert.deepEqual(await engine.sharedSkills({ workingDir: skilledHome.workspace, route }), [
    { name: 'hx-brew', description: '与伙伴自己的技能同名', userInvocable: true, path: '/stub/home/.codex/skills/hx-brew/SKILL.md' },
    { name: 'hx-off', description: '要关掉的', userInvocable: true, path: '/stub/home/.codex/skills/hx-off/SKILL.md' },
    { name: 'hx-shared', description: '共享的短说明', userInvocable: true, path: '/stub/home/.agents/skills/hx-shared/SKILL.md' },
    { name: 'skill-creator', description: 'Codex 自带', userInvocable: true, path: '/stub/codex-home/skills/.system/skill-creator/SKILL.md' },
  ], 'the slash palette: installed skills and skill-creator, once each, without plugin internals, admin, other system or switched-off ones')
  const sinceReload = { unsubscribes: requests('thread/unsubscribe').length, resumes: requests('thread/resume').length, injects: requests('thread/inject_items').length }
  const pour = skilledHome.ownSkills.save({ name: 'hx-pour', description: '倒茶', content: '慢慢倒。' })
  conductor.refresh(skilled.id)
  await skillTurn('/hx-pour 倒一杯')
  assert.deepEqual(skillWords(), [{ type: 'skill', name: 'hx-pour', path: pour.path }, text('倒一杯')])
  assert.deepEqual(requests('thread/unsubscribe').slice(sinceReload.unsubscribes).map(message => message.params.threadId), [skilledThread], 'the loaded thread is released')
  const reload = requests('thread/resume').slice(sinceReload.resumes)
  assert.deepEqual(reload.map(message => [message.params.threadId, message.params.excludeTurns]), [[skilledThread, true]], 'and resumed cold')
  const order = received().map(message => message.params?.threadId === skilledThread ? message.method : null)
  assert.ok(order.lastIndexOf('thread/unsubscribe') < order.lastIndexOf('thread/resume'), 'released before it is resumed')
  assert.ok(reload[0].params.config['skills.config'].some(entry => entry.path === pour.path && entry.enabled), 'with the new skill')
  assert.ok(reload[0].params.developerInstructions.includes('hx-SOUL：你是会泡茶的伙伴'))
  assert.equal(requests('thread/inject_items').length, sinceReload.injects, 'the reloaded thread keeps the instructions it was told')
  conductor.refresh(skilled.id)
  await skillTurn('技能没变')
  assert.deepEqual([requests('thread/unsubscribe').length, requests('thread/resume').length], [sinceReload.unsubscribes + 1, sinceReload.resumes + 1], 'a refresh that changes nothing reloads nothing')
  registry.update(skilled.id, { capabilities: capabilities => withSkill(capabilities, 'hx-pour', false) })
  conductor.refresh(skilled.id)
  await skillTurn('/hx-pour 再倒')
  assert.deepEqual(skillWords(), [text('/hx-pour 再倒')], 'a switched-off own skill is no longer loaded')
  assert.ok(!requests('thread/resume').at(-1).params.config['skills.config'].some(entry => entry.path === pour.path), 'nor in the thread')
  await skillTurn('还是没变')
  assert.equal(requests('thread/resume').length, sinceReload.resumes + 2)

  // The user's own Codex setup (KB-251): kept by default here; left out, the
  // open thread is loaded again with plugins, hooks, connectors, memories and
  // each of the user's MCP servers off, the partner's own MCP server still on.
  assert.ok(!('features.plugins' in requests('thread/resume').at(-1).params.config), 'kept: no overrides')
  let ownConfig = false
  engine.ownConfig = () => ownConfig
  engine.ownConfigChanged()
  await skillTurn('隔离以后')
  const isolated = requests('thread/resume').at(-1).params
  assert.equal(requests('thread/resume').length, sinceReload.resumes + 3, 'the change reloads the open thread')
  for (const [key, value] of Object.entries(CODEX_ISOLATED_THREAD_CONFIG)) assert.equal(isolated.config[key], value, key)
  assert.deepEqual([isolated.config['mcp_servers.hx_user_memory.enabled'], isolated.config['mcp_servers."hx.dotted".enabled'], isolated.config['mcp_servers.vora_partner.enabled']], [false, false, true])
  await skillTurn('隔离不变')
  assert.equal(requests('thread/resume').length, sinceReload.resumes + 3, 'nothing to reload when nothing changed')
  ownConfig = true
  engine.ownConfigChanged()
  await skillTurn('又沿用了')
  assert.ok(!('features.plugins' in requests('thread/resume').at(-1).params.config) && requests('thread/resume').length === sinceReload.resumes + 4, 'kept again')
  // D-203: a thread with no turn yet has no rollout to resume, so it keeps
  // the skills it was opened with until its first turn has gone; then the next turn reloads it.
  let freshSkills = { enabled: [], disabled: [] }
  const freshEnds = []
  const freshSpec = { partnerId: skilled.id, sessionId: 'hx-fresh', title: '', workingDir: skilledHome.workspace, writableRoots: () => [], route, currentRoute: () => route, prompt: () => conductor.prompt(skilled.id), tools: () => [], skills: () => freshSkills, onEvent: event => { if (event.type === 'turn-end') freshEnds.push(event) } }
  const fresh = await engine.start(freshSpec)
  freshSkills = { enabled: [brew], disabled: [] }
  fresh.refresh()
  const freshReloads = () => requests('thread/unsubscribe').filter(message => message.params.threadId === fresh.id).length
  fresh.send({ clientId: 'hx-fresh-1', text: '第一轮', timeZone: 'Asia/Shanghai' })
  await until(() => freshEnds.length === 1, 'the fresh thread’s first turn')
  assert.equal(freshReloads(), 0, 'the unused thread is not released')
  fresh.send({ clientId: 'hx-fresh-2', text: '第二轮', timeZone: 'Asia/Shanghai' })
  await until(() => freshEnds.length === 2, 'the fresh thread’s second turn')
  assert.equal(freshReloads(), 1, 'the thread with a turn behind it is reloaded')
  assert.ok(requests('thread/resume').at(-1).params.config['skills.config'].some(entry => entry.path === brew.path && entry.enabled))
  await fresh.close()

  // Orphan turns (Cindy's quarantine): Codex took a turn whose turn/start
  // answer never came. The turn ends here as failed; when the orphan reports
  // while the next turn waits for its id, nothing of it reaches that turn, it
  // is asked to stop, and its end does not end the new turn.
  const orphanWords = () => rows().some(row => JSON.stringify(row.content ?? {}).includes('孤儿的回复')) || events.some(event => event.type === 'delta' && event.text === '孤儿')
  const lateEnded = await send('[late-start] 慢慢来')
  await until(lateEnded, 'the unanswered turn')
  assert.deepEqual([turnEnds().at(-1).outcome, turnEnds().at(-1).error.code], ['error', 'codex-turn-start-failed'])
  const orphan = `turn-${requests('turn/start').length}`
  const hangs = events.filter(event => event.type === 'delta' && event.text === '写到一半').length
  const nextEnded = await send('[hang] 新的一轮')
  await until(() => entries().some(entry => entry.orphanInterrupted === orphan), 'the orphan asked to stop')
  await until(() => events.filter(event => event.type === 'delta' && event.text === '写到一半').length > hangs, 'the new turn writing')
  await engine.listSkills(registry.home(partner.id).workspace)
  assert.ok(conductor.activity(partner.id).running, 'the orphan’s end does not end the new turn')
  assert.ok(!orphanWords(), 'nothing of the orphan reaches the timeline')
  assert.deepEqual(requests('turn/interrupt').filter(message => message.params.turnId === orphan).map(message => message.params.threadId), [rebuiltThread])
  await conductor.interrupt(partner.id)
  await until(nextEnded, 'the new turn stopped')
  assert.deepEqual(rows().slice(-2).map(row => [row.role, row.content]), [['assistant', { text: '写到一半', interrupted: true }], ['notice', { kind: 'interrupted' }]], 'the new turn kept its own reply')
  await conductor.resumeQueue(partner.id)
  // The orphan reports while nothing runs: it is asked to stop all the same.
  const idleEnded = await send('[late-start-idle] 也慢')
  await until(idleEnded, 'the second unanswered turn')
  const idleOrphan = `turn-${requests('turn/start').length}`
  await until(() => entries().some(entry => entry.orphanInterrupted === idleOrphan), 'the idle orphan asked to stop')
  await engine.listSkills(registry.home(partner.id).workspace)
  assert.ok(!orphanWords() && !conductor.activity(partner.id).running, 'the idle orphan starts nothing here')
  assert.equal((await turnOf('孤儿之后')).outcome, 'completed')
  assert.equal(rows().at(-1).content.text, '收到：孤儿之后')
  // A stop Codex never answers ends the turn here; what Codex still runs of it never reaches the next turn.
  const deafEnded = await send('[deaf-stop] 停不下来')
  await until(() => events.some(event => event.type === 'delta' && event.text === '停不下'), 'the deaf turn writing')
  const deaf = `turn-${requests('turn/start').length}`
  await conductor.interrupt(partner.id)
  await until(deafEnded, 'the stop given up on')
  assert.equal(turnEnds().at(-1).outcome, 'interrupted')
  assert.ok(entries().some(entry => entry.deafInterrupt === deaf), 'Codex was asked to stop it')
  await conductor.resumeQueue(partner.id)
  const afterDeaf = await turnOf('停下了吗')
  assert.equal(afterDeaf.outcome, 'completed')
  assert.equal(rows().at(-1).content.text, '收到：停下了吗')
  assert.ok(!rows().some(row => row.content?.text?.includes('聋了的回复')), 'the deaf turn’s late reply is dropped')

  // AC3: the process exits mid-turn. The turn ends as failed, the main task
  // and its thread stay, and the next input resumes the thread on a new
  // process, telling it the partner's instructions again.
  const [firstProcess] = spawned()
  const crashEnded = await send('[crash] 走')
  await until(crashEnded, 'the crashed turn')
  const crashed = turnEnds().at(-1)
  assert.deepEqual([crashed.outcome, crashed.error.code], ['error', 'codex-exited'])
  assert.deepEqual([rows().at(-1).role, rows().at(-1).content.code], ['error', 'codex-exited'])
  await until(() => !alive(firstProcess), 'the exited process')
  assert.equal(registry.get(partner.id).canonicalSessionId, sessionId)
  assert.equal(registry.session(sessionId).engineSessionId, rebuiltThread, 'the exit does not replace the thread')
  const resumes = requests('thread/resume').length
  const injectedBefore = requests('thread/inject_items').length
  // A stop while the thread is still being resumed ends the turn before Codex gets it.
  const earlyEnded = await send('停在半路')
  await conductor.interrupt(partner.id)
  await until(earlyEnded, 'the turn stopped before it started')
  assert.equal(turnEnds().at(-1).outcome, 'interrupted')
  assert.ok(!requests('turn/start').some(message => message.params.input.at(-1).text === '停在半路'), 'the stopped input never reaches Codex')
  await conductor.resumeQueue(partner.id)
  assert.equal((await turnOf('还在吗')).outcome, 'completed')
  assert.equal(spawned().length, 2, 'a new process')
  const resumed = requests('thread/resume').slice(resumes)
  assert.deepEqual(resumed.map(message => [message.params.threadId, message.params.excludeTurns, message.params.cwd]), [[rebuiltThread, true, registry.home(partner.id).workspace]])
  assert.ok(resumed[0].params.developerInstructions.includes('hx-SOUL：你改名叫码二'))
  assert.deepEqual(requests('thread/inject_items').slice(injectedBefore).map(message => message.params.threadId), [rebuiltThread], 'the resumed thread is told the current instructions once')
  assert.equal(rows().at(-1).content.text, '收到：还在吗')

  // The process exits again and Codex has lost the thread meanwhile: the next
  // input fails, and the conductor rebuilds from the timeline in a new thread.
  const [secondProcess] = spawned().slice(-1)
  assert.equal((await turnOf('[crash] 再走')).error.code, 'codex-exited')
  await until(() => !alive(secondProcess), 'the second exited process')
  writeFileSync(forget, `${rebuiltThread}\n`)
  const lost = await turnOf('丢了吗')
  assert.deepEqual([lost.outcome, lost.error.code, lost.fault], ['error', 'native-missing', 'native-session-recovery'])
  await until(() => registry.session(sessionId).engineSessionId !== rebuiltThread, 'the replacement thread')
  const replacement = registry.session(sessionId).engineSessionId
  assert.equal(registry.get(partner.id).canonicalSessionId, sessionId, 'the main task stays')
  assert.deepEqual([rows().at(-1).role, rows().at(-1).content.reason], ['agent_switch', 'native-session-recovery'])
  assert.equal((await turnOf('接上了吗')).outcome, 'completed')
  assert.equal(requests('turn/start').at(-1).params.threadId, replacement)
  assert.ok(requests('turn/start').at(-1).params.input[0].text.includes('还在吗'), 'the handoff carries the conversation to the new thread')

  // A thread Codex no longer has is native-missing, so the conductor rebuilds from the timeline.
  const spec = { partnerId: partner.id, sessionId, title: '', workingDir: registry.home(partner.id).workspace, writableRoots: () => [], route, currentRoute: () => route, prompt: () => conductor.prompt(partner.id), tools: () => [], skills: () => ({ enabled: [], disabled: [] }), onEvent: () => {} }
  await assert.rejects(engine.resume(spec, 'missing-thread'), { code: 'native-missing' })
  await assert.rejects(engine.resume(spec, replacement), { code: 'native-in-use' })
  // A thread another Codex process writes to is refused, and free again for a later try; its record can still be found.
  for (const _ of [1, 2]) await assert.rejects(engine.resume(spec, 'busy-thread'), { code: 'thread-in-use' })
  assert.equal(await engine.record('busy-thread'), '/hx/busy-thread.jsonl')
  // The same while the session is open: the process exits, and another one takes the thread before the next input.
  const [thirdProcess] = spawned().slice(-1)
  await turnOf('[crash] 又走')
  await until(() => !alive(thirdProcess), 'the third exited process')
  writeFileSync(held, `${replacement}\n`)
  assert.equal((await turnOf('被占用了吗')).error.code, 'thread-in-use')
  writeFileSync(held, '')
  assert.equal((await turnOf('放开了吗')).outcome, 'completed')
  assert.equal(registry.session(sessionId).engineSessionId, replacement, 'the session keeps its thread')

  // The catalog: Codex's visible models from its own sign-in, with their efforts.
  const catalog = await engine.catalog()
  assert.deepEqual(catalog.sources.map(source => [source.id, source.models.map(model => model.id)]), [['codex', ['gpt-5.5-codex', 'gpt-5.5-mini', 'gpt-5.4']]])
  assert.deepEqual(catalog.fallback, { provider: 'codex', model: 'gpt-5.5-codex' })
  assert.deepEqual(await engine.describeModel(route), { efforts: [{ id: 'low', name: 'low' }, { id: 'medium', name: 'medium' }, { id: 'high', name: 'high' }], defaultEffort: 'medium' })
  // A route that names no model or effort runs on what the composer shows, never on Codex's config.toml defaults.
  assert.deepEqual(await engine.runningRoute({ engine: CODEX_ENGINE_ID }), { model: 'gpt-5.5-codex', effort: 'medium' })
  assert.deepEqual(await engine.runningRoute({ engine: CODEX_ENGINE_ID, provider: 'codex', model: 'gpt-5.5-codex', reasoningEffort: 'high' }), { model: 'gpt-5.5-codex', effort: 'high' })
  assert.deepEqual(await engine.workModes(), [])

  // Permission modes (Cindy's three): the thread is opened with the policy of
  // the route's mode. A thread with no turn yet cannot be loaded again, so a
  // mode chosen before its first turn goes with that turn; from then on the
  // thread is reloaded with the new policy and a turn names none. A mode the
  // engine does not offer runs as `ask`.
  assert.deepEqual(await engine.permissionModes(), ['ask', 'auto', 'full'], 'the ChatGPT sign-in has Codex’s own reviewer')
  const policyOf = params => ({ approvalPolicy: params.approvalPolicy, approvalsReviewer: params.approvalsReviewer, sandbox: params.sandbox })
  let permitted = { ...route, permission: 'full' }
  const permitEnds = []
  const permitSpec = { partnerId: partner.id, sessionId: 'hx-permit', title: '', workingDir: registry.home(partner.id).workspace, writableRoots: () => [], route: permitted, currentRoute: () => permitted, prompt: () => conductor.prompt(partner.id), tools: () => [], skills: () => ({ enabled: [], disabled: [] }), onEvent: event => { if (event.type === 'turn-end') permitEnds.push(event) } }
  const permit = await engine.start(permitSpec)
  assert.deepEqual(policyOf(requests('thread/start').at(-1).params), { approvalPolicy: 'never', approvalsReviewer: undefined, sandbox: 'danger-full-access' }, 'full access lifts the sandbox and asks nothing')
  const permitReloads = () => requests('thread/resume').filter(message => message.params.threadId === permit.id)
  const permitTurn = async text => {
    const ended = permitEnds.length
    permit.send({ clientId: `hx-permit-${ended}`, text, timeZone: 'Asia/Shanghai' })
    await until(() => permitEnds.length > ended, `the turn of ${text}`)
    await until(() => !permit.running, 'idle')
    return requests('turn/start').at(-1).params
  }
  permitted = { ...route }
  permit.routeChanged()
  const narrowed = await permitTurn('改回请求批准')
  assert.equal(permitReloads().length, 0, 'the unused thread is not reloaded')
  assert.deepEqual([narrowed.approvalPolicy, narrowed.approvalsReviewer, narrowed.sandboxPolicy], ['on-request', 'user', { type: 'workspaceWrite' }], 'the first turn carries the mode chosen since the thread opened: full access never outlives the choice')
  const settled = await permitTurn('第二轮')
  assert.equal(permitReloads().length, 1, 'with a turn behind it the thread is reloaded with the mode')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), CODEX_THREAD_POLICIES.ask)
  assert.ok(!('approvalPolicy' in settled) && !('sandboxPolicy' in settled), 'a turn of a thread loaded with the mode names no policy')
  await permitTurn('没有变化')
  assert.equal(permitReloads().length, 1, 'nothing is reloaded while the mode stays')
  permitted = { ...route, permission: 'auto' }
  permit.routeChanged()
  await permitTurn('帮我批准')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), { approvalPolicy: 'on-request', approvalsReviewer: 'auto_review', sandbox: 'workspace-write' }, 'auto keeps the sandbox and hands the question to Codex’s reviewer')
  permitted = { ...route, permission: 'hx-unknown' }
  permit.routeChanged()
  await permitTurn('不认识的档位')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), CODEX_THREAD_POLICIES.ask, 'a mode the engine does not offer asks')
  permitted = { ...route, permission: 'full' }
  permit.routeChanged()
  await permitTurn('完全访问')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), { approvalPolicy: 'never', approvalsReviewer: undefined, sandbox: 'danger-full-access' })

  // A mode chosen while a turn runs: `ask` and `auto` differ only in who
  // answers, which the running turn takes at once; full access waits for the
  // next turn, and so does any mode on a Codex that cannot change a turn.
  const choose = permission => {
    permitted = permission === 'ask' ? { ...route } : { ...route, permission }
    return permit.routeChanged()
  }
  const reviewers = () => requests('turn/settings/update').map(message => message.params.approvalsReviewer)
  const hangTurn = async text => {
    const [ended, started] = [permitEnds.length, requests('turn/start').length]
    permit.send({ clientId: `hx-permit-running-${ended}`, text, timeZone: 'Asia/Shanghai' })
    await until(() => requests('turn/start').length > started, `the turn of ${text}`)
    return async () => {
      permit.interrupt()
      await until(() => permitEnds.length > ended && !permit.running, 'the stop')
    }
  }
  assert.equal(await choose('ask'), true, 'nothing runs, so nothing keeps the old mode')
  assert.deepEqual(reviewers(), [])
  const stopSlow = await hangTurn('[hang-slow] 刚发出就换档')
  assert.equal(await choose('auto'), true, 'a mode chosen before Codex named the turn reaches it')
  const [update] = requests('turn/settings/update')
  assert.deepEqual([update.params.threadId, Object.keys(update.params).sort()], [permit.id, ['approvalsReviewer', 'threadId', 'turnId']])
  assert.deepEqual(reviewers(), ['auto_review'])
  assert.deepEqual(await Promise.all([choose('ask'), choose('auto'), choose('ask')]), [true, true, true])
  assert.equal(reviewers().at(-1), 'user', 'the last choice is the one the turn keeps')
  const applied = reviewers().length
  assert.equal(await choose('full'), false, 'the running turn keeps its sandbox')
  assert.equal(await choose('ask'), true, 'back on the mode the turn runs with')
  assert.equal(reviewers().length, applied, 'neither is asked of Codex')
  await choose('auto')
  await stopSlow()
  const reloads = permitReloads().length
  const stopFixed = await hangTurn('[hang-fixed] 旧版 Codex')
  assert.equal(permitReloads().length, reloads + 1, 'the next turn loads the thread with the mode: the change was the running turn’s alone')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), CODEX_THREAD_POLICIES.auto)
  assert.equal(await choose('ask'), false, 'a Codex that refuses the change leaves the mode to the next turn')
  await stopFixed()
  await permitTurn('旧版的下一轮')
  assert.deepEqual(policyOf(permitReloads().at(-1).params), CODEX_THREAD_POLICIES.ask)
  await permit.close()

  // The timeline says when the running turn keeps the mode it had.
  const permissionNotes = () => rows().filter(row => row.content.kind === 'permission-change').map(({ content }) => [content.permission, content.nextTurn === true])
  const chosenRoute = conductor.routeFor(registry.session(sessionId))
  const noted = permissionNotes().length
  const runningEnded = await send('[hang] 换档时正在跑')
  for (const [index, permission] of ['auto', 'full'].entries()) {
    await conductor.changeRoute(partner.id, { ...chosenRoute, permission })
    await until(() => permissionNotes().length === noted + index + 1, `the note of ${permission}`)
  }
  assert.deepEqual(permissionNotes().slice(noted), [['auto', false], ['full', true]])
  conductor.interrupt(partner.id)
  await until(runningEnded, 'the stop')
  await until(() => !conductor.activity(partner.id).running, 'idle')
  await conductor.changeRoute(partner.id, chosenRoute)
  await until(() => permissionNotes().length === noted + 3, 'the note between turns')
  assert.deepEqual(permissionNotes().at(-1), ['ask', false])

  // A session that only talks (quick.js): none of Codex's own tools, nothing to write or approve, the partner's tools
  // mounted, and never the user's own setup.
  const talker = registry.create({ name: 'hx-test-快', capabilities: { models: [route], quick: { enabled: true, route: { ...route, reasoningEffort: 'low' } } } })
  await conductor.converse(talker.id, { text: '在吗', clientId: 'quick-1' })
  await until(() => !conductor.replying(talker.id) && registry.messages(talker.canonicalSessionId).some(row => row.role === 'assistant'), 'the quick reply')
  const talking = requests('thread/start').findLast(message => message.params.developerInstructions?.includes('<talking-while-working>')).params
  assert.deepEqual([talking.approvalPolicy, talking.sandbox, talking.approvalsReviewer, Boolean(talking.baseInstructions)], ['never', 'read-only', undefined, true])
  assert.deepEqual(Object.entries(CODEX_CHAT_CONFIG).filter(([key, value]) => talking.config[key] !== value), [])
  assert.deepEqual(Object.entries(CODEX_ISOLATED_THREAD_CONFIG).filter(([key, value]) => talking.config[key] !== value), [])
  assert(Object.keys(talking.config).some(key => key.startsWith('mcp_servers.vora_partner.')))
  assert(!('sandboxPolicy' in requests('turn/start').at(-1).params))
  assert.equal(requests('turn/start').at(-1).params.effort, 'low')

  // The auxiliary model (Cindy's oneShot): one reply in a throwaway thread
  // that cannot write, ask or loop, apart from the partner's own thread; a
  // turn still running after its reply, or stopped by the caller, is
  // interrupted; every such thread is released; a failure is the caller's to
  // handle, never a reply of the partner's own model.
  const auxiliary = (prompt, model, signal = AbortSignal.timeout(5000)) => engine.completeText({ route: { engine: CODEX_ENGINE_ID, provider: 'codex', model }, system: 'hx-辅助规则', prompt, maxTokens: 96, signal })
  const auxiliaryThreads = () => requests('thread/start').filter(message => message.params.sandbox === 'read-only')
  const released = threadId => requests('thread/unsubscribe').some(message => message.params.threadId === threadId)
  const interrupted = threadId => requests('turn/interrupt').some(message => message.params.threadId === threadId)
  const lastTurnThread = () => requests('turn/start').at(-1).params.threadId
  const rowsBefore = rows().length
  const partnerThread = registry.session(sessionId).engineSessionId
  assert.equal(await conductor.completeText(partner.id, { system: 'hx-辅助规则', prompt: '[plain] 下一句', maxTokens: 96, signal: AbortSignal.timeout(5000) }), '收到：[plain] 下一句')
  const [aux] = auxiliaryThreads().slice(-1)
  // The partner names no quick model: the small one the account lists.
  assert.deepEqual(aux.params, { cwd: tmpdir(), model: 'gpt-5.5-mini', ephemeral: true, approvalPolicy: 'never', sandbox: 'read-only', config: { 'features.goals': false }, developerInstructions: 'hx-辅助规则' })
  const plainThread = lastTurnThread()
  assert.notEqual(plainThread, partnerThread)
  assert.deepEqual(requests('turn/start').at(-1).params, { threadId: plainThread, input: [{ type: 'text', text: '[plain] 下一句', text_elements: [] }], effort: 'minimal' })
  await until(() => released(plainThread), 'the auxiliary thread released')
  assert.equal(rows().length, rowsBefore, 'the partner timeline is untouched')
  assert.equal(registry.session(sessionId).engineSessionId, partnerThread, 'the partner keeps its thread')

  // Reasoning off where the model has a quiet effort; a turn running on after its reply is interrupted.
  assert.equal(await auxiliary('[linger] 继续', 'gpt-5.5-mini'), '一句：[linger] 继续')
  const lingerThread = lastTurnThread()
  assert.equal(requests('turn/start').at(-1).params.effort, 'minimal')
  await until(() => interrupted(lingerThread) && released(lingerThread), 'the lingering auxiliary turn interrupted and released')

  await assert.rejects(auxiliary('[silent] 没话', 'gpt-5.5-codex'), { name: 'EngineError', code: 'empty-response' })
  await until(() => released(lastTurnThread()), 'the silent auxiliary thread released')
  assert.equal(requests('turn/start').at(-1).params.effort, undefined)
  // A failure stays a failure: the conductor does not ask the partner's own model instead.
  const turnStartsBefore = requests('turn/start').length
  await assert.rejects(conductor.completeText(partner.id, { system: '', prompt: '[error] 超额', maxTokens: 96, signal: AbortSignal.timeout(5000) }), error => error.code === 'codex-usage-limit-exceeded' && !error.message.includes('abc.def-ghi'))
  assert.deepEqual(requests('turn/start').slice(turnStartsBefore).map(message => message.params.threadId === partnerThread), [false])
  assert.ok(!('developerInstructions' in auxiliaryThreads().at(-1).params), 'no system, no developer instructions')

  // The caller's time limit: the turn is interrupted and the thread released; an aborted call starts nothing.
  await assert.rejects(auxiliary('[hang] 慢', 'gpt-5.5-codex', AbortSignal.timeout(300)), { name: 'TimeoutError' })
  const hangThread = lastTurnThread()
  await until(() => interrupted(hangThread) && released(hangThread), 'the timed-out auxiliary turn interrupted and released')
  const threadsBefore = requests('thread/start').length
  await assert.rejects(auxiliary('[plain] 不发', 'gpt-5.5-codex', AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(requests('thread/start').length, threadsBefore)
  assert.equal(rows().length, rowsBefore, 'the partner timeline is still untouched')

  // Closing: the conductor's sessions end, the engine stops its process and nothing is left running.
  await conductor.close()
  conductor = null
  assert(released(replacement))
  // The process exits under an auxiliary turn: the call fails, nothing waits on it.
  await assert.rejects(auxiliary('[crash] 退出', 'gpt-5.5-codex'), { code: 'codex-exited' })
  await engine.shutdown()
  engine = null
  for (const pid of spawned()) assert.equal(alive(pid), false, `stub ${pid} has exited`)

  // Releasing the auxiliary thread of an exited process starts no other one, whether the engine stops at once or runs on; what needs Codex does.
  for (const stops of [true, false]) {
    let starts = 0
    engine = new CodexEngine({ createTransport: () => { starts++; return createStdioTransport({ binaryPath: program, args: ['app-server'], env: { ...process.env, CODEX_STUB_MODE: 'ready', CODEX_STUB_LOG: log } }) } })
    await assert.rejects(engine.completeText({ route, system: '', prompt: '[crash] 退出', signal: AbortSignal.timeout(5000) }), { code: 'codex-exited' })
    if (!stops) {
      await until(() => !engine.host.hasStarted, 'the exited process cleaned up')
      await new Promise(resolveWait => setTimeout(resolveWait, 50))
      assert.equal(starts, 1, 'no process for the release')
      await engine.account()
      assert.equal(starts, 2, 'a new process for a request')
    }
    await engine.shutdown()
    await new Promise(resolveWait => setTimeout(resolveWait, 50))
    assert.deepEqual([starts, engine.host.hasStarted], [stops ? 1 : 2, false], 'no process after the engine shut down')
    await assert.rejects(engine.account(), /disposed/)
    engine = null
  }
  for (const pid of spawned()) assert.equal(alive(pid), false, `stub ${pid} has exited`)
  console.log('partner codex engine passed: the partner identity in thread/start, own and switched-off skills in the thread config, /name as a skill input, a skill refresh reloading the thread, the user’s own Codex setup left out on request (plugins, hooks, memories, each MCP server but the partner’s) with the open thread reloaded, the slash palette, orphans of an unanswered turn/start and a deaf stop quarantined, one turn of thinking, commentary, an approved command, an answered question, MCP, file and plan steps with usage as DSH-shaped rows folded the same way, generated images stored with the partner (inline bytes, a saved file, a spent quota, bytes that are no image), a retried error ignored, failed turns with redacted messages, an overflow rebuilt in a new thread with the handoff once, changed instructions re-delivered once and again after a compaction that predates them, stops keeping partial replies and cancelling approvals, a stop before Codex has the turn, steer (read, cutting off a reply, with an image, left unread by a stop), image input with large still pictures shrunk by the host, an exited process resumed on a new one, a thread lost meanwhile rebuilt from the timeline, native-missing and native-in-use, the catalog, the auxiliary model answering once in a read-only thread of its own with reasoning off where it can be, interrupted after its reply, on a time limit or under an exited process, empty and failed replies failing, no process started to release a thread or after the engine shut down, and no process left')
} finally {
  await conductor?.close().catch(() => {})
  await engine?.shutdown().catch(() => {})
  registry?.close()
  isolation.remove()
}
