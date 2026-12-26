/** Plan mode in the conversation and in the composer (DESIGN.md §7.7). The plan itself is a file in the workspace. */
import React, { useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { CloseIcon, PlanIcon } from '../../../packages/partners/ui/icons.js'
import { Doing } from './Cards.mjs'

const copy = {
  zh: { title: '计划', view: '查看计划', start: '开始执行', approved: '已批准', old: '已修改', leave: '关闭计划模式' },
  en: { title: 'Plan', view: 'View plan', start: 'Start', approved: 'Approved', old: 'Revised', leave: 'Turn off plan mode' },
}

/**
 * What a plan is about and what can be done with it; once settled, one line.
 * @param {object} props
 * @param {{ title: string, summary: string, path?: string }} props.plan
 * @param {'open' | 'old' | 'approved'} props.state
 * @param {() => Promise<void>} [props.onStart] Present while it can go ahead.
 * @param {React.ReactNode} props.children The whole plan, shown here when it has no file.
 */
export function PlanCard({ plan, state, lang, onOpen, onStart, children }) {
  const t = copy[lang]
  const [busy, setBusy] = useState(false)
  if (state !== 'open') {
    const line = <><Doing verb={t.title} target={plan.title} /><span className="pc-step-state">{t[state]}</span></>
    return <div className="pc-work">{state === 'approved' && plan.path
      ? <button type="button" className="pc-work-head pc-plan-line" onClick={onOpen}>{line}</button>
      : <div className="pc-work-head" data-static="true">{line}</div>}</div>
  }
  const start = async () => {
    setBusy(true)
    try { await onStart() } finally { setBusy(false) }
  }
  return <section className="pc-card pc-plan" aria-label={t.title}>
    <div className="pc-plan-head"><PlanIcon /><h3>{plan.title}</h3></div>
    {plan.path ? plan.summary && <p className="pc-plan-gist">{plan.summary}</p> : children}
    {(plan.path || onStart) && <div className="pc-card-actions">
      {plan.path && <Button size="sm" onClick={onOpen}>{t.view}</Button>}
      {onStart && <Button size="sm" variant="primary" disabled={busy} onClick={start}>{t.start}</Button>}
    </div>}
  </section>
}

/** What the message starts with while the next one plans; pressing it goes back to work. */
export function PlanToken({ lang, disabled, onLeave }) {
  const t = copy[lang]
  return <Tooltip label={t.leave}><button type="button" className="pc-plan-token" aria-label={t.leave} disabled={disabled} onClick={onLeave}>
    <PlanIcon width={14} height={14} /><CloseIcon />{t.title}</button></Tooltip>
}
