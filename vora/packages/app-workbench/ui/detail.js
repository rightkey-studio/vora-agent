import * as React from 'react'
import { Checkbox } from 'radix-ui'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Avatar, Button, DateField, HelpTip, IconButton, InlineError, Meter, PriorityMenu, StateMenu, StatusMenu, useExecutors, useResolutions } from './controls.js'
import { activityTime, monthDay, timestampDay, timestampDayClock } from './format.js'
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, StateGlyph } from './icons.js'
import { detailWaiting, executorLabel, PROJECT_STATUS, projectTransitions, resolutionLabel, SEVERITY_LABELS, stateIcon, stateLabel, STATUS_LABELS } from './status.js'
import { SeverityGlyph } from './rows.js'

const h = React.createElement
const { useEffect, useId, useRef, useState } = React

function stepText(change, verb) {
  return `${verb}子步骤「${change.step}」`
}

// Short Chinese sentences for the audit operations the Host reports.
function activityText({ operation, change }, resolutions, executors) {
  switch (operation) {
    case 'create': return '创建了这一项'
    case 'triage': return '完成了分拣'
    case 'adopt-triage': return '从待分拣移入收集箱'
    case 'adopt-executor': return `执行者改为${executorLabel(executors, change.executor)}`
    case 'status': return `状态改为 ${STATUS_LABELS[change.to] ?? change.to}`
    case 'close': return `标为${resolutionLabel(resolutions, change.resolutionId)}`
    case 'reopen': return `重新打开，状态改为 ${STATUS_LABELS[change.to] ?? change.to}`
    case 'checklist':
      if (change.done === true) return stepText(change, '勾选了')
      if (change.done === false) return stepText(change, '取消勾选')
      if (change.added) return stepText(change, '添加了')
      if (change.removed) return stepText(change, '删除了')
      return '调整了子步骤'
    case 'verification-pass': return '验收通过'
    case 'verification-fail': return '验收不通过'
    case 'dependency': return '修改了依赖'
    case 'occurrence': return '记录了一次发生'
    case 'move': return '换了空间'
    case 'delete': return '删除了这一项'
    case 'restore': return '恢复了这一项'
    default: return '修改了内容'
  }
}

function Activity({ entries }) {
  const resolutions = useResolutions()
  const executors = useExecutors()
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (entries.length === 0) return null
  return h('section', { className: 'wb-detail-section' },
    h(Button, { variant: 'quiet', size: 'sm', className: 'wb-disclosure', 'aria-expanded': open, 'aria-controls': listId, onClick: () => setOpen(!open) },
      open ? h(ChevronDownIcon) : h(ChevronRightIcon), `动态 ${entries.length} 条`),
    open ? h('ol', { id: listId, className: 'wb-feed' }, entries.map((entry) => {
      const human = entry.actorKind === 'human'
      // What was written before partners were recorded was all Vora's.
      const partner = entry.partnerName ?? 'Vora'
      return h('li', { key: entry.id, className: 'wb-feed-row' },
        h('span', { className: 'wb-avatar', 'data-executor': human ? 'me' : 'agent', 'aria-hidden': true }, human ? '我' : [...partner][0]),
        h('div', { className: 'wb-feed-body' },
          h('div', { className: 'wb-feed-meta' }, h('span', { className: 'wb-feed-name' }, human ? '你' : partner), h('span', { className: 'wb-num wb-faint' }, activityTime(entry.createdAt))),
          h('span', { className: 'wb-secondary' }, activityText(entry, resolutions, executors))))
    })) : null)
}

// The dates are easy to mix up, so each one carries a short explanation.
const DATE_HELP = {
  planned: '打算哪天做。当天会出现在「今天」里；日期落在本期内时自动加入本期。',
  itemTarget: '所属项目计划完成的日期，项目内的工作项共用。在项目详情里修改。',
  projectTarget: '项目计划完成的日期，项目内的工作项共用。',
  started: '第一次改为处理中的时间。退回待处理或重新打开后保留。',
  completed: '标为结束的时间，不做、重复等结局也算。重新打开后清空。',
}

function Prop({ name, help, children }) {
  return h('div', { className: 'wb-prop' },
    h('dt', null, name, help === undefined ? null : h(HelpTip, { label: name }, help)),
    h('dd', null, children))
}

function Unset({ required }) {
  return h(React.Fragment, null, h('span', { className: 'wb-faint' }, '未设置'), required ? h('span', { className: 'wb-required' }, '必填') : null)
}

function unsetText(required) {
  return required ? '未设置，必填' : '未设置'
}

// Finished work cannot be scheduled (model rule), so its plan is read-only.
function PlannedDate({ item, required, disabled, onChange }) {
  const open = item.status !== 'done'
  if (item.plannedDate === null && !item.someday) {
    const unset = h(Unset, { required: required && open })
    return open ? h(DateField, { label: '计划日期', value: null, valueText: unsetText(required), disabled, onChange }, unset) : unset
  }
  const shown = item.someday ? '将来也许' : monthDay(item.plannedDate)
  return open ? h(DateField, { label: '计划日期', value: item.plannedDate, valueText: shown, disabled, onChange }, h('span', null, shown)) : h('span', null, shown)
}

function TargetDate({ label, project, required, disabled, onChange }) {
  const shown = project.targetDate === null ? null : monthDay(project.targetDate)
  return h(DateField, { label, value: project.targetDate, valueText: shown ?? unsetText(required), disabled, onChange },
    shown === null ? h(Unset, { required }) : h('span', null, shown))
}

function Moment({ at, none }) {
  return at === null ? h('span', { className: 'wb-faint' }, none) : h('span', { className: 'wb-num' }, timestampDayClock(at))
}

// The target belongs to the whole project, so an item only shows it; it is
// changed in the project's own panel.
function ProjectTarget({ project, required }) {
  return project.targetDate === null ? h(Unset, { required }) : h('span', null, monthDay(project.targetDate))
}

function LinkedRow({ item, onOpen, showExecutor }) {
  const resolutions = useResolutions()
  return h('li', null, h('button', { type: 'button', className: 'wb-linked-row', onClick: onOpen },
    h(StateGlyph, { state: stateIcon(item, resolutions), label: `状态：${stateLabel(item, resolutions)}` }),
    h('span', { className: 'wb-key' }, item.key),
    h('span', { className: 'wb-row-title-text' }, item.title),
    showExecutor ? h(Avatar, { executor: item.executor }) : null))
}

function Steps({ item, disabled, onCheck }) {
  const done = item.checklist.filter((step) => step.done).length
  return h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-steps-title' },
    h('div', { className: 'wb-detail-section-head' },
      h('h3', { id: 'wb-steps-title', className: 'wb-detail-section-title' }, '子步骤'),
      h('span', { className: 'wb-grow' }, h(Meter, { done, total: item.checklist.length, label: '子步骤完成进度' })),
      h('span', { className: 'wb-num wb-secondary' }, `${done}/${item.checklist.length}`)),
    h('ul', { className: 'wb-steps' }, item.checklist.map((step) => h('li', { key: step.id, className: 'wb-step', 'data-done': step.done },
      h(Checkbox.Root, { id: `wb-step-${step.id}`, className: 'wb-checkbox', checked: step.done, disabled, onCheckedChange: (checked) => onCheck(step, checked === true) },
        h(Checkbox.Indicator, { className: 'wb-checkbox-mark' }, h(CheckIcon))),
      h('label', { htmlFor: `wb-step-${step.id}`, className: 'wb-step-text' }, step.text)))))
}

const TRACK = ['todo', 'doing', 'verify', 'done']
const METHOD_LABELS = { auto: '自动检查', device: '实机验证', review: '人工验收', ai_claim: 'Vora 自报' }
const VERIFIER_LABELS = { user: '你', agent: 'Vora' }
const SUSPECTED = '推测：'

// Only the steps this item passes through: an item without verification
// never shows the verify step.
function StatusTrack({ item }) {
  const resolutions = useResolutions()
  const steps = TRACK.filter((status) => status !== 'verify' || item.verificationRequired)
  const reached = steps.indexOf(item.status)
  return h('ol', { className: 'wb-track', 'aria-label': `状态：${stateLabel(detailWaiting(item), resolutions)}` }, steps.map((status, index) => h('li', {
    key: status,
    'data-state': index < reached ? 'past' : index === reached ? 'now' : 'next',
    'aria-current': index === reached ? 'step' : undefined,
  }, status === 'done' && item.status === 'done' ? stateLabel(item, resolutions) : STATUS_LABELS[status])))
}

function fieldText(field, value) {
  if (field.kind === 'boolean') return value ? '是' : '否'
  if (field.kind === 'date') return monthDay(value)
  if (field.kind === 'url') return h('a', { href: value, target: '_blank', rel: 'noreferrer', className: 'wb-link' }, value)
  return String(value)
}

function RootCause({ text }) {
  const suspected = text.startsWith(SUSPECTED)
  return h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-cause-title' },
    h('div', { className: 'wb-detail-section-head' },
      h('h3', { id: 'wb-cause-title', className: 'wb-detail-section-title' }, '根因'),
      h('span', { className: 'wb-cause-state', 'data-confirmed': !suspected }, suspected ? '推测' : '已确认')),
    h('p', { className: 'wb-detail-text' }, suspected ? text.slice(SUSPECTED.length).trim() : text))
}

// The verdict is the next step of the track, so it sits right under it. A fix
// closes only with a root cause, so when nobody has recorded one the person
// writes it here and it goes in with the pass.
function ReviewBar({ item, locked, pending, run, actions }) {
  const [rootCause, setRootCause] = useState('')
  const fieldId = useId()
  if (item.status !== 'verify') return null
  const issue = item.type.base === 'issue'
  const method = issue ? 'device' : 'review'
  const needsCause = issue && item.rootCause === null
  const cause = rootCause.trim()
  return h('div', { className: 'wb-review-bar' },
    needsCause ? h('div', { className: 'wb-review-cause' },
      h('label', { htmlFor: fieldId, className: 'wb-review-cause-label' }, '根因', h('span', { className: 'wb-required' }, '必填')),
      h('textarea', { id: fieldId, className: 'wb-textarea', value: rootCause, maxLength: 5000, rows: 2, placeholder: '问题出在哪里，修复改了什么', disabled: locked, onChange: (event) => setRootCause(event.target.value) })) : null,
    h('div', { className: 'wb-review-actions' },
      h(Button, { variant: 'primary', busy: pending === 'pass', disabled: locked || (needsCause && cause === ''), onClick: () => run('pass', () => actions.review(item, 'pass', method, needsCause ? cause : undefined)) }, issue ? '实机通过' : '验收通过'),
      h(Button, { variant: 'secondary', busy: pending === 'fail', disabled: locked, onClick: () => run('fail', () => actions.review(item, 'fail', method)) }, '不通过'),
      h('span', { className: 'wb-faint wb-review-note' }, issue ? '实机验证通过后才能关闭' : '验收通过后关闭')))
}

// Records of the current round decide the close; earlier rounds stay as history.
function Verification({ item }) {
  const records = item.verifications.toReversed()
  if (records.length === 0) return null
  return h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-verify-title' },
    h('h3', { id: 'wb-verify-title', className: 'wb-detail-section-title' }, '验证记录'),
    h('ol', { className: 'wb-records' }, records.map((record) => h('li', { key: record.id, className: 'wb-record', 'data-current': record.current },
      h('span', { className: 'wb-record-result', 'data-result': record.result, 'data-claim': record.method === 'ai_claim' || undefined }, record.method === 'ai_claim' ? '不计入' : record.result === 'pass' ? '通过' : '不通过'),
      h('div', { className: 'wb-record-body' },
        h('span', { className: 'wb-record-name' }, `${VERIFIER_LABELS[record.verifierKind] ?? record.verifierKind}${METHOD_LABELS[record.method]}`, record.current ? null : h('span', { className: 'wb-faint wb-record-round' }, `第 ${record.round} 轮`)),
        record.evidence.trim() === '' ? null : h('span', { className: 'wb-record-evidence' }, record.evidence)),
      h('span', { className: 'wb-num wb-faint' }, activityTime(record.createdAt))))))
}

function ItemBody({ data, missing, actions }) {
  const resolutions = useResolutions()
  const executors = useExecutors()
  const item = data.item
  const state = detailWaiting(item)
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)
  const locked = missing || pending !== null

  async function run(name, task) {
    setPending(name)
    setError(null)
    try {
      await task()
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(null)
    }
  }

  const dependencies = item.dependsOn.filter((dependency) => !dependency.deleted)
  const issue = item.type.base === 'issue'
  const lastOccurrence = item.occurrences.at(-1)
  return h(React.Fragment, null,
    h(StatusTrack, { item }),
    h(ReviewBar, { item, locked, pending, run, actions }),
    h('dl', { className: 'wb-props' },
      h(Prop, { name: '状态' }, h(StatusMenu, { item: state, disabled: locked, triggerClassName: 'wb-prop-status', onTransition: (option) => run('status', () => actions.transition(item, option)) }, h('span', null, stateLabel(state, resolutions)))),
      item.waiting.reason ? h(Prop, { name: '等待' }, item.waiting.reason) : null,
      h(Prop, { name: '执行' }, h(Avatar, { executor: item.executor, decorative: true }), executorLabel(executors, item.executor)),
      h(Prop, { name: '优先级' }, h(PriorityMenu, { priority: item.priority, readOnly: item.status === 'done', disabled: locked, onChange: (priority) => run('priority', () => actions.setPriority(item, priority)) })),
      h(Prop, { name: '计划日期', help: DATE_HELP.planned }, h(PlannedDate, { item, required: data.required.plannedDate, disabled: locked, onChange: (date) => run('planned', () => actions.setPlannedDate(item, date)) })),
      item.dueAt ? h(Prop, { name: '截止' }, timestampDay(item.dueAt)) : null,
      item.project === null ? null : h(Prop, { name: '项目目标日', help: DATE_HELP.itemTarget }, h(ProjectTarget, { project: item.project, required: data.required.projectTargetDate })),
      h(Prop, { name: '开始日期', help: DATE_HELP.started }, h(Moment, { at: item.startedAt, none: item.status === 'done' ? '无' : '未开始' })),
      item.status === 'done' ? h(Prop, { name: '完成日期', help: DATE_HELP.completed }, h('span', { className: 'wb-num' }, timestampDayClock(item.completedAt))) : null,
      item.type.id === 'task' ? null : h(Prop, { name: '类型' }, item.type.name),
      issue && item.severity !== null ? h(Prop, { name: '严重度' }, h(SeverityGlyph, { severity: item.severity }), SEVERITY_LABELS[item.severity]) : null,
      issue && lastOccurrence !== undefined ? h(Prop, { name: '复现' }, `发生 ${item.occurrences.length} 次`, h('span', { className: 'wb-faint' }, `最近 ${timestampDay(lastOccurrence.occurredAt)}`)) : null,
      item.type.fields.filter((field) => Object.hasOwn(item.fields, field.key)).map((field) => h(Prop, { key: field.key, name: field.label }, fieldText(field, item.fields[field.key]))),
      item.tags.length === 0 ? null : h(Prop, { name: '标签' }, h('span', { className: 'wb-tags' }, item.tags.map((tag) => h('span', { key: tag, className: 'wb-tag' }, tag))))),
    error === null ? null : h(InlineError, { message: error.message }),
    dependencies.length === 0 ? null : h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-deps-title' },
      h('h3', { id: 'wb-deps-title', className: 'wb-detail-section-title' }, '依赖'),
      h('ul', { className: 'wb-linked' }, dependencies.map((dependency) => h(LinkedRow, { key: dependency.id, item: dependency, showExecutor: true, onOpen: (event) => actions.openItem(dependency.id, dependency, event) })))),
    item.body.trim() === '' ? null : h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-body-title' },
      h('h3', { id: 'wb-body-title', className: 'wb-detail-section-title' }, '正文'),
      h('div', { className: 'wb-markdown' }, h(Markdown, { remarkPlugins: [remarkGfm], components: { a: ({ node, ...props }) => h('a', { ...props, target: '_blank', rel: 'noreferrer' }) } }, item.body))),
    item.doneWhen.trim() === '' ? null : h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-done-when-title' },
      h('h3', { id: 'wb-done-when-title', className: 'wb-detail-section-title' }, '完成标准'),
      h('p', { className: 'wb-detail-text' }, item.doneWhen)),
    issue && item.rootCause !== null ? h(RootCause, { text: item.rootCause }) : null,
    h(Verification, { item }),
    item.checklist.length === 0 ? null : h(Steps, { item, disabled: locked, onCheck: (step, done) => run('step', () => actions.checkStep(item, step, done)) }),
    item.type.base !== 'issue' || item.occurrences.length === 0 ? null : h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-occurrences-title' },
      h('h3', { id: 'wb-occurrences-title', className: 'wb-detail-section-title' }, `发生 ${item.occurrences.length} 次`),
      h('ul', { className: 'wb-occurrences' }, item.occurrences.map((occurrence) => h('li', { key: occurrence.id },
        h('span', { className: 'wb-num wb-faint' }, timestampDay(occurrence.occurredAt)), h('span', null, occurrence.note))))),
    h(Activity, { entries: data.activity }))
}

function ProjectBody({ data, missing, actions }) {
  const { project, items } = data
  const status = PROJECT_STATUS[project.status]
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)
  const locked = missing || pending !== null

  async function run(name, task) {
    setPending(name)
    setError(null)
    try {
      await task()
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(null)
    }
  }

  return h(React.Fragment, null,
    h('dl', { className: 'wb-props' },
      h(Prop, { name: '状态' }, h(StateMenu, {
        label: `状态：${status.label}`, icon: status.icon, options: projectTransitions(project), disabled: locked, triggerClassName: 'wb-prop-status',
        onTransition: (option) => run('status', () => actions.setProjectStatus(project, option.status)),
      }, h('span', null, status.label))),
      h(Prop, { name: '目标日', help: DATE_HELP.projectTarget }, h(TargetDate, { label: '目标日', project, required: data.required.projectTargetDate, disabled: locked, onChange: (date) => run('target', () => actions.setProjectTarget(project, date)) }))),
    error === null ? null : h(InlineError, { message: error.message }),
    project.outcome.trim() === '' && project.doneWhen.length === 0 ? null : h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-outcome-title' },
      h('h3', { id: 'wb-outcome-title', className: 'wb-detail-section-title' }, '成果'),
      project.outcome.trim() === '' ? null : h('p', { className: 'wb-detail-text' }, project.outcome),
      project.doneWhen.length === 0 ? null : h('ul', { className: 'wb-done-when' }, project.doneWhen.map((entry, index) => h('li', { key: index }, entry)))),
    h('section', { className: 'wb-detail-section', 'aria-labelledby': 'wb-project-items-title' },
      h('div', { className: 'wb-detail-section-head' },
        h('h3', { id: 'wb-project-items-title', className: 'wb-detail-section-title' }, '工作项'),
        h('span', { className: 'wb-grow' }, h(Meter, { done: project.progress.done, total: project.progress.total, label: '项目完成进度' })),
        h('span', { className: 'wb-num wb-secondary' }, `完成 ${project.progress.done}/${project.progress.total}`)),
      items.length === 0 ? null : h('ul', { className: 'wb-linked' }, items.map((item) => h(LinkedRow, { key: item.id, item, onOpen: (event) => actions.openItem(item.id, item, event) })))))
}

export function DetailPanel({ detail, actions, spaces, sheet, onRetry }) {
  const panelRef = useRef(null)
  const { target, data, preview, keyboard, missing, error } = detail
  const isItem = target.kind === 'item'
  const record = data === null ? null : isItem ? data.item : data.project
  const title = record?.title ?? preview?.title ?? ''

  // As a sheet the panel covers the page, so focus moves into it. A pointer
  // open moves it too: the clicked row would otherwise keep focus, and
  // Chromium rings it on the next key press, Escape included (KB-198). A
  // keyboard open leaves focus on the row. Following a link inside the panel
  // unmounts the link, so focus stays in the panel.
  useEffect(() => {
    const active = document.activeElement
    if (sheet || !keyboard || active === null || active === document.body) panelRef.current?.focus()
  }, [target, sheet])

  // Focused content can vanish or turn disabled in place: the review buttons
  // after a verdict, a checkbox during its request. Focus would fall to the
  // document and the next Escape would close the whole app, so the panel
  // takes it. Browsers blur a disabled element but not a removed one, so
  // both focusout and DOM removal are watched (KB-168).
  useEffect(() => {
    const panel = panelRef.current
    let holdsFocus = panel.contains(document.activeElement)
    const recover = () => queueMicrotask(() => {
      const active = document.activeElement
      if (holdsFocus && panel.isConnected && (active === null || active === document.body)) panel.focus()
    })
    const onFocusIn = () => { holdsFocus = true }
    const onFocusOut = (event) => {
      holdsFocus = event.relatedTarget === null || panel.contains(event.relatedTarget)
      if (event.relatedTarget === null) recover()
    }
    const observer = new MutationObserver(recover)
    observer.observe(panel, { childList: true, subtree: true })
    panel.addEventListener('focusin', onFocusIn)
    panel.addEventListener('focusout', onFocusOut)
    return () => {
      observer.disconnect()
      panel.removeEventListener('focusin', onFocusIn)
      panel.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  const spaceName = isItem ? undefined : spaces.find((space) => space.id === record?.spaceId)?.name
  const crumbs = isItem
    ? h(React.Fragment, null,
      h('span', { className: 'wb-key' }, record?.key ?? preview?.key ?? ''),
      record?.project ? h(React.Fragment, null,
        h('span', { className: 'wb-faint', 'aria-hidden': true }, '/'),
        h('button', { type: 'button', className: 'wb-link wb-crumb-link', onClick: (event) => actions.openProject(record.project.id, { title: record.project.title }, event) }, record.project.title)) : null)
    : h('span', { className: 'wb-faint' }, spaceName === undefined ? '项目' : `项目 / ${spaceName}`)

  return h('aside', { ref: panelRef, className: 'wb-detail', tabIndex: -1, 'data-sheet': sheet ? 'true' : 'false', 'aria-labelledby': 'wb-detail-title', 'aria-busy': data === null && error === null ? true : undefined },
    h('div', { className: 'wb-detail-head' },
      h('div', { className: 'wb-detail-crumbs' }, crumbs),
      h(IconButton, { label: '关闭详情', onClick: actions.closeDetail }, h(CloseIcon))),
    h('div', { className: 'wb-detail-scroll' },
      h('h2', { id: 'wb-detail-title', className: 'wb-detail-title' }, title),
      missing ? h('p', { className: 'wb-detail-notice', role: 'status' }, isItem ? '这一项已删除' : '这个项目已删除') : null,
      data === null
        ? error === null ? null : h(InlineError, { message: error.message, onRetry })
        : isItem
          ? h(ItemBody, { key: record.id, data, missing, actions })
          : h(ProjectBody, { key: record.id, data, missing, actions })))
}
