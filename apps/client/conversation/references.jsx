/** Conversations as something to hand on: copied from a menu, brought into a message, opened from a link (packages/partners/core/conversations). */
import React, { useEffect, useState } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { conversationLink, linkedConversation } from '../../../packages/partners/core/conversations/link.js'

/** Asks the page to show a conversation of any kind; it says so when there is none. */
export const openLinked = id => window.dispatchEvent(new CustomEvent('vora:open-conversation', { detail: id }))

/**
 * What a conversation can be copied as. A link opens on this computer; Markdown may go to anyone.
 * @param {{ id: string, folder?: string, t: object, notify: (text: string) => void, alone?: boolean }} options `folder` is where it works, `t` the labels in `references`; `alone` rows say what they do by themselves.
 * @returns {object[]} Rows of a menu.
 */
export function copyRows({ id, folder, t, notify, alone = true }) {
  const copy = async read => {
    try {
      await navigator.clipboard.writeText(await read())
      notify(t.copied)
    } catch { notify(t.copyFailed) }
  }
  return [
    { label: alone ? t.copyLink : t.link, onSelect: () => copy(() => conversationLink(id)) },
    { label: alone ? t.copyMarkdown : t.markdown, onSelect: () => copy(async () => (await window.vora.request('conversations/markdown', { chatId: id })).markdown) },
    ...(folder ? [{ label: t.folder, onSelect: () => copy(() => folder) }] : []),
  ]
}

/** The same behind one row, for a menu that has others. */
export const copyMenu = options => ({ label: options.t.copy, items: copyRows({ ...options, alone: false }) })

/**
 * Takes a pasted link as the conversation it names. Anything else pasted is left to the field.
 * @param {ClipboardEvent} event
 * @param {{ chatId: string, refer: (conversation: object) => void, insert: (text: string) => void, notify: (text: string) => void, t: object }} composer
 */
export function pasteReference(event, { chatId, refer, insert, notify, t }) {
  const text = event.clipboardData.getData('text/plain')
  const id = linkedConversation(text)
  if (!id || id === chatId) return
  event.preventDefault()
  window.vora.request('conversations/get', { chatId: id }).then(({ conversation }) => refer(conversation), () => {
    insert(text.trim())
    notify(t.gone)
  })
}

/** A conversation a message brought along; a click opens it. */
export const Reference = ({ conversation: { id, title } }) => <Tooltip label={title}>
  <Button size="sm" className="pc-reference" onClick={() => openLinked(id)}><Icon name="message" size={14} /><span>{title}</span></Button></Tooltip>

const titles = new Map()
/** A link to a conversation within words. One written without a name shows the conversation's title. */
export function ConversationLink({ id, children }) {
  const bare = linkedConversation(String(children)) !== null
  const [title, setTitle] = useState(() => titles.get(id))
  useEffect(() => {
    if (!bare || title) return
    let live = true
    window.vora.request('conversations/get', { chatId: id }).then(({ conversation }) => {
      titles.set(id, conversation.title)
      if (live) setTitle(conversation.title)
    }, () => { /* It is gone, and the link stays as it was written. */ })
    return () => { live = false }
  }, [id, bare])
  return <span className="pc-link-place"><Button variant="ghost" size="sm" className="pc-link pc-conversation-link" onClick={() => openLinked(id)}><Icon name="message" size={14} />{bare ? title ?? children : children}</Button></span>
}
