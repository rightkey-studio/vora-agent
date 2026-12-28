import assert from 'node:assert/strict'
import test from 'node:test'

const sounds = []
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.Audio = class {
  constructor(address) { this.address = address; this.played = 0; sounds.push(this) }
  async play() { this.played++; this.onplay() }
  pause() { this.paused = true; this.onpause?.() }
}
const { hush, toggle } = await import('./player.mjs')
const { calls } = await import('../call/store.mjs')

test('another sound ends the one before, and one that comes too late is not played', async () => {
  const late = Promise.withResolvers()
  await toggle('a', async () => 'a.mp3')
  const slow = toggle('b', () => late.promise)
  assert.equal(sounds[0].paused, true)
  await toggle('c', async () => 'c.mp3')
  late.resolve('b.mp3')
  await slow
  assert.deepEqual(sounds.map(sound => sound.address), ['a.mp3', 'c.mp3'])
  hush('a')
  assert.equal(sounds[1].paused, undefined, 'only its own sound is stopped')
  hush()
  assert.equal(sounds[1].paused, true)
})

test('what cannot be played says why, and the next press tries again', async () => {
  await assert.rejects(toggle('d', async () => { throw Object.assign(new Error('gone'), { code: 'not-found' }) }), { code: 'not-found' })
  await assert.rejects(toggle('d', async () => { throw new TypeError('no') }), { code: 'voice-sound' })
  await toggle('d', async () => 'd.mp3')
  assert.equal(sounds.at(-1).played, 1)
  hush()
})

test('nothing plays into a call', async t => {
  await toggle('e', async () => 'e.mp3')
  t.mock.method(calls, 'getSnapshot', () => ({ state: 'talking' }))
  await assert.rejects(toggle('f', async () => 'f.mp3'), { code: 'voice-on-call' })
})
