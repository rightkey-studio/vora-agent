import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mock, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { readingTime } from '../companion/page/mind.mjs'
import { SIDE, footOf } from './foot.mjs'
import { labels } from './labels.mjs'
import { followPartner } from './news.mjs'

// `look.mjs` takes a color helper from a component, which plain Node does not read.
const out = await mkdtemp(join(tmpdir(), 'vora-orb-'))
await symlink(join(import.meta.dirname, '../../../node_modules'), join(out, 'node_modules'))
await build({ entryPoints: [join(import.meta.dirname, 'look.mjs')], outdir: out, outExtension: { '.js': '.mjs' }, bundle: true, format: 'esm', platform: 'node', external: ['react'] })
const { RANGES, USUAL, isChanged, orbProps, partnerOf, readOrb } = await import(pathToFileURL(join(out, 'look.mjs')))
await rm(out, { recursive: true })

test('kept settings are used one by one, and what makes no sense is as usual', () => {
  for (const kept of [undefined, null, 'x', {}, { size: 'huge', flow: 99, brightness: '1', response: NaN, color: 'red', face: 3 }]) assert.deepEqual(readOrb(kept), USUAL)
  const own = { on: false, face: 'clara', size: 'large', color: '#123456', light: '#ABCDEF', flow: RANGES.flow[1], brightness: .5, response: 0, follow: false, still: true }
  assert.deepEqual(readOrb(own), own)
  assert.deepEqual(readOrb(JSON.parse(JSON.stringify(own))), own)
  assert.equal(isChanged({ ...USUAL, on: false }), false)
  assert.equal(isChanged({ ...USUAL, light: '#ABCDEF' }), true)
})

test('its color follows the chat bubble until it has one, and its light the color', () => {
  const look = (orb, more) => orbProps({ orb: { ...USUAL, ...orb }, reduced: false, ...more })
  const usual = look({}), green = look({}, { bubble: '#1B8445' })
  assert.equal(green.color, '#1B8445')
  assert.notEqual(green.highlight, usual.highlight)
  assert.deepEqual([look({ color: '#7A4FE0', light: '#FFFFFF' }, { bubble: '#1B8445' })].map(row => [row.color, row.highlight]), [['#7A4FE0', '#FFFFFF']])
  assert.deepEqual([look({}).paused, look({ still: true }).paused, look({}, { reduced: true }).paused], [false, true, true])
})

test('the ball is of the one it is set to, else of who was talked to last, else Vora', () => {
  const [clara, vora, nora] = [{ id: 'clara' }, { id: 'vora', kind: 'default' }, { id: 'nora' }], partners = [clara, vora, nora]
  const of = (face, recent, everyone = partners) => partnerOf({ ...USUAL, face }, everyone, recent)
  assert.equal(of('nora', ['clara']), nora)
  assert.equal(of('talk', [null, 'gone', 'clara', 'nora']), clara)
  assert.equal(of('none', [undefined, null]), vora)
  // The one it was set to is gone.
  assert.equal(of('gone', ['clara']), clara)
  assert.equal(of('none', [], []), undefined)
})

test('it stands on one line and goes over what reaches under it', () => {
  const room = { right: 1200, bottom: 800, height: 750 }
  const foot = (left, right, top, bottom) => ({ left, right, top, bottom, width: right - left })
  assert.equal(footOf(room, [], 48), 22)
  assert.equal(footOf(room, [], 60), 16)
  // A bar in the middle does not reach it; a hidden one is nowhere.
  assert.equal(footOf(room, [foot(400, 1200 - SIDE - 48 - 12, 740, 784), foot(0, 0, 0, 0)], 48), 22)
  assert.equal(footOf(room, [foot(400, 1130, 740, 784)], 48), 72)
  // It stays in a room that is too low.
  assert.equal(footOf({ ...room, height: 90 }, [foot(400, 1130, 740, 784)], 48), 30)
})

test('the words are there in both languages', () => {
  const shape = value => typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value
  assert.deepEqual(shape(labels.zh), shape(labels.en))
})

let seq = 0
const row = (role, content, more) => ({ seq: ++seq, id: 'row-' + seq, role, content, createdAt: 1_760_000_000_000 + seq * 1000, ...more })
const said = text => row('assistant', { text })
/** Settles what was asked of the fake Host. */
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
async function follow(t, first = {}) {
  mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => mock.timers.reset())
  const host = { chat: { messages: [said('早')], work: [], replying: false, interactions: [], ...first }, hear: null, reads: 0 }
  const news = followPartner({ partnerId: 'vora', lang: 'zh', subscribe: hear => { host.hear = hear; return () => { host.hear = null } },
    async request(operation, payload) { host.reads++; assert.deepEqual([operation, payload.chatId], ['partners/chat', 'vora']); if (!host.chat) throw new Error('away'); return host.chat } })
  t.after(() => news.stop())
  await settle()
  return { host, news, async change(patch, kind = 'message') {
    host.chat = patch && { ...host.chat, ...patch }
    host.hear({ type: 'chat-changed', chatId: 'vora', kind })
    mock.timers.tick(120)
    await settle()
  } }
}

test('what a partner says is told once and stays as a number until the chat is seen', async t => {
  const { host, news, change } = await follow(t)
  assert.deepEqual(news.getSnapshot(), { state: 'idle', unread: 0, peek: null })
  await change({ messages: [...host.chat.messages, said('做好了')] })
  assert.deepEqual([news.getSnapshot().unread, news.getSnapshot().peek.text], [1, '做好了'])
  mock.timers.tick(readingTime('做好了'))
  assert.deepEqual([news.getSnapshot().unread, news.getSnapshot().peek], [1, null])
  news.look(true)
  assert.equal(news.getSnapshot().unread, 0)
  await change({ messages: [...host.chat.messages, said('还有一件事')] })
  news.look(false)
  assert.deepEqual([news.getSnapshot().unread, news.getSnapshot().peek], [0, null])
})

test('what waits for the user keeps its number after it was told', async t => {
  const { news, change } = await follow(t)
  await change({ interactions: [{ id: 'a1', kind: 'approval' }] })
  assert.deepEqual([news.getSnapshot().unread, news.getSnapshot().peek.key], [1, 'a1'])
  mock.timers.tick(20_000)
  assert.deepEqual([news.getSnapshot().unread, news.getSnapshot().peek], [1, null])
  await change({ interactions: [] })
  assert.equal(news.getSnapshot().unread, 0)
})

test('it thinks while the partner works and speaks while words come', async t => {
  const { host, news, change } = await follow(t)
  await change({ replying: true })
  assert.equal(news.getSnapshot().state, 'thinking')
  const reads = host.reads
  host.hear({ type: 'chat-changed', chatId: 'vora', kind: 'delta', block: 'reasoning' })
  assert.equal(news.getSnapshot().state, 'thinking')
  host.hear({ type: 'chat-changed', chatId: 'clara', kind: 'delta', block: 'text' })
  assert.equal(news.getSnapshot().state, 'thinking')
  host.hear({ type: 'chat-changed', chatId: 'vora', kind: 'delta', block: 'text' })
  assert.equal(news.getSnapshot().state, 'speaking')
  mock.timers.tick(1500)
  await settle()
  assert.deepEqual([news.getSnapshot().state, host.reads], ['thinking', reads])
  await change({ replying: false })
  assert.equal(news.getSnapshot().state, 'idle')
})

test('a Host that was away is asked again when it is back', async t => {
  const { host, news, change } = await follow(t, { replying: true })
  const { chat } = host
  await change(null)
  assert.equal(news.getSnapshot().state, 'idle')
  host.chat = chat
  host.hear({ type: 'host.status', state: 'ready' })
  mock.timers.tick(120)
  await settle()
  assert.equal(news.getSnapshot().state, 'thinking')
})
