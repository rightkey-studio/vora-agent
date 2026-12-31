/**
 * A conversation shown beside or over the page: in a tab of the workspace, or in the small window. Each is drawn once, in an
 * element of its own that goes to whatever place holds it, so its words, its files and its scroll position move along.
 */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { EDGE, SIDES, fit, pull, readBox } from './window.mjs'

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
const SIZE = { width: 420, height: 560 }
const BAND = 62, DOCK = 132, RIGHT = 28

/** What a small window is sized by, along its edge. */
export const WindowSides = () => SIDES.map(side => <i key={side} className="preview-side" data-side={side} aria-hidden="true" />)

/**
 * Makes `node` the small window while `on`. It has a size from the start: content that fits has no scroll position to keep. It is moved by its top, sized by every side, and never leaves what it is placed in.
 * @param {{ current: HTMLElement | null }} node Holds `WindowSides`.
 * @param {{ on?: boolean, close: () => void, above?: number, kept?: string }} options `above` lets it open that far over the lower edge instead of under
 *   the title; `kept` names the stored place it was last left in, which goes first.
 * @returns {{ width: number, height: number, right: number, bottom: number } | undefined} Its place; undefined while it is off or not placed yet.
 */
export function useWindow(node, { on = true, close, above, kept }) {
  const [box, setBox] = useState(null)
  const now = useRef({})
  now.current = { box, close }
  useLayoutEffect(() => {
    if (!on) return
    const room = node.current.offsetParent
    const height = Math.min(SIZE.height, room.clientHeight - (above === undefined ? BAND + DOCK : above + EDGE))
    setBox(fit(kept && readBox(localStorage.getItem(kept)) || { ...SIZE, height, right: above === undefined ? RIGHT : 24, bottom: above ?? room.clientHeight - BAND - height }, room))
    const watch = new ResizeObserver(() => setBox(old => old && fit(old, room)))
    watch.observe(room)
    return () => watch.disconnect()
  }, [on, above])
  useEffect(() => on ? () => setBox(null) : undefined, [on])
  // What is drawn in the seat belongs to the shell in React's tree, so its events are heard on the element.
  useEffect(() => {
    if (!on) return
    const frame = node.current, room = frame.offsetParent
    function press(event) {
      const side = event.target.closest('.preview-side')?.dataset.side
      if (event.button || !side && (!event.target.closest('.task-heading') || event.target.closest('button'))) return
      event.preventDefault()
      const from = now.current.box, { clientX, clientY } = event
      frame.setPointerCapture(event.pointerId)
      frame.dataset.held = side ?? 'move'
      function move(at) {
        const x = at.clientX - clientX, y = at.clientY - clientY
        setBox(side ? pull(from, side, x, y, room) : fit({ ...from, right: from.right - x, bottom: from.bottom - y }, room))
      }
      frame.addEventListener('pointermove', move)
      frame.addEventListener('lostpointercapture', () => {
        frame.removeEventListener('pointermove', move)
        delete frame.dataset.held
        if (kept && now.current.box !== from) localStorage.setItem(kept, JSON.stringify(now.current.box))
      }, { once: true })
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
  return on && box || undefined
}

/** Until it is placed a window is there to be measured, and not to be seen. What opens in it can take the keyboard already. */
export const UNPLACED = Object.freeze({ ...SIZE, opacity: 0 })

/** One conversation in the small window over the app. */
export function PreviewWindow({ chatId, label, close }) {
  const node = useRef(null)
  const place = useWindow(node, { close }), placed = Boolean(place)
  useEffect(() => { if (placed) node.current.focus({ preventScroll: true }) }, [chatId, placed])
  return <section ref={node} className="preview-window" role="dialog" tabIndex={-1} aria-label={label} style={place ?? UNPLACED}>
    <PreviewSlot chatId={chatId} place="window" visible onLost={close} />
    <WindowSides />
  </section>
}
