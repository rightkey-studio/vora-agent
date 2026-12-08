import { shortDate, shortTimestampDate } from './format.js'

export const STATUS_LABELS = { todo: '待处理', doing: '处理中', waiting: '等待', verify: '待验证', done: '完成' }
// Open groups in the order people act on them; finished work goes last.
export const STATE_ORDER = ['doing', 'waiting', 'verify', 'todo', 'done']
export const PROJECT_STATUS = {
  planned: { label: '计划中', icon: 'todo' },
  active: { label: '进行中', icon: 'doing' },
  paused: { label: '已暂停', icon: 'waiting' },
  done: { label: '已完成', icon: 'done' },
  dropped: { label: '已放弃', icon: 'dropped' },
}
export const LIVE_PROJECTS = ['active', 'planned', 'paused']
export const PRIORITY_LABELS = { 0: '无', 1: '紧急', 2: '高', 3: '普通', 4: '低' }
// Menus and groups list the most urgent first and「无」last.
export const PRIORITY_ORDER = [1, 2, 3, 4, 0]
// Rows flag only what should jump out (U-008).
export const FLAGGED_PRIORITIES = [1, 2]
// Severity 1 is the worst (plan §3.2).
export const SEVERITY_LABELS = { 1: '阻断', 2: '严重', 3: '一般', 4: '轻微' }
export const HUMAN_EXECUTOR = 'me'

// Executors are definitions people rename, so labels come from the list the
// shell loads, in its order.
export function executorLabel(executors, executorId) {
  return executors.find((executor) => executor.id === executorId)?.label ?? executorId
}

// Resolution labels and outcomes are definitions people rename, so every
// helper reads them from the dictionary the shell loads (`resolutions` by id).
export function resolutionLabel(resolutions, resolutionId) {
  return resolutions[resolutionId]?.label ?? STATUS_LABELS.done
}

export function isAchieved(item, resolutions) {
  return item.status === 'done' && resolutions[item.resolutionId]?.outcome === 'achieved'
}

// Waiting is a flag on open work, never a stored status (plan §4).
export function visualState(item) {
  if (item.status !== 'done' && item.status !== 'verify' && item.waiting === true) return 'waiting'
  return item.status
}

// `waiting` is a boolean on summaries and `{ waiting }` on details.
export function detailWaiting(detail) {
  return { ...detail, waiting: detail.waiting.waiting }
}

export function stateLabel(item, resolutions) {
  if (item.status === 'done') return resolutionLabel(resolutions, item.resolutionId)
  return STATUS_LABELS[visualState(item)]
}

export function stateIcon(item, resolutions) {
  if (item.status === 'done') return isAchieved(item, resolutions) ? 'done' : 'dropped'
  return visualState(item)
}

function closeResolution(item) {
  return (item.typeBase ?? item.type?.base) === 'issue' ? 'fixed' : 'done'
}

// The transitions a person may trigger from the interface (plan §4); passing
// review goes through the review buttons, not this list.
export function transitions(item, resolutions) {
  const closeId = closeResolution(item)
  const close = { label: resolutionLabel(resolutions, closeId), status: 'done', resolutionId: closeId }
  const drop = { label: resolutionLabel(resolutions, 'wont_do'), status: 'done', resolutionId: 'wont_do' }
  switch (item.status) {
    case 'todo':
      return [{ label: '开始', status: 'doing' }, ...(item.verificationRequired ? [] : [close]), drop]
    case 'doing':
      return [{ label: '放回待处理', status: 'todo' }, item.verificationRequired ? { label: '提交验证', status: 'verify' } : close, drop]
    case 'verify':
      return [drop]
    case 'done':
      return [{ label: '待处理', status: 'todo', group: '重新打开' }, { label: '处理中', status: 'doing', group: '重新打开' }]
    default:
      return []
  }
}

// Project status is never derived from its items: finishing is the person's
// call, offered once nothing is left open, and undone by reopening. Dropping
// needs a decision per open item, so it stays with the main session.
export function projectTransitions(project) {
  if (project.status === 'done') return [{ label: PROJECT_STATUS.active.label, status: 'active', group: '重新开启' }]
  if (LIVE_PROJECTS.includes(project.status) && project.progress.total > 0 && project.progress.open === 0) return [{ label: PROJECT_STATUS.done.label, status: 'done' }]
  return []
}

// One piece of metadata per row, the most actionable first (U-008).
export function rowMeta(item, resolutions, today) {
  if (item.status === 'done') return isAchieved(item, resolutions) ? null : { text: resolutionLabel(resolutions, item.resolutionId) }
  if (item.blockedCount > 0) return { text: `等 ${item.blockedCount} 项依赖`, tone: 'warn' }
  if (item.waitingReason) return { text: item.waitingReason, tone: 'warn' }
  if (item.status === 'verify') return { text: '等你验收' }
  if (item.plannedDate !== null && today !== undefined && item.plannedDate < today) return { text: `原定 ${shortDate(item.plannedDate)}`, tone: 'warn' }
  if (item.dueAt !== null) return { text: `截止 ${shortTimestampDate(item.dueAt)}` }
  if (item.occurrenceCount > 1) return { text: `发生 ${item.occurrenceCount} 次` }
  return null
}
