// The DeepSeek account, read from the Host service DeepSeek Harness ships for it (`remote.account`, package
// @deepseek-ai/dsh-deepseek-account; KB-285). Signing in is the official browser OAuth: the Host starts the attempt, the
// Desktop main process opens the authorize page while the attempt waits on the browser, and the token stays in the
// Host's credential store. Once stored, the `deepseek-account` model provider lists the account's models, so the
// models a signed-in user can pick come from the same place as upstream. Balance is the Platform's wallet summary;
// usage and top-up are Platform pages, opened in the browser.

const IN_FLIGHT = new Set(['initializing', 'waiting-browser', 'exchanging', 'committing'])

const unwrap = (reply) => { if (!reply?.ok) throw new Error(reply?.error?.message ?? 'no reply'); return reply.value }

// The callback origin the Host registers its loopback route on: the Host's own web server, as the account plugin does.
function callbackOrigin() {
  const base = globalThis.__DSH_TRANSPORT__?.streamBaseUrl
  return base === undefined ? window.location.origin : new URL(base).origin
}

// state.status: 'unavailable' until the Host answers (or when it ships no account service), then 'signed-out' or
// 'signed-in'. `attempt` is the sign-in in flight; `profile` and `balance` are null until read, 'failed' when the read
// failed.
export function createDeepSeekAccount() {
  let state = { status: 'unavailable', attempt: null, links: null, profile: null, balance: null, error: null }
  let source = null
  let generation = 0
  const listeners = new Set()
  const publish = (next) => { state = { ...state, ...next }; for (const listener of listeners) listener() }
  const client = () => source.accountUi.clientMetadata(source.locale())

  async function readDetails() {
    const current = ++generation
    const [profile, balance] = await Promise.all([
      source.remote.account.getProfile(client()).then(unwrap).catch(() => ({ status: 'failed' })),
      source.remote.account.getBalance(client()).then(unwrap).catch(() => ({ status: 'failed' })),
    ])
    if (current !== generation || state.status !== 'signed-in') return
    publish({
      profile: profile?.status === 'ready' ? profile.value : 'failed',
      balance: balance?.status === 'ready' ? { wallets: balance.value, bonus: balance.bonusWallets } : 'failed',
    })
  }

  function apply(view) {
    const signedIn = view.status === 'credential-stored'
    const changed = signedIn !== (state.status === 'signed-in')
    const attempt = view.attempt && IN_FLIGHT.has(view.attempt.phase) ? view.attempt : null
    const failed = view.attempt && ['expired', 'failed'].includes(view.attempt.phase) ? view.attempt.phase : null
    publish({ status: signedIn ? 'signed-in' : 'signed-out', attempt, links: view.links, error: failed,
      ...(changed ? { profile: null, balance: null } : {}) })
    if (signedIn && (changed || state.profile === null)) readDetails()
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => state,
    // Called once the remotes are injected; returns the stream's disposer.
    connect({ remote, accountUi, locale }) {
      source = { remote, accountUi, locale }
      const stream = remote.$stream({ name: 'vora-deepseek-account', open: signal => remote.account.watch(signal), ended: () => new Error('account stream ended') })
      let open = true
      ;(async () => {
        try { for await (const frame of stream) if (open) apply(frame.value.state) }
        catch (error) { if (open) console.error('[dsh-vora] deepseek account stream', error) }
      })()
      return () => { open = false; generation++; source = null; stream.dispose(); publish({ status: 'unavailable', attempt: null }) }
    },
    refresh() { if (source !== null && state.status === 'signed-in') readDetails() },
    async signIn() {
      if (source === null || state.attempt !== null) return
      publish({ error: null })
      try { unwrap(await source.remote.account.startSignIn(client(), callbackOrigin(), 'desktop')) }
      catch (error) { console.error('[dsh-vora] deepseek sign-in', error); publish({ error: 'failed' }) }
    },
    async cancel() {
      if (source === null || state.attempt === null) return
      await source.remote.account.cancelSignIn(state.attempt.id).catch(() => {})
    },
    async signOut() {
      if (source === null) return
      unwrap(await source.remote.account.signOut(client()))
    },
  }
}

// Platform wallets are decimal strings; the first wallet of each kind carries the currency the account bills in.
export function formatWallet(wallets) {
  if (!Array.isArray(wallets) || wallets.length === 0) return null
  const sign = { CNY: '¥', USD: '$' }
  return wallets.map(wallet => `${sign[wallet.currency] ?? ''} ${Number(wallet.balance).toFixed(2)}`).join(' · ')
}
