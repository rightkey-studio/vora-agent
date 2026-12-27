// When the rules come up, on the clock of the computer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { isRule, latestBy, nextAfter, ruleText } from './timing.js'

const at = (...parts) => new Date(...parts).getTime()
const text = time => new Date(time).toString().slice(0, 21)
const next = (rule, after) => text(nextAfter(rule, after))
// Monday, 28 December 2026, half past nine.
const MONDAY = at(2026, 11, 28, 9, 30)

test('each kind of rule comes up at its next time, never at the one it is at', () => {
  assert.equal(next({ repeat: 'day', time: '09:00' }, MONDAY), 'Tue Dec 29 2026 09:00')
  assert.equal(next({ repeat: 'day', time: '09:30' }, MONDAY), 'Tue Dec 29 2026 09:30')
  assert.equal(next({ repeat: 'day', time: '09:31' }, MONDAY), 'Mon Dec 28 2026 09:31')
  assert.equal(next({ repeat: 'work', time: '09:00' }, at(2027, 0, 1, 10)), 'Mon Jan 04 2027 09:00')
  assert.equal(next({ repeat: 'week', time: '17:00', days: [7, 1] }, at(2026, 11, 28, 17)), 'Sun Jan 03 2027 17:00')
  assert.equal(next({ repeat: 'month', time: '08:00', monthDay: 31 }, at(2027, 0, 31, 8)), 'Sun Feb 28 2027 08:00')
  assert.equal(next({ repeat: 'once', date: '2026-12-29', time: '00:00' }, MONDAY), 'Tue Dec 29 2026 00:00')
  assert.equal(nextAfter({ repeat: 'once', date: '2026-12-28', time: '09:30' }, MONDAY), null)
  const every = { repeat: 'every', minutes: 90, from: MONDAY }
  assert.equal(next(every, MONDAY), 'Mon Dec 28 2026 11:00')
  assert.equal(next(every, at(2026, 11, 28, 11)), 'Mon Dec 28 2026 12:30')
})

test('of the times that went by, the newest is the one made up for', () => {
  const day = { repeat: 'day', time: '09:00' }
  assert.equal(text(latestBy(day, at(2026, 11, 24, 9), MONDAY)), 'Mon Dec 28 2026 09:00')
  assert.equal(text(latestBy(day, at(2026, 11, 24, 9), at(2026, 11, 28, 8))), 'Sun Dec 27 2026 09:00')
  assert.equal(text(latestBy({ repeat: 'work', time: '17:00' }, at(2026, 11, 24, 17), at(2026, 11, 27, 12))), 'Fri Dec 25 2026 17:00')
  assert.equal(text(latestBy({ repeat: 'every', minutes: 60, from: at(2026, 11, 27) }, at(2026, 11, 27, 1), MONDAY)), 'Mon Dec 28 2026 09:00')
  assert.equal(latestBy({ repeat: 'once', date: '2026-12-01', time: '09:00' }, at(2026, 11, 1, 9), MONDAY), at(2026, 11, 1, 9))
})

test('nine is nine on the wall when the clocks change', t => {
  const zone = process.env.TZ
  process.env.TZ = 'America/New_York'
  t.after(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })
  const [before, after] = [at(2027, 2, 13, 9), nextAfter({ repeat: 'day', time: '09:00' }, at(2027, 2, 13, 9))]
  assert.equal((after - before) / 3_600_000, 23)
  assert.equal(text(after), 'Sun Mar 14 2027 09:00')
  // Half past two is not on the wall that night, and the day is not left out.
  assert.equal(text(nextAfter({ repeat: 'day', time: '02:30' }, at(2027, 2, 13, 9))), 'Sun Mar 14 2027 03:30')
})

test('only what is a rule is taken for one', () => {
  for (const rule of [{ repeat: 'day', time: '09:00' }, { repeat: 'week', time: '00:00', days: [1, 7] }, { repeat: 'every', minutes: 5, from: 0 }, { repeat: 'month', time: '23:59', monthDay: 31 }, { repeat: 'once', time: '09:00', date: '2028-02-29' }]) assert.ok(isRule(rule), JSON.stringify(rule))
  for (const rule of [null, [], {}, { repeat: 'day' }, { repeat: 'day', time: '9:00' }, { repeat: 'day', time: '24:00' }, { repeat: 'day', time: '09:00', days: [1] }, { repeat: 'week', time: '09:00', days: [] }, { repeat: 'week', time: '09:00', days: [1, 1] },
    { repeat: 'week', time: '09:00', days: [0] }, { repeat: 'every', minutes: 1, from: 0 }, { repeat: 'month', time: '09:00', monthDay: 32 }, { repeat: 'once', time: '09:00', date: '2027-02-29' }, { repeat: 'constructor', time: '09:00' }]) assert.ok(!isRule(rule), JSON.stringify(rule))
  assert.equal(ruleText({ repeat: 'week', time: '17:00', days: [5, 1] }), '每周一、五 17:00')
  assert.equal(ruleText({ repeat: 'every', minutes: 120, from: 0 }), '每隔 2 小时')
})
