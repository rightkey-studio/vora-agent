/** What Codex asks and what it gets back, with and without waiting. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { alongQuestions, alongReply, asksAlong, responseFromPartnerAnswer } from './request-user-input.js'

test('a skipped question goes back with no answer, a chosen one with the label as Codex wrote it', () => {
  const answer = { answers: [{ id: 'a', selected: ['红 (Recommended)'], custom: ' ' }, { id: 'b', selected: [] }] }
  assert.deepEqual(responseFromPartnerAnswer([{ id: 'a' }, { id: 'b' }, { id: 'c' }], answer), { answers: { a: { answers: ['红 (Recommended)'] }, b: { answers: [] }, c: { answers: [] } } })
})

test('only an item that carries questions asks, and an answer names each by its place in the item', () => {
  assert.equal(asksAlong({ type: 'agentMessage', text: '你好' }), false)
  assert.equal(asksAlong({ type: 'agentMessage', text: '', questions: [{ title: '' }] }), false)
  const asked = [{ title: '' }, { title: '颜色？', options: ['红', ' ', '蓝'] }, { title: '写给谁？', options: null }]
  assert.equal(asksAlong({ type: 'agentMessage', questions: asked }), true)
  const questions = alongQuestions(asked)
  assert.deepEqual(questions, [{ id: 'question-2', question: '颜色？', options: [{ label: '红' }, { label: '蓝' }], multiSelect: false }, { id: 'question-3', question: '写给谁？', options: [], multiSelect: false }])
  const reply = alongReply('call-1', questions, { answers: [{ id: 'question-2', selected: ['蓝'] }, { id: 'question-3', selected: [] }] })
  const rows = JSON.parse(/^<send_user_message_question_reply>\n(.+)\n<\/send_user_message_question_reply>$/u.exec(reply)[1])
  assert.deepEqual(rows.map(row => [JSON.parse(row.questionItemId), row.question]), [[['request_user_input_async', 'call-1', 1], '颜色？'], [['request_user_input_async', 'call-1', 2], '写给谁？']])
  assert.equal(rows[0].answer, '蓝')
  assert.match(rows[1].answer, /跳过.+不代表同意/)
})
