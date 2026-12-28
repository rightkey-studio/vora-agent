/**
 * How far a new installation has come: `open` asks the questions, `login` waits for the account the 画布 mode needs,
 * `engines` connects an engine, `done` is the app. Left half-way, it goes on there next time; the questions start over.
 */
const KEY = 'vora.setup.v1', STEPS = ['open', 'login', 'engines', 'done']

export const keepStep = step => localStorage.setItem(KEY, step)

/**
 * Call it before the first render: the login stage has to know whether it is wanted yet.
 * @param {boolean} first Whether the app never ran in this data folder.
 * @param {ReturnType<typeof import('../../../packages/account/session-store.js').createSessionStore>} session
 */
export function beginSetup(first, session) {
  const kept = localStorage.getItem(KEY), step = STEPS.includes(kept) ? kept : first ? 'open' : 'done'
  keepStep(step)
  if (step === 'open') session.hold()
  else if (step === 'login') session.requestFor('canvas')
  return step
}
