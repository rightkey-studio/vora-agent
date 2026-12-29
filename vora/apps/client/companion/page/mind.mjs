/**
 * What the companion shows of Vora's own chat. The chat is folded by the code of the chat page (`talk/rows.mjs`), so
 * the bubble over her head never says anything else than the page does.
 */
import { displayRow } from '../../../../packages/client-api/tool-details.mjs'
import { buildTimeline } from '../../../../packages/partners/ui/timeline.js'
import { foldLists } from '../../conversation/step-list.mjs'
import { foldWork, withoutModelNotes, workItem } from '../../conversation/work-rows.mjs'
import { plain } from '../../groups/state.mjs'
import { isPicture, talkRows, toolAtWork } from '../../talk/rows.mjs'
import { labels } from './labels.mjs'

const SHORTEST_MS = 2600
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
  if (row.kind === 'said') return isPicture(row.text) ? t.pictures(1) : plain(row.text)
  if (row.kind === 'pictures') return t.pictures(row.images.length)
  return t.files(row.files.map(file => file.name).join(t === labels.zh ? '、' : ', '))
}

/**
 * @param {object} chat Answer of `partners/chat`.
 * @returns {{ said: { key: string, text: string }[], mine: string | null, failed: string | null, asked: object | null, doing: object | null }}
 *   `mine` and `failed` name the newest message of the user and the newest failure after it. `doing` is there while
 *   she thinks or works, with the tool in her hands.
 */
export function readChat(chat, lang) {
  const t = labels[lang]
  const messages = foldWork(withoutModelNotes(chat.messages), chat.work)
  const items = foldLists(buildTimeline(messages.map(displayRow)))
  const { rows, use, coming } = talkRows({ items, inputs: [], paused: false, sending: [], live: chat.replying, interactions: [], lang })
  const said = rows.filter(row => ['said', 'pictures', 'files'].includes(row.kind)).map(row => ({ key: row.key, text: wordsOf(row, t) })).filter(row => row.text)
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
 * Decides what is over her head now, and what she does with her face.
 * @param {object} options
 * @param {(bubble: { kind: 'thinking' | 'said' | 'asked' | 'failed', key: string, text?: string, icon?: string | null } | null) => void} options.show
 * @param {(clip: 'idle' | 'talk' | 'question' | 'sad') => void} options.play The clip that goes with it.
 * @param {(clip: string) => void} options.once
 */
export function createMind({ show, play, once, lang = 'zh', clock = globalThis }) {
  let known = null
  let state = null
  let queue = []
  let speaking = null
  let timers = []
  let held = false
  let dismissed = null

  const stop = () => { for (const timer of timers) clock.clearTimeout(timer); timers = [] }
  const after = (ms, run) => timers.push(clock.setTimeout(run, ms))

  function finish() {
    if (held) return void (speaking.over = true)
    speaking = null
    update()
  }
  function speak(line) {
    stop()
    const time = line.time ?? readingTime(line.text)
    speaking = { ...line, over: false, mouth: true }
    after(Math.min(time - 800, Math.min(line.text.length, ROOM) * MOUTH_MS), () => { speaking.mouth = false; update() })
    after(time, finish)
  }
  function update() {
    // A question stands before everything else until it is answered; her words before the next thing she does.
    const asked = state?.asked
    if (asked) {
      show({ kind: 'asked', key: asked.key, text: asked.text })
      return play('question')
    }
    if (!speaking && queue.length) speak(queue.shift())
    if (speaking) {
      show({ kind: 'said', key: speaking.key, text: speaking.text })
      return play(speaking.mouth ? 'talk' : 'smile')
    }
    if (state?.doing) {
      show({ kind: 'thinking', key: 'thinking', icon: state.doing.icon, text: state.doing.label })
      return play('idle')
    }
    if (state?.failed && state.failed !== dismissed) {
      show({ kind: 'failed', key: state.failed, text: labels[lang].failed })
      return play('sad')
    }
    show(null)
    play('idle')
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
        // The user went on: what was left to say is in the chat.
        stop()
        queue = []
        speaking = null
        once('acknowledge')
      }
      for (const row of state.said) {
        if (known.has(row.key)) continue
        known.add(row.key)
        queue.push(row)
      }
      update()
    },
    /** Says something that is not from the chat, for `time` milliseconds. */
    say(key, text, time) {
      queue.push({ key, text, time })
      update()
    },
    /** The pointer rests on the bubble: it stays until the pointer leaves. */
    hold(on) {
      held = on
      if (!on && speaking?.over) finish()
    },
    /** The user opened the chat: everything said so far is read there. */
    dismiss() {
      stop()
      queue = []
      speaking = null
      dismissed = state?.failed ?? null
      update()
    },
    dispose: stop,
  }
}
