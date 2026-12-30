/** When the guide after an update comes, and that both languages say all of it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labelsOf } from '../tour/steps.mjs'
import { sampleOf } from './plays.mjs'
import { SEEN_KEY, createGuide } from './state.mjs'
import { stepsOf, wordsOf } from './steps.mjs'

function storage(values = {}) {
  const kept = new Map(Object.entries(values))
  return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
}
const open = (kept, version, running) => createGuide(kept, { version, running })
const due = (...args) => open(...args).getSnapshot().due

test('After an update it comes once, also to whoever skipped the version it is about', () => {
  const kept = storage({ [SEEN_KEY]: '1.0.0' })
  assert.equal(due(kept, '1.1.0', '1.0.0'), false, 'not before the version is there')
  assert.equal(due(kept, '1.1.0', '1.2.0'), true)
  const guide = open(kept, '1.1.0', '1.1.0')
  guide.begin()
  assert.equal(due(kept, '1.1.0', '1.1.0'), true, 'left halfway it comes again')
  guide.end()
  assert.deepEqual(guide.getSnapshot(), { due: false, shown: false, asked: 0, ended: true })
  assert.equal(due(kept, '1.1.0', '1.2.0'), false, 'a version that keeps the guide does not show it again')
  assert.equal(due(kept, '1.3.0', '1.3.0'), true, 'the next one comes')
})

test('A first install and whoever goes through the first-run pages are spared it', () => {
  const fresh = storage()
  assert.equal(due(fresh, '1.1.0', '1.1.0'), false)
  fresh.setItem(SEEN_KEY, '1.1.0')
  assert.equal(due(fresh, '1.1.0', '1.2.0'), false)
  assert.equal(due(fresh, '1.3.0', '1.3.0'), true)

  const kept = storage({ [SEEN_KEY]: '1.0.0' }), guide = open(kept, '1.1.0', '1.1.0')
  guide.spare()
  assert.deepEqual([guide.getSnapshot().due, guide.getSnapshot().ended], [false, false])
  assert.equal(due(kept, '1.1.0', '1.1.0'), false)
})

test('Looking at it before its version is out does not use it up', () => {
  const kept = storage({ [SEEN_KEY]: '1.0.0' }), guide = open(kept, '1.1.0', '1.0.0')
  guide.replay()
  assert.equal(guide.getSnapshot().asked, 1)
  guide.begin(); guide.end()
  assert.equal(due(kept, '1.1.0', '1.1.0'), true)
})

test('Every step says something in both languages; the developer tools are told of where the user keeps them', () => {
  for (const lang of ['zh', 'en']) {
    const t = labelsOf(lang), words = wordsOf(lang), sample = sampleOf(lang), steps = stepsOf(lang, t, 'more')
    assert.deepEqual(steps.map(step => step.id), ['canvas', 'partner', 'work', 'ask', 'child', 'context', 'tools'])
    assert.deepEqual([...new Set(steps.slice(0, -1).map(step => step.next)), steps.at(-1).next], [t.next, t.start])
    for (const line of [...steps.map(step => step.line), words.allowed, words.rejected, words.toolsOnTop]) assert.ok(line && line.split('==').length % 2 === 1, line)
    for (const step of steps) assert.ok(step.play ? sample.PLAYS[step.play] : step.at.length, step.id)
    // The names in the sample chat are mentions of its members.
    for (const name of ['claire', 'kai']) assert.ok(sample.PLAYS.child.from.rows.some(row => row.text.includes('@' + sample.nameOf(name))), name)
    assert.equal(stepsOf(lang, t, 'top').at(-1).line, words.toolsOnTop)
    const without = stepsOf(lang, t, 'hidden')
    assert.deepEqual([without.at(-1).id, without.at(-1).next], ['context', t.start])
  }
})
