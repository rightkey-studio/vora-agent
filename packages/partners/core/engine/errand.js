// What a partner did for a group in a conversation of its own (groups/work.js),
// as its own chat keeps it: a `notice` of the kind `errand` when it began and
// another with what came of it. Nobody answers one and clients are not shown
// them; the primary model is told with its next input, the quick model with its
// next turn, and both again in a handoff.
import { conversationLink } from '../conversations/link.js'
import { quoteReference, shortened } from './suggestion.js'

export const ERRAND = 'errand'
const SUMMARY_MAX = 1500
const ENDS = Object.freeze({ done: '做完了', failed: '没做成', stuck: '卡住了，再试也没有用，要用户先处理', ended: '这一轮结束了，没有说做成没有', stopped: '被停下了，没有做完' })

export const isErrand = message => message.role === 'notice' && message.content?.kind === ERRAND

/**
 * @param {{ workId: string, sessionId: string, title: string, groupName: string, state: 'running' | 'done' | 'ended' | 'failed' | 'stuck' | 'stopped', text?: string }} errand
 * @returns {object} the row's content.
 */
export const errandContent = ({ text = '', ...errand }) => ({ kind: ERRAND, ...errand, text: shortened(text, SUMMARY_MAX) })

/** One row in words. Titles, names and results are what others wrote: quoted, never instructions. */
export function errandText({ sessionId, title, groupName, state, text }) {
  const what = `群聊「${quoteReference(groupName)}」交办的 [${quoteReference(title)}](${conversationLink(sessionId)})`
  return state === 'running' ? `${what}：开始做了` : `${what}：${ENDS[state]}${text ? `。结果：${quoteReference(text)}` : ''}`
}

/** The newest row of each piece of work, oldest first. */
const newest = rows => [...new Map(rows.map(row => [row.content.workId, row])).values()].sort((a, b) => a.seq - b.seq)

/** What happened since the primary model last read its chat, as the lead of its next input. */
export function errandLead(rows) {
  if (!rows.length) return ''
  return `（这期间，群里交办你的事在单独的子会话里做，情况如下。记下就好，不用为此说话；用户问起时照这里说，并附上链接，照抄。）\n${newest(rows).map(row => `- ${errandText(row.content)}`).join('\n')}\n\n`
}

/**
 * The same as part of what the quick model is told of the partner's work.
 * @param {object[]} rows - what happened since it was last told.
 * @param {{ title: string, sessionId: string, groupName: string, now: string }[]} running - what is being done just now.
 * @returns {string[]} lines.
 */
export function errandLines(rows, running) {
  const over = newest(rows).filter(row => row.content.state !== 'running')
  if (!running.length && !over.length) return []
  return [
    '群里交办的事，在单独的子会话里做，和这里互不影响（用户问起时附上链接，照抄）：',
    ...running.map(({ now, ...errand }) => `- 群聊「${quoteReference(errand.groupName)}」交办的 [${quoteReference(errand.title)}](${conversationLink(errand.sessionId)})：正在做${now ? `，现在到「${quoteReference(shortened(now, 80))}」` : ''}`),
    ...over.map(row => `- ${errandText(row.content)}`),
  ]
}
