/** The question mark whose card shows, in a small looping sketch, what a sentence alone would not get across, or says what something from outside is (DESIGN.md §6.6). */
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

/** The mark and its card. A press opens it at once, which also serves a finger; it stays while the pointer is on it. Escape closes the card alone. */
function Mark({ label, text, className = '', children }) {
  const [open, setOpen] = useState(false)
  return <HoverCard.Root open={open} onOpenChange={setOpen} openDelay={200} closeDelay={120}>
    <HoverCard.Trigger asChild><button type="button" className="vora-button vora-help" data-variant="ghost" data-size="icon" aria-label={label} aria-description={text} onClick={() => setOpen(true)}>
      <Icon name="help" size={14} /></button></HoverCard.Trigger>
    <HoverCard.Portal><HoverCard.Content className={`vora-pop vora-guide ${className}`} side="top" align="start" alignOffset={-20} sideOffset={8} collisionPadding={16}>{children}</HoverCard.Content></HoverCard.Portal>
  </HoverCard.Root>
}

/**
 * @param {object} props `title` names the setting and `text` explains it; `steps` are the states the sketch loops
 * through, each with the words on its chip, and `children(state)` draws one. A sketch moves by CSS transitions from one
 * state to the next, so it never starts over.
 */
export function Guide({ title, text, steps, children }) {
  return <Mark label={title} text={text}>
    <Sketch steps={steps}>{children}</Sketch>
    <strong>{title}</strong>
    <p>{text}</p>
  </Mark>
}

/**
 * What something from outside Vora is and on what terms it runs, with where to read more.
 * @param {object} props `label` is the mark's own name; `paragraphs` are its few sentences, `facts` short words that stand
 * before the links, `links` are `[label, address]`, and `onOpen(address)` opens one in the user's browser.
 */
export function About({ title, label, paragraphs, facts = [], links, onOpen }) {
  return <Mark label={label} text={paragraphs.join(' ')} className="vora-about">
    <strong>{title}</strong>
    {paragraphs.map(text => <p key={text}>{text}</p>)}
    <p className="vora-about-more">{facts.map(fact => <span key={fact}>{fact}</span>)}
      {links.map(([name, href]) => <a key={href} href={href} onClick={event => { event.preventDefault(); onOpen(href) }}>{name}</a>)}</p>
  </Mark>
}
