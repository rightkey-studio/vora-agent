/**
 * What the companion shows of Vora's own chat. The chat is folded by the code of the chat page (`talk/rows.mjs`), so
 * the bubble over her head never says anything else than the page does.
 */
import { displayRow } from '../../../../packages/client-api/tool-details.mjs'
import { buildTimeline } from '../../../../packages/partners/ui/timeline.js'
import { fileName, mediaAlone, mediaKind } from '../../conversation/pictures.mjs'
import { foldLists } from '../../conversation/step-list.mjs'
import { foldWork, withoutModelNotes, workItem } from '../../conversation/work-rows.mjs'
import { plain } from '../../groups/state.mjs'
import { talkRows, toolAtWork } from '../../talk/rows.mjs'
import { explain } from '../../voice/reasons.mjs'
import { labels } from './labels.mjs'

const SHORTEST_MS = 5000
const LONGEST_MS = 9000
const PER_LETTER_MS = 90
/** What the bubble has room for; the time to read it is counted by no more than that. */
const ROOM = 90
const MOUTH_MS = 110

/** What waits for the user, in a few words. */
function askedOf({ interactions, requests = [] }, t) {
  const [first] = interactions
  if (first?.kind === 'approval') return { key: first.id, text: t.approval }
  if (first) return { key: first.id, text: plain(first.questions?.[0]?.question ?? '') || t.question }
  return requests[0] ? { key: requests[0].id, text: t.request } : null
}

function wordsOf(row, t) {
  const files = names => t.files(names.join(t === labels.zh ? '、' : ', '))
  if (row.kind === 'said') {
    const media = mediaAlone(row.text)
    if (!media) return plain(row.text)
    return media.some(address => ['video', 'audio'].includes(mediaKind(address))) ? files(media.map(fileName)) : t.pictures(media.length)
  }
  if (row.kind === 'pictures') return t.pictures(row.images.length)
  return files(row.files.map(file => file.name))
}

/** One thing she said. A voice message is told as one, never by its words, unless its sound could not be made. */
function lineOf(row, t, at) {
  const line = { key: row.key, at: row.at ?? at, text: wordsOf(row, t) }
  const voice = row.message?.content.spoken && row.message.voice
  if (!voice || voice.phase === 'failed') return line
  // Once the model is there it can be heard, which is news again.
  if (voice.phase !== 'ready') return { ...line, key: row.key + ':model', text: t.voice }
  const { seconds, levels, heard } = voice
  return { ...line, text: t.voice, voice: { id: row.message.id, seconds, levels, heard } }
}

/**
 * @param {object} chat Answer of `partners/chat`.
 * @returns {{ said: { key: string, at: number, text: string, voice?: object }[], mine: string | null, failed: string | null, asked: object | null, doing: object | null }}
 *   `mine` and `failed` name the newest message of the user and the newest failure after it. `doing` is there while
 *   she thinks or works, with the tool in her hands.
 */
export function readChat(chat, lang) {
  const t = labels[lang]
  const messages = foldWork(withoutModelNotes(chat.messages), chat.work)
  const items = foldLists(buildTimeline(messages.map(displayRow)))
  const { rows, use, coming } = talkRows({ items, inputs: [], paused: false, sending: [], live: chat.replying, interactions: [], lang })
  const said = rows.filter(row => ['said', 'pictures', 'files'].includes(row.kind)).map(row => lineOf(row, t, chat.messages.at(-1).createdAt)).filter(row => row.text)
  const last = rows.findLastIndex(row => row.kind === 'mine')
  const failed = rows.slice(last + 1).findLast(row => row.kind === 'other' && row.item.kind === 'error')
  const [task] = chat.work ?? []
  const busy = chat.replying || Boolean(task) || Boolean(chat.compacting) || Boolean(coming)
  const work = !chat.replying && task?.steps && workItem(task.id, task.steps.map(displayRow))
  const tool = work ? toolAtWork([work], lang) : use
  return {
    said, mine: rows[last]?.key ?? null, failed: failed?.key ?? null, asked: askedOf(chat, t),
    doing: busy ? { icon: coming ? null : tool?.icon ?? null, label: chat.compacting ? t.recalling : coming ? t.speaking : tool?.label ?? null } : null,
  }
}

/** How long a bubble stays: long enough to read it. */
export const readingTime = text => Math.min(LONGEST_MS, Math.max(SHORTEST_MS, 1400 + Math.min(text.length, ROOM) * PER_LETTER_MS))

/**
 * Decides what is over her head now, and what she does with her face. She tells of what the user has not seen: while the
 * user is in the chat (`here`) she says nothing. What was told and not looked at yet is left as a number.
 * @param {object} options
 * @param {(bubble: { kind: 'thinking' | 'said' | 'voice' | 'asked' | 'failed', key: string, text?: string, icon?: string | null, voice?: object } | null, count: number) => void} options.show
 *   `count` is how many messages wait. `voice` has the sound's `id`, `seconds` and `levels`, whether it is `playing`, and how far it is (`at`, from 0 to 1).
 * @param {(clip: 'idle' | 'talk' | 'smile' | 'question' | 'sad') => void} options.play The clip that goes with it.
 * @param {(clip: string) => void} options.once
 */
export function createMind({ show, play, once, lang = 'zh', clock = globalThis }) {
  let known = null
  let state = null
  let here = false
  /** What she said since the user last looked, oldest first. */
  let news = []
  /** The words over her head, for as long as it takes to read them. `own` are not from the chat. */
  let line = null
  /** The voice message the user pressed, until it is over. */
  let sound = null
  let timers = []
  let held = false
  let dismissed = null

  const stop = () => { for (const timer of timers) clock.clearTimeout(timer); timers = [] }
  const after = (ms, run) => timers.push(clock.setTimeout(run, ms))

  function finish() {
    if (held) return void (line.over = true)
    line = null
    update()
  }
  function tell(next) {
    stop()
    line = { ...next, over: false, started: false, mouth: true }
  }
  /** Its time runs from when it is seen: a voice message that plays goes first. */
  function start() {
    line.started = true
    const time = line.time ?? readingTime(line.text)
    after(Math.min(time - 800, Math.min(line.text.length, ROOM) * MOUTH_MS), () => { line.mouth = false; update() })
    after(time, finish)
  }
  /** The user has seen it all. */
  function clear() {
    news = []
    sound = null
    if (line?.own) return
    stop()
    line = null
  }
  function update() {
    const present = (bubble, clip) => { show(bubble, here ? 0 : news.length); play(clip) }
    // A question stands before everything else until it is answered; her words before the next thing she does.
    const asked = !here && state?.asked
    if (asked) return present({ kind: 'asked', key: asked.key, text: asked.text }, 'question')
    const voiced = (sound && news.find(row => row.voice?.id === sound.id)) ?? news.find(row => row.voice)
    const bubble = () => ({ kind: 'voice', key: voiced.key, voice: { ...voiced.voice, playing: false, at: 0, ...sound?.id === voiced.voice.id && { playing: sound.playing, at: sound.at } } })
    if (voiced && sound?.playing) return present(bubble(), 'talk')
    if (line) {
      if (!line.started) start()
      return present({ kind: 'said', key: line.key, text: line.text }, line.mouth ? 'talk' : 'smile')
    }
    if (here) return present(null, 'idle')
    if (voiced) return present(bubble(), 'idle')
    if (state?.doing) return present({ kind: 'thinking', key: 'thinking', icon: state.doing.icon, text: state.doing.label }, 'idle')
    if (state?.failed && state.failed !== dismissed) return present({ kind: 'failed', key: state.failed, text: labels[lang].failed }, 'sad')
    present(null, 'idle')
  }

  return {
    /** @param {object | null} chat Answer of `partners/chat`; null while Vora cannot be reached. */
    read(chat) {
      if (!chat) {
        state = null
        return update()
      }
      const before = state
      state = readChat(chat, lang)
      // What was said before she came to the desktop is no news, and neither is an older failure.
      if (!known) {
        known = new Set(state.said.map(row => row.key))
        dismissed = state.failed
      }
      if (before && state.mine && state.mine !== before.mine) {
        // The user went on, here or on the phone: what was left to tell was seen there.
        clear()
        once('acknowledge')
      }
      // Only the newest rows are read: a message that is not among them any more is gone if it is not simply older.
      const said = new Map(state.said.map(row => [row.key, row])), from = chat.messages[0]?.createdAt ?? 0
      news = news.map(row => said.get(row.key) ?? row).filter(row => (said.has(row.key) || row.at < from) && (!row.voice?.heard || row.voice.id === sound?.id))
      const fresh = state.said.filter(row => !known.has(row.key) && !row.voice?.heard)
      for (const row of state.said) known.add(row.key)
      if (here) {
        dismissed = state.failed
        if (fresh.length) once('smile')
      } else {
        news.push(...fresh)
        const words = fresh.findLast(row => !row.voice)
        if (words) tell(words)
      }
      if (line && !line.own && !news.some(row => row.key === line.key)) {
        stop()
        line = null
      }
      update()
    },
    /** @param {boolean} on Whether the user is in Vora's chat now. */
    look(on) {
      here = on
      if (on) {
        clear()
        dismissed = state?.failed ?? null
      }
      update()
    },
    /** Says something that is not from the chat, for `time` milliseconds. */
    say(key, text, time) {
      tell({ key, text, time, own: true })
      update()
    },
    /** @param {{ id: string, playing?: boolean, at?: number, done?: boolean, error?: string }} now How the voice message plays that the user pressed. */
    hear({ id, playing, at, done, error }) {
      if (error) return this.say('sound', explain(lang, error))
      if (!news.some(row => row.voice?.id === id)) return
      if (!done) sound = { id, playing, at }
      else {
        // One that never began to sound is still to be heard.
        if (sound?.at) news = news.filter(row => row.voice?.id !== id)
        sound = null
      }
      update()
    },
    /** The pointer rests on the bubble: it stays until the pointer leaves. */
    hold(on) {
      held = on
      if (!on && line?.over) finish()
    },
    /** The user opened the chat: everything said so far is read there. */
    dismiss() {
      clear()
      dismissed = state?.failed ?? null
      update()
    },
    dispose: stop,
  }
}
