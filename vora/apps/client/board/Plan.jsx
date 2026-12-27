/** What a partner proposes to hand out, on one card in the conversation: tick it, change who does it, press once. Nothing begins before that. */
import React, { useRef, useState } from 'react'
import { Button, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { useCrew } from '../groups/parts.jsx'
import { Owner, ownerItems } from './Card.jsx'
import { beginOf } from './state.mjs'
import './board.css'

/**
 * @param {object} props `plan` is the `TaskPlan` of the conversation, `t` the board's words, `request` sends to the Host, `notify` says how many began.
 */
export function PlanCard({ plan, t, request, report, notify }) {
  const crew = useCrew()
  // What the user changed, by row. The partner may still put another row on the card.
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState('')
  const asked = useRef(false)
  const rows = plan.rows.map(row => ({ ...row, ...edits[row.id] }))
  // One project for the whole plan is said once, several stand at their rows.
  const places = new Set(rows.map(row => row.project)), [place] = places.size === 1 ? places : []
  const edit = (id, change) => setEdits(old => ({ ...old, [id]: { ...old[id], ...change } }))
  async function send(op, payload) {
    if (asked.current) return
    asked.current = true
    setBusy(op)
    try {
      const answer = await request(op, { planId: plan.id, ...payload })
      // The card goes with the event that says so; until then it stays as pressed.
      if (answer?.started) notify(answer.failed.length ? t.notBegun(answer.failed.length) : t.begun(answer.started.length))
    } catch (error) {
      asked.current = false
      setBusy('')
      report(error)
    }
  }
  return <section className="pc-card tb-plan" aria-label={plan.title || t.plan}>
    {plan.title && <h3 className="pc-card-title">{plan.title}</h3>}
    {place && <p className="pc-card-text"><b>{t.inProject}</b>{place}</p>}
    <ul>{rows.map(row => <li key={row.id}>
      <Tooltip label={row.goal}><button type="button" role="checkbox" aria-checked={row.on} className="tb-check" disabled={Boolean(busy)} onClick={() => edit(row.id, { on: !row.on })}>
        <i aria-hidden="true">{row.on && <Icon name="check" size={12} emphasis />}</i><span>{row.title}</span>{!place && row.project && <small>{row.project}</small>}{row.candidate && <small>{t.candidate}</small>}</button></Tooltip>
      <Menu align="end" className="crew-menu" items={ownerItems({ crew, owner: row.owner, t, onChoose: owner => edit(row.id, { owner }) })}
        trigger={<Button size="sm" variant="ghost" className="tb-who" disabled={Boolean(busy)} aria-label={t.whoDoes(nameOf(row.owner))}><Owner owner={row.owner} t={t} />{nameOf(row.owner)}</Button>} />
    </li>)}</ul>
    <div className="pc-card-actions">
      <Button busy={busy === 'board/plan/dismiss'} disabled={busy === 'board/plan/start'} onClick={() => send('board/plan/dismiss')}>{t.fold}</Button>
      <Button variant="primary" busy={busy === 'board/plan/start'} disabled={busy === 'board/plan/dismiss' || !rows.some(row => row.on)} onClick={() => send('board/plan/start', { rows: beginOf(rows) })}>{t.begin}</Button>
    </div>
  </section>

  function nameOf(owner) { return owner?.kind === 'user' ? t.me : owner ? crew.get(owner.id)?.name ?? owner.name : t.nobody }
}
