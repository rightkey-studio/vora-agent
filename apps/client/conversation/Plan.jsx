/** Plan mode in the conversation and in the composer (DESIGN.md §7.7). The plan itself is a file in the workspace. */
import React, { useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { CloseIcon, PlanIcon } from '../../../packages/partners/ui/icons.js'
import { Frame, useAskWords } from './Ask.jsx'

const copy = { zh: { title: '计划', leave: '关闭计划模式' }, en: { title: 'Plan', leave: 'Turn off plan mode' } }

/**
 * What a plan is about and what can be done with it; once settled, one line.
 * @param {object} props
 * @param {{ title: string, summary: string, path?: string }} props.plan
 * @param {'open' | 'old' | 'approved'} props.state
 * @param {() => Promise<void>} [props.onStart] Present while it can go ahead.
 * @param {React.ReactNode} props.children The whole plan, shown here when it has no file.
 */
export function PlanCard({ plan, state, onOpen, onStart, children }) {
  const t = useAskWords(), [busy, setBusy] = useState(false)
  const start = async () => {
    setBusy(true)
    try { await onStart() } finally { setBusy(false) }
  }
  return <Frame kind="plan" name={t.kinds.plan} title={plan.title} state={{ open: 'asking', approved: 'started', old: 'old' }[state]} onLine={state === 'approved' && plan.path ? onOpen : undefined}
    look={plan.path && <Button size="sm" variant="ghost" onClick={onOpen}>{t.viewPlan}</Button>}
    choices={plan.path || onStart ? onStart && <Button size="sm" variant="primary" disabled={busy} onClick={start}>{t.start}</Button> : null}>
    {plan.path ? plan.summary && <p className="ak-text ak-gist">{plan.summary}</p> : children}</Frame>
}

/** What the message starts with while the next one plans; pressing it goes back to work. */
export function PlanToken({ lang, disabled, onLeave }) {
  const t = copy[lang]
  return <Tooltip label={t.leave}><button type="button" className="pc-plan-token" aria-label={t.leave} disabled={disabled} onClick={onLeave}>
    <PlanIcon width={14} height={14} /><CloseIcon />{t.title}</button></Tooltip>
}
