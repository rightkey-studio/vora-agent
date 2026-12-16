/** Page-local actions share the original profile, memory, history and avatar editors. */
import React, { useEffect, useState } from 'react'
import { Button, Dialog, Input, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { CreatePartnerDialog, SettingsDrawer } from '../../../packages/dsh-assistant/dsh/ui/settings.js'
import { rosterChanged } from './session.mjs'

function EngineRecovery({ t, notify, close }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const refresh = async (operation = 'partners/engines') => {
    setBusy(true)
    try {
      const value = await window.vora.request(operation, {})
      setStatus(value.codex || (await window.vora.request('partners/engines', {})).codex)
    } catch { notify(t.failed) }
    finally { setBusy(false) }
  }
  useEffect(() => { void refresh() }, [])
  return <Dialog open onOpenChange={close} title={t.engines} closeLabel={t.cancel} footer={<>
    <Button disabled={busy} onClick={() => refresh()}>{t.refresh}</Button>
    {status?.state === 'disconnected' && <Button disabled={busy} onClick={() => refresh('partners/engines/codex/restore')}>{t.restore}</Button>}
    {status?.state === 'signed-out' && status.program?.app && <Button disabled={busy} onClick={() => refresh('partners/engines/codex/open-app')}>{t.login}</Button>}
    {status?.state === 'missing' && <Button onClick={() => navigator.clipboard.writeText('https://chatgpt.com/download').then(() => notify(t.copied), () => notify(t.failed))}>{t.copyDownload}</Button>}
  </>}>
    <strong>Codex</strong>
    <p>{status ? (status.state === 'missing' ? t.missingCodex : t[status.state] || status.message) : t.connecting}</p>
    {status?.state === 'signed-out' && !status.program?.app && <code>{status.program?.loginCommand}</code>}
  </Dialog>
}

function TaskManagement({ action, chat, t, close, run, notify }) {
  const { task } = chat
  const [title, setTitle] = useState(task.title ?? '')
  const [busy, setBusy] = useState(false)
  async function commit() {
    if (busy) return
    setBusy(true)
    try {
      await window.vora.request('tasks/' + action, { sessionId: task.id, ...(action === 'rename' ? { title: title.trim() } : {}) })
      if (action === 'delete') {
        for (const prefix of ['pending:', 'unsaved:', 'lastSend:']) localStorage.removeItem(prefix + task.id)
        run('change')
      } else run('refresh')
      rosterChanged()
      close()
    } catch { notify(t.failed) }
    finally { setBusy(false) }
  }
  return <Dialog open onOpenChange={close} title={t[action]} closeLabel={t.cancel}
    description={action === 'delete' ? t.deleteWarning : undefined} footer={<>
      <Button onClick={close}>{t.cancel}</Button>
      <Button variant={action === 'delete' ? 'danger' : 'primary'} disabled={busy || (action === 'rename' && !title.trim())} onClick={commit}>{t[action]}</Button>
    </>}>
    {action === 'rename' && <Input value={title} maxLength={80} aria-label={t.rename} onChange={event => setTitle(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && title.trim() && !event.nativeEvent.isComposing) void commit() }} />}
  </Dialog>
}

function Search({ chat, id, t, run, close }) {
  const [query, setQuery] = useState('')
  const [messages, setMessages] = useState(chat.messages)
  const [error, setError] = useState(false)
  useEffect(() => {
    let live = true
    async function load() {
      let page = chat
      while (live && page.hasMore && page.messages.length) {
        const beforeSeq = page.messages[0].seq
        page = await window.vora.request('partners/chat', { chatId: id, beforeSeq })
        if (!live || !page.messages.length || page.messages[0].seq >= beforeSeq) return
        const rows = page.messages
        setMessages(prev => [...rows, ...prev])
      }
    }
    void load().catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [id])
  const hits = query.trim() ? messages.filter(row => ['assistant', 'user'].includes(row.role) &&
    row.content.text?.toLowerCase().includes(query.trim().toLowerCase())) : []
  return <Dialog open title={t.search} onOpenChange={close} closeLabel={t.cancel}>
    <Input autoFocus value={query} aria-label={t.search} placeholder={t.search} onChange={event => setQuery(event.target.value)} />
    <div className="task-search-results">
      {error && <p role="alert">{t.failed}</p>}
      {!!query.trim() && !hits.length && <p>{t.noMatches}</p>}
      {hits.map(row => <Button variant="ghost" key={row.id} onClick={() => { close(); run('jump', row.id) }}>{row.content.text}</Button>)}
    </div>
  </Dialog>
}

export function Actions({ view, t, run, call, disabled, notify, dialog, setDialog, live }) {
  const { id, chat } = view
  const close = () => setDialog(null)
  const action = dialog?.action
  const partnerId = dialog?.partnerId || id
  const manage = page => setDialog({ action: 'manage', partnerId: id, page })
  const entries = [
    { label: t.search, onSelect: () => chat.partner ? manage('history') : setDialog({ action: 'search' }) },
    ...(chat?.partner ? [{ label: t.memory, onSelect: () => manage('memory') },
      { label: t.createPartner, onSelect: () => setDialog({ action: 'create' }) }] : []),
    { label: t.compact, disabled: live, onSelect: () => run('compact') },
    { label: t.engines, onSelect: () => setDialog({ action: 'engines' }) },
    ...(chat?.task ? [
      { label: t.rename, onSelect: () => setDialog({ action: 'rename' }) },
      { label: t.delete, danger: true, disabled: live, onSelect: () => setDialog({ action: 'delete' }) },
    ] : []),
  ]
  return <>
    {chat && (chat.partner || chat.messages.length > 0 || chat.task?.project) && <Menu items={entries} trigger={
      <Button id="task-menu" aria-label={t.more} size="icon" variant="ghost" disabled={disabled}><Icon name="more" size={18} /></Button>
    } />}
    {chat?.partner && <Tooltip label={t.manage}>
      <Button id="partner-settings" aria-label={t.manage} size="icon" variant="ghost" disabled={disabled} onClick={() => manage('home')}><Icon name="settings" size={17} /></Button>
    </Tooltip>}
    <CreatePartnerDialog open={action === 'create'} onOpenChange={open => { if (!open) close() }} call={call}
      onCreated={partner => { rosterChanged(); run('change', partner.id) }} />
    {partnerId && <SettingsDrawer open={action === 'manage'} initialPage={dialog?.page || 'home'}
      onOpenChange={open => { if (!open) close() }} partnerId={partnerId} call={call}
      activity={{ running: live, queued: chat?.queue.inputs.length }}
      onProfile={profile => { rosterChanged(); if (profile.id === id) run('refresh') }}
      onDeleted={deleted => { close(); rosterChanged(); if (deleted === id) run('change') }} />}
    {action === 'engines' && <EngineRecovery t={t} notify={notify} close={() => { close(); run('reload') }} />}
    {action === 'search' && <Search t={t} chat={chat} id={id} close={close} run={run} />}
    {chat?.task && ['delete', 'rename'].includes(action) && <TaskManagement key={id} action={action} chat={chat} t={t} close={close} run={run} notify={notify} />}
  </>
}
