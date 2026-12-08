import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { createCheckEnvironment } from './isolated-environment.mjs'
import { installDom } from './partner-settings-client.mjs'
import { scriptedEngine } from './partner-scripted-engine.mjs'

const NO_SHORTCUTS = Object.freeze([])

// The thinking suggestion: which turns get one, what the model is asked, how
// failures and late answers are dropped, and the composer that shows it, on
// the real partner store, conductor, RPC and generated client bundle over a
// scripted engine.
const isolation = createCheckEnvironment('check-partner-suggestion')
const require = createRequire(import.meta.url)
const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms))
async function until(predicate, label, ms = 5000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > ms) throw Error(`timed out waiting for ${label}`)
    await settle(10)
  }
}

try {
  const { PartnerRegistry } = await import('../packages/dsh-assistant/core/partners/registry.js')
  const { PartnerConductor } = await import('../packages/dsh-assistant/core/engine/conductor.js')
  const { PartnerFeed } = await import('../packages/dsh-assistant/core/engine/feed.js')
  const { PartnerSettings } = await import('../packages/dsh-assistant/core/engine/settings.js')
  const { ModelPicks } = await import('../packages/dsh-assistant/core/engine/model-picks.js')
  const { EngineError } = await import('../packages/dsh-assistant/core/engine/interface.js')
  const { PartnerSuggestions, normalizeSuggestion, suggestionContext, suggestionPrompt, SUGGESTION_MAX_TOKENS } = await import('../packages/dsh-assistant/core/engine/suggestion.js')
  const { createPartnerRpc } = await import('../packages/dsh-assistant/dsh/partner-rpc.js')
  const { resolveAssistantSettings } = await import('../packages/dsh-assistant/dsh/config.js')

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
  const settings = new PartnerSettings({ registry, conductor, picks: new ModelPicks(join(registry.root, 'model-picks.json')) })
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
  const [first, second] = await Promise.all([rpc('partners/suggestion', { partnerId: partner.id }), suggestions.suggest(partner.id)])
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
  await assert.rejects(rpc('partners/suggestion', { partnerId: partner.id, revision: 1 }), error => error.code === 'bad-request', 'the endpoint takes the partner only')

  // The auxiliary model: the engine default until the partner chooses one the
  // engine lists; the choice is stored without an effort and answers from then on.
  const versionBefore = registry.get(partner.id).version
  assert.deepEqual(await rpc('partners/auxiliary-model', { partnerId: partner.id }).then(value => [value.route, value.available, value.name]),
    [{ engine: engine.id, provider: 'hx-source', model: 'hx-model-a', chosen: false }, true, '桩模型甲'])
  await assert.rejects(rpc('partners/auxiliary-model/set', { partnerId: partner.id, provider: 'hx-source', model: 'hx-missing' }), /当前不可用/)
  await assert.rejects(rpc('partners/auxiliary-model/set', { partnerId: partner.id, provider: 'hx-source' }), error => error.code === 'bad-request')
  await assert.rejects(rpc('partners/auxiliary-model/set', { partnerId: partner.id, provider: '', model: 'hx-model-b' }), error => error.code === 'bad-request')
  const chosen = await rpc('partners/auxiliary-model/set', { partnerId: partner.id, provider: 'hx-source', model: 'hx-model-b' })
  assert.deepEqual(chosen.route, { engine: engine.id, provider: 'hx-source', model: 'hx-model-b', chosen: true })
  assert.deepEqual(registry.capabilities(partner.id).auxiliary, { engine: engine.id, provider: 'hx-source', model: 'hx-model-b' })
  assert.equal(registry.get(partner.id).version, versionBefore + 1, 'the choice is a profile version')
  assert.equal(conductor.routeFor(registry.session(partner.canonicalSessionId)).model, undefined, 'the partner chain is untouched')
  // A model its source stopped listing is shown as unavailable; asking it fails silently.
  const realCatalog = engine.catalog
  engine.catalog = async () => ({ ...(await realCatalog()), sources: [{ id: 'hx-source', name: '桩来源', models: [{ id: 'hx-model-a', name: '桩模型甲' }] }] })
  assert.deepEqual(await rpc('partners/auxiliary-model', { partnerId: partner.id }).then(value => [value.available, value.name]), [false, 'hx-model-b'])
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

  // Later requests use the chosen model; an engine without a default and no choice has none.
  assert.equal(engine.completions.at(-1).route.model, 'hx-model-b', 'the chosen auxiliary model answers')
  const bare = registry.create({ name: 'hx-test-无默认' })
  const defaultBefore = engine.auxiliaryDefault
  engine.auxiliaryDefault = null
  assert.equal(conductor.auxiliaryRoute(bare.id), null)
  await assert.rejects(conductor.completeText(bare.id, { system: '', prompt: '', maxTokens: 1, signal: AbortSignal.timeout(1000) }), /没有辅助模型/)
  engine.auxiliaryDefault = defaultBefore

  engine.reply = async () => '把这个改动的测试也补上'
  await turnOf()

  // The composer, as the user meets it.
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://127.0.0.1:19431/', pretendToBeVisual: true })
  installDom(dom)
  const React = require('react')
  const { createRoot } = require('react-dom/client')
  const h = React.createElement
  const act = async action => { await action(); await settle(10) }
  const calls = []
  const connection = {
    rpc: {
      async call(_channel, endpoint, payload, signal) {
        calls.push(endpoint)
        if (!endpoint.startsWith('partners/')) {
          const values = { 'pins/list': { workspaceIds: [] }, 'navigation/get': { collapsed: { partners: false, apps: false } } }
          return { ok: true, value: values[endpoint] ?? {} }
        }
        try { return { ok: true, value: await rpc(endpoint, structuredClone(payload), signal) } } catch (error) { return { ok: false, error: { code: error.code ?? 'error', message: error.message, details: {} } } }
      },
    },
  }
  const registrations = []
  const disposers = []
  const scope = {
    connection,
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {}, current: null }), subscribe: () => () => {} }, refresh: async () => {} },
    workspaces: { list: { getSnapshot: () => ({ items: [], phase: 'ready' }), subscribe: () => () => {} } },
    layout: { beginNavigation: () => new AbortController().signal, selectPanel() {} },
    shortcuts: { catalog: { subscribe: () => () => {}, getSnapshot: () => NO_SHORTCUTS } },
    locale: { bind: () => key => key },
    remote: { session: {}, agentPresets: {} },
    slots: {
      entries: () => [],
      subscribe: () => () => {},
      inject(name, install) { if (name === 'main') [...install()] },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    get: () => undefined,
    effect(register) { disposers.push(register()) },
  }
  let definition
  dom.window.__ModuleLoader__ = { load(value) { definition = value } }
  new Function('window', readFileSync(new URL('../packages/dsh-assistant/dsh/client.js', import.meta.url), 'utf8'))(dom.window)
  const primitives = { MarkdownText: props => h('div', null, props.text), Tooltip: props => props.children, Menu: () => null, Modal: () => null, Toast: () => null }
  definition.factory(name => (name === '@deepseek-ai/dsh-client-ui-primitives' ? primitives : require(name))).apply({ provide() {}, inject(_names, activate) { activate(scope) } })
  const panel = registrations.find(entry => entry.options.name === 'main' && entry.options.key === 'assistant-partner')
  const $ = selector => document.querySelector(selector)
  const root = createRoot(document.getElementById('app'))
  try {
    await act(async () => root.render(h(panel.component)))
    await until(() => $('.pc-suggestion'), 'the suggestion of the finished turn')
    const input = $('.pc-input')
    const shown = () => $('.pc-suggestion-text')?.textContent ?? null
    assert.equal(shown(), '把这个改动的测试也补上')
    assert.equal(input.value, '', 'the suggestion is not part of the draft')
    assert.equal(input.getAttribute('placeholder'), '', 'it stands where the placeholder was')
    assert.equal($('.pc-suggestion-key').textContent, 'Tab')
    assert.equal($('.pc-suggestion-key').getAttribute('aria-label'), 'Tab 填入建议：把这个改动的测试也补上', 'the name starts with the key it shows')
    assert.equal($('.pc-composer-main').dataset.mode, 'call', 'the main button stays the voice call')
    assert.equal(calls.filter(name => name === 'partners/suggestion').length, 1)
    // The text sits over the toolbar at all times: nothing folds when focus leaves for a menu.
    await until(() => $('.pc-composer-tools .pc-model-trigger[role="combobox"]'), 'the toolbar without focus')
    assert.equal($('.pc-composer').hasAttribute('data-open'), false)
    assert.equal($('.pc-composer [inert]'), null, 'no part of the composer is made inert')

    const type = text => act(async () => {
      input.focus()
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set.call(input, text)
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    const key = (name, init = {}) => act(async () => { input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })) })

    // Typing hides it, emptying the draft shows it again; a modified Tab is not taking it.
    await type('自己写')
    assert.equal(shown(), null, 'typing hides the suggestion')
    await type('')
    assert.equal(shown(), '把这个改动的测试也补上', 'an emptied draft shows it again')
    await key('Tab', { shiftKey: true })
    await key('Tab', { isComposing: true })
    assert.equal(input.value, '', 'Shift+Tab and an IME composition leave it')
    assert.equal(calls.filter(name => name === 'partners/suggestion').length, 1, 'showing again asks nothing')

    // Tab takes it into the draft and uses it up.
    await key('Tab')
    assert.equal(input.value, '把这个改动的测试也补上')
    assert.equal(shown(), null)
    await type('')
    await settle(600)
    assert.equal(shown(), null, 'a taken suggestion does not come back')

    // The next turn: Enter on the empty composer sends the suggestion as it is.
    await act(async () => { await turnOf() })
    await until(() => shown() === '把这个改动的测试也补上', 'the next suggestion')
    const sentBefore = engine.handles.at(-1).sent.length
    await key('Enter')
    await until(() => engine.handles.at(-1).sent.length === sentBefore + 1, 'the suggestion sent')
    assert.equal(engine.handles.at(-1).sent.at(-1).text, '把这个改动的测试也补上')
    assert.equal(input.value, '')
    assert.equal(shown(), null, 'a running turn shows none')

    // The key itself takes it too, and focus goes to the field.
    engine.handles.at(-1).emit({ type: 'message', clientId: 'hx-a-last', role: 'assistant', content: { text: '好的' } })
    engine.handles.at(-1).finish()
    await until(() => shown(), 'the suggestion after the sent one')
    await act(async () => $('.pc-suggestion-key').click())
    assert.equal(input.value, '把这个改动的测试也补上')
    assert.equal(document.activeElement, input)
  } finally {
    await act(async () => root.unmount())
    for (const dispose of disposers) dispose?.()
    dom.window.close()
  }

  feed.close()
  await conductor.close()
  registry.close()
  console.log('partner suggestion passed: on by default with a boolean switch, the last three exchanges cut as Cindy cuts them and quoted as data, one-line answers, the engine default auxiliary model until the partner chooses a listed one (a profile version that leaves the chain alone, unlisted ones shown unavailable), one request per completed turn shared by every ask, none after a stopped, failed, refused or running turn, a waiting decision, a queued input, a paused partner or the switch off, a late answer dropped, one retry for busy, timed-out or empty answers only, and the composer showing it where the placeholder is without touching the draft, hidden while typing, taken by Tab or its key, sent by Enter')
} finally { isolation.remove() }
