/** The question mark whose card shows, in a small looping sketch, what a sentence alone would not get across (DESIGN.md §6.6). */
import React, { useEffect, useState } from 'react'
import { HoverCard } from 'radix-ui'
import { Icon } from '../icons/index.jsx'
import './guide.css'

const STEP = 1800

function Sketch({ steps, children }) {
  const [at, setAt] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setAt(now => (now + 1) % steps.length), STEP)
    return () => clearInterval(timer)
  }, [steps.length])
  const [state, words] = steps[at]
  return <div className="vora-guide-sketch" aria-hidden="true">{children(state)}<span className="vora-guide-step">{words}</span></div>
}

/**
 * Hovering or focusing the mark opens the card, which stays while the pointer is on it. Escape closes the card alone.
 * @param {object} props `title` names the setting and `text` explains it; `steps` are the states the sketch loops
 * through, each with the words on its chip, and `children(state)` draws one. A sketch moves by CSS transitions from one
 * state to the next, so it never starts over.
 */
export function Guide({ title, text, steps, children }) {
  return <HoverCard.Root openDelay={200} closeDelay={120}>
    <HoverCard.Trigger asChild><button type="button" className="vora-button vora-help" data-variant="ghost" data-size="icon" aria-label={title} aria-description={text}>
      <Icon name="help" size={14} /></button></HoverCard.Trigger>
    <HoverCard.Portal><HoverCard.Content className="vora-pop vora-guide" side="top" align="start" alignOffset={-20} sideOffset={8} collisionPadding={16}>
      <Sketch steps={steps}>{children}</Sketch>
      <strong>{title}</strong>
      <p>{text}</p>
    </HoverCard.Content></HoverCard.Portal>
  </HoverCard.Root>
}
