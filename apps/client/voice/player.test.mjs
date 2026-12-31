import assert from 'node:assert/strict'
import test from 'node:test'

const sounds = []
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.Audio = class {
  constructor(address) { this.address = address; this.played = 0; sounds.push(this) }
  async play() { this.played++; this.onplay() }
  pause() { this.paused = true; this.onpause?.() }
}
const { hush, player, toggle } = await import('./player.mjs')
const { sole } = await import('../../../packages/ui/sole.mjs')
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

test('back to one that is still being read, it is played once', async () => {
  const before = sounds.length, reads = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()]
  const presses = ['g', 'h', 'g'].map((owner, press) => toggle(owner, () => reads[press].promise))
  reads.forEach((read, press) => read.resolve(press + '.mp3'))
  await Promise.all(presses)
  assert.deepEqual(sounds.slice(before).map(sound => sound.address), ['2.mp3'])
  hush()
})

test('a file of the conversation and a voice message are not heard at once', async () => {
  const file = new Audio('file.mp3')
  file.onplay = () => sole(file)
  await toggle('i', async () => 'i.mp3')
  const voice = sounds.at(-1)
  await file.play()
  assert.deepEqual([voice.paused, player.getSnapshot()], [true, { owner: 'i', playing: false, at: 0 }])
  await toggle('i')
  assert.deepEqual([file.paused, player.getSnapshot().playing, voice.played], [true, true, 2])
  hush()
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
