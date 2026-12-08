import * as React from 'react'
import { Tooltip } from 'radix-ui'
import { HugeiconsIcon } from '@hugeicons/react'
import { HelpCircleIcon } from '@hugeicons/core-free-icons'
import { nutrientProgress } from './progress.js'
const h = React.createElement
const list = value => Array.isArray(value) ? value : []
const NUTRIENTS = [
  ['energy_kcal', '能量', 'kcal'], ['protein_g', '蛋白质', 'g'], ['carbohydrate_g', '碳水化合物', 'g'],
  ['fat_g', '脂肪', 'g'], ['fiber_g', '膳食纤维', 'g'], ['sodium_mg', '钠', 'mg'],
]
const MEALS = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }

function NutrientCard({ metric: [key, label, unit], summary }) {
  const actual = summary.known?.[key]
  const progress = nutrientProgress(actual, summary.targets?.[key])
  const incomplete = list(summary.missing?.[key]).length > 0 || list(summary.excludedItems).length > 0
  const target = progress.targetText?.replace('至少 ', '≥').replace('上限 ', '≤')
  const description = `${incomplete ? '部分营养未记录；已知摄入 ' : '摄入 '}${actual ?? '未记录'} ${unit}${target ? ` / ${target} ${unit}` : ''}${progress.over ? ' · 超出目标' : ''}`
  return h('div', { className: 'dshp-health-nutrient-card', title: description },
    h('span', { className: 'dshp-health-muted' }, label),
    h('div', { className: 'dshp-health-nutrient-number' },
      h('span', { className: 'dshp-health-nutrient-actual' }, h('strong', null, actual ?? '—'), h('small', null, unit)),
      target ? h('small', { className: 'dshp-health-nutrient-goal' }, `/ ${target} ${unit}`) : null),
    h('div', { className: 'dshp-health-progress-track', 'data-incomplete': incomplete,
      ...(progress.ratio === null ? { 'aria-hidden': true } : { role: 'progressbar', 'aria-label': `${label}摄入进度`, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(progress.ratio * 100), 'aria-valuetext': `${description} · ${progress.percent}%` }) },
      progress.ratio !== null ? h('span', { style: { width: `${progress.ratio * 100}%` } }) : null))
}

function MealRow({ meal, planned }) {
  const state = planned ? '计划' : meal.evidence?.basis === 'inferred' ? '待确认' : null
  return h('div', { className: 'dshp-health-meal-row', title: meal.note || undefined },
    h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true }, h('path', { d: 'M3 10h18a9 9 0 0 1-18 0Zm4-7v4m5-5v5m5-4v4M8 21h8' })),
    h('strong', null, MEALS[meal.mealType] || '餐食', state ? h('small', null, state) : null),
    h('div', null,
      meal.name ? h('b', null, meal.name) : null,
      h('p', null, list(meal.items).map((item, i) => h(React.Fragment, { key: item.id || i }, i ? ' · ' : '', h('span', { title: [item.note, item.estimated ? '营养为估算' : null].filter(Boolean).join('；') || undefined }, `${item.name}${item.quantity != null ? ` ${item.quantity} ${item.unit || ''}` : ''}${item.status === 'not_consumed' ? '（未食用）' : ''}`)))),
      meal.evidence?.basis === 'inferred' ? h('small', null, meal.evidence.reason) : null))
}

function FoodNutrition({ item, meal, planned, energyTotal }) {
  const state = planned ? '计划' : meal.evidence?.basis === 'inferred' ? '待确认' : item.status === 'not_consumed' ? '未食用' : item.nutritionExcluded ? '未计入' : null
  const energy = item.nutrients?.energy_kcal
  const share = !state && energy != null && Number.isFinite(Number(energy)) && Number(energy) >= 0 && Number(energyTotal) > 0
    ? Number(energy) / Number(energyTotal) * 100 : null
  return h('article', { className: 'dshp-health-food' },
    h('div', { className: 'dshp-health-food-heading' },
      h('strong', null, item.name),
      state ? h('small', { className: 'dshp-health-food-status', title: item.nutritionExcluded || '未计入当日营养小计' }, state) : null,
      item.estimated ? h('small', { className: 'dshp-health-food-estimate', 'aria-label': '营养估算', title: '营养估算' }, '≈') : null,
      h('span', { className: 'dshp-health-food-quantity' }, item.quantity != null ? `${item.quantity} ${item.unit || ''}` : '用量未记录')),
    h('div', { className: 'dshp-health-food-table-wrap' }, h('table', { className: 'dshp-health-food-table', 'aria-label': `${item.name}营养成分` },
      h('thead', null, h('tr', null, NUTRIENTS.map(([key, label, unit]) => h('th', { key, scope: 'col' }, `${label} `, h('small', null, unit))))),
      h('tbody', null, h('tr', null, NUTRIENTS.map(([key]) => h('td', { key },
        h('strong', null, item.nutritionExcluded ? '未计' : item.nutrients?.[key] ?? '—'),
        key === 'energy_kcal' && share !== null ? h('small', { className: 'dshp-health-food-share', 'aria-label': `占当日已知能量 ${share.toFixed(1)}%` }, ` ${share.toFixed(1)}%`) : null)))))))
}

function NutritionHelp() {
  return h(Tooltip.Provider, { delayDuration: 150 }, h(Tooltip.Root, null,
    h(Tooltip.Trigger, { asChild: true }, h('button', { type: 'button', className: 'dshp-health-nutrition-help', 'aria-label': '营养明细说明' }, h(HugeiconsIcon, { icon: HelpCircleIcon, size: 15, strokeWidth: 1.7, 'aria-hidden': true }))),
    h(Tooltip.Portal, null, h(Tooltip.Content, { className: 'dshp-health-nutrition-tooltip', side: 'top', sideOffset: 6 }, '营养值对应右上角所列用量；— 表示未记录，不代表 0。≈ 表示营养估算。能量旁的百分比为该食物占当日已知能量小计的比例；未计入的食物不显示占比。'))))
}

export function NutritionDetails({ meals = {} }) {
  const summary = meals.summary || {}
  const intakes = list(meals.intakes)
  const pending = list(meals.plans).filter(plan => !intakes.some(meal => meal.planId === plan.id))
  return h('div', { className: 'dshp-health-nutrition' },
    h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '营养摄入', summary.estimatedItems > 0 ? h('small', { className: 'dshp-health-estimate', title: '营养包含估算', 'aria-label': '营养包含估算' }, ' ≈') : null),
      h('div', { className: 'dshp-health-nutrient-grid' }, NUTRIENTS.map(metric => h(NutrientCard, { key: metric[0], metric, summary })))),
    h('section', { className: 'dshp-health-detail-section' }, h('h3', null, '餐次概览'),
      h('div', { className: 'dshp-health-meals' }, intakes.map((meal, i) => h(MealRow, { key: meal.id || i, meal })), pending.map((meal, i) => h(MealRow, { key: meal.id || `plan-${i}`, meal, planned: true }))),
      !intakes.length && !pending.length ? h('p', { className: 'dshp-health-muted' }, '暂无饮食记录') : null),
    intakes.length || pending.length ? h('section', { className: 'dshp-health-detail-section' },
      h('h3', { className: 'dshp-health-food-title' }, '食物营养明细', h(NutritionHelp)),
      h('div', { className: 'dshp-health-food-scroll', role: 'region', 'aria-label': '食物营养明细', tabIndex: 0 },
        intakes.map((meal, i) => h(React.Fragment, { key: meal.id || i }, list(meal.items).map((item, j) => h(FoodNutrition, { key: item.id || j, item, meal, energyTotal: summary.known?.energy_kcal })))),
        pending.map((meal, i) => h(React.Fragment, { key: meal.id || `plan-${i}` }, list(meal.items).map((item, j) => h(FoodNutrition, { key: item.id || j, item, meal, planned: true })))))) : null,
    summary.inferredCount > 0 ? h('p', { className: 'dshp-health-muted' }, `${summary.inferredCount} 餐待确认，未计入小计`) : null)
}

export function BodyDetails({ body = {} }) {
  if (!list(body.measurements).length) return null
  const fields = [['weight_kg', '体重', 'kg'], ['height_cm', '身高', 'cm'], ['body_fat_pct', '体脂率', '%'], ['skeletal_muscle_kg', '骨骼肌', 'kg'], ['bmr_kcal_day', '基础代谢', 'kcal/天']]
  return h('section', { className: 'dshp-health-body-summary', 'aria-label': '身体记录' }, h('h3', null, '身体记录'), list(body.measurements).map((entry, i) => h('p', { key: entry.id || i }, fields.filter(([key]) => entry.values?.[key] != null).map(([key, label, unit]) => `${label} ${entry.values[key]} ${unit}`).join(' · '), entry.note ? ` · ${entry.note}` : '')))
}
