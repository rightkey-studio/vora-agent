import { Checkbox, DropdownMenu, Popover } from 'radix-ui'
import { Fragment, createElement as h, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Cancel01Icon, ComputerIcon, Globe02Icon, Login03Icon, Logout03Icon, Settings02Icon, Tick02Icon, UserIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Button, ShortcutKeys, Tooltip as ShellTooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import { CreditIris } from './credit-iris.js'
import { GATE_BOOT_ID, GATE_LAYER, GATE_LIVE_FLAG, GATE_OPEN_ATTRIBUTE } from './contract.js'
import { MENU_ROW, attachMenuHighlight } from './menu-highlight.js'
import { createDeepSeekAccount } from './deepseek-account.js'
import { MODEL_WAY_GLYPHS, registerHeroStart } from './hero-start.js'
import { registerOnboarding } from './model-onboarding.js'
import { createModelReadiness } from './model-readiness.js'
import { registerModelSources } from './model-sources.js'
import { createCall, createSessionStore } from './session-store.js'
import { BOOT_MIN_MS, BOOT_TITLE, BRAND_INNER, STAGE_CSS } from './stage.js'
import { STYLES } from './styles.js'

export const inject = ['slots', 'connection']
const LAUNCHER_PRIORITY = -1

const LEGAL = { terms: 'https://vora.rightkey.studio/legal/terms', privacy: 'https://vora.rightkey.studio/legal/privacy' }
// Agreeing once is remembered on this device, as on Vora's own sign-in page.
const CONSENT_KEY = 'dsh-vora.consent'
const consent = {
  read() { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } },
  write(value) { try { value ? localStorage.setItem(CONSENT_KEY, '1') : localStorage.removeItem(CONSENT_KEY) } catch {} },
}

const signedIn = (state) => state.session?.status === 'signed-in'
// Past the stage: signed in, or a guest who has not been asked to sign in for something.
const admitted = (state) => signedIn(state) || (state.session?.guest === true && !state.prompting)

function useSession(store) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

// The brand block is the first frame's markup verbatim (stage.js), so the handover does not move a pixel.
function StageBrand() {
  return h('div', { className: 'vora-stage-brand', dangerouslySetInnerHTML: { __html: BRAND_INNER } })
}

// While the stage is up, nothing outside it receives keys or focus. Capture-phase listeners on window run before any
// shell handler and hold even when shell code rewrites `inert` on its own nodes (KB-262). Each view has at most one
// text field, so Tab has nowhere to go (U-034): left alone it would carry focus out of the page into the browser's UI.
// Esc closes a stage that can be closed (`onEscape`); it is read here because a click on the stage's empty area leaves
// focus on <body>, outside the stage, where the guard below swallows every key before any later listener.
function useKeepInside(ref, onEscape) {
  useEffect(() => {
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
  }, [ref, onEscape])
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
  return h('div', { className: 'vora-stage-consent' },
    nudged && h('span', { className: 'vora-stage-bubble', role: 'alert' }, '请先阅读并同意用户协议和隐私政策'),
    h(Checkbox.Root, { id: 'vora-stage-consent', className: 'vora-stage-check', checked: agreed, onCheckedChange: (value) => onChange(value === true) },
      h(Checkbox.Indicator, { className: 'vora-stage-check-mark' }, h(HugeiconsIcon, { icon: Tick02Icon, size: 10, strokeWidth: 2.5, absoluteStrokeWidth: true, 'aria-hidden': true }))),
    h('label', { htmlFor: 'vora-stage-consent' }, '我已阅读并同意 ',
      h('a', { href: LEGAL.terms, target: '_blank', rel: 'noreferrer' }, '用户协议'), ' 和 ',
      h('a', { href: LEGAL.privacy, target: '_blank', rel: 'noreferrer' }, '隐私政策')))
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

const fieldError = (state, field) => (state.error?.field === field ? state.error.message : null)
// What the panel says under its title: a panel-level error, a browser sign-in that failed, or the default line.
function Sub({ state, children }) {
  const message = state.error && !state.error.field ? state.error.message : state.session?.failure?.message
  return message ? h('p', { className: 'vora-stage-sub', role: 'alert' }, message) : h('p', { className: 'vora-stage-sub' }, children)
}
const Title = ({ children }) => h('h1', { id: 'vora-stage-title', className: 'vora-stage-title' }, children)
const methodsOf = (state) => state.session?.methods ?? { email: true, providers: [] }

// Signing in is optional (system-architecture §2.1): the first stage offers to go on without it, and a guest asked to
// sign in for something closes the stage instead (the button or Esc) and stays a guest. Skipping needs no consent.
function SkipRow({ store, state }) {
  if (state.prompting) return null
  return h('div', { className: 'vora-stage-links', 'data-single': '' },
    h('button', { type: 'button', className: 'vora-stage-link', 'data-quiet': '', 'aria-busy': state.busy === 'skip' || undefined, onClick: () => { if (!state.busy) store.skip() } }, '暂不登录'))
}

function EmailView({ store, state, guard, draft }) {
  const [email, setEmail] = draft
  const methods = methodsOf(state)
  const send = () => guard(() => store.sendCode(email.trim()))
  if (!methods.email) {
    return h(Fragment, null,
      h(Title, null, state.prompting ? '登录 Vora 账号' : '欢迎使用 Vora Agent'),
      h(Sub, { state }, state.prompting ? '这项功能需要 Vora 账号' : '在浏览器里登录 Vora 账号'),
      h('div', { className: 'vora-stage-actions' },
        h(PrimaryButton, { label: '在浏览器中登录', busy: state.busy === 'browser', onClick: () => guard(() => store.signInWithBrowser()) }),
        h(SkipRow, { store, state })))
  }
  return h(Fragment, null,
    h(Title, null, state.prompting ? '登录 Vora 账号' : '欢迎使用 Vora Agent'),
    h(Sub, { state }, state.session?.provider === 'mock' ? '模拟登录，不连接 Vora 服务器' : state.prompting ? '这项功能需要 Vora 账号' : '登录 Vora 账号，使用 Vora 的全部功能'),
    h('div', { className: 'vora-stage-actions' },
      h(Field, {
        id: 'vora-stage-email', type: 'email', value: email, placeholder: '邮箱', autoComplete: 'email', autoFocus: true, 'aria-label': '邮箱',
        error: fieldError(state, 'email'), onChange: (value) => { setEmail(value); store.clearError() }, onEnter: send,
      }),
      h(PrimaryButton, { label: '获取验证码', busy: state.busy === 'send-code', onClick: send }),
      // One way through the browser (2026-12-07): Google, GitHub and the rest are chosen on Vora's own sign-in page.
      h('div', { className: 'vora-stage-or', 'aria-hidden': 'true' }, h('i'), '或', h('i')),
      h(PrimaryButton, { label: '在浏览器中登录', quiet: true, busy: state.busy === 'browser', onClick: () => guard(() => store.signInWithBrowser()) }),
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
  const sent = state.sent ?? { email: '', at: 0 }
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
    h(Title, null, '输入验证码'),
    h(Sub, { state }, `已发送到 ${sent.email}`),
    h('div', { className: 'vora-stage-actions' },
      h(Field, {
        id: 'vora-stage-code', value: code, placeholder: '6 位验证码', inputMode: 'numeric', autoComplete: 'one-time-code',
        autoFocus: true, maxLength: CODE_LENGTH, 'aria-label': '验证码', 'data-code': '', error: fieldError(state, 'code'), onChange: change, onEnter: () => submit(),
      }),
      h(PrimaryButton, { label: '登录', busy: state.busy === 'sign-in', onClick: () => submit() }),
      h('div', { className: 'vora-stage-links' },
        h('button', { type: 'button', className: 'vora-stage-link', onClick: store.changeEmail }, '更换邮箱'),
        seconds > 0
          ? h('span', { className: 'vora-stage-hint' }, `${seconds} 秒后可重新发送`)
          : h('button', { type: 'button', className: 'vora-stage-link', 'aria-busy': state.busy === 'send-code' || undefined, onClick: () => store.sendCode(sent.email) }, '重新发送'))))
}

// Waiting on the browser: the same line as Vora's consent page (this computer — the browser), a light running along it.
function BrowserView({ store, state }) {
  return h(Fragment, null,
    h(Title, null, '在浏览器中完成登录'),
    h(Sub, { state }, '已在浏览器打开 Vora，点「授权」后会回到这里'),
    h('div', { className: 'vora-stage-wire', role: 'status', 'aria-label': '等待浏览器登录' },
      h('span', { className: 'vora-stage-wire-end' }, h(HugeiconsIcon, { icon: ComputerIcon, size: 18, strokeWidth: 1.5, 'aria-hidden': true })),
      h('span', { className: 'vora-stage-wire-line', 'aria-hidden': 'true' }, h('i')),
      h('span', { className: 'vora-stage-wire-end' }, h(HugeiconsIcon, { icon: Globe02Icon, size: 18, strokeWidth: 1.5, 'aria-hidden': true }))),
    h('div', { className: 'vora-stage-actions' },
      h(PrimaryButton, { label: '重新打开浏览器', quiet: true, busy: state.busy === 'reopen', onClick: store.reopen }),
      h('button', { type: 'button', className: 'vora-stage-link', 'aria-busy': state.busy === 'cancel' || undefined, onClick: store.cancel }, '取消')))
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
  if (name === 'login') return h(EmailView, { store, state, guard, draft })
  if (name === 'code') return h(CodeView, { store, state })
  if (name === 'browser') return h(BrowserView, { store, state })
  if (name === 'retry') {
    return h(Fragment, null,
      h(Title, null, '连接失败'),
      h('p', { className: 'vora-stage-sub', role: 'alert' }, state.error?.message),
      h('div', { className: 'vora-stage-actions' }, h(PrimaryButton, { label: '重试', busy: false, onClick: store.refresh })))
  }
  return h(Fragment, null,
    h(Title, null, BOOT_TITLE),
    h('span', { className: 'vora-stage-spinner', role: 'status', 'aria-label': BOOT_TITLE }))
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
  // Not portalled: the shell's portal root sits under the stage's layer.
  return h(ShellTooltip, { label: '关闭', shortcutKeys: ['Esc'], side: 'bottom', align: 'end', delayMs: 150, portal: false },
    h('button', { type: 'button', className: 'vora-stage-dismiss', 'aria-label': '关闭', onClick: store.dismissSignIn },
      h(HugeiconsIcon, { icon: Cancel01Icon, size: 20, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })))
}

function Stage({ store, state, entering, closing, onClosed }) {
  const ref = useRef(null)
  const dismissible = state.prompting && !closing
  useKeepInside(ref, dismissible ? store.dismissSignIn : null)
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
  return h('div', {
    ref,
    className: 'vora-stage',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'vora-stage-title',
    'data-entering': entering ? '' : undefined,
    'data-closing': closing ? '' : undefined,
    onAnimationEnd: (event) => { if (closing && event.target === ref.current) onClosed() },
  },
    h('div', { className: 'vora-stage-column' },
      h(StageBrand),
      h('div', { className: 'vora-stage-panel' },
        leaving && view(leaving, { 'data-leaving': '', 'aria-hidden': 'true', onAnimationEnd: (event) => { if (event.target === event.currentTarget) settle() } }),
        view(current, { 'data-entering': swapped ? '' : undefined })),
      h('div', { className: 'vora-stage-foot', 'data-hidden': footShown ? undefined : '', 'aria-hidden': footShown ? undefined : 'true' },
        footShown && h(Consent, { agreed, onChange: agree, nudged }))),
    dismissible && h(Dismiss, { store }))
}

// still: in place (the first frame handed over, or a close was called off) · open: shown again after signing out, fading
// in · closing: fading out for a signed-in user · gone.
function Gate({ store }) {
  const state = useSession(store)
  const out = admitted(state)
  const [phase, setPhase] = useState('still')
  // A prompt that is closed (or signed in on) fades out as the prompt it was, not as the first-run panel.
  const prompted = useRef(false)
  if (!out) prompted.current = state.prompting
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
    const timer = setTimeout(() => setPhase((now) => (now === 'gone' ? now : 'closing')), Math.max(0, BOOT_MIN_MS - performance.now()))
    return () => clearTimeout(timer)
  }, [out])
  if (phase === 'gone') return null
  return createPortal(h(Stage, { store, state: out ? { ...state, prompting: prompted.current } : state, entering: phase === 'open', closing: phase === 'closing', onClosed: () => setPhase('gone') }), document.body)
}

const initial = (name) => Array.from(name.trim())[0]?.toUpperCase() ?? '?'
const icon = (glyph, size) => h(HugeiconsIcon, { icon: glyph, size, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true })

// The picture as last fully decoded (U-113). A renewed signature of the same picture keeps the old one on screen
// until the new address has loaded; only an account with no picture, or one that never loads, has none.
function usePicture(src) {
  const [shown, setShown] = useState({ src: null, failed: false })
  useEffect(() => {
    if (!src) { setShown({ src: null, failed: false }); return undefined }
    let live = true
    const image = new Image()
    image.src = src
    image.decode().then(
      () => { if (live) setShown({ src, failed: false }) },
      () => { if (live) setShown((now) => (now.src ? now : { src: null, failed: true })) })
    return () => { live = false }
  }, [src])
  return { src: shown.src, waiting: Boolean(src) && shown.src === null && !shown.failed }
}

// The account's own picture; while it loads, a breathing disc of the same shape. Without one the initial is the face,
// and a guest, who has no identity to show, gets a neutral figure instead of the first character of「未登录」(Cindy).
function Avatar({ account }) {
  const picture = usePicture(account?.avatar ?? null)
  const face = picture.src
    ? h('img', { className: 'vora-account-picture', src: picture.src, alt: '', draggable: false })
    : picture.waiting ? null : account ? initial(account.name) : icon(UserIcon, 15)
  return h('span', { className: 'vora-account-avatar', 'data-waiting': picture.waiting ? '' : undefined, 'data-picture': picture.src ? '' : undefined, 'aria-hidden': 'true' }, face)
}

function useGlide() {
  const detach = useRef(null)
  return useCallback((node) => {
    detach.current?.()
    detach.current = node ? attachMenuHighlight(node, node.querySelector(':scope > .vora-account-glide')) : null
  }, [])
}

// What the account holds, opened from the credit iris at the end of the pill: one row per allowance, label at the left
// and amount at the right (U-106). Only the credit balance exists today; subscription and plan allowances join as rows.
// A balance Vora did not answer with reads as unavailable rather than 0. The panel stands on the whole pill, as the
// account menu does, so it never overlaps the pill's edge. Its tooltip is portalled: inside the pill it would be one
// of the pill's grid children and lose its fixed position.
function CreditsButton({ credits, pill }) {
  const [open, setOpen] = useState(false)
  const known = Number.isFinite(credits)
  return h(Popover.Root, { open, onOpenChange: setOpen },
    h(Popover.Anchor, { virtualRef: pill }),
    h(ShellTooltip, { label: '积分', delayMs: 500, side: 'top', portal: true, disabled: open },
      h(Popover.Trigger, { className: 'vora-account-credits', 'aria-label': '积分' }, h(CreditIris, { size: 16 }))),
    h(Popover.Portal, null,
      h(Popover.Content, { className: 'vora-credits-panel', side: 'top', align: 'end', sideOffset: 8, collisionPadding: 8, 'aria-label': '积分与额度' },
        h('div', { className: 'vora-credits-row' },
          h('span', { className: 'vora-credits-label' }, '积分'),
          h('span', { className: 'vora-credits-value', 'data-unknown': known ? undefined : '' },
            known ? h(Fragment, null, h(CreditIris, { size: 15 }), credits.toLocaleString('en-US')) : '暂时读不到')))))
}

// The sidebar's account seat (settings.launcher, DESIGN.md §7.1): Cindy's 40px glass pill. A 28px avatar spans both
// rows; the name above the email; at the far end a 28px credit iris spanning both rows, which opens the account's balance.
// The rest of the pill opens the account menu (设置 and 退出登录, 登录 for a guest). The menu trigger lies under the whole
// pill so the iris can sit on it without nesting controls. It replaces DeepSeek's account menu, whose DeepSeek sign-in
// stays where the model needs it, under Settings → Models; its 意见反馈 goes with it.
function AccountLauncher({ store, settings, wide, openSettings, settingsShortcut }) {
  const state = useSession(store)
  useEffect(() => settings.bind(openSettings), [settings, openSettings])
  const glide = useGlide()
  const pill = useRef(null)
  const [open, setOpen] = useState(false)
  const account = signedIn(state) ? state.session.account : null
  const name = account?.name ?? '未登录'
  const sub = account ? (account.email ?? 'Vora 账号') : '登录后使用 Vora 的功能'
  const items = [
    account
      ? null
      : { id: 'sign-in', label: '登录', glyph: Login03Icon, run: store.requestSignIn },
    { id: 'settings', label: '设置', glyph: Settings02Icon, run: () => openSettings(), shortcut: settingsShortcut?.keys },
    account ? { id: 'sign-out', label: '退出登录', glyph: Logout03Icon, run: store.signOut } : null,
  ].filter(Boolean)
  const trigger = h('button', { type: 'button', className: 'vora-account-trigger', 'data-wide': wide ? '' : undefined, 'aria-label': `账户：${name}` },
    wide ? null : h(Avatar, { account }))
  const menu = h(DropdownMenu.Root, { modal: false, open, onOpenChange: setOpen },
    // The rail's other icons carry the same tooltip, so the collapsed rail reads as one strip (U-027); it steps aside
    // while the menu, which opens on the same side, is up (KB-264).
    h(ShellTooltip, { label: name, delayMs: 500, side: 'right', disabled: wide || open }, h(DropdownMenu.Trigger, { asChild: true }, trigger)),
    h(DropdownMenu.Portal, null,
      h(DropdownMenu.Content, { ref: glide, className: 'vora-account-menu', side: wide ? 'top' : 'right', align: wide ? 'start' : 'end', sideOffset: 8, collisionPadding: 8, loop: true },
        h('span', { className: 'vora-account-glide', 'aria-hidden': true }),
        items.map(item => h(DropdownMenu.Item, { key: item.id, className: 'vora-account-item', [MENU_ROW]: '', 'data-item': item.id, disabled: item.id === 'sign-out' && state.busy === 'sign-out', onSelect: item.run },
          icon(item.glyph, 16),
          h('span', { className: 'vora-account-item-label' }, item.label),
          item.shortcut?.length > 0 && h(ShortcutKeys, { keys: item.shortcut }))))))
  if (!wide) return menu
  return h('div', { ref: pill, className: 'vora-account', 'data-open': open ? '' : undefined },
    menu,
    h(Avatar, { account }),
    h('span', { className: 'vora-account-name' }, name),
    h('span', { className: 'vora-account-sub' }, sub),
    account ? h(CreditsButton, { credits: state.session.credits, pill }) : null)
}

// Settings › 通用 opens with the Vora account, in the host's preference-row shape: who is signed in and what the
// account holds on the left, the one account action on the right.
function AccountRow({ store }) {
  const state = useSession(store)
  const account = signedIn(state) ? state.session.account : null
  const credits = state.session?.credits
  const detail = account
    ? [account.email ?? 'Vora 账号', Number.isFinite(credits) ? `积分 ${credits.toLocaleString('en-US')}` : null].filter(Boolean).join(' · ')
    : '登录后使用 Vora 的功能'
  return h('div', { className: 'vora-settings-account' },
    h(Avatar, { account }),
    h('div', { className: 'vora-settings-account-text' },
      h('div', { className: 'vora-settings-account-name' }, account?.name ?? '未登录'),
      h('div', { className: 'vora-settings-account-detail' }, detail)),
    account
      ? h(Button, { variant: 'outline', size: 'sm', disabled: state.busy === 'sign-out', onClick: store.signOut }, '退出登录')
      : h(Button, { variant: 'primary', size: 'sm', onClick: store.requestSignIn }, '登录'))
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

export function apply(ctx) {
  const call = createCall(ctx.connection.rpc)
  const store = createSessionStore(call)
  ctx.effect(ensureStyles, 'dsh-vora: styles')
  ctx.effect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') { store.refresh() } }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, 'dsh-vora: refresh on return')
  store.refresh()
  const GateOverlay = () => h(Gate, { store })
  const settings = createSettingsOpener()
  const Launcher = (props) => h(AccountLauncher, { store, settings, ...props })
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'dsh-vora-gate', order: 10000, label: 'Vora 登录' }, GateOverlay))
  // A single slot shows its lowest priority (KB-261): below DeepSeek's account menu at 0.
  ctx.slots.inject('settings.launcher', () => ctx.slots.register({ name: 'settings.launcher', priority: LAUNCHER_PRIORITY }, Launcher))
  ctx.slots.inject('settings.general.item', () => ctx.slots.register({ name: 'settings.general.item', id: 'vora-account', order: -30 }, () => h(AccountRow, { store })))
  // Other plugins gate what needs a Vora account on this, and call requireSignIn() when a guest reaches it.
  ctx.provide('voraAccount', Object.freeze({
    subscribe: store.subscribe,
    getSnapshot: () => store.getSnapshot().session,
    requireSignIn() {
      if (signedIn(store.getSnapshot())) return true
      store.requestSignIn()
      return false
    },
  }))
  registerModelAccess(ctx, settings)
}

// The launcher is the one seat the settings shell hands `openSettings` to; the rest of the client opens a section
// through this, and other plugins through the `voraSettings` service.
function createSettingsOpener() {
  let open = null
  return {
    bind(next) { open = next; return () => { if (open === next) open = null } },
    open(section) { open?.(section) },
  }
}

// The three ways to a model: an API key on the providers list, the DeepSeek account, the local Codex.
function registerModelAccess(ctx, settings) {
  const readiness = createModelReadiness()
  const account = createDeepSeekAccount()
  registerOnboarding(ctx, readiness)
  ctx.provide('voraSettings', Object.freeze({ open: settings.open }))
  ctx.inject(['remote', 'remote.account', 'accountUi', 'locale'], (sub) => {
    sub.effect(() => account.connect({ remote: sub.remote, accountUi: sub.accountUi, locale: () => sub.locale.getSnapshot().active }), 'dsh-vora: deepseek account')
  })
  // Signing in changes which models exist; the readiness count follows the account, not only the provider events.
  ctx.effect(() => {
    let signedIn = account.getSnapshot().status === 'signed-in'
    return account.subscribe(() => {
      const next = account.getSnapshot().status === 'signed-in'
      if (next !== signedIn) { signedIn = next; readiness.load() }
    })
  }, 'dsh-vora: readiness follows the deepseek account')
  registerModelSources(ctx, { account })
  const openModels = () => settings.open('models')
  // dsh-assistant's tasks, when it runs: 用本机 Codex opens the new conversation with its task on Codex, which shows the
  // composer or the way to connect Codex. Without it the way opens Settings · Models.
  let tasks = null
  ctx.inject(['assistantTasks'], (sub) => {
    sub.effect(() => {
      tasks = sub.assistantTasks
      return () => { tasks = null }
    }, 'dsh-vora: new tasks')
  })
  const codexWay = () => {
    if (tasks === null) return openModels()
    tasks.startNew({ engine: 'codex' }).catch(openModels)
  }
  function useWays() {
    const deepseek = useSyncExternalStore(account.subscribe, account.getSnapshot)
    return [
      { id: 'api-key', glyph: MODEL_WAY_GLYPHS.apiKey, label: '填写 API Key', run: openModels },
      deepseek.status === 'unavailable' ? null
        : { id: 'deepseek', glyph: MODEL_WAY_GLYPHS.deepseek, label: deepseek.attempt ? '等待浏览器授权…' : 'DeepSeek 账号登录', busy: deepseek.attempt !== null, run: account.signIn },
      { id: 'codex', glyph: MODEL_WAY_GLYPHS.codex, label: '用本机 Codex', run: codexWay },
    ].filter(Boolean)
  }
  ctx.inject(['sessions'], sub => registerHeroStart(sub, { readiness, useWays }))
}
