/**
 * What a partner does and what it said that the user has not seen, for the ball. The chat is read and judged as it is for
 * the companion on the desktop (companion/page/mind.mjs), so both tell the same.
 */
import { labels } from '../companion/page/labels.mjs'
import { createMind, readingTime } from '../companion/page/mind.mjs'

const SETTLE_MS = 120, WRITES_MS = 1500
/** Rows that hold the newest turns. */
const ROWS = 60
/** @typedef {{ state: 'idle' | 'thinking' | 'speaking', unread: number, peek: { key: string, text: string } | null }} News */
const QUIET = Object.freeze({ state: 'idle', unread: 0, peek: null })

/**
 * @param {object} options
 * @param {string} options.partnerId @param {'zh' | 'en'} options.lang
 * @param {(operation: string, payload: object) => Promise<object>} options.request
 * @param {(hear: (event: object) => void) => () => void} options.subscribe Events of the Host.
 * @returns {{ getSnapshot: () => News, subscribe: (notify: () => void) => () => void, look: (here: boolean) => void, levels: (id: string) => number[] | undefined, stop: () => void }}
 *   `look` tells whether the user has the chat before them, `levels` how loud a voice message in it is as it goes on.
 */
export function followPartner({ partnerId, lang, request, subscribe, clock = globalThis }) {
  const listeners = new Set(), told = new Set()
  let now = QUIET, chat = null, reading = false, again = false, soon = null, peeking = null, writing = null
  function set(patch) {
    if (Object.keys(patch).every(key => now[key] === patch[key])) return
    now = { ...now, ...patch }
    for (const notify of listeners) notify()
  }
  const act = () => set({ state: writing ? 'speaking' : chat && (chat.replying || chat.compacting || chat.work?.length) ? 'thinking' : 'idle' })
  const mind = createMind({ lang, clock, play() {}, once() {}, show(bubble, count) {
    set({ unread: count + (bubble?.kind === 'asked' ? 1 : 0) })
    const key = bubble && bubble.kind !== 'thinking' ? bubble.key : null
    if (key === (now.peek?.key ?? null)) return
    clock.clearTimeout(peeking)
    // Each is told once; what still waits after that is left to the number.
    if (!key || told.has(key)) return set({ peek: null })
    told.add(key)
    const peek = { key, text: bubble.text ?? labels[lang].voice }
    peeking = clock.setTimeout(() => set({ peek: null }), readingTime(peek.text))
    set({ peek })
  } })
  async function read() {
    if (reading) return void (again = true)
    reading = true
    again = false
    try { chat = await request('partners/chat', { chatId: partnerId, limit: ROWS }) }
    // The Host is away, or the partner is gone. It is read again when the Host is back.
    catch { chat = null }
    reading = false
    if (!chat?.replying) hush()
    mind.read(chat)
    act()
    if (again) schedule()
  }
  function schedule() { soon ??= clock.setTimeout(() => { soon = null; void read() }, SETTLE_MS) }
  function hush() { clock.clearTimeout(writing); writing = null }
  const unsubscribe = subscribe(event => {
    if (event.type === 'host.status') return event.state === 'ready' && schedule()
    if (event.chatId !== partnerId) return
    if (event.type === 'voice.message') return schedule()
    if (event.type !== 'chat-changed') return
    if (event.kind !== 'delta') return schedule()
    if (event.block !== 'text') return
    // It speaks as long as words keep coming.
    clock.clearTimeout(writing)
    writing = clock.setTimeout(() => { writing = null; act() }, WRITES_MS)
    act()
  })
  void read()
  return {
    getSnapshot: () => now,
    subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) },
    look: here => mind.look(here),
    levels: id => chat?.messages.find(row => row.id === id)?.voice?.levels,
    stop() { unsubscribe(); mind.dispose(); for (const timer of [soon, peeking, writing]) clock.clearTimeout(timer) },
  }
}
