/** Which canvas the next message of a conversation takes along. */
import { useState } from 'react'
import { lastCanvas } from './handover.mjs'

/**
 * The canvas open beside a conversation, for as long as the conversation has not turned to it.
 * @param {{ id: string, name: string, url: string } | null} canvas
 * @param {string} chatId
 * @param {{ text?: string }[]} said Contents of the user's messages, oldest first.
 * @returns {[about: object | null, forgo: () => void]} `forgo` leaves this canvas out of this conversation.
 */
export function useAbout(canvas, chatId, said) {
  const [forgone, setForgone] = useState(null)
  const key = canvas && chatId + ':' + canvas.id
  return [canvas && forgone !== key && lastCanvas(said) !== canvas.id ? canvas : null, () => setForgone(key)]
}
