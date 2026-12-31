/** Display and edit the public declarations. Submission and validation belong to the core. */
import { bare } from './loras.mjs'

const controls = new Set(['number', 'count', 'ratio', 'text', 'choice', 'switch', 'seed', 'loras'])
export const issueOf = flow => flow.reason || (flow.inputs.some(input => input.type !== 'image') || flow.params.some(spec => !controls.has(spec.type)) ? '更新 Vora 后可用' : flow.disabled ? '工作流不可用' : '')
export const titleOf = flow => [flow.model?.name, flow.name].filter(Boolean).join(' ')

/** Keep model groups in discovery order. Each group's default comes first. */
export function shelvesOf(flows) {
  const groups = Map.groupBy(flows, flow => flow.own ? 'own' : flow.model ? 'model:' + flow.model.id : 'general')
  const rank = key => key === 'own' ? 2 : key === 'general' ? 1 : 0
  return [...groups].sort(([a], [b]) => rank(a) - rank(b)).map(([key, rows]) => ({
    key, name: rows[0].own ? '我的' : rows[0].model?.name ?? '通用',
    rows: rows.sort((a, b) => Boolean(b.default) - Boolean(a.default)),
  }))
}

export const placeOf = spec => spec.group ?? 'main'
export function loraLabels(names, info) {
  const loraName = file => info.get(file)?.alias || bare(file)
  const counts = new Map()
  for (const file of names) {
    const name = loraName(file)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return new Map(names.map(file => [file, counts.get(loraName(file)) > 1 ? file : loraName(file)]))
}
const initial = spec => spec.default ?? (spec.type === 'loras' ? [] : '')
export const valueOf = (spec, params) => placeOf(spec) !== 'hidden' && Object.hasOwn(params, spec.key) ? params[spec.key] : initial(spec)
export const wordOf = (spec, value) => spec.type === 'choice' ? spec.options.find(([one]) => one === value)?.[1] ?? String(value)
  : spec.type === 'switch' ? (spec.words ?? ['开', '关'])[value ? 0 : 1] : String(value) + (spec.unit ?? '')
export const briefOf = (spec, value) => spec.short ? spec.short.replace('{}', () => wordOf(spec, value))
  : spec.type === 'switch' && !spec.words ? value ? spec.label : '' : spec.type === 'number' ? spec.label + ' ' + wordOf(spec, value) : wordOf(spec, value)
export const ratioShape = (spec, value) => spec.options.find(([one]) => one === value)?.slice(1).join(':')

/** A conditional value is absent when any of its dependencies is itself absent. */
export function applies(flow, spec, params, active = new Map()) {
  if (!spec.when) return true
  if (active.has(spec)) return active.get(spec)
  const ok = Object.entries(spec.when).every(([key, choices]) => {
    const parent = flow.params.find(one => one.key === key)
    return parent && applies(flow, parent, params, active) && choices.includes(valueOf(parent, params))
  })
  active.set(spec, ok)
  return ok
}
export const shownIn = (flow, params, group) => flow.params.filter(spec => placeOf(spec) === group && applies(flow, spec, params))
export function submission(flow, { params, inputs, prompt }) {
  return {
    workflow_id: flow.id, prompt: flow.prompt ? prompt.trim() : '', source: { by: 'me' },
    params: Object.fromEntries(flow.params.filter(spec => placeOf(spec) !== 'hidden' && applies(flow, spec, params)
      && !(spec.type === 'seed' && spec.default == null && valueOf(spec, params) === ''))
      .map(spec => [spec.key, valueOf(spec, params)])),
    inputs: Object.fromEntries(flow.inputs.filter(input => inputs[input.key]).map(({ key }) => [key, inputs[key].id])),
  }
}

export const emptyDraft = { kind: 'image', prompt: '', selected: {}, saved: {} }
export const savedOf = (draft, flow) => Object.hasOwn(draft.saved, flow.id) ? draft.saved[flow.id] : { params: {}, inputs: {} }
export const keep = (draft, flow, patch) => ({ ...draft, saved: { ...draft.saved, [flow.id]: { ...savedOf(draft, flow), ...patch } } })
export const select = (draft, flow) => ({ ...draft, kind: flow.kind, selected: { ...draft.selected, [flow.kind]: flow.id } })
export function current(flows, draft, kind = draft.kind) {
  const rows = flows.filter(row => row.kind === kind)
  return rows.find(row => row.id === draft.selected[kind]) ?? rows.find(row => row.default && !issueOf(row)) ?? rows.find(row => !issueOf(row)) ?? rows[0]
}

export function switchTo(draft, previous, flow) {
  const had = savedOf(draft, previous).inputs, next = savedOf(draft, flow).inputs
  const carried = previous.inputs.map(input => had[input.key]).filter(item => item && !Object.values(next).some(old => old.id === item.id))
  const inputs = { ...next }
  for (const { key } of flow.inputs) if (!inputs[key] && carried.length) inputs[key] = carried.shift()
  return keep(select(draft, flow), flow, { inputs })
}

/** Prefer the current workflow, retaining its other choices up to its declared limit. */
export function withLora(draft, flows, row) {
  for (const target of new Set([current(flows, draft), ...flows])) {
    if (!target || issueOf(target) || row.incompatible.includes(target.model?.id)) continue
    const { params } = savedOf(draft, target)
    const spec = target.params.find(one => one.type === 'loras' && placeOf(one) !== 'hidden' && applies(target, one, params))
    if (!spec) continue
    const had = valueOf(spec, params).filter(one => one.name !== row.name)
    const next = [...had, { name: row.name, weight: row.strength ?? 0.8 }].slice(-spec.max)
    return keep(select(draft, target), target, { params: { ...params, [spec.key]: next } })
  }
}

function accepts(spec, value) {
  switch (spec.type) {
    case 'choice':
    case 'ratio': return spec.options.some(([one]) => value === one)
    case 'count':
    case 'number': {
      const steps = (value - spec.min) / (spec.step ?? 1)
      return value >= spec.min && value <= spec.max && Math.abs(steps - Math.round(steps)) < 1e-7
    }
    case 'loras': return value.length <= spec.max
    default: return true
  }
}

/** Restore from the actual submitted declaration, including v2 dimensions and options no longer offered. */
export function restore(draft, item, flows, loras) {
  const flow = flows.find(row => row.id === item.workflow_id), before = item.workflow
  const named = '「' + before.name + '」'
  const back = { ...draft, prompt: item.prompt }
  if (!flow || issueOf(flow)) {
    const fallback = current(flows.filter(row => !issueOf(row) && row.prompt), emptyDraft, item.kind)
    return { draft: fallback ? select(back, fallback) : back, note: named + (flow ? '暂时不可用' : '已经删掉了') + '，只带回提示词' }
  }
  const params = {}, inputs = {}, lost = []
  for (const old of before.params) {
    if (!Object.hasOwn(item.params, old.key) || placeOf(old) === 'hidden') continue
    const value = item.params[old.key]
    if (flow.engine === 'tela' && old.key === 'frames' && ['97', '121'].includes(value)
        && flow.params.some(spec => spec.key === 'seconds')) {
      params.seconds = value === '97' ? 4 : 5
      continue
    }
    const spec = flow.params.find(row => row.key === old.key && row.type === old.type && placeOf(row) !== 'hidden')
    if (!spec) lost.push(old.label)
    else if (!accepts(spec, value)) lost.push(old.label + (old.type === 'loras' ? '' : ' ' + wordOf(old, value)))
    else if (old.type === 'loras') params[old.key] = value.filter(row => {
      if (loras.includes(row.name)) return true
      lost.push(bare(row.name))
      return false
    })
    else params[old.key] = value
  }
  for (const spec of flow.params) if (Object.hasOwn(params, spec.key) && !applies(flow, spec, params)) {
    delete params[spec.key]
    lost.push(spec.label)
  }
  for (const input of before.inputs) {
    const id = item.inputs[input.key]
    if (!id) continue
    if (flow.inputs.some(slot => slot.key === input.key)) inputs[input.key] = { id, kind: 'image' }
    else lost.push(input.label)
  }
  if (item.prompt && !flow.prompt) lost.push('提示词')
  return { draft: keep(select(back, flow), flow, { params, inputs }), note: lost.length ? '当前工作流无法沿用「' + lost.join('、') + '」' : '' }
}
