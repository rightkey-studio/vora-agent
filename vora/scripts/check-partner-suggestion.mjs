import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

// The thinking suggestion: which turns get one, what the model is asked, how
// failures and late answers are dropped, on the real partner store, conductor
// and RPC over a scripted engine.
const isolation = createCheckEnvironment('check-partner-suggestion')
const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
async function until(predicate, label, ms = 5000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
    await settle(10)
  }
}

try {
  const { PartnerRegistry } = await import('../packages/partners/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/partners/core/engine/conductor.js')
  const { PartnerFeed } = await import('../packages/partners/core/engine/feed.js')
  const { PartnerSettings } = await import('../packages/partners/core/engine/settings.js')
  const { ModelPicks } = await import('../packages/partners/core/engine/model-picks.js')
  const { DefaultModelChoice } = await import('../packages/partners/core/engine/default-model.js')
  const { LastChoice } = await import('../packages/partners/core/engine/last-choice.js')
  const { EngineError } = await import('../packages/partners/core/engine/interface.js')
  const { PartnerSuggestions, normalizeSuggestion, suggestionContext, suggestionPrompt, SUGGESTION_MAX_TOKENS } = await import('../packages/partners/core/engine/suggestion.js')
  const { createPartnerRpc } = await import('../packages/partners/partner-rpc.js')
  const { resolveAssistantSettings } = await import('../packages/partners/config.js')

  // The switch is on unless the user turns it off, and only a boolean turns it.
  assert.equal(resolveAssistantSettings({}).thinkingSuggestions, true)
  assert.equal(resolveAssistantSettings({ assistant: { thinkingSuggestions: false } }).thinkingSuggestions, false)
  assert.throws(() => resolveAssistantSettings({ assistant: { thinkingSuggestions: 'no' } }), /布尔值/)

  // The material: the last three exchanges of words only, a long reply keeping
  // its start and more of its end, a long question its start, all within budget.
  const row = (role, text) => ({ role, content: { text } })
  const reply = `开头${'中'.repeat(1000)}结尾的问题？`
  const context = suggestionContext([row('user', '最早的问题'), row('assistant', '最早的回答'), row('tool_use', '工具'), row('user', '问'.repeat(500)), row('assistant', reply), row('user', '<b>&'), row('thinking', '想'), row('assistant', '好'), row('user', '再问'), row('assistant', '')])
  const lines = context.split('\n')
  assert.equal(lines.some(line => line.includes('最早')), false, 'only the last three exchanges are read')
  assert.equal(lines.some(line => /工具|想/.test(line)), false, 'tools and thinking are not words of the conversation')
  assert.equal(lines[0], `User: ${'问'.repeat(400)}`, 'a long question keeps its start')
  assert.equal(lines[1], `Assistant: ${reply.slice(0, 240)} … ${reply.slice(-360)}`, 'a long reply keeps 40% of its start and 60% of its end')
  assert.equal(lines.at(-1), 'User: 再问', 'an empty reply adds no line')
  assert.ok(suggestionContext(Array.from({ length: 6 }, (_, i) => row(i % 2 ? 'assistant' : 'user', `${i}${'字'.repeat(700)}`))).length <= 2000, 'the material stays within its budget')
  const { system, prompt } = suggestionPrompt(context, '/tmp/<hx>')
  assert.match(system, /Simplified Chinese/)
  assert.match(system, /under 140 characters/)
  assert.match(prompt, /Current working directory: \/tmp\/&lt;hx&gt;/)
  assert.match(prompt, /User: &lt;b&gt;&amp;/, 'the conversation is quoted as data')
  assert.match(prompt, /<recent_conversation>\n[\s\S]+\n<\/recent_conversation>/)

  // The answer: one line, its wrapping quotes or label taken off, at most 140 characters.
  assert.equal(normalizeSuggestion('「把测试补上」'), '把测试补上')
  assert.equal(normalizeSuggestion('建议：继续'), '继续')
  assert.equal(normalizeSuggestion('第一行\n第二行'), null)
  assert.equal(normalizeSuggestion('   '), null)
  assert.equal([...normalizeSuggestion('长'.repeat(300))].length, 140)
  assert.equal(normalizeSuggestion('长'.repeat(600)), null, 'an essay is not a suggestion')

  const registry = new PartnerRegistry(join(isolation.pluginsHome, 'assistant'))
  const engine = scriptedEngine()
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '' }), report: () => {} })
  const feed = new PartnerFeed(conductor, { holdMs: 40 })
  let enabled = true
  const delays = []
  const suggestions = new PartnerSuggestions({ conductor, enabled: () => enabled, delay: async ms => { delays.push(ms) } })
  const settings = new PartnerSettings({ registry, conductor, picks: new ModelPicks(join(registry.root, 'model-picks.json')), defaultChoice: new DefaultModelChoice(join(registry.root, 'default-model.json')), lastChoice: new LastChoice(join(registry.root, 'last-choice.json')) })
  const rpc = createPartnerRpc({ registry, conductor, feed, settings, suggestions })

  const partner = registry.create({ name: 'hx-test-建议' })
  let turn = 0
  // One turn of the partner, ended with `outcome`; returns the engine handle.
  async function turnOf(outcome = 'completed', words = `第 ${turn + 1} 个问题`) {
    turn += 1
    const previous = engine.handles.at(-1)
    const count = previous?.sent.length ?? 0
    await conductor.send(partner.id, { text: words, clientId: `hx-q${turn}` })
    await until(() => {
      const current = engine.handles.at(-1)
      return current && (current === previous ? current.sent.length > count : current.sent.length > 0)
    }, 'the input reaching the engine')
    const handle = engine.handles.at(-1)
    handle.emit({ type: 'message', clientId: `hx-a${turn}`, role: 'assistant', content: { text: `第 ${turn} 个回答，要我接着做吗？` } })
    if (outcome) handle.finish(outcome)
    return handle
  }

  // A turn that ended normally gets one suggestion; every ask for it shares one request.
  await turnOf()
  const revision = conductor.completedRevision(partner.id)
  assert.equal(revision, registry.messages(partner.canonicalSessionId).at(-1).seq, 'the revision is the newest row')
  const [first, second] = await Promise.all([rpc('partners/suggestion', { chatId: partner.id }), suggestions.suggest(partner.id)])
  assert.deepEqual(first, { revision, text: '把这个改动的测试也补上' })
  assert.deepEqual(second, first)
  assert.deepEqual(await suggestions.suggest(partner.id), first, 'an answered turn is not asked again')
  assert.equal(engine.completions.length, 1, 'one model request per turn')
  const [request] = engine.completions
  assert.deepEqual(request.route, { engine: engine.id, provider: 'hx-source', model: 'hx-model-a' }, 'without a choice the engine default answers')
  assert.equal(request.maxTokens, SUGGESTION_MAX_TOKENS)
  assert.ok(request.signal instanceof AbortSignal, 'the request carries its deadline')
  assert.match(request.prompt, /User: 第 1 个问题\nAssistant: 第 1 个回答，要我接着做吗？/)
  assert.match(request.prompt, new RegExp(`Current working directory: ${registry.home(partner.id).workspace.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  await assert.rejects(rpc('partners/suggestion', { chatId: partner.id, revision: 1 }), error => error.code === 'bad-request', 'the endpoint takes the partner only')

  // The quick model: the engine default until the partner chooses one an engine
  // lists; a choice starts on the low effort where it has one and answers from then on.
  const versionBefore = registry.get(partner.id).version
  assert.deepEqual(await rpc('partners/quick-model', { partnerId: partner.id }).then(value => [value.enabled, value.route, value.chosen, value.available, value.name]),
    [false, { engine: engine.id, provider: 'hx-source', model: 'hx-model-a' }, false, true, '桩模型甲'])
  await assert.rejects(rpc('partners/quick-model/set', { partnerId: partner.id, route: { engine: engine.id, provider: 'hx-source', model: 'hx-missing' } }), error => error.code === 'invalid-route')
  await assert.rejects(rpc('partners/quick-model/set', { partnerId: partner.id, route: { engine: engine.id, provider: 'hx-source' } }), error => error.code === 'bad-request')
  await assert.rejects(rpc('partners/quick-model/set', { partnerId: partner.id, route: { engine: engine.id, provider: '', model: 'hx-model-b' } }), error => error.code === 'bad-request')
  const chosen = await rpc('partners/quick-model/set', { partnerId: partner.id, route: { engine: engine.id, provider: 'hx-source', model: 'hx-model-b' } })
  assert.deepEqual([chosen.chosen, chosen.route], [true, { engine: engine.id, provider: 'hx-source', model: 'hx-model-b', reasoningEffort: 'low' }])
  assert.deepEqual(registry.capabilities(partner.id).quick, { enabled: false, route: chosen.route })
  assert.equal(registry.get(partner.id).version, versionBefore + 1, 'the choice is a profile version')
  assert.equal(conductor.routeFor(registry.session(partner.canonicalSessionId)).model, undefined, 'the partner chain is untouched')
  // A model its source stopped listing is shown as unavailable; asking it fails silently.
  const realCatalog = engine.catalog
  engine.catalog = async () => ({ ...(await realCatalog()), sources: [{ id: 'hx-source', name: '桩来源', models: [{ id: 'hx-model-a', name: '桩模型甲' }] }] })
  assert.deepEqual(await rpc('partners/quick-model', { partnerId: partner.id }).then(value => [value.available, value.name]), [false, 'hx-model-b'])
  engine.catalog = realCatalog

  // Anything after the turn ends it: a host note, a new input, a running turn.
  const note = registry.appendMessage(partner.canonicalSessionId, { role: 'notice', source: 'host', content: { kind: 'model-change', model: 'hx' } })
  assert.equal(conductor.completedRevision(partner.id), null, `a row after the turn (seq ${note.seq}) ends its suggestion`)
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null })

  // Turns that did not end normally get none, and no request is made.
  const asked = () => engine.completions.length
  const before = asked()
  await turnOf('interrupted')
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'a stopped turn')
  await turnOf('error')
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'a failed turn')
  await turnOf('rejected')
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'a refused turn')
  const running = await turnOf(null)
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'a turn still running')
  running.emit({ type: 'interaction', interaction: { id: 'hx-ask', kind: 'question', questions: [] } })
  running.finish()
  assert.equal(conductor.completedRevision(partner.id), null, 'a decision still waiting')
  running.respond('hx-ask', { answers: [] })
  assert.equal(conductor.completedRevision(partner.id), null, 'its settled row came after the turn')
  assert.equal(asked(), before, 'ineligible turns cost nothing')

  // An input about to go ends it; one held in a stopped queue does not.
  await turnOf()
  const handle = engine.handles.at(-1)
  const sentBefore = handle.sent.length
  handle.running = true
  await conductor.send(partner.id, { text: '排队的', clientId: 'hx-queued' })
  handle.running = false
  assert.equal(registry.queue(partner.canonicalSessionId).inputs.length, 1)
  assert.equal(conductor.completedRevision(partner.id), null, 'a queued input about to go')
  conductor.setPaused(partner.canonicalSessionId, true)
  assert.notEqual(conductor.completedRevision(partner.id), null, 'a held queue leaves the turn current')
  conductor.removeQueued(partner.id, registry.queue(partner.canonicalSessionId).inputs[0].id)
  conductor.setPaused(partner.canonicalSessionId, false)
  assert.equal(handle.sent.length, sentBefore)

  // The switch off asks nothing.
  enabled = false
  const asking = asked()
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null })
  assert.equal(asked(), asking)
  enabled = true

  // A paused partner cannot take the suggestion.
  registry.setStatus(partner.id, 'paused')
  assert.equal(conductor.completedRevision(partner.id), null, 'a paused partner')
  registry.setStatus(partner.id, 'active')

  // A late answer: the user wrote meanwhile, so the answer for the old turn is dropped.
  let answer
  engine.reply = () => new Promise(resolve => { answer = resolve })
  const late = suggestions.suggest(partner.id)
  await until(() => answer, 'the request in flight')
  await turnOf(null, '先发了别的')
  answer('过期的建议')
  assert.deepEqual(await late, { revision: null, text: null }, 'an answer for a turn that is over is dropped')
  engine.handles.at(-1).finish()

  // Failures are silent; only a transient one is tried once more, after a pause.
  const failing = (...errors) => {
    engine.reply = async () => {
      const error = errors.shift()
      if (error) throw error
      return '重试后的建议'
    }
  }
  failing(Object.assign(new EngineError('request-failed', '忙'), { failure: { code: 'API', status: 503 } }))
  assert.equal((await suggestions.suggest(partner.id)).text, '重试后的建议', 'a busy provider is tried once more')
  assert.deepEqual(delays, [1500])
  for (const [error, label] of [
    [Object.assign(new EngineError('request-failed', '鉴权'), { failure: { code: 'AUTH', status: 401 } }), 'refused credentials'],
    [new EngineError('engine-unavailable', '没有引擎'), 'no engine'],
  ]) {
    await turnOf()
    const asking = asked()
    failing(error)
    assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, label)
    assert.equal(asked(), asking + 1, `${label} is not tried again`)
  }
  await turnOf()
  failing(new EngineError('empty-response', '空'), new EngineError('empty-response', '空'))
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'twice empty is no suggestion')
  await turnOf()
  failing(new DOMException('超时', 'TimeoutError'))
  assert.equal((await suggestions.suggest(partner.id)).text, '重试后的建议', 'a timeout is tried once more')
  await turnOf()
  engine.reply = async () => '第一行\n第二行'
  assert.deepEqual(await suggestions.suggest(partner.id), { revision: null, text: null }, 'an unusable answer is no suggestion')

  // Later requests use the chosen model; an engine without a default uses the model the chat runs on, and one that lists nothing has none.
  assert.equal(engine.completions.at(-1).route.model, 'hx-model-b', 'the chosen quick model answers')
  const bare = registry.create({ name: 'hx-test-无默认' })
  const defaultBefore = engine.auxiliaryDefault
  engine.auxiliaryDefault = null
  assert.deepEqual(await conductor.quickRoute(bare.id).then(value => [value.route.model, value.available]), ['hx-model-a', true])
  engine.catalog = async () => ({ sources: [], fallback: null, failures: [] })
  await assert.rejects(conductor.completeText(bare.id, { system: '', prompt: '', maxTokens: 1, signal: AbortSignal.timeout(1000) }), error => error.code === 'model-unavailable')
  engine.catalog = realCatalog
  engine.auxiliaryDefault = defaultBefore

  engine.reply = async () => '把这个改动的测试也补上'
  await turnOf()

  feed.close()
  await conductor.close()
  registry.close()
  console.log('partner suggestion passed: on by default with a boolean switch, the last three exchanges cut as Cindy cuts them and quoted as data, one-line answers, the engine default auxiliary model until the partner chooses a listed one (a profile version that leaves the chain alone, unlisted ones shown unavailable), one request per completed turn shared by every ask, none after a stopped, failed, refused or running turn, a waiting decision, a queued input, a paused partner or the switch off, a late answer dropped, one retry for busy, timed-out or empty answers only')
} finally { isolation.remove() }
