/** The row above the account seat while models for speech are downloaded in the background. It opens the settings, where each of them stands. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Button } from '../../../packages/ui/index.jsx'
import { recognizer, speech } from './model.mjs'
import './voice.css'

const labels = {
  zh: { input: '语音输入', message: '语音消息', both: '语音模型', busy: '后台下载语音模型', waiting: '等待网络恢复', failed: name => name + '下载失败', corrupt: name => name + '要重新下载', done: name => name + '可以用了', part: percent => `，${percent}%`, retry: '重试' },
  en: { input: 'Voice input', message: 'Voice messages', both: 'Voice models', busy: 'Downloading voice models', waiting: 'Waiting for the network', failed: name => name + ' failed', corrupt: name => name + ' damaged', done: name => name + ': ready', part: percent => `, ${percent}%`, retry: 'Retry' },
}
const STORES = { input: recognizer, message: speech }, DONE_MS = 3500, LEAVE_MS = 240
const fetched = model => ['queued', 'downloading', 'waiting', 'checking'].includes(model?.phase)

const Ring = ({ part }) => <svg className="voice-fetch-ring" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><circle cx="8" cy="8" r="6.25" pathLength="100" style={{ strokeDashoffset: 100 - 100 * part }} /></svg>

/** All of them, for they mostly fail for the same reason. The one asked for last goes first, so voice input is the last. */
const retry = failed => failed.toReversed().forEach(id => void STORES[id].download({ first: true }))

/** What there is to tell, or null. What waits for the user goes before what goes on by itself. */
function useNews() {
  const states = { input: recognizer.use(), message: speech.use() }, ids = Object.keys(STORES)
  const models = { input: states.input.model, message: states.message.model }
  // Those fetched together: one that is done still counts, so that the share never goes back.
  const batch = useRef(new Set()), before = useRef({}), [done, setDone] = useState(null)
  useEffect(() => { for (const id of ids) STORES[id].read().catch(() => { /* Read again when the Host is back. */ }) }, [])
  for (const id of ids) if (fetched(models[id])) batch.current.add(id); else if (models[id]?.phase !== 'ready') batch.current.delete(id)
  const under = ids.filter(id => fetched(models[id]))
  if (!under.length) batch.current.clear()
  useEffect(() => {
    // The dialog that was open for it tells that itself.
    const ended = ids.find(id => fetched(before.current[id]) && models[id]?.phase === 'ready' && !states[id].asking)
    before.current = models
    if (ended) setDone(ended)
  }, [models.input, models.message])
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(null), DONE_MS)
    return () => clearTimeout(timer)
  }, [done])
  const failed = ids.filter(id => models[id]?.phase === 'missing' && models[id].reason)
  if (failed.length) return { kind: 'failed', id: failed.length > 1 ? 'both' : failed[0], failed, corrupt: failed.every(id => models[id].reason === 'corrupt') }
  if (done) return { kind: 'done', id: done }
  if (!under.length) return null
  const all = [...batch.current].map(id => models[id]), sum = key => all.reduce((total, model) => total + model[key], 0)
  return { kind: under.some(id => models[id].phase === 'waiting') ? 'waiting' : 'busy', part: sum('loaded') / sum('total') }
}

/** @param {{ lang: 'zh' | 'en', open: () => void }} props `open` shows the voice settings. */
export function Fetching({ lang, open }) {
  const t = labels[lang], news = useNews(), last = useRef(null), [, settle] = useState(0)
  if (news) last.current = news
  const gone = !news
  useEffect(() => {
    if (!gone) return
    const timer = setTimeout(() => { last.current = null; settle(old => old + 1) }, LEAVE_MS)
    return () => clearTimeout(timer)
  }, [gone])
  if (!last.current) return null
  const { kind, part, id, failed, corrupt } = last.current, percent = Math.floor(100 * part)
  const words = kind === 'done' ? t.done(t[id]) : kind === 'failed' ? t[corrupt ? 'corrupt' : 'failed'](t[id]) : t[kind]
  return <div className="voice-fetch" data-kind={kind} data-leaving={gone || undefined} inert={gone ? '' : undefined}>
    <Button variant="ghost" className="update-row" aria-label={part === undefined ? undefined : words + t.part(percent)} onClick={open}>
      {part === undefined ? <Icon name={kind === 'done' ? 'check' : 'alert'} size={16} /> : <Ring part={part} />}<span>{words}</span>{part !== undefined && <small>{percent}%</small>}</Button>
    {kind === 'failed' && <Button size="sm" onClick={() => retry(failed)}>{t.retry}</Button>}
  </div>
}
