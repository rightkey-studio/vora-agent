/** Carrying a card with the pointer: it follows as a picture of itself, while the list shows where it would come to stand. */
import { useEffect, useRef, useState } from 'react'

const START = 5, EDGE = 48, STEP = 14

/**
 * @param {{ current: HTMLElement | null }} root Holds the columns (`data-column`) and their cards (`data-id`).
 * @param {(task: object) => string[]} allowedFor
 * @param {(task: object, to: { column: string, before: string | null }) => void} onPut
 */
export function useLift(root, allowedFor, onPut) {
  const [drag, setDrag] = useState(null)
  const stop = useRef(null)
  useEffect(() => () => stop.current?.(), [])
  function lift(event, task) {
    if (event.button || event.pointerType === 'touch' || event.target.closest('button:not(.tb-cover)')) return
    const card = event.currentTarget, box = card.getBoundingClientRect(), { clientX, clientY } = event, allowed = allowedFor(task)
    if (!allowed.length) return
    const room = card.closest('.tb-room')
    let ghost, to, at, frame
    const within = (node, x, y) => { const area = node.getBoundingClientRect(); return x >= area.left && x < area.right && y >= area.top && y < area.bottom }
    function aim() {
      const [x, y] = at
      const over = [...root.current.querySelectorAll('[data-column]')].find(node => within(node, x, y))?.dataset.column
      // Over a column that does not take it, it stands where it was.
      const column = allowed.includes(over) ? over : null
      const before = column === task.column ? [...root.current.querySelectorAll(`[data-column=${column}] .tb-card:not([data-held])`)].find(node => { const area = node.getBoundingClientRect(); return y < area.top + area.height / 2 })?.dataset.id ?? null : null
      if (!to || to.column !== column || to.before !== before) setDrag({ task, allowed, to: to = { column, before } })
    }
    function scroll() {
      const area = room.getBoundingClientRect(), y = at[1]
      const by = y < area.top + EDGE ? -STEP : y > area.bottom - EDGE ? STEP : 0
      if (by && at[0] >= area.left && at[0] < area.right) { room.scrollTop += by; aim() }
      frame = requestAnimationFrame(scroll)
    }
    function move(event) {
      at = [event.clientX, event.clientY]
      const [x, y] = [at[0] - clientX, at[1] - clientY]
      if (!ghost) {
        if (Math.hypot(x, y) < START) return
        ghost = card.cloneNode(true)
        ghost.classList.add('tb-ghost')
        ghost.setAttribute('aria-hidden', 'true')
        ghost.style.width = box.width + 'px'
        document.body.append(ghost)
        document.body.style.cursor = 'grabbing'
        frame = requestAnimationFrame(scroll)
      }
      ghost.style.translate = `${box.left + x}px ${box.top + y}px`
      aim()
    }
    function end(event) {
      cancelAnimationFrame(frame)
      for (const [type, listener] of heard) removeEventListener(type, listener, true)
      stop.current = null
      if (!ghost) return
      ghost.remove()
      document.body.style.cursor = ''
      setDrag(null)
      // The press that carried a card is not also a press on it.
      const swallow = click => { click.stopPropagation(); click.preventDefault() }
      addEventListener('click', swallow, true)
      setTimeout(() => removeEventListener('click', swallow, true))
      if (event?.type === 'pointerup' && to.column) onPut(task, to)
    }
    function key(event) {
      if (event.key !== 'Escape' || !ghost) return
      event.preventDefault()
      event.stopPropagation()
      end()
    }
    const heard = [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['blur', event => { if (event.target === window) end() }], ['keydown', key]]
    for (const [type, listener] of heard) addEventListener(type, listener, true)
    stop.current = end
  }
  return [drag, lift]
}
