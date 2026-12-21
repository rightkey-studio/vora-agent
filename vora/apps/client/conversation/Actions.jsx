/** Page-local actions share the original profile, memory, history and avatar editors. */
import React, { useState } from 'react'
import { Button, Dialog, Input, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { CreatePartnerDialog, SettingsDrawer } from '../../../packages/partners/ui/settings.js'
import { rosterChanged } from './session.mjs'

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

export function Actions({ view, t, run, call, disabled, notify, dialog, setDialog, live }) {
  const { id, chat } = view
  const close = () => setDialog(null)
  const action = dialog?.action
  const partnerId = dialog?.partnerId || id
  const manage = page => setDialog({ action: 'manage', partnerId: id, page })
  async function archiveTask() {
    if (!chat?.task) return
    try {
      await window.vora.request('tasks/archive', { sessionId: chat.task.id, archived: true })
      rosterChanged()
      run('change')
    } catch { notify(t.failed) }
  }
  const entries = chat?.task ? [
    { label: t.rename, onSelect: () => setDialog({ action: 'rename' }) },
    { label: t.archive, disabled: live, onSelect: archiveTask },
    { label: t.delete, danger: true, disabled: live, onSelect: () => setDialog({ action: 'delete' }) },
  ] : []
  return <>
    {chat && entries.length > 0 && (chat.messages.length > 0 || chat.task?.project) && <Menu items={entries} trigger={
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
    {chat?.task && ['delete', 'rename'].includes(action) && <TaskManagement key={id} action={action} chat={chat} t={t} close={close} run={run} notify={notify} />}
  </>
}
