/** A chip and the card it opens. The card is drawn at the root of the page, so that nothing around its chip cuts it off, and follows the chip as the canvas moves. */
import { Popover } from 'radix-ui'
import React, { useCallback, useRef, useState } from 'react'
import { MenuHighlight, Tooltip } from '../../../../../packages/ui/index.jsx'

const GAP = 8
const EDGE = 12

/**
 * The card of the `Popover.Root` around it. It opens upwards unless there is more room below, and keeps that side while its contents change.
 * @param {object} props Others go to `Popover.Content`.
 * @param {React.RefObject<HTMLElement>} props.anchor What the card stands at. It has the focus again once the card is closed from the keyboard or by a choice.
 * @param {boolean} [props.rows] Rows marked `data-menu-row` share one highlight.
 */
export function Sheet({ anchor, label, className = '', end = false, rows = false, children, ...props }) {
  const [side, setSide] = useState('top')
  const left = useRef(false)
  const measure = useCallback(card => {
    if (!card) return
    const at = anchor.current.getBoundingClientRect()
    const over = at.top - GAP - EDGE
    const under = window.innerHeight - at.bottom - GAP - EDGE
    setSide(over >= card.offsetHeight || over >= under ? 'top' : 'bottom')
  }, [anchor])
  return <Popover.Portal><Popover.Content ref={measure} className={'vora-pop board-sheet nodrag nopan nowheel nokey ' + className} side={side} align={end ? 'end' : 'start'} sideOffset={GAP} collisionPadding={EDGE}
    updatePositionStrategy="always" hideWhenDetached aria-label={label}
    onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus({ preventScroll: true }) }}
    // Over the opened-out editor the dialog holds back every wheel that is not its own.
    onWheel={event => event.stopPropagation()}
    onInteractOutside={() => { left.current = true }}
    onCloseAutoFocus={event => { event.preventDefault(); if (!left.current) anchor.current?.focus({ focusVisible: false }) }} {...props}>
    {rows && <MenuHighlight />}{children}</Popover.Content></Popover.Portal>
}

/** Asked for its contents only while the card is there. */
const Contents = ({ render, close }) => render(close)

/**
 * @param {object} props Others go to the chip.
 * @param {string} props.label What the card is about; also its chip's name.
 * @param {string} [props.value] What is chosen, read out after the name.
 * @param {React.ReactNode} props.face
 * @param {string} [props.hint] Tooltip of a chip that is only an icon.
 * @param {(close: () => void) => React.ReactNode} props.children
 */
export function Popup({ label, value, face, hint, chip = 'board-chip', sheet = '', end, rows, children, ...props }) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  return <Popover.Root open={open} onOpenChange={setOpen}><div className="board-anchor">
    <Tooltip label={hint}><Popover.Trigger asChild><button ref={button} type="button" className={chip} aria-label={value ? label + ': ' + value : label} {...props}>{face}</button></Popover.Trigger></Tooltip>
    <Sheet anchor={button} {...{ label, end, rows }} className={sheet}><Contents render={children} close={() => setOpen(false)} /></Sheet>
  </div></Popover.Root>
}
