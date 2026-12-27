/** The corner of 素材: one capsule that says how the downloads go, then what arrived. Its window opens on hover. */
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, Download04Icon, FolderOpenIcon } from '@hugeicons/core-free-icons'
import { still } from '../../ui/motion.mjs'
import { isKept, isWorking, progressOf } from '../parse-state.mjs'
import { IconButton, Line, PlatformMark, REVEAL, Thumb, recordTitle, useSlider } from './downloads.jsx'

const OPEN_DELAY = 120, CLOSE_DELAY = 180, NEWS_MS = 5000, ROWS = 6
const icon = (value, size = 16) => <HugeiconsIcon icon={value} size={size} strokeWidth={1.5} aria-hidden />

function Ring({ value }) {
  const length = 2 * Math.PI * 7
  return <svg className="org-dock-ring" width="18" height="18" viewBox="0 0 18 18" aria-hidden><circle cx="9" cy="9" r="7" /><circle cx="9" cy="9" r="7" style={{ strokeDasharray: length, strokeDashoffset: length * (1 - value) }} /></svg>
}

function Mini({ record, act, onOpen, onAll }) {
  const busy = isWorking(record), name = recordTitle(record), problem = record.gone ? '文件已被移走' : record.problem?.message
  return <div className="org-dock-row">
    <button type="button" className="org-dl-hit" aria-label={(record.content ? '预览 ' : '在下载里查看 ') + name} onClick={event => record.content ? onOpen(record, event) : onAll()} />
    <Thumb record={record} className="org-dock-thumb" />
    <span className="org-dock-text"><span className="org-dock-title">{name}</span>{busy ? <Line record={record} />
      : <span className="org-dock-sub"><PlatformMark platform={record.platform} size={12} />{problem ? <span data-tone={record.state === 'failed' ? 'error' : undefined}>{problem}</span> : <span>{record.state === 'stopped' ? '已停止' : record.content?.author}</span>}</span>}</span>
    <span className="org-dock-end">{busy ? <><span className="org-dl-says">{progressOf(record).text}</span><IconButton label="停止" onClick={() => act.stop([record.id])}>{icon(Cancel01Icon, 14)}</IconButton></>
      : isKept(record) && !problem ? <IconButton label={REVEAL} onClick={() => act.show(record.id)}>{icon(FolderOpenIcon)}</IconButton>
        : <button type="button" className="org-dock-act" onClick={() => record.problem?.code === 'tiktok-login' ? act.login() : act.again(record.id)}>{record.problem?.code === 'tiktok-login' ? '登录' : record.problem && !record.gone ? '重试' : '重新下载'}</button>}</span></div>
}

/**
 * @param {object} props `slot` is the window's floating corner beside 对话; `sending` counts presses that have no record yet.
 * @param {object} ref `receive(rect)` sends a dot from what was pressed to where it can be followed.
 */
export const Dock = forwardRef(function Dock({ store, act, slot, sending, onOpen, onAll }, ref) {
  const [open, setOpen] = useState(false), [held, setHeld] = useState(false), pill = useRef(null), list = useRef(null), timer = useRef(null)
  const records = store.visible, busy = records.filter(isWorking), rest = records.filter(record => !isWorking(record)).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  const batch = records.filter(record => store.batch.has(record.id)), count = busy.length + sending
  const value = batch.length ? batch.reduce((sum, record) => sum + (isWorking(record) ? progressOf(record).part : 1), 0) / (batch.length + sending) : 0
  const bad = records.filter(record => store.missed.has(record.id)).length
  const news = !count && store.news && store.record(store.news.id)
  useSlider(list, '.org-dock-row')
  const settle = () => { store.news = null; store.missed.clear(); store.notify() }
  const turn = (next, ms = 0) => { clearTimeout(timer.current); timer.current = setTimeout(() => { setOpen(next); if (next) settle() }, ms) }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!news || held) return
    const wait = setTimeout(() => { store.news = null; store.notify() }, NEWS_MS)
    return () => clearTimeout(wait)
  }, [news?.id, held])
  useEffect(() => {
    if (!open) return
    const key = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false) } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [open])
  useImperativeHandle(ref, () => ({ receive(from) {
    // The corner has nothing to fly to until it has drawn the press.
    requestAnimationFrame(() => {
      const target = pill.current?.getBoundingClientRect()
      if (!target || !from?.width || still()) return
      const x = from.left + from.width / 2, y = from.top + from.height / 2, dot = document.createElement('span')
      dot.className = 'org-dock-fly'
      dot.style.offsetPath = `path("M ${x} ${y} Q ${(x + target.left) / 2} ${Math.min(y, target.top) - 120} ${target.left + 20} ${target.top + target.height / 2}")`
      pill.current.closest('.dshp-content').append(dot)
      dot.addEventListener('animationend', () => dot.remove(), { once: true })
    })
  } }), [])
  if (!slot || (!records.length && !sending)) return null
  const mode = count ? 'busy' : bad ? 'bad' : 'idle'
  return createPortal(<div className="dshp-content org-dock">
    {news && !open ? <div key="news" className="org-dock-float org-dock-pill" data-news="" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <Thumb record={news} className="org-dock-news" /><span>已下载 <b>{recordTitle(news)}</b>{store.news.more > 0 && ` 等 ${store.news.more + 1} 个`}</span>
      <button type="button" className="org-dock-go" onClick={() => { act.show(news.id); setHeld(false); settle() }}>{REVEAL}</button></div>
      : <button ref={pill} key={mode} type="button" className="org-dock-float org-dock-pill" data-idle={mode === 'idle' || undefined} aria-label={mode === 'idle' ? '下载记录' : undefined} aria-expanded={open}
        onPointerEnter={() => turn(true, OPEN_DELAY)} onPointerLeave={() => turn(false, CLOSE_DELAY)} onClick={() => turn(!open)}>
        {count ? <><Ring value={value} />{count} 个下载中</> : bad ? <><i className="org-dock-bad" aria-hidden />{bad} 个下载失败</> : icon(Download04Icon)}</button>}
    <section className="org-dock-window" aria-label="下载" data-open={open || undefined} inert={open ? undefined : ''} onPointerEnter={() => turn(true)} onPointerLeave={() => turn(false, CLOSE_DELAY)}>
      <div className="org-dock-head"><b>下载</b><button type="button" className="org-dock-all" onClick={() => { setOpen(false); onAll() }}>查看全部</button></div>
      <div className="org-dock-rows" ref={list}><div className="org-dl-slider" aria-hidden />{[...busy, ...rest].slice(0, ROWS).map(record => <Mini key={record.id} {...{ record, act, onOpen, onAll }} />)}</div></section>
  </div>, slot)
})
