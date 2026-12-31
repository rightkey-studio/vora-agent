// Quick replies: who answers, what goes to the primary model, and what each is told of the other.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PartnerRegistry } from '../partners/registry.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { createPartnerRpc } from '../../partner-rpc.js'
import { withQuickModel } from './capabilities.js'
import { PartnerConductor } from './conductor.js'
import { PartnerFeed } from './feed.js'
import { PartnerSettings } from './settings.js'

const settled = () => new Promise(resolve => setTimeout(resolve, 20))

async function setup(t, { steer = true, enabled = true, quickTiming } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'quick-'))
  const registry = new PartnerRegistry(dir)
  const engine = scriptedEngine({ steer })
  const reports = []
  const conductor = new PartnerConductor({
    registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: 'PERSONA', partnerMemory: 'MEMORY', mainRules: 'MAIN' }),
    projects: { list: () => [] }, report: error => reports.push(error.code ?? error.message), quickTiming,
  })
  const picks = { read: () => ({ favorites: [], recents: [] }), noteChosen() {}, setFavorite() {} }
  const settings = new PartnerSettings({ registry, conductor, picks, defaultChoice: { read: () => null, write() {} }, lastChoice: { read: () => ({ model: null, permission: null }), noteModel() {}, notePermission() {} } })
  const feed = new PartnerFeed(conductor)
  const rpc = createPartnerRpc({ registry, conductor, settings, feed, suggestions: {}, engines: {} })
  t.after(async () => { feed.close(); await conductor.close(); registry.close(); rmSync(dir, { recursive: true, force: true }) })
  const { id } = registry.create({ name: '林舟' })
  if (enabled) registry.update(id, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: null }) })
  const events = []
  conductor.subscribe(id, event => events.push(event))
  let count = 0
  const world = {
    registry, conductor, engine, rpc, id, reports, events,
    say: async (text, extra) => { const sent = await rpc('partners/send', { chatId: id, clientId: `c${++count}`, text, ...extra }); await settled(); return sent },
    chat: () => rpc('partners/chat', { chatId: id }),
    quick: () => engine.handles.findLast(handle => handle.spec.chatOnly),
    main: () => engine.handles.findLast(handle => !handle.spec.chatOnly),
    use: (name, args = {}) => world.quick().spec.tools().find(tool => tool.name === name).execute(args, {}),
    reply: async (text, handle = world.quick()) => {
      handle.emit({ type: 'message', role: 'assistant', clientId: `r${++count}`, content: { text }, model: 'hx-model-a' })
      handle.finish()
      await settled()
    },
    // One whole quick turn that hands the message over.
    begin: async (text, answer = '好，我来做') => { await world.say(text); await world.use('start_work'); await world.reply(answer) },
  }
  return world
}
const lines = chat => chat.messages.filter(row => ['user', 'assistant'].includes(row.role)).map(row => `${row.role}:${row.content.text}`)

test('off by default: the primary model answers and the chat has no tasks', async t => {
  const { say, engine, chat, main } = await setup(t, { enabled: false })
  await say('你好')
  assert.equal(engine.handles.length, 1)
  assert.equal(main().sent[0].text, '你好')
  const view = await chat()
  assert.deepEqual([view.quick, view.replying, view.work], [false, true, []])
})

test('a task the Host left halfway counts as stopped until the primary model takes something else', async t => {
  const { registry, conductor, id } = await setup(t)
  const session = conductor.sessionIdOf(id)
  const note = content => registry.appendMessage(session, { role: 'notice', content, source: 'host' })
  assert.equal(registry.stoppedWork(session), null)
  note({ kind: 'work', work: 'w1', text: '写周报' })
  note({ kind: 'work-note', work: 'w1', text: '加上风险' })
  assert.equal(registry.stoppedWork(session), '写周报')
  note({ kind: 'work-end', work: 'w1', outcome: 'completed' })
  assert.equal(registry.stoppedWork(session), null)
  note({ kind: 'work', work: 'w2', text: '订会议室' })
  registry.appendMessage(session, { role: 'user', content: { text: '你好' }, source: 'user' })
  assert.equal(registry.stoppedWork(session), null)
})

test('a model picked before the first word is no earlier conversation to hand over', async t => {
  const { registry, conductor, id, say, reply, main } = await setup(t)
  registry.appendMessage(conductor.sessionIdOf(id), { role: 'notice', content: { kind: 'model-change' }, source: 'host' })
  await say('你好')
  await reply('你好呀')
  assert(main(), 'the primary model stands ready')
  assert(!registry.messages(conductor.sessionIdOf(id)).some(row => row.role === 'agent_switch'))
})

test('the quick model answers what is only talk, with nothing but its own few tools', async t => {
  const { say, reply, quick, main, chat, events } = await setup(t)
  await say('你好')
  const { spec, sent } = quick()
  assert.deepEqual(spec.tools().map(tool => tool.name), ['start_work', 'add_to_work', 'stop_work', 'memory_list', 'memory_search', 'memory_read', 'memory_write', 'memory_delete', 'history_search', 'history_read', 'conversation_read', 'self_profile'])
  assert.deepEqual([spec.skills(), spec.writableRoots()], [{ enabled: [], disabled: [] }, []])
  assert.match(spec.prompt().mainRules, /start_work/)
  assert.match(sent[0].text, /现在没有在做的事[\s\S]*你好$/)
  assert.equal((await chat()).replying, true)
  quick().emit({ type: 'delta', block: 'text', text: '你' })
  await reply('你好呀')
  const view = await chat()
  assert.deepEqual(lines(view), ['user:你好', 'assistant:你好呀'])
  assert.deepEqual([view.quick, view.replying, view.live?.streaming ?? view.streaming], [true, false, { text: '', reasoning: '' }])
  assert.equal(main().sent.length, 0)
  assert(!events.some(event => event.type === 'turn-end'), 'a quick turn ends no turn of the primary model')
})

test('both models know what each App the partner has on is for: the user need not name it', async t => {
  const { conductor, registry, id, say, quick, main, begin } = await setup(t)
  const tools = [{ name: 'box_get', description: '下载', parameters: { type: 'object', properties: {} }, execute: () => ({}) }]
  conductor.products.provide('下载箱', { id: 'box', description: '下载分享链接里的作品', tools })
  conductor.products.provide('记事本', { id: 'notes' })
  conductor.products.provide('画板', { id: 'board', description: '画草图' })
  registry.update(id, { capabilities: capabilities => ({ ...capabilities, apps: { disabled: ['board'] } }) })
  await say('你知道怎么下载吗')
  const rules = quick().spec.prompt().mainRules
  assert.match(rules, /用这些应用（下载箱：下载分享链接里的作品、记事本）/)
  assert.doesNotMatch(rules, /画板|box_get/, 'nor the tools, which only the primary model has')
  await begin('把这个下载下来')
  const { mainRules } = main().spec.prompt()
  assert.match(mainRules, /<apps>[\s\S]*- 下载箱：下载分享链接里的作品（工具：box_get）\n<\/apps>/)
  assert.doesNotMatch(mainRules, /画板|记事本/, 'one switched off, one without tools')
  registry.update(id, { capabilities: capabilities => ({ ...capabilities, apps: { disabled: ['board', 'box'] } }) })
  assert.doesNotMatch(main().spec.prompt().mainRules, /<apps>/)
})

test('what needs doing goes to the primary model in the user\'s words, and its result comes back as a message', async t => {
  const { say, use, reply, main, quick, chat } = await setup(t)
  await say('我是做测试的')
  await reply('记住了')
  await say('帮我查一下覆盖率')
  assert.equal((await use('start_work')).started, true)
  await assert.rejects(use('start_work'), { code: 'already-begun' })
  await reply('好，我去看')
  const [input] = main().sent
  assert.match(input.text, /用户（.*我是做测试的[\s\S]*你（.*记住了[\s\S]*帮我查一下覆盖率$/)
  assert.equal(input.text.match(/帮我查一下覆盖率/g).length, 1, 'the request itself is not repeated in what leads it')
  main().emit({ type: 'message', role: 'assistant', clientId: 'm1', content: { text: '先找报告' } })
  main().emit({ type: 'message', role: 'tool_use', clientId: 'm2', toolUseId: 't1', content: { name: 'shell', arguments: { command: 'ls coverage' } } })
  main().emit({ type: 'delta', block: 'text', text: '覆' })
  let view = await chat()
  assert.deepEqual([view.work.length, view.work[0].text, view.work[0].waiting, view.replying], [1, '帮我查一下覆盖率', null, false])
  assert.deepEqual(view.work[0].steps.map(row => row.role), ['assistant', 'tool_use'])
  assert.equal(view.streaming?.text ?? view.live.streaming.text, '')
  assert.deepEqual(lines(view).slice(2), ['user:帮我查一下覆盖率', 'assistant:好，我去看'])

  await say('到哪了')
  assert.match(quick().sent.at(-1).text, /正在做：「帮我查一下覆盖率」[\s\S]*ls coverage[\s\S]*到哪了$/)
  await reply('在看报告')
  await reply('覆盖率 82%', main())
  view = await chat()
  assert.deepEqual(view.work, [])
  assert.deepEqual(lines(view).slice(-3), ['user:到哪了', 'assistant:在看报告', 'assistant:覆盖率 82%'])
  const [first] = view.messages.filter(row => row.content.kind === 'work')
  assert.equal(view.messages.find(row => row.id === first.content.messageId).content.text, '帮我查一下覆盖率')
  assert.equal(view.messages.findLast(row => row.role === 'assistant').content.work, first.content.work)

  await say('那还差多少')
  assert.match(quick().sent.at(-1).text, /刚结束：「帮我查一下覆盖率」，做完了[\s\S]*覆盖率 82%/)
  await use('start_work')
  await reply('我算一下')
  assert.match(main().sent.at(-1).text, /到哪了[\s\S]*在看报告[\s\S]*那还差多少$/)
  assert(!main().sent.at(-1).text.includes('记住了'), 'what it was told once is not told again')
})

test('one task at a time: the next waits, more on the first one is steered into it, each can be stopped', async t => {
  const { say, use, reply, begin, main, chat, quick, registry, conductor, id, rpc } = await setup(t)
  await begin('写周报')
  await say('再订个会议室')
  assert.equal((await use('start_work')).started, false)
  await reply('排在后面了')
  await say('周报加上风险')
  assert.equal((await use('add_to_work')).added, true)
  await reply('好，加上')
  assert.match(main().steered[0].text, /周报加上风险$/)
  assert((await chat()).work.every(task => task.text !== '周报加上风险'), 'an addition on its way is not a task')
  main().read()
  let view = await chat()
  assert.deepEqual(view.work.map(task => [task.text, Boolean(task.startedAt)]), [['写周报', true], ['再订个会议室', false]])
  assert.deepEqual(view.work[0].steps.map(row => [row.content.kind, row.content.text]), [['work-note', '周报加上风险']])
  assert.equal(lines(view).filter(line => line.includes('周报加上风险')).length, 1)

  await say('会议室不用了')
  assert.match(quick().sent.at(-1).text, /已经看到的补充：「周报加上风险」[\s\S]*1\. 「再订个会议室」/)
  assert.deepEqual(await use('stop_work', { task: 1 }), { stopped: '再订个会议室' })
  await reply('取消了')
  assert.equal((await chat()).work.length, 1)
  await rpc('partners/work/stop', { chatId: id, workId: view.work[0].id })
  await settled()
  view = await chat()
  assert.deepEqual(view.work, [])
  assert.equal(view.messages.findLast(row => row.content.kind === 'work-end').content.outcome, 'interrupted')
  assert.equal(registry.queue(conductor.sessionIdOf(id)).paused, false, 'the stop on one task holds nothing else')

  await begin('看看写到哪了')
  assert.match(main().sent.at(-1).text, /这件事没做完就停下了：「[^」]+」[\s\S]*看看写到哪了$/, 'a stopped task is over for the primary model too')
  await reply('写了两段', main())
  await begin('订明天的车')
  assert.doesNotMatch(main().sent.at(-1).text, /没做完就停下/, 'told once')
})

test('an engine that takes nothing into a running turn does the addition right after, before what waits', async t => {
  const { say, use, reply, begin, main } = await setup(t, { steer: false })
  await begin('写周报')
  await begin('订会议室')
  await say('周报加上风险')
  assert.equal((await use('add_to_work')).added, false)
  await reply('写完接着加')
  await reply('周报好了', main())
  assert.match(main().sent.at(-1).text, /周报加上风险$/)
  await reply('加上了', main())
  assert.match(main().sent.at(-1).text, /订会议室$/)
})

test('a task that waits for approval says so, and the chat goes on', async t => {
  const { say, reply, begin, main, chat, quick } = await setup(t)
  await begin('删掉旧日志')
  main().emit({ type: 'interaction', interaction: { id: 'a1', kind: 'approval', toolName: 'shell', reason: '命令：rm old.log' } })
  const view = await chat()
  assert.deepEqual([view.quick, view.work[0].waiting, view.interactions.length], [true, 'approval', 1])
  await say('怎么停了')
  assert.match(quick().sent.at(-1).text, /等用户在对话里的卡片上允许/)
  await reply('等你允许')
})

test('messages sent during a reply are answered together', async t => {
  const { say, reply, quick, chat } = await setup(t)
  await say('一')
  await say('二')
  await say('三')
  assert.equal(quick().sent.length, 1)
  await reply('答一')
  assert.equal(quick().sent.length, 2)
  assert.match(quick().sent[1].text, /二\n\n三$/)
  await reply('答二三')
  assert.deepEqual(lines(await chat()), ['user:一', 'user:二', 'user:三', 'assistant:答一', 'assistant:答二三'])
})

test('a quick model that fails leaves the message to the primary one, says so once, and is tried again later', async t => {
  const { say, reply, engine, main, chat, quick } = await setup(t, { quickTiming: { offMs: 60 } })
  const { catalog } = engine
  engine.catalog = async () => ({ sources: [], fallback: null, failures: [] })
  await say('在吗')
  assert.equal(quick(), undefined)
  assert.match(main().sent[0].text, /在吗$/)
  assert(!main().sent[0].text.includes('供参考'), 'the message is the input, not something said before it')
  await reply('在', main())
  let view = await chat()
  assert.deepEqual(lines(view), ['user:在吗', 'assistant:在'])
  assert.equal(view.messages.filter(row => row.content.kind === 'quick-unavailable').length, 1)
  await settled(); await settled(); await settled()
  await say('还在吗')
  await reply('在的', main())
  view = await chat()
  assert.equal(view.messages.filter(row => row.content.kind === 'quick-unavailable').length, 1, 'the same outage is told once')
  engine.catalog = catalog
  await settled(); await settled(); await settled()
  await say('现在呢')
  await reply('好了')
  assert.equal(quick().sent.length, 1)
  assert.match(quick().primed[0], /还在吗/)
})

test('a quick model that stays silent is given up', async t => {
  const { say, main, reports } = await setup(t, { quickTiming: { silenceMs: 40 } })
  await say('在吗')
  await settled(); await settled(); await settled()
  assert.deepEqual(reports, ['quick-timeout'])
  assert.match(main().sent[0].text, /在吗$/)
})

test('a voice task and an ordinary turn keep the chat to themselves', async t => {
  const { conductor, id, main, reply, say, chat, quick, begin } = await setup(t)
  await conductor.send(id, { text: '电话里交代的事', voice: true, clientId: 'v1' })
  await settled()
  assert.match(main().sent[0].text, /电话里交代的事$/)
  assert.deepEqual([(await chat()).quick, (await chat()).replying], [false, true])
  await reply('办好了', main())
  assert.equal((await chat()).quick, true)
  await begin('写周报')
  assert.match(quick().primed[0], /电话里交代的事[\s\S]*办好了/)
  assert.equal((await chat()).work.length, 1)
  await say('在吗')
  await reply('在')
})

test('after a restart the quick model is told the chat again and an unfinished task counts as stopped', async t => {
  const { begin, main, registry, engine, conductor, id } = await setup(t)
  await begin('写周报')
  main().emit({ type: 'message', role: 'assistant', clientId: 'half', content: { text: '写了一半' } })
  await conductor.release(id)
  const again = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: '', partnerMemory: '', mainRules: '' }), projects: { list: () => [] }, report() {} })
  t.after(() => again.close())
  await again.converse(id, { text: '周报呢', clientId: 'x' })
  await settled()
  const lane = engine.handles.findLast(handle => handle.spec.chatOnly)
  assert.match(lane.primed[0], /写周报[\s\S]*写了一半/)
  assert.match(lane.sent[0].text, /现在没有在做的事[\s\S]*周报呢$/)
})

test('settings: the switch, a model of any engine with the low effort, and the choice made before quick replies', async t => {
  const { rpc, id, registry, conductor } = await setup(t, { enabled: false })
  const view = await rpc('partners/quick-model', { partnerId: id })
  assert.deepEqual([view.enabled, view.route.model, view.available, view.chosen], [false, 'hx-model-a', true, false])
  const chosen = await rpc('partners/quick-model/set', { partnerId: id, route: { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' } })
  assert.deepEqual([chosen.enabled, chosen.route.reasoningEffort, chosen.name], [false, 'low', '桩模型乙'])
  const on = await rpc('partners/quick-model/set', { partnerId: id, enabled: true })
  assert.deepEqual([on.enabled, on.route.model], [true, 'hx-model-b'])
  const plain = await rpc('partners/quick-model/set', { partnerId: id, route: { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b', reasoningEffort: null } })
  assert.equal(plain.route.reasoningEffort, undefined)
  await assert.rejects(rpc('partners/quick-model/set', { partnerId: id, route: { engine: 'hx-scripted', provider: 'hx-source', model: 'nope' } }), { code: 'invalid-route' })
  registry.update(id, { capabilities: ({ quick: _quick, ...rest }) => ({ ...rest, auxiliary: { engine: 'hx-scripted', provider: 'hx-source', model: 'hx-model-b' } }) })
  assert.equal((await conductor.quickRoute(id)).route.model, 'hx-model-b')
})

test('a quick model the user never chose follows the primary one from the next message', async t => {
  const { say, reply, quick, rpc, id, engine } = await setup(t)
  engine.auxiliaryDefault = null // Then it is the model the chat runs on.
  await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-a' })
  await say('你好')
  await reply('在')
  assert.equal(quick().spec.currentRoute().model, 'hx-model-a')
  await rpc('partners/model/set', { chatId: id, provider: 'hx-source', model: 'hx-model-b' })
  await say('还在吗')
  assert.equal(quick().spec.currentRoute().model, 'hx-model-b')
  assert.equal((await rpc('partners/quick-model', { partnerId: id })).route.model, 'hx-model-b')
})

test('while the default engine has no model, a chat nobody chose one for runs on an engine that has', async t => {
  const { conductor, registry, rpc, id, engine } = await setup(t, { enabled: false })
  const empty = { ...scriptedEngine(), id: 'hx-empty', catalog: async () => ({ sources: [], fallback: null, failures: [] }), auxiliaryDefault: { provider: 'hx-gone', model: 'gone-flash' } }
  conductor.attachEngine(empty)
  conductor.defaultRoute = { engine: 'hx-empty' }
  const unset = await rpc('partners/quick-model', { partnerId: id })
  assert.deepEqual([unset.route.engine, unset.name, unset.available], ['hx-scripted', '桩模型甲', true], 'nor does the quick model name one that is not there')
  assert.equal((await rpc('partners/model', { chatId: id })).route.engine, 'hx-scripted')
  await rpc('partners/send', { chatId: id, clientId: 'first', text: '你好' })
  await settled()
  assert.equal(engine.handles.length, 1)
  assert.equal(registry.session(conductor.sessionIdOf(id)).engine, 'hx-scripted')
  await conductor.detachEngine('hx-scripted')
  const other = registry.create({ name: '许雾' }).id
  assert.deepEqual(Object.values((({ route, name, available }) => ({ route, name, available }))(await rpc('partners/quick-model', { partnerId: other }))), [null, null, false], 'with none anywhere nothing is named')
})

test('until the user chooses, the model preset for the engine answers where the chat\'s provider lists it', async t => {
  const { registry, conductor, engine, id } = await setup(t)
  const list = models => { engine.catalog = async () => ({ sources: [{ id: 'codex', name: 'ChatGPT', models: models.map(model => ({ id: model, name: model })) }], small: { provider: 'codex', model: 'gpt-6.2-sol' }, fallback: { provider: 'codex', model: 'gpt-6.3-astra' }, failures: [] }) }
  engine.id = 'codex'
  engine.describeModel = async () => ({ efforts: [{ id: 'low', name: 'low' }] })
  conductor.engines.set('codex', engine)
  registry.update(id, { capabilities: capabilities => ({ ...capabilities, models: [{ engine: 'codex', provider: 'codex', model: 'gpt-6.3-astra' }] }) })
  const picked = async () => { const { route, chosen } = await conductor.quickRoute(id); return [route.model, route.reasoningEffort, chosen] }
  list(['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra'])
  assert.deepEqual(await picked(), ['gpt-6.1-terra', 'low', false])
  list(['gpt-6.3-astra', 'gpt-6.2-sol'])
  assert.deepEqual(await picked(), ['gpt-6.2-sol', 'low', false], 'else the one the engine picks')
  registry.update(id, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: { engine: 'codex', provider: 'codex', model: 'gpt-6.3-astra' } }) })
  assert.deepEqual(await picked(), ['gpt-6.3-astra', undefined, true])
})
