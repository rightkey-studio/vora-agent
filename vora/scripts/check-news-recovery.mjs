import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NewsStore } from '../packages/dsh-news/dsh/store.js'
import { NewsEngine, dueReportsSince } from '../packages/dsh-news/dsh/engine.js'
import { ConfigurationError } from '../packages/dsh-news/dsh/model.js'
import { current } from '../packages/dsh-news/dsh/runtime.js'
import { paidRequest, ProviderRejectedError } from '../packages/dsh-news/dsh/providers/receipts.js'
import { escapeControlCharsInStrings } from '../packages/dsh-news/dsh/providers/llm.js'
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'news-recovery-')))
let now = Date.parse('2026-09-29T08:00:00Z')
const store = new NewsStore(join(dir, 'news.sqlite'), { seed: false, now: () => now })
const settings = () => ({ collectEnabled: false, modelCallsEnabled: false })
let sends = 0,
  started
const ready = new Promise((resolve) => {
  started = resolve
})
const request = { service: 'fixture', purpose: 'shutdown', subject: 'one', identity: { version: 1 } }
const handlers = {
  async recover() {
    const result = await paidRequest(request, async () => {
      sends++
      started()
      await new Promise((resolve) => current().signal.addEventListener('abort', resolve, { once: true }))
      return { response: { saved: true } }
    })
    current().signal.throwIfAborted()
    return result.response
  },
}
const engine = new NewsEngine({}, store, { settings, model: { close() {} }, handlers })
try {
  assert.deepEqual(JSON.parse(escapeControlCharsInStrings('{"text":"line\nbreak and \\\"quote\\\""}')), {
    text: 'line\nbreak and "quote"',
  })
  const job = store.enqueue('recover', {}, 'shutdown-fixture')
  engine.tick()
  await ready
  await engine.close()
  assert.equal(store.job(job.id).status, 'queued')
  assert.equal(
    store.one('SELECT status FROM receipts').status,
    'received',
    'response commits before shutdown recovery',
  )
  const restored = new NewsEngine({}, store, { settings, model: { close() {} }, handlers })
  await restored.run(store.claim(restored.owner))
  assert.equal(store.job(job.id).status, 'completed')
  assert.equal(sends, 1, 're-enable consumes saved response without another call')
  await restored.close()
  const backoff = new NewsEngine({}, store, {
    settings,
    model: { close() {} },
    handlers: {
      rate() {
        throw new ProviderRejectedError('429', 429, true)
      },
      config() {
        throw new ConfigurationError('no model')
      },
    },
  })
  const limited = store.enqueue('rate', {}, '429')
  for (let attempt = 1; attempt <= 4; attempt++) {
    await backoff.run(store.claim(backoff.owner))
    const row = store.job(limited.id)
    assert.equal(row.attempts, attempt)
    assert.equal(row.status, attempt === 4 ? 'failed' : 'queued')
    now = row.available_at + 1
  }
  const waiting = store.enqueue('config', {}, 'config')
  await backoff.run(store.claim(backoff.owner))
  assert.equal(store.job(waiting.id).status, 'waiting')
  const claimed = store.enqueue('unknown', {}, 'ownership')
  const claim = store.claim('previous')
  assert.equal(claim.id, claimed.id)
  store.run('UPDATE jobs SET owner=? WHERE id=?', 'new-owner', claim.id)
  assert.equal(store.finish(claim.id, 'completed', { wrong: true }, null, 0, 'previous'), false)
  assert.equal(store.job(claim.id).owner, 'new-owner')
  await backoff.close()
  const due = dueReportsSince(Date.parse('2026-09-29T02:00:00Z'), Date.parse('2026-09-26T02:00:00Z'))
  assert.deepEqual(
    due.filter((x) => x.kind === 'daily').map((x) => x.key),
    ['2026-09-26', '2026-09-27', '2026-09-28', '2026-09-29'],
  )
  console.log(
    'news recovery checks passed: escaped JSON, stop/re-enable after saved response, no duplicate send, bounded 429 retries, waiting configuration, lease takeover and missed report schedules',
  )
} finally {
  store.close()
  rmSync(dir, { recursive: true, force: true })
}
