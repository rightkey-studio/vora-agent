import assert from 'node:assert/strict'
import { WorkbenchStore } from '../packages/dsh-workbench/dsh/model/store.js'
import { WorkbenchError } from '../packages/dsh-workbench/dsh/model/validate.js'
import { Workbench } from '../packages/dsh-workbench/dsh/model/workbench.js'
import { addDays, weekdayOnOrAfter, weekdayOnOrBefore, workDate } from '../packages/dsh-workbench/dsh/model/work-date.js'

const shanghai = { dayStartsAt: '04:00', timeZone: 'Asia/Shanghai' }
// Shanghai is UTC+8 all year: local hh:mm on day d is Date.UTC(d, hh - 8, mm).
const sh = (year, month, day, hour, minute = 0) => Date.UTC(year, month - 1, day, hour - 8, minute)

// --- workDate ------------------------------------------------------------------
assert.equal(workDate(sh(2026, 10, 28, 1), shanghai), '2026-10-27', '01:00 still belongs to the previous day')
assert.equal(workDate(sh(2026, 10, 28, 3, 59), shanghai), '2026-10-27')
assert.equal(workDate(sh(2026, 10, 28, 4, 0), shanghai), '2026-10-28')
assert.equal(workDate(sh(2026, 10, 28, 4, 1), shanghai), '2026-10-28')
assert.equal(workDate(sh(2026, 10, 28, 23, 59), shanghai), '2026-10-28')
assert.equal(workDate(sh(2026, 11, 1, 2), shanghai), '2026-10-31', 'month boundary')
assert.equal(workDate(sh(2027, 1, 1, 3, 30), shanghai), '2026-12-31', 'year boundary')
assert.equal(workDate(sh(2028, 3, 1, 1), shanghai), '2028-02-29', 'leap day')
assert.equal(workDate(sh(2026, 10, 28, 0, 30), { dayStartsAt: '00:00', timeZone: 'Asia/Shanghai' }), '2026-10-28')
assert.equal(workDate(Date.UTC(2026, 9, 27, 18, 0), shanghai), '2026-10-27', 'UTC 18:00 is 02:00 on the 28th in Shanghai, still the 27th as a work date')
const newYork = { dayStartsAt: '04:00', timeZone: 'America/New_York' }
// 2026-03-08: clocks jump 02:00 EST → 03:00 EDT; the day has 23 hours.
assert.equal(workDate(Date.UTC(2026, 2, 8, 6, 59), newYork), '2026-03-07', '01:59 EST')
assert.equal(workDate(Date.UTC(2026, 2, 8, 7, 30), newYork), '2026-03-07', '03:30 EDT, right after the jump, is before 04:00')
assert.equal(workDate(Date.UTC(2026, 2, 8, 7, 59), newYork), '2026-03-07', '03:59 EDT')
assert.equal(workDate(Date.UTC(2026, 2, 8, 8, 0), newYork), '2026-03-08', '04:00 EDT')
assert.equal(workDate(Date.UTC(2026, 2, 9, 7, 59), newYork), '2026-03-08', '03:59 EDT next day')
// 2026-11-01: 02:00 EDT falls back to 01:00 EST; the day has 25 hours.
assert.equal(workDate(Date.UTC(2026, 10, 1, 5, 30), newYork), '2026-10-31', 'first 01:30')
assert.equal(workDate(Date.UTC(2026, 10, 1, 6, 30), newYork), '2026-10-31', 'repeated 01:30')
assert.equal(workDate(Date.UTC(2026, 10, 1, 8, 59), newYork), '2026-10-31', '03:59 EST')
assert.equal(workDate(Date.UTC(2026, 10, 1, 9, 0), newYork), '2026-11-01', '04:00 EST')
const london = { dayStartsAt: '04:00', timeZone: 'Europe/London' }
assert.equal(workDate(Date.UTC(2026, 2, 29, 2, 59), london), '2026-03-28', '03:59 BST on the spring-forward day')
assert.equal(workDate(Date.UTC(2026, 2, 29, 3, 0), london), '2026-03-29')
assert.equal(weekdayOnOrBefore('2026-10-28', 1), '2026-10-26')
assert.equal(weekdayOnOrBefore('2026-11-01', 1), '2026-10-26', 'Sunday belongs to the week that started on Monday')
assert.equal(weekdayOnOrBefore('2027-01-01', 1), '2026-12-28')
assert.equal(weekdayOnOrBefore('2026-10-28', 3), '2026-10-28')
assert.equal(weekdayOnOrBefore('2026-10-27', 3), '2026-10-21')
assert.equal(weekdayOnOrBefore('2026-10-31', 7), '2026-10-25')
assert.equal(weekdayOnOrAfter('2026-11-04', 1), '2026-11-09')
assert.equal(weekdayOnOrAfter('2026-11-09', 1), '2026-11-09')
assert.equal(addDays('2026-12-31', 1), '2027-01-01')
assert.equal(addDays('2028-02-28', 1), '2028-02-29')

// --- cycles --------------------------------------------------------------------
const clock = { now: sh(2026, 10, 28, 10) }
const open = (store = new WorkbenchStore(':memory:', { now: () => clock.now })) => new Workbench(store, { now: () => clock.now, timeZone: 'Asia/Shanghai' })
const ui = { kind: 'human', ref: 'ui' }
const rejects = (operation, code, pattern) => assert.throws(operation, (error) => error instanceof WorkbenchError && error.code === code && (!pattern || pattern.test(error.message)))
let wb = open()
assert.equal(wb.store.one('SELECT COUNT(*) AS count FROM cycles').count, 0, 'cycles are created lazily, not at install')
const space = wb.createSpace({ key: 'VOR', name: 'Vora' }, ui).space
const make = (title, extra = {}) => wb.createItem({ spaceId: space.id, title, ...extra }, ui).item
const fetch = (item) => wb.getItem({ itemId: item.id }).item
const cycleCount = () => Number(wb.store.one('SELECT COUNT(*) AS count FROM cycles').count)

let cycle = wb.ensureCurrentCycle()
assert.deepEqual([cycle.number, cycle.startDate, cycle.endDate], [1, '2026-10-26', '2026-11-01'])
assert.equal(wb.ensureCurrentCycle().id, cycle.id)
assert.equal(cycleCount(), 1, 'reading twice switches nothing')

// today ⊂ this cycle
const today = make('今天要做', { plannedDate: '2026-10-28' })
assert.equal(today.cycleId, cycle.id, 'planning for today puts the item in this cycle')
const later = make('下周做', { plannedDate: '2026-11-03' })
assert.equal(later.cycleId, null, 'a date after this cycle keeps the item out until that cycle starts')
const backlog = make('没排期')
assert.equal(backlog.cycleId, null)
let planned = wb.updateItem({ itemId: backlog.id, expectedVersion: backlog.version, patch: { cycleId: cycle.id } }, ui).item
assert.equal(planned.cycleId, cycle.id)
rejects(() => wb.updateItem({ itemId: today.id, expectedVersion: today.version, patch: { cycleId: null } }, ui), 'bad-request', /本期/)
rejects(() => wb.updateItem({ itemId: later.id, expectedVersion: later.version, patch: { cycleId: cycle.id } }, ui), 'bad-request')
rejects(() => wb.updateItem({ itemId: today.id, expectedVersion: today.version, patch: { someday: true } }, ui), 'bad-request', /将来也许/)
const someday = make('将来也许', { someday: true })
assert.equal(someday.cycleId, null)
let doneEarly = make('本期完成', { plannedDate: '2026-10-27' })
doneEarly = wb.setStatus({ itemId: doneEarly.id, expectedVersion: doneEarly.version, status: 'done', resolutionId: 'done' }, ui).item
let dropped = make('本期不做', { cycleId: cycle.id })
dropped = wb.setStatus({ itemId: dropped.id, expectedVersion: dropped.version, status: 'done', resolutionId: 'wont_do' }, ui).item
rejects(() => wb.updateItem({ itemId: doneEarly.id, expectedVersion: doneEarly.version, patch: { plannedDate: '2026-10-29' } }, ui), 'conflict', /重新排期/)
const view = wb.today()
assert.equal(view.date, '2026-10-28')
assert.equal(view.reviewDue, false, 'the review reminder waits for the last day')
assert.deepEqual(view.planned.map((item) => item.id), [today.id])
assert.deepEqual(view.overdue.map((item) => item.id), [])

// The switch happens exactly at the day boundary of the first day of the next cycle.
clock.now = sh(2026, 11, 2, 3, 59)
assert.equal(wb.ensureCurrentCycle().number, 1, 'Monday 03:59 still belongs to Sunday')
assert.equal(wb.today().reviewDue, true, 'the last day of a cycle reminds of the review')
clock.now = sh(2026, 11, 2, 4, 0)
const versionBefore = fetch(today).version
cycle = wb.ensureCurrentCycle()
assert.deepEqual([cycle.number, cycle.startDate, cycle.endDate], [2, '2026-11-02', '2026-11-08'])
const closed = wb.getCycle({ number: 1 }).cycle
assert.ok(closed.closedAt !== null)
assert.deepEqual(closed.snapshot, {
  planned: 4, achieved: 1, unfinished: 2, resolutions: { done: 1, wont_do: 1 }, carryUnfinished: true,
  bySpace: [{ spaceId: space.id, name: 'Vora', planned: 4, achieved: 1 }], createdDuring: 6,
})
assert.equal(fetch(today).cycleId, cycle.id)
assert.equal(fetch(today).carryCount, 1)
assert.equal(fetch(today).version, versionBefore + 1)
assert.equal(fetch(today).lastTouchedAt, today.lastTouchedAt, 'a carry is not a touch')
assert.equal(fetch(doneEarly).cycleId, closed.id, 'closed items stay in their cycle')
assert.equal(fetch(later).cycleId, cycle.id, 'an item planned inside the new cycle is adopted')
assert.equal(fetch(later).carryCount, 0, 'adoption is not a carry')
assert.equal(fetch(someday).cycleId, null)
assert.deepEqual(wb.today().overdue.map((item) => item.id), [today.id])

// The snapshot is frozen: later edits to its items do not rewrite it.
let reopened = fetch(doneEarly)
reopened = wb.setStatus({ itemId: reopened.id, expectedVersion: reopened.version, status: 'todo' }, ui).item
wb.setItemDeleted({ itemId: dropped.id, expectedVersion: dropped.version, deleted: true }, ui)
assert.deepEqual(wb.getCycle({ number: 1 }).cycle.snapshot, closed.snapshot)

// Review confirms the next plan and never blocks the switch. Carry decisions
// apply with the confirmation, all or nothing.
const stalled = wb.createProject({ spaceId: space.id, title: '没有下一步', status: 'active' }, ui).project
make('项目里的待办', { projectId: stalled.id })
const toRemove = make('移出本期', { plannedDate: '2026-11-04' })
const toShelve = make('放进将来', { cycleId: cycle.id })
const toDrop = make('本期不做了', { cycleId: cycle.id })
let pending = wb.getCycle({})
assert.equal(pending.awaitingConfirmation, true)
assert.equal(wb.getCycle({ number: 1 }).awaitingConfirmation, false, 'a closed cycle is never awaiting')
assert.deepEqual(pending.stalledProjects.map((project) => project.title), ['没有下一步'])
assert.equal(pending.stats.planned, pending.items.length, 'an open cycle reports live stats')
const decisions = [
  { itemId: toRemove.id, expectedVersion: toRemove.version, action: 'remove' },
  { itemId: toShelve.id, expectedVersion: toShelve.version, action: 'someday' },
  { itemId: toDrop.id, expectedVersion: toDrop.version, action: 'drop' },
  { itemId: today.id, expectedVersion: fetch(today).version, action: 'keep' },
]
rejects(() => wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: cycle.version, goal: 'x', decisions: [...decisions.slice(0, 3), { ...decisions[3], expectedVersion: decisions[3].expectedVersion + 5 }] }, ui), 'conflict')
assert.deepEqual([fetch(toRemove).cycleId, fetch(toShelve).someday, fetch(toDrop).status, wb.getCycle({ number: 1 }).cycle.reviewedAt], [cycle.id, false, 'todo', null], 'a failed decision rolls every decision back')
rejects(() => wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: cycle.version, decisions: [decisions[0], decisions[0]] }, ui), 'bad-request', /重复/)
rejects(() => wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: cycle.version, decisions: [{ itemId: later.id, expectedVersion: fetch(later).version, action: 'drop' }, { itemId: doneEarly.id, expectedVersion: fetch(doneEarly).version, action: 'keep' }] }, ui), 'bad-request', /不是本期/)

// The unsubmitted review is a draft: saving it changes no item, no cycle and
// no change cursor; only the person saves it, and the revision keeps a second
// page from overwriting a newer draft.
assert.equal(pending.draft, null)
const draftInput = (expectedRevision, extra = {}) => ({ cycleId: cycle.id, expectedVersion: cycle.version, expectedRevision, goal: '  上线 2.0', decisions: decisions.slice(0, 2), ...extra })
const untouched = () => [fetch(toRemove).version, fetch(toShelve).version, wb.getCycle({}).cycle.version, wb.latestCursor(), wb.store.one('SELECT COUNT(*) AS count FROM audit_events').count]
const beforeDraft = untouched()
assert.equal(wb.saveCycleDraft(draftInput(0), ui).draft.revision, 1)
assert.deepEqual(untouched(), beforeDraft, 'a draft writes nothing but itself')
assert.deepEqual(wb.getCycle({}).draft, { cycleId: cycle.id, goal: '  上线 2.0', decisions: decisions.slice(0, 2), revision: 1, updatedAt: clock.now }, 'the goal comes back exactly as typed')
assert.throws(() => wb.saveCycleDraft(draftInput(0, { goal: 'older page' }), ui), (error) => error.code === 'conflict' && error.details.actualRevision === 1 && error.details.draft.goal === '  上线 2.0', 'an older page gets the newer draft instead of overwriting it')
assert.equal(wb.saveCycleDraft(draftInput(1, { decisions }), ui).draft.revision, 2)
rejects(() => wb.saveCycleDraft(draftInput(2), { kind: 'assistant', ref: 'eva', humanTurn: true }), 'forbidden')
rejects(() => wb.saveCycleDraft(draftInput(2, { goal: 'x'.repeat(2_001) }), ui), 'bad-request')
rejects(() => wb.saveCycleDraft(draftInput(2, { goal: null }), ui), 'bad-request')
rejects(() => wb.saveCycleDraft(draftInput(2, { decisions: [decisions[0], decisions[0]] }), ui), 'bad-request', /重复/)
rejects(() => wb.saveCycleDraft(draftInput(2, { decisions: [{ ...decisions[0], action: 'later' }] }), ui), 'bad-request')
rejects(() => wb.saveCycleDraft(draftInput(2, { expectedVersion: cycle.version + 1 }), ui), 'conflict')
rejects(() => wb.saveCycleDraft({ ...draftInput(2), cycleId: closed.id, expectedVersion: wb.getCycle({ number: 1 }).cycle.version }, ui), 'conflict', /已结束/)
assert.equal(wb.getCycle({}).draft.revision, 2, 'refused saves leave the draft as it was')
const confirmed = wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: cycle.version, goal: '上线 2.0', decisions }, ui)
const reviewed = confirmed.cycle
assert.equal(reviewed.goal, '上线 2.0')
assert.deepEqual(confirmed.decisions.map((entry) => entry.action), ['remove', 'someday', 'drop', 'keep'])
assert.deepEqual([fetch(toRemove).cycleId, fetch(toRemove).plannedDate], [null, null], 'leaving the cycle clears a planned date inside it')
assert.deepEqual([fetch(toShelve).cycleId, fetch(toShelve).someday], [null, true])
assert.deepEqual([fetch(toDrop).status, fetch(toDrop).resolutionId], ['done', 'wont_do'])
assert.ok(wb.getCycle({ number: 1 }).cycle.reviewedAt !== null)
assert.equal(wb.getCycle({}).awaitingConfirmation, false)
assert.equal(wb.store.one('SELECT COUNT(*) AS count FROM cycle_drafts').count, 0, 'the confirmation replaces its draft')
rejects(() => wb.saveCycleDraft(draftInput(0, { expectedVersion: reviewed.version }), ui), 'conflict', /没有待确认/)
rejects(() => wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: reviewed.version, goal: 'again' }, ui), 'conflict', /没有待确认/)
rejects(() => wb.confirmCyclePlan({ cycleId: closed.id, expectedVersion: wb.getCycle({ number: 1 }).cycle.version, goal: 'x' }, ui), 'conflict', /已结束/)
rejects(() => wb.confirmCyclePlan({ cycleId: cycle.id, expectedVersion: reviewed.version, goal: 'x' }, { kind: 'assistant', ref: 'eva', humanTurn: true }), 'forbidden')

// A cycle-length change applies from the next cycle only.
const settings = wb.getSettings()
wb.updateSettings({ expectedVersion: settings.version, patch: { cycleWeeks: 2 } }, ui)
rejects(() => wb.updateSettings({ expectedVersion: settings.version, patch: { cycleWeeks: 3 } }, ui), 'conflict')
assert.equal(wb.ensureCurrentCycle().endDate, '2026-11-08', 'the running cycle keeps its length')

// Three periods pass while the plugin is off: only the current one is created.
const carriedOnce = fetch(today)
clock.now = sh(2026, 12, 3, 12)
cycle = wb.ensureCurrentCycle()
assert.equal(cycle.number, 3)
assert.deepEqual([cycle.startDate, cycle.endDate], ['2026-11-23', '2026-12-06'], 'aligned to the previous end, two weeks long, containing today')
assert.equal(cycleCount(), 3, 'no empty cycles in between')
assert.equal(fetch(today).carryCount, carriedOnce.carryCount + 1, 'carried once, however many periods passed')

// Items at or over the carry threshold lead the review list.
const fresh = make('新事', { cycleId: cycle.id, priority: 1 })
wb.store.run('UPDATE work_items SET carry_count = 3 WHERE id = ?', reopened.id)
wb.updateItem({ itemId: reopened.id, expectedVersion: fetch(reopened).version, patch: { cycleId: cycle.id } }, ui)
const review = wb.getCycle({}).items
assert.equal(review[0].id, reopened.id, 'carried at the threshold comes first')
assert.deepEqual(review.slice(1, 3).map((item) => item.id).toSorted(), [today.id, backlog.id].toSorted(), 'then by carry count')
assert.deepEqual(review.slice(1, 3).map((item) => item.carryCount), [2, 2])
assert.ok(wb.getCycle({}).items.some((item) => item.id === fresh.id))

// Carry can be switched off: unfinished items stay in the cycle they were in.
wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { carryUnfinished: false } }, ui)
const stayCount = fetch(fresh).carryCount
const third = wb.getCycle({})
assert.equal(third.awaitingConfirmation, true)
wb.saveCycleDraft({ cycleId: third.cycle.id, expectedVersion: third.cycle.version, expectedRevision: 0, goal: '没来得及确认', decisions: [] }, ui)
clock.now = sh(2026, 12, 7, 5)
const fourth = wb.ensureCurrentCycle()
assert.equal(wb.store.one('SELECT COUNT(*) AS count FROM cycle_drafts').count, 0, 'a cycle that closes unconfirmed drops its draft')
assert.equal(fourth.number, 4)
assert.equal(fetch(fresh).cycleId, cycle.id)
assert.equal(fetch(fresh).carryCount, stayCount)
assert.equal(wb.getCycle({ number: 3 }).cycle.snapshot.carryUnfinished, false)

// Moving the day boundary changes "today" at once but no cycle dates.
wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { dayStartsAt: '06:00' } }, ui)
clock.now = sh(2026, 12, 8, 5)
assert.equal(wb.workDate(), '2026-12-07')
assert.deepEqual([wb.ensureCurrentCycle().startDate, wb.ensureCurrentCycle().endDate], [fourth.startDate, fourth.endDate])
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { dayStartsAt: '13:00' } }, ui), 'bad-request')
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { cycleWeeks: 5 } }, ui), 'bad-request')
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { timezone: 'UTC' } }, ui), 'bad-request')

wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { reviewReminder: false } }, ui)
clock.now = sh(2026, 12, 20, 12)
assert.equal(wb.today().cycle.endDate, '2026-12-20')
assert.equal(wb.today().reviewDue, false, 'the reminder can be switched off')
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { cycleStartsOn: 0 } }, ui), 'bad-request')
rejects(() => wb.updateSettings({ expectedVersion: wb.getSettings().version, patch: { reviewReminder: 'yes' } }, ui), 'bad-request')

// Cycles that start on Wednesday; switching to Monday applies from the next cycle.
const wedClock = { now: sh(2026, 10, 29, 12) }
const wed = new Workbench(new WorkbenchStore(':memory:', { now: () => wedClock.now }), { now: () => wedClock.now, timeZone: 'Asia/Shanghai' })
wed.updateSettings({ expectedVersion: wed.getSettings().version, patch: { cycleStartsOn: 3 } }, ui)
const wedFirst = wed.ensureCurrentCycle()
assert.deepEqual([wedFirst.startDate, wedFirst.endDate], ['2026-10-28', '2026-11-03'], 'the first cycle starts on the latest Wednesday')
wed.updateSettings({ expectedVersion: wed.getSettings().version, patch: { cycleStartsOn: 1 } }, ui)
assert.equal(wed.ensureCurrentCycle().endDate, '2026-11-03', 'the running cycle keeps its start day')
wedClock.now = sh(2026, 11, 10, 12)
const bridge = wed.ensureCurrentCycle()
assert.deepEqual([bridge.number, bridge.startDate, bridge.endDate], [2, '2026-11-04', '2026-11-15'], 'the next cycle runs on until the day before the new start weekday')
wedClock.now = sh(2026, 11, 16, 12)
assert.deepEqual([wed.ensureCurrentCycle().startDate, wed.ensureCurrentCycle().endDate], ['2026-11-16', '2026-11-22'])
const skipClock = { now: sh(2026, 10, 29, 12) }
const skip = new Workbench(new WorkbenchStore(':memory:', { now: () => skipClock.now }), { now: () => skipClock.now, timeZone: 'Asia/Shanghai' })
skip.updateSettings({ expectedVersion: skip.getSettings().version, patch: { cycleStartsOn: 3 } }, ui)
skip.ensureCurrentCycle()
skip.updateSettings({ expectedVersion: skip.getSettings().version, patch: { cycleStartsOn: 1 } }, ui)
skipClock.now = sh(2026, 11, 25, 12)
assert.deepEqual([skip.ensureCurrentCycle().number, skip.ensureCurrentCycle().startDate, skip.ensureCurrentCycle().endDate], [2, '2026-11-23', '2026-11-29'], 'after skipped periods the cycle starts on the new weekday')

// Year-end rollover in another time zone with a DST change inside the cycle.
const nyClock = { now: Date.UTC(2026, 9, 28, 16) }
const ny = new Workbench(new WorkbenchStore(':memory:', { now: () => nyClock.now }), { now: () => nyClock.now, timeZone: 'America/New_York' })
assert.deepEqual([ny.ensureCurrentCycle().startDate, ny.ensureCurrentCycle().endDate], ['2026-10-26', '2026-11-01'])
nyClock.now = Date.UTC(2026, 10, 2, 8, 59)
assert.equal(ny.ensureCurrentCycle().number, 1, '03:59 EST on Monday after the fall-back Sunday')
nyClock.now = Date.UTC(2026, 10, 2, 9, 0)
assert.equal(ny.ensureCurrentCycle().number, 2)
nyClock.now = Date.UTC(2027, 0, 1, 12)
assert.deepEqual([ny.ensureCurrentCycle().startDate, ny.ensureCurrentCycle().endDate], ['2026-12-28', '2027-01-03'])

console.log('workbench model time: work date boundaries (01:00, ±1 minute, month, year, leap day, DST in New York and London), lazy idempotent rollover, carry once, frozen snapshot with per-space and created counts, confirmation with all-or-nothing carry decisions and stalled projects, review drafts that write nothing else, race by revision and end with the confirmation or the cycle, next-cycle settings, today within the cycle passed')
