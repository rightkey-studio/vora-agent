/**
 * A conversation shown beside or over the page: in a tab of the workspace, or in the small window. Each is drawn once, in an
 * element of its own that goes to whatever place holds it, so its words, its files and its scroll position move along.
 */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

/** @type {Map<string, { chatId: string, host: HTMLElement, holder: { lost: () => void }, place: 'tab' | 'window', visible: boolean }>} */
const seats = new Map()
const listeners = new Set()
let shown = []
function change(chatId, seat) {
  if (seat) seats.set(chatId, seat)
  else seats.delete(chatId)
  shown = [...seats.values()]
  for (const listener of listeners) listener()
}
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const useSeats = () => useSyncExternalStore(subscribe, () => shown)

/** The place that asks last has the conversation; the one that had it is told. */
function hold(chatId, slot, holder, place, visible) {
  const before = seats.get(chatId)
  const host = before?.host ?? Object.assign(document.createElement('div'), { className: 'preview-seat' })
  // Moved, not taken out and put back: that would lose the scroll position.
  if (host.isConnected && slot.moveBefore) slot.moveBefore(host, null)
  else slot.append(host)
  change(chatId, { chatId, host, holder, place, visible })
  before?.holder.lost()
  return () => {
    if (seats.get(chatId)?.holder !== holder) return
    change(chatId, null)
    host.remove()
  }
}

/** @param {object} props `onLost` is called when the conversation went to another place, or is no more. */
export function PreviewSlot({ chatId, place, visible, onLost }) {
  const slot = useRef(null)
  const lost = useRef(null)
  const holder = useRef({ lost: () => lost.current() })
  lost.current = onLost
  useLayoutEffect(() => hold(chatId, slot.current, holder.current, place, visible), [chatId])
  useLayoutEffect(() => {
    const seat = seats.get(chatId)
    if (seat?.holder === holder.current && seat.visible !== visible) change(chatId, { ...seat, visible })
  }, [chatId, visible])
  return <div ref={slot} className="preview-slot" />
}

/** Whether the conversation is in sight beside or over the page. */
export const usePreviewed = chatId => useSeats().some(seat => seat.chatId === chatId && seat.visible)

/** Closes the view of a conversation that is no more. */
export const dropPreview = chatId => seats.get(chatId)?.holder.lost()

/** Every conversation that has a place. `draw` gets its seat. */
export function Previews({ draw }) {
  return useSeats().map(seat => createPortal(draw({ ...seat, close: () => dropPreview(seat.chatId) }), seat.host, seat.chatId))
}

// It opens under the title of the page and ends above its composer, so both stay in reach.
const SIZE = { width: 420, height: 560 }, LEAST = { width: 340, height: 320 }
const EDGE = 12, BAND = 62, DOCK = 132, RIGHT = 28
const between = (least, value, most) => Math.max(least, Math.min(value, most))
function fit(box, room) {
  const width = between(LEAST.width, box.width, room.clientWidth - 2 * EDGE), height = between(LEAST.height, box.height, room.clientHeight - 2 * EDGE)
  return { width, height, left: between(EDGE, box.left, room.clientWidth - width - EDGE), top: between(EDGE, box.top, room.clientHeight - height - EDGE) }
}

/**
 * Makes `node` the small window while `on`. It has a size from the start: content that fits has no scroll position to keep. It is moved by its top and sized by its corner, and never leaves what it is placed in.
 * @param {{ current: HTMLElement | null }} node Holds a `.preview-corner`.
 * @param {{ on?: boolean, close: () => void }} options
 * @returns {object | undefined} Its place, as a style.
 */
export function useWindow(node, { on = true, close }) {
  const [box, setBox] = useState(null)
  const now = useRef({})
  now.current = { box, close }
  useLayoutEffect(() => {
    if (!on) return
    const room = node.current.offsetParent
    setBox(fit({ ...SIZE, height: Math.min(SIZE.height, room.clientHeight - BAND - DOCK), left: room.clientWidth - SIZE.width - RIGHT, top: BAND }, room))
    const watch = new ResizeObserver(() => setBox(old => old && fit(old, room)))
    watch.observe(room)
    return () => { watch.disconnect(); setBox(null) }
  }, [on])
  // What is drawn in the seat belongs to the shell in React's tree, so its events are heard on the element.
  useEffect(() => {
    if (!on) return
    const frame = node.current, room = frame.offsetParent
    function press(event) {
      const corner = event.target.closest('.preview-corner')
      if (event.button || !corner && (!event.target.closest('.task-heading') || event.target.closest('button'))) return
      event.preventDefault()
      const from = now.current.box, { clientX, clientY } = event
      frame.setPointerCapture(event.pointerId)
      function move(at) {
        const x = at.clientX - clientX, y = at.clientY - clientY
        setBox(fit(corner ? { ...from, width: Math.min(from.width + x, room.clientWidth - from.left - EDGE), height: Math.min(from.height + y, room.clientHeight - from.top - EDGE) }
          : { ...from, left: from.left + x, top: from.top + y }, room))
      }
      frame.addEventListener('pointermove', move)
      frame.addEventListener('lostpointercapture', () => frame.removeEventListener('pointermove', move), { once: true })
    }
    function key(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      event.preventDefault()
      now.current.close()
    }
    frame.addEventListener('pointerdown', press)
    frame.addEventListener('keydown', key)
    return () => { frame.removeEventListener('pointerdown', press); frame.removeEventListener('keydown', key) }
  }, [on])
  return on ? box ?? { ...SIZE, visibility: 'hidden' } : undefined
}

/** One conversation in the small window over the app. */
export function PreviewWindow({ chatId, label, close }) {
  const node = useRef(null)
  const style = useWindow(node, { close }), placed = style.visibility !== 'hidden'
  useEffect(() => { if (placed) node.current.focus({ preventScroll: true }) }, [chatId, placed])
  return <section ref={node} className="preview-window" role="dialog" tabIndex={-1} aria-label={label} style={style}>
    <PreviewSlot chatId={chatId} place="window" visible onLost={close} />
    <i className="preview-corner" aria-hidden="true" />
  </section>
}
