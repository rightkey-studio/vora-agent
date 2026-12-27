/** The tasks a partner does while it keeps talking: their rows folded into what the conversation shows of them. */
import { buildTimeline } from '../../../packages/partners/ui/timeline.js'
import { foldLists } from './step-list.mjs'

const STEP_ROLES = new Set(['thinking', 'tool_use', 'tool_result', 'approval', 'ask_user'])
// Rows by which the Host keeps count; the user's own messages stand where they were sent.
const COUNTING = new Set(['work', 'work-end', 'work-note', 'relay'])

// Belongs to a task and folds into it. What a group handed over, what became of a wish to open one, or a scheduled task that began stays where it came in, as the user's own request does.
const folds = ({ content }) => content.work && !['group-work', 'request-answer', 'schedule-fired'].includes(content.kind)

/** @returns {object | null} All of a task's steps as one work item: what it said on the way is one of them. */
export function workItem(id, rows) {
  const steps = rows.flatMap(row => row.role === 'assistant' && row.content.text ? [{ ...row, role: 'thinking' }] : STEP_ROLES.has(row.role) ? [row] : [])
  const items = foldLists(buildTimeline(steps))
  if (!items.length) return null
  const works = items.filter(item => item.kind === 'work')
  return {
    kind: 'work', key: 'work:' + id, seqs: items.flatMap(item => item.seqs), steps: works.flatMap(item => item.steps),
    decisions: items.flatMap(item => item.kind === 'work' ? item.decisions : item.kind === 'steps' ? [] : [item]),
    list: items.find(item => item.kind === 'steps')?.list ?? null,
  }
}

/** What the user added to a task on the way. */
export const workNotes = rows => rows.filter(row => row.content.kind === 'work-note')

/**
 * A partner's models are its own settings, not a step of the conversation: its chat leaves out where they changed.
 * @param {object[]} messages Rows of a partner's own chat.
 * @returns {object[]} The rows without notes of another model or engine.
 */
export const withoutModelNotes = messages => messages.filter(({ content }) => content.kind !== 'model-change' && content.reason !== 'engine-switch')

/**
 * The rows of the conversation: a finished task is one message where it ended, carrying `content.task`; the one under
 * way is shown by the task list alone.
 * @param {object[]} messages in seq order
 * @param {{ id: string }[]} [work] the tasks not finished yet
 * @returns {object[]}
 */
export function foldWork(messages, work = []) {
  if (!messages.some(row => row.content.work || COUNTING.has(row.content.kind))) return messages
  const open = new Set(work.map(task => task.id))
  const tasks = new Map()
  for (const row of messages) if (folds(row) && !open.has(row.content.work)) tasks.set(row.content.work, [...tasks.get(row.content.work) ?? [], row])
  const shown = messages.filter(row => !folds(row) && !COUNTING.has(row.content.kind))
  for (const [id, rows] of tasks) {
    const end = rows.find(row => row.content.kind === 'work-end') ?? null
    const facts = end?.content ?? rows.find(row => row.content.kind === 'work')?.content ?? {}
    const startedAt = facts.startedAt ?? rows.find(row => row.content.kind === 'work')?.createdAt ?? rows[0].createdAt
    const reply = end?.content.outcome === 'completed' ? rows.findLast(row => row.role === 'assistant' && row.content.text) : null
    const failure = rows.findLast(row => row.role === 'error' && row.content.kind === 'turn-failed') ?? null
    const last = rows.at(-1)
    const asked = shown.findIndex(row => row.id === facts.messageId)
    // Said right before it, the request needs no quoting.
    const since = asked === -1 || shown.slice(asked + 1).some(row => row.role === 'user' && row.seq < last.seq)
    const steps = rows.filter(row => row !== reply)
    const task = { id, seq: reply?.seq, startedAt, steps, item: workItem(id, steps), quote: facts.messageId && since ? { text: facts.text, messageId: facts.messageId } : null }
    const result = { ...(reply ?? { ...last, role: 'assistant', toolUseId: null, content: { text: '' } }), seq: last.seq, createdAt: last.createdAt }
    result.content = { ...result.content, task, ...(reply || failure ? {} : { interrupted: true }) }
    const at = shown.findIndex(row => row.seq > last.seq)
    shown.splice(at === -1 ? shown.length : at, 0, result, ...(failure ? [{ ...failure, seq: last.seq, content: { ...failure.content, asked: facts.messageId } }] : []))
  }
  return shown
}
