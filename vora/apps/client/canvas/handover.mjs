/** Handing a new canvas to a partner: what stands in the way, the message that names the canvas, and sending it once. */
import { REFUSED } from '../conversation/session.mjs'

// The message itself names the canvas: it is what the partner reads and what the conversation keeps.
const LINES = { zh: (name, url) => `在这张画布里做：「${name}」 ${url}`, en: (name, url) => `Work on this canvas: “${name}” ${url}` }
const LINE = /(?:^|\n\n)(?:在这张画布里做：「|Work on this canvas: “)(.*)[」”] https?:\/\/[^\s/]+\/projects\/([\w-]+)\/canvases\/([\w-]+)$/u

/**
 * @param {string} text What the user wrote; may be empty beside attachments.
 * @param {{ name: string, url: string }} canvas
 * @param {string} lang
 */
export const withCanvas = (text, { name, url }, lang) => [text.trim(), (LINES[lang] ?? LINES.zh)(name.replace(/\s+/gu, ' '), url)].filter(Boolean).join('\n\n')

/** @returns {{ text: string, canvas: { name: string, projectId: string, canvasId: string } } | null} A message's own words and the canvas it was handed over with. */
export function readCanvas(message) {
  const found = LINE.exec(message)
  return found && { text: message.slice(0, found.index), canvas: { name: found[1], projectId: found[2], canvasId: found[3] } }
}

/** A canvas is named after the first words asked of it. */
export const nameFrom = (text, fallback) => Array.from(text.trim().replace(/\s+/gu, ' ')).slice(0, 10).join('').trim() || fallback

/**
 * Why this partner cannot work on a canvas now, if so.
 * @param {object} partner Row of `partners/list`.
 * @param {{ enabled: boolean, status: string }} [connector] The partner's Vora connector; undefined while unread.
 * @returns {'paused' | 'engine' | 'connector-off' | 'disconnected' | 'connect-failed' | null}
 */
export function obstacle(partner, connector) {
  if (partner.status === 'paused') return 'paused'
  if (partner.engine?.available === false) return 'engine'
  if (!connector) return null
  if (!connector.enabled) return 'connector-off'
  return { off: 'disconnected', failed: 'connect-failed' }[connector.status] ?? null
}

/**
 * @param {(operation: string, payload: object) => Promise<any>} request Host call.
 * @returns {(message: { chatId: string, text: string, files?: object[], images?: object[] }) => Promise<void>} Sends a message.
 *   Asking again after a lost answer first finds out whether the same message arrived.
 */
export function createDelivery(request) {
  let lost = null
  return async function deliver(message) {
    const { chatId, text } = message
    if (lost?.chatId === chatId && lost.text === text) {
      const { status } = await request('partners/status', { chatId, clientId: lost.clientId })
      if (status !== 'unknown') { lost = null; return }
    }
    const clientId = crypto.randomUUID()
    lost = { chatId, text, clientId }
    try { await request('partners/send', { ...message, clientId }) }
    catch (error) {
      if (REFUSED.has(error?.code)) lost = null
      throw error
    }
    lost = null
  }
}
