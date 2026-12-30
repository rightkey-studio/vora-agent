/** What an ACP agent asks and what its form gets back. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { formContent, questionsOf } from './elicitation.js'

const form = { requestedSchema: { required: [], properties: {
  q0: { type: 'string', title: '颜色？', oneOf: [{ const: 'red', title: '红 (Recommended)' }, { const: 'blue', title: '蓝' }] }, q0_custom: { type: 'string' },
  q1: { type: 'array', title: '水果？', items: { anyOf: [{ const: 'apple', title: '苹果' }] } }, q1_custom: { type: 'string' },
} } }

test('a skipped question is left out of the form, and a choice is found by the title the agent gave it', () => {
  assert.deepEqual(questionsOf('_custom', form).map(({ id, multiSelect }) => [id, multiSelect]), [['q0', false], ['q1', true]])
  assert.deepEqual(formContent('_custom', form, { answers: [{ id: 'q0', selected: ['红 (Recommended)'] }, { id: 'q1', selected: [] }] }), { q0: 'red' })
  assert.deepEqual(formContent('_custom', form, { answers: [{ id: 'q0', selected: [] }, { id: 'q1', selected: [], custom: '桃' }] }), { q1_custom: '桃' })
  assert.deepEqual(formContent('_custom', form, { answers: [{ id: 'q0', selected: [] }, { id: 'q1', selected: [] }] }), {}, 'a form of which everything was skipped is still accepted, empty')
})
