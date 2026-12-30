/** An action the agent may only take when the user allows it. */
import React from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { seen } from './work-text.mjs'
import { InstallApproval } from '../win-aigc/InstallCard.jsx'

/** @param {object} props `own` names the page's own controls; `name` is the partner who asks to clear the chat. */
export function Approval({ interaction, own, disabled, onAnswer, t, name }) {
  if (interaction.id.startsWith('host:') && interaction.confirm?.app === 'win-aigc') {
    return <InstallApproval key={interaction.id} card={interaction.confirm} {...{ own, disabled, onAnswer }} />
  }
  const words = interaction.confirm === 'clear'
    ? { title: t.clearChat, text: t.clearWarning(name), no: t.cancel, yes: t.clear, danger: true }
    : { title: t.confirm, text: seen(interaction.reason ?? ''), tool: interaction.toolName, no: t.reject, yes: t.allow }
  return <section id={own('approval')} className="pc-card task-approval" aria-label={words.title}>
    <h3 className="pc-card-title">{words.title}</h3>
    <p className="pc-card-text" id={own('reason')}>{words.text}</p>
    {words.tool && <code className="pc-card-meta">{words.tool}</code>}
    <div className="pc-card-actions">
      <Button id={own('reject')} size="sm" disabled={disabled} onClick={() => onAnswer('reject')}>{words.no}</Button>
      <Button id={own('allow')} size="sm" variant={words.danger ? 'danger' : 'primary'} disabled={disabled} onClick={() => onAnswer('allow')}>{words.yes}</Button>
    </div>
  </section>
}
