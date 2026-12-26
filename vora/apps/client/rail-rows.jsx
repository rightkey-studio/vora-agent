/** What keeps the sidebar's long lists short: faces instead of rows, the first few of many, and one line for what a group handed out. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Tooltip, WorkingLamp } from '../../packages/ui/index.jsx'
import { attachSideScroll } from '../../packages/ui/side-scroll.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { FromGroup, GroupFaceOf } from './groups/parts.jsx'

// Beside the open face a part of the next one shows.
const FACE_ROOM = 24
const FEW = 5, MORE = 10

/**
 * A folded group: one line of faces that a wheel or a swipe turns sideways. The tooltip has the name.
 * @param {object} props `items` are `{ id, name, face, running, wants }`, where `wants` says that the user is waited for.
 */
export function FaceStrip({ items, current, open, t }) {
  const line = useRef(null)
  useEffect(() => attachSideScroll(line.current), [items.length])
  // The open one is in view, also when it was opened from elsewhere.
  useEffect(() => {
    const row = line.current, face = row.querySelector('[aria-current]')
    if (!face) return
    const { left, right } = face.getBoundingClientRect(), edge = row.getBoundingClientRect()
    if (left < edge.left) row.scrollLeft -= edge.left - left + FACE_ROOM
    else if (right > edge.right) row.scrollLeft += right - edge.right + FACE_ROOM
  }, [current, items.length])
  return <div ref={line} className="partner-strip">
    {items.map(({ id, name, face, running, wants }) => {
      const label = name + (wants ? '，' + t.wantsYou : running ? '，' + t.working : '')
      return <Tooltip key={id} label={label}>
        <Button variant="ghost" aria-label={label} aria-current={current === id ? 'page' : undefined} onClick={() => open(id)}>
          {face}{wants ? <i className="face-wants" /> : running && <WorkingLamp />}
        </Button></Tooltip>
    })}
  </div>
}

/**
 * The first few of a list. What is `kept` shows wherever it stands.
 * @param {object} props `rows` are `{ kept, draw }`.
 */
export function Few({ rows, t }) {
  const [count, setCount] = useState(FEW)
  const shown = rows.filter((row, index) => index < count || row.kept), rest = rows.length - shown.length
  return <>{shown.map(row => row.draw())}
    {rest > 0 ? <Button variant="ghost" className="nav-row few-more" onClick={() => setCount(count + MORE)}>{t.showMore(Math.min(MORE, rest))}</Button>
      : count > FEW && rows.length > FEW && <Button variant="ghost" className="nav-row few-more" onClick={() => setCount(FEW)}>{t.showFewer}</Button>}</>
}

/**
 * A project's conversations in their order; those a group handed out share one entry, at the place of the newest.
 * @returns {({ task: object } | { group: { id: string, name: string }, tasks: object[] })[]}
 */
export function gathered(tasks) {
  const entries = [], byGroup = new Map()
  for (const task of tasks) {
    const known = task.group && byGroup.get(task.group.id)
    if (known) known.tasks.push(task)
    else if (task.group) {
      const entry = { group: task.group, tasks: [task] }
      byGroup.set(task.group.id, entry)
      entries.push(entry)
    } else entries.push({ task })
  }
  return entries
}

/** The line of a group in a project. It opens by itself when one of its conversations is opened, and stays as the user leaves it. */
export function GroupedTasks({ group, count, t, wants, running, holdsCurrent, children }) {
  const [open, setOpen] = useState(holdsCurrent), [held, setHeld] = useState(holdsCurrent)
  // Opened in the same step, so the row is there for whoever looks for it.
  if (held !== holdsCurrent) {
    setHeld(holdsCurrent)
    if (holdsCurrent) setOpen(true)
  }
  return <div className="group-tasks">
    <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={open} aria-label={t.groupTasks(group.name, count)} onClick={() => setOpen(!open)}>
      <GroupFaceOf group={group} small /><span>{group.name}</span><FromGroup name={group.name} t={t.group} /><small className="group-tasks-count">{count}</small>
      {!open && (wants ? <small className="row-wants">{t.wantsYou}</small> : running && <WorkingLamp label={t.working} />)}
      <Icon name="chevronDown" size={12} className="project-chevron" />
    </Button>
    {open && <div className="project-chats">{children}</div>}
  </div>
}
