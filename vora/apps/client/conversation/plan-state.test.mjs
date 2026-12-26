import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { disclosures } from '../general/preferences.mjs'
import { openPlan, planPage, planStates } from './plan-state.mjs'
import { foldLists, openList } from './step-list.mjs'
import { turnEdges } from './work-text.mjs'

let seq = 0
const row = (role, content, more) => ({ id: `r${++seq}`, seq, role, content, ...more })
const plan = title => row('plan', { title, summary: '', text: `# ${title}`, path: '/plans/a.md' })
const approved = ({ id }) => row('notice', { kind: 'plan-approved', planId: id })

test('a plan waits until a later version replaces it or the user lets it go ahead', () => {
  const [first, second, third] = [plan('一'), plan('二'), plan('三')]
  const rows = [row('user', { text: '做' }), first, row('user', { text: '改' }), second, approved(second), third]
  assert.deepEqual([...planStates(rows).values()], ['old', 'approved', 'open'])
  assert.equal(openPlan(rows), third)
  assert.equal(openPlan(rows, third.id), null, 'it is let go ahead as soon as its turn is on its way')
  assert.deepEqual([...planStates(foldLists(buildTimeline(rows))).values()], ['old', 'approved', 'open'])
})

test('each version of a plan opens the same tab', () => {
  const [first, second] = [plan('一'), plan('二')]
  assert.equal(planPage('c', first).key, planPage('c', second).key)
  assert.deepEqual(planPage('c', second).file, { chatId: 'c', planId: second.id })
})

test('letting a plan go ahead starts a turn: its reply, its steps and its work are its own', () => {
  const list = (id, status) => row('tool_use', { name: 'update_plan', arguments: { plan: [{ step: '甲', status }, { step: '乙', status: 'pending' }] } }, { toolUseId: id })
  const made = plan('一')
  const rows = [row('user', { text: '做' }), row('assistant', { text: '计划写好了' }), made, approved(made), list('a', 'in_progress'), row('assistant', { text: '做完了' })]
  const items = foldLists(buildTimeline(rows))
  assert.deepEqual(items.map(item => item.kind), ['user', 'assistant', 'plan', 'start', 'steps', 'assistant'])
  assert.deepEqual(items.flatMap(item => item.seqs), rows.map(item => item.seq))
  const edges = turnEdges(items, false, new Set())
  assert.deepEqual([...edges.last], [rows[5].id], 'the plan answers the first turn')
  assert.deepEqual([...edges.first], [items[1].key, items[4].key])
  assert.equal(openList(items, true), items[4])
  const { hidden } = disclosures([...items.slice(0, 4), { kind: 'work', key: 'w' }, items[5]], false, { foldedReplies: 'final', collapseSteps: 'always', transcript: 'normal' }, new Map())
  assert.ok(!hidden.has(rows[1].id), 'what was said with the plan does not fold into the work after it')
})
