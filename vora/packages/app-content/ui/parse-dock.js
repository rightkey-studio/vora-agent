import * as React from 'react'
import { createPortal } from 'react-dom'
import { HugeiconsIcon } from '@hugeicons/react'
import { Download04Icon, StopIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { mediaOf } from '../parse-state.mjs'
import { PARSE_PLATFORMS, PlatformMark, Thumb, recordTitle, toast } from './parse-client.js'
import { Hint } from './tip.js'

// 素材's parse progress: a ball in the page's floating corner (the host's floatSlot, beside 对话) that a card's 下载
// flies into, a window of every parse record on hover, and a capsule naming a finished one. The page never switches
// to 解析 on its own; the person goes there from a record when they want the files.
const h = React.createElement
const { useEffect, useImperativeHandle, useRef, useState } = React
const icon = (value, size = 16) => h(HugeiconsIcon, { icon: value, size, strokeWidth: 1.5, 'aria-hidden': true })
const WORKING = new Set(['parsing', 'saving'])
export const STAGES = ['识别链接', '读取作品', '保存媒体']
// A submitted link that has no record yet is still being recognised; a record is reading the work, then saving files.
export const stageOf = state => state === 'parsing' ? 1 : state === 'saving' ? 2 : 0
const OPEN_DELAY = 120, CLOSE_DELAY = 180, NOTICE_MS = 5000
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
const clock = iso => { const date = new Date(iso); return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') }
function whenOf(iso) {
  const date = new Date(iso), today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(date); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today - day) / 86400000)
  return diff === 0 ? clock(iso) : diff === 1 ? '昨天' : (date.getMonth() + 1) + '月' + date.getDate() + '日'
}

// Three arcs, one per stage, so the ball reads like the rows' three-part bar. The current arc eases out to nine tenths
// and fills only when its stage is done: the service reports stages, not percentages.
const ARC = { size: 32, r: 14, gap: 14 }
function arcPath(index) {
  const c = ARC.size / 2, start = -90 + index * 120 + ARC.gap / 2, end = start + 120 - ARC.gap
  const point = deg => [c + ARC.r * Math.cos(deg * Math.PI / 180), c + ARC.r * Math.sin(deg * Math.PI / 180)].map(n => n.toFixed(3)).join(' ')
  return `M ${point(start)} A ${ARC.r} ${ARC.r} 0 0 1 ${point(end)}`
}
function Ring({ stage }) {
  return h('svg', { className: 'org-dock-ring', viewBox: `0 0 ${ARC.size} ${ARC.size}`, 'aria-hidden': true },
    [0, 1, 2].map(index => h(React.Fragment, { key: index },
      h('path', { className: 'org-dock-track', d: arcPath(index) }),
      h('path', { key: stage + ':' + index, className: 'org-dock-arc', d: arcPath(index), pathLength: 1, 'data-step': index < stage ? 'done' : index === stage ? 'current' : undefined }))))
}
function Bar({ stage }) {
  return h('span', { className: 'org-dock-bar', role: 'progressbar', 'aria-label': STAGES[stage], 'aria-valuemin': 0, 'aria-valuemax': 3, 'aria-valuenow': stage },
    [0, 1, 2].map(index => h('i', { key: index, 'data-step': index < stage ? 'done' : index === stage ? 'current' : undefined })))
}

function PendingRow({ item }) {
  return h('div', { className: 'org-dock-row', 'data-state': 'working' },
    h('span', { className: 'org-parse-thumb org-dock-thumb' }, item.cover ? h('img', { src: item.cover, alt: '', draggable: false, decoding: 'async', onLoad: event => { event.currentTarget.dataset.shown = '' } }) : null),
    h('span', { className: 'org-dock-text' }, h('span', { className: 'org-dock-title' }, item.title),
      h('span', { className: 'org-dock-sub' }, h(PlatformMark, { platform: item.platform, size: 12 }), STAGES[0])),
    h('span', { className: 'org-dock-end' }, h(Bar, { stage: 0 })))
}

function RecordRow({ store, record, onOpenRecord }) {
  const { cover } = mediaOf(record), working = WORKING.has(record.state), failed = record.state === 'failed'
  const act = command => () => void store.act(command, record.id).catch(error => toast(store, error.message))
  const sub = failed ? h('span', { className: 'org-dock-reason' }, record.problem?.message || '没能解析')
    : h(React.Fragment, null, h(PlatformMark, { platform: record.platform, size: 12 }),
      working ? STAGES[stageOf(record.state)] : h(React.Fragment, null, PARSE_PLATFORMS[record.platform], record.content?.author ? h('span', null, record.content.author) : null))
  // A failure that needs the person (a TikTok sign-in) is handled where 解析 explains it; others are one more try.
  const end = working
    ? h(React.Fragment, null, h(Bar, { stage: stageOf(record.state) }), h(Hint, { label: '停止' }, h('button', { type: 'button', className: 'org-dock-stop', 'aria-label': '停止解析', onClick: act('stop') }, icon(StopIcon, 14))))
    : h(React.Fragment, null, h('time', { dateTime: record.createdAt }, whenOf(record.createdAt)),
      failed && record.problem?.code !== 'tiktok-login' ? h('button', { type: 'button', className: 'org-dock-act', 'data-tone': 'error', onClick: act('reread') }, '重试')
        : h('button', { type: 'button', className: 'org-dock-act', onClick: () => onOpenRecord(record.id) }, failed ? '去处理' : '去下载'))
  return h('div', { className: 'org-dock-row', 'data-state': working ? 'working' : record.state },
    h(Thumb, { record, media: cover, className: 'org-dock-thumb' }),
    h('span', { className: 'org-dock-text' }, h('span', { className: 'org-dock-title' }, recordTitle(record)), h('span', { className: 'org-dock-sub' }, sub)),
    h('span', { className: 'org-dock-end' }, end))
}

// One highlight slides between the rows (U-044) and stays off the rows' own buttons' hover.
function useSlider(list, open) {
  useEffect(() => {
    const node = list.current
    if (!node) return
    const slider = node.querySelector('.org-dock-hl')
    const move = event => {
      const row = event.target.closest?.('.org-dock-row')
      if (!row || !node.contains(row)) { slider.style.opacity = '0'; return }
      const first = slider.style.opacity !== '1'
      if (first) slider.style.transition = 'opacity 120ms'
      slider.style.transform = `translateY(${row.offsetTop}px)`; slider.style.height = row.offsetHeight + 'px'; slider.style.opacity = '1'
      if (first) requestAnimationFrame(() => { slider.style.transition = '' })
    }
    const leave = () => { slider.style.opacity = '0' }
    node.addEventListener('pointerover', move); node.addEventListener('pointerleave', leave)
    return () => { node.removeEventListener('pointerover', move); node.removeEventListener('pointerleave', leave) }
  }, [open])
}

// Finished since the page last looked: what the capsule names and the ball's dot marks. Records already finished when
// the page first reads them are history, not news.
function useFinished(store, onFinish) {
  const seen = useRef(null)
  useEffect(() => {
    if (!store.loaded) return
    const states = new Map(store.visible.map(record => [record.id, record.state]))
    const before = seen.current
    seen.current = states
    if (!before) return
    const finished = store.visible.filter(record => WORKING.has(before.get(record.id)) && !WORKING.has(record.state))
    if (finished.length) onFinish(finished)
  })
}

export const ParseDock = React.forwardRef(function ParseDock({ store, slot, pending, onOpenRecord, onOpenAll }, ref) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState(null)
  const [unseen, setUnseen] = useState(null)
  const [landing, setLanding] = useState(0)
  const ball = useRef(null), list = useRef(null), timer = useRef(null), noticeTimer = useRef(null), noticeHeld = useRef(false)
  const records = store.visible
  const working = records.filter(record => WORKING.has(record.state))
  const rest = records.filter(record => !WORKING.has(record.state))
  const active = pending.length + working.length
  const lead = pending.length ? 0 : working.length ? stageOf(working[working.length - 1].state) : null

  useFinished(store, finished => {
    const done = finished.filter(record => record.state !== 'failed')
    setUnseen(finished.some(record => record.state === 'failed') ? 'failed' : 'done')
    if (!done.length || open) return
    setNotice({ record: done[0], more: done.length - 1 })
    clearTimeout(noticeTimer.current)
    if (!noticeHeld.current) noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS)
  })
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(noticeTimer.current) }, [])
  useSlider(list, open)

  // A card's 下载 sends a dot along an arc from the button into the ball, so the click visibly lands somewhere.
  useImperativeHandle(ref, () => ({
    receive(from) {
      const target = ball.current?.getBoundingClientRect()
      if (!target || !from || reducedMotion()) { setLanding(value => value + 1); return }
      const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2, x1 = target.left + target.width / 2, y1 = target.top + target.height / 2
      const dot = document.createElement('span')
      dot.className = 'org-dock-fly'
      dot.style.offsetPath = `path("M ${x0} ${y0} Q ${(x0 + x1) / 2} ${Math.min(y0, y1) - 120} ${x1} ${y1}")`
      ;(ball.current.closest('.dshp-content') || document.body).appendChild(dot)
      dot.addEventListener('animationend', () => { dot.remove(); setLanding(value => value + 1) }, { once: true })
    },
  }), [])

  const show = () => { clearTimeout(timer.current); if (!open) timer.current = setTimeout(() => { setOpen(true); setUnseen(null); setNotice(null) }, OPEN_DELAY) }
  const hide = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY) }
  useEffect(() => {
    if (!open) return
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])
  const go = id => { setOpen(false); setNotice(null); setUnseen(null); onOpenRecord(id) }

  if (!slot || (!records.length && !pending.length)) return null
  const center = active > 1 ? h('span', { className: 'org-dock-count' }, active)
    : notice && !active ? icon(Tick02Icon, 16) : icon(Download04Icon, 16)
  const capsule = notice ? h('div', { className: 'org-dock-float org-dock-notice', role: 'status', key: notice.record.id,
    onPointerEnter: () => { noticeHeld.current = true; clearTimeout(noticeTimer.current) },
    onPointerLeave: () => { noticeHeld.current = false; noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS) } },
  h(Thumb, { record: notice.record, media: mediaOf(notice.record).cover, className: 'org-dock-notice-thumb' }),
  h('span', { className: 'org-dock-notice-text' }, '已解析 ', h('b', null, recordTitle(notice.record)), notice.more ? ' 等 ' + (notice.more + 1) + ' 条' : null),
  h('button', { type: 'button', className: 'org-dock-go', onClick: () => go(notice.record.id) }, '去下载')) : null
  // Hover intent lives on the ball and the window, not the capsule: reaching for 去下载 must not open the window over it.
  const panel = h('section', { className: 'org-dock-window', 'aria-label': '解析记录', 'data-open': open || undefined, inert: open ? undefined : '', onPointerEnter: show, onPointerLeave: hide },
    h('div', { className: 'org-dock-head' }, h('b', null, '解析记录'), h('button', { type: 'button', className: 'org-dock-all', onClick: () => { setOpen(false); onOpenAll() } }, '打开解析')),
    h('div', { className: 'org-dock-rows', ref: list }, h('span', { className: 'org-dock-hl', 'aria-hidden': true }),
      active ? h('div', { className: 'org-dock-group' }, '进行中 ' + active) : null,
      pending.map(item => h(PendingRow, { key: 'pending:' + item.key, item })),
      working.map(record => h(RecordRow, { key: record.id, store, record, onOpenRecord: go })),
      rest.length ? h('div', { className: 'org-dock-group' }, '最近') : null,
      rest.map(record => h(RecordRow, { key: record.id, store, record, onOpenRecord: go }))))
  return createPortal(h('div', { className: 'dshp-content org-dock' },
    capsule,
    h('button', { ref: ball, type: 'button', className: 'org-dock-float org-dock-ball', key: 'ball:' + landing, 'data-landed': landing ? true : undefined,
      'aria-label': active ? '解析进度，' + active + ' 条进行中' : '解析记录', 'aria-expanded': open, onPointerEnter: show, onPointerLeave: hide, onClick: () => { clearTimeout(timer.current); setOpen(value => !value); setUnseen(null); setNotice(null) } },
    lead !== null ? h(Ring, { stage: lead }) : null, center,
    unseen ? h('span', { className: 'org-dock-dot', 'data-tone': unseen, 'aria-hidden': true }) : null),
    panel), slot)
})
