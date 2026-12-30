/** A new partner greets the user who looks at its chat (packages/partners/core/greeting): here it is told that they do. */
import { useEffect, useRef } from 'react'

/**
 * @param {object} props
 * @param {object | null} props.chat As the Host tells it.
 * @param {boolean} props.here Whether the user looks at the chat, with nothing over it.
 * @param {(error: Error) => void} props.report
 * @returns {boolean} Whether it writes its greeting now.
 */
export function useGreeting({ chat, here, lang, report }) {
  const chatId = chat?.partner?.id, asked = useRef(null)
  const due = here && chat?.greeting === 'due'
  useEffect(() => {
    if (!due || asked.current === chatId) return
    asked.current = chatId
    window.vora.request('partners/greet', { chatId, lang }).catch(error => { asked.current = null; report(error) })
  }, [due, chatId])
  return due || chat?.greeting === 'writing'
}
