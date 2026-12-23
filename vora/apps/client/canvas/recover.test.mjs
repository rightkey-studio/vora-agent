import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recover } from './recover.mjs'

const waits = [1, 1, 1]
function answers(...list) {
  const asked = []
  return { asked, fetch: async src => { asked.push(src); const next = list.shift(); if (next instanceof Error) throw next; return new Response('x', { status: next }) } }
}

test('A picture lost to a passing failure is drawn again once it can be read', async () => {
  const { asked, fetch } = answers(503, new TypeError('failed'), 200)
  assert.equal(await recover('/p', 1, { fetch, waits }), true)
  assert.equal(asked.length, 3)
})

test('A file that is gone or refused is asked for once', async () => {
  for (const status of [404, 403]) {
    const { asked, fetch } = answers(status, 200)
    assert.equal(await recover('/p', 1, { fetch, waits }), false)
    assert.equal(asked.length, 1)
  }
})

test('Tries run out, also for a file that reads but never draws', async () => {
  const down = answers(503, 503, 503, 200)
  assert.equal(await recover('/p', 1, { fetch: down.fetch, waits }), false)
  assert.equal(down.asked.length, 3)
  const broken = answers(200, 200, 200, 200)
  const draws = []
  for (let failures = 1; await recover('/p', failures, { fetch: broken.fetch, waits }); failures++) draws.push(failures)
  assert.deepEqual(draws, [1, 2, 3])
})

test('Nothing is asked for a picture no longer on the page', async () => {
  const stop = new AbortController()
  const { asked, fetch } = answers(200)
  const waiting = recover('/p', 1, { fetch, waits: [10_000], signal: stop.signal })
  stop.abort()
  assert.equal(await waiting, false)
  assert.equal(asked.length, 0)
})
