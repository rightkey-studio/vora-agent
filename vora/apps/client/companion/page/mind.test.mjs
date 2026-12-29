import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { createMind, readChat, readingTime } from './mind.mjs'

let seq = 0
const row = (role, content) => ({ seq: ++seq, id: 'row-' + seq, role, content, createdAt: 1_760_000_000_000 + seq * 1000 })
const mine = text => row('user', { text })
const said = text => row('assistant', { text })
const failure = () => row('error', { text: 'provider' })
const chat = (messages, more = {}) => ({ messages, work: [], replying: false, interactions: [], ...more })

afterEach(() => mock.timers.reset())

function setup(lang = 'zh') {
  mock.timers.enable({ apis: ['setTimeout'] })
  const seen = { bubble: null, count: 0, clip: null, once: [] }
  const mind = createMind({ lang, show(bubble, count) { Object.assign(seen, { bubble, count }) }, play: value => { seen.clip = value }, once: value => seen.once.push(value) })
  return { mind, seen, tick: ms => mock.timers.tick(ms) }
}

test('what was said before she came is no news', () => {
  const { mind, seen } = setup()
  mind.read(chat([mine('hi'), said('在呢。')]))
  assert.equal(seen.bubble, null)
  assert.equal(seen.clip, 'idle')
})

test('she thinks while the reply is on its way, then tells of it once and leaves a number', () => {
  const { mind, seen, tick } = setup()
  const asked = mine('在吗')
  mind.read(chat([]))
  mind.read(chat([asked], { replying: true }))
  assert.equal(seen.bubble.kind, 'thinking')
  const answer = said('在呢。\n\n今天想做点什么？')
  mind.read(chat([asked, answer]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text, seen.count, seen.clip], ['said', '今天想做点什么？', 2, 'talk'])
  // Reading the same chat again starts nothing over.
  mind.read(chat([asked, answer]))
  tick(readingTime('今天想做点什么？'))
  assert.deepEqual([seen.bubble, seen.count, seen.clip], [null, 2, 'idle'])
  mind.dismiss()
  assert.equal(seen.count, 0)
})

const spokenRow = voice => ({ ...row('assistant', { text: '在呢。', spoken: { speaker: 'serena', language: 'zh' } }), voice })
const ready = (heard = false) => ({ phase: 'ready', seconds: 3, levels: [1, .5], heard })

test('while the user is in the chat she tells nothing of it, and nothing of it later', () => {
  const { mind, seen, tick } = setup()
  const asked = mine('在吗'), answer = said('在呢。'), voice = spokenRow(ready())
  mind.read(chat([]))
  mind.look(true)
  for (const state of [chat([asked], { replying: true }), chat([asked], { interactions: [{ id: 'a1', kind: 'approval' }] }), chat([asked, answer, voice, failure()])]) {
    mind.read(state)
    assert.deepEqual([seen.bubble, seen.count, seen.clip], [null, 0, 'idle'])
  }
  assert.deepEqual(seen.once, ['acknowledge', 'smile'])
  mind.look(false)
  assert.deepEqual([seen.bubble, seen.count], [null, 0])
  // What still waits for the user shows as soon as the chat is left.
  mind.look(true)
  mind.read(chat([asked, answer, voice], { interactions: [{ id: 'a2', kind: 'approval' }] }))
  mind.look(false)
  assert.equal(seen.bubble.kind, 'asked')
  // Coming to the chat takes everything away, and its time does not bring it back.
  mind.read(chat([asked, answer, voice, said('还有一件事。')]))
  assert.deepEqual([seen.bubble.kind, seen.count], ['said', 1])
  mind.look(true)
  mind.look(false)
  tick(60_000)
  assert.deepEqual([seen.bubble, seen.count], [null, 0])
})

test('a voice message waits until it was heard, and gives way to newer words', () => {
  const { mind, seen, tick } = setup()
  const first = spokenRow(ready()), words = said('记得看一下。')
  const id = first.id
  mind.read(chat([]))
  mind.read(chat([first]))
  tick(60_000)
  assert.deepEqual([seen.bubble.kind, seen.bubble.voice.id, seen.bubble.voice.playing, seen.count], ['voice', id, false, 1])
  mind.read(chat([first, words]))
  assert.deepEqual([seen.bubble.text, seen.count], ['记得看一下。', 2])
  tick(readingTime('记得看一下。'))
  assert.equal(seen.bubble.kind, 'voice')
  mind.hear({ id, playing: true, at: 0 })
  mind.hear({ id, playing: true, at: .5 })
  // It counts as heard from the moment it plays, and stays until it is over.
  const heard = { ...first, voice: ready(true) }, more = said('又来一条。')
  mind.read(chat([heard, words, more]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.voice.at, seen.clip], ['voice', .5, 'talk'])
  mind.hear({ id, done: true })
  assert.deepEqual([seen.bubble.text, seen.count], ['又来一条。', 2])
  tick(readingTime('又来一条。'))
  assert.deepEqual([seen.bubble, seen.count], [null, 2])
})

test('a voice message that did not play is still to be heard, and one heard elsewhere is not', () => {
  const { mind, seen, tick } = setup()
  const first = spokenRow(ready())
  mind.read(chat([]))
  mind.read(chat([first]))
  mind.hear({ id: first.id, error: 'voice-on-call' })
  assert.equal(seen.bubble.text, '正在通话，挂断后再听')
  tick(readingTime('正在通话，挂断后再听'))
  mind.hear({ id: first.id, playing: true, at: 0 })
  mind.hear({ id: first.id, done: true })
  assert.equal(seen.bubble.kind, 'voice')
  mind.read(chat([{ ...first, voice: ready(true) }]))
  assert.deepEqual([seen.bubble, seen.count], [null, 0])
})

test('without the model she says that there is a voice message, and tells again once it can be heard', () => {
  const { mind, seen } = setup()
  const first = spokenRow({ phase: 'model' })
  mind.read(chat([]))
  mind.read(chat([first]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text, seen.count], ['said', '发来一条语音', 1])
  mind.read(chat([{ ...first, voice: { phase: 'making', offered: true } }]))
  assert.equal(seen.count, 1)
  mind.read(chat([{ ...first, voice: ready() }]))
  assert.deepEqual([seen.bubble.kind, seen.count], ['voice', 1])
})

test('a cleared chat leaves no number, and one that only grew long does', () => {
  const { mind, seen } = setup()
  const answer = said('好了。')
  mind.read(chat([mine('一')]))
  mind.read(chat([answer]))
  mind.read(chat([row('tool', { text: '' })]))
  assert.equal(seen.count, 1)
  mind.read(chat([]))
  assert.deepEqual([seen.bubble, seen.count], [null, 0])
})

test('a voice message is news once its sound is there', () => {
  const { mind, seen } = setup()
  const asked = mine('说给我听'), spoken = spokenRow({ phase: 'making' })
  mind.read(chat([asked]))
  mind.read(chat([asked, spoken]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text], ['thinking', '正在讲话'])
  mind.read(chat([asked, { ...spoken, voice: { phase: 'ready', seconds: 1, levels: [1], heard: false } }]))
  assert.equal(seen.bubble.kind, 'voice')
})

test('a new message of the user takes what was left to say away', () => {
  const { mind, seen } = setup()
  const first = mine('一'), answer = said('第一段。\n\n第二段。')
  mind.read(chat([first]))
  mind.read(chat([first, answer]))
  assert.equal(seen.bubble.kind, 'said')
  mind.read(chat([first, answer, mine('二')], { replying: true }))
  assert.equal(seen.bubble.kind, 'thinking')
  assert.deepEqual(seen.once, ['acknowledge'])
})

test('a question stands until it is answered, before everything else', () => {
  const { mind, seen, tick } = setup()
  const asked = mine('删掉它')
  mind.read(chat([asked]))
  mind.read(chat([asked], { replying: true, interactions: [{ id: 'a1', kind: 'approval' }] }))
  tick(60_000)
  assert.deepEqual([seen.bubble.kind, seen.clip], ['asked', 'question'])
  mind.read(chat([asked], { replying: true }))
  assert.equal(seen.bubble.kind, 'thinking')
})

test('a failure stays until the chat is opened, and an old one is not told', () => {
  const { mind, seen } = setup()
  const old = [mine('一'), failure()]
  mind.read(chat(old))
  assert.equal(seen.bubble, null)
  mind.read(chat([...old, mine('二'), failure()]))
  assert.deepEqual([seen.bubble.kind, seen.clip], ['failed', 'sad'])
  mind.dismiss()
  assert.equal(seen.bubble, null)
})

test('a bubble under the pointer stays until the pointer leaves', () => {
  const { mind, seen, tick } = setup()
  mind.read(chat([]))
  mind.read(chat([said('好的。')]))
  mind.hold(true)
  tick(60_000)
  assert.equal(seen.bubble.text, '好的。')
  mind.hold(false)
  assert.equal(seen.bubble, null)
})

test('while Vora cannot be reached she thinks of nothing', () => {
  const { mind, seen } = setup()
  mind.read(chat([mine('一')], { replying: true }))
  assert.equal(seen.bubble.kind, 'thinking')
  mind.read(null)
  assert.equal(seen.bubble, null)
})

test('credentials in a reply are masked and Markdown is left out', () => {
  const { said: lines } = readChat(chat([said('**好了**，密钥是 sk-abcdefghijklmnopqrstuvwxyz123456')]), 'zh')
  assert(!lines[0].text.includes('**'))
  assert(!lines[0].text.includes('abcdefghijklmnopqrstuvwxyz'))
})
