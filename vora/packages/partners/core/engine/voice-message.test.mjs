// What a partner says aloud: which words can be said, and how the message gets into the chat from either model.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPartnerRpc } from '../../partner-rpc.js'
import { scriptedEngine } from '../../../../scripts/partner-scripted-engine.mjs'
import { settled, temporary } from '../groups/test-kit.mjs'
import { buildTimeline } from '../../ui/timeline.js'
import { PartnerRegistry } from '../partners/registry.js'
import { DEFAULT_SPEAKER, SPEAKERS, spokenWords } from './spoken.js'
import { partnerLanguage, partnerSpeaker, withPartnerLanguage, withPartnerSpeaker, withQuickModel } from './capabilities.js'
import { PartnerConductor } from './conductor.js'
import { PartnerFeed } from './feed.js'
import { quickRules } from './quick.js'
import { VOICE_TOOL } from './voice-message.js'

async function setup(t, { quick = false, speaks = true, coming, model } = {}) {
  const registry = new PartnerRegistry(temporary(t, 'voice-message-')), engine = scriptedEngine({ steer: true })
  const conductor = new PartnerConductor({ registry, engines: [engine], defaultRoute: { engine: engine.id }, rules: () => ({ partnerPersona: 'P', partnerMemory: 'M', mainRules: 'R' }), report: () => {} })
  if (speaks) conductor.attachSpeaker({ coming, model })
  const feed = new PartnerFeed(conductor)
  const rpc = createPartnerRpc({ registry, conductor, feed, settings: { plan: () => null }, suggestions: {}, engines: {} })
  t.after(async () => { feed.close(); await conductor.close(); registry.close() })
  const { id } = registry.create({ name: '林舟' })
  if (quick) registry.update(id, { capabilities: capabilities => withQuickModel(capabilities, { enabled: true, route: null }) })
  let count = 0
  const handle = chatOnly => engine.handles.findLast(row => Boolean(row.spec.chatOnly) === chatOnly)
  return {
    registry, conductor, id, quick: () => handle(true), main: () => handle(false),
    say: async text => { await rpc('partners/send', { chatId: id, text, clientId: `c${++count}` }); await settled() },
    voice: (on, text) => on.spec.tools().find(tool => tool.name === VOICE_TOOL).execute({ text }, {}),
    preview: async () => (await rpc('partners/list', {})).partners.find(row => row.id === id).preview.text,
    rows: () => registry.messages(conductor.sessionIdOf(id)),
  }
}

test('the language is the one the words are written in', () => {
  const language = text => spokenWords(text).language
  assert.equal(language('在呢！刚忙完手头的事。'), 'zh')
  assert.equal(language('用 GitHub Actions 跑一遍 pull request 就行'), 'zh')
  assert.equal(language('「の」这个字念什么来着，我忘了'), 'zh')
  assert.equal(language('おかえり。今日はどうだった？'), 'ja')
  assert.equal(language('오늘 하루는 어땠어?'), 'ko')
  assert.equal(language('Take your time. The café is still open, so there is no hurry at all today.'), 'en')
})

test('what cannot be read out is refused with what to do instead', () => {
  assert.throws(() => spokenWords('一共 128 块'), /写成念法/)
  assert.throws(() => spokenWords('看这里 https://example.com'), /链接/)
  assert.throws(() => spokenWords('Привет, как дела?'), /直接用文字/)
  assert.throws(() => spokenWords('Où étais-tu hier ? Ça fait déjà très longtemps.'), /直接用文字/)
  assert.throws(() => spokenWords('🎉🎉'), /没有能念的字/)
  assert.throws(() => spokenWords('好'.repeat(400)), /最长一分钟/)
  assert.throws(() => spokenWords('word '.repeat(400)), /最长一分钟/)
  assert.equal(spokenWords('**好的** 👍\n\n我来盯着。').text, '好的 我来盯着。')
})

test('the message is said by the voice chosen for the partner, and one that is gone is not replaced', async t => {
  const { registry, id, say, voice, main, rows } = await setup(t)
  assert.equal(partnerSpeaker(registry.capabilities(id)), DEFAULT_SPEAKER)
  assert.deepEqual(['gallery:kai', 'gallery:clara', 'gallery:long-gone', 'upload:x.png', ''].map(avatar => SPEAKERS.includes(partnerSpeaker({}, avatar))), Array(5).fill(true))
  assert.deepEqual([partnerSpeaker({}, 'gallery:kai'), partnerSpeaker({ speaker: 'serena' }, 'gallery:kai')], ['dylan', 'serena'], 'the avatar’s voice, until one is chosen')
  assert.throws(() => withPartnerSpeaker({}, 'nobody'), { code: 'invalid-speaker' })
  registry.update(id, { capabilities: capabilities => withPartnerSpeaker(capabilities, 'ryan') })
  await say('发条语音给我')
  assert.equal((await voice(main(), '在呢。')).sent, true)
  assert.deepEqual([rows().at(-1).role, rows().at(-1).content], ['assistant', { text: '在呢。', spoken: { speaker: 'ryan', language: 'zh' } }])
  registry.update(id, { capabilities: capabilities => ({ ...capabilities, speaker: 'retired' }) })
  await assert.rejects(async () => voice(main(), '在呢。'), { code: 'speaker-gone' })
  assert.equal(rows().filter(row => row.content.spoken).length, 1)
})

test('a partner held to one language is told so in its own chat, by both models, until it follows the chat again', async t => {
  const { registry, conductor, id, say, quick } = await setup(t, { quick: true })
  const held = /用户设定你发语音消息时说日语.*用户当场要你用别的语言说.*打字不受影响/su
  assert.equal(partnerLanguage(registry.capabilities(id)), null)
  assert.throws(() => withPartnerLanguage({}, 'fr'), { code: 'invalid-language' })
  await say('在吗')
  assert.doesNotMatch(quick().spec.prompt().persona, /发语音消息时说/)
  registry.update(id, { capabilities: capabilities => withPartnerLanguage(capabilities, 'ja') })
  assert.match(conductor.prompt(id).persona, held)
  assert.match(quick().spec.prompt().persona, held)
  assert.doesNotMatch(conductor.prompt(id, null).persona, held, 'elsewhere it has no voice')
  registry.update(id, { capabilities: capabilities => withPartnerLanguage(capabilities, null) })
  assert.doesNotMatch(conductor.prompt(id).persona, held)
  assert.ok(!('spokenLanguage' in registry.capabilities(id)))
})

test('the quick model sends it itself, and that is its reply', async t => {
  const { say, voice, quick, conductor, id, rows } = await setup(t, { quick: true })
  await say('说给我听')
  await voice(quick(), '听得到吗？')
  quick().finish()
  await settled()
  assert.deepEqual(rows().filter(row => row.role !== 'tool_use').map(row => [row.role, row.content.text]), [['user', '说给我听'], ['assistant', '听得到吗？']])
  assert.equal(rows().at(-1).content.quick, true)
  assert.deepEqual(conductor.work(id), [])
})

test('told how the model stands, the partner can say why nothing is heard yet; either model of it is', async t => {
  let state = { phase: 'missing', loaded: 0, total: 873_894_144 }
  for (const quick of [false, true]) {
    const { say, voice, quick: fast, main, rows } = await setup(t, { quick, model: () => state })
    const speak = () => voice(quick ? fast() : main(), '在呢。')
    await say('发条语音给我')
    const { audible, note } = await speak()
    assert.equal(audible, false)
    assert.match(note, /还听不到.*没有语音模型.*874 MB.*点「下载」.*不要只回一个「好」/su)
    assert.equal(rows().at(-1).content.spoken.speaker, DEFAULT_SPEAKER, 'it waits in the chat for its sound')
    state = { ...state, loaded: 436_947_072 }
    assert.match((await speak()).note, /没有下载完.*接着下/su)
    state = { ...state, phase: 'downloading' }
    assert.match((await speak()).note, /正在下载，已经下了 50%/u)
    state = { ...state, phase: 'waiting' }
    assert.match((await speak()).note, /网络断了/u)
    state = { ...state, phase: 'ready' }
    const heard = await speak()
    assert.equal(heard.audible, undefined)
    assert.match(heard.note, /已经发给用户.*通常到这里就结束.*只写一个「好」，用户看不到/su)
    state = { ...state, phase: 'missing', loaded: 0 }
  }
})

test('a word that only says it is done does not stand below the voice message', async t => {
  const reply = (on, text) => on.emit({ type: 'message', clientId: `r${Math.random()}`, role: 'assistant', content: { text, usage: { outputTokens: 1 } } })
  for (const quick of [false, true]) {
    const { say, voice, quick: fast, main, rows, preview } = await setup(t, { quick })
    const on = () => quick ? fast() : main()
    const texts = () => rows().filter(row => row.role === 'assistant' && row.content.text).map(row => row.content.text)
    await say('发条语音给我')
    await voice(on(), '在呢。')
    reply(on(), '好。')
    on().finish()
    await settled()
    assert.deepEqual(texts(), ['在呢。'])
    assert.equal(await preview(), '在呢。')
    await say('再来一条')
    await voice(on(), '来了。')
    reply(on(), '好，明天见。')
    on().finish()
    await settled()
    await say('谢谢')
    reply(on(), '好的。')
    on().finish()
    await settled()
    assert.deepEqual(texts(), ['在呢。', '来了。', '好，明天见。', '好的。'], 'words with something in them stay, and so does an answer to words')
  }
})

test('what was done after the voice message is still told, however shortly', async t => {
  const { say, voice, main, rows } = await setup(t)
  await say('用语音念一下，再存成文件')
  await voice(main(), '在呢。')
  main().emit({ type: 'message', clientId: 'w', role: 'tool_use', content: { name: 'write', arguments: {} }, toolUseId: 'w' })
  main().emit({ type: 'message', clientId: 'd', role: 'assistant', content: { text: '好了。' } })
  assert.equal(rows().at(-1).content.text, '好了。')
})

test('in the list of the partners it is what was said last once its sound is there', async t => {
  let making = true
  const { say, voice, quick, rows, preview } = await setup(t, { quick: true, coming: () => making ? rows().filter(row => row.content.spoken).map(row => row.id) : [] })
  await say('说给我听')
  await voice(quick(), '听得到吗？')
  assert.equal(await preview(), '说给我听')
  making = false
  assert.equal(await preview(), '听得到吗？')
})

test('said out of a task done meanwhile, it stands in the chat and not among the steps', async t => {
  const { say, voice, quick, main, rows } = await setup(t, { quick: true })
  await say('查一下天气，用语音告诉我')
  await quick().spec.tools().find(tool => tool.name === 'start_work').execute({}, {})
  quick().finish()
  await settled()
  await voice(main(), '明天有雨。')
  const row = rows().at(-1)
  assert.deepEqual([row.content.text, row.content.work], ['明天有雨。', undefined])
})

test('a computer that cannot make the sound offers no such tool and says nothing of it', async t => {
  const { say, main } = await setup(t, { speaks: false })
  await say('你好')
  assert.equal(main().spec.tools().some(tool => tool.name === VOICE_TOOL), false)
  const abilities = { apps: [], connectors: [], skills: [] }
  assert.doesNotMatch(quickRules(abilities), /send_voice/)
  assert.match(quickRules({ ...abilities, speaks: true }), /send_voice/)
})

test('the result of the call stays with the call, after the words it said', () => {
  const row = (seq, role, content, toolUseId = null) => ({ id: 'm' + seq, seq, role, content, toolUseId, createdAt: seq })
  const items = buildTimeline([
    row(1, 'user', { text: '发条语音' }), row(2, 'tool_use', { name: VOICE_TOOL, arguments: {} }, 't1'),
    row(3, 'assistant', { text: '在呢。', spoken: { speaker: 'serena', language: 'zh' } }), row(4, 'tool_result', { text: 'ok' }, 't1'),
  ])
  assert.deepEqual(items.map(item => item.kind), ['user', 'work', 'assistant'])
  assert.equal(items[1].steps[0].result.seq, 4)
  assert.deepEqual(items.flatMap(item => item.seqs), [1, 2, 3, 4])
})
