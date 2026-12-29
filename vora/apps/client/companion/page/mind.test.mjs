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
  const seen = { bubble: null, clip: null, once: [] }
  const mind = createMind({ lang, show: value => { seen.bubble = value }, play: value => { seen.clip = value }, once: value => seen.once.push(value) })
  return { mind, seen, tick: ms => mock.timers.tick(ms) }
}

test('what was said before she came is no news', () => {
  const { mind, seen } = setup()
  mind.read(chat([mine('hi'), said('在呢。')]))
  assert.equal(seen.bubble, null)
  assert.equal(seen.clip, 'idle')
})

test('she thinks while the reply is on its way, then says it bubble by bubble', () => {
  const { mind, seen, tick } = setup()
  const asked = mine('在吗')
  mind.read(chat([]))
  mind.read(chat([asked], { replying: true }))
  assert.equal(seen.bubble.kind, 'thinking')
  const answer = said('在呢。\n\n今天想做点什么？')
  mind.read(chat([asked, answer]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text, seen.clip], ['said', '在呢。', 'talk'])
  tick(readingTime('在呢。'))
  assert.equal(seen.bubble.text, '今天想做点什么？')
  // Reading the same chat again starts nothing over.
  mind.read(chat([asked, answer]))
  tick(readingTime('今天想做点什么？'))
  assert.equal(seen.bubble, null)
  assert.equal(seen.clip, 'idle')
})

test('a voice message is news once its sound is there', () => {
  const { mind, seen } = setup()
  const asked = mine('说给我听'), spoken = { ...row('assistant', { text: '在呢。', spoken: { speaker: 'serena', language: 'zh' } }), voice: { phase: 'making' } }
  mind.read(chat([asked]))
  mind.read(chat([asked, spoken]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text], ['thinking', '正在讲话'])
  mind.read(chat([asked, { ...spoken, voice: { phase: 'ready', seconds: 1, levels: [1], heard: false } }]))
  assert.deepEqual([seen.bubble.kind, seen.bubble.text], ['said', '在呢。'])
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
