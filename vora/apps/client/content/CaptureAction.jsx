/** Sends the work in sight to the task board, into a project where there are any to choose from. */
import React, { useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Menu } from '../../../packages/ui/index.jsx'
import { useProjects } from '../partners/parts.jsx'
import { call } from './request.mjs'

const labels = {
  zh: { send: '转入任务', none: '不指定项目', done: '已转入任务看板', known: '任务看板里已经有了', failed: '投递失败，请重试' },
  en: { send: 'Send to tasks', none: 'No project', done: 'Sent to the task board', known: 'Already on the task board', failed: 'Delivery failed. Retry.' },
}

/** @returns {React.ReactElement} A capture action bound to the currently open work. */
export function CaptureAction({ platform, id, blocked }) {
  const t = labels[document.documentElement.lang === 'en' ? 'en' : 'zh']
  const { value, error } = useProjects((op, payload) => window.vora.request(op, payload)), projects = value ?? []
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(projectId) {
    setBusy(true)
    setStatus('')
    try {
      const { created } = await call('social/capture', { platform, id, ...(projectId && { projectId }) })
      setStatus(created ? t.done : t.known)
    } catch (error) {
      setStatus(error.details ? error.message : t.failed)
    } finally {
      setBusy(false)
    }
  }
  const choose = projects.length > 0
  const button = <button className="org-social-button" type="button" disabled={blocked || busy || (!value && !error)} onClick={choose ? undefined : () => submit()}>
    {t.send}{choose && <Icon name="chevronDown" size={14} />}</button>
  return <div className="content-capture" aria-busy={busy}>
    {choose ? <Menu trigger={button} items={[{ id: 'capture-none', label: t.none, onSelect: () => submit() }, { separator: true },
      ...projects.map(project => ({ id: 'capture-' + project.id, label: project.name, icon: 'folder', onSelect: () => submit(project.id) }))]} /> : button}
    {status && <span role="status">{status}</span>}
  </div>
}
