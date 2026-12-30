/** Actions of the open conversation, and the dialogs that create a partner and change one. */
import React, { useState } from 'react'
import { Button, Dialog, Input, Menu } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { CreatePartner } from '../partners/CreatePartner.jsx'
import { PartnerSettings } from '../partners/PartnerSettings.jsx'
import { forgetOutbox } from '../talk/outbox.mjs'
import { restoreScreen } from '../talk/screen.mjs'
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
  return <Dialog open onOpenChange={close} title={t[action]} closeLabel={t.cancel} dirty={!busy && action === 'rename' && title !== (task.title ?? '')}
    description={action === 'delete' ? t.deleteWarning : undefined} footer={<>
      <Button onClick={close}>{t.cancel}</Button>
      <Button variant={action === 'delete' ? 'danger' : 'primary'} disabled={busy || (action === 'rename' && !title.trim())} onClick={commit}>{t[action]}</Button>
    </>}>
    {action === 'rename' && <Input value={title} maxLength={80} aria-label={t.rename} onChange={event => setTitle(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && title.trim() && !event.nativeEvent.isComposing) void commit() }} />}
  </Dialog>
}

/** Asks before the chat with a partner begins anew. */
function ClearChat({ chat, t, close, run, call, notify }) {
  const [busy, setBusy] = useState(false)
  async function clear() {
    if (busy) return
    setBusy(true)
    try {
      await call('partners/clear', { chatId: chat.partner.id })
      restoreScreen(chat.partner.id)
      run('refresh')
      rosterChanged()
    } catch (error) { notify(t.failed) }
    close()
  }
  return <Dialog open onOpenChange={close} title={t.clearChat} closeLabel={t.cancel} description={t.clearWarning(chat.partner.name)} footer={<>
    <Button onClick={close}>{t.cancel}</Button>
    <Button variant="danger" disabled={busy} onClick={clear}>{t.clear}</Button>
  </>} />
}

/** @param {object} props `crew` are the choices of who does the open project task, where it may change hands, `copy` what it can be copied as; `bare` has the dialogs alone. */
export function Actions({ bare, view, t, run, call, disabled, notify, dialog, setDialog, live, onVisit, onPartner, crew, copy, lang }) {
  const { id, chat } = view
  const close = () => setDialog(null)
  const action = dialog?.action
  const partnerId = dialog?.partnerId || id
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
    ...(crew ? [{ ...crew, disabled: live }] : []),
    copy,
    // What a partner does for a group is in no list it could be put away from.
    ...(chat.task.errand ? [] : [{ label: t.archive, disabled: live, onSelect: archiveTask }]),
    { label: t.delete, danger: true, disabled: live, onSelect: () => setDialog({ action: 'delete' }) },
  ] : []
  return <>
    {!bare && chat && entries.length > 0 && (chat.messages.length > 0 || chat.task?.project) && <Menu items={entries} trigger={
      <Button id="task-menu" aria-label={t.more} size="icon" variant="ghost" disabled={disabled}><Icon name="more" size={18} /></Button>
    } />}
    {action === 'create' && <CreatePartner lang={lang} call={call} projectId={dialog.projectId} onClose={close}
      onCreated={partner => { rosterChanged(); dialog.projectId ? run('assign', partner.id) : run('change', partner.id) }} />}
    {action === 'manage' && partnerId && <PartnerSettings key={partnerId} lang={lang} initialPage={dialog.page} onClose={close} partnerId={partnerId} call={call} onVisit={onVisit}
      activity={{ running: live, queued: chat?.queue.inputs.length }}
      onProfile={profile => { rosterChanged(); onPartner(); if ([id, chat?.task?.partner?.id].includes(profile.id)) run('refresh') }}
      onDeleted={deleted => { close(); forgetOutbox(deleted); restoreScreen(deleted); rosterChanged(); if (deleted === id) run('change') }} />}
    {action === 'clear' && chat?.partner && <ClearChat key={id} {...{ chat, t, close, run, call, notify }} />}
    {chat?.task && ['delete', 'rename'].includes(action) && <TaskManagement key={id} action={action} chat={chat} t={t} close={close} run={run} notify={notify} />}
  </>
}
