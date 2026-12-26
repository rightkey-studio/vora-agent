// How many requests an engine account gets at once, and how it recovers from a rate limit.
import test from 'node:test'
import assert from 'node:assert/strict'
import { AccountLimiter } from './limiter.js'
import { fakeClock, settled } from './test-kit.mjs'

const SECOND = 1000
const MINUTE = 60 * SECOND

function line(limiter) {
  const slots = {}
  const order = []
  const ask = (name, request) => limiter.acquire({ account: 'deepseek', lane: 'group', limit: 3, ...request }).then(slot => { slots[name] = slot; order.push(name) })
  return { slots, order, ask }
}

test('a group has three at once on an account, and the next goes when one is through', async () => {
  const limiter = new AccountLimiter({ clock: fakeClock() })
  const { slots, order, ask } = line(limiter)
  for (const name of ['a', 'b', 'c', 'd', 'e']) void ask(name)
  await settled()
  assert.deepEqual([order, limiter.state('deepseek')], [['a', 'b', 'c'], { running: 3, waiting: 2, allowed: null }])
  slots.b.release()
  slots.b.release()
  await settled()
  assert.deepEqual(order, ['a', 'b', 'c', 'd'], 'released twice, it makes room once')
})

test('accounts do not hold up one another; groups on the same account share it', async () => {
  const limiter = new AccountLimiter({ clock: fakeClock() })
  const { order, ask } = line(limiter)
  for (const name of ['a1', 'a2', 'a3']) void ask(name, { lane: 'A' })
  void ask('b1', { lane: 'B' })
  void ask('codex', { lane: 'B', account: 'codex' })
  await settled()
  assert.deepEqual(order, ['a1', 'a2', 'a3', 'codex'])
  void ask('chat', { lane: null, limit: undefined, priority: 'first' })
  await settled()
  assert.equal(order.at(-1), 'chat', 'a partner’s own chat is held back by the rate limit alone')
})

test('a partner named with an @ goes before those who only decided to answer', async () => {
  const limiter = new AccountLimiter({ clock: fakeClock() })
  const { slots, order, ask } = line(limiter)
  void ask('running', { limit: 1 })
  void ask('normal', { limit: 1 })
  void ask('second', { limit: 1 })
  void ask('named', { limit: 1, priority: 'first' })
  await settled()
  for (const name of ['running', 'named', 'normal']) { slots[name].release(); await settled() }
  assert.deepEqual(order, ['running', 'named', 'normal', 'second'])
})

test('a rate limit brings the account down to one at a time over all groups, then up again one by one', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  for (const name of ['a', 'b']) void ask(name)
  await settled()
  slots.a.limited()
  slots.a.release()
  slots.b.release()
  for (const name of ['c', 'd']) void ask(name)
  for (const name of ['e', 'f']) void ask(name, { lane: 'other' })
  void ask('chat', { lane: null, limit: undefined })
  await clock.advance(14 * SECOND)
  assert.deepEqual(order, ['a', 'b'], 'nothing is asked during the pause')
  await clock.advance(SECOND)
  assert.deepEqual([order.slice(2), limiter.state('deepseek').allowed], [['c'], 1])
  slots.c.release()
  await settled()
  assert.deepEqual(order.slice(2), ['c', 'd'], 'one after another')
  await clock.advance(MINUTE)
  assert.deepEqual([order.slice(2), limiter.state('deepseek').allowed], [['c', 'd', 'e'], 2])
  await clock.advance(MINUTE)
  assert.deepEqual([order.slice(2), limiter.state('deepseek').allowed], [['c', 'd', 'e', 'f'], 3])
  await clock.advance(10 * MINUTE)
  assert.deepEqual([order.at(-1), limiter.state('deepseek').allowed], ['chat', null])
})

test('while the refusals go on the pause grows to five minutes, and one that goes through ends that', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const refusedAfter = async () => {
    const from = clock.now()
    let slot
    void limiter.acquire({ account: 'x' }).then(got => { slot = got })
    await settled()
    while (!slot) await clock.advance(SECOND)
    return { waited: (clock.now() - from) / SECOND, slot }
  }
  const waits = []
  for (let index = 0; index < 7; index += 1) {
    const { waited, slot } = await refusedAfter()
    waits.push(waited)
    slot.limited()
    slot.limited()
    slot.release()
  }
  assert.deepEqual(waits, [0, 15, 30, 60, 120, 240, 300])
  const { slot } = await refusedAfter()
  slot.release()
  const next = await refusedAfter()
  next.slot.limited(42 * SECOND)
  next.slot.release()
  assert.equal((await refusedAfter()).waited, 42, 'the engine’s own word counts when it is longer')
})

test('a place given back unused says nothing about the account', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const refuse = async () => {
    const asked = limiter.acquire({ account: 'a' })
    await clock.advance(5 * 60_000)
    const slot = await asked
    slot.limited()
    slot.release()
  }
  for (let round = 0; round < 3; round += 1) await refuse()
  const { openAt } = limiter.account('a')
  assert.equal(openAt - clock.now(), 60_000)
  const asked = limiter.acquire({ account: 'a' })
  await clock.advance(60_000)
  ;(await asked).release({ unused: true })
  const again = await limiter.acquire({ account: 'a' })
  again.limited()
  assert.equal(limiter.account('a').openAt - clock.now(), 120_000)
  again.release()
})

test('an engine that tries again itself keeps its place and holds the others back', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  void ask('a')
  await settled()
  slots.a.limited()
  void ask('b')
  await clock.advance(MINUTE)
  assert.deepEqual(order, ['a'])
  slots.a.resumed()
  await settled()
  assert.deepEqual([order, limiter.state('deepseek').allowed], [['a'], 1], 'still one at a time')
  slots.a.release()
  await settled()
  assert.deepEqual(order, ['a', 'b'])
})

test('one that waits too long says so once, and one that is stopped leaves the line', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  const later = []
  const controller = new AbortController()
  void ask('a', { limit: 1 })
  void ask('b', { limit: 1, onLater: () => later.push('b') })
  const stopped = ask('c', { limit: 1, priority: 'first', signal: controller.signal, onLater: () => later.push('c') })
  await clock.advance(14 * SECOND)
  controller.abort(new Error('停'))
  await assert.rejects(stopped, { message: '停' })
  assert.deepEqual(later, [])
  await clock.advance(MINUTE)
  assert.deepEqual(later, ['b'])
  slots.a.release()
  await settled()
  assert.deepEqual([order, clock.pending()], [['a', 'b'], 0])
  await assert.rejects(limiter.acquire({ account: 'x', signal: controller.signal }), { message: '停' })
})

test('a group’s own limit is of the whole group, whatever accounts its members are on', async () => {
  const limiter = new AccountLimiter({ clock: fakeClock() })
  const { slots, order, ask } = line(limiter)
  void ask('a', { account: 'deepseek' })
  void ask('b', { account: 'codex' })
  void ask('c', { account: 'gemini' })
  void ask('d', { account: 'deepseek' })
  void ask('e', { account: 'codex', priority: 'first' })
  void ask('other', { account: 'codex', lane: 'another' })
  await settled()
  assert.deepEqual(order, ['a', 'b', 'c', 'other'], 'another group on the same account is not held back')
  slots.c.release()
  await settled()
  assert.deepEqual(order.slice(4), ['e'], 'the place goes to the first in the group’s line, on whatever account')
  slots.a.release()
  await settled()
  assert.deepEqual(order.slice(5), ['d'])
})

test('one that leaves the line, and an account that opens again, let the others of the group go', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  void ask('a', { limit: 1, account: 'codex' })
  await settled()
  slots.a.limited()
  slots.a.release()
  void ask('held', { limit: 1, account: 'codex', since: 0 })
  void ask('free', { limit: 1, account: 'gemini' })
  await settled()
  assert.deepEqual(order, ['a', 'free'], 'an account that is held up does not keep the group’s place')
  slots.free.release()
  await clock.advance(MINUTE)
  assert.deepEqual(order, ['a', 'free', 'held'])
})

test('an engine that goes on trying loses its place in the end', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  void ask('stuck', { limit: 1 })
  void ask('next', { limit: 1 })
  await settled()
  slots.stuck.limited()
  await clock.advance(MINUTE)
  assert.deepEqual(order, ['stuck'])
  await clock.advance(MINUTE)
  assert.deepEqual([order, limiter.state('deepseek').running], [['stuck', 'next'], 1])
  slots.stuck.resumed()
  slots.stuck.release()
  assert.equal(limiter.state('deepseek').running, 1, 'what it says later changes nothing')
})

test('the partners’ own chats take no place from the groups, and are not held up for minutes', async () => {
  const clock = fakeClock()
  const limiter = new AccountLimiter({ clock })
  const { slots, order, ask } = line(limiter)
  for (const name of ['chat1', 'chat2', 'chat3']) void ask(name, { lane: null, limit: undefined })
  void ask('a')
  await settled()
  assert.deepEqual(order, ['chat1', 'chat2', 'chat3', 'a'])
  slots.a.limited(5 * MINUTE)
  slots.a.release()
  void ask('chat4', { lane: null, limit: undefined, atMost: 10 * SECOND })
  void ask('b')
  await clock.advance(9 * SECOND)
  assert.equal(order.length, 4)
  await clock.advance(SECOND)
  assert.deepEqual(order.slice(4), ['chat4'])
})
