import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCheckEnvironment } from './isolated-environment.mjs'

// Engine-neutral partner runtime: handoff text, partner tools, the input queue
// and canonical recovery in the store, and the boundary that keeps every DSH
// call inside the adapter directory. The real DSH engine is checked by
// check-partner-engine.mjs.
const isolation = createCheckEnvironment('check-partner-core')
const repository = fileURLToPath(new URL('..', import.meta.url))
const pkg = join(repository, 'packages/partners')
try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { buildHandoff, HANDOFF_BUDGET } = await import('../packages/partners/core/engine/handoff.js')
  const { codedToolMessage, partnerTools } = await import('../packages/partners/core/engine/tools.js')
  const { composePartnerPrompt, partnerPromptBlocks, partnerPromptParts } = await import('../packages/partners/core/engine/prompt.js')
  const { assertEngine } = await import('../packages/partners/core/engine/interface.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')

  // Handoff: an over-budget history fits the budget, the newest turn is word
  // for word, older turns become one line each, and no model is involved.
  const at = index => Date.UTC(2026, 10, 1, 8, index)
  const history = []
  for (let index = 0; index < 200; index += 1) {
    history.push({ role: 'user', content: { text: `第 ${index} 轮问题：${'问'.repeat(200)}` }, createdAt: at(index) })
    history.push({ role: 'thinking', content: { text: '内部推理不进交接' }, createdAt: at(index) })
    history.push({ role: 'assistant', content: { text: `第 ${index} 轮回答：${'答'.repeat(300)}` }, createdAt: at(index) })
  }
  const lastUser = `最后一轮的完整问题，不能删改一个字：${'末'.repeat(1500)}`
  const lastReply = `最后一轮的完整回答：${'尾'.repeat(1500)}`
  history.push({ role: 'user', content: { text: lastUser }, createdAt: at(70) }, { role: 'tool_use', content: { name: 'memory_list', arguments: '{}' }, createdAt: at(70) },
    { role: 'tool_result', content: { text: '{"entries":[]}', isError: false }, createdAt: at(70) }, { role: 'assistant', content: { text: lastReply }, createdAt: at(70) })
  history.push({ role: 'agent_switch', content: { handoff: '旧交接全文不进新交接' }, createdAt: at(71) })
  const historyChars = history.reduce((sum, row) => sum + (row.content.text?.length ?? 0), 0)
  assert.ok(historyChars > HANDOFF_BUDGET, `history fixture has ${historyChars} characters`)
  const handoff = buildHandoff(history, { reason: 'context-overflow' })
  assert.ok(handoff.text.length <= HANDOFF_BUDGET, `handoff has ${handoff.text.length} characters`)
  assert.ok(handoff.text.includes(lastUser) && handoff.text.includes(lastReply), 'the newest turn is verbatim')
  assert.ok(handoff.text.includes('（调用工具 memory_list {}）'))
  assert.ok(handoff.digestTurns > 0 && handoff.omittedTurns > 0 && handoff.verbatimTurns >= 1, JSON.stringify({ ...handoff, text: undefined }))
  assert.ok(handoff.text.includes('history_search'))
  assert.doesNotMatch(handoff.text, /内部推理不进交接|旧交接全文不进新交接/)
  assert.match(handoff.text, /第 0 轮问题|另有 \d+ 轮更早的对话未列出/)
  assert.equal(buildHandoff([], { reason: 'migration' }).turns, 0)

  // Budget boundaries. Headings, the count of omitted turns and the cut marker
  // all count. The newest turn stays word for word while it fits beside the
  // header and the shortest mention of the older turns; past that only its
  // middle is cut and the handoff fills the budget exactly.
  const ask = (index, text) => ({ role: 'user', content: { text }, createdAt: at(index) })
  const exchange = index => [ask(index, `早先的问题 ${index}`), { role: 'assistant', content: { text: `早先的回答 ${index}` }, createdAt: at(index) }]
  const olderTurns = count => Array.from({ length: count }, (_, index) => exchange(index)).flat()
  const wellFormed = text => text.length <= HANDOFF_BUDGET && text.isWellFormed()
  for (const older of [0, 1, 3, 4, 50]) {
    let largestVerbatim = null
    let cutFrom = null
    for (let size = HANDOFF_BUDGET - 600; size <= HANDOFF_BUDGET + 200; size += 1) {
      const newest = `开头${'长'.repeat(size - 4)}结尾`
      const { text, omittedTurns } = buildHandoff([...olderTurns(older), ask(90, newest)], { reason: 'context-overflow' })
      const label = `${older} older turns, newest turn of ${size}: ${text.length}`
      assert.ok(wellFormed(text) && text.includes('开头') && text.includes('结尾'), label)
      if (older) assert.ok(omittedTurns === 0 || text.includes(`另有 ${omittedTurns} 轮更早的对话未列出`), label)
      if (text.includes(newest)) {
        assert.equal(cutFrom, null, `the newest turn stays verbatim up to one threshold (${label})`)
        largestVerbatim = size
      } else {
        cutFrom ??= size
        assert.ok(text.includes('中间省略') && text.length === HANDOFF_BUDGET, `a cut newest turn fills the budget (${label})`)
      }
    }
    assert.ok(largestVerbatim !== null && cutFrom === largestVerbatim + 1, `${older} older turns: verbatim up to ${largestVerbatim}, cut from ${cutFrom}`)
    const atThreshold = buildHandoff([...olderTurns(older), ask(90, `开头${'长'.repeat(largestVerbatim - 4)}结尾`)], { reason: 'context-overflow' })
    assert.equal(atThreshold.text.length, HANDOFF_BUDGET, `the largest verbatim newest turn lands exactly on the budget (${older} older turns)`)
  }
  for (const [older, size] of [[1, 30000], [50, 30000], [50, 15900]]) {
    const { text } = buildHandoff([...olderTurns(older), ask(90, `开头${'x'.repeat(size)}结尾`), { role: 'assistant', content: { text: 'ok' }, createdAt: at(90) }], { reason: 'context-overflow' })
    assert.ok(wellFormed(text) && text.includes('另有') && text.includes('中间省略'), `${older} older turns and a newest turn of ${size}: ${text.length}`)
  }
  // Lengths are UTF-16 units, an upper bound of the characters however they are counted; no cut splits a surrogate pair.
  for (const filler of ['😀', 'a😀']) {
    const { text } = buildHandoff([...olderTurns(50), ask(90, filler.repeat(20000))], { reason: 'compact' })
    assert.ok(wellFormed(text), `surrogate pairs (${filler}): ${text.length}`)
  }
  // Random histories in which every part may be at or beyond its own limit.
  let seed = 20261105
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const sizes = [0, 1, 50, 119, 120, 121, 159, 161, 2000, 5300, 15800, 16000, 30000]
  const pick = () => sizes[Math.floor(random() * sizes.length)]
  for (let round = 0; round < 200; round += 1) {
    const rows = []
    const count = Math.floor(random() * 30)
    for (let index = 0; index <= count; index += 1) {
      const filler = random() < 0.2 ? '😀' : '字'
      rows.push(ask(index, `问${index}：${filler.repeat(pick())}`))
      if (random() < 0.3) rows.push({ role: 'tool_use', content: { name: 'memory_list', arguments: `{"q":"${filler.repeat(pick())}"}` }, createdAt: at(index) })
      if (random() < 0.8) rows.push({ role: 'assistant', content: { text: `答${index}：${filler.repeat(pick())}` }, createdAt: at(index) })
    }
    const { text } = buildHandoff(rows, { reason: 'compact' })
    assert.ok(wellFormed(text) && text.includes(`问${count}：`), `random history ${round}: ${text.length}`)
  }
  assert.throws(() => buildHandoff(history, { reason: 'unknown' }), /unknown handoff reason/)
  assert.throws(() => buildHandoff(history, { reason: 'compact', subject: 'unknown' }), /unknown handoff subject/)
  const partnerHandoff = buildHandoff(history, { reason: 'engine-switch' }).text
  const taskHandoff = buildHandoff(history, { reason: 'engine-switch', subject: 'task' }).text
  assert.ok(partnerHandoff.includes('这条主任务') && partnerHandoff.includes('history_search') && partnerHandoff.includes('### 伙伴'), 'a partner\'s handoff points at her history tool')
  assert.ok(taskHandoff.includes('这个任务') && taskHandoff.includes('### 助手') && !/history_search|主任务|伙伴/.test(taskHandoff), 'a task\'s handoff names no partner or partner tool')

  // Partner tools are bound to one partner: neither memory nor history of another partner is reachable.
  const registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const a = registry.create({ name: 'hx-test-甲' })
  const b = registry.create({ name: 'hx-test-乙' })
  const toolsOf = id => Object.fromEntries(partnerTools(registry, id, () => {}).map(tool => [tool.name, tool]))
  const toolsA = toolsOf(a.id), toolsB = toolsOf(b.id)
  await toolsA.memory_write.execute({ type: 'user', name: 'color', title: 'hx-secret-A 喜欢蓝色', body: '用户说过最喜欢蓝色。' })
  assert.match(JSON.stringify(await toolsA.memory_list.execute({})), /hx-secret-A/)
  assert.doesNotMatch(JSON.stringify(await toolsB.memory_list.execute({})), /hx-secret-A/)
  await assert.rejects(toolsB.memory_read.execute({ filename: 'user_color.md' }), error => error.code === 'not-found')
  await assert.rejects(toolsB.memory_read.execute({ filename: `../${a.id}/memories/user_color.md` }), error => error.code === 'unsafe-path')
  await assert.rejects(toolsA.memory_write.execute({ type: 'user', name: 'x', title: 't', body: 'b', partnerId: b.id }), error => error.code === 'invalid-arguments')
  await assert.rejects(toolsA.history_search.execute({ query: 1 }), error => error.code === 'invalid-arguments')
  registry.appendMessage(a.canonicalSessionId, { role: 'user', content: { text: '很久以前提到过一只叫蓝鲸的猫' }, source: 'user' })
  registry.appendMessage(a.canonicalSessionId, { role: 'assistant', content: { text: '记下了，蓝鲸是你的猫。' }, source: 'dsh' })
  const hits = (await toolsA.history_search.execute({ query: '蓝鲸' })).hits
  assert.equal(hits.length, 2)
  assert.deepEqual((await toolsA.history_read.execute({ sessionId: hits[1].sessionId, seq: hits[1].seq, before: 0, after: 0 })).messages.map(m => m.text), ['很久以前提到过一只叫蓝鲸的猫'])
  assert.deepEqual((await toolsB.history_search.execute({ query: '蓝鲸' })).hits, [])
  await assert.rejects(toolsB.history_read.execute({ sessionId: a.canonicalSessionId, seq: 1 }), error => error.code === 'not-found')
  // What every engine shows the model of a refusal: the message and its stable code; other errors keep their own message.
  const refusal = await toolsB.memory_read.execute({ filename: 'user_color.md' }).catch(error => error)
  assert.equal(codedToolMessage(refusal), `${refusal.message}（not-found）`)
  assert.equal(codedToolMessage(Object.assign(new Error('raw'), { code: 'ENOENT' })), null)
  assert.equal(codedToolMessage(new Error('raw')), null)

  // The prompt holds this partner's SOUL and memory index, nothing of the other partner, and the user's profile, which both share.
  registry.user.update({ about: 'hx-user 住在上海' })
  const rules = { partnerPersona: 'RULE-PERSONA', partnerMemory: 'RULE-MEMORY', mainRules: 'RULE-MAIN-TASK' }
  const promptA = composePartnerPrompt(partnerPromptBlocks(partnerPromptParts(registry, a.id, a.canonicalSessionId), rules))
  const promptB = composePartnerPrompt(partnerPromptBlocks(partnerPromptParts(registry, b.id, b.canonicalSessionId), rules))
  assert.ok(promptA.persona.includes(registry.home(a.id).readSoul().trim()) && promptA.persona.includes('「hx-test-甲」') && promptA.persona.startsWith('RULE-PERSONA'))
  assert.ok(promptA.memory.includes('hx-secret-A') && promptA.memory.includes('hx-user 住在上海') && promptA.memory.startsWith('RULE-MEMORY'))
  assert.ok(promptB.memory.includes('hx-user 住在上海'))
  assert.doesNotMatch(promptB.persona + promptB.memory, /hx-secret-A|hx-test-甲/)
  // The user is called what they say, else what their account says; a file nobody can read counts as empty.
  registry.user.accountName = () => 'hx-账号名'
  assert.equal(registry.user.text(), '称呼用户为「hx-账号名」。\nhx-user 住在上海')
  assert.deepEqual(registry.user.update({ name: ' hx-小周\n' }), { name: 'hx-小周', about: 'hx-user 住在上海', accountName: 'hx-账号名' })
  assert.equal(registry.user.text(), '称呼用户为「hx-小周」。\nhx-user 住在上海')
  assert.throws(() => registry.user.update({ name: '长'.repeat(41) }), error => error.code === 'text-too-large')
  assert.equal(registry.user.read().name, 'hx-小周', 'a refused change leaves what was there')
  // The main assistant's rules belong to the default partner's canonical session only.
  assert.equal(promptA.mainRules, '', 'a custom partner gets no main-task rules')
  const main = registry.create({ name: 'hx-默认伙伴', kind: 'default' })
  assert.equal(composePartnerPrompt(partnerPromptBlocks(partnerPromptParts(registry, main.id, main.canonicalSessionId), rules)).mainRules, 'RULE-MAIN-TASK')
  const mainHistory = registry.linkNativeSession(main.id, { engine: 'dsh', engineSessionId: 'hx-old-native', routeKey: 'migrated:hx' })
  assert.equal(composePartnerPrompt(partnerPromptBlocks(partnerPromptParts(registry, main.id, mainHistory.id), rules)).mainRules, '', 'nor any other session of the default partner')

  // The input queue: idempotent by clientId, paused dispatch, and the user row written as the input leaves the queue.
  const session = a.canonicalSessionId
  assert.equal(registry.enqueueInput(session, { clientId: 'c1', content: { text: 'one' } }).duplicate, false)
  assert.equal(registry.enqueueInput(session, { clientId: 'c1', content: { text: 'one' } }).duplicate, true)
  registry.enqueueInput(session, { clientId: 'c2', content: { text: 'two' } })
  registry.setQueuePaused(session, true)
  const deliveries = []
  const deliver = delivery => deliveries.push(delivery)
  assert.equal(registry.dispatchInput(session, { deliver }), null)
  registry.setQueuePaused(session, false)
  const first = registry.dispatchInput(session, { engine: 'dsh', deliver })
  assert.equal(deliveries.at(-1).input.clientId, 'c1')
  assert.equal(first.message.clientId, 'c1')
  assert.equal(first.message.id, first.input.id, 'an input keeps its id in the timeline')
  assert.deepEqual(registry.queue(session).inputs.map(input => input.clientId), ['c2'])
  assert.equal(registry.enqueueInput(session, { clientId: 'c1', content: { text: 'one' } }).duplicate, true, 'a dispatched input is not queued again')
  registry.appendMessage(session, { role: 'agent_switch', content: { handoff: 'H' }, source: 'host' })
  assert.equal(registry.pendingHandoff(session).content.handoff, 'H')
  assert.throws(() => registry.dispatchInput(session, { deliver: () => { throw Error('hx engine refused') } }), /hx engine refused/)
  assert.deepEqual(registry.queue(session).inputs.map(input => input.clientId), ['c2'], 'a failed delivery leaves the input queued')
  assert.equal(registry.findMessage(session, 'c2'), null)
  assert.equal(registry.pendingHandoff(session).content.handoff, 'H', 'a failed delivery leaves the handoff owed')
  assert.equal(registry.dispatchInput(session, { deliver }).input.clientId, 'c2')
  assert.equal(registry.pendingHandoff(session), null, 'the input after a rebuild settles the handoff')

  // A rebuilt engine handle keeps the product session; the old native session becomes a history session.
  registry.setEngineHandle(session, { engine: 'dsh', engineSessionId: 'native-1', route: { engine: 'dsh' } })
  const { historySessionId } = registry.replaceEngineHandle(session, { engine: 'dsh', engineSessionId: 'native-2' })
  assert.equal(registry.session(session).engineSessionId, 'native-2')
  assert.equal(registry.get(a.id).canonicalSessionId, session)
  assert.deepEqual([registry.session(historySessionId).role, registry.session(historySessionId).engineSessionId], ['history', 'native-1'])

  // Canonical recovery: only a lost canonical session is replaced, and racing processes create one replacement.
  assert.equal(registry.restoreCanonical(a.id).restored, false)
  const c = registry.create({ name: 'hx-test-丙' })
  registry.db.run('DELETE FROM partner_session_links WHERE partner_id = ? AND role = ?', c.id, 'canonical')
  assert.equal(registry.get(c.id).canonicalSessionId, null)
  registry.close()
  const registryUrl = new URL('../packages/partners/core/partners/registry.js', import.meta.url).href
  const root = join(isolation.pluginsHome, 'assistant')
  const source = `const { PartnerRegistry } = await import(${JSON.stringify(registryUrl)})
const registry = new PartnerRegistry(${JSON.stringify(root)})
process.stdout.write('ready\\n')
process.stdin.once('data', () => {
  const { session, restored } = registry.restoreCanonical(${JSON.stringify(c.id)})
  process.stdout.write(JSON.stringify({ id: session.id, restored }) + '\\n')
  registry.close()
})`
  const racers = Array.from({ length: 4 }, () => spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: ['pipe', 'pipe', 'inherit'] }))
  const outputs = racers.map(child => new Promise((resolve, reject) => {
    let out = ''
    child.stdout.on('data', chunk => { out += chunk; if (out.startsWith('ready\n') && !child.started) { child.started = true; child.emit('ready') } })
    child.once('exit', code => (code === 0 ? resolve(JSON.parse(out.split('\n')[1])) : reject(Error(`racer exited ${code}`))))
  }))
  await Promise.all(racers.map(child => new Promise(resolve => child.once('ready', resolve))))
  for (const child of racers) child.stdin.end('go\n')
  const results = await Promise.all(outputs)
  assert.equal(new Set(results.map(result => result.id)).size, 1, JSON.stringify(results))
  assert.equal(results.filter(result => result.restored).length, 1, JSON.stringify(results))
  const reopened = new PartnerRegistry(root)
  assert.equal(reopened.get(c.id).canonicalSessionId, results[0].id)
  assert.equal(reopened.sessions(c.id).filter(row => row.role === 'canonical').length, 1)
  reopened.close()

  const engineMethods = { start() {}, resume() {}, catalog() {}, describeModel() {}, workModes() {}, permissionModes() {}, sharedSkills() {}, completeText() {} }
  assert.throws(() => assertEngine({ id: 'x', ...engineMethods, capabilities: { steer: true } }), /capability imageInput/)
  assert.throws(() => assertEngine({ id: 'x', start() {}, resume() {}, capabilities: { steer: true, imageInput: true, nativeCompaction: true, nativeSubagents: true, mcp: true, plan: false } }), /lacks catalog\(\)/)

  // The conductor on an engine whose delivery fails: nothing is handed over,
  // the input waits first in a held queue with its handoff still owed and
  // primed on the engine, the failure is on the timeline, and resuming
  // delivers the input into the turn that takes the handoff.
  const conductorRegistry = new PartnerRegistry(root)
  let refuse = true
  const sent = []
  const primed = []
  const fakeEngine = {
    id: 'hx-fake',
    capabilities: { steer: false, imageInput: false, nativeCompaction: false, nativeSubagents: false, mcp: false, plan: false },
    async start() {
      return {
        id: randomUUID(), running: false,
        send(input) { if (refuse) throw Error('hx engine refused'); sent.push(input) },
        prime(context) { primed.push(context) },
        steer() {}, interrupt() {}, respond() {}, refresh() {}, whenIdle: async () => {}, close: async () => {},
      }
    },
    async resume() { throw Error('a migrated session has no native session to resume') },
    catalog: async () => ({ sources: [], fallback: { provider: 'hx-source', model: 'hx-model' }, failures: [] }),
    describeModel: async () => ({ efforts: [] }),
    workModes: async () => [],
    permissionModes: async () => ['ask'],
    sharedSkills: async () => [],
    completeText: async () => '',
    auxiliaryDefault: null,
  }
  const conductor = new PartnerConductor({ registry: conductorRegistry, engines: [fakeEngine], defaultRoute: { engine: 'hx-fake' }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: () => {} })
  const migrated = conductorRegistry.create({ name: 'hx-test-投递' })
  conductorRegistry.appendMessage(migrated.canonicalSessionId, { role: 'user', content: { text: 'hx-迁移前的问题' }, source: 'user' })
  await conductor.send(migrated.id, { text: 'hx-投递失败的一条', clientId: 'hx-refused' })
  const held = conductor.queue(migrated.id)
  assert.deepEqual([held.paused, held.inputs.map(input => input.clientId)], [true, ['hx-refused']])
  assert.equal(conductorRegistry.findMessage(migrated.canonicalSessionId, 'hx-refused'), null)
  assert.ok(conductorRegistry.pendingHandoff(migrated.canonicalSessionId)?.content.handoff.includes('hx-迁移前的问题'))
  const failure = conductorRegistry.messages(migrated.canonicalSessionId).at(-1)
  assert.deepEqual([failure.role, failure.content.kind, failure.content.clientId], ['error', 'send-failed', 'hx-refused'])
  refuse = false
  await conductor.resumeQueue(migrated.id)
  assert.deepEqual(sent.map(input => input.clientId), ['hx-refused'])
  assert.deepEqual(primed.map(context => context.includes('hx-迁移前的问题')), [true], 'the handoff is primed once, when the native session starts')
  assert.ok(conductorRegistry.findMessage(migrated.canonicalSessionId, 'hx-refused'))
  assert.equal(conductorRegistry.pendingHandoff(migrated.canonicalSessionId), null)
  await conductor.close()
  conductorRegistry.close()

  // Boundary: apart from the two readers of a DSH session log no file of the package calls ctx.agents, DSH session events,
  // approval or question services; core/ imports no DSH or Cordis package; the engine contract names no DSH type.
  const files = directory => readdirSync(directory, { recursive: true }).filter(name => name.endsWith('.js')).map(name => join(directory, name))
  const outsideAdapter = files(pkg).filter(file => !['context.js', 'session-events.js'].includes(relative(pkg, file)) && !relative(pkg, file).startsWith('node_modules/'))
  assert.ok(outsideAdapter.length > 10, 'core files were found')
  const dshCalls = /\bctx\.agents\b|\.agents\.(?:create|resume|get)\(|sessionController|snapshotEvents|session\/event|agent\/(?:pre-step|status|assistant-stream)|approval\/request|user-questions\/request|\buserApproval\b|\buserQuestions\b|\.approval\.request|['"](?:user|assistant)\/message['"]|tool\/result/
  for (const file of outsideAdapter) assert.doesNotMatch(readFileSync(file, 'utf8'), dshCalls, relative(pkg, file))
  for (const file of files(join(pkg, 'core'))) {
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(/(?<!['"])\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      assert.ok(specifier.startsWith('node:') || specifier.startsWith('.') || specifier === 'js-yaml', `${relative(pkg, file)} imports ${specifier}`)
    }
  }
  assert.doesNotMatch(readFileSync(join(pkg, 'core/engine/interface.js'), 'utf8'), /DeepSeek|deepseek|@deepseek-ai|cordis|SessionEvent|AgentHandle|UserMessage|LlmCallConfig|Agent preset|dsh-/)

  console.log('partner core passed: handoff budget, verbatim newest turn and digest, partner-bound memory and history tools, prompt sources, idempotent queue with paused dispatch, the handoff primed on the new native session, failed delivery leaving input and handoff in place, history kept on rebuild, single canonical replacement across racing processes, engine contract and adapter boundary')
} finally { isolation.remove() }
