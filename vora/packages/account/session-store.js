import { RPC_CHANNEL } from './contract.js'

// A refusal from the Host in words; `field` names the input it belongs to (email, code), if any.
export class RequestError extends Error {
  constructor(message, { code = 'failed', field = null } = {}) {
    super(message)
    this.code = code
    this.field = field
  }
}

export function createCall(rpc) {
  return async (endpoint, payload = {}) => {
    const result = await rpc.call(RPC_CHANNEL, endpoint, payload)
    if (result?.ok === true) return result.value
    throw new RequestError(result?.error?.message || '登录服务没有响应，请重试', { code: result?.error?.code, field: result?.error?.details?.field ?? null })
  }
}

// One snapshot shared by the gate and the account entry.
// - `session` is null until the Host first answers.
// - `busy` names the user's request in flight (a background read shows nothing).
// - `error` is what the last failed request said: { code, message, field }.
// - `sent` is the address the last code went to, while the code step is open.
// - `prompting`: a guest asked to sign in (something they opened needs a Vora account); the stage shows until they
//   sign in or close it.
// - `wanted` is what a new installation wants from the stage: `later` keeps it away while the first pages are up, any
//   other reason (`canvas`) asks for an account and names what it is for; null is the stage's own rule.
// One user request at a time; reads are skipped while one runs, and an answer older than the latest request is dropped.
export function createSessionStore(call, { now = Date.now } = {}) {
  let state = { session: null, busy: null, error: null, sent: null, prompting: false, wanted: null }
  let action = null
  let latest = 0
  const listeners = new Set()
  const set = (patch) => { state = { ...state, ...patch }; for (const listener of listeners) listener() }
  // Once signed in there is nothing left to prompt for; a later sign-out starts from the stage, not from a prompt.
  const withSession = (session) => (session?.status === 'signed-in' ? { session, prompting: false, wanted: null } : { session })
  const failure = (error) => (error instanceof RequestError ? { code: error.code, message: error.message, field: error.field } : { code: 'local', message: '连不上 Vora Agent 的本地服务，请重试', field: null })

  const read = async (payload = {}) => {
    if (action) return
    const id = ++latest
    try {
      const session = await call('session/get', payload)
      if (id === latest) set({ ...withSession(session), ...(state.session === null ? { error: null } : {}) })
    } catch (error) {
      // A failed background read never signs the user out; only the very first one has nothing else to show.
      if (id === latest && state.session === null) set({ error: failure(error) })
    }
  }

  const act = async (busy, endpoint, payload, apply = withSession) => {
    if (action) return
    action = busy
    const id = ++latest
    set({ busy, error: null })
    try {
      const value = await call(endpoint, payload)
      if (id === latest) set(apply(value))
    } catch (error) {
      if (id === latest) set({ error: failure(error) })
    } finally {
      action = null
      set({ busy: null })
    }
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => state,
    // Another window may have signed in or out meanwhile; a browser sign-in finishes in another app.
    refresh: () => read(),
    // Credits were just spent or bought: the balance is read from Vora now, not within the minute.
    refreshCredits: () => read({ fresh: true }),
    sendCode: (email) => act('send-code', 'session/send-code', { email }, () => ({ sent: { email, at: now() } })),
    signInWithCode: (email, code) => act('sign-in', 'session/sign-in', { method: 'email', email, code }),
    signInWithBrowser: (provider = null) => act(provider ?? 'browser', 'session/sign-in', { method: 'browser', ...(provider ? { provider } : {}) }),
    reopen: () => act('reopen', 'session/reopen', {}),
    cancel: () => act('cancel', 'session/cancel', {}),
    signOut: () => act('sign-out', 'session/sign-out', {}, (session) => ({ session, sent: null, prompting: false })),
    skip: () => act('skip', 'session/skip', {}, (session) => ({ session, sent: null, wanted: null })),
    hold: () => set({ wanted: 'later' }),
    requestFor: (reason) => set({ wanted: reason, error: null }),
    // A guest reaching something that needs the account; closing the stage again leaves them a guest.
    requestSignIn: () => { if (state.session?.status !== 'signed-in' && !state.prompting) set({ prompting: true, error: null }) },
    // A browser sign-in still waiting is called off with it, so it cannot sign in behind the user's back.
    dismissSignIn: async () => {
      if (!state.prompting || action) return
      if (state.session?.waiting) await act('cancel', 'session/cancel', {})
      set({ prompting: false, sent: null, error: null })
    },
    // Back from the code step to the address.
    changeEmail: () => set({ sent: null, error: null }),
    clearError: () => { if (state.error) set({ error: null }) },
  }
}
