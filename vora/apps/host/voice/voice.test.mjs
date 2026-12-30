/** The MOSS key, the requests made with it, and one call's matters, over a made-up MOSS and a made-up partner. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { callSession } from './context.mjs'
import { createVoice, MOSS_KEY } from './index.mjs'
import { openCallLog } from './log.mjs'
import { createMoss } from './moss.mjs'
import { CALL_DEFAULTS, openCallSettings } from './settings.mjs'

const live = new AbortController().signal
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const identity = { name: '小测', jobTitle: '测试', description: '', persona: '话少。', userProfile: '住在上海。', memory: '- 喜欢短句', voice: { id: 'v1', name: '暖暖' }, language: null }

const homes = []
const makeHome = () => { homes.push(mkdtempSync(join(tmpdir(), 'vora-voice-'))); return homes.at(-1) }
test.after(() => homes.forEach(home => rmSync(home, { recursive: true, force: true })))

function setUp(answer, port = {}, timings) {
  const home = makeHome()
  const stored = new Map(), sent = [], events = []
  const credentials = {
    describe: async ref => ({ configured: stored.has(ref) }), resolve: async ref => stored.has(ref) ? { value: stored.get(ref) } : undefined,
    set: async (ref, value) => { stored.set(ref, value) }, unset: async ref => { stored.delete(ref) },
  }
  const moss = createMoss({ readKey: async () => stored.get(MOSS_KEY), fetch: async (url, options) => { sent.push({ url: String(url), ...options }); return answer(String(url), options) } })
  const voice = createVoice({ credentials, moss, settings: openCallSettings(home), log: openCallLog(home), emit: event => events.push(event), timings, port: { identity: () => identity, recentConversation: () => [{ role: 'user', text: '早' }], ...port } })
  return { home, stored, sent, events, ask: (operation, payload = {}) => voice.request(operation, payload, live), voice }
}

test('a key is kept only once MOSS takes it, and never read back', async () => {
  let status = 401
  const { stored, sent, ask } = setUp(() => json(status === 200 ? { data: [] } : { error: { code: 'invalid_api_key' } }, status))
  await assert.rejects(ask('voice/transcribe', { audio: new Uint8Array([1]) }), { code: 'voice-key-missing' })
  assert.equal(sent.length, 0)
  await assert.rejects(ask('voice/key', { key: 'wrong' }), { code: 'voice-key-refused' })
  assert.deepEqual([...stored], [])
  status = 200
  assert.deepEqual(await ask('voice/key', { key: 'right' }), { configured: true })
  assert.equal(sent.at(-1).headers.Authorization, 'Bearer right')
  assert.deepEqual(await ask('voice/get'), { configured: true })
  assert.deepEqual(await ask('voice/key', { key: null }), { configured: false })
})

test('what MOSS refuses becomes a code the pages have words for', async () => {
  const answers = [[json({ error: { message: 'insufficient balance' } }, 403), 'voice-balance'], [json({}, 429), 'voice-busy'], [new Response('<html>', { status: 502 }), 'voice-refused'], [json({}), 'voice-refused']]
  for (const [answer, code] of answers) {
    const { stored, ask } = setUp(() => answer)
    stored.set(MOSS_KEY, 'k')
    await assert.rejects(ask('voice/transcribe', { audio: new Uint8Array([1]) }), { code })
  }
  const { stored, ask } = setUp(() => { throw new TypeError('fetch failed') })
  stored.set(MOSS_KEY, 'k')
  await assert.rejects(ask('voice/transcribe', { audio: new Uint8Array([1]) }), { code: 'voice-offline' })
})

test('a recording is sent whole, a voice is listed in the language asked for and heard from the address it was listed with, without the key', async () => {
  const { stored, sent, ask } = setUp(url => url.includes('/transcriptions') ? json({ text: ' 你好。 ' })
    : url.includes('/voices/') ? json({ data: [{ id: 'v1', name: '暖暖', gender: 'female', voice_tags: [{ label_zh: '温柔', label_en: 'Gentle' }, { label_zh: '客服' }], preview_audio_url: 'https://media.test/v1.mp3' }], has_more: true, next_cursor: 'n' })
      : new Response(new Uint8Array([7, 8]), { headers: { 'Content-Type': 'audio/mpeg' } }))
  stored.set(MOSS_KEY, 'k')
  assert.deepEqual(await ask('voice/transcribe', { audio: new Uint8Array([1, 2, 3]) }), { text: '你好。' })
  const { body } = sent[0]
  assert.deepEqual([body.get('model'), body.get('file').name, new Uint8Array(await body.get('file').arrayBuffer())], ['moss-transcribe-diarize-pro', 'dictation.webm', new Uint8Array([1, 2, 3])])
  await assert.rejects(ask('voice/preview', { id: 'gone' }), { code: 'not-found' })
  assert.deepEqual(await ask('voice/voices', { keyword: '暖' }), { voices: [{ id: 'v1', name: '暖暖', gender: 'female', tags: { zh: ['温柔', '客服'], en: ['Gentle', '客服'] }, preview: true }], next: 'n' })
  assert.deepEqual(await ask('voice/preview', { id: 'v1' }), { audio: new Uint8Array([7, 8]), mediaType: 'audio/mpeg' })
  assert.equal(sent.at(-1).headers, undefined)
  const languageOf = ({ url }) => new URL(url).searchParams.get('language')
  assert.equal(languageOf(sent.findLast(({ url }) => url.includes('/voices/'))), 'zh-CN')
  await ask('voice/voices', { language: 'ja' })
  assert.equal(languageOf(sent.at(-1)), 'ja-JP')
})

test('the chosen voice is heard though nothing was listed in this run, or its address has run out', async () => {
  let fresh = 1
  const { stored, sent, ask } = setUp(url => url.includes('/voices/') ? json({ data: [{ id: 'v1', name: '暖暖', preview_audio_url: `https://media.test/${fresh}.mp3` }] })
    : url.endsWith(`/${fresh}.mp3`) ? new Response(new Uint8Array([fresh])) : json({}, 403))
  stored.set(MOSS_KEY, 'k')
  assert.deepEqual((await ask('voice/preview', { id: 'v1' })).audio, new Uint8Array([1]))
  const { searchParams } = new URL(sent[0].url)
  assert.deepEqual([searchParams.get('keyword'), searchParams.has('language')], ['v1', false], 'found by its ID, whatever it speaks')
  fresh = 2
  assert.deepEqual((await ask('voice/preview', { id: 'v1' })).audio, new Uint8Array([2]))
})

test('a call gets a short pass and who it speaks as; the key and the user stay here', async () => {
  const { stored, sent, ask } = setUp(url => json({ connect_credential: url.endsWith('/grants') ? 'rtc_connect_1' : 'rtc_connect_2' }))
  stored.set(MOSS_KEY, 'secret-key')
  const opened = await ask('voice/call/open', { partnerId: 'p' })
  assert.deepEqual([opened.grant.connect_credential, opened.told.voice.id, opened.told.session.persona.name], ['rtc_connect_1', 'v1', '小测'])
  assert.doesNotMatch(JSON.stringify(opened), /secret-key/)
  const { model, user } = JSON.parse(sent[0].body)
  assert.equal(model, 'moss-live-1.1')
  assert.match(user, /^vora-[0-9a-f-]{36}$/)
  await ask('voice/call/renew', { callId: opened.told.id, sessionId: 's/1', credential: 'rtc_control_1' })
  assert.match(sent.at(-1).url, /sessions\/s%2F1\/resume-grants$/)
  assert.deepEqual(JSON.parse(sent.at(-1).body), { user, control_credential: 'rtc_control_1' })
  await assert.rejects(ask('voice/call/renew', { callId: 'other', sessionId: 's', credential: 'c' }), { code: 'not-found' })
})

test('a matter is told how it goes: under way, waiting for the user, done, failed, cancelled and left in the chat', async () => {
  const handed = []
  const port = { delegate: task => new Promise((resolve, reject) => {
    handed.push({ ...task, resolve, reject })
    task.signal.addEventListener('abort', () => reject(Error('停下了')))
  }) }
  const { stored, events, ask } = setUp(() => json({ connect_credential: 'c' }), port, { progressMs: 20, limitMs: 90 })
  stored.set(MOSS_KEY, 'k')
  const { told: { id: callId } } = await ask('voice/call/open', { partnerId: 'p' })
  const hand = id => ask('voice/call/delegate', { callId, id, objective: '查一下' })
  const last = () => { const { status, text, spoken } = events.at(-1); return [status, text, spoken] }
  await hand('a')
  await hand('a')
  assert.deepEqual([handed.length, handed[0].partnerId], [1, 'p'])
  handed[0].onWaiting('approval')
  assert.deepEqual(last(), ['in_progress', '这件事需要用户批准，请用户到聊天里确认', true])
  await delay(40)
  assert.deepEqual(last(), ['in_progress', '这件事还在处理，需要多一点时间', true])
  handed[0].resolve({ result: '三件事。' })
  await delay(5)
  assert.deepEqual(last(), ['completed', '三件事。', true])
  await hand('b')
  handed[1].reject(Error('模型不可用'))
  await delay(5)
  assert.deepEqual(last(), ['failed', '这件事没有办成：模型不可用', true])
  await hand('c')
  assert.deepEqual(await ask('voice/call/cancel', { callId }), { cancelled: 1 })
  await delay(5)
  assert.deepEqual([handed[2].signal.reason, ...last()], ['cancel', 'failed', '已取消', false])
  await hand('d')
  await delay(120)
  assert.deepEqual([handed[3].signal.reason, last()[0]], ['timeout', 'completed'])
  await hand('e')
  const told = events.length
  await ask('voice/call/close', { callId })
  await delay(5)
  assert.deepEqual([handed[4].signal.reason, events.length], ['closed', told])
})

test('what a call is told stays within what MOSS takes, newest chat first', () => {
  const history = Array.from({ length: 60 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', text: `第 ${index} 句${'话'.repeat(600)}` }))
  const session = callSession({ ...identity, userProfile: '资'.repeat(9000), memory: '记'.repeat(9000) }, history, CALL_DEFAULTS, new Date(2026, 11, 28, 9, 5))
  assert.ok(Array.from(session.instructions).length <= 16_000)
  assert.ok(session.instructions.includes('第 59 句') && !session.instructions.includes('第 10 句'))
  assert.match(session.persona.prompt, /你的名字是「小测」。\n\n你的岗位是「测试」。\n\n话少。/)
  assert.throws(() => callSession({ ...identity, persona: '长'.repeat(8000) }, [], CALL_DEFAULTS), { code: 'voice-prompt-long' })
})

test('settings reach the next call whole and the one under way as a change', async () => {
  const { home, stored, ask } = setUp(() => json({ connect_credential: 'c' }))
  stored.set(MOSS_KEY, 'k')
  assert.deepEqual((await ask('voice/settings')).settings, CALL_DEFAULTS)
  assert.deepEqual((await ask('voice/call/open', { partnerId: 'p' })).events, [], 'what is left alone is left to MOSS')
  const { events } = await ask('voice/settings/set', { patch: { preset: 'cautious', manner: '', threshold: 0.3, speed: 1.2, lead: 300, memory: false, interrupt: 'instant' } })
  assert.deepEqual(events, [{ action: 'session.update', session: { scenario: { preset: 'cautious' } } }, { action: 'media.input.configure', vad_threshold: 0.3 }, { action: 'media.output.configure', speed: 1.2 }, { action: 'media.output.configure', delivery_lead_ms: 300 }])
  const opened = await ask('voice/call/open', { partnerId: 'p' })
  assert.deepEqual(opened.events, events.slice(1))
  assert.deepEqual([opened.told.session.scenario, opened.told.settings.interrupt], [{ preset: 'cautious' }, 'instant'])
  assert.ok(opened.told.session.instructions.includes('住在上海') && !opened.told.session.instructions.includes('喜欢短句'))
  assert.deepEqual((await ask('voice/settings/set', { patch: { lead: null, threshold: null, speed: 1 } })).events, [{ action: 'media.output.configure', speed: 1 }, { action: 'media.output.configure', delivery_lead_ms: 0 }])
  assert.deepEqual(JSON.parse(readFileSync(join(home, 'voice-call.json'), 'utf8')), { preset: 'cautious', manner: '', memory: false, interrupt: 'instant' })
  assert.equal(openCallSettings(home).get().preset, 'cautious')
})

test('a partner that speaks one language does so in its calls, whatever is set for all of them', async () => {
  const { stored, ask } = setUp(() => json({ connect_credential: 'c' }), { identity: () => ({ ...identity, language: 'ja' }), setLanguage: (partnerId, language) => language })
  stored.set(MOSS_KEY, 'k')
  assert.deepEqual([await ask('voice/language', { partnerId: 'p' }), await ask('voice/language/set', { partnerId: 'p', language: null })], [{ language: 'ja' }, { language: null }])
  const { told } = await ask('voice/call/open', { partnerId: 'p' })
  assert.deepEqual([told.session.reply_language, told.settings.language], ['ja', 'ja'])
  assert.match(told.session.persona.prompt, /这通电话你说日语/)
  assert.deepEqual((await ask('voice/settings/set', { patch: { language: 'en' } })).events, [], 'the call goes on in its own language')
  await ask('voice/call/close', { callId: told.id })
  assert.deepEqual((await ask('voice/settings/set', { patch: { language: 'auto' } })).events, [{ action: 'session.update', session: { reply_language: 'auto' } }])
  assert.match(callSession(identity, [], CALL_DEFAULTS).persona.prompt, /用户用什么语言，你就用什么语言/)
})

test('a call can be read again with all it was told, without anything that opens a connection', async () => {
  const { home, stored, ask } = setUp(() => json({ connect_credential: 'rtc_connect_secret' }))
  stored.set(MOSS_KEY, 'k')
  const { told } = await ask('voice/call/open', { partnerId: 'p' })
  const entries = [{ at: 5, from: 'moss', event: { action: 'session_attached', data: { session_id: 's', control_credential: 'rtc_control_secret' } } }, { at: 4200, from: 'moss', event: { action: 'session.closed', data: {} } }]
  await ask('voice/call/log', { callId: told.id, entries: entries.slice(0, 1) })
  await ask('voice/call/close', { callId: told.id })
  await ask('voice/call/log', { callId: told.id, entries: entries.slice(1) })
  assert.deepEqual((await ask('voice/calls')).calls, [{ id: told.id, partnerId: 'p', name: '小测', at: told.at, lasted: 4200 }])
  const read = await ask('voice/calls/get', { id: told.id })
  assert.deepEqual([read.call, read.entries.length, read.entries[0].event.data.session_id], [told, 2, 's'])
  assert.doesNotMatch(readFileSync(join(home, 'voice-calls', told.id + '.jsonl'), 'utf8'), /rtc_/)
  await assert.rejects(ask('voice/calls/get', { id: '../voice-call' }), { code: 'not-found' })
  await ask('voice/calls/clear')
  assert.deepEqual(await ask('voice/calls'), { calls: [] })
  await assert.rejects(ask('voice/call/log', { callId: told.id, entries }), { code: 'not-found' })
})

test('only the newest calls are kept', async () => {
  const home = makeHome(), log = openCallLog(home, 2)
  const ids = [1, 2, 3].map(digit => `00000000-0000-4000-8000-00000000000${digit}`)
  for (const [at, id] of ids.entries()) await log.begin({ id, name: 'x', partnerId: 'p', at })
  assert.deepEqual([(await log.list()).map(({ id }) => id), readdirSync(join(home, 'voice-calls')).length], [[ids[2], ids[1]], 2])
})
