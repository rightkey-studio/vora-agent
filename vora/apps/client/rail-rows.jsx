/** What keeps the sidebar's long lists short: faces instead of rows, and the first few of many. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Tooltip, WorkingLamp } from '../../packages/ui/index.jsx'
import { attachSideScroll } from '../../packages/ui/side-scroll.mjs'
import { Icon } from '../../packages/icons/index.jsx'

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
