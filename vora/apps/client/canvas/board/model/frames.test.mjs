import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardFrames, createFramePool, videoFrameKey } from './frames.mjs'

test('a material and a generation node can share the same file without colliding with an upload', () => {
  const result = { kind: 'generation', id: 'one', generation_id: 'task' }
  const material = { kind: 'generation', id: 'one' }
  assert.equal(videoFrameKey(result), videoFrameKey(material))
  assert.notEqual(videoFrameKey(material), videoFrameKey({ kind: 'upload', id: 'one' }))
  assert.equal(videoFrameKey(null), '')
})

test('boards do not share decoded frames with a different canvas', () => {
  const board = {}
  assert.equal(boardFrames(board), boardFrames(board))
  assert.notEqual(boardFrames(board), boardFrames({}))
})

test('the same asset shares pending and ready frames across URL renewal until its last node leaves', async () => {
  const requests = []
  const pool = createFramePool(async src => { requests.push(src); return { image: {} } })
  const first = pool.acquire('upload:1', 'old')
  const second = pool.acquire('upload:1', 'new')
  assert.equal(first.frame, second.frame)
  const frame = await first.frame
  first.release()
  first.release()
  const third = pool.acquire('upload:1', 'new')
  assert.equal(await third.frame, frame)
  second.release()
  third.release()
  const next = pool.acquire('upload:1', 'new')
  assert.notEqual(await next.frame, frame)
  next.release()
  assert.deepEqual(requests, ['old', 'new'])
})

test('unmounting cancels queued work and aborts decoding only when nobody still needs it', async () => {
  const started = []
  const pool = createFramePool((src, signal) => new Promise(resolve => {
    started.push(src)
    if (src === 'last') resolve('done')
    else signal.addEventListener('abort', () => resolve(null))
  }), 1)
  const a = pool.acquire('a', 'first')
  const b = pool.acquire('a', 'first')
  const gone = pool.acquire('b', 'skip')
  const last = pool.acquire('c', 'last')
  gone.release()
  a.release()
  assert.equal(await gone.frame, null)
  assert.deepEqual(started, ['first'])
  b.release()
  assert.equal(await b.frame, null)
  assert.equal(await last.frame, 'done')
  assert.deepEqual(started, ['first', 'last'])
  last.release()
})

test('capture errors fall back without blocking the next file or pinning a failed lease', async () => {
  const pool = createFramePool(async src => {
    if (src === 'bad') throw Error('decoder failed')
    return src
  }, 1)
  const failed = pool.acquire('upload:1', 'bad')
  const other = pool.acquire('generation:1', 'ok')
  assert.equal(await failed.frame, null)
  failed.release()
  assert.equal(await other.frame, 'ok')
  other.release()
  const retry = pool.acquire('upload:1', 'replacement')
  assert.equal(await retry.frame, 'replacement')
  retry.release()
})
