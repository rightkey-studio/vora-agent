/** How full the context of the conversation is, no larger than the icons beside it in the composer. It opens the tab that says the rest. */
import React, { useEffect, useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import './ring.css'

/** From here on the number is said, and the ring takes the colour of a warning. */
const NEAR = .8
/** How long a busy engine is let run before the count is read again. */
const SETTLE = 600
const words = { zh: percent => `上下文已用 ${percent}%`, en: percent => `${percent}% of the context used` }

/** @returns {number | null} The share of the model's window the last request left taken; null until something was counted. */
function useShare(chatId, visible) {
  const [found, setFound] = useState({ chatId, share: null })
  useEffect(() => {
    if (!visible || !chatId) return
    let live = true, timer
    const read = () => window.vora.request('partners/context/usage', { chatId }).then(({ usage }) => { if (live) setFound({ chatId, share: usage?.window ? Math.min(1, usage.used / usage.window) : null }) }, () => { /* It goes on showing what it did. */ })
    void read()
    const stop = window.vora.subscribe(event => {
      if (event.type !== 'chat-changed' || event.chatId !== chatId || ['delta', 'stream'].includes(event.kind)) return
      clearTimeout(timer)
      timer = setTimeout(read, SETTLE)
    })
    return () => { live = false; clearTimeout(timer); stop() }
  }, [chatId, visible])
  return found.chatId === chatId ? found.share : null
}

export function ContextRing({ chatId, visible, lang, onOpen }) {
  const share = useShare(chatId, visible)
  if (share === null) return null
  const percent = Math.round(share * 100), near = share >= NEAR, label = words[lang](percent)
  return <Tooltip label={label}><Button variant="ghost" className="context-ring" data-near={near || undefined} aria-label={label} onClick={onOpen}>
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><circle cx="8" cy="8" r="6.25" pathLength="100" strokeDasharray={`${percent} 100`} /></svg>{near && <span>{percent}%</span>}</Button></Tooltip>
}
