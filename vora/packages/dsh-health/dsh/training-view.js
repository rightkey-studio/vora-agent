import * as React from 'react'
import { Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { HelpCircleIcon } from '@hugeicons/core-free-icons'
import { BodyPartIcon } from './icons.js'
import { BODY_PARTS, setCount, trainingTotals, trainingEnergyTotals, repsText, weightText } from './training.js'

const h = React.createElement
const list = value => Array.isArray(value) ? value : []

function displayParts(item) {
  if (list(item.bodyParts).length) return item.bodyParts
  // Legacy records predate structured bodyParts; this projection never changes the ledger.
  const names = [['腿', /深蹲|腿举|腿屈伸|腿弯举/], ['肩', /三角肌|推肩|侧平举|蝴蝶机后束/], ['胸', /卧推|夹胸/], ['背', /高位下拉|划船|引体向上|直臂下压/], ['臂', /二头|三头|弯举/]]
  return names.filter(([, pattern]) => pattern.test(item.name)).map(([part]) => part)
}

function doseText(item) {
  const groups = new Map()
  for (const set of list(item.sets)) {
    const detail = [
      set.reps != null || set.repsMin != null ? `${repsText(set)} 次` : null,
      weightText(set) === '未记录' ? null : weightText(set),
      set.note || null,
    ].filter(Boolean).join(' · ')
    const count = setCount(set)
    const prior = groups.get(detail)
    groups.set(detail, prior === null || count === null ? null : (prior || 0) + count)
  }
  return [...groups].map(([detail, count]) => `${count ?? '—'} 组${detail ? ` × ${detail}` : ''}`).join(' / ') || (item.minutes != null ? `${item.minutes} 分钟` : '组数未记录')
}

function exerciseRows(plans, sessions) {
  const actual = sessions.flatMap(record => list(record.items).map(item => ({ item, record })))
  const planned = plans.flatMap(record => list(record.items).map(item => ({ item, record })))
  const matches = (a, b) => a.item.exerciseId && b.item.exerciseId ? a.item.exerciseId === b.item.exerciseId : a.item.name === b.item.name
  const used = new Set()
  const rows = planned.map(plan => {
    const candidates = actual.filter(entry => matches(entry, plan) && entry.record.evidence?.basis !== 'inferred')
    // Without a training plan link, only an unambiguous action can be paired.
    const match = candidates.length === 1 && planned.filter(entry => matches(entry, plan)).length === 1 ? candidates[0] : null
    if (match) used.add(match)
    return match ? { ...match, planItem: plan.item } : { ...plan, planned: true }
  })
  return [...rows, ...actual.filter(entry => !used.has(entry))]
}

function ExerciseRow({ item, record, planned, planItem }) {
  const inferred = record.evidence?.basis === 'inferred'
  const totals = trainingTotals([{ ...record, items: [item] }])
  const completed = planned || inferred ? null : totals.completedSets
  const planTotal = planItem ? trainingTotals([{ status: 'planned', items: [planItem] }]) : null
  const count = planTotal?.knownSets ?? totals.knownSets
  const unknown = totals.unknownSets || planTotal?.unknownSets
  return h('li', { className: 'dshp-health-action-row' },
    h('div', { className: 'dshp-health-action-description' }, h('strong', { title: item.note || undefined }, item.name),
      h('div', { className: 'dshp-health-action-parts', 'aria-label': '训练部位' }, displayParts(item).map(part => h('span', { key: part }, h(BodyPartIcon, { part, size: 18 }), part))),
      h('div', { className: 'dshp-health-dose' }, doseText(planItem || item)),
      item.minutes != null && list(item.sets).length ? h('small', null, `${item.minutes} 分钟`) : null),
    h('div', { className: 'dshp-health-completion' },
      completed !== null && count > 0 && count <= 12 ? h('div', { className: 'dshp-health-set-dots', 'aria-hidden': true }, Array.from({ length: count }, (_, i) => h('i', { key: i, 'data-complete': i < completed }))) : null,
      h('span', null, inferred ? '待确认' : planned ? '计划 · 未记录' : record.status === 'skipped' ? '未练' : `${completed}${totals.unknownSets ? ' + ?' : ''} / ${unknown ? '—' : count} 组`),
      planItem && doseText(planItem) !== doseText(item) ? h('small', null, doseText(item)) : null))
}

function TrainingEnergy({ sessions }) {
  const energy = trainingEnergyTotals(sessions)
  const partial = energy.missingSessions > 0 || energy.inferredSessions > 0
  const value = energy.kcalMin === null ? '待估算' : `${energy.kcalMin}${energy.kcalMax !== energy.kcalMin ? `–${energy.kcalMax}` : ''}`
  const details = sessions.filter(record => record.evidence?.basis !== 'inferred' && ['completed', 'in_progress'].includes(record.status) && record.energyEstimate).map(record => {
    const estimate = record.energyEstimate
    return `${estimate.weightKg} kg（${estimate.weightDate}，${estimate.weightSource}）；` + estimate.segments.map(segment => `${segment.activity}：${segment.minutesMin}–${segment.minutesMax} 分钟（${segment.durationBasis === 'estimated' ? '估算' : '实报'}），${segment.met} MET，${segment.metSource}${segment.assumptions ? `；${segment.assumptions}` : ''}`).join('；')
  })
  return h('div', { className: 'dshp-health-training-energy', 'aria-label': '训练消耗' },
    h('div', { className: 'dshp-health-energy-value' }, energy.estimatedSessions ? h('span', null, '≈ ') : null, h('strong', null, value), energy.kcalMin !== null ? h('span', null, ' kcal') : null),
    h('small', { className: 'dshp-health-energy-label' }, partial && energy.kcalMin !== null ? '训练消耗 · 部分已知' : '训练消耗',
      h(Tooltip.Provider, { delayDuration: 150 }, h(Tooltip.Root, null,
        h(Tooltip.Trigger, { asChild: true }, h('button', { type: 'button', className: 'dshp-health-nutrition-help', 'aria-label': '训练消耗估算依据' }, h(HugeiconsIcon, { icon: HelpCircleIcon, size: 15, 'aria-hidden': true }))),
        h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'dshp-health-nutrition-tooltip', side: 'top', sideOffset: 6 },
          '按 (MET − 1) × 体重 kg × 时长分钟 / 60 估算训练净消耗，扣除同一时段的静息消耗，不等于全天总消耗。区间仅反映时长范围，不是精密测量。缺少可靠体重或时长依据时待估算。',
          energy.missingSessions ? h('p', null, `${energy.missingSessions} 场训练待估算。`) : null,
          energy.inferredSessions ? h('p', null, `${energy.inferredSessions} 场训练待确认，未计入。`) : null,
          details.map((detail, i) => h('p', { key: i }, detail))))))))
}

export function TrainingDetails({ training = {} }) {
  const sessions = list(training.sessions), plans = list(training.plans)
  const confirmed = sessions.filter(record => record.evidence?.basis !== 'inferred')
  const totals = trainingTotals(confirmed)
  const parts = [...new Set([...plans, ...confirmed].filter(record => !['rest', 'skipped'].includes(record.status)).flatMap(record => list(record.items).flatMap(displayParts)))]
  const exercises = confirmed.filter(record => !['rest', 'skipped'].includes(record.status)).flatMap(record => list(record.items))
  const notes = [...new Set([...plans, ...sessions].map(record => record.note).filter(Boolean))]
  const summary = training.summary || {}
  return h('div', { className: 'dshp-health-training-detail' },
    h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '训练摘要'),
      h('div', { className: 'dshp-health-training-stats' },
        h('div', null, h('strong', null, summary.completedSets ?? totals.completedSets), h('span', null, ' 组'), h('small', null, totals.unknownSets || summary.unknownSets ? '完成组数 · 部分未记' : '完成组数')),
        h('div', null, h('strong', null, exercises.length), h('span', null, ' 个动作'), h('small', null, '动作数量')),
        h(TrainingEnergy, { sessions })),
      summary.status === 'rest' ? h('p', { className: 'dshp-health-muted' }, '休息日') : null),
    h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '锻炼部位'),
      h('div', { className: 'dshp-health-parts', role: 'group', 'aria-label': '锻炼部位' }, BODY_PARTS.map(part => h('span', { key: part, role: 'checkbox', 'aria-readonly': true, 'aria-checked': parts.includes(part) }, h(BodyPartIcon, { part }), part)))),
    h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '动作列表'),
      h('ul', { className: 'dshp-health-actions' }, exerciseRows(plans, sessions).map((row, i) => h(ExerciseRow, { key: `${row.record.id || i}-${row.item.id || i}`, ...row }))),
      !plans.length && !sessions.length ? h('p', { className: 'dshp-health-muted' }, '暂无训练记录') : null),
    notes.length ? h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '训练备注'), h('div', { className: 'dshp-health-note' }, notes.join(' · '))) : null)
}
