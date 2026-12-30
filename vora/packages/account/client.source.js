import { Checkbox } from 'radix-ui'
import { Fragment, createElement as h, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Cancel01Icon, ComputerIcon, Globe02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button, Tooltip as ShellTooltip } from '../ui/index.jsx'
import { CreditIris } from './credit-iris.js'
import { GATE_BOOT_ID, GATE_LAYER, GATE_LIVE_FLAG, GATE_OPEN_ATTRIBUTE } from './contract.js'
import { MENU_ROW, attachMenuHighlight } from './menu-highlight.js'
import { Avatar } from './avatar.js'
import { createDeepSeekAccount } from './deepseek-account.js'
import { MODEL_WAY_GLYPHS, registerHeroStart } from './hero-start.js'
import { createModelReadiness } from './model-readiness.js'
import { createCall, createSessionStore } from './session-store.js'
import { BOOT_MIN_MS, BRAND_INNER, STAGE_CSS } from './stage.js'
import { mountSide } from '../theme/live2d/figure.js'
import { mountSeason } from '../theme/season/scene.js'
import { STYLES } from './styles.js'
import { WORDS, Words, said, useWords } from './words.js'
import { LEGAL } from './legal.js'

export const inject = ['slots', 'connection']
const LAUNCHER_PRIORITY = -1

// Agreeing once is remembered on this device, as on Vora's own sign-in page.
const CONSENT_KEY = 'dsh-vora.consent'
const consent = {
  read() { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } },
  write(value) { try { value ? localStorage.setItem(CONSENT_KEY, '1') : localStorage.removeItem(CONSENT_KEY) } catch {} },
}

const signedIn = (state) => state.session?.status === 'signed-in'
// Past the stage: signed in, or a guest who has not been asked to sign in for something. The first pages come before it.
const admitted = (state) => signedIn(state) || (!state.prompting && (state.wanted ? state.wanted === 'later' : state.session?.guest === true))

function useSession(store) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

// The brand block is the first frame's markup verbatim (stage.js), so the handover does not move a pixel.
// She moves once a sign-in view is up: a returning user passes the stage in under a second and never loads her.
function StageBrand({ live }) {
  const ref = useRef(null)
  useEffect(() => live ? mountSide(ref.current.querySelector('.vora-stage-portrait')) : undefined, [live])
  return h('div', { ref, className: 'vora-stage-brand', dangerouslySetInnerHTML: { __html: BRAND_INNER } })
}

// While the stage is up, nothing outside it receives keys or focus. Capture-phase listeners on window run before any
// shell handler and hold even when shell code rewrites `inert` on its own nodes (KB-262). Each view has at most one
// text field, so Tab has nowhere to go (U-034): left alone it would carry focus out of the page into the browser's UI.
// Esc closes a stage that can be closed (`onEscape`); it is read here because a click on the stage's empty area leaves
// focus on <body>, outside the stage, where the guard below swallows every key before any later listener.
function useKeepInside(ref, active, onEscape) {
  useEffect(() => {
    if (!active) return undefined
    const outside = (event) => !ref.current?.contains(event.target)
    const holdFocus = (event) => { if (outside(event)) { event.stopImmediatePropagation(); ref.current?.querySelector('input, button')?.focus({ preventScroll: true }) } }
    const holdKey = (event) => {
      if (onEscape && event.type === 'keydown' && event.key === 'Escape' && !event.isComposing) { event.stopImmediatePropagation(); event.preventDefault(); onEscape() }
      else if (outside(event)) { event.stopImmediatePropagation(); event.preventDefault() }
      else if (event.key === 'Tab') event.preventDefault()
    }
    const guards = [['focusin', holdFocus], ['keydown', holdKey], ['keyup', holdKey]]
    for (const [type, listener] of guards) window.addEventListener(type, listener, true)
    return () => { for (const [type, listener] of guards) window.removeEventListener(type, listener, true) }
  }, [ref, active, onEscape])
}

function PrimaryButton({ label, busy, onClick, quiet = false }) {
  return h('button', {
    type: 'button',
    className: quiet ? 'vora-gate-secondary' : 'vora-gate-primary',
    'data-vora-glow': '',
    'aria-busy': busy || undefined,
    'aria-disabled': busy || undefined,
    onClick: () => { if (!busy) onClick() },
  }, h('span', { className: 'vora-gate-primary-label' }, label))
}

function Consent({ agreed, onChange, nudged }) {
  const t = useWords(), [agree, terms, and, privacy] = t.consent
  return h('div', { className: 'vora-stage-consent' },
    nudged && h('span', { className: 'vora-stage-bubble', role: 'alert' }, t.consentFirst),
    h(Checkbox.Root, { id: 'vora-stage-consent', className: 'vora-stage-check', checked: agreed, onCheckedChange: (value) => onChange(value === true) },
      h(Checkbox.Indicator, { className: 'vora-stage-check-mark' }, h(HugeiconsIcon, { icon: Tick02Icon, size: 10, strokeWidth: 2.5, absoluteStrokeWidth: true, 'aria-hidden': true }))),
    h('label', { htmlFor: 'vora-stage-consent' }, agree,
      h('a', { href: LEGAL.terms, target: '_blank', rel: 'noreferrer' }, terms), and,
      h('a', { href: LEGAL.privacy, target: '_blank', rel: 'noreferrer' }, privacy)))
}

// A text input with its own draft (U-083) and a field-level error bubble out of its top-right corner (U-108).
function Field({ id, value, onChange, onEnter, error, ...rest }) {
  return h('div', { className: 'vora-field' },
    h('input', {
      id,
      className: 'vora-field-input',
      value,
      spellCheck: false,
      'aria-invalid': error ? 'true' : undefined,
      'aria-describedby': error ? `${id}-error` : undefined,
      onChange: (event) => onChange(event.target.value),
      onKeyDown: (event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onEnter() } },
      ...rest,
    }),
    error && h('span', { id: `${id}-error`, className: 'vora-field-bubble', role: 'alert' }, error))
}

const fieldError = (state, field, t) => (state.error?.field === field ? said(state.error, t) : null)
// What the panel says under its title: a panel-level error, a browser sign-in that failed, or the default line.
function Sub({ state, children }) {
  const t = useWords(), error = state.error && !state.error.field ? state.error : state.session?.failure
  return error ? h('p', { className: 'vora-stage-sub', role: 'alert' }, said(error, t)) : h('p', { className: 'vora-stage-sub' }, children)
}
const Title = ({ children }) => h('h1', { id: 'vora-stage-title', className: 'vora-stage-title' }, children)
const methodsOf = (state) => state.session?.methods ?? { email: true, providers: [] }

// Signing in is optional (system-architecture §2.1): the first stage offers to go on without it, and a guest asked to
// sign in for something closes the stage instead (the button or Esc) and stays a guest. Skipping needs no consent.
function SkipRow({ store, state }) {
  const t = useWords()
  if (state.prompting) return null
  return h('div', { className: 'vora-stage-links', 'data-single': '' },
    h('button', { type: 'button', className: 'vora-stage-link', 'data-quiet': '', 'aria-busy': state.busy === 'skip' || undefined, onClick: () => { if (!state.busy) store.skip() } }, state.wanted === 'canvas' ? t.withoutCanvas : t.skip))
}

// What the stage is up for: a new installation, a feature that needs the account, or the canvas mode just chosen.
const askOf = (state, t) => state.wanted === 'canvas' ? [t.signInTo, t.forCanvas] : state.prompting ? [t.signInTo, t.forFeature] : [t.welcome, null]

function EmailView({ store, state, guard, draft }) {
  const t = useWords(), [title, why] = askOf(state, t)
  const [email, setEmail] = draft
  const methods = methodsOf(state)
  const send = () => guard(() => store.sendCode(email.trim()))
  if (!methods.email) {
    return h(Fragment, null,
      h(Title, null, title),
      h(Sub, { state }, why ?? t.inBrowser),
      h('div', { className: 'vora-stage-actions' },
        h(PrimaryButton, { label: t.browser, busy: state.busy === 'browser', onClick: () => guard(() => store.signInWithBrowser()) }),
        h(SkipRow, { store, state })))
  }
  return h(Fragment, null,
    h(Title, null, title),
    h(Sub, { state }, state.session?.provider === 'mock' ? t.mock : why ?? t.about),
    h('div', { className: 'vora-stage-actions' },
      h(Field, {
        id: 'vora-stage-email', type: 'email', value: email, placeholder: t.email, autoComplete: 'email', autoFocus: true, 'aria-label': t.email,
        error: fieldError(state, 'email', t), onChange: (value) => { setEmail(value); store.clearError() }, onEnter: send,
      }),
      h(PrimaryButton, { label: t.sendCode, busy: state.busy === 'send-code', onClick: send }),
      // One way through the browser (2026-12-07): Google, GitHub and the rest are chosen on Vora's own sign-in page.
      h('div', { className: 'vora-stage-or', 'aria-hidden': 'true' }, h('i'), t.or, h('i')),
      h(PrimaryButton, { label: t.browser, quiet: true, busy: state.busy === 'browser', onClick: () => guard(() => store.signInWithBrowser()) }),
      h(SkipRow, { store, state })))
}

const CODE_LENGTH = 6
const COOLDOWN_SECONDS = 60

function useCountdown(since) {
  const left = () => Math.max(0, COOLDOWN_SECONDS - Math.floor((Date.now() - since) / 1000))
  const [seconds, setSeconds] = useState(left)
  useEffect(() => {
    setSeconds(left())
    const timer = setInterval(() => { const value = left(); setSeconds(value); if (value === 0) clearInterval(timer) }, 1000)
    return () => clearInterval(timer)
  }, [since])
  return seconds
}

function CodeView({ store, state }) {
  const t = useWords(), sent = state.sent ?? { email: '', at: 0 }
  const [code, setCode] = useState('')
  const seconds = useCountdown(sent.at)
  const submit = (value = code) => { if (value.trim()) store.signInWithCode(sent.email, value.trim()) }
  // The code arrives whole (typed or pasted from the mail): six digits sign in without another click (U-050).
  const change = (value) => {
    const next = value.replace(/\s+/g, '').slice(0, CODE_LENGTH)
    setCode(next)
    store.clearError()
    if (/^\d{6}$/.test(next) && state.busy !== 'sign-in') submit(next)
  }
  return h(Fragment, null,
    h(Title, null, t.enterCode),
    h(Sub, { state }, t.sentTo(sent.email)),
    h('div', { className: 'vora-stage-actions' },
      h(Field, {
        id: 'vora-stage-code', value: code, placeholder: t.codeHint, inputMode: 'numeric', autoComplete: 'one-time-code',
        autoFocus: true, maxLength: CODE_LENGTH, 'aria-label': t.code, 'data-code': '', error: fieldError(state, 'code', t), onChange: change, onEnter: () => submit(),
      }),
      h(PrimaryButton, { label: t.signIn, busy: state.busy === 'sign-in', onClick: () => submit() }),
      h('div', { className: 'vora-stage-links' },
        h('button', { type: 'button', className: 'vora-stage-link', onClick: store.changeEmail }, t.changeEmail),
        seconds > 0
          ? h('span', { className: 'vora-stage-hint' }, t.resendIn(seconds))
          : h('button', { type: 'button', className: 'vora-stage-link', 'aria-busy': state.busy === 'send-code' || undefined, onClick: () => store.sendCode(sent.email) }, t.resend))))
}

// Waiting on the browser: the same line as Vora's consent page (this computer — the browser), a light running along it.
function BrowserView({ store, state }) {
  const t = useWords()
  return h(Fragment, null,
    h(Title, null, t.finish),
    h(Sub, { state }, t.opened),
    h('div', { className: 'vora-stage-wire', role: 'status', 'aria-label': t.waiting },
      h('span', { className: 'vora-stage-wire-end' }, h(HugeiconsIcon, { icon: ComputerIcon, size: 18, strokeWidth: 1.5, 'aria-hidden': true })),
      h('span', { className: 'vora-stage-wire-line', 'aria-hidden': 'true' }, h('i')),
      h('span', { className: 'vora-stage-wire-end' }, h(HugeiconsIcon, { icon: Globe02Icon, size: 18, strokeWidth: 1.5, 'aria-hidden': true }))),
    h('div', { className: 'vora-stage-actions' },
      h(PrimaryButton, { label: t.reopen, quiet: true, busy: state.busy === 'reopen', onClick: store.reopen }),
      h('button', { type: 'button', className: 'vora-stage-link', 'aria-busy': state.busy === 'cancel' || undefined, onClick: store.cancel }, t.cancel)))
}

// The panel's content by what is known: nothing yet → "connecting" (or retry); signed out → the address, the code or
// the browser wait. Once admitted the stage only fades: a sign-in view stays if the user just signed in or skipped on
// it, and a returning user or guest keeps "connecting", so the login panel never flashes past them.
const SIGN_IN_VIEWS = ['login', 'code', 'browser']
const viewOf = (state, current) => {
  if (state.session === null) return state.error ? 'retry' : 'boot'
  if (admitted(state)) return SIGN_IN_VIEWS.includes(current) ? current : 'boot'
  if (state.session.waiting) return 'browser'
  return state.sent ? 'code' : 'login'
}

function View({ name, store, state, guard, draft }) {
  const t = useWords()
  if (name === 'login') return h(EmailView, { store, state, guard, draft })
  if (name === 'code') return h(CodeView, { store, state })
  if (name === 'browser') return h(BrowserView, { store, state })
  if (name === 'retry') {
    return h(Fragment, null,
      h(Title, null, t.failed),
      h('p', { className: 'vora-stage-sub', role: 'alert' }, state.error && said(state.error, t)),
      h('div', { className: 'vora-stage-actions' }, h(PrimaryButton, { label: t.retry, busy: false, onClick: store.refresh })))
  }
  return h(Fragment, null,
    h(Title, null, t.connecting),
    h('span', { className: 'vora-stage-spinner', role: 'status', 'aria-label': t.connecting }))
}

// The old content fades while the new one rises in its place; the panel itself never changes size.
function useViewSwap(state) {
  const [shown, setShown] = useState({ current: viewOf(state, null), leaving: null, swapped: false })
  const view = viewOf(state, shown.current)
  if (shown.current !== view) setShown({ current: view, leaving: shown.current, swapped: true })
  const settle = () => setShown((value) => ({ ...value, leaving: null }))
  return { ...shown, settle }
}

// A browser sign-in finishes in another app: read again while it waits.
function usePollWhileWaiting(store, waiting) {
  useEffect(() => {
    if (!waiting) return undefined
    const timer = setInterval(store.refresh, 1500)
    return () => clearInterval(timer)
  }, [store, waiting])
}

function Dismiss({ store }) {
  const t = useWords()
  return h(ShellTooltip, { label: t.close, keys: ['Esc'], side: 'bottom' },
    h('button', { type: 'button', className: 'vora-stage-dismiss', 'aria-label': t.close, onClick: store.dismissSignIn },
      h(HugeiconsIcon, { icon: Cancel01Icon, size: 20, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })))
}

function Stage({ store, state, entering, closing, onClosed, renderConnecting }) {
  const ref = useRef(null)
  const dismissible = state.prompting && !closing
  useKeepInside(ref, !closing, dismissible ? store.dismissSignIn : null)
  usePollWhileWaiting(store, Boolean(state.session?.waiting))
  const { current, leaving, swapped, settle } = useViewSwap(state)
  const [agreed, setAgreed] = useState(consent.read)
  const [nudged, setNudged] = useState(false)
  const draft = useState('')
  const agree = (value) => { consent.write(value); setAgreed(value); if (value) setNudged(false) }
  // Every way in asks for the consent first; without it the bubble under the checkbox says so.
  const guard = (run) => { if (agreed) run(); else setNudged(true) }
  const view = (name, extra) => h('div', { key: name, className: 'vora-stage-view', ...extra }, h(View, { name, store, state, guard, draft }))
  const footShown = current === 'login' || current === 'code'
  // Someone who is only connecting is through before the first flake would show.
  const asking = SIGN_IN_VIEWS.includes(current)
  useEffect(() => asking ? mountSeason(ref.current, '.vora-stage-panel') : undefined, [asking])
  return h('div', {
    ref,
    className: 'vora-stage',
    // While it fades out, the window under it already takes the pointer, the keys and the focus.
    ...(closing ? { inert: '' } : { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vora-stage-title' }),
    'data-entering': entering ? '' : undefined,
    'data-closing': closing ? '' : undefined,
    onAnimationEnd: (event) => { if (closing && event.target === ref.current) onClosed() },
  },
    current === 'boot' && renderConnecting ? renderConnecting() : h('div', { className: 'vora-stage-column' },
      h(StageBrand, { live: asking }),
      h('div', { className: 'vora-stage-panel' },
        leaving && view(leaving, { 'data-leaving': '', 'aria-hidden': 'true', onAnimationEnd: (event) => { if (event.target === event.currentTarget) settle() } }),
        view(current, { 'data-entering': swapped ? '' : undefined })),
      h('div', { className: 'vora-stage-foot', 'data-hidden': footShown ? undefined : '', 'aria-hidden': footShown ? undefined : 'true' },
        footShown && h(Consent, { agreed, onChange: agree, nudged }))),
    dismissible && h(Dismiss, { store }))
}

// still: in place (the first frame handed over, or a close was called off) · open: shown again after signing out, fading
// in · closing: fading out for a signed-in user · gone.
function Gate({ store, lang = 'zh', minimumMs = BOOT_MIN_MS, renderConnecting }) {
  const state = useSession(store)
  const out = admitted(state)
  const [phase, setPhase] = useState(out ? 'gone' : 'still')
  // A prompt that is closed (or signed in on) fades out as the prompt it was, not as the first-run panel.
  const asked = useRef(null)
  if (!out) asked.current = { prompting: state.prompting, wanted: state.wanted }
  useLayoutEffect(() => {
    window[GATE_LIVE_FLAG] = true
    document.getElementById(GATE_BOOT_ID)?.remove()
    return () => { delete window[GATE_LIVE_FLAG] }
  }, [])
  useLayoutEffect(() => {
    if (phase === 'gone') return undefined
    document.documentElement.setAttribute(GATE_OPEN_ATTRIBUTE, '')
    return () => document.documentElement.removeAttribute(GATE_OPEN_ATTRIBUTE)
  }, [phase === 'gone'])
  useEffect(() => {
    if (!out) { setPhase((now) => (now === 'gone' ? 'open' : now === 'closing' ? 'still' : now)); return undefined }
    const timer = setTimeout(() => setPhase((now) => (now === 'gone' ? now : 'closing')), Math.max(0, minimumMs - performance.now()))
    return () => clearTimeout(timer)
  }, [out, minimumMs])
  if (phase === 'gone') return null
  return createPortal(h(Words.Provider, { value: WORDS[lang] }, h(Stage, { store, renderConnecting, state: out ? { ...state, ...asked.current } : state, entering: phase === 'open', closing: phase === 'closing', onClosed: () => setPhase('gone') })), document.body)
}

const icon = (glyph, size) => h(HugeiconsIcon, { icon: glyph, size, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })

// `layer` is the class of the highlight among the menu's own children.
function useGlide(layer) {
  const detach = useRef(null)
  return useCallback((node) => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .' + layer)) : null
  }, [])
}

// Settings › 通用 opens with the Vora account, in the host's preference-row shape: who is signed in and what the
// account holds on the left, the one account action on the right.
function AccountRow({ store, lang = 'zh' }) {
  const t = WORDS[lang]
  const state = useSession(store)
  const account = signedIn(state) ? state.session.account : null
  const credits = state.session?.credits
  const detail = account
    ? [account.email ?? t.account, Number.isFinite(credits) ? t.credits(credits.toLocaleString('en-US')) : null].filter(Boolean).join(' · ')
    : t.whySignIn
  return h('div', { className: 'vora-settings-account' },
    h(Avatar, { account }),
    h('div', { className: 'vora-settings-account-text' },
      h('div', { className: 'vora-settings-account-name' }, account?.name ?? t.guest),
      h('div', { className: 'vora-settings-account-detail' }, detail)),
    account
      ? h(Button, { variant: 'outline', size: 'sm', disabled: state.busy === 'sign-out', onClick: store.signOut }, t.signOut)
      : h(Button, { variant: 'primary', size: 'sm', onClick: store.requestSignIn }, t.signIn))
}

function ensureStyles() {
  const id = 'dsh-vora-styles'
  if (document.getElementById(id)) return () => {}
  const style = document.createElement('style')
  style.id = id
  style.textContent = (STAGE_CSS + STYLES).replaceAll('__GATE_LAYER__', String(GATE_LAYER))
  document.head.append(style)
  return () => style.remove()
}
