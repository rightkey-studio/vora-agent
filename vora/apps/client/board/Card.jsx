/** One task on the board: its name, who is on it and one line about now. The tasks inside a big one unfold in its card. */
import React from 'react'
import { Button, ClippedText, ContextMenu, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { StateGlyph } from '../../../packages/app-workbench/ui/icons.js'
import { Face, useCrew } from '../groups/parts.jsx'
import { jobLine } from '../partners/job.mjs'
import { timeAgo } from '../time.mjs'
import { actionsOf, facesOf, isMine, lineOf } from './state.mjs'

const GLYPHS = { confirm: 'waiting' }
const glyphOf = task => task.dropped ? 'dropped' : GLYPHS[task.column] ?? task.column
const DAY = 86400000

/** The user's own mark, where a partner has a face. */
export const Me = ({ t }) => <span className="dshp-assistant-avatar tb-me" aria-hidden="true">{t.me.slice(0, 1)}</span>
export const Owner = ({ owner, t }) => owner?.kind === 'partner' ? <Face id={owner.id} /> : owner ? <Me t={t} /> : null

/** By when a task is wanted, as its line writes it. */
export function dueText(t, at, now = Date.now()) {
  const day = value => new Date(value).setHours(0, 0, 0, 0), days = Math.round((day(at) - day(now)) / DAY), date = new Date(at)
  const text = (date.getMonth() + 1) + '/' + date.getDate()
  return days < 0 ? t.due.late(text) : days < 2 ? [t.due.today, t.due.tomorrow][days] : t.due.by(text)
}

/** Who may do a task: the user and every partner. */
export function ownerItems({ crew, owner, t, onChoose }) {
  const choice = (next, label, note) => {
    const checked = next.kind === owner?.kind && next.id === owner.id
    return { id: 'owner-' + (next.id ?? 'me'), label, note, checked, icon: <span className="tb-item-face"><Owner owner={next} t={t} /></span>, onSelect: () => { if (!checked) onChoose(next) } }
  }
  return [choice({ kind: 'user' }, t.me), ...[...crew.values()].filter(row => !row.hidden).map(row => choice({ kind: 'partner', id: row.id }, row.name, jobLine(row)))]
}

const Bug = ({ t, size = 14 }) => <Icon name="bug" size={size} role="img" aria-hidden={undefined} aria-label={t.bug} />

function Part({ task, t, act, current }) {
  return <li data-state={task.column} aria-current={current === task.id || undefined}><button type="button" onClick={() => act.open(task)}>
    <StateGlyph state={glyphOf(task)} size={14} label={t.columns[task.column]} /><ClippedText text={task.title} />{task.kind === 'bug' && <Bug t={t} size={12} />}<Owner owner={task.owner} t={t} />
  </button></li>
}

/**
 * @param {object} props `parts` are the tasks inside it, `near` the neighbours it can change places with, `lift` begins to carry it.
 */
export function Card({ task, parts, near = [], open, setOpen, t, shell, act, current, held, lift }) {
  const crew = useCrew(), nameOf = id => crew.get(id)?.name ?? ''
  const mine = isMine(task), faces = facesOf(task), say = lineOf(task, t, { nameOf, ago: at => timeAgo(shell, at), due: at => dueText(t, at) })
  const items = actionsOf(task).flatMap(action => {
    const label = t.actions[action]
    if (action === 'assign') return [{ label, className: 'crew-menu', items: ownerItems({ crew, owner: task.owner, t, onChoose: owner => act.assign(task, owner) }) }]
    const rows = [{ label, danger: action === 'delete', onSelect: () => act[action](task) }]
    return action === 'drop' ? [...near.map(([label, before]) => ({ label, onSelect: () => act.move(task, before) })), { separator: true }, ...rows] : rows
  })
  // A group that has not handed anything out yet has no parts to count.
  const count = parts.length > 0 && task.children && t.parts(task.children.done, task.children.total)
  return <ContextMenu items={items}><li className="tb-card" data-id={task.id} data-flip={task.id} data-state={task.column} data-held={held || undefined} aria-current={current === task.id || undefined}
    onPointerDown={event => lift(event, task)}>
    <button type="button" className="tb-cover" aria-label={task.title} onClick={() => act.open(task)} />
    <p className="tb-title">{task.title}{task.kind === 'bug' && <Bug t={t} />}</p>
    {(faces.length > 0 || say || mine || count) && <div className="tb-now">
      {mine && task.column !== 'done' ? <Tooltip label={t.actions.finish}><button type="button" className="tb-tick" aria-label={t.actions.finish + t.colon + task.title} onClick={() => act.finish(task)}><StateGlyph state="todo" /></button></Tooltip>
        : faces.length > 0 && <Tooltip label={faces.map(nameOf).filter(Boolean).join(t.comma)}><span className="tb-faces">{faces.map(id => <Face key={id} id={id} />)}</span></Tooltip>}
      <span className="tb-say">{say}</span>
      {count && <button type="button" className="tb-count" aria-expanded={open} aria-label={count} onClick={() => setOpen(!open)}>{task.children.done}/{task.children.total}<Icon name="chevronDown" size={12} /></button>}
    </div>}
    {open && parts.length > 0 && <ul className="tb-parts">{parts.map(part => <Part key={part.id} task={part} {...{ t, act, current }} />)}</ul>}
    <span className="tb-more"><Menu align="end" items={items} trigger={<Button size="icon" variant="ghost" aria-label={t.more(task.title)}><Icon name="more" size={14} /></Button>} /></span>
  </li></ContextMenu>
}
