import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDelivery, lastCanvas, nameFrom, obstacle, readCanvas, withCanvas } from './handover.mjs'

const url = 'https://vora.example/projects/p1/canvases/c1'

test('A message names its canvas for the partner, and the conversation reads it back', () => {
  for (const lang of ['zh', 'en']) for (const [text, name] of [['做三张\n傍晚的备选', '夏季大片 / 主视觉'], ['', 'a」b” c'], ['看 https://a.b/projects/x/canvases/y', 'n']]) {
    const message = withCanvas(text, { name, url }, lang)
    assert(message.endsWith(url))
    assert.deepEqual(readCanvas(message), { text, canvas: { name, projectId: 'p1', canvasId: 'c1', references: [] } })
    const source = { kind: 'upload', id: 'u1' }
    const taken = withCanvas(text, { name, url }, lang, [{ name: '海边 {1}\n全身」 {', source }, { name: '说明', source: { kind: 'text', id: 't1' } }])
    assert(taken.includes(JSON.stringify(source)))
    assert.deepEqual(readCanvas(taken), { text, canvas: { name, projectId: 'p1', canvasId: 'c1',
      references: [{ name: '海边 {1} 全身」 {', asset: { kind: 'upload', id: 'u1', file: 'u1', video: false } }, { name: '说明', asset: null }] } })
  }
  for (const plain of ['你好', url, '在这张画布里做', withCanvas('a', { name: 'n', url }, 'zh') + '\n再说一句']) assert.equal(readCanvas(plain), null)
})

test('A canvas takes the first ten characters asked of it', () => {
  assert.equal(nameFrom('  主视觉再补\n三张傍晚的备选图 ', '画布 2'), '主视觉再补 三张傍晚')
  assert.equal(nameFrom('👩‍🎨', '画布 2').length > 0, true)
  assert.equal(nameFrom(' \n', '画布 2'), '画布 2')
})

test('What keeps a partner from a canvas is named, nearest cause first', () => {
  const partner = { status: 'active', engine: { available: true } }
  const on = { enabled: true, status: 'on' }
  assert.equal(obstacle(partner, on), null)
  assert.equal(obstacle(partner, undefined), null)
  assert.equal(obstacle({ ...partner, status: 'paused' }, { enabled: false }), 'paused')
  assert.equal(obstacle({ ...partner, engine: { available: false } }, on), 'engine')
  assert.equal(obstacle(partner, { enabled: false, status: 'off' }), 'connector-off')
  assert.equal(obstacle(partner, { enabled: true, status: 'off' }), 'disconnected')
  assert.equal(obstacle(partner, { enabled: true, status: 'failed' }), 'connect-failed')
  assert.equal(obstacle(partner, { enabled: true, status: 'connecting' }), null)
})

function host(...outcomes) {
  const seen = []
  return { seen, request: async (operation, payload) => {
    seen.push([operation, payload])
    const next = outcomes.shift()
    if (next instanceof Error) throw next
    return next
  } }
}
const failed = code => Object.assign(Error(code), { code })
const message = { chatId: 'a', text: 'x' }

test('After a lost answer the same message is sent again only when it did not arrive', async () => {
  const arrived = host(failed('unknown-outcome'), { status: 'queued' })
  const deliver = createDelivery(arrived.request)
  await assert.rejects(deliver(message))
  await deliver(message)
  assert.deepEqual(arrived.seen.map(([operation]) => operation), ['partners/send', 'partners/status'])
  assert.equal(arrived.seen[1][1].clientId, arrived.seen[0][1].clientId)

  const missed = host(failed('unknown-outcome'), { status: 'unknown' }, {})
  const again = createDelivery(missed.request)
  await assert.rejects(again(message))
  await again(message)
  assert.deepEqual(missed.seen.map(([operation]) => operation), ['partners/send', 'partners/status', 'partners/send'])
  assert.notEqual(missed.seen[2][1].clientId, missed.seen[0][1].clientId)
})

test('A refused message, or another one, is simply sent', async () => {
  const refused = host(failed('partner-unavailable'), {})
  const deliver = createDelivery(refused.request)
  await assert.rejects(deliver(message))
  await deliver(message)
  const changed = host(failed('unknown-outcome'), {})
  const other = createDelivery(changed.request)
  await assert.rejects(other(message))
  await other({ ...message, text: 'y' })
  for (const { seen } of [refused, changed]) assert.deepEqual(seen.map(([operation]) => operation), ['partners/send', 'partners/send'])
})

test('A conversation is about the canvas named last in it', () => {
  const on = id => ({ text: withCanvas('做图', { name: 'n', url: `https://vora.test/projects/p/canvases/${id}` }, 'zh') })
  assert.equal(lastCanvas([on('a'), on('b'), { text: '好的' }, {}]), 'b')
  assert.equal(lastCanvas([{ text: '你好' }]), undefined)
})
