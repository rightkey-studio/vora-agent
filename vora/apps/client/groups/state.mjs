/** What one group shows, apart from how it is read. Every change returns a new state. */
import { maskText } from '../../../packages/client-api/tool-details.mjs'
import { plainText } from '../../../packages/partners/ui/timeline.js'
import { mergePage } from '../conversation/session.mjs'

/** Whether a file is shown as a video; the Host's own rule (partners/core/groups/store.js). */
export const isVideo = name => /\.(?:mp4|m4v|mov|webm|mkv|avi)$/iu.test(name)
export const isImage = name => /\.(?:png|jpe?g|webp|gif)$/iu.test(name)

const replace = (map, id, value) => {
  const next = new Map(map)
  if (value === null) next.delete(id)
  else next.set(id, value)
  return next
}

/**
 * @param {object} snapshot The answer of `groups/open`.
 * @param {object[]} [older] Messages from before the snapshot's own, read after it.
 * @param {boolean} [hasMore] Whether there are messages before those.
 */
export function fromSnapshot({ group, messages, hasMore: more, work, reporting, asking, task = null }, older = [], hasMore = more) {
  return { group, messages: mergePage(older, messages), hasMore, asking, task,
    work: new Map(work.map(row => [row.id, row])), reporting: new Map(reporting.map(row => [row.partnerId, row])), gone: false }
}

/** An earlier page of `groups/open`, in front. */
export const withOlder = (state, { messages, hasMore }) => ({ ...state, messages: mergePage(messages, state.messages), hasMore })

/** @param {object} event One of `groups/events`; one about a message that is not loaded changes nothing. */
export function applyEvent(state, event) {
  switch (event.type) {
    case 'message': {
      const known = state.messages.find(row => row.id === event.message.id)
      return { ...state, messages: mergePage(state.messages, [{ ...event.message, reads: known?.reads ?? [] }]) }
    }
    case 'read': {
      const { read } = event
      return { ...state, messages: state.messages.map(row => {
        if (row.id !== read.messageId) return row
        const reads = row.reads ?? []
        return { ...row, reads: reads.some(old => old.partnerId === read.partnerId) ? reads.map(old => old.partnerId === read.partnerId ? read : old) : [...reads, read] }
      }) }
    }
    case 'work': {
      const { work } = event
      return { ...state, work: replace(state.work, work.id, { ...work, attention: work.state === 'running' ? state.work.get(work.id)?.attention ?? null : null }) }
    }
    case 'attention': {
      const work = state.work.get(event.workId)
      return work ? { ...state, work: replace(state.work, work.id, { ...work, attention: event.attention }) } : state
    }
    case 'group': return { ...state, group: event.group, asking: event.group.halt === 'asking' ? state.asking : null }
    case 'task': return { ...state, task: event.task }
    case 'reporting': return { ...state, reporting: replace(state.reporting, event.partnerId, event.reporting) }
    case 'deleted': return { ...state, gone: true }
    default: return state
  }
}

/** Who talks on among themselves, and for how long, comes only with a snapshot. */
export const lacksAsking = state => state.group.halt === 'asking' && !state.asking

/**
 * Who is writing. A partner answers several messages at once, so it is one row, for the latest of them; the answer
 * itself arrives before its reads say so.
 */
function writing(state) {
  const latest = new Map()
  for (const message of state.messages) for (const read of message.reads ?? []) {
    if (read.state === 'typing' || read.state === 'later') latest.set(read.partnerId, { read, message })
  }
  const answers = [...latest].filter(([partnerId, { message }]) => !state.messages.some(row => row.author.id === partnerId && row.answersId === message.id))
    .map(([partnerId, { read, message }]) => ({ key: `turn:${partnerId}:${message.id}`, by: partnerId, typing: read.state, from: message.id }))
  const reports = [...state.reporting.values()].filter(({ partnerId }) => !answers.some(row => row.by === partnerId))
    .map(({ partnerId, state: now }) => ({ key: 'report:' + partnerId, by: partnerId, typing: now === 'later' ? 'later' : 'typing' }))
  return [...answers, ...reports]
}

/**
 * The rows of the conversation, first to last: `note` is what the host says, `brief` what the user had asked for before
 * the group was opened, `mine` the user's message, `line` a
 * partner's or the place where it is writing one. `first` is where a speaker's face and name stand.
 * @param {object} state
 * @param {object[]} [sending] The user's messages that are not in the group yet (talk/outbox.mjs); they come after everything said.
 */
export function rowsOf(state, sending = []) {
  const loaded = new Map(state.messages.map(row => [row.id, row]))
  const begun = Map.groupBy([...state.work.values()], row => row.messageId)
  const latest = sending.at(-1)?.clientId ?? state.messages.findLast(row => row.author.kind === 'user')?.clientId
  const quoteOf = id => id ? { id, message: loaded.get(id) ?? null } : null
  const rows = []
  const line = row => {
    const last = rows.at(-1)
    rows.push({ kind: 'line', work: [], quote: null, ...row, first: last?.kind !== 'line' || last.by !== row.by || Boolean(row.quote) })
  }
  for (const message of state.messages) {
    const quote = quoteOf(message.quoteId)
    if (message.author.kind === 'host') rows.push({ kind: message.content.kind === 'brief' ? 'brief' : 'note', key: message.id, message })
    else if (message.author.kind === 'user') rows.push({ kind: 'mine', key: message.clientId, message, quote, latest: message.clientId === latest })
    else line({ key: message.answersId ? `turn:${message.author.id}:${message.answersId}` : message.id, by: message.author.id, message, quote, work: begun.get(message.id) ?? [] })
  }
  for (const { clientId, at, text, images, files, quote, state: now, reason } of sending) {
    rows.push({ kind: 'mine', key: clientId, message: { clientId, createdAt: at, content: { text, images, files } }, quote: quoteOf(quote?.messageId), latest: clientId === latest, failed: now === 'failed', reason })
  }
  for (const row of writing(state)) line(row)
  return rows
}

/** What the reads of a message are called, in the order they are listed. */
const MARKS = { failed: 'failed', done: 'done', typing: 'typing', later: 'later', chosen: 'yes', thinking: 'thinking', passed: 'no', withdrawn: 'no', unread: 'unread' }
const ORDER = [...new Set(Object.values(MARKS))]

/** Where everyone stands with one message. `seen` counts those who read it. */
export function readersOf(message) {
  const rows = (message.reads ?? []).map(read => ({ ...read, mark: MARKS[read.state] })).sort((a, b) => ORDER.indexOf(a.mark) - ORDER.indexOf(b.mark))
  return { rows, seen: rows.filter(row => row.mark !== 'unread').length, thinking: rows.some(row => row.mark === 'thinking'), failed: rows.filter(row => row.mark === 'failed') }
}

/** Whether somebody thinks or writes, which the user can stop. Whoever waits for the model's limit does neither. */
export const isBusy = state => state.messages.some(row => row.reads?.some(read => read.state === 'thinking' || read.state === 'typing')) ||
  [...state.reporting.values()].some(row => row.state !== 'later')

/** What partners ask for with a system ability, e.g. to open a group. */
export const requestsOf = requests => (requests ?? []).map(row => ({ id: 'request:' + row.id, kind: 'request', partnerId: row.partnerId, asked: row }))

/**
 * What a task came back for: a look at what was made, one returned too often, or one that broke off. Whatever else a task
 * waits for has a card of its own. It may be about a part of the task, whose owner is not told.
 */
export const settlesOf = task => ['review', 'returns', 'interrupted'].includes(task?.ask?.kind)
  ? [{ id: ['task', task.ask.taskId, task.ask.kind].join(':'), kind: task.ask.kind, partnerId: task.ask.taskId === task.id ? task.owner?.id ?? null : null, task }] : []

/** What whoever leads the group asks the user about its task. A part that asks something has a card of its own already. */
const ledTo = ({ task }) => task?.ask?.kind === 'question' && task.ask.taskId === task.id
  ? [{ id: ['task', task.id, 'question', task.ask.text].join(':'), kind: 'led', partnerId: task.owner?.id ?? null, task }] : []

/** What waits for the user, oldest work first. A question of one choice is answered by a button. */
export function asksOf(state) {
  const asks = []
  for (const work of [...state.work.values()].sort((a, b) => a.createdAt - b.createdAt)) {
    const { attention, partnerId } = work
    if (!attention) continue
    const ask = (id, kind, more) => asks.push({ id: work.id + ':' + id, kind, partnerId, work, chatId: attention.chatId, ...more })
    for (const interaction of attention.interactions) {
      if (interaction.kind === 'approval') ask(interaction.id, 'approval', { interaction })
      else {
        const [question, ...others] = interaction.questions
        ask(interaction.id, !others.length && !question.multiSelect && question.options.length ? 'choice' : 'question', { interaction })
      }
    }
    if (attention.plan) ask(attention.plan.id, 'plan', { plan: attention.plan })
    asks.push(...requestsOf(attention.requests).map(row => ({ ...row, work })))
    if (attention.held) ask('held', 'held', { held: attention.held })
  }
  asks.push(...settlesOf(state.task), ...ledTo(state))
  if (state.asking) asks.push({ id: 'asking', kind: 'asking', partners: state.asking.partners, count: state.asking.count })
  return asks
}

/** The chat a piece of work is done in: a conversation of its own in a project, else the partner's own chat. */
export const chatOf = work => work.sessionId === work.id ? work.id : work.partnerId

/** The work a partner is at now, or null. */
export const workOf = (state, partnerId) => [...state.work.values()].findLast(row => row.partnerId === partnerId && row.state === 'running') ?? null

/** The word starting with @ in which the caret stands, and the members it may mean. */
export function mentionAt(text, caret, members) {
  const word = text.slice(0, caret).match(/@([^\s@]*)$/u)
  if (!word) return null
  const query = word[1].toLocaleLowerCase()
  const rows = members.filter(row => row.name.toLocaleLowerCase().includes(query))
  // A whole name typed or chosen needs no more help.
  return rows.length && !rows.some(row => row.name.toLocaleLowerCase() === query && rows.length === 1) ? { start: word.index, end: caret, rows } : null
}

/**
 * What is typed after an @ as words to find a conversation by; null once they begin with a member's name.
 * @returns {{ start: number, end: number, query: string } | null}
 */
export function referAt(text, caret, members) {
  const word = text.slice(0, caret).match(/@([^\s@]+)$/u)
  if (!word || members.some(row => word[1].toLocaleLowerCase().startsWith(row.name.toLocaleLowerCase()))) return null
  return { start: word.index, end: caret, query: word[1] }
}

const LATIN = '[A-Za-z0-9_]'
/** Text in pieces, those that name a member marked, as the Host reads them: the longest name counts, a mail address names nobody. */
export function mentionsIn(text, names) {
  if (!names.length || !/[@＠]/u.test(text)) return [{ text }]
  const known = [...names].sort((a, b) => b.length - a.length)
    .map(name => name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&') + (/[A-Za-z0-9_]$/u.test(name) ? `(?!${LATIN})` : ''))
  const parts = []
  let from = 0
  for (const { index, 0: found } of text.matchAll(new RegExp(`(?<!${LATIN}(?=[@＠]${LATIN}))[@＠](?:${known.join('|')})`, 'giu'))) {
    if (index > from) parts.push({ text: text.slice(from, index) })
    parts.push({ text: found, named: true })
    from = index + found.length
  }
  if (from < text.length) parts.push({ text: text.slice(from) })
  return parts
}

/** Where a searched word stands in a text, with enough before it to read: `[before, found, after]`. */
export function foundIn(text, term, before = 24) {
  const flat = text.replace(/\s+/gu, ' ').trim()
  const at = term ? flat.toLocaleLowerCase().indexOf(term.toLocaleLowerCase()) : -1
  if (at < 0) return [flat, '', '']
  const from = at > before ? at - before : 0
  return [(from ? '…' : '') + flat.slice(from, at), flat.slice(at, at + term.length), flat.slice(at + term.length)]
}

/** The words of a message on one line, credentials covered: a link is its label, and the rule under a table's head says nothing. */
export const plain = text => plainText(maskText(text).replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/gu, '$1').replace(/^[ \t]*\|?[ \t]*:?-{3,}[ \t|:-]*$/gmu, ''))

/** The names of what a message brings, where its words are missing. */
export const namesOf = ({ content: { images = [], files = [] } }) => [...images, ...files].map(row => row.conversation?.title ?? row.name).join('、')
