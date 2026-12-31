/** A partner's own chat as the bubbles of a talk: what was said, and behind each reply the work it took. */
import { everyStep, isPlainGrant, opensTurn, toolName, toolState } from '../../../packages/partners/ui/timeline.js'
import { isCode, partsOf, presented, producedImages, sameFile, shownIn } from '../conversation/pictures.mjs'
import { describeTool, toolKind } from '../conversation/work-text.mjs'
import { failedAt } from '../schedules/words.mjs'

const MOST_BUBBLES = 5
const MOST_CODE = 2
const PAUSE_MS = 30 * 60_000

// What belongs to the paragraph before it: lists, tables, quotes, code, rules and indented lines.
const BELONGS = /^(?:\s*(?:[-*+]|\d+[.)])\s|\s*\||>| {2,}|\t| {0,3}(?:`{3}|~{3})|\s*(?:-{3,}|\*{3,}|_{3,})\s*$)/u
const TABLE = /\n\s*\|?[ \t]*:?-{3,}[ \t|:-]*(?:\n|$)/u
// Closed code at the start of a line, with its fences.
const CODE = /^((`|~)\2{2,})[^\n`]*\n(?:[^]*?\n)??\1\2*[ \t]*$/gmu
// A line that only leads to what follows it.
const LEADS = /[:：]\s*(?:\*\*)?\s*$|^\*\*[^*\n]+\*\*\s*$/u

/** @returns {{ text: string, alone: boolean }[]} The paragraphs of a reply, with files and code apart from the words around them. A reply with more code than MOST_CODE is a manual, whose code stays where it is. */
function piecesOf(text) {
  const parts = partsOf(text), cuts = (text.match(CODE)?.length ?? 0) <= MOST_CODE
  return parts.flatMap(({ text, media }) => {
    if (media || !cuts) return [{ text, alone: Boolean(media) }]
    const pieces = []
    let from = 0
    const words = to => { const piece = text.slice(from, to).replace(/^\n+|\n+$/gu, ''); if (piece.trim()) pieces.push({ text: piece, alone: false }) }
    for (const { 0: code, index } of text.matchAll(CODE)) {
      words(index)
      pieces.push({ text: code, alone: true })
      from = index + code.length
    }
    words()
    return pieces
  })
}

/**
 * A reply the way a person would send it: a few bubbles, with pictures, videos and code by themselves. What is a document, with headings or links
 * defined apart from where they stand, stays whole. A line that only links to a picture the reply shows is left out.
 * @param {string} text Markdown.
 * @returns {string[]} The bubbles; joined by blank lines they are the reply.
 */
export function bubblesOf(text) {
  const parts = piecesOf(text)
  if (parts.length < 2 && !parts[0]?.alone || parts.some(({ text }) => !isCode(text) && /^ {0,3}(?:#{1,6}\s|\[[^\]\n]+\]:\s)/mu.test(text.replace(CODE, '')))) return [text]
  const bubbles = []
  for (const part of parts) {
    const last = bubbles.at(-1)
    if (last && !last.alone && !part.alone && (BELONGS.test(part.text) || TABLE.test(part.text) || LEADS.test(last.text))) last.text += '\n\n' + part.text
    else bubbles.push({ ...part })
  }
  // The shortest neighbours join until there are few enough; what stands alone stays so.
  while (bubbles.length > MOST_BUBBLES) {
    let at = -1, least = Infinity
    for (let index = 1; index < bubbles.length; index++) {
      if (bubbles[index - 1].alone || bubbles[index].alone) continue
      const length = bubbles[index - 1].text.length + bubbles[index].text.length
      if (length < least) [at, least] = [index, length]
    }
    if (at < 0) break
    const [{ text }] = bubbles.splice(at, 1)
    bubbles[at - 1].text += '\n\n' + text
  }
  return bubbles.map(({ text }) => text)
}

const ICONS = { read: 'folder', search: 'search', web: 'globe', open: 'globe', write: 'edit', edit: 'edit', image: 'paint' }
// What a person would say they are at; what exactly is in the label. How it is done (a command, a skill, an App) is none of that: then it thinks.
const DOING = {
  zh: { read: '正在查阅文件', search: '正在查找文件', web: '正在搜索网页', open: '正在浏览网页', write: '正在写文件', edit: '正在修改文件', image: '正在画图', voice: '正在讲话', memory: '正在回忆', history: '正在翻聊天记录', think: '正在思考' },
  en: { read: 'Reading files', search: 'Looking for files', web: 'Searching the web', open: 'Browsing the web', write: 'Writing a file', edit: 'Editing files', image: 'Drawing', voice: 'Speaking', memory: 'Recalling', history: 'Looking through the chat', think: 'Thinking' },
}
const doingOf = step => /(?:^|_)(memory|history|conversation)_/u.exec(toolName(step))?.[1].replace('conversation', 'history') ?? toolKind(step)

/** @returns {{ icon: string | null, label: string, words: string } | null} The tool at work: the small sign in the status bubble, what it says, and that with its object. */
export function toolAtWork(work, lang) {
  const step = everyStep(work.flatMap(item => item.steps ?? [])).findLast(row => row.kind === 'tool' && toolState(row) === 'running')
  if (!step) return null
  const words = DOING[lang][doingOf(step)] ?? DOING[lang].think, icon = ICONS[toolKind(step)] ?? null
  if (!icon) return { icon, label: words, words }
  const { verb, target } = describeTool(step, true, lang)
  return { icon, label: target ? verb + ' ' + target : verb, words }
}

const timeOf = item => item.message?.createdAt ?? item.steps?.flatMap(step => [step.message, step.use, step.result]).find(Boolean)?.createdAt
const mine = (input, state) => ({ kind: 'mine', side: 'me', key: input.clientId ?? input.id, id: input.id, at: input.createdAt ?? input.at, content: input.content, state })

/**
 * The rows from first to last. `side` is who speaks, for rows that stand close to the one before.
 * @param {object} talk
 * @param {object[]} talk.items Timeline items with lists folded (conversation/step-list.mjs).
 * @param {object[]} talk.inputs The queue's messages; those that wait for their turn are shown above the composer instead.
 * @param {boolean} talk.paused Whether the queue stands still.
 * @param {object[]} talk.sending The outbox (outbox.mjs); one that `queues` is shown only when it failed.
 * @param {boolean} talk.live Whether the partner is answering.
 * @param {{ row: object, outcome?: string }[]} talk.asks What waits for the user, or was just answered (conversation/asks.mjs).
 * @param {object[]} [talk.scheduled] The scheduled tasks of the chat.
 * @returns {{ rows: object[], work: object[], use: object | null, coming: object | null }} `work` and `use` are what the partner is at now. `coming`
 *   is the voice message it is saying: neither that nor what follows it in the turn is among the rows until its sound is there.
 */
export function talkRows({ items, inputs, paused, sending, live, asks, scheduled = [], lang }) {
  const rows = []
  const failed = failedAt(items, scheduled, opensTurn)
  const pictures = new Map()
  let turn = []
  for (const item of items) {
    if (opensTurn(item)) turn = []
    if (item.kind === 'assistant') turn.push(...shownIn(item.message.content.text ?? ''))
    pictures.set(item.key, turn)
  }
  let last
  let work = []
  // The last thing the partner said in this turn. What it did afterwards is looked at from there.
  let spoke = null
  // Work in a turn without a word still shows that it was done; mere thinking does not.
  const leave = (stopped = false, key = work[0]?.key) => {
    if (spoke) {
      spoke.work.push(...work)
      if (stopped) spoke.stopped = true
    } else if (stopped ? work.length : work.some(item => item.list || everyStep(item.steps).some(step => step.kind === 'tool'))) rows.push({ kind: 'work', key: 'done:' + key, work, stopped })
    work = []
  }
  const brought = (steps, item) => {
    const shown = pictures.get(item.key)
    const images = producedImages(everyStep(steps), shown)
    if (images.length) rows.push({ kind: 'pictures', side: 'partner', key: 'pictures:' + item.key, images })
    const files = presented(everyStep(steps)).filter(file => !shown.some(address => sameFile(address, file.href)))
    if (files.length) rows.push({ kind: 'files', side: 'partner', key: 'files:' + item.key, files })
  }
  items.forEach((item, index) => {
    const { message, key } = item
    // How much of the chat the model still has word for word is no part of the talk.
    if (message?.content.kind === 'compacted') return
    const at = timeOf(item)
    const fired = ['schedule-fired', 'schedule-missed'].includes(message?.content.kind)
    if (at) {
      if (!fired && (last === undefined || at - last > PAUSE_MS)) rows.push({ kind: 'time', key: 'time:' + key, at })
      last = at
    }
    if (opensTurn(item)) {
      leave()
      spoke = null
    }
    switch (item.kind) {
      case 'user':
        rows.push(mine(message, 'read'))
        break
      case 'work':
        work.push(item)
        brought(item.steps, item)
        // That something was allowed is in the work itself, one press away.
        for (const decision of item.decisions) if (!isPlainGrant(decision.message)) rows.push({ kind: 'decision', key: decision.key, item: decision })
        break
      case 'steps':
        work.push(item)
        break
      case 'assistant': {
        const { text = '', task, interrupted, spoken } = message.content
        const behind = task ? [...(task.item?.list ? [{ kind: 'steps', key: 'steps:' + key, list: task.item.list }] : []), ...(task.item?.steps.length ? [task.item] : [])] : work
        if (text.trim()) {
          // A voice message is one, however much it says.
          const bubbles = spoken ? [text] : bubblesOf(text)
          bubbles.forEach((bubble, part) => rows.push({ kind: 'said', side: 'partner', at: message.createdAt, key: part ? key + ':' + part : key, id: part ? undefined : message.id, message, text: bubble, work: behind,
            coming: message.voice?.phase === 'making' && !message.voice.offered, quote: part ? null : task?.quote ?? null, last: part === bubbles.length - 1, stopped: Boolean(interrupted) && part === bubbles.length - 1 }))
          if (!task) spoke = rows.at(-1)
        } else if (!task) leave(Boolean(interrupted), key)
        else if (behind.length) rows.push({ kind: 'work', key: 'done:' + key, work: behind, stopped: Boolean(interrupted) })
        if (!task) work = []
        else if (task.item) brought(task.item.steps, item)
        break
      }
      case 'approval':
      case 'question':
        if (!isPlainGrant(message)) rows.push({ kind: 'decision', key, item })
        break
      case 'made':
        rows.push({ kind: 'made', key, made: item.rows })
        break
      case 'start':
        break
      default:
        if (item.kind === 'error' || message.content.kind === 'interrupted') leave()
        if (message.content.kind === 'first-talk-noted') rows.push({ kind: 'noted', key })
        else if (fired) rows.push({ kind: 'fired', key, id: message.id, message })
        else rows.push({ kind: 'other', key, item, next: items[index + 1], newest: index === items.length - 1, scheduled: failed.get(key) })
    }
    // An error offers to try again itself.
    if (failed.has(key) && message?.content.kind !== 'turn-failed') {
      leave()
      rows.push({ kind: 'failed', key: 'failed:' + key, task: failed.get(key), silent: message?.content.kind === 'schedule-missed' || message?.content.kind === 'schedule-fired' })
    }
  })
  if (!live) leave()
  // Nothing keeps the one that is alone in the queue from going at once, so it does not show there for a moment.
  for (const input of inputs) if (input.departing || input.steering || !live && !paused && inputs.length === 1) rows.push(mine(input, 'sent'))
  for (const { clientId, at, text, quote, images, files, state, reason, queues } of sending) {
    if (!queues || state === 'failed') rows.push({ kind: 'mine', side: 'me', key: clientId, at, content: { text, quote, images, files }, state: state === 'sent' ? 'sending' : state, reason, own: true })
  }
  for (const ask of asks) rows.push({ kind: 'ask', key: 'ask:' + ask.row.id, ask })
  let coming = null, held = false
  const told = rows.filter(row => {
    if (row.side === 'me') held = false
    if (row.coming) [coming, held] = [row, true]
    return !held || row.side !== 'partner'
  })
  return { rows: told, work, use: live ? toolAtWork(work, lang) : null, coming }
}

/**
 * Keys under which rows stand on the page. The bubble that said "typing" becomes the first one the partner says next, so it keeps its place
 * and grows into the words.
 */
export function talkKeys() {
  const names = new Map()
  let known = new Set()
  let typing = null
  let count = 0
  return {
    /** @returns {object[]} The rows, each with `name`; `typing` adds the row of a partner that is writing. Asked twice, it answers the same. */
    name(rows, waiting) {
      const seen = rows.findLastIndex(row => known.has(row.key))
      const first = typing && rows.slice(seen + 1).find(row => (row.kind === 'said' || row.kind === 'pictures') && !names.has(row.key))
      if (first) names.set(first.key, typing)
      if (first || !waiting) typing = null
      if (waiting) typing ??= 'typing:' + ++count
      return [...rows, ...(waiting ? [{ ...waiting, kind: 'typing', side: 'partner', key: typing }] : [])].map(row => ({ ...row, name: names.get(row.key) ?? row.key }))
    },
    /** These are on the page now. */
    placed(rows) { known = new Set(rows.map(row => row.key)) },
  }
}

/** @returns {string} When something was said, as a talk notes it after a pause. */
export function momentText(at, lang = 'zh', now = Date.now()) {
  const date = new Date(at), today = new Date(now)
  const time = date.toLocaleTimeString(lang === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  const days = Math.round((new Date(today).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days === 0) return (lang === 'en' ? 'Today ' : '今天 ') + time
  if (days === 1) return (lang === 'en' ? 'Yesterday ' : '昨天 ') + time
  return date.toLocaleDateString(lang === 'en' ? 'en' : 'zh-CN', { month: 'short', day: 'numeric', ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }) }) + ' ' + time
}
