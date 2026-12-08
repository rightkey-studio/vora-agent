export const BODY_PARTS = ['胸', '肩', '背', '臂', '腿', '核心', '有氧']
export const WEIGHT_MODES = [
  { value: 'unknown', label: '未记录' }, { value: 'total', label: '总重量' },
  { value: 'per_side', label: '每侧重量' }, { value: 'bodyweight', label: '自重' },
  { value: 'assisted', label: '辅助重量' },
]

// Schema v1 stored one physical set per entry. New entries may group identical sets;
// an explicit null count preserves an unknown number of sets without counting a placeholder.
export function setCount(set) { return set.count === undefined ? 1 : set.count }

export function trainingTotals(records) {
  let completedSets = 0, knownSets = 0, unknownSets = false
  const bodyParts = new Set()
  const active = records.filter(x => !['rest', 'skipped'].includes(x.status))
  if (active.some(record => !record.items.length)) unknownSets = true
  for (const record of active) for (const item of record.items) {
    for (const part of item.bodyParts ?? []) bodyParts.add(part)
    if (!item.sets.length) unknownSets = true
    for (const set of item.sets) {
      const count = setCount(set)
      if (count == null) { unknownSets = true; continue }
      knownSets += count
      if (set.status === 'completed') completedSets += count
    }
  }
  return { knownSets, completedSets, unknownSets, bodyParts: BODY_PARTS.filter(part => bodyParts.has(part)) }
}

export function repsText(set) {
  const value = set.reps != null ? String(set.reps) : set.repsMin != null ? `${set.repsMin}–${set.repsMax}` : '未记录'
  return `${set.repsBasis === 'per_side' ? '每侧 ' : ''}${value}`
}

export function weightText(set) {
  if (set.weightMode === 'bodyweight') return '自重'
  if (set.weightKg == null) return '未记录'
  const prefix = set.weightMode === 'per_side' ? '每侧 ' : set.weightMode === 'assisted' ? '辅助 ' : ''
  return `${prefix}${set.weightKg} kg`
}

// Net activity energy excludes the resting 1 MET already spent during the same time.
export function trainingEnergyTotals(records) {
  const confirmed = records.filter(record => record.evidence?.basis !== 'inferred')
  const active = confirmed.filter(record => ['completed', 'in_progress'].includes(record.status))
  let lower = 0, upper = 0, estimatedSessions = 0
  for (const record of active) {
    const estimate = record.energyEstimate
    if (!estimate) continue
    estimatedSessions++
    for (const segment of estimate.segments) {
      const rate = (Number(segment.met) - 1) * Number(estimate.weightKg) / 60
      lower += rate * Number(segment.minutesMin)
      upper += rate * Number(segment.minutesMax)
    }
  }
  const knownZero = confirmed.length > 0 && active.length === 0 && confirmed.every(record => ['rest', 'skipped'].includes(record.status))
  return {
    method: 'met_net', kcalMin: estimatedSessions || knownZero ? Math.round(lower) : null,
    kcalMax: estimatedSessions || knownZero ? Math.round(upper) : null,
    estimatedSessions, missingSessions: active.length - estimatedSessions,
    inferredSessions: records.length - confirmed.length,
  }
}
