import * as React from 'react'
import { Button, IconButton, InlineError, Meter, StatusMenu, useResolutions } from './controls.js'
import { clock, dayHeading, daysBetween } from './format.js'
import { CloseIcon } from './icons.js'
import { ItemLine } from './rows.js'
import { isAchieved, rowMeta, STATE_ORDER, visualState } from './status.js'

const h = React.createElement
const { useEffect, useId, useState } = React
const DAY = 86_400_000
const ADVICE_TAGS = { focus: '优先', unblock: '解锁', close: '收尾', rethink: '重新决定', pick: '排进今天' }

function byState(items) {
  return items.toSorted((left, right) => STATE_ORDER.indexOf(visualState(left)) - STATE_ORDER.indexOf(visualState(right)))
}

function todayItems(day) {
  const seen = new Set()
  return byState([...day.overdue, ...day.planned].filter((item) => !seen.has(item.id) && seen.add(item.id)))
}

// The motto appears only once generated; loading, an unavailable model and
// failures all leave the line out, never a placeholder.
function Motto({ call, date }) {
  const [text, setText] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    call('motto/get', {}, controller.signal)
      .then((motto) => setText(motto.status === 'ready' ? motto.text : null))
      .catch(() => setText(null))
    return () => controller.abort()
  }, [date])
  if (text === null) return null
  return h('p', { className: 'wb-motto' }, h('span', { className: 'wb-motto-dash', 'aria-hidden': true }), text)
}

function CycleLine({ day, cycle, onOpen }) {
  const resolutions = useResolutions()
  const planned = cycle.items.length
  const done = cycle.items.filter((item) => isAchieved(item, resolutions)).length
  const left = daysBetween(day.date, day.cycle.endDate)
  const remaining = left > 0 ? `剩 ${left} 天` : '最后一天'
  return h('button', { type: 'button', className: 'wb-cycle-line', onClick: onOpen, 'aria-label': `第 ${day.cycle.number} 期，完成 ${done}/${planned}，${remaining}，查看回顾` },
    h('span', null, `第 ${day.cycle.number} 期`),
    h('span', { className: 'wb-cycle-meter', 'aria-hidden': true }, h(Meter, { done, total: planned, label: '本期完成进度', segments: 24 })),
    h('span', { className: 'wb-num' }, `完成 ${done}/${planned}`),
    h('span', { className: 'wb-num' }, remaining))
}

// Advice is generated only on request; an existing one for today is reused.
function useAdvice(call) {
  const [state, setState] = useState({ open: false, advice: null, error: null })
  const [busy, setBusy] = useState(null)
  const regionId = useId()

  async function load(regenerate) {
    setBusy(regenerate ? 'regenerate' : 'open')
    try {
      const existing = regenerate ? null : await call('advice/get', {})
      const advice = existing?.status === 'ready' ? existing : await call('advice/generate', {})
      setState({ open: true, advice, error: null })
    } catch (error) {
      setState((previous) => ({ ...previous, open: true, error }))
    } finally {
      setBusy(null)
    }
  }

  return {
    ...state, busy, regionId,
    toggle: () => (state.open ? setState((previous) => ({ ...previous, open: false })) : load(false)),
    close: () => setState((previous) => ({ ...previous, open: false })),
    retry: () => load(state.advice !== null),
    regenerate: () => load(true),
  }
}

function AdvicePanel({ advice: model, actions }) {
  const { advice, error, busy } = model
  return h('section', { id: model.regionId, className: 'wb-panel wb-advice', 'aria-label': '今日建议', 'aria-busy': busy !== null || undefined },
    h('div', { className: 'wb-advice-head' },
      h('h3', { className: 'wb-panel-title' }, '今日建议'),
      advice?.generatedAt ? h('span', { className: 'wb-faint wb-num' }, `${clock(advice.generatedAt)} 生成`) : null,
      h('span', { className: 'wb-spacer' }),
      advice === null ? null : h(Button, { variant: 'quiet', size: 'sm', busy: busy === 'regenerate', onClick: model.regenerate }, '重新生成'),
      h(IconButton, { label: '收起今日建议', size: 'sm', onClick: model.close }, h(CloseIcon))),
    error === null ? null : h(InlineError, { message: error.message, onRetry: model.retry, busy: busy !== null }),
    advice === null ? null : advice.suggestions.length === 0
      ? h('p', { className: 'wb-advice-empty' }, '今天没有特别的建议')
      : h('ol', { className: 'wb-advice-list' }, advice.suggestions.map((suggestion, index) => h('li', { key: index, className: 'wb-advice-row' },
        h('span', { className: 'wb-tag' }, ADVICE_TAGS[suggestion.category]),
        h('span', { className: 'wb-advice-text' }, suggestion.content,
          suggestion.relatedKeys.map((key) => h('button', { key, type: 'button', className: 'wb-link wb-key-link', onClick: (event) => actions.openItem(key, { key }, event) }, key)))))))
}

function TodayRow({ item, today, meta, actions, selected }) {
  const resolutions = useResolutions()
  return h('li', { className: 'wb-row', 'aria-current': selected || undefined },
    h(StatusMenu, { item, triggerClassName: 'wb-row-status', onTransition: (option) => actions.rowTransition(item, option) }),
    h('button', { type: 'button', className: 'wb-row-main', onClick: (event) => actions.openItem(item.id, item, event) },
      h(ItemLine, { item, meta: meta === undefined ? rowMeta(item, resolutions, today) : meta })))
}

export function TodayPage({ call, actions, selectedId, data }) {
  const [focus, setFocus] = useState('today')
  const advice = useAdvice(call)
  if (data === null) return h('div', { className: 'wb-scroll' }, h('div', { className: 'wb-today', 'aria-busy': true }))
  const { day, cycle } = data
  const sets = {
    today: { label: '今天', items: todayItems(day) },
    review: { label: '等你验收', items: day.awaitingReview },
    stale: { label: `停滞超过 ${day.staleDays} 天`, items: day.stale },
  }
  // A chip whose set emptied out disappears, so the list falls back to today.
  const shown = sets[focus].items.length > 0 ? focus : 'today'
  const list = sets[shown]
  const closed = list.items.filter((item) => item.status === 'done').length
  const now = Date.now()

  return h('div', { className: 'wb-scroll' },
    h('div', { className: 'wb-today' },
      h('section', { className: 'wb-day', 'aria-labelledby': 'wb-day-title' },
        h('div', { className: 'wb-day-head' },
          h('div', { className: 'wb-day-text' },
            h('h2', { id: 'wb-day-title', className: 'wb-day-title' }, dayHeading(day.date)),
            h(Motto, { call, date: day.date }),
            h(CycleLine, { day, cycle, onOpen: () => actions.showReview(null) })),
          h(Button, { variant: 'primary', size: 'lg', busy: advice.busy === 'open', 'aria-expanded': advice.open, 'aria-controls': advice.open ? advice.regionId : undefined, onClick: advice.toggle }, '今日建议')),
        advice.open ? h(AdvicePanel, { advice, actions }) : null),
      sets.review.items.length + sets.stale.items.length === 0 && !cycle.awaitingConfirmation ? null : h('nav', { className: 'wb-chips', 'aria-label': '需要你处理' },
        cycle.awaitingConfirmation ? h('button', { type: 'button', className: 'wb-chip', onClick: () => actions.showReview(null) }, `第 ${day.cycle.number} 期待确认`) : null,
        ['review', 'stale'].filter((key) => sets[key].items.length > 0).map((key) => h('button', {
          key, type: 'button', className: 'wb-chip', 'aria-pressed': shown === key,
          onClick: () => setFocus(shown === key ? 'today' : key),
        }, sets[key].label, h('b', { className: 'wb-num' }, sets[key].items.length)))),
      h('section', { className: 'wb-panel wb-list-panel', 'aria-labelledby': 'wb-today-list' },
        h('div', { className: 'wb-list-head' },
          h('h3', { id: 'wb-today-list', className: 'wb-panel-title' }, list.label),
          shown === 'today'
            ? h(React.Fragment, null,
              h('span', { className: 'wb-list-meter' }, h(Meter, { done: closed, total: list.items.length, label: '今天完成进度' })),
              h('span', { className: 'wb-num wb-secondary' }, `${closed} / ${list.items.length}`))
            : h('span', { className: 'wb-num wb-faint' }, list.items.length)),
        list.items.length === 0
          ? h('p', { className: 'wb-empty-line' }, '今天没有安排')
          : h('ul', { className: 'wb-rows' }, list.items.map((item) => h(TodayRow, {
            key: item.id, item, today: day.date, actions, selected: item.id === selectedId,
            meta: shown === 'stale' ? { text: `停滞 ${Math.floor((now - item.lastTouchedAt) / DAY)} 天`, tone: 'warn' } : undefined,
          }))))))
}
