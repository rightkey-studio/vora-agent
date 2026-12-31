// The address of a conversation: a chat with a partner, a task or a group, by its ID. It opens on the computer that has the conversation;
// what somebody elsewhere is to read goes as the conversation's Markdown. Runs in the browser, the desktop and the Host alike.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const PREFIX = 'vora-agent://conversation/'
const WHOLE = new RegExp(`^${PREFIX}(${UUID})/?$`, 'iu')
const WITHIN = new RegExp(`${PREFIX}(${UUID})`, 'giu')

/** How many files a message takes, conversations among them (partners/attachments.js). */
export const FILES_MAX = 10

/** @param {string} id @returns {string} */
export const conversationLink = id => PREFIX + id

/** @param {unknown} text @returns {string | null} The conversation a text names, when it is one link and nothing else. */
export const linkedConversation = text => (typeof text === 'string' ? WHOLE.exec(text.trim())?.[1].toLowerCase() : null) ?? null

/** @param {string} text @returns {string[]} The conversations linked in a text, each once, in the order they are named. */
export const conversationsIn = text => [...new Set([...text.matchAll(WITHIN)].map(([, id]) => id.toLowerCase()))]

/**
 * A conversation in a draft's files as it is sent: only named when newly chosen, the record that was kept of it when sent back.
 * @param {{ id?: string, name: string, conversation: { id: string, title: string } }} file
 */
export const sentReference = ({ id, name, conversation }) => (id ? { id, name, conversation: { id: conversation.id, title: conversation.title } } : { conversation: conversation.id })

/**
 * The files of a draft with a conversation among them, once. What it says is read when the message goes.
 * @param {object[]} files
 * @param {{ id: string, title: string }} conversation
 * @returns {object[]}
 */
export function withReference(files, { id, title }) {
  if (files.length >= FILES_MAX || files.some(file => file.conversation?.id === id)) return files
  return [...files, { kind: 'conversation', key: 'conversation:' + id, name: title, conversation: { id, title } }]
}
