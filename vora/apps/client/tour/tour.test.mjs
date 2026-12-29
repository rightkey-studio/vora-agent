/** Which tour comes by itself, and what its steps say. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTour } from './state.mjs'
import { COMMON, stepsOf } from './steps.mjs'

function storage() {
  const kept = new Map()
  return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
}

test('An installation that was there before is shown none; a new one is shown each mode once', () => {
  const kept = storage(), old = createTour(kept)
  assert.equal(old.getSnapshot().due('work'), false)
  old.begin(); old.end('work')
  assert.equal(createTour(kept).getSnapshot().due('canvas'), false, 'asking for one in an older installation arms nothing')

  const fresh = createTour(kept)
  fresh.arm()
  assert.equal(fresh.isAhead(), true, 'the app waits with what only the user who is through sees')
  assert.deepEqual([fresh.getSnapshot().fresh, fresh.getSnapshot().due('work'), fresh.getSnapshot().due('canvas')], [true, true, true])
  fresh.begin()
  assert.equal(createTour(kept).getSnapshot().fresh, true, 'left halfway it comes again')
  fresh.end('work')
  assert.equal(fresh.isAhead(), false)
  const again = createTour(kept).getSnapshot()
  assert.deepEqual([again.fresh, again.due('work'), again.due('canvas')], [false, false, true])
  fresh.arm()
  assert.deepEqual([fresh.getSnapshot().fresh, fresh.getSnapshot().due('work')], [true, true], 'sent through the first-run pages again, all of it comes again')
})

test('Every step says something in both languages, and both tours begin with the two modes', () => {
  for (const lang of ['zh', 'en']) for (const mode of ['work', 'canvas']) for (const ready of [true, false]) {
    const steps = stepsOf(mode, lang, ready)
    assert.equal(steps.length, 4)
    assert.deepEqual(steps.slice(0, COMMON).map(step => step.id), ['canvas', 'work'])
    for (const step of steps) {
      assert.ok(step.title && step.next && step.line.split('==').length % 2 === 1, `${lang} ${step.id}`)
      assert.ok(step.at.length && step.moods.length === 2)
    }
  }
  assert.notEqual(stepsOf('canvas', 'zh', true).at(-1).line, stepsOf('canvas', 'zh', false).at(-1).line)
})
