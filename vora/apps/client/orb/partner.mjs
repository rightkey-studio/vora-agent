/** The partner of the ball, live: what it does, how loud it is, and what the user has not seen of its chat. */
import { useEffect, useSyncExternalStore } from 'react'
import { calls, useCall } from '../call/store.mjs'
import { hearing } from '../voice/hearing.mjs'
import { player } from '../voice/player.mjs'
import { followPartner } from './news.mjs'

/** Those who had the ball stay followed, so that a number is still there when the ball is theirs again. */
const followed = new Map()
function newsOf(partnerId, lang) {
  const key = lang + ':' + partnerId
  if (!followed.has(key)) {
    // Another language: the words of the old one are not shown again.
    for (const [other, news] of followed) if (!other.startsWith(lang + ':')) { news.stop(); followed.delete(other) }
    followed.set(key, followPartner({ partnerId, lang, request: window.vora.request, subscribe: window.vora.subscribe }))
  }
  return followed.get(key)
}
const NOBODY = { getSnapshot: () => null, subscribe: () => () => {}, look() {} }

/**
 * @param {string | undefined} partnerId @param {boolean} here Whether its chat is before the user. @param {'zh' | 'en'} lang
 * @returns {{ state: 'idle' | 'listening' | 'thinking' | 'speaking', level: (() => number) | undefined, unread: number, peek: { key: string, text: string } | null }}
 */
export function useBallPartner(partnerId, here, lang) {
  const news = partnerId ? newsOf(partnerId, lang) : NOBODY
  const { state, unread, peek } = useSyncExternalStore(news.subscribe, news.getSnapshot) ?? { state: 'idle', unread: 0, peek: null }
  useEffect(() => { news.look(here); return () => news.look(false) }, [news, here])
  const call = useCall(), ear = useSyncExternalStore(hearing.subscribe, hearing.getSnapshot)
  const { owner, playing } = useSyncExternalStore(player.subscribe, player.getSnapshot)
  const levels = playing && partnerId ? news.levels(owner) : undefined
  const now = call?.partner.id === partnerId && call?.state === 'talking' ? { state: call.speaking ? 'speaking' : 'listening', level: calls.level }
    : ear ? { state: 'listening', level: ear }
      : levels ? { state: 'speaking', level: () => levels[Math.min(levels.length - 1, Math.floor(player.getSnapshot().at * levels.length))] ?? 0 }
        : { state, level: undefined }
  return { ...now, unread, peek }
}
