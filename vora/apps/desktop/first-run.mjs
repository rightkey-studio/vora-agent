/** What a new installation needs from the desktop: a window that grows with its first pages, and its answers sent once. */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'

/** The questions, then the login stage and the engines (apps/client/setup). */
export const FIRST_SIZES = { small: { width: 960, height: 456 }, roomy: { width: 1040, height: 760 } }

/**
 * Grows a window around its middle, inside the screen. It never gets smaller: whoever made it larger wants it so.
 * @param {{ x: number, y: number, width: number, height: number }} now
 * @param {{ width: number, height: number }} size
 * @param {{ x: number, y: number, width: number, height: number }} area The screen it is on, without the system's bars.
 */
export function grown(now, size, area) {
  const width = Math.min(area.width, Math.max(now.width, size.width)), height = Math.min(area.height, Math.max(now.height, size.height))
  const place = (at, was, is, from, room) => Math.round(Math.min(from + room - is, Math.max(from, at - (is - was) / 2)))
  return { x: place(now.x, now.width, width, area.x, area.width), y: place(now.y, now.height, height, area.y, area.height), width, height }
}

/**
 * Whether the answers leave the computer. Off until Vora's privacy policy names this collection; the questions are asked
 * and recommend a mode all the same, and nothing is kept (docs/onboarding/README.md).
 */
export const SURVEY_OPEN = false

const SYSTEMS = { darwin: 'macos', win32: 'windows', linux: 'linux' }
const TIMEOUT_MS = 15_000
const isId = value => typeof value === 'string' && /^[A-Za-z]{1,32}$/u.test(value)

/**
 * Sends the answers without an account: a number made for this one time tells a repeated delivery from a new one, and
 * nothing in it names the user or the computer. What did not arrive waits in `file` for the next start.
 * @param {object} options
 * @param {string} options.origin Vora's address.
 * @param {string} options.version Of the app.
 * @param {boolean} [options.enabled] False in tests and development, whose answers would be counted with the users'.
 */
export function createSurvey({ file, origin, version, enabled = true, fetch = globalThis.fetch }) {
  let sending = null

  async function send() {
    const response = await fetch(new URL('/api/v1/vora/onboarding-surveys', origin), {
      method: 'POST', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json' }, body: readFileSync(file, 'utf8'),
    })
    // Refused for what it says, it would be refused every time.
    if (response.ok || response.status === 400) rmSync(file, { force: true })
    if (!response.ok) console.warn('desktop: survey not accepted', response.status)
  }

  /** @returns {Promise<void>} Settles when the answers that wait, if any, were tried once. */
  function flush() {
    if (!enabled || !existsSync(file)) return Promise.resolve()
    return sending ??= send().catch(error => console.warn('desktop: survey not sent', error.message)).finally(() => { sending = null })
  }

  return {
    flush,
    /** @returns {boolean} False when it is not a set of answers. */
    submit({ version: survey, answers, lang, ...rest }) {
      if (Object.keys(rest).length || !Number.isSafeInteger(survey) || !['zh', 'en'].includes(lang) || !answers || typeof answers !== 'object' ||
          !Object.entries(answers).every(([id, chosen]) => isId(id) && Array.isArray(chosen) && chosen.length > 0 && chosen.length <= 16 && chosen.every(isId))) return false
      if (!enabled) return true
      writeFileSync(file + '.next', JSON.stringify({
        submission_id: randomBytes(16).toString('hex'), survey_version: survey, answers, app_version: version, os: SYSTEMS[process.platform], lang,
      }), { mode: 0o600 })
      renameSync(file + '.next', file)
      void flush()
      return true
    },
  }
}
