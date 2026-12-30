import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createVoiceMessages, LEVELS, levelsOf, wave } from './messages.mjs'
import { makeSmall } from './small.mjs'
import { WORDS } from '../../../packages/partners/core/first-talk/words.js'

const SOUND = Int16Array.from({ length: 24_000 }, (_, index) => index < 12_000 ? 1000 : -2000)

function setUp(t, { ready = true, program = 'speech', small = null } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'vora-spoken-')), events = [], rows = new Map(), asked = []
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const world = { say: async () => SOUND, sound: true }
  const model = {
    directory: home, ready: () => ready, view: () => ({ phase: ready ? 'ready' : 'missing', loaded: 0, total: 1 }), close: async () => {}, resume() {},
    remove: async () => { ready = false; return model.view() }, check: async () => { ready = world.sound; return ready },
  }
  const speaker = { speak: request => { asked.push(request); return world.say(request) }, close: async () => world.stop?.() }
  const port = { message: (chatId, id) => rows.get(chatId + id) ?? null, folder: chatId => join(home, chatId) }
  const messages = createVoiceMessages({ home, port, program, model, speaker, small, emit: event => events.push(event) })
  const add = (chatId, id, text = '在呢。', who = 'serena') => {
    mkdirSync(join(home, chatId), { recursive: true })
    const row = { id, content: { text, spoken: { speaker: who, language: 'zh' } } }
    rows.set(chatId + id, row)
    return row
  }
  const phases = id => events.filter(event => event.id === id).map(event => event.view.phase)
  return { world, messages, port, speaker, rows, add, asked, events, phases, home, view: async (id, chatId = 'p') => (await messages.shown(chatId, [rows.get(chatId + id)]))[0].voice, folder: chatId => join(home, chatId, 'voice'),
    until: async done => { for (let left = 200; !done(); left--) { assert.ok(left, 'it never came'); await delay(5) } } }
}

test('a message is made as it comes and kept: its sound, how long and how loud it is, and whether it was heard', async t => {
  const { messages, add, asked, phases, view, until } = setUp(t)
  messages.saw('p', add('p', 'a'))
  assert.deepEqual([await view('a'), messages.coming('p'), messages.coming('q')], [{ phase: 'making' }, ['a'], []])
  await until(() => phases('a').includes('ready'))
  assert.deepEqual(messages.coming('p'), [])
  const written = { id: 'w', content: { text: '好' } }
  assert.equal((await messages.shown('p', [written]))[0], written)
  assert.deepEqual(asked, [{ text: '在呢。', speaker: 'serena', language: 'zh' }])
  const known = await view('a')
  assert.deepEqual([known.phase, known.seconds, known.levels.length, known.levels[0], known.levels.at(-1), known.heard], ['ready', 1, LEVELS, 0.5, 1, false])
  const { audio, mediaType } = await messages.request('voice/message/audio', { chatId: 'p', id: 'a' })
  assert.deepEqual([mediaType, Buffer.from(audio)], ['audio/wav', wave(SOUND)])
  await messages.request('voice/message/heard', { chatId: 'p', id: 'a' })
  assert.equal((await view('a')).heard, true)
})

test('what was recorded comes with the app: it is heard without the model or the program', async t => {
  for (const [language, seconds] of [['zh', 12.4], ['en', 13.9]]) {
    const { messages, rows, add, asked, home, view } = setUp(t, { ready: false, program: null })
    add('p', 'a').content = { text: WORDS[language].voice, spoken: { speaker: 'serena', language, recorded: 'hello' } }
    messages.saw('p', rows.get('pa'))
    const [known, same] = await Promise.all([view('a'), view('a')])
    assert.deepEqual(same, known)
    assert.deepEqual([known.phase, Math.round(known.seconds * 10) / 10, known.levels.length, known.heard], ['ready', seconds, LEVELS, false])
    const { audio } = await messages.request('voice/message/audio', { chatId: 'p', id: 'a' }), sound = Buffer.from(audio)
    assert.deepEqual(sound, wave(new Int16Array(new Uint8Array(sound.subarray(44)).buffer)), 'a plain file of the rate the others have')
    await messages.request('voice/message/heard', { chatId: 'p', id: 'a' })
    assert.equal((await view('a')).heard, true)
    assert.deepEqual(asked, [])
    assert.ok(existsSync(join(home, 'p', 'voice', 'a.wav')))
  }
})

test('a recording that is not there is read', async t => {
  t.mock.method(console, 'error', () => {})
  const { add, view } = setUp(t)
  add('p', 'a').content.spoken.recorded = 'nothing'
  assert.deepEqual(await view('a'), { phase: 'failed' })
})

test('a phone gets a smaller sound, and the whole one where none can be made', async t => {
  let fails = false
  const { messages, add, phases, until } = setUp(t, { small: async () => { if (fails) throw new Error('no'); return { audio: Uint8Array.of(1), mediaType: 'audio/mp4' } } })
  messages.saw('p', add('p', 'a'))
  await until(() => phases('a').includes('ready'))
  const type = async payload => (await messages.request('voice/message/audio', { chatId: 'p', id: 'a', ...payload })).mediaType
  assert.deepEqual([await type({ small: true }), await type({})], ['audio/mp4', 'audio/wav'])
  fails = true
  assert.equal(await type({ small: true }), 'audio/wav')
})

test('the system makes a sound a tenth of its size and leaves nothing beside it', { skip: !makeSmall }, async t => {
  const folder = mkdtempSync(join(tmpdir(), 'vora-small-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const whole = wave(Int16Array.from({ length: 240_000 }, (_, index) => 8000 * Math.sin(index / 20)))
  writeFileSync(join(folder, 'a.wav'), whole)
  const { audio, mediaType } = await makeSmall(join(folder, 'a.wav'))
  assert.equal(mediaType, 'audio/mp4')
  assert.equal(Buffer.from(audio.subarray(4, 8)).toString(), 'ftyp')
  assert.ok(audio.length < whole.length / 8, String(audio.length))
  assert.deepEqual(readdirSync(folder), ['a.wav'])
})

test('without the model it waits, and is made once the model was downloaded', async t => {
  const data = Buffer.from('the model')
  const server = createServer((_, response) => response.end(data))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const { add, port, home, speaker, asked, events, phases, until } = setUp(t)
  const source = { folder: 'voices-1', files: [{ name: 'm.gguf', size: data.length, sha256: createHash('sha256').update(data).digest('hex') }], sources: [`http://127.0.0.1:${server.address().port}/`] }
  const messages = createVoiceMessages({ home, port, program: 'speech', speaker, source, emit: event => events.push(event) })
  t.after(() => messages.close())
  messages.saw('p', add('p', 'a'))
  assert.deepEqual((await messages.shown('p', [port.message('p', 'a')]))[0].voice, { phase: 'model' })
  assert.deepEqual(asked, [])
  assert.equal(messages.model().phase, 'missing')
  await messages.request('voice/speech/download', {})
  await until(() => phases('a').includes('ready'))
  assert.deepEqual(phases('a'), ['making', 'ready'])
  assert.equal(messages.model().phase, 'ready')
  assert.equal(events.find(event => event.view?.phase === 'making').view.offered, true, 'it has its place in the chat already')
})

test('a model that is removed leaves what was made and takes back what was not', async t => {
  const { messages, add, world, phases, view, until } = setUp(t)
  messages.saw('p', add('p', 'a'))
  await until(() => phases('a').includes('ready'))
  world.say = () => new Promise((_, reject) => { world.stop = () => reject(Object.assign(new Error('closed'), { code: 'voice-closed' })) })
  messages.saw('p', add('p', 'b'))
  messages.saw('p', add('p', 'c'))
  await until(() => world.stop)
  await messages.request('voice/speech/remove', {})
  await until(() => phases('c').length)
  assert.deepEqual([phases('b'), phases('c'), (await view('a')).phase, (await view('b')).phase], [['model'], ['model'], 'ready', 'model'])
})

test('what cannot be made is read: a fault, a voice that is gone, a computer without the program', async t => {
  t.mock.method(console, 'error', () => {})
  const { messages, add, world, phases, view, until } = setUp(t)
  world.say = async () => { throw Object.assign(new Error('no'), { code: 'voice-refused' }) }
  messages.saw('p', add('p', 'a'))
  await until(() => phases('a').length)
  assert.deepEqual([phases('a'), (await view('a')).phase], [['failed'], 'failed'])
  add('p', 'b', '在呢。', 'retired')
  assert.equal((await view('b')).phase, 'failed')
  const other = setUp(t, { program: null })
  other.add('p', 'a')
  assert.deepEqual([other.messages.able, (await other.view('a')).phase, (await other.messages.request('voice/speech', {})).phase], [false, 'failed', 'unsupported'])
})

test('a damaged model can be downloaded again', async t => {
  t.mock.method(console, 'error', () => {})
  const { messages, add, world, phases, view, until } = setUp(t)
  world.sound = false
  world.say = async () => { throw Object.assign(new Error('no'), { code: 'voice-engine' }) }
  messages.saw('p', add('p', 'a'))
  await until(() => phases('a').length)
  assert.deepEqual([phases('a'), (await view('a')).phase], [['model'], 'model'])
})

test('a cleared chat takes its sounds along, also the one being made, and another chat keeps its own', async t => {
  const { messages, add, world, rows, phases, folder, until } = setUp(t)
  messages.saw('p', add('p', 'a'))
  messages.saw('q', add('q', 'x'))
  await until(() => phases('a').length && phases('x').length)
  const sound = Promise.withResolvers()
  world.say = () => sound.promise
  messages.saw('p', add('p', 'b'))
  await delay(5)
  rows.delete('pa')
  rows.delete('pb')
  await messages.forget('p')
  sound.resolve(SOUND)
  await messages.close()
  assert.deepEqual([existsSync(folder('p')), readdirSync(folder('q')).sort(), phases('b')], [false, ['x.json', 'x.wav'], []])
})

test('silence has levels too', () => assert.deepEqual(new Set(levelsOf(new Int16Array(100))), new Set([0])))
