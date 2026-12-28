/** How calls are held: every setting MOSS offers for a voice call, and which parts of the partner's context go along. */
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** `null` leaves a value to MOSS, which does not say what its own is. */
export const CALL_DEFAULTS = Object.freeze({
  preset: 'normal',
  manner: '一对一的电话。对方停顿可能是在想词，话明显没说完就继续等；说完了马上接。对方一开口就停下来听，不抢话。',
  interrupt: 'moss', threshold: null,
  speed: 1, volume: 0, lead: null, language: 'auto', standby: null,
  profile: true, memory: true, history: true,
})

const scenario = ({ preset, manner }) => ({ preset, ...(manner && { description: manner }) })

/** @returns {object} The part of a call's `session` that comes from the settings. */
export const sessionSettings = settings => ({ scenario: scenario(settings), reply_language: settings.language, idle_timeout_s: settings.standby })

const input = threshold => ({ action: 'media.input.configure', vad_threshold: threshold })
const output = values => ({ action: 'media.output.configure', ...values })

/** @returns {object[]} What is sent once a call is through. Each stands alone, so one MOSS refuses does not take the others with it. */
export const openingEvents = ({ threshold, speed, volume, lead }) => [
  threshold !== null && input(threshold), speed !== 1 && output({ speed }), volume !== 0 && output({ volume_db: volume }), lead !== null && output({ delivery_lead_ms: lead }),
].filter(Boolean)

/** @returns {object[]} What brings a call under way from the old settings to the new. MOSS has no way back to its own threshold, so that one waits for the next call. */
export function changeEvents(before, after) {
  const changed = key => before[key] !== after[key]
  const session = {
    ...((changed('preset') || changed('manner')) && { scenario: scenario(after) }),
    ...(changed('language') && { reply_language: after.language }), ...(changed('standby') && { idle_timeout_s: after.standby }),
  }
  return [
    Object.keys(session).length > 0 && { action: 'session.update', session },
    changed('threshold') && after.threshold !== null && input(after.threshold),
    changed('speed') && output({ speed: after.speed }), changed('volume') && output({ volume_db: after.volume }), changed('lead') && output({ delivery_lead_ms: after.lead ?? 0 }),
  ].filter(Boolean)
}

/** @param {string} home Where the Host keeps its own files. @returns {{ get: () => object, set: (patch: object) => object }} */
export function openCallSettings(home) {
  const file = join(home, 'voice-call.json')
  let own = {}
  try { own = JSON.parse(readFileSync(file, 'utf8')) } catch (error) { if (error.code !== 'ENOENT') console.error('voice: call settings not read, using the defaults:', error.message) }
  const get = () => ({ ...CALL_DEFAULTS, ...own })
  return {
    get,
    set(patch) {
      // Only what differs is kept, so a better default reaches everyone who left it alone.
      const next = Object.fromEntries(Object.entries({ ...own, ...patch }).filter(([key, value]) => value !== CALL_DEFAULTS[key]))
      writeFileSync(file + '.new', JSON.stringify(next), { mode: 0o600 })
      renameSync(file + '.new', file)
      own = next
      return get()
    },
  }
}
