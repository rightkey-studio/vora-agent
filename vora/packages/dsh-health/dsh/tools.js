import { fileURLToPath } from 'node:url'
import { BODY_PARTS, WEIGHT_MODES } from './training.js'

const TEXT = { type: 'string' }
const nullable = schema => ({ oneOf: [schema, { type: 'null' }] })
const OPTIONAL_TEXT = nullable(TEXT)
const DATE = { type: 'string', description: '有效的 YYYY-MM-DD 日期' }
const AMOUNT = { oneOf: [TEXT, { type: 'number' }, { type: 'null' }] }
const INTEGER = nullable({ type: 'integer' })
const EVIDENCE = { type: 'object', properties: { basis: { type: 'string', enum: ['reported', 'inferred'], description: 'reported=用户明确表达；inferred=有具体线索的推断，待审核且不计入确认小计。' }, reason: { type: 'string', description: '相关原话或具体推断依据；不能把计划、习惯或沉默写成已确认。' } }, required: ['basis', 'reason'], additionalProperties: false }
const OUTPUT = { type: 'object', additionalProperties: true }
const NUTRIENTS = Object.fromEntries(['energy_kcal', 'protein_g', 'carbohydrate_g', 'fat_g', 'fiber_g', 'sodium_mg'].map(key => [key, AMOUNT]))
const NUTRIENT_SCHEMA = nullable({ type: 'object', properties: NUTRIENTS, additionalProperties: false })
const MEAL_ITEM = { type: 'object', properties: { id: TEXT, name: TEXT, foodId: OPTIONAL_TEXT, quantity: AMOUNT, unit: OPTIONAL_TEXT, nutrients: NUTRIENT_SCHEMA, estimated: { type: 'boolean' }, nutritionExcluded: { ...OPTIONAL_TEXT, description: '用户明确不计此食材营养的原因；不得为了去掉不完整提示而设置。' }, status: { type: 'string', enum: ['consumed', 'not_consumed'] }, note: OPTIONAL_TEXT }, required: ['name'], additionalProperties: false }
const SET = { type: 'object', properties: {
  count: { ...INTEGER, description: '相同表现的组数；4组填4，组数未知填null，不得用1占位。逐组实测可逐条count=1。' },
  reps: { ...INTEGER, description: '每组精确次数；未知留空，区间用repsMin/repsMax。' }, repsMin: INTEGER, repsMax: INTEGER,
  repsBasis: { type: 'string', enum: ['total', 'per_side'], description: '每侧12次用per_side，不自行翻倍。' },
  weightKg: AMOUNT, weightMode: { type: 'string', enum: WEIGHT_MODES.map(x => x.value), description: 'per_side=每侧，bodyweight=自重不填公斤，assisted=辅助重量。' },
  status: { type: 'string', enum: ['planned', 'completed', 'skipped'] }, note: OPTIONAL_TEXT,
}, required: ['count', 'status'], additionalProperties: false }
const TRAINING_ITEM = { type: 'object', properties: { id: TEXT, name: TEXT, bodyParts: { type: 'array', items: { type: 'string', enum: BODY_PARTS }, description: '动作主要训练部位，可多选；无法确定用空数组，不以训练日名称覆盖辅助动作部位。' }, exerciseId: OPTIONAL_TEXT, sets: { type: 'array', items: SET }, minutes: AMOUNT, note: OPTIONAL_TEXT }, required: ['name', 'bodyParts', 'sets'], additionalProperties: false }

const ENERGY_ESTIMATE = nullable({ type: 'object', properties: {
  weightKg: AMOUNT, weightDate: DATE, weightSource: { ...TEXT, description: '用户明确体重或账本测量的来源；不得用器械负重作为体重。' },
  segments: { type: 'array', items: { type: 'object', properties: {
    activity: TEXT, minutesMin: AMOUNT, minutesMax: AMOUNT,
    durationBasis: { type: 'string', enum: ['reported', 'estimated'] }, met: AMOUNT,
    metSource: { ...TEXT, description: 'MET 数据来源、活动编码及匹配理由。' },
    assumptions: { ...OPTIONAL_TEXT, description: '估计时长必须解释组次、节奏、间歇和时段范围；实际时长不含未完成计划。' },
  }, required: ['activity', 'minutesMin', 'minutesMax', 'durationBasis', 'met', 'metSource'], additionalProperties: false } },
}, required: ['weightKg', 'weightDate', 'weightSource', 'segments'], additionalProperties: false })

const BODY_VALUES = { type: 'object', properties: Object.fromEntries(['weight_kg', 'body_fat_pct', 'skeletal_muscle_kg', 'skeletal_muscle_pct', 'bmr_kcal_day', 'waist_cm', 'height_cm'].map(key => [key, AMOUNT])), additionalProperties: false }
const TARGET = { oneOf: [AMOUNT, { type: 'object', properties: { value: AMOUNT, lower: AMOUNT, upper: AMOUNT, comparator: { type: 'string', enum: ['target', 'min', 'max', 'range'] } }, additionalProperties: false }] }
const TARGETS = { type: 'object', properties: Object.fromEntries(Object.keys(NUTRIENTS).map(key => [key, TARGET])), additionalProperties: false }
const SHARED_WRITE = { requestId: TEXT, id: TEXT, expectedRevision: { type: 'integer' } }

function denied(message) { const error = new Error(message); error.code = 'HEALTH_TOOL_AUTHORITY_REQUIRED'; throw error }

// A write needs the user's own words in this turn, or a voice task dsh-call verified for it.
function writer(call) {
  if (!call.turn.inputs.some(input => input.grants.userTask)) denied('当前轮次没有人类健康记录写入请求')
  return 'assistant'
}

function tool(name, description, properties, required, run) {
  return {
    name, description,
    parameters: { type: 'object', properties, required, additionalProperties: false },
    output: OUTPUT,
    async execute(args, call) {
      call.signal.throwIfAborted()
      return run(args, call)
    },
  }
}

// The health tools for Vora's main task, on whichever engine runs it
// (assistantMain.provideCapabilities): the Assistant runs them only inside
// that session's running turn and tells them the turn's inputs.
export function createAssistantTools(domain) {
  const withRequest = (args, call) => ({ ...args, requestId: args.requestId ?? call.callId })
  return [
    tool('health_get_day', '读取指定日期训练计划与执行、饮食计划与实际、身体测量、目标和已知营养小计。空白日期不会创建记录。', { date: DATE }, ['date'], (a) => domain.getDay(a.date)),
    tool('health_list_days', '读取最多 93 天的每日摘要，含空白日。', { from: DATE, to: DATE }, ['from', 'to'], (a) => domain.listDays(a.from, a.to)),
    tool('health_get_targets', '读取指定日期的生效目标及目标版本；没有目标时不自行设定。', { date: DATE }, ['date'], (a) => domain.effectiveGoals(a.date)),
    tool('health_list_library', '检索食材、做法、动作和自定义定义。名称近似不能自动合并。', { kind: { type: 'string', enum: ['food', 'recipe', 'exercise', 'definition'] }, query: TEXT, limit: { type: 'integer' } }, [], (a) => domain.searchLibrary(a)),
    tool('health_get_library_item', '按稳定 ID 读取资料库条目及版本。', { id: TEXT }, ['id'], (a) => domain.libraryItem(a.id)),
    tool('health_save_plan', '将训练或餐食写为计划，不代表已执行或已摄入。营养为该食材本次份量的总量，非每100g。', { ...SHARED_WRITE, evidence: EVIDENCE, kind: { type: 'string', enum: ['training', 'meal'] }, date: DATE, items: { type: 'array', items: { oneOf: [TRAINING_ITEM, MEAL_ITEM] } }, mealType: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', 'other'] }, name: TEXT, status: { type: 'string', enum: ['planned', 'rest'] }, note: TEXT }, ['kind', 'date', 'items', 'evidence'], (a, call) => domain.saveFact(a.kind === 'training' ? 'training_plan' : 'meal_plan', withRequest(a, call), writer(call))),
    tool('health_record_training', '逐动作记录训练，部位与次数范围必须结构化，未知组数count=null。同场补充用health_correct_record.appendItems，不新建一场。推断必须标记evidence=inferred。按health-record技能估计训练净消耗：模型提供体重来源、MET及时长范围，插件计算；无可靠依据则energyEstimate=null。', { ...SHARED_WRITE, evidence: EVIDENCE, energyEstimate: ENERGY_ESTIMATE, date: DATE, items: { type: 'array', items: TRAINING_ITEM }, status: { type: 'string', enum: ['rest', 'skipped', 'in_progress', 'completed'] }, note: TEXT }, ['date', 'evidence'], (a, call) => domain.saveFact('training_actual', withRequest({ ...a, items: a.items ?? [] }, call), writer(call))),
    tool('health_record_meal', '记录餐食：reported需明确已吃依据；有具体线索可inferred暂记，推断不进确认小计。nutrients为本次份量总营养；量/营养同时更正。实现已有计划须带planId，防重复。', { ...SHARED_WRITE, evidence: EVIDENCE, date: DATE, mealType: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', 'other'] }, name: TEXT, items: { type: 'array', items: MEAL_ITEM }, occurredAt: TEXT, note: TEXT, planId: TEXT }, ['date', 'mealType', 'items', 'evidence'], (a, call) => domain.saveFact('meal_actual', withRequest(a, call), writer(call))),
    tool('health_record_body', '追加一次身体测量，不会覆盖同日其他测量。', { ...SHARED_WRITE, date: DATE, values: BODY_VALUES, occurredAt: TEXT, note: TEXT, representative: { type: 'boolean' }, source: TEXT }, ['date', 'values'], (a, call) => domain.saveFact('body', withRequest(a, call), writer(call))),
    tool('health_save_targets', '保存用户确定的目标。effectiveFrom含当天，effectiveTo不含当天；仅9月22日应写from=09-22、to=09-23，长期目标省略to。不得为规避报错把起始日提前。不会回写实际摄入。', { ...SHARED_WRITE, effectiveFrom: DATE, effectiveTo: DATE, kind: TEXT, targets: TARGETS, note: TEXT }, ['effectiveFrom', 'targets'], (a, call) => domain.saveGoal(withRequest(a, call), writer(call))),
    tool('health_save_library_item', '保存食材、做法、动作或定义。来源和未知营养请作为数据明确说明，避免臆造。', { ...SHARED_WRITE, kind: { type: 'string', enum: ['food', 'recipe', 'exercise', 'definition'] }, name: TEXT, data: { type: 'object', additionalProperties: true } }, ['kind', 'name'], (a, call) => domain.saveLibrary(withRequest(a, call), writer(call))),
    tool('health_correct_record', '按ID和版本原位更正。items按itemId局部修改；appendItems追加同场动作/同餐食材；removeItemIds移除错误条目。未提及条目保留。提供本次原话依据；审核推断时evidence改reported。更正训练内容会清除旧消耗估算，需要时同时提供新的energyEstimate。', {
      requestId: TEXT, kind: { type: 'string', enum: ['training_plan', 'training_actual', 'meal_plan', 'meal_actual', 'body'] }, id: TEXT, expectedRevision: { type: 'integer' },
      changes: { type: 'object', properties: {
        evidence: EVIDENCE, energyEstimate: ENERGY_ESTIMATE,
        items: { type: 'array', items: { type: 'object', properties: {
          itemId: TEXT, name: TEXT, quantity: AMOUNT, unit: TEXT, nutrients: NUTRIENT_SCHEMA, estimated: { type: 'boolean' }, nutritionExcluded: OPTIONAL_TEXT,
          status: { type: 'string', enum: ['consumed', 'not_consumed'] }, note: TEXT,
          bodyParts: TRAINING_ITEM.properties.bodyParts, sets: TRAINING_ITEM.properties.sets, minutes: AMOUNT,
        }, required: ['itemId'], additionalProperties: false } },
        appendItems: { type: 'array', items: { oneOf: [TRAINING_ITEM, MEAL_ITEM] } },
        removeItemIds: { type: 'array', items: TEXT },
        status: TEXT, note: TEXT, mealType: TEXT, name: TEXT, occurredAt: TEXT, values: BODY_VALUES, representative: { type: 'boolean' }, source: TEXT,
      }, additionalProperties: false },
    }, ['kind', 'id', 'expectedRevision', 'changes'], (a, call) => domain.correctRecord(withRequest(a, call), writer(call))),
    tool('health_get_receipt', '写入超时或回执丢失时，用原 requestId 查询；没有回执不代表可换 ID 重写。', { requestId: TEXT }, ['requestId'], (a, call) => domain.getReceipt(a.requestId, writer(call))),
  ]
}

// The health-record skill that teaches these tools, as a bundle the Assistant reads.
export const HEALTH_SKILL_DIRECTORY = fileURLToPath(new URL('../skills/health-record/', import.meta.url))
