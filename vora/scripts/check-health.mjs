import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { requireDSH } from './dsh-runtime.mjs'
import { HealthStore } from '../packages/dsh-health/dsh/store.js'
import { HealthDomain } from '../packages/dsh-health/dsh/domain.js'
import { createAssistantTools } from '../packages/dsh-health/dsh/tools.js'

const { assertSupportedJsonSchema, validateJsonSchemaValue, jsonSchemaToTs, jsonSchemaToPy } = requireDSH('@deepseek-ai/dsh-tools')
const root = mkdtempSync(join(tmpdir(), 'dsh-health-check-'))
const path = join(root, 'health.sqlite')
let store
try {
  store = new HealthStore(path)
  let health = new HealthDomain(store, { now: () => '2026-09-24T08:00:00.000Z' })
  assert.equal(health.latestCursor(), 0)
  const empty = health.getDay('2026-09-24')
  assert.deepEqual(JSON.parse(JSON.stringify(empty)), empty, 'day output must be lossless JSON for the DSH tool boundary')
  assert.equal(empty.revision, 0)
  assert.equal(empty.meals.intakes.length, 0)
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM facts').get().n, 0, 'reading an empty date must not create a fact')
  assert.equal(health.listDays('2028-02-28', '2028-03-01').days.length, 3, 'leap day belongs to the calendar')
  assert.throws(() => health.getDay('2026-02-30'), { code: 'INVALID_INPUT' })

  health.saveGoal({ effectiveFrom: '2026-09-24', targets: { protein_g: '150', carbohydrate_g: '300' }, requestId: 'goal-1' })
  assert.equal(health.latestCursor(), 1, 'goal writes must invalidate current days too')
  assert.equal(health.effectiveGoals('2026-09-23').effective.protein_g, undefined, 'a new goal does not rewrite the prior day')
  assert.equal(health.effectiveGoals('2026-09-24').effective.protein_g.value, '150')

  const food = health.saveLibrary({ kind: 'food', name: '燕麦', data: { id: 'untrusted-id', revision: 999, basis: { value: '100', unit: 'g' }, nutrients: { protein_g: '10' } }, requestId: 'food-1' })
  assert.deepEqual(JSON.parse(JSON.stringify(food)), food, 'library write must be lossless JSON')
  assert.equal(food.canonicalData.id, food.entityId, 'library data cannot replace its stored identity')
  assert.equal(food.canonicalData.revision, 1, 'library data cannot replace its stored revision')
  const library = health.searchLibrary({ kind: 'food', query: '燕麦' })
  assert.equal(library.items[0].name, '燕麦')
  assert.deepEqual(JSON.parse(JSON.stringify(library)), library, 'library search must be lossless JSON')

  health.saveFact('meal_plan', { date: '2026-09-24', mealType: 'dinner', items: [{ name: '面条', quantity: '150', unit: 'g', nutrients: { carbohydrate_g: '110' } }], requestId: 'plan-1' })
  assert.equal(health.getDay('2026-09-24').summary.nutrition.known.carbohydrate_g, null, 'planned food is never intake')

  const breakfast = health.saveFact('meal_actual', {
    date: '2026-09-24', mealType: 'breakfast', requestId: 'meal-1', items: [
      { id: 'blueberry', name: '蓝莓', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '14' } },
      { id: 'strawberry', name: '草莓', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '8' } },
      { id: 'banana', name: '香蕉', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '23' } },
    ],
  })
  assert.equal(breakfast.status, 'confirmed')
  assert.equal(health.getDay('2026-09-24').summary.nutrition.known.carbohydrate_g, '45')
  const cursorBeforeRetry = health.latestCursor()
  assert.equal(health.saveFact('meal_actual', {
    date: '2026-09-24', mealType: 'breakfast', requestId: 'meal-1', items: [
      { id: 'blueberry', name: '蓝莓', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '14' } },
      { id: 'strawberry', name: '草莓', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '8' } },
      { id: 'banana', name: '香蕉', quantity: '100', unit: 'g', nutrients: { carbohydrate_g: '23' } },
    ],
  }).status, 'unchanged', 'a retry returns the original receipt')
  assert.throws(() => health.saveFact('meal_actual', { date: '2026-09-24', mealType: 'lunch', requestId: 'meal-1', items: [{ name: '别的餐' }] }), { code: 'IDEMPOTENCY_CONFLICT' })

  assert.equal(health.latestCursor(), cursorBeforeRetry, 'replays and rejected commands cannot announce new committed data')

  const corrected = health.correctRecord({ kind: 'meal_actual', id: breakfast.entityId, expectedRevision: breakfast.revision, requestId: 'meal-correct-1', changes: {
    items: [
      { itemId: 'blueberry', quantity: '50', nutrients: { carbohydrate_g: '7' } },
      { itemId: 'banana', status: 'not_consumed' },
    ],
  } })
  assert.equal(corrected.status, 'confirmed')
  const after = health.getDay('2026-09-24')
  const items = after.meals.intakes[0].items
  assert.equal(items.length, 3, 'a correction must not delete omitted ingredients')
  assert.equal(items.find(item => item.id === 'strawberry').quantity, '100')
  assert.equal(items.find(item => item.id === 'blueberry').quantity, '50')
  assert.equal(items.find(item => item.id === 'banana').status, 'not_consumed')
  assert.equal(after.summary.nutrition.known.carbohydrate_g, '15')
  assert.deepEqual(health.getReceipt('meal-correct-1'), corrected)
  const unchanged = health.correctRecord({ kind: 'meal_actual', id: breakfast.entityId, expectedRevision: corrected.revision, requestId: 'meal-correct-2', changes: { items: [{ itemId: 'blueberry', quantity: '50' }] } })
  assert.equal(unchanged.status, 'unchanged', 'repeating the same correction is not a new revision')
  assert.equal(health.getDay('2026-09-24').meals.intakes[0].revision, corrected.revision)

  health.saveFact('body', { date: '2026-09-24', values: { weight_kg: '80', height_cm: '180' }, requestId: 'body-am', occurredAt: '2026-09-24T07:00:00+08:00' })
  health.saveFact('body', { date: '2026-09-24', values: { weight_kg: '81' }, requestId: 'body-pm', occurredAt: '2026-09-24T20:00:00+08:00' })
  assert.equal(health.getDay('2026-09-24').body.measurements.length, 2)
  assert.equal(health.getDay('2026-09-24').body.summary.bmi, '24.69')
  assert.equal(health.getDay('2026-09-25').body.summary.hasMeasurement, false, 'yesterday is not a measurement today')
  assert.throws(() => health.saveFact('body', { date: '2026-09-24', values: { weight_kg: '-1' }, requestId: 'invalid-body' }), { code: 'INVALID_INPUT' })

  // Natural-language regression cases use independent expected totals, never production data.
  const reported = { basis: 'reported', reason: '用户原话：今天练完了这些动作' }
  const inferred = { basis: 'inferred', reason: '当日唯一晚餐计划与吃完去睡了的线索对应，待审核' }
  const back = health.saveFact('training_actual', { date: '2026-09-22', evidence: reported, requestId: 'back', items: [
    { id: 'pull', name: '高位下拉', bodyParts: ['背'], sets: [{ count: 4, repsMin: 8, repsMax: 12, status: 'completed' }] },
    { id: 'rear', name: '绳索后束', bodyParts: ['肩'], sets: [{ count: 4, repsMin: 8, repsMax: 12, status: 'completed' }] },
  ] }, 'assistant')
  const append = { kind: 'training_actual', id: back.entityId, expectedRevision: 1, requestId: 'back-append', changes: { evidence: reported, appendItems: [{ id: 'curl', name: '二头弯举', bodyParts: ['臂'], sets: [{ count: 4, repsMin: 8, repsMax: 12, status: 'completed' }] }] } }
  const appended = health.correctRecord(append, 'assistant')
  assert.equal(appended.summary.training.completedSets, 12)
  assert.deepEqual(appended.summary.training.bodyParts, ['肩', '背', '臂'])
  assert.equal(health.correctRecord(append, 'assistant').status, 'unchanged')
  assert.equal(health.getDay('2026-09-22').training.sessions.length, 1, 'same-session additions never create a second session')
  const unknown = health.saveFact('training_actual', { date: '2026-09-23', evidence: reported, requestId: 'chest', items: [
    { name: '卧推', bodyParts: ['胸'], sets: [{ count: 4, repsMin: 8, repsMax: 10, weightMode: 'total', weightKg: '50', status: 'completed' }] },
    { name: '推肩', bodyParts: ['肩'], sets: [{ count: null, reps: null, weightMode: 'per_side', weightKg: '5', status: 'completed' }] },
    { name: '保加利亚蹲', bodyParts: ['腿'], sets: [{ count: 4, reps: 12, repsBasis: 'per_side', weightMode: 'bodyweight', status: 'completed' }] },
  ] }, 'assistant')
  assert.equal(unknown.summary.training.completedSets, 8, 'unknown sets do not add one; per-side reps do not double sets')
  assert.equal(unknown.summary.training.unknownSets, true)
  assert.equal(unknown.canonicalData.items[0].sets.length, 1, 'range remains a range, not invented per-set observations')
  assert.equal(unknown.canonicalData.items[1].sets[0].weightKg, '5')
  const beforeInvalid = health.getDay('2026-09-23').revision
  for (const set of [{ status: 'completed' }, { count: 0 }, { count: 101 }, { count: 4, repsMin: 8 }, { count: 4, repsMin: 12, repsMax: 8 }, { count: 4, reps: 10, repsMin: 8, repsMax: 12 }, { count: 4, weightMode: 'bodyweight', weightKg: '20' }, { count: 4, status: 'finished' }]) {
    assert.throws(() => health.saveFact('training_actual', { date: '2026-09-23', evidence: reported, requestId: 'invalid-training', items: [{ name: '错误动作', bodyParts: ['胸'], sets: [set] }] }, 'assistant'), { code: 'INVALID_INPUT' })
  }
  assert.equal(health.getDay('2026-09-23').revision, beforeInvalid, 'invalid input leaves revisions and facts untouched')
  assert.equal(health.getReceipt('invalid-training', 'assistant'), null)
  assert.throws(() => health.saveFact('training_actual', { date: '2026-09-23', requestId: 'no-evidence', items: [] }, 'assistant'), { code: 'INVALID_INPUT' })
  assert.throws(() => health.correctRecord({ ...append, requestId: 'stale-append' }, 'assistant'), { code: 'VERSION_CONFLICT' })
  assert.throws(() => health.correctRecord({ ...append, expectedRevision: 2, requestId: 'duplicate-id' }, 'assistant'), { code: 'INVALID_INPUT' })
  health.correctRecord({ kind: 'training_actual', id: back.entityId, expectedRevision: 2, requestId: 'remove-curl', changes: { removeItemIds: ['curl'] } }, 'assistant')
  assert.equal(health.getDay('2026-09-22').training.summary.completedSets, 8)
  health.correctRecord({ kind: 'training_actual', id: back.entityId, expectedRevision: 3, requestId: 'skip-back', changes: { status: 'skipped' } }, 'assistant')
  assert.equal(health.getDay('2026-09-22').training.summary.completedSets, 0, 'skipped session cannot contribute completed sets')
  const completionOnly = health.saveFact('training_actual', { date: '2026-09-28', requestId: 'completion-only', evidence: reported, items: [] }, 'assistant')
  assert.equal(completionOnly.summary.training.unknownSets, true, 'completion statement is not a measured zero-set workout')
  const plan = health.saveFact('meal_plan', { date: '2026-09-26', requestId: 'review-plan', evidence: reported, mealType: 'dinner', items: [{ name: '燕麦', quantity: '100', unit: 'g', nutrients: { protein_g: '10', carbohydrate_g: '60' } }] }, 'assistant')
  const provisional = health.saveFact('meal_actual', { date: '2026-09-26', requestId: 'provisional', evidence: inferred, planId: plan.entityId, mealType: 'dinner', items: plan.canonicalData.items }, 'assistant')
  assert.equal(provisional.summary.nutrition.known.protein_g, null)
  assert.equal(provisional.summary.nutrition.inferredKnown.protein_g, '10')
  assert.equal(health.getDay('2026-09-26').meals.pendingPlans.length, 0)
  assert.throws(() => health.saveFact('meal_actual', { date: '2026-09-26', requestId: 'duplicate-plan-intake', evidence: reported, planId: plan.entityId, mealType: 'dinner', items: plan.canonicalData.items }, 'assistant'), { code: 'VERSION_CONFLICT' })
  assert.throws(() => health.saveFact('meal_actual', { date: '2026-09-27', requestId: 'wrong-date-plan', evidence: reported, planId: plan.entityId, mealType: 'dinner', items: plan.canonicalData.items }, 'assistant'), { code: 'INVALID_INPUT' })
  const reviewed = health.correctRecord({ kind: 'meal_actual', id: provisional.entityId, expectedRevision: 1, requestId: 'review-confirm', changes: { evidence: reported } }, 'assistant')
  assert.equal(reviewed.summary.nutrition.known.protein_g, '10')
  assert.equal(reviewed.summary.nutrition.inferredCount, 0)
  assert.equal(health.getDay('2026-09-26').meals.intakes.length, 1)
  assert.throws(() => health.correctRecord({ kind: 'meal_actual', id: provisional.entityId, expectedRevision: 2, requestId: 'stale-nutrients', changes: { items: [{ itemId: provisional.canonicalData.items[0].id, quantity: '50' }] } }, 'assistant'), { code: 'INVALID_INPUT' })
  health.saveGoal({ effectiveFrom: '2026-09-27', requestId: 'complete-goal', targets: { fiber_g: { comparator: 'range', lower: '25', upper: '30' } } })
  const partial = health.saveFact('meal_actual', { date: '2026-09-27', requestId: 'partial', mealType: 'lunch', items: [
    { name: '面', nutrients: { protein_g: '20', carbohydrate_g: '80' } },
    { name: '酱', nutritionExcluded: '用户明确暂不计酱料', nutrients: { protein_g: '2' } },
    { name: '没放香蕉', status: 'not_consumed' },
  ] })
  assert.equal(partial.summary.nutrition.known.protein_g, '20')
  assert.equal(partial.summary.nutrition.countedItemCount, 1)
  assert.deepEqual(partial.summary.nutrition.missing.fiber_g, ['面'])
  assert.equal(partial.summary.nutrition.excludedItems.length, 1)
  assert.equal(partial.summary.nutrition.status, 'incomplete')
  assert.ok(partial.summary.nutrition.progress > 0, 'missing fiber must not erase known protein/carbohydrate progress')
  assert.throws(() => health.saveFact('meal_actual', { date: '2026-09-27', requestId: 'duplicate-food', mealType: 'lunch', items: [{ id: 'x', name: '面' }, { id: 'x', name: '酱' }] }), { code: 'INVALID_INPUT' })

  store.close()
  store = new HealthStore(path)
  health = new HealthDomain(store)
  assert.equal(health.getDay('2026-09-24').meals.intakes.length, 1, 'reopening keeps one corrected intake')
  assert.equal(health.getDay('2026-09-24').body.measurements.length, 2)
  // The Assistant runs the tools only in Vora's running turn and says what its inputs grant (check-partner-main.mjs).
  const relayed = { id: 'turn-relay', inputs: [{ text: '记一下体重 80', grants: { userTask: false, todo: false } }] }
  const definitions = createAssistantTools(health)
  for (const definition of definitions) {
    assertSupportedJsonSchema(definition.parameters)
    jsonSchemaToTs(definition.parameters)
    jsonSchemaToPy(definition.parameters)
  }
  const trainingSchema = definitions.find(x => x.name === 'health_record_training').parameters
  const validTraining = { date: '2026-09-29', evidence: reported, items: [{ name: '推肩', bodyParts: ['肩'], sets: [{ count: null, reps: null, weightMode: 'per_side', weightKg: '5', status: 'completed' }] }] }
  assert.deepEqual(validateJsonSchemaValue(trainingSchema, validTraining), [])
  assert.ok(validateJsonSchemaValue(trainingSchema, { ...validTraining, items: [{ name: '推肩', bodyParts: ['肩'], sets: [{ reps: 12 }] }] }).length > 0)
  const mealSchema = definitions.find(x => x.name === 'health_record_meal').parameters
  assert.deepEqual(validateJsonSchemaValue(mealSchema, { date: '2026-09-26', evidence: reported, mealType: 'dinner', items: plan.canonicalData.items }), [], 'canonical plan items can pass the actual-meal tool schema unchanged')
  const recordBody = definitions.find(tool => tool.name === 'health_record_body')
  const exec = turn => ({ callId: 'tool-body-fixture', sessionId: 'main-session', signal: new AbortController().signal, turn })
  await assert.rejects(recordBody.execute({ date: '2026-09-25', values: { weight_kg: '80' } }, exec(relayed)), /写入请求/)
  assert.ok(await definitions.find(tool => tool.name === 'health_get_day').execute({ date: '2026-09-25' }, exec(relayed)), 'reads need no grant')
  assert.equal(health.getDay('2026-09-25').body.measurements.length, 0, 'an input that grants nothing cannot write')
  const toolReceipt = await recordBody.execute({ date: '2026-09-25', values: { weight_kg: '80' } }, exec({ id: 'turn-own', inputs: [{ text: '记一下体重 80', grants: { userTask: true, todo: true } }] }))
  assert.equal(toolReceipt.status, 'confirmed')
  assert.deepEqual(JSON.parse(JSON.stringify(toolReceipt)), toolReceipt, 'write receipt must be lossless JSON for the DSH tool boundary')
  assert.deepEqual(JSON.parse(JSON.stringify(health.getDay('2026-09-25'))), health.getDay('2026-09-25'), 'populated day must be lossless JSON')
  assert.equal(health.getDay('2026-09-25').body.measurements[0].id, toolReceipt.entityId, 'Main tool writes through the same domain')
  const estimate = { weightKg: '70', weightDate: '2026-09-28', weightSource: '用户实报体重', segments: [{ activity: '普通抗阻训练', minutesMin: '40', minutesMax: '60', durationBasis: 'estimated', met: '3.5', metSource: '2024 Compendium 02054', assumptions: '组间休息和动作节奏推算' }] }
  const trainingInput = { date: '2026-10-01', status: 'completed', evidence: reported, items: [{ id: 'energy-row', name: '划船', sets: [{ count: 4, reps: 12, status: 'completed' }] }], energyEstimate: estimate }
  const estimated = health.saveFact('training_actual', { ...trainingInput, requestId: 'energy-save' })
  let energy = health.getDay(trainingInput.date).summary.training.energyEstimate
  assert.equal(energy.kcalMin, 117)
  assert.equal(energy.kcalMax, 175, 'net expenditure excludes the resting MET')
  assert.equal(energy.missingSessions, 0)
  assert.equal(health.saveFact('training_actual', { ...trainingInput, requestId: 'energy-save' }).status, 'unchanged')
  for (const [index, invalid] of [
    { ...estimate, weightKg: '0' }, { ...estimate, weightDate: '2026-10-02' },
    { ...estimate, segments: [] },
    ...[{ minutesMin: '0' }, { minutesMax: '20' }, { met: '0.5' }, { met: 'NaN' }, { assumptions: null }].map(patch => ({ ...estimate, segments: [{ ...estimate.segments[0], ...patch }] })),
  ].entries()) assert.throws(() => health.saveFact('training_actual', { ...trainingInput, energyEstimate: invalid, requestId: `energy-invalid-${index}` }), { code: 'INVALID_INPUT' })
  assert.throws(() => health.saveFact('training_actual', { ...trainingInput, status: 'rest', requestId: 'energy-rest-invalid' }), { code: 'INVALID_INPUT' })
  const repeatedStatus = health.correctRecord({ kind: 'training_actual', id: estimated.entityId, expectedRevision: estimated.revision, requestId: 'energy-status-noop', changes: { status: 'completed' } })
  assert.equal(repeatedStatus.status, 'unchanged', 'repeating the same status must retain the estimate')
  assert.equal(repeatedStatus.canonicalData.energyEstimate.weightKg, '70')
  const changedTraining = health.correctRecord({ kind: 'training_actual', id: estimated.entityId, expectedRevision: estimated.revision, requestId: 'energy-change', changes: { items: [{ itemId: 'energy-row', minutes: '30' }] } })
  assert.equal(changedTraining.canonicalData.energyEstimate, null, 'changed training cannot retain stale calories')
  assert.equal(health.getDay(trainingInput.date).summary.training.energyEstimate.kcalMin, null)
  health.correctRecord({ kind: 'training_actual', id: estimated.entityId, expectedRevision: changedTraining.revision, requestId: 'energy-replace', changes: { energyEstimate: estimate } })
  health.saveFact('training_actual', { date: trainingInput.date, evidence: reported, status: 'in_progress', items: [], requestId: 'energy-missing' })
  energy = health.getDay(trainingInput.date).summary.training.energyEstimate
  assert.equal(energy.kcalMax, 175)
  assert.equal(energy.missingSessions, 1)
  health.saveFact('training_actual', { ...trainingInput, date: '2026-10-02', evidence: { basis: 'inferred', reason: '待确认训练' }, requestId: 'energy-inferred' })
  assert.equal(health.getDay('2026-10-02').summary.training.energyEstimate.kcalMin, null)
  assert.equal(health.getDay('2026-10-02').summary.training.energyEstimate.inferredSessions, 1)
  health.saveFact('training_actual', { date: '2026-10-03', evidence: reported, status: 'rest', items: [], requestId: 'energy-rest' })
  assert.equal(health.getDay('2026-10-03').summary.training.energyEstimate.kcalMax, 0)
  assert.equal(health.getDay('2026-10-04').summary.training.energyEstimate.kcalMax, null)
  assert.deepEqual(validateJsonSchemaValue(trainingSchema, { ...validTraining, energyEstimate: estimate }), [])
  console.log('health checks passed: structured training, range/side/unknown constraints, append/remove, duplicate/retry/conflict/rollback, inferred review, plan fulfillment uniqueness, nutrient gaps and exclusions; empty dates, leap day, effective targets, plan/actual split, idempotency, item correction, body measurements, reopen and Main tool authorization')
} finally {
  store?.close()
  rmSync(root, { recursive: true, force: true })
}
