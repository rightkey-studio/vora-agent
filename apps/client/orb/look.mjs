/** What can be changed about the ball, and what it is without a change. Colors that are not set follow: the ball the chat bubble, its light the ball. */
import { lightOf } from '../../../packages/ui/orb.jsx'
import { BUBBLES, hex } from '../appearance/palette.mjs'

export const SIZES = Object.freeze({ small: 40, medium: 48, large: 60 })
/** The least and the most of what a slider sets. */
export const RANGES = Object.freeze({ flow: [.25, 3], brightness: [.5, 1.5], response: [0, 2] })
/** `face`: `none`, `talk` for whoever one talks to, or the ID of one partner. */
export const USUAL = Object.freeze({ on: true, face: 'none', size: 'medium', color: undefined, light: undefined, flow: 1, brightness: 1, response: 1, follow: true, still: false })

/** @returns {typeof USUAL} What was kept, with the usual for what is missing or makes no sense. */
export function readOrb(kept) {
  const told = kept && typeof kept === 'object' ? kept : {}
  const ranged = key => typeof told[key] === 'number' && told[key] >= RANGES[key][0] && told[key] <= RANGES[key][1] ? told[key] : USUAL[key]
  return {
    on: told.on !== false,
    face: typeof told.face === 'string' && told.face ? told.face : USUAL.face,
    size: Object.hasOwn(SIZES, told.size) ? told.size : USUAL.size,
    color: hex(told.color), light: hex(told.light),
    flow: ranged('flow'), brightness: ranged('brightness'), response: ranged('response'),
    follow: told.follow !== false, still: told.still === true,
  }
}

/** Whether it looks other than usual. That it is hidden is not how it looks. */
export const isChanged = look => Object.keys(USUAL).some(key => key !== 'on' && look[key] !== USUAL[key])

/** @returns {object | undefined} The one partner the ball stands for. Without one, also after that partner was deleted, it stands for whoever one talks to. */
export const pinnedOf = ({ face }, partners) => partners.find(row => row.id === face)

/**
 * Whose ball it is: the one it is set to, else the first of `recent` who is still there, else Vora.
 * @param {object} look @param {object[]} partners Everyone in the list of partners. @param {(string | null | undefined)[]} recent IDs, the one that counts most first.
 */
export function partnerOf(look, partners, recent) {
  const of = id => partners.find(row => row.id === id)
  return pinnedOf(look, partners) ?? recent.map(of).find(Boolean) ?? partners.find(row => row.kind === 'default') ?? partners[0]
}

/** @returns {object} What the ball itself takes, for these preferences. */
export function orbProps({ orb, bubble, reduced }) {
  const color = orb.color ?? bubble ?? BUBBLES[0]
  return { color, highlight: orb.light ?? lightOf(color), speed: orb.flow, intensity: orb.brightness, sensitivity: orb.response, followPointer: orb.follow, paused: orb.still || reduced }
}
