/** Where an answer comes from: the pages opened, the files read and the conversations looked through while it was worked out. */
import { linkedConversation } from '../../../packages/partners/core/conversations/link.js'
import { filesOf, pageOf, readsOf } from '../../../packages/partners/core/engine/wants.js'
import { everyStep, toolName } from '../../../packages/partners/ui/timeline.js'
import { sameFile } from './pictures.mjs'
import { fileName, toolArguments } from './work-text.mjs'

/** The title a page gives itself, looked for only where a page begins. */
const TITLE_WITHIN = 6_000
const plain = text => text.replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1').replace(/<[^>]+>|[*_`]/gu, '').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ').trim()
function titleOf(text) {
  const start = text.slice(0, TITLE_WITHIN)
  return plain(/<title[^>]*>([^<]+)<\/title>/iu.exec(start)?.[1] ?? /^#[ \t]+(.+)$/mu.exec(start)?.[1] ?? '')
}
const siteOf = url => new URL(url).hostname.replace(/^www\./u, '')
/** The same page, whichever part of it was opened. */
const addressOf = url => { const page = new URL(url); page.hash = ''; return page.href }

const inside = (path, folder) => { const [a, b] = [path, folder].map(value => value.replaceAll('\\', '/').replace(/\/$/u, '')); return a.startsWith(b + '/') ? a.slice(b.length + 1) : null }

/** @returns {string | null} The conversation a call looked through. A hit of a search names the session only; the search says whose it is. */
function conversationOf(step, steps) {
  const args = toolArguments(step)
  if (toolName(step) === 'conversation_read') return linkedConversation(String(args.link ?? ''))
  if (toolName(step) !== 'history_read') return null
  for (const found of steps.filter(step => toolName(step) === 'history_search')) {
    try {
      const hit = JSON.parse(found.result?.content.text ?? '').hits?.find(row => row.sessionId === args.sessionId)
      if (hit?.link) return linkedConversation(hit.link)
    } catch { continue /* SyntaxError: a result cut short names nobody. */ }
  }
  return null
}

/**
 * @param {object[]} work Steps of a turn.
 * @param {{ chatId: string, folder?: string | null, sent?: object[] }} place `folder` is where the work is done, `sent` the files the user's message brought.
 * @returns {{ kind: 'web' | 'file' | 'talk', id: string, title: string, note: string, href?: string, messageId?: string }[]}
 *   What only turned up in a search is no source, nor is a file the same turn changed.
 */
export function sourcesOf(work, { chatId, folder = null, sent = [] }) {
  const steps = everyStep(work).filter(step => step.use && step.result && !step.result.content.isError && !step.result.content.stopped)
  const changed = steps.flatMap(step => filesOf(step.use.content)).map(file => file.path)
  const rows = new Map()
  const add = row => { const key = row.kind + ':' + row.id; if (!rows.has(key) || !rows.get(key).title) rows.set(key, row) }
  for (const step of steps) {
    const { content, id: messageId } = step.use, said = step.result.content.text ?? ''
    const url = pageOf(content, said)
    if (url) add({ kind: 'web', id: addressOf(url), href: url, title: titleOf(said), note: siteOf(url) })
    for (const href of readsOf(content)) {
      // What the user sent lies under its ID; a conversation comes as a record of it.
      const brought = sent.find(file => file.id === fileName(href))
      if (brought?.conversation) add({ kind: 'talk', id: brought.conversation.id, title: brought.conversation.title, note: '' })
      else if (!changed.some(path => sameFile(path, href))) {
        const path = folder && inside(href, folder) || href, name = fileName(href)
        add({ kind: 'file', id: href, href, messageId, title: brought?.name || name, note: brought ? '' : path.slice(0, -name.length).replace(/[\\/]$/u, '') })
      }
    }
    const talk = conversationOf(step, steps)
    if (talk && talk !== chatId) add({ kind: 'talk', id: talk, title: '', note: '' })
  }
  return [...rows.values()].map(row => row.kind === 'web' && !row.title ? { ...row, title: row.id.replace(/^https?:\/\/(?:www\.)?/u, '').replace(/\/$/u, '') } : row)
}
