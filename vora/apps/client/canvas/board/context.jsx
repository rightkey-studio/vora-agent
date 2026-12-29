/** What every part of an open canvas shares. None of it changes while the canvas is open, so a node never redraws because of it. */
import { createContext, useContext, useSyncExternalStore } from 'react'

/**
 * @type {React.Context<{ document: object, actions: object, generator: object, uploads: object, transfers: object, materials: object, pick: (link?: object | null, still?: boolean) => void, account: (place: 'credits' | 'plans') => void, lang: 'zh' | 'en', view: object, preferences: object, say: (kind: string, values?: object) => string,
 *   nameOf: (node: object) => string, copyWords: (words: string) => void, openMenu: (at: { x: number, y: number }, link?: object) => void }>}
 */
export const BoardContext = createContext(null)
export const useBoard = () => useContext(BoardContext)

/** Reads one part of a store. `select` has to answer the same value while nothing changed. */
export const usePart = (store, select) => useSyncExternalStore(store.subscribe, () => select(store.get ? store.get() : store.getSnapshot()))
