/**
 * The ball at the lower right of the window: the way to a partner's chat from every page that is not a conversation, at one
 * place (DESIGN.md §7.8). Hidden, it is pushed out over the edge of the window until the pointer comes for it.
 */
import React, { forwardRef, useEffect, useRef, useState } from 'react'
import { Button, ContextMenu, Tooltip } from '../../../packages/ui/index.jsx'
import { SignalOrb } from '../../../packages/ui/orb.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { labels } from './labels.mjs'
import { SIZES, orbProps } from './look.mjs'
import './orb.css'

/** The ball as set, with the partner's face in it when that is wanted. */
export const PartnerBall = forwardRef(function PartnerBall({ preferences, partner, ...props }, ref) {
  return <SignalOrb ref={ref} {...orbProps(preferences)} {...props}>
    {preferences.orb.face !== 'none' && partner && <span className="orb-face" aria-hidden="true"><PartnerAvatar partner={partner} /></span>}
  </SignalOrb>
})

/** How long the pointer may be away before a hidden ball goes back: on its way from the edge to the ball it leaves both. */
const LEAVE_MS = 260

/**
 * @param {object} props
 * @param {object} props.partner Whose chat it opens. @param {object} props.doing Answer of `useBallPartner`.
 * @param {boolean} props.open Whether the chat's window is open. @param {number} props.bottom How far it is from the lower edge.
 * @param {() => void} props.press Opens or closes the chat. @param {(on: boolean) => void} props.show Keeps it in sight, or hides it.
 * @param {() => void} props.settings
 */
export function Ball({ preferences, partner, doing, open, bottom, press, show, settings }) {
  const { orb, lang } = preferences, t = labels[lang], { state, level, unread, peek } = doing, label = open ? t.close : t.talk(partner.name)
  // Hidden, it comes out while the pointer is at the edge, the keyboard is on it, or its menu or window is open.
  const [near, setNear] = useState(false), [menu, setMenu] = useState(false), leaving = useRef(null)
  const out = orb.on || near || menu || open
  const come = () => { clearTimeout(leaving.current); setNear(true) }
  const go = () => { clearTimeout(leaving.current); leaving.current = setTimeout(() => setNear(false), LEAVE_MS) }
  useEffect(() => () => clearTimeout(leaving.current), [])
  // Pressed away, it goes at once, though the pointer still lies on it.
  const turn = () => { clearTimeout(leaving.current); setNear(false); show(!orb.on) }
  return <div className="orb-ball" data-out={out || undefined} data-shown={orb.on || undefined} data-news={unread > 0 || undefined} style={{ '--ball': SIZES[orb.size] + 'px', bottom }}
    onPointerEnter={come} onPointerMove={() => { if (!near) come() }} onPointerLeave={go}>
    {!orb.on && <i className="orb-edge" aria-hidden="true" />}
    <ContextMenu onOpenChange={setMenu} items={[{ label: open ? t.close : t.open, onSelect: press }, { separator: true }, { label: orb.on ? t.hideBall : t.showBall, onSelect: turn }, { label: t.settings, onSelect: settings }]}>
      <div className="orb-ball-in">
        {peek && !open && orb.on && <button type="button" key={peek.key} className="orb-peek" onClick={press}><b>{partner.name}</b><span>{peek.text}</span></button>}
        <Tooltip label={label} side="left"><PartnerBall id="orb" {...{ preferences, partner, level }} size={SIZES[orb.size]} state={out ? state : 'idle'} paused={!out || orbProps(preferences).paused} onClick={press}
          onFocus={event => { if (event.target.matches(':focus-visible')) come() }} onBlur={go}
          onKeyDown={event => { if (event.key === 'Escape' && open) { event.preventDefault(); press() } }} aria-label={label + (unread && !open ? t.unread(unread) : '')} aria-expanded={open} /></Tooltip>
        {unread > 0 && !open && <span key={unread} className="orb-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
        {/* Beside an open window a cross would read as closing it. */}
        {!open && <Tooltip label={orb.on ? t.hide : t.pin} side="top"><Button size="icon" className="orb-act" aria-label={orb.on ? t.hideBall : t.pinBall} onClick={turn}><Icon name={orb.on ? 'close' : 'pin'} size={12} /></Button></Tooltip>}
      </div></ContextMenu>
  </div>
}
