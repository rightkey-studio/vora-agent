import * as React from 'react'
import { Button, IconButton, InlineError, Meter, useResolutions } from './controls.js'
import { percent, shortDate } from './format.js'
import { ChevronLeftIcon, ChevronNextIcon, CloseIcon, StateGlyph } from './icons.js'
import { ItemLine } from './rows.js'
import { rowMeta, stateIcon, stateLabel } from './status.js'

const h = React.createElement
const { useEffect, useRef, useState } = React
const CARRY_ACTIONS = [['keep', '继续带入'], ['someday', '将来'], ['drop', '不做']]
const DECISION_LABELS = { keep: '继续带入', someday: '放进将来', drop: '不做', remove: '移出本期' }

function carryText(item, threshold) {
  return { text: `第 ${item.carryCount} 次带入`, tone: item.carryCount >= threshold ? 'warn' : undefined }
}

function Summary({ title, stats }) {
  const most = Math.max(1, ...stats.bySpace.map((space) => space.achieved))
  return h('section', { className: 'wb-panel wb-review-summary', 'aria-label': title },
    h('div', { className: 'wb-review-stats' },
      h('h3', { className: 'wb-panel-title' }, title),
      h('p', { className: 'wb-review-sentence' },
        '计划 ', h('b', { className: 'wb-num' }, stats.planned), ' 项，完成 ', h('b', { className: 'wb-num' }, stats.achieved), ' 项，决定不做 ', h('b', { className: 'wb-num' }, stats.resolutions.wont_do ?? 0), ' 项',
        '；期间新增 ', h('b', { className: 'wb-num' }, stats.createdDuring), ' 项',
        (stats.resolutions.fixed ?? 0) === 0 ? null : h(React.Fragment, null, '，缺陷关闭 ', h('b', { className: 'wb-num' }, stats.resolutions.fixed), ' 个'),
        '。'),
      h('div', { className: 'wb-review-rate' },
        h('span', { className: 'wb-grow' }, h(Meter, { done: stats.achieved, total: stats.planned, label: '完成率' })),
        h('span', { className: 'wb-num wb-secondary' }, `完成率 ${percent(stats.achieved, stats.planned)}%`))),
    stats.bySpace.length === 0 ? null : h('dl', { className: 'wb-review-spaces', 'aria-label': '各空间完成数' },
      h('span', { className: 'wb-faint', 'aria-hidden': true }, '各空间完成数'),
      stats.bySpace.map((space) => h('div', { key: space.spaceId ?? 'none', className: 'wb-review-space' },
        h('dt', null, space.name),
        h('dd', null, h(Meter, { done: space.achieved, total: most, label: `${space.name} 完成 ${space.achieved} 项` }), h('span', { className: 'wb-num wb-secondary' }, space.achieved))))))
}

function ItemRows({ items, meta, actions, selectedId, trailing }) {
  const resolutions = useResolutions()
  return h('ul', { className: 'wb-rows' }, items.map((item) => h('li', { key: item.id, className: 'wb-row' },
    h('button', { type: 'button', className: 'wb-row-main', 'aria-current': item.id === selectedId || undefined, onClick: (event) => actions.openItem(item.id, item, event) },
      h(StateGlyph, { state: stateIcon(item, resolutions), label: `状态：${stateLabel(item, resolutions)}` }),
      h(ItemLine, { item, meta: meta(item, resolutions) })),
    trailing?.(item))))
}

function Group({ title, count, children }) {
  return h('div', { className: 'wb-group' },
    h('h4', { className: 'wb-group-head wb-group-static' }, h('span', { className: 'wb-group-label' }, title), count === undefined ? null : h('span', { className: 'wb-num wb-faint' }, count)),
    children)
}

function ReadOnlyCycle({ data, actions, selectedId }) {
  const { cycle, items, stats, carryAlertThreshold } = data
  const meta = (item, resolutions) => (item.carryCount > 0 && item.status !== 'done' ? carryText(item, carryAlertThreshold) : rowMeta(item, resolutions))
  const open = items.filter((item) => item.status !== 'done')
  const closed = items.filter((item) => item.status === 'done')
  return h(React.Fragment, null,
    h(Summary, { title: '本期', stats }),
    items.length === 0 ? null : h('section', { className: 'wb-panel wb-list-panel', 'aria-label': `第 ${cycle.number} 期工作项` },
      open.length === 0 ? null : h(Group, { title: '未完成', count: open.length }, h(ItemRows, { items: open, meta, actions, selectedId })),
      closed.length === 0 ? null : h(Group, { title: '已完成', count: closed.length }, h(ItemRows, { items: closed, meta: rowMeta, actions, selectedId }))))
}

const STALE_META = { text: '决定后已在别处修改，请重新决定', tone: 'warn' }

function draftState(draft) {
  return Object.fromEntries((draft?.decisions ?? []).map((entry) => [entry.itemId, { action: entry.action, version: entry.expectedVersion }]))
}

// Keeps the unsubmitted review on the Host so a reload or restart brings it
// back. Every edit is sent at once: a save left waiting for a pause dies with
// a reload. Saves run one at a time with the latest state; a page that lost
// the race to another one takes over the newer draft instead of overwriting it.
function useDraftSaver({ cycle, draft, save, adopt }) {
  const revision = useRef(draft?.revision ?? 0)
  const latest = useRef(null)
  const running = useRef(false)
  const closed = useRef(false)
  const [state, setState] = useState(null)

  async function send() {
    if (running.current || latest.current === null || closed.current) return
    const snapshot = latest.current
    latest.current = null
    running.current = true
    let failed = false
    try {
      const value = await save(cycle, revision.current, snapshot.goal, snapshot.decisions)
      revision.current = value.draft.revision
      setState(null)
    } catch (failure) {
      if (closed.current) return
      if (failure.code === 'conflict' && failure.details?.actualRevision !== undefined) {
        latest.current = null
        revision.current = failure.details.actualRevision
        adopt(failure.details.draft)
        setState('replaced')
      } else if (failure.code !== 'conflict') {
        // Kept for the next edit or blur, so nothing typed is dropped.
        failed = true
        latest.current ??= snapshot
        setState(failure)
      }
    } finally {
      running.current = false
    }
    if (!failed) send()
  }

  function schedule(goal, decisions) {
    latest.current = { goal, decisions: Object.entries(decisions).map(([itemId, entry]) => ({ itemId, expectedVersion: entry.version, action: entry.action })) }
    send()
  }

  // Retries a failed save when the person leaves the field or the page.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') send() }
    window.addEventListener('pagehide', send)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', send)
      document.removeEventListener('visibilitychange', onHide)
      send()
    }
  }, [])

  return {
    state,
    schedule,
    retry: send,
    // The confirmation replaces the draft; nothing may be saved after it.
    close: () => { closed.current = true },
    reopen: () => { closed.current = false },
  }
}

// Confirming cycle N: the frozen review of N-1, the carried items to decide,
// stalled projects, and the plan. Decisions and the goal are a draft until the
// one submit. Each decision keeps the version it was made on, restored drafts
// included: once the item changes elsewhere the decision is stale, shown as
// undecided, and submitting it fails the whole confirmation instead of
// applying it to content the person never saw.
function Confirmation({ data, actions, selectedId }) {
  const { cycle, previous, items, stalledProjects, carryAlertThreshold, draft } = data
  const [decisions, setDecisions] = useState(() => draftState(draft))
  const [goal, setGoal] = useState(draft?.goal ?? cycle.goal ?? '')
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)
  const saver = useDraftSaver({
    cycle,
    draft,
    save: actions.saveCycleDraft,
    adopt: (newer) => {
      setDecisions(draftState(newer))
      setGoal(newer?.goal ?? cycle.goal ?? '')
    },
  })
  const open = items.filter((item) => item.status !== 'done')
  const carried = open.filter((item) => item.carryCount > 0)
  const stale = (item) => decisions[item.id] !== undefined && decisions[item.id].version !== item.version
  const settled = (item) => (stale(item) ? undefined : decisions[item.id]?.action)
  const plan = open.filter((item) => settled(item) === undefined || settled(item) === 'keep')
  const staleKeys = open.filter(stale).map((item) => item.key)

  const changeDecisions = (next) => {
    setDecisions(next)
    saver.schedule(goal, next)
  }
  const decide = (item, action) => changeDecisions({ ...decisions, [item.id]: { action, version: item.version } })
  const undo = (item) => changeDecisions(Object.fromEntries(Object.entries(decisions).filter(([itemId]) => itemId !== item.id)))
  const changeGoal = (value) => {
    setGoal(value)
    saver.schedule(value, decisions)
  }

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

  const confirm = () => run('confirm', async () => {
    saver.close()
    try {
      await actions.confirmCycle(cycle, goal.trim() === '' ? null : goal.trim(),
        // An item closed elsewhere meanwhile needs no decision any more.
        open.filter((item) => decisions[item.id] !== undefined).map((item) => ({ itemId: item.id, expectedVersion: decisions[item.id].version, action: decisions[item.id].action })))
    } catch (failure) {
      saver.reopen()
      throw failure
    }
  })

  return h(React.Fragment, null,
    previous?.snapshot ? h(Summary, { title: `第 ${previous.number} 期`, stats: previous.snapshot }) : null,
    carried.length + stalledProjects.length === 0 ? null : h('section', { className: 'wb-panel wb-list-panel', 'aria-labelledby': 'wb-decide-title' },
      h('div', { className: 'wb-list-head' }, h('h3', { id: 'wb-decide-title', className: 'wb-panel-title' }, '需要你决定'), h('span', { className: 'wb-num wb-faint' }, carried.length + stalledProjects.length)),
      carried.length === 0 ? null : h(Group, { title: '未完成，默认带入本期' },
        h(ItemRows, {
          items: carried, actions, selectedId,
          meta: (item) => (stale(item) ? STALE_META : carryText(item, carryAlertThreshold)),
          trailing: (item) => h('span', { className: 'wb-review-choices' },
            settled(item) === undefined
              ? CARRY_ACTIONS.map(([action, label]) => h(Button, { key: action, variant: action === 'keep' ? 'secondary' : 'quiet', size: 'sm', disabled: pending !== null, onClick: () => decide(item, action) }, label))
              : h(React.Fragment, null,
                h('span', { className: 'wb-review-decided' }, DECISION_LABELS[settled(item)]),
                h(Button, { variant: 'quiet', size: 'sm', disabled: pending !== null, onClick: () => undo(item), 'aria-label': `撤销 ${item.key} 的决定` }, '撤销'))),
        })),
      stalledProjects.length === 0 ? null : h(Group, { title: '没有下一步的项目' },
        h('ul', { className: 'wb-rows' }, stalledProjects.map((project) => h('li', { key: project.id, className: 'wb-row wb-review-project' },
          h('button', { type: 'button', className: 'wb-row-main', onClick: (event) => actions.openProject(project.id, project, event) },
            h('span', { className: 'wb-review-project-text' },
              h('span', { className: 'wb-row-title-text' }, project.title),
              h('span', { className: 'wb-faint' }, `${project.spaceName}，${project.openCount === 0 ? '没有未结束的工作项' : `${project.openCount} 项都没开始`}`))),
          h('span', { className: 'wb-review-choices' },
            h(Button, { variant: 'quiet', size: 'sm', busy: pending === project.id, disabled: pending !== null, onClick: () => run(project.id, () => actions.setProjectStatus(project, 'paused')) }, '暂停项目'))))))),
    h('section', { className: 'wb-panel wb-list-panel', 'aria-labelledby': 'wb-plan-title' },
      h('div', { className: 'wb-list-head' },
        h('h3', { id: 'wb-plan-title', className: 'wb-panel-title' }, `第 ${cycle.number} 期计划`),
        h('span', { className: 'wb-num wb-faint' }, `${plan.length} 项`)),
      h('div', { className: 'wb-review-goal-field' },
        h('label', { htmlFor: 'wb-cycle-goal', className: 'wb-field-label' }, '本期目标'),
        h('input', { id: 'wb-cycle-goal', className: 'wb-input wb-grow', type: 'text', value: goal, maxLength: 2_000, placeholder: '一句话，可不填', onChange: (event) => changeGoal(event.target.value), onBlur: saver.retry })),
      plan.length === 0 ? h('p', { className: 'wb-empty-line' }, '本期还没有工作项') : h(ItemRows, {
        items: plan, actions, selectedId, meta: (item, resolutions) => (stale(item) ? STALE_META : rowMeta(item, resolutions)),
        trailing: (item) => h('span', { className: 'wb-review-choices' },
          stale(item) ? h(Button, { variant: 'quiet', size: 'sm', disabled: pending !== null, onClick: () => undo(item), 'aria-label': `${item.key} 留在第 ${cycle.number} 期` }, '保留') : null,
          h(IconButton, { label: `从第 ${cycle.number} 期移除 ${item.key}`, size: 'sm', disabled: pending !== null, onClick: () => decide(item, 'remove') }, h(CloseIcon))),
      }),
      h('div', { className: 'wb-review-confirm' },
        error === null ? null : h(InlineError, { message: error.message }),
        staleKeys.length === 0 ? null : h('p', { className: 'wb-field-note' }, `${staleKeys.join('、')} 在你决定后被修改，重新决定后再确认`),
        saver.state === null ? null : h('p', { className: 'wb-field-note', role: 'status' }, saver.state === 'replaced' ? '草稿已在另一处更新，已载入最新的草稿' : `草稿未保存：${saver.state.message}`),
        h('span', { className: 'wb-spacer' }),
        h(Button, { variant: 'primary', busy: pending === 'confirm', disabled: pending !== null, onClick: confirm }, `确认第 ${cycle.number} 期计划`))))
}

export function ReviewPage({ data, actions, selectedId, onCycle }) {
  if (data === null) return h('div', { className: 'wb-scroll' }, h('div', { className: 'wb-review', 'aria-busy': true }))
  const { cycle, previous, current, awaitingConfirmation } = data
  return h('div', { className: 'wb-scroll' },
    h('div', { className: 'wb-review' },
      h('div', { className: 'wb-review-head' },
        h('h2', { className: 'wb-page-title' }, awaitingConfirmation ? `确认第 ${cycle.number} 期` : `第 ${cycle.number} 期`),
        h('span', { className: 'wb-num wb-secondary' }, `${shortDate(cycle.startDate)} 至 ${shortDate(cycle.endDate)}`),
        cycle.goal ? h('span', { className: 'wb-secondary wb-review-goal' }, `目标：${cycle.goal}`) : null,
        h('span', { className: 'wb-spacer' }),
        h(IconButton, { label: '上一期', disabled: previous === null, onClick: () => onCycle(cycle.number - 1) }, h(ChevronLeftIcon)),
        h(IconButton, { label: '下一期', disabled: current, onClick: () => onCycle(cycle.number + 1) }, h(ChevronNextIcon))),
      awaitingConfirmation
        ? h(Confirmation, { key: `${cycle.id}:${cycle.version}`, data, actions, selectedId })
        : h(ReadOnlyCycle, { data, actions, selectedId })))
}
