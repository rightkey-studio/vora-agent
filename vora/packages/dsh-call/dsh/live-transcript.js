import { useEffect, useState } from 'react'

// How long the last words stay up once nobody is speaking or about to.
const LINGER_MS = 5000
const ONGOING = new Set(['listening', 'thinking', 'answerStart'])

// The live transcript as the bubble shows it: there while someone speaks or a reply
// is coming, then for a moment more, so a finished reply does not hang over the character.
export function useLiveTranscript(state) {
  const text = state.transcript || '', ongoing = ONGOING.has(state.activity)
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    setExpired(false)
    if (!text || ongoing) return
    const timer = setTimeout(() => setExpired(true), LINGER_MS)
    return () => clearTimeout(timer)
  }, [text, ongoing])
  return expired ? '' : text
}
