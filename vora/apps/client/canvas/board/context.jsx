/** What every part of an open canvas shares. None of it changes while the canvas is open, so a node never redraws because of it. */
import { createContext, useContext, useRef, useSyncExternalStore } from 'react'

/**
 * @type {React.Context<{ document: object, actions: object, generator: object, uploads: object, cut: object, transfers: object, materials: object, pick: (link?: object | null, still?: boolean) => void, account: (place: 'credits' | 'plans') => void, lang: 'zh' | 'en', view: object, preferences: object, say: (kind: string, values?: object) => string,
 *   nameOf: (node: object) => string, copyWords: (words: string) => void, openMenu: (at: { x: number, y: number }, link?: object) => void }>}
 */
export const BoardContext = createContext(null)
export const useBoard = () => useContext(BoardContext)

/** Reads one part of a store. `select` has to answer the same value while nothing changed. */
export const usePart = (store, select) => useSyncExternalStore(store.subscribe, () => select(store.get ? store.get() : store.getSnapshot()))

/** Reads a value that is made anew each time, and answers the same one for as long as it says the same. */
export function useSame(store, make) {
  const held = useRef({})
  return usePart(store, state => {
    const next = make(state)
    const sign = JSON.stringify(next)
    if (sign !== held.current.sign) held.current = { sign, value: next }
    return held.current.value
  })
}
