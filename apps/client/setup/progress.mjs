/**
 * How far an installation has come: `open` asks the questions, `login` waits for the account the 画布 mode needs,
 * `engines` connects an engine, `done` is the app. Left half-way, it goes on there next time; the questions start over.
 * A release may send everybody through again: `onboardingVersion` in release.json (docs/release.md).
 */
import release from '../../../release.json' with { type: 'json' }
import { compareVersions } from '../preferences/changes.js'

const KEY = 'vora.setup.v1', STEPS = ['open', 'login', 'engines', 'done']
/** The `onboardingVersion` an installation was last sent through for. Without one it dates from before there was any. */
const ROUND = 'vora.setup.round', BEFORE = '0.1.13'

export const keepStep = step => localStorage.setItem(KEY, step)

/**
 * Call it before the first render: the login stage has to know whether it is wanted yet.
 * @param {boolean} first Whether the app never ran in this data folder.
 * @param {ReturnType<typeof import('../../../packages/account/session-store.js').createSessionStore>} session
 * @param {string} [round] The release everybody has to have gone through the pages for.
 */
export function beginSetup(first, session, round = release.onboardingVersion) {
  const kept = localStorage.getItem(KEY), again = compareVersions(localStorage.getItem(ROUND) ?? BEFORE, round) < 0
  const step = again ? 'open' : STEPS.includes(kept) ? kept : first ? 'open' : 'done'
  // Kept as they begin: whoever quits half-way goes on there instead of starting again.
  if (again) localStorage.setItem(ROUND, round)
  keepStep(step)
  if (step === 'open') session.hold()
  else if (step === 'login') session.requestFor('canvas')
  return step
}
