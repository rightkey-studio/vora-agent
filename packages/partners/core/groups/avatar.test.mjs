import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HUES, faceWords, freshAvatar, lastingAvatar, readAvatar, textAvatar } from './avatar.js'

test('words in a picture are its first four letters as a reader counts them', () => {
  assert.deepEqual(faceWords(' 登录 功能测试'), ['登', '录', '功', '能'])
  assert.deepEqual(faceWords('👨‍👩‍👧e\u0301x'), ['👨‍👩‍👧', 'e\u0301', 'x'])
  assert.deepEqual(readAvatar(textAvatar('A:B', 58)), { kind: 'text', words: ['A', ':', 'B'], hue: 58 })
  for (const wrong of ['text:58:', 'text:58:五个字太长', 'text:58:有 空', 'text:361:好', 'text:58:' + 'e' + '\u0301'.repeat(80), 'icon:paint:361', 'icon::3', 'upload:a.png', '']) assert.equal(readAvatar(wrong), null, wrong)
})

test('new groups differ in colour until every colour is taken, then share the least used', () => {
  const taken = []
  for (let index = 0; index < HUES.length; index++) taken.push(freshAvatar(taken))
  assert.deepEqual(new Set(taken.map(avatar => readAvatar(avatar).hue)), new Set(HUES))
  assert.equal(freshAvatar([...taken, taken[0], 'upload:x.png', 'icon:paint:41']), taken[1])
  assert.equal(lastingAvatar('some-id'), lastingAvatar('some-id'))
  assert.ok(readAvatar(lastingAvatar('some-id')))
})
