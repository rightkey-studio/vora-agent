import assert from 'node:assert/strict'
import test from 'node:test'
import { createSharing } from './share.mjs'

const closed = { allowed: true, on: false, link: null, prompt: true, download: false, clone: true }
const tick = () => new Promise(resolve => setImmediate(resolve))

test('Changes made while one is written go out together afterwards, and the link comes with the first', async () => {
  const sent = [], answers = []
  const sharing = createSharing({ canvasId: 'c', failed: assert.fail, request: async (operation, payload) => {
    if (operation === 'canvas/share/read') return { share: closed }
    sent.push(payload)
    await new Promise(resolve => answers.push(resolve))
    const { canvasId, ...rights } = payload
    return { share: { ...rights, link: 'https://vora.test/canvas/t' } }
  } })
  await sharing.read()
  const done = sharing.change({ on: true })
  sharing.change({ download: true })
  sharing.change({ clone: false })
  assert.deepEqual(sharing.get().share, { ...closed, on: true, download: true, clone: false })
  answers.shift()()
  await tick()
  answers.shift()()
  await done
  assert.deepEqual(sent.map(({ on, download, clone }) => [on, download, clone]), [[true, false, true], [true, true, false]])
  assert.deepEqual(sharing.get().share, { allowed: true, on: true, link: 'https://vora.test/canvas/t', prompt: true, download: true, clone: false })
})

test('A change that is refused goes back to what Vora has, and says so', async () => {
  let failures = 0
  const sharing = createSharing({ canvasId: 'c', failed: () => failures++, request: async operation => { if (operation === 'canvas/share/read') return { share: closed }; throw Error('offline') } })
  await sharing.read()
  await sharing.change({ on: true })
  assert.deepEqual([sharing.get().share, failures], [closed, 1])
})
