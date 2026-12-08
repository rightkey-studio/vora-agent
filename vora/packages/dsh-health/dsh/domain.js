import { createHash, randomUUID } from 'node:crypto'
import { BODY_PARTS, WEIGHT_MODES, setCount, trainingTotals, trainingEnergyTotals } from './training.js'

const FACT_KINDS = new Set(['training_plan', 'training_actual', 'meal_plan', 'meal_actual', 'body'])
const LIBRARY_KINDS = new Set(['food', 'recipe', 'exercise', 'definition'])
const NUTRIENTS = ['energy_kcal', 'protein_g', 'carbohydrate_g', 'fat_g', 'fiber_g', 'sodium_mg']
const MEAL_TYPES = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'other'])
const BODY_FIELDS = new Set(['weight_kg', 'body_fat_pct', 'skeletal_muscle_kg', 'skeletal_muscle_pct', 'bmr_kcal_day', 'waist_cm', 'height_cm'])

export class HealthError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; this.details = details }
}

function fail(code, message, details) { throw new HealthError(code, message, details) }
function object(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_INPUT', `${field} 必须是对象`)
  return value
}
function keys(value, allowed, field) {
  const extra = Object.keys(value).find(key => !allowed.includes(key))
  if (extra) fail('INVALID_INPUT', `${field}.${extra} 不是可用字段`, { fieldIssues: [{ field: `${field}.${extra}`, message: '未知字段' }] })
}
function string(value, field, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail('INVALID_INPUT', `${field} 必须是 1–${max} 字符的文字`)
  return value.trim()
}
function optionalString(value, field, max = 200) { return value == null || value === '' ? null : string(value, field, max) }
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '2199-12-31' || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) fail('INVALID_INPUT', '日期必须是 1900–2199 年的有效 YYYY-MM-DD')
  return value
}
function decimal(value, field, max = 1000000) {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value
  if (typeof raw !== 'string' || !/^(?:0|[1-9]\d{0,6})(?:\.\d{1,3})?$/.test(raw) || Number(raw) > max) fail('INVALID_INPUT', `${field} 必须是非负十进制数，最多三位小数`)
  return raw
}
function nonnegativeInt(value, field) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000) fail('INVALID_INPUT', `${field} 必须是非负整数`)
  return value
}
function revision(value) {
  if (value == null) return null
  if (!Number.isSafeInteger(value) || value < 0) fail('INVALID_INPUT', 'expectedRevision 无效')
  return value
}
function timestamp(value) {
  if (value == null || value === '') return null
  if (typeof value !== 'string' || !/T\d\d:\d\d/.test(value) || !/(Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) fail('INVALID_INPUT', 'occurredAt 必须包含时区偏移')
  return new Date(value).toISOString()
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, canonical(value[k])]))
  return value
}
function hash(value) { return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex') }
function row(record) {
  if (!record) return null
  return {
    ...JSON.parse(record.data_json),
    id: record.id, kind: record.kind,
    ...(record.local_date === undefined ? {} : { date: record.local_date }),
    ...(record.name === undefined ? {} : { name: record.name }),
    revision: record.revision, createdAt: record.created_at, updatedAt: record.updated_at,
  }
}
function cents(raw) { return Math.round(Number(raw) * 1000) }
function decimalFromMilli(value) { return String(Number((value / 1000).toFixed(3))) }

function nutrients(value, field) {
  if (value == null) return null
  const input = object(value, field)
  keys(input, NUTRIENTS, field)
  const result = {}
  for (const [key, amount] of Object.entries(input)) result[key] = amount == null ? null : decimal(amount, `${field}.${key}`)
  return result
}

function mealItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) fail('INVALID_INPUT', '餐食需包含 1–50 个条目')
  const result = items.map((input, index) => {
    const item = object(input, `items[${index}]`)
    keys(item, ['id', 'name', 'foodId', 'quantity', 'unit', 'nutrients', 'estimated', 'status', 'note', 'nutritionExcluded'], `items[${index}]`)
    const unit = item.unit == null ? null : string(item.unit, `items[${index}].unit`, 20)
    if (item.quantity != null && !unit) fail('UNIT_MISMATCH', '填写份量时必须填写单位')
    return {
      id: item.id ? string(item.id, `items[${index}].id`, 100) : randomUUID(),
      name: string(item.name, `items[${index}].name`),
      foodId: optionalString(item.foodId, `items[${index}].foodId`, 100),
      quantity: item.quantity == null ? null : decimal(item.quantity, `items[${index}].quantity`), unit,
      nutrients: nutrients(item.nutrients, `items[${index}].nutrients`),
      estimated: item.estimated === true,
      nutritionExcluded: optionalString(item.nutritionExcluded, 'nutritionExcluded', 300),
      status: choice(item.status ?? 'consumed', ['consumed', 'not_consumed'], 'item.status'),
      note: optionalString(item.note, `items[${index}].note`, 1000),
    }
  })
  if (new Set(result.map(x => x.id)).size !== result.length) fail('INVALID_INPUT', '食材 ID 不得重复')
  return result
}

function choice(value, allowed, field) {
  if (!allowed.includes(value)) fail('INVALID_INPUT', `${field} 无效`)
  return value
}

function evidence(value, required = false) {
  if (value == null && !required) return null
  const input = object(value, 'evidence')
  keys(input, ['basis', 'reason'], 'evidence')
  return { basis: choice(input.basis, ['reported', 'inferred'], 'evidence.basis'), reason: string(input.reason, 'evidence.reason', 1000) }
}

function trainingItems(items, structured = false) {
  if (!Array.isArray(items) || items.length > 50) fail('INVALID_INPUT', '训练动作最多 50 项')
  const result = items.map((input, index) => {
    const item = object(input, `items[${index}]`)
    keys(item, ['id', 'name', 'exerciseId', 'bodyParts', 'sets', 'minutes', 'note'], `items[${index}]`)
    if (structured && !Array.isArray(item.bodyParts)) fail('INVALID_INPUT', '每个动作必须提供 bodyParts；未知用空数组')
    if (!Array.isArray(item.sets) || item.sets.length > 100) fail('INVALID_INPUT', `items[${index}].sets 必须是最多 100 项数组`)
    const parts = item.bodyParts ?? []
    if (!Array.isArray(parts) || parts.length > BODY_PARTS.length || new Set(parts).size !== parts.length) fail('INVALID_INPUT', 'bodyParts 必须是不重复的部位数组')
    return {
      id: item.id ? string(item.id, `items[${index}].id`, 100) : randomUUID(),
      name: string(item.name, `items[${index}].name`), exerciseId: optionalString(item.exerciseId, `items[${index}].exerciseId`, 100),
      bodyParts: parts.map(part => choice(part, BODY_PARTS, 'bodyParts')),
      sets: item.sets.map((set, setIndex) => {
        const value = object(set, `items[${index}].sets[${setIndex}]`)
        keys(value, ['count', 'reps', 'repsMin', 'repsMax', 'repsBasis', 'weightKg', 'weightMode', 'status', 'note'], 'sets[]')
        if (structured && value.count === undefined) fail('INVALID_INPUT', '每条组记录必须提供 count；组数未知用 null')
        if (structured && value.status === undefined) fail('INVALID_INPUT', '每条组记录必须明确 planned/completed/skipped 状态')
        const count = value.count === undefined ? 1 : value.count === null ? null : nonnegativeInt(value.count, 'count')
        if (count !== null && (count < 1 || count > 100)) fail('INVALID_INPUT', 'count 必须为 1–100；未知用 null')
        const reps = value.reps == null ? null : nonnegativeInt(value.reps, 'reps')
        const repsMin = value.repsMin == null ? null : nonnegativeInt(value.repsMin, 'repsMin')
        const repsMax = value.repsMax == null ? null : nonnegativeInt(value.repsMax, 'repsMax')
        if ((repsMin === null) !== (repsMax === null) || (repsMin !== null && (repsMin > repsMax || reps !== null))) fail('INVALID_INPUT', '次数只能填写精确 reps 或完整有序的 repsMin/repsMax 区间')
        const weightKg = value.weightKg == null ? null : decimal(value.weightKg, 'weightKg', 10000)
        const weightMode = choice(value.weightMode ?? (weightKg == null ? 'unknown' : 'total'), WEIGHT_MODES.map(x => x.value), 'weightMode')
        if (['unknown', 'bodyweight'].includes(weightMode) && weightKg != null) fail('INVALID_INPUT', '自重或未知负重不能同时填写 weightKg')
        return { count, reps, repsMin, repsMax, repsBasis: choice(value.repsBasis ?? 'total', ['total', 'per_side'], 'repsBasis'), weightKg, weightMode, status: choice(value.status ?? 'planned', ['planned', 'completed', 'skipped'], 'set.status'), note: optionalString(value.note, 'set.note', 300) }
      }),
      minutes: item.minutes == null ? null : decimal(item.minutes, 'minutes', 10000), note: optionalString(item.note, 'item.note', 1000),
    }
  })
  if (new Set(result.map(x => x.id)).size !== result.length) fail('INVALID_INPUT', '动作 ID 不得重复')
  if (result.some(x => x.sets.reduce((n, set) => n + (setCount(set) ?? 0), 0) > 100)) fail('INVALID_INPUT', '每个动作最多 100 组')
  return result
}

function trainingEnergyEstimate(value, trainingDate) {
  if (value == null) return null
  const input = object(value, 'energyEstimate')
  keys(input, ['weightKg', 'weightDate', 'weightSource', 'segments'], 'energyEstimate')
  const weightKg = decimal(input.weightKg, 'energyEstimate.weightKg', 500)
  if (Number(weightKg) === 0) fail('INVALID_INPUT', '估算体重必须大于零')
  const weightDate = date(input.weightDate)
  if (weightDate > trainingDate) fail('INVALID_INPUT', '不能用训练日之后的体重倒推历史消耗')
  if (!Array.isArray(input.segments) || !input.segments.length || input.segments.length > 50) fail('INVALID_INPUT', '消耗估算需包含 1–50 个不重叠时段')
  const segments = input.segments.map(segment => {
    object(segment, 'energyEstimate.segments[]')
    keys(segment, ['activity', 'minutesMin', 'minutesMax', 'durationBasis', 'met', 'metSource', 'assumptions'], 'energyEstimate.segments[]')
    const minutesMin = decimal(segment.minutesMin, 'minutesMin', 1440)
    const minutesMax = decimal(segment.minutesMax, 'minutesMax', 1440)
    const met = decimal(segment.met, 'met', 30)
    if (Number(minutesMin) <= 0 || Number(minutesMax) < Number(minutesMin) || Number(met) < 1) fail('INVALID_INPUT', '时长区间必须为正且有序，MET 不得小于 1')
    const durationBasis = choice(segment.durationBasis, ['reported', 'estimated'], 'durationBasis')
    const assumptions = optionalString(segment.assumptions, 'assumptions', 1000)
    if (durationBasis === 'estimated' && !assumptions) fail('INVALID_INPUT', '推算时长必须记录假设，不得冒充实测')
    return { activity: string(segment.activity, 'activity'), minutesMin, minutesMax, durationBasis, met, metSource: string(segment.metSource, 'metSource', 1000), assumptions }
  })
  if (segments.reduce((total, segment) => total + Number(segment.minutesMax), 0) > 1440) fail('INVALID_INPUT', '同场估算时长不能超过一天；不得重复累计整场和分动作时长')
  return { weightKg, weightDate, weightSource: string(input.weightSource, 'weightSource', 1000), segments }
}

function bodyValues(values) {
  const input = object(values, 'values')
  const result = {}
  for (const [key, value] of Object.entries(input)) {
    if (!BODY_FIELDS.has(key)) fail('INVALID_INPUT', `未知身体指标 ${key}`)
    result[key] = decimal(value, `values.${key}`, key.endsWith('_pct') ? 100 : 10000)
    if (key === 'height_cm' && Number(result[key]) === 0) fail('INVALID_INPUT', '身高必须大于零')
  }
  if (!Object.keys(result).length) fail('INVALID_INPUT', '至少填写一项身体指标')
  return result
}

function targetValues(targets) {
  const input = object(targets, 'targets')
  const result = {}
  for (const [key, raw] of Object.entries(input)) {
    if (!NUTRIENTS.includes(key)) fail('INVALID_INPUT', `未知目标指标 ${key}`)
    const value = typeof raw === 'object' && raw !== null ? raw : { value: raw }
    keys(value, ['value', 'lower', 'upper', 'comparator'], `targets.${key}`)
    const comparator = value.comparator || 'target'
    if (!['target', 'min', 'max', 'range'].includes(comparator)) fail('INVALID_INPUT', `targets.${key}.comparator 无效`)
    const lower = value.lower ?? (comparator === 'min' || comparator === 'range' ? value.value : null)
    const upper = value.upper ?? (comparator === 'max' || comparator === 'range' ? value.value : null)
    result[key] = { comparator, value: value.value == null ? null : decimal(value.value, `targets.${key}.value`), lower: lower == null ? null : decimal(lower, `targets.${key}.lower`), upper: upper == null ? null : decimal(upper, `targets.${key}.upper`) }
    if (comparator === 'range' && (result[key].lower == null || result[key].upper == null || Number(result[key].lower) > Number(result[key].upper))) fail('INVALID_INPUT', `targets.${key} 范围无效`)
    if (comparator === 'target' && result[key].value == null) fail('INVALID_INPUT', `targets.${key}.value 缺失`)
    if (comparator === 'min' && result[key].lower == null) fail('INVALID_INPUT', `targets.${key}.lower 缺失`)
    if (comparator === 'max' && result[key].upper == null) fail('INVALID_INPUT', `targets.${key}.upper 缺失`)
  }
  if (!Object.keys(result).length) fail('INVALID_INPUT', '至少填写一项目标')
  return result
}

export class HealthDomain {
  constructor(store, { now = () => new Date().toISOString() } = {}) { this.store = store; this.db = store.db; this.now = now }

  latestCursor() { return Number(this.db.prepare('SELECT COALESCE(MAX(rowid), 0) AS cursor FROM receipts').get().cursor) }

  getReceipt(requestId, actorScope = 'human') {
    string(requestId, 'requestId', 150)
    const receipt = this.db.prepare('SELECT response_json FROM receipts WHERE actor_scope=? AND request_id=?').get(actorScope, requestId)
    return receipt ? JSON.parse(receipt.response_json) : null
  }

  command(name, payload, actorScope, operation) {
    const requestId = string(payload.requestId, 'requestId', 150)
    const requestHash = hash({ name, payload })
    return this.store.transaction(() => {
      const prior = this.db.prepare('SELECT request_hash,response_json FROM receipts WHERE actor_scope=? AND request_id=?').get(actorScope, requestId)
      if (prior) {
        if (prior.request_hash !== requestHash) fail('IDEMPOTENCY_CONFLICT', '同一 requestId 已用于不同内容')
        return { ...JSON.parse(prior.response_json), status: 'unchanged' }
      }
      const committedAt = this.now()
      const result = operation(committedAt)
      const receipt = { status: 'confirmed', requestId, ...result, committedAt }
      this.db.prepare('INSERT INTO receipts(actor_scope,request_id,request_hash,response_json,committed_at) VALUES(?,?,?,?,?)').run(actorScope, requestId, requestHash, JSON.stringify(receipt), committedAt)
      return receipt
    })
  }

  bumpDay(dateValue, expectedRevision) {
    const current = this.db.prepare('SELECT revision FROM day_versions WHERE local_date=?').get(dateValue)?.revision ?? 0
    if (expectedRevision != null && current !== expectedRevision) fail('VERSION_CONFLICT', `日期 ${dateValue} 已更新`, { currentRevision: current })
    this.db.prepare('INSERT INTO day_versions(local_date,revision) VALUES(?,1) ON CONFLICT(local_date) DO UPDATE SET revision=revision+1').run(dateValue)
    return current + 1
  }

  saveFact(kind, payload, actorScope = 'human', { commandName = `fact.${kind}`, requestPayload = payload } = {}) {
    if (!FACT_KINDS.has(kind)) fail('INVALID_INPUT', '未知记录类型')
    const localDate = date(payload.date)
    revision(payload.expectedRevision)
    let data
    if (kind.startsWith('training_')) {
      data = { items: trainingItems(payload.items ?? [], actorScope === 'assistant'), status: optionalString(payload.status, 'status', 30) || (kind === 'training_plan' ? 'planned' : 'completed'), note: optionalString(payload.note, 'note', 2000) }
      if (!['planned', 'rest', 'skipped', 'in_progress', 'completed'].includes(data.status)) fail('INVALID_INPUT', '训练状态无效')
      if (kind === 'training_plan' && !['planned', 'rest'].includes(data.status)) fail('INVALID_INPUT', '训练计划只能是 planned 或 rest')
      if (payload.energyEstimate != null && (kind !== 'training_actual' || !['completed', 'in_progress'].includes(data.status))) fail('INVALID_INPUT', '仅实际进行的训练可记录消耗估算')
      if (kind === 'training_actual') data.energyEstimate = trainingEnergyEstimate(payload.energyEstimate, localDate)
    } else if (kind.startsWith('meal_')) {
      const mealType = string(payload.mealType, 'mealType', 30)
      if (!MEAL_TYPES.has(mealType)) fail('INVALID_INPUT', '餐别无效')
      data = { mealType, name: optionalString(payload.name, 'name', 200), items: mealItems(payload.items), occurredAt: timestamp(payload.occurredAt), note: optionalString(payload.note, 'note', 2000), planId: optionalString(payload.planId, 'planId', 100) }
    } else {
      data = { values: bodyValues(payload.values), occurredAt: timestamp(payload.occurredAt), note: optionalString(payload.note, 'note', 2000), representative: payload.representative === true, source: optionalString(payload.source, 'source', 100) }
    }
    if (kind !== 'body') data.evidence = evidence(payload.evidence, actorScope === 'assistant')
    const id = payload.id == null ? randomUUID() : string(payload.id, 'id', 100)
    return this.command(commandName, requestPayload, actorScope, (at) => {
      if (kind === 'meal_actual' && data.planId) {
        const plan = this.db.prepare('SELECT kind,local_date FROM facts WHERE id=?').get(data.planId)
        if (!plan || plan.kind !== 'meal_plan' || plan.local_date !== localDate) fail('INVALID_INPUT', 'planId 必须对应同日餐食计划')
        const linked = this.factsFor(localDate).find(x => x.kind === 'meal_actual' && x.planId === data.planId && x.id !== id)
        if (linked) fail('VERSION_CONFLICT', '该计划已有实际记录，请更正已有记录', { entityId: linked.id, currentRevision: linked.revision })
      }
      const old = this.db.prepare('SELECT * FROM facts WHERE id=?').get(id)
      if (old && old.kind !== kind) fail('INVALID_INPUT', '记录类型不能改变')
      if (old && old.local_date !== localDate) fail('INVALID_INPUT', '记录日期不能隐式改变')
      if (old && payload.expectedRevision == null) fail('VERSION_CONFLICT', '修改记录必须提供 expectedRevision', { currentRevision: old.revision })
      if (old && old.revision !== payload.expectedRevision) fail('VERSION_CONFLICT', '记录版本已变化', { currentRevision: old.revision })
      if (!old && payload.expectedRevision != null && payload.expectedRevision !== 0) fail('VERSION_CONFLICT', '新记录的 expectedRevision 必须为 0')
      const nextRevision = (old?.revision ?? 0) + 1
      if (old) this.db.prepare('UPDATE facts SET revision=?,data_json=?,updated_at=? WHERE id=?').run(nextRevision, JSON.stringify(data), at, id)
      else this.db.prepare('INSERT INTO facts(id,kind,local_date,revision,data_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id, kind, localDate, nextRevision, JSON.stringify(data), at, at)
      const dayRevision = this.bumpDay(localDate)
      return { entityId: id, revision: nextRevision, canonicalData: row(this.db.prepare('SELECT * FROM facts WHERE id=?').get(id)), affectedDates: [localDate], summary: this.summary(localDate), dayRevision, warnings: [] }
    })
  }

  correctRecord(payload, actorScope = 'human') {
    const earlier = this.db.prepare('SELECT request_hash,response_json FROM receipts WHERE actor_scope=? AND request_id=?').get(actorScope, string(payload.requestId, 'requestId', 150))
    if (earlier) {
      if (earlier.request_hash !== hash({ name: 'fact.correct', payload })) fail('IDEMPOTENCY_CONFLICT', '同一 requestId 已用于不同内容')
      return { ...JSON.parse(earlier.response_json), status: 'unchanged' }
    }
    const kind = string(payload.kind, 'kind', 30)
    if (!FACT_KINDS.has(kind)) fail('INVALID_INPUT', '未知记录类型')
    const id = string(payload.id, 'id', 100)
    const expectedRevision = revision(payload.expectedRevision)
    if (expectedRevision == null) fail('INVALID_INPUT', '更正必须提供 expectedRevision')
    const original = this.db.prepare('SELECT * FROM facts WHERE id=? AND kind=?').get(id, kind)
    if (!original) fail('NOT_FOUND', '记录不存在')
    if (original.revision !== expectedRevision) fail('VERSION_CONFLICT', '记录版本已变化', { currentRevision: original.revision })
    const current = row(original)
    const changes = object(payload.changes, 'changes')
    const allowed = kind === 'body' ? ['note', 'occurredAt', 'values', 'representative', 'source'] : ['items', 'appendItems', 'removeItemIds', 'note', 'evidence', ...(kind.startsWith('training_') ? ['status', ...(kind === 'training_actual' ? ['energyEstimate'] : [])] : ['mealType', 'name', 'occurredAt'])]
    keys(changes, allowed, 'changes')
    const next = { ...current, ...changes, id, date: current.date, requestId: payload.requestId, expectedRevision }
    // Normalize legacy one-set entries only within an explicitly requested correction.
    if (kind.startsWith('training_')) next.items = trainingItems(current.items)
    if (changes.items !== undefined) {
      if (!Array.isArray(changes.items) || changes.items.length > 50) fail('INVALID_INPUT', 'changes.items 必须是最多 50 项数组')
      const patchIds = new Set()
      next.items = (kind.startsWith('training_') ? next.items : current.items).map(item => {
        const patch = changes.items.find(value => value?.itemId === item.id)
        if (!patch) return item
        if (patchIds.has(item.id)) fail('INVALID_INPUT', '同一条目不能重复更正')
        patchIds.add(item.id)
        keys(patch, ['itemId', 'name', 'quantity', 'unit', 'nutrients', 'estimated', 'status', 'note', 'sets', 'minutes', 'bodyParts', 'nutritionExcluded'], 'changes.items[]')
        if (kind.startsWith('meal_') && ((patch.quantity !== undefined && patch.quantity !== item.quantity) || (patch.unit !== undefined && patch.unit !== item.unit)) && item.nutrients && patch.nutrients === undefined) fail('INVALID_INPUT', '更改份量或单位须同时换算 nutrients；无法换算时明确置 null')
        return { ...item, ...Object.fromEntries(Object.entries(patch).filter(([key]) => key !== 'itemId')) }
      })
      if (patchIds.size !== changes.items.length) fail('NOT_FOUND', '更正的餐食或训练条目不存在')
    }
    if (changes.removeItemIds !== undefined || changes.appendItems !== undefined) {
      if (!Array.isArray(current.items)) fail('INVALID_INPUT', '此记录不支持条目修改')
      const removed = changes.removeItemIds ?? []
      const appended = changes.appendItems ?? []
      if (!Array.isArray(removed) || new Set(removed).size !== removed.length || !Array.isArray(appended) || appended.length > 50) fail('INVALID_INPUT', '追加或移除条目无效')
      for (const itemId of removed) {
        if (!current.items.some(x => x.id === itemId)) fail('NOT_FOUND', '移除的条目不存在')
        if (changes.items?.some(x => x.itemId === itemId)) fail('INVALID_INPUT', '不能同时更正和移除同一条目')
      }
      next.items = [...next.items.filter(x => !removed.includes(x.id)), ...appended]
    }
    delete next.appendItems; delete next.removeItemIds
    // A changed workout invalidates the old model assumptions unless explicitly replaced.
    if (kind === 'training_actual' && !('energyEstimate' in changes) && hash({ items: trainingItems(next.items), status: next.status }) !== hash({ items: trainingItems(current.items), status: current.status })) next.energyEstimate = null
    if (changes.values) next.values = { ...current.values, ...object(changes.values, 'changes.values') }
    if (hash({ ...next, requestId: undefined, expectedRevision: undefined, updatedAt: undefined, createdAt: undefined }) === hash({ ...current, requestId: undefined, expectedRevision: undefined, updatedAt: undefined, createdAt: undefined })) {
      return this.command('fact.correct', payload, actorScope, () => ({ status: 'unchanged', entityId: id, revision: current.revision, canonicalData: current, affectedDates: [], summary: this.summary(current.date), warnings: [] }))
    }
    return this.saveFact(kind, next, actorScope, { commandName: 'fact.correct', requestPayload: payload })
  }

  saveGoal(payload, actorScope = 'human') {
    const effectiveFrom = date(payload.effectiveFrom)
    const effectiveTo = payload.effectiveTo == null ? null : date(payload.effectiveTo)
    if (effectiveTo && effectiveTo <= effectiveFrom) fail('INVALID_INPUT', '目标结束日必须晚于开始日')
    const data = { kind: optionalString(payload.kind, 'kind', 50) || 'general', targets: targetValues(payload.targets), note: optionalString(payload.note, 'note', 2000) }
    const id = payload.id == null ? randomUUID() : string(payload.id, 'id', 100)
    revision(payload.expectedRevision)
    return this.command('goal.save', payload, actorScope, at => {
      const old = this.db.prepare('SELECT * FROM goals WHERE id=?').get(id)
      if (old) fail('TARGET_CONFLICT', '已保存目标不可原地改写；请创建带明确生效日期的新目标')
      if (!old && payload.expectedRevision != null && payload.expectedRevision !== 0) fail('VERSION_CONFLICT', '新目标 expectedRevision 必须为 0')
      this.db.prepare('INSERT INTO goals VALUES(?,?,?,?,?,?,?)').run(id, 1, effectiveFrom, effectiveTo, JSON.stringify(data), at, at)
      return { entityId: id, revision: 1, canonicalData: this.goal(id), affectedDates: [effectiveFrom], summary: null, warnings: [] }
    })
  }

  goal(id) { const value = this.db.prepare('SELECT * FROM goals WHERE id=?').get(id); return value ? { id: value.id, revision: value.revision, effectiveFrom: value.effective_from, effectiveTo: value.effective_to, ...JSON.parse(value.data_json), createdAt: value.created_at, updatedAt: value.updated_at } : null }
  effectiveGoals(dateValue) {
    date(dateValue)
    const rows = this.db.prepare('SELECT * FROM goals WHERE effective_from<=? AND (effective_to IS NULL OR effective_to>?) ORDER BY effective_from,created_at').all(dateValue, dateValue)
    const effective = {}
    for (const goal of rows) for (const [key, value] of Object.entries(JSON.parse(goal.data_json).targets)) effective[key] = { ...value, goalId: goal.id, revision: goal.revision }
    return { effective, versions: rows.map(value => this.goal(value.id)) }
  }

  saveLibrary(payload, actorScope = 'human') {
    const kind = string(payload.kind, 'kind', 30)
    if (!LIBRARY_KINDS.has(kind)) fail('INVALID_INPUT', '资料库类型无效')
    const name = string(payload.name, 'name')
    const data = object(payload.data ?? {}, 'data')
    if (kind === 'food' && data.nutrients !== undefined) data.nutrients = nutrients(data.nutrients, 'data.nutrients')
    if (JSON.stringify(data).length > 20000) fail('INVALID_INPUT', '资料库数据过大')
    const id = payload.id == null ? randomUUID() : string(payload.id, 'id', 100)
    revision(payload.expectedRevision)
    return this.command('library.save', payload, actorScope, at => {
      const old = this.db.prepare('SELECT * FROM library WHERE id=?').get(id)
      if (old && (old.kind !== kind || old.revision !== payload.expectedRevision)) fail('VERSION_CONFLICT', '资料库条目版本已变化', { currentRevision: old.revision })
      const nextRevision = (old?.revision ?? 0) + 1
      if (old) this.db.prepare('UPDATE library SET name=?,revision=?,data_json=?,updated_at=? WHERE id=?').run(name, nextRevision, JSON.stringify(data), at, id)
      else this.db.prepare('INSERT INTO library VALUES(?,?,?,?,?,?,?)').run(id, kind, name, nextRevision, JSON.stringify(data), at, at)
      return { entityId: id, revision: nextRevision, canonicalData: this.libraryItem(id), affectedDates: [], summary: null, warnings: [] }
    })
  }

  libraryItem(id) { string(id, 'id', 100); return row(this.db.prepare('SELECT * FROM library WHERE id=?').get(id)) }
  searchLibrary({ kind, query = '', limit = 30 } = {}) {
    if (kind != null && !LIBRARY_KINDS.has(kind)) fail('INVALID_INPUT', '资料库类型无效')
    if (typeof query !== 'string' || query.length > 100) fail('INVALID_INPUT', '搜索词无效')
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('INVALID_INPUT', 'limit 必须为 1–100')
    return { items: this.db.prepare('SELECT * FROM library WHERE (? IS NULL OR kind=?) AND instr(lower(name),lower(?))>0 ORDER BY name,id LIMIT ?').all(kind ?? null, kind ?? null, query, limit).map(row) }
  }

  factsFor(dateValue) { return this.db.prepare('SELECT * FROM facts WHERE local_date=? ORDER BY created_at,id').all(dateValue).map(row) }
  summary(dateValue) {
    date(dateValue)
    const facts = this.factsFor(dateValue)
    const trainingPlans = facts.filter(x => x.kind === 'training_plan')
    const allSessions = facts.filter(x => x.kind === 'training_actual')
    const sessions = allSessions.filter(x => x.evidence?.basis !== 'inferred')
    const mealPlans = facts.filter(x => x.kind === 'meal_plan')
    const allIntakes = facts.filter(x => x.kind === 'meal_actual')
    const intakes = allIntakes.filter(x => x.evidence?.basis !== 'inferred')
    const measurements = facts.filter(x => x.kind === 'body')
    const planned = trainingTotals(trainingPlans)
    const actual = trainingTotals(sessions)
    const known = Object.fromEntries(NUTRIENTS.map(key => [key, null]))
    const covered = Object.fromEntries(NUTRIENTS.map(key => [key, 0]))
    const missing = Object.fromEntries(NUTRIENTS.map(key => [key, []]))
    const consumed = intakes.flatMap(x => x.items).filter(item => item.status !== 'not_consumed')
    const counted = consumed.filter(item => !item.nutritionExcluded)
    const excludedItems = consumed.filter(item => item.nutritionExcluded).map(item => ({ name: item.name, reason: item.nutritionExcluded }))
    let unknownItems = 0, estimatedItems = 0
    for (const item of counted) {
      if (item.estimated) estimatedItems++
      if (!item.nutrients || !Object.values(item.nutrients).some(value => value != null)) unknownItems++
      for (const key of NUTRIENTS) {
        if (item.nutrients?.[key] == null) { missing[key].push(item.name); continue }
        known[key] = decimalFromMilli(cents(known[key] ?? '0') + cents(item.nutrients[key]))
        covered[key]++
      }
    }
    const inferred = allIntakes.filter(x => x.evidence?.basis === 'inferred')
    const inferredKnown = Object.fromEntries(NUTRIENTS.map(key => [key, null]))
    for (const item of inferred.flatMap(x => x.items).filter(x => x.status !== 'not_consumed' && !x.nutritionExcluded)) {
      for (const key of NUTRIENTS) if (item.nutrients?.[key] != null) inferredKnown[key] = decimalFromMilli(cents(inferredKnown[key] ?? '0') + cents(item.nutrients[key]))
    }
    const targets = this.effectiveGoals(dateValue).effective
    const positives = ['protein_g', 'carbohydrate_g'].filter(key => targets[key] && ['min', 'target', 'range'].includes(targets[key].comparator))
    const progress = positives.length && positives.every(key => covered[key] > 0) ? positives.reduce((sum, key) => {
      const threshold = Number(targets[key].lower ?? targets[key].value)
      return sum + (threshold > 0 ? Math.min(1, Number(known[key]) / threshold) : 1)
    }, 0) / positives.length : null
    const byMeasurementTime = [...measurements].sort((left, right) => (left.occurredAt ?? left.createdAt).localeCompare(right.occurredAt ?? right.createdAt) || left.id.localeCompare(right.id))
    const representative = byMeasurementTime.find(x => x.representative) ?? byMeasurementTime.find(x => x.values.weight_kg != null) ?? byMeasurementTime[0] ?? null
    const bmi = representative?.values.weight_kg != null && representative?.values.height_cm != null
      ? String(Number((Number(representative.values.weight_kg) / (Number(representative.values.height_cm) / 100) ** 2).toFixed(2)))
      : null
    return {
      date: dateValue,
      training: { energyEstimate: trainingEnergyTotals(allSessions), plannedSets: planned.knownSets, completedSets: actual.completedSets, unknownSets: actual.unknownSets, bodyParts: actual.bodyParts, sessionCount: sessions.length, inferredCount: allSessions.length - sessions.length, status: sessions.at(-1)?.status ?? trainingPlans.at(-1)?.status ?? 'unplanned' },
      nutrition: { known, covered, missing, countedItemCount: counted.length, excludedItems, unknownItems, estimatedItems, targets, progress, intakeCount: intakes.length, inferredCount: inferred.length, inferredKnown, pendingPlanCount: mealPlans.filter(plan => !allIntakes.some(x => x.planId === plan.id)).length, status: intakes.length ? (excludedItems.length || unknownItems || Object.keys(targets).some(key => covered[key] < counted.length) ? 'incomplete' : 'recorded') : (inferred.length ? 'inferred' : mealPlans.length ? 'planned' : 'unrecorded') },
      body: {
        hasMeasurement: measurements.length > 0,
        weightKg: representative?.values.weight_kg ?? null,
        heightCm: representative?.values.height_cm ?? null,
        bodyFatPct: representative?.values.body_fat_pct ?? null,
        skeletalMuscleKg: representative?.values.skeletal_muscle_kg ?? null,
        bmrKcalDay: representative?.values.bmr_kcal_day ?? null,
        bmi,
        bmiFormulaVersion: bmi == null ? null : 'bmi-v1',
      },
      revision: this.db.prepare('SELECT revision FROM day_versions WHERE local_date=?').get(dateValue)?.revision ?? 0,
    }
  }

  getDay(dateValue) {
    const summary = this.summary(dateValue)
    const facts = this.factsFor(dateValue)
    return { date: dateValue, training: { plans: facts.filter(x => x.kind === 'training_plan'), sessions: facts.filter(x => x.kind === 'training_actual'), summary: summary.training }, meals: { plans: facts.filter(x => x.kind === 'meal_plan'), pendingPlans: facts.filter(x => x.kind === 'meal_plan' && !facts.some(meal => meal.kind === 'meal_actual' && meal.planId === x.id)), intakes: facts.filter(x => x.kind === 'meal_actual'), summary: summary.nutrition }, body: { measurements: facts.filter(x => x.kind === 'body'), summary: summary.body }, goals: this.effectiveGoals(dateValue), revision: summary.revision, summary }
  }

  listDays(from, to) {
    date(from); date(to)
    const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)
    if (span < 0 || span > 92) fail('INVALID_INPUT', '日期范围必须为 1–93 天')
    const days = []
    for (let offset = 0; offset <= span; offset++) days.push(this.summary(new Date(Date.parse(`${from}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10)))
    return { days }
  }
}

export const __test = { date, decimal, nutrients, mealItems, trainingItems, targetValues, canonical, hash }
