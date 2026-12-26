// Why a request to a model failed, as every engine's code for it reads: the
// timeline words it for the user (apps/client/conversation/turn-failure.mjs),
// and the groups decide by it whether waiting helps.
import { engineName } from './engine-names.js'

const KINDS = new Map(Object.entries({
  quota: ['codex-usage-limit-exceeded', 'QUOTA', 'ACCOUNT_QUOTA', 'HTTP_402'],
  'rate-limit': ['RATE_LIMIT', 'HTTP_429', 'rate-limited'],
  credential: ['MISSING_CREDENTIAL', 'INVALID_CREDENTIAL', 'AUTH', 'HTTP_401'],
  'sign-in': ['ACCOUNT_SIGN_IN_REQUIRED', 'ACCOUNT_TOKEN_INVALID'],
}).flatMap(([kind, codes]) => codes.map(code => [code, kind])))
const TITLES = Object.freeze({ quota: '额度已用完', 'rate-limit': '暂时被限流', credential: '密钥缺失或无效', 'sign-in': '登录已失效' })
// What the user is told of a failure that is none of these.
const UNKNOWN = '这一轮没有完成'
// A limit that lifts later than this is one to tell the user of, not to wait for.
export const LIMIT_WAIT_MS = 5 * 60_000
const DAY_MS = 24 * 60 * 60_000

/** @returns {'quota' | 'rate-limit' | 'credential' | 'sign-in' | null} what an error code says; null for any other failure. */
export const failureKind = code => KINDS.get(code) ?? null

/** A failure of one of these kinds in one line, `engine` being whose model it was. */
export const failureTitle = (kind, engine) => `${!engine || engine === 'dsh' ? '当前模型' : engineName(engine)} ${TITLES[kind]}`

/**
 * When the provider says the limit lifts: `resetsAt`/`resets_at` (epoch seconds, epoch ms or a date string), else the "try again at …" tail of its message.
 * @param {{ resetsAt?: number | string, resets_at?: number | string, message?: string } | null | undefined} content
 * @param {number} [now] - the time of the failure, for a message that names only an hour; without it such a message says nothing.
 * @returns {number | null} in epoch ms.
 */
export function recoversAt(content, now) {
  const given = content?.resetsAt ?? content?.resets_at
  if (typeof given === 'number') return given < 1e12 ? given * 1000 : given
  const written = given ?? (typeof content?.message === 'string' ? content.message.match(/try again at ([^.]+?)\.?$/i)?.[1].replace(/(\d)(st|nd|rd|th)\b/g, '$1') : null)
  if (written === null || written === undefined) return null
  const date = new Date(written).getTime()
  if (!Number.isNaN(date)) return date
  if (now === undefined) return null
  const today = new Date(`${new Date(now).toDateString()} ${written}`).getTime()
  if (Number.isNaN(today)) return null
  // The hour alone is given to the minute, so one that has just begun may still be meant.
  return today + 60_000 < now ? today + DAY_MS : Math.max(today, now)
}

/** A time as "12 月 22 日 16:27 恢复". */
export function recoveryText(at) {
  const date = new Date(at)
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} 恢复`
}

/**
 * What a failed request comes to.
 * @typedef {object} Failure
 * @property {boolean} waits - the account is limited for a moment: ask again, after `retryAfterMs` when that is known.
 * @property {number} [retryAfterMs]
 * @property {boolean} final - asking again changes nothing until the user does something or the time has come.
 * @property {string} words - why, for the user; never an engine's own words.
 */

/**
 * @param {Error & { code?: string, engine?: string, status?: number, retryAfterMs?: number, failure?: { code?: string, status?: number, message?: string, providerRetryAfterMs?: number } }} error -
 *   an engine's; `engine` says whose. The host's own errors (PartnerError) speak to the user already.
 * @param {number} [now]
 * @returns {Failure}
 */
export function failureOf(error, now = Date.now()) {
  const { failure } = error ?? {}
  const kind = failureKind(failure?.code) ?? failureKind(error?.code) ?? ((failure?.status ?? error?.status) === 429 ? 'rate-limit' : null)
  if (!kind) return { waits: false, final: false, words: error?.name === 'PartnerError' ? error.message : UNKNOWN }
  const at = recoversAt(error, now) ?? recoversAt(failure, now)
  const retryAfterMs = error.retryAfterMs ?? failure?.providerRetryAfterMs ?? (at === null ? undefined : Math.max(0, at - now))
  const known = retryAfterMs !== undefined
  // Quota is gone until the provider says otherwise; a rate limit lifts by itself.
  if (kind === 'rate-limit' && !(retryAfterMs > LIMIT_WAIT_MS) || kind === 'quota' && retryAfterMs <= LIMIT_WAIT_MS) return { waits: true, ...(known ? { retryAfterMs } : {}), final: false, words: failureTitle(kind, error.engine) }
  return { waits: false, final: true, words: [failureTitle(kind, error.engine), known ? recoveryText(now + retryAfterMs) : ''].filter(Boolean).join('，') }
}
