/** An explicit space selection submits the cached work to the original workbench connector. */
import React, { useState } from 'react'
import { call } from './request.mjs'

const labels = {
  zh: ['转入工作台', '请选择空间', '请先在工作台创建空间', '已转入工作台', '投递失败，请重试', '取消'],
  en: ['Send to workbench', 'Choose a space', 'Create a workbench space first', 'Sent to workbench', 'Delivery failed. Retry.', 'Cancel'],
}

/** @returns {React.ReactElement} A capture action bound to the currently open work. */
export function CaptureAction({ platform, id, blocked }) {
  const [title, choose, empty, done, failed, cancel] = labels[document.documentElement.lang === 'en' ? 'en' : 'zh']
  const [spaces, setSpaces] = useState(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(spaceId) {
    setBusy(true)
    setStatus('')
    try {
      if (spaceId) {
        await call('social/capture', { platform, id, spaceId })
        setSpaces(null)
        setStatus(done)
      } else {
        const result = await window.vora.request('workbench/shell/get', {})
        if (!result?.ok) throw Object.assign(Error(result?.error?.message || failed), { details: result?.error?.details })
        if (result.value.spaces.length) setSpaces(result.value.spaces)
        else setStatus(empty)
      }
    } catch (error) {
      setStatus(error.details ? error.message : failed)
    } finally {
      setBusy(false)
    }
  }
  return <div className="content-capture" aria-busy={busy}>
    {spaces ? <>
      <span>{choose}</span>
      {spaces.map(space => <button key={space.id} type="button" className="org-social-button"
        disabled={busy || blocked} onClick={() => submit(space.id)}>{space.name}</button>)}
      <button className="org-social-button" disabled={busy} type="button" onClick={() => setSpaces(null)}>{cancel}</button>
    </> : <button className="org-social-button" type="button" disabled={blocked || busy} onClick={() => submit()}>{title}</button>}
    {status && <span role="status">{status}</span>}
  </div>
}
