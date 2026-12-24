import assert from 'node:assert/strict'
import test from 'node:test'
import { contextGroups, contextRows, countText, tokensIn } from './context-rows.mjs'

test('parts are grouped by what they are, and the talk by when it was read', () => {
  const rows = contextRows([
    { section: 'before', kind: 'input', text: '早先' }, { section: 'now', kind: 'soul', text: 'SOUL' }, { section: 'now', kind: 'input', text: '现在' },
    { section: 'after', kind: 'tool-call', name: 'bash', text: 'ls' }, { section: 'now', kind: 'something-new', name: 'raw', text: 'x' },
  ], 'zh')
  assert.deepEqual(contextGroups(rows).map(group => [group.id, group.rows.map(row => row.label)]), [
    ['partner', ['人格']], ['engine', ['引擎附加']], ['history', ['用户消息']], ['message', ['用户消息']], ['after', ['调用']],
  ])
  const cut = contextRows([{ section: 'now', kind: 'soul', text: 'a'.repeat(400), length: 4000 }], 'en')[0]
  assert.deepEqual([cut.label, cut.tokens], ['Personality', 1000], 'a cut text weighs what all of it did')
  assert.equal(contextRows([{ section: 'now', kind: 'tool', name: 'later', text: 'aaaa', deferred: true }], 'en')[0].tokens, 0, 'what was not read weighs nothing')
})

test('counts are short', () => {
  assert.deepEqual([999, 1000, 1500, 17618].map(countText), ['999', '1k', '1.5k', '18k'])
  assert.equal(tokensIn('你好吗好'), 3)
})
