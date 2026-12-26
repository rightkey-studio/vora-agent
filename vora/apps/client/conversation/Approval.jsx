/** An action the agent may only take when the user allows it. */
import React from 'react'
import { Button } from '../../../packages/ui/index.jsx'

/** @param {object} props `own` names the page's own controls, `t` has `confirm`, `reject` and `allow`. */
export function Approval({ interaction, own, disabled, onAnswer, t }) {
  return <section id={own('approval')} className="pc-card task-approval" aria-label={t.confirm}>
    <h3 className="pc-card-title">{t.confirm}</h3>
    <p className="pc-card-text" id={own('reason')}>{interaction.reason}</p>
    {interaction.toolName && <code className="pc-card-meta">{interaction.toolName}</code>}
    <div className="pc-card-actions">
      <Button id={own('reject')} size="sm" disabled={disabled} onClick={() => onAnswer('reject')}>{t.reject}</Button>
      <Button id={own('allow')} size="sm" variant="primary" disabled={disabled} onClick={() => onAnswer('allow')}>{t.allow}</Button>
    </div>
  </section>
}
