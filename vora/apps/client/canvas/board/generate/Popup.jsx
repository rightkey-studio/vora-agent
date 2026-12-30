/** A chip and the card it opens. The card stays part of the panel, so it moves with its node and leaves the screen with it. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MenuHighlight, Tooltip } from '../../../../../packages/ui/index.jsx'

const GAP = 16
const LEAST = 160

/** A card above its positioning container, or below it where there is more room. Rows marked `data-menu-row` share one highlight. */
export function Sheet({ label, className = '', end = false, rows = false, children, ...props }) {
  const sheet = useRef(null)
  useLayoutEffect(() => {
    const element = sheet.current
    // Narrow composers position the sheet against the entire input instead of the chip.
    const anchor = (element.offsetParent ?? element.parentElement).getBoundingClientRect()
    const frame = (element.closest('.board-editor-stage') ?? element.closest('.board-frame')).getBoundingClientRect()
    const over = anchor.top - frame.top - GAP
    const under = frame.bottom - anchor.bottom - GAP
    const up = over >= element.offsetHeight || over >= under
    element.dataset.side = up ? 'top' : 'bottom'
    element.style.setProperty('--room', Math.max(LEAST, up ? over : under) + 'px')
  }, [])
  return <div ref={sheet} className={'board-sheet nowheel ' + className} data-end={end || undefined} role="dialog" aria-label={label} {...props}>{rows && <MenuHighlight />}{children}</div>
}

/** Calls `close` for a press outside the element. Lists drawn at the page's end by a control inside it count as inside. */
export function useOutside(element, open, close) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!open) return
    const away = event => { if (!element.current?.contains(event.target) && !event.target.closest?.('[data-radix-popper-content-wrapper]')) latest.current() }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [element, open])
}

/**
 * @param {object} props
 * @param {string} props.label What the card is about; also its chip's name.
 * @param {string} [props.value] What is chosen, read out after the name.
 * @param {React.ReactNode} props.face
 * @param {string} [props.hint] Tooltip of a chip that is only an icon.
 * @param {(close: () => void) => React.ReactNode} props.children
 */
export function Popup({ label, value, face, hint, chip = 'board-chip', sheet = '', end, disabled, rows, children }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const close = () => { setOpen(false); root.current?.querySelector('button')?.focus({ focusVisible: false }) }
  useOutside(root, open, () => setOpen(false))
  return <div ref={root} className="board-anchor" onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() } }}>
    <Tooltip label={hint}><button type="button" className={chip} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-label={value ? label + ': ' + value : label} onClick={() => setOpen(old => !old)}>{face}</button></Tooltip>
    {open && <Sheet {...{ label, end, rows }} className={sheet}>{children(close)}</Sheet>}
  </div>
}
