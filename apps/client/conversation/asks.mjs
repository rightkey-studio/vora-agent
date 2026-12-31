/** What waits for the user, together with what was just answered here: that keeps its place for a moment and says how it went. */
import { useEffect, useMemo, useRef, useState } from 'react'

/** Milliseconds the outcome stands in the card before the card goes. */
const HOLD = 1100

/**
 * @template {{ id: string }} Row
 * @param {Row[]} waiting What waits now.
 * @param {string} scope The conversation they belong to; what was answered in another one is not shown.
 * @returns {{ asks: { row: Row, busy: boolean, outcome?: string }[], settling: Set<string>, settle: (row: Row, outcome: string, send: () => Promise<unknown>) => Promise<void> }}
 *   `settle` answers and rejects as `send` does, after which the row can be answered again. `settling` are the IDs whose card still says how it went.
 */
export function useAsks(waiting, scope) {
  const [given, setGiven] = useState(() => new Map()), sending = useRef(new Set())
  const gone = [...given.values()].filter(({ row }) => !waiting.some(({ id }) => id === row.id)), names = gone.map(({ row }) => row.id).join('\n')
  useEffect(() => {
    if (!names) return
    const over = new Set(names.split('\n')), timer = setTimeout(() => setGiven(old => new Map([...old].filter(([id]) => !over.has(id)))), HOLD)
    return () => clearTimeout(timer)
  }, [names])
  const mine = gone.filter(ask => ask.scope === scope)
  const settling = useMemo(() => new Set(names ? names.split('\n') : []), [names])
  async function settle(row, outcome, send) {
    // A second press may come before the page is drawn again.
    if (sending.current.has(row.id)) return
    sending.current.add(row.id)
    setGiven(old => new Map(old).set(row.id, { row, outcome, scope }))
    try { await send() } catch (error) {
      sending.current.delete(row.id)
      setGiven(old => { const next = new Map(old); next.delete(row.id); return next })
      throw error
    }
  }
  return { asks: [...mine.map(({ row, outcome }) => ({ row, busy: true, outcome })), ...waiting.map(row => ({ row, busy: given.has(row.id) }))], settling, settle }
}
