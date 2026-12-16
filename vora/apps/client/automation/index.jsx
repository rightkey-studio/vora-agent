/** Independent task manager. The desktop selects the schedule, progress or jobs page. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Input, Menu, Dialog, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { labels } from './labels.mjs'
import { Editor } from './Editor.jsx'
import { Execution } from './Execution.jsx'
import './automation.css'

function EmptyClock() {
  return <svg className="va-clock" width="110" height="110" viewBox="0 0 110 110" fill="none" aria-hidden="true">
    <path d="M8 23Q16 14 40 19L88 31Q108 35 108 62Q108 92 75 87L27 72Q-2 65 8 23Z" fill="currentColor" opacity=".12"/>
    <ellipse cx="54" cy="96" rx="30" ry="2" fill="currentColor" opacity=".6"/>
    <path d="M10 75v6m-3-3h6m85-59v6m-3-3h6M86 0v4m-2-2h4" stroke="currentColor"/>
    <rect x="18" y="17" width="55" height="64" rx="5" transform="rotate(-6 18 17)" fill="currentColor" opacity=".6"/>
    <rect x="28" y="11" width="56" height="64" rx="5" fill="currentColor"/>
    <path d="M38 31h5m5 0h25M38 43h5m5 0h25M38 55h5m5 0h12" stroke="var(--vora-stage)" strokeOpacity=".38" strokeWidth="4"/>
    <circle cx="82" cy="64" r="15" fill="var(--vora-stage)" stroke="currentColor" strokeWidth="3"/>
    <path d="M82 56v8l6 4" stroke="currentColor" strokeWidth="3"/>
  </svg>
}

const version = item => ({ id: item.id, expectedUpdatedAt: item.updatedAt ?? null })
function Receipt({ item, row, request, t, lang, onOpenChat }) {
  const [reply, setReply] = useState(null)
  const [failure, setFailure] = useState(false)
  async function read() {
    setFailure(false)
    try {
      setReply(await request('automation/execution', {
        id: item.id, messageId: row.messageId, ...(row.before && { before: row.before }),
      }))
    } catch { setFailure(true) }
  }
  return <details onToggle={event => { if (event.currentTarget.open) read() }}>
    <summary>{new Date(row.deliveredAt).toLocaleString(lang)}</summary>
    <p>{row.prompt ?? item.prompt}</p>
    {failure ? <p role="alert">{t.error}</p> : reply && <>
      <strong>{t.result} · {t[reply.status] ?? reply.status}</strong>
      <p>{reply.text}</p>
      {reply.chatId && onOpenChat && <Button size="sm" onClick={() => onOpenChat(reply.chatId)}>{t.open}</Button>}
    </>}
    <Button size="sm" onClick={read}>{t.refresh}</Button>
  </details>
}

function Deliveries({ item, request, t, lang, onOpenChat }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const id = item.id
  const load = useCallback(async before => {
    setError(false)
    try {
      const page = await request('automation/history', { id, ...(before && { before }) })
      setData(old => before ? { ...page, records: [...old.records, ...page.records.map(row => ({ ...row, before }))] } : page)
    } catch { setError(true) }
  }, [id, request])
  useEffect(() => { load() }, [load, item.lastDelivery?.messageId])
  return <div className="va-form"><header><h3>{t.records}</h3>
    <Button variant="ghost" aria-label={t.refresh} onClick={() => load()}><Icon name="refresh" size={16} /></Button></header>
    {error && <p role="alert">{t.error}</p>}
    {data?.records.length === 0 && <span>{t.empty}</span>}
    {data?.records.map(row => <Receipt key={row.messageId} {...{ row, item, request, t, lang, onOpenChat }} />)}
    {data?.nextBefore && <Button onClick={() => load(data.nextBefore)}>{t.load}</Button>}
  </div>
}

function Manager({ t, chatId, lang, request, onOpenChat, catalog, act, busy }) {
  const [filter, setFilter] = useState('active')
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [editing, setEditing] = useState(null)
  const close = () => { setSelection(null); setEditing(null) }
  const selected = catalog.items.find(item => item.id === selection)
  const rows = catalog.items.filter(row => (filter === 'all' || row.status === filter) &&
    (row.title + ' ' + row.prompt).toLowerCase().includes(query.trim().toLowerCase()))
  const ended = catalog.items.filter(row => row.status === 'ended')
  const showEditor = item => { setEditing({ item }); setSelection(null) }
  const manual = () => showEditor(null)
  const newChat = () => act(async () => {
    if (!onOpenChat) return manual()
    const { id } = await request('tasks/draft', {})
    const draft = await request('draft/get', { chatId: id })
    if (draft.revision === 0 && !draft.text && id !== chatId && id !== localStorage.activeChat) {
      try { await request('draft/save', { ...draft, text: t.prefill }) }
      catch (error) { if (error.code !== 'conflict') throw error }
    }
    onOpenChat(id)
  })
  const change = (name, data) => act(async () => {
    const result = await request('automation/' + name, data)
    setEditing(null)
    setSelection(result.id)
    setFilter(result.status)
    setQuery('')
  })
  const prefs = editing?.item
  return <div className="va-layout" data-panel={Boolean(selected || editing)} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !confirm) close()
  }}>
    <div className="va-scroll"><div className="va-content">
      <header className="va-heading"><h1>{t.automation}</h1><div className="va-new">
        <Button variant="primary" size="sm" busy={busy} onClick={newChat}><Icon name="plus" size={13} />{t.fresh}</Button>
        <Menu align="end" trigger={<Button variant="primary" size="sm" aria-label={t.method}><Icon name="chevronDown" size={12} /></Button>}
          items={[{ label: t.newChat, onSelect: newChat, icon: 'message' }, { label: t.manual, onSelect: manual, icon: 'plus' }]} />
      </div></header>
      <div className="va-tabs">{['active', 'paused', 'ended', 'all'].map(value =>
        <Button variant="ghost" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{t[value]}</Button>)}</div>
      <div className="va-search"><Icon name="search" size={15} /><Input type="search" placeholder={t.search} aria-label={t.search} value={query} onChange={e => setQuery(e.target.value)} />
        {ended.length > 0 && <Menu trigger={<Button size="icon" variant="ghost" aria-label={t.more}><Icon name="more" /></Button>}
          items={[{ label: t.clearEnded, danger: true, onSelect: () => setConfirm({ rows: ended, title: t.confirmClear }) }]} />}</div>
      {!rows.length && <div className="va-empty" role="status"><EmptyClock /><h2>{query ? t.noMatches : t['empty' + filter]}</h2>
        <Button id="automation-create" onClick={manual}>{t.add}</Button></div>}
      {rows.map(item => <button className="va-row" key={item.id} aria-pressed={item.id === selection}
        onClick={() => { setSelection(item.id); setEditing(null) }}>
        <strong>{item.title}</strong><span>{t[item.status]} · {t[item.kind]} {item.timeZone}
          {item.status === 'active' && ' · ' + new Date(item.scheduledAt).toLocaleString(lang)}</span></button>)}
    </div></div>
    {editing && <aside><Editor key={prefs?.id ?? 'new'} t={t} item={prefs} lang={lang} close={close} catalog={catalog} busy={busy}
      submit={patch => prefs ? change('edit', { ...version(prefs), patch }) : change('create', patch)} /></aside>}
    {selected && <aside><div className="va-form">
      <header><h2>{selected.title}</h2><Button variant="ghost" size="icon" aria-label={t.close} onClick={close}><Icon name="close" /></Button></header>
      <p>{selected.prompt}</p>
      <span>{t[selected.status]} · {t[selected.kind]} {selected.timeZone} · {new Date(selected.scheduledAt).toLocaleString(lang)}</span>
      <div className="va-actions">
        <Button size="sm" busy={busy} onClick={() => showEditor(selected)}>{t.edit}</Button>
        {selected.status !== 'ended' && <Button size="sm" busy={busy} onClick={() => change('edit', { ...version(selected), patch: { active: selected.status === 'paused' } })}>
          {selected.status === 'active' ? t.pause : t.resume}</Button>}
        <Button size="sm" busy={busy} disabled={selected.executionActive} onClick={() => change('run', { id: selected.id })}>{t.run}</Button>
        {selected.target.chatId && onOpenChat && <Button size="sm" onClick={() => onOpenChat(selected.target.chatId)}>{t.open}</Button>}
        <Button size="sm" variant="danger" onClick={() => setConfirm({ rows: [selected], title: t.confirm })}>{t.delete}</Button>
      </div>
      <Deliveries onOpenChat={onOpenChat} key={selected.id} item={selected} request={request} t={t} lang={lang} />
    </div></aside>}
    <Dialog open={Boolean(confirm)} onOpenChange={open => { if (!open) setConfirm(null) }} title={confirm?.title ?? t.confirm} closeLabel={t.close}
      footer={<><Button onClick={() => setConfirm(null)}>{t.cancel}</Button>
        <Button variant="danger" busy={busy} onClick={() => act(async () => {
          for (const item of confirm.rows) await request('automation/delete', version(item))
          setConfirm(null)
          close()
        })}>{t.delete}</Button></>} />
  </div>
}

/** The shell may pass its active chat. Standalone pages offer all eligible chats. */
export function Automation({ lang = 'zh', request = window.vora.request, chatId, onOpenChat, section = 'automation' }) {
  const [catalog, setCatalog] = useState(null)
  const [failure, setFailure] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const count = useRef(0)
  const toast = useToast()
  const t = labels(lang)
  const refresh = useCallback(async () => {
    const generation = ++count.current
    try {
      const [data, { workspaces }] = await Promise.all([request('automation/list', {}), request('workspaces/list', {})])
      if (count.current !== generation) return
      setCatalog({ ...data, workspaces })
      setFailure(false)
    } catch { if (count.current === generation) setFailure(true) }
  }, [request])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 6000)
    return () => { clearInterval(timer); count.current++ }
  }, [refresh])
  async function act(work) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try { await work() }
    catch (error) { toast(error.code === 'conflict' ? t.conflict : error.code === 'invalid-argument' ? t.invalid : t.error) }
    finally { await refresh(); lock.current = false; setBusy(false) }
  }
  const props = { lang, t, request, chatId, onOpenChat, catalog, act, busy, section }
  return <section className="va-manager" id={'automation-' + section}>
    {failure && <div role="alert">{t.error}<Button onClick={refresh}>{t.retry}</Button></div>}
    {catalog ? ['automation', 'schedules'].includes(section) ? <Manager {...props} /> : <Execution key={section} {...props} /> : !failure && t.loading}
  </section>
}
