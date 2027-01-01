import { existsSync, readFileSync, rmSync } from 'node:fs'
import { SignInError } from './errors.js'
import { writePrivateFile } from './files.js'

// 2: the record carries the provider's credentials and the account's balance (2026-12-07, real Vora sign-in).
const FORMAT = 2
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
// Refresh this long before the access token runs out, so a request never starts with one about to expire.
const REFRESH_MARGIN_MS = 60_000
// How often a read goes back to Vora to see that this computer is still signed in, and how long it waits for that.
const CHECK_EVERY_MS = 60_000
const CHECK_WAIT_MS = 2_000
const FRESH_WAIT_MS = 10_000

function validAccount(account) {
  if (account === null || typeof account !== 'object') throw new Error('provider returned no account')
  // The avatar is an expiring signed address: shown, never kept as the account's identity; every check refreshes it.
  const { id, name, email = null, avatar = null } = account
  if (!text(id, 128) || !text(name, 80) || !(email === null || text(email, 254))) throw new Error('provider returned an invalid account')
  return { id, name, email, avatar: text(avatar, 4096) && /^https?:\/\//.test(avatar) ? avatar : null }
}

function validCredentials(credentials) {
  if (credentials === undefined || credentials === null) return null
  const { accessToken, refreshToken, expiresAt, scope = '' } = credentials
  if (!text(accessToken, 512) || !text(refreshToken, 512) || !Number.isFinite(expiresAt)) throw new Error('provider returned invalid credentials')
  return { accessToken, refreshToken, expiresAt, scope: String(scope) }
}

const validCredits = (value) => (Number.isFinite(value) ? value : null)

function load(file, provider) {
  let raw
  try { raw = readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  // A record this version cannot read signs the user out rather than trusting it; the next sign-in replaces it.
  try {
    const record = JSON.parse(raw)
    if (record?.format !== FORMAT) throw new Error('unknown format')
    // A session from another provider (the mock one, say) is not a Vora sign-in.
    if (record.provider !== provider) throw new Error(`signed in through ${record.provider}, not ${provider}`)
    return { ...record, account: validAccount(record.account), credentials: validCredentials(record.credentials), credits: validCredits(record.credits) }
  } catch (error) {
    console.error(`[dsh-vora] ignoring unreadable session ${file}: ${error.message}`)
    return null
  }
}

function persist(file, record) {
  try { writePrivateFile(file, JSON.stringify(record, null, 2) + '\n') } catch (error) {
    console.error(`[dsh-vora] could not save ${file}: ${error.message}`)
    throw new SignInError('storage', error.message)
  }
}

const settleWithin = (promise, ms) => Promise.race([promise.catch(() => {}), new Promise(resolve => setTimeout(resolve, ms).unref?.())])

// The signed-in account, kept in a Host-private file. Callers only get the public view: status, provider, account and
// balance, never what the provider stored to stay signed in.
//
// Signing in is optional: a user who skips it is a guest (`guest: true` in the signed-out view) and keeps working
// with everything that does not need a Vora account. The choice is kept on this computer until they sign in or out.
//
// `onInterface` hears who is signed in: when the session opens, signs in and signs out. Right after signing in it also
// receives the interface token (null when none was issued), which this class neither keeps nor uses.
//
// A session file that cannot be read right now may hold a good sign-in: it stays, `onInterface` hears nothing, and the
// signed-out view carries the `storage` failure until a later read finds out.
//
// A browser sign-in waits for the user in another app for minutes, so it runs in the background: sign-in answers at
// once with `waiting`, and reads report the outcome (signed in, or `failure` until the next attempt).
export class VoraSession {
  #file
  #guestFile
  #guest
  #provider
  #onInterface
  #now
  #record = null
  #unread = true
  // The sign-in in progress: { method, via, controller, promise }.
  #flow = null
  #failure = null
  #refreshing = null
  #checking = null
  // Bumped by every sign-out, so work that was still running when the user signed out is discarded.
  #epoch = 0

  constructor({ file, guestFile = null, provider, onInterface = () => {}, now = Date.now }) {
    this.#file = file
    this.#guestFile = guestFile
    this.#provider = provider
    this.#onInterface = onInterface
    this.#now = now
    this.#guest = guestFile !== null && existsSync(guestFile)
    this.#read()
  }

  get signedIn() { return this.#record !== null }

  view() {
    if (this.#record === null) {
      return {
        status: 'signed-out',
        provider: this.#provider.id,
        ...(this.#guest ? { guest: true } : {}),
        ...(this.#flow?.method === 'browser' ? { waiting: this.#flow.via ?? 'browser' } : {}),
        ...(this.#failure ? { failure: this.#failure.toJSON() } : {}),
      }
    }
    const { provider, account, credits } = this.#record
    return { status: 'signed-in', provider, account: { ...account }, credits }
  }

  // The view for a page: signed out, with the methods Vora offers; signed in, after making sure (briefly) that Vora
  // still knows this computer. `fresh`: the balance was just spent or topped up and is read again now. A read that
  // meets another under way waits for it, so its answer is not the older one.
  async get({ fresh = false } = {}) {
    this.#read()
    if (this.#record?.credentials && (fresh || this.#checking || this.#now() - (this.#record.checkedAt ?? 0) >= CHECK_EVERY_MS)) await settleWithin(this.#check(), fresh ? FRESH_WAIT_MS : CHECK_WAIT_MS)
    return this.withMethods(this.view())
  }

  // Every signed-out answer carries the ways in, so the page never draws a partial row (after signing out too).
  async withMethods(view) {
    return view?.status === 'signed-out' && !view.methods ? { ...view, methods: await this.#provider.options?.() ?? { email: true, providers: [] } } : view
  }

  async sendCode(email) {
    this.#failure = null
    await this.#provider.sendCode(email)
    return { sent: true }
  }

  // Email: answers when signed in or refused. Browser: answers at once; the outcome shows up in later reads.
  async signIn(input = {}) {
    this.#read()
    if (this.#record) return this.view()
    // Another way in replaces a browser sign-in still waiting; the same way again joins it.
    if (this.#flow) {
      if (this.#flow.method === input.method && this.#flow.via === (input.provider ?? null)) return input.method === 'browser' ? this.view() : this.#flow.promise
      this.#stopFlow()
    }
    this.#failure = null
    const epoch = this.#epoch
    const controller = new AbortController()
    const flow = { method: input.method, via: input.provider ?? null, controller }
    flow.promise = this.#provider.signIn(input, { signal: controller.signal }).then((result) => {
      if (epoch !== this.#epoch || this.#flow !== flow) return this.view()
      const record = {
        format: FORMAT, provider: this.#provider.id, account: validAccount(result?.account), credits: validCredits(result?.credits),
        credentials: validCredentials(result?.credentials), signedInAt: new Date(this.#now()).toISOString(), checkedAt: this.#now(),
      }
      this.#save(record)
      this.#onInterface({ owner: record.account.id, credentials: validCredentials(result?.interfaceCredentials) })
      this.#leaveGuest()
      return this.view()
    }).finally(() => { if (this.#flow === flow) this.#flow = null })
    this.#flow = flow
    if (input.method !== 'browser') return flow.promise
    flow.promise.catch((error) => {
      if (epoch !== this.#epoch || controller.signal.aborted) return
      console.error('[dsh-vora] browser sign-in failed:', error?.detail ?? error)
      this.#failure = error instanceof SignInError ? error : new SignInError('server')
    })
    return this.view()
  }

  // Go on without signing in.
  skip() {
    if (this.#record) return this.view()
    if (this.#guestFile) persist(this.#guestFile, { format: 1, since: new Date(this.#now()).toISOString() })
    this.#guest = true
    return this.view()
  }

  // The browser sign-in under way, opened again in the browser.
  async reopen() {
    if (this.#flow?.method === 'browser') await this.#provider.reopen?.()
    return this.view()
  }

  cancel() {
    this.#stopFlow()
    this.#failure = null
    return this.view()
  }

  // Forgets the record at once; telling Vora (so this computer leaves「已连接的 Agent」) happens on the side.
  signOut() {
    this.#epoch += 1
    this.#stopFlow()
    this.#failure = null
    const credentials = this.#record?.credentials
    rmSync(this.#file, { force: true })
    this.#unread = false
    this.#record = null
    this.#onInterface({ owner: null })
    // Signing out is a choice about the account, so the entry stage asks again instead of resuming as a guest.
    this.#leaveGuest()
    this.#refreshing = null
    this.#checking = null
    if (credentials && this.#provider.revoke) {
      this.#provider.revoke(credentials).catch(error => console.error('[dsh-vora] revoking on sign-out failed:', error?.detail ?? error))
    }
    return this.view()
  }

  // A live access token for Vora (MCP and the account routes), refreshed when due. Throws SignInError('signed-out')
  // when Vora no longer accepts this computer, which also signs it out here.
  async accessToken() {
    this.#read()
    if (this.#unread) throw new SignInError('storage', 'the session file could not be read')
    const record = this.#record
    if (record === null || !record.credentials) throw new SignInError('signed-out', 'not signed in to Vora')
    if (record.credentials.expiresAt - this.#now() > REFRESH_MARGIN_MS) return record.credentials.accessToken
    this.#refreshing ??= this.#refresh(record).finally(() => { this.#refreshing = null })
    return this.#refreshing
  }

  // Opens the session file, again on later calls as long as it cannot be read. Left alone while a new sign-in is under way.
  #read() {
    if (!this.#unread || this.#flow) return
    try { this.#record = load(this.#file, this.#provider.id) } catch (error) {
      console.error(`[dsh-vora] the session file could not be read: ${error.message}`)
      this.#failure = new SignInError('storage', error.message)
      return
    }
    this.#unread = false
    this.#failure = null
    if (this.#record) this.#guest = false
    this.#onInterface({ owner: this.#record?.account.id ?? null })
  }

  #leaveGuest() {
    this.#guest = false
    if (this.#guestFile) rmSync(this.#guestFile, { force: true })
  }

  #stopFlow() {
    if (!this.#flow) return
    this.#flow.controller.abort(new SignInError('cancelled'))
    this.#flow = null
  }

  async #refresh(record) {
    const epoch = this.#epoch
    try {
      const credentials = validCredentials(await this.#provider.refresh(record.credentials))
      if (epoch !== this.#epoch || this.#record !== record) throw new SignInError('signed-out', 'signed out while refreshing')
      this.#save({ ...record, credentials })
      return credentials.accessToken
    } catch (error) {
      if (error instanceof SignInError && error.code === 'signed-out' && epoch === this.#epoch && this.#record === record) this.#forget('the refresh token was refused')
      throw error
    }
  }

  // Reads the account again: the name or balance may have changed, or the user disconnected this computer on the web.
  // Only Vora saying no signs out; an unreachable Vora keeps the user signed in.
  #check() {
    this.#checking ??= (async () => {
      const epoch = this.#epoch
      try {
        await this.accessToken()
        const record = this.#record
        const { account, credits } = await this.#provider.account(record.credentials)
        if (epoch === this.#epoch && this.#record === record) this.#save({ ...record, account: validAccount(account), credits: validCredits(credits), checkedAt: this.#now() })
      } catch (error) {
        if (error instanceof SignInError && error.code === 'signed-out' && epoch === this.#epoch && this.#record) this.#forget('Vora no longer accepts this computer')
        else console.error('[dsh-vora] checking the session failed:', error?.detail ?? error)
      }
    })().finally(() => { this.#checking = null })
    return this.#checking
  }

  // Written before it is used: Vora answers a spent refresh token again only until the pair it became is used, so a pair
  // that exists in memory alone would end the whole sign-in after a restart.
  #save(record) {
    persist(this.#file, record)
    this.#unread = false
    this.#record = record
  }

  #forget(reason) {
    console.error(`[dsh-vora] signed out: ${reason}`)
    this.#epoch += 1
    rmSync(this.#file, { force: true })
    this.#record = null
    this.#onInterface({ owner: null })
    this.#failure = new SignInError('signed-out')
  }
}
