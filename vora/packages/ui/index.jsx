/** Vora desktop primitives, adapted from Assistant controls and composer. */
import React, { createContext, forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ContextMenu as Context, Dialog as Modal, DropdownMenu as Dropdown, ScrollArea as Scroll, Select as Choice, Toast as Notice, Tooltip as Hint } from 'radix-ui'
import { Icon } from '../icons/index.jsx'
import { attachMenuHighlight } from './menu-highlight.mjs'
import { Tip, isClipped } from './tip.mjs'
import '../design-tokens/index.css'
import './controls.css'

const classes = (...values) => values.filter(Boolean).join(' ')
const Notify = createContext(null)

/** What stands around a control and says whether its change was kept: `SettingRow` and the like (saving.jsx). */
export const Following = createContext(work => work())

/** Shared tooltip timing and a single replaceable notification per window. */
export function UIProvider({ children }) {
  const [notice, setNotice] = useState(null)
  const show = useCallback(message => setNotice({ message }), [])
  return <Hint.Provider delayDuration={150} skipDelayDuration={500}>
    <Notice.Provider duration={4000}>
      <Notify.Provider value={show}>{children}</Notify.Provider>
      <Toast open={Boolean(notice)} onOpenChange={open => { if (!open) setNotice(null) }}>{notice?.message}</Toast>
      <Notice.Viewport className="vora-toast-stack" />
    </Notice.Provider>
  </Hint.Provider>
}

/** Return the window's notification function. */
export function useToast() {
  return useContext(Notify)
}

/** Accessible ephemeral notice. */
export function Toast({ children, ...props }) {
  return <Notice.Root className="vora-toast" {...props}><Notice.Description>{children}</Notice.Description></Notice.Root>
}

// React sets no attribute for autoFocus; the dialog around the control looks for this one.
const startsFocused = props => props.autoFocus ? { 'data-autofocus': '' } : null

/** Button preserving the focused element during pending work. */
export const Button = forwardRef(function Button({ variant = 'secondary', size = 'md', className, children, busy, onClick, ...props }, ref) {
  const provided = useContext(Notify)
  const blocked = busy || props['aria-disabled'] === 'true' || props['aria-disabled'] === true
  const node = <button type="button" ref={ref} className={classes('vora-button', className)}
    data-variant={variant} data-size={size} {...props} {...startsFocused(props)} aria-busy={busy || undefined}
    aria-disabled={blocked || undefined} onClick={blocked ? event => event.preventDefault() : onClick}>{children}{busy && <span className="vora-spinner" aria-hidden="true" />}</button>
  // An icon-only button always explains itself; one already inside a Tooltip or menu trigger carries data-state.
  return provided && size === 'icon' && props['aria-label'] && props['data-state'] === undefined && !props.disabled
    ? <Tooltip label={props['aria-label']}>{node}</Tooltip> : node
})

/** Single-line field with standard DOM value and focus handling. */
export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={classes('vora-input', className)} {...props} {...startsFocused(props)} />
})

/** Multiline field for settings and detail forms. */
export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={classes('vora-input', className)} {...props} {...startsFocused(props)} />
})

/** Keycaps for one shortcut, e.g. `['⌘', 'N']`. */
export function Keys({ keys }) {
  return <span className="vora-keys" aria-hidden="true">{keys.map((key, index) => <kbd key={index}>{key}</kbd>)}</span>
}

/** The trigger must accept a ref. Its accessible name remains available without hover. `keys` adds the shortcut's keycaps. */
export function Tooltip({ label, children, side = 'top', keys }) {
  if (!label) return children
  return <Tip className="vora-pop vora-tooltip" side={side} label={<>{label}{keys && <Keys keys={keys} />}</>}>{children}</Tip>
}

/** One line of visible text whose tooltip repeats it only while an ellipsis cuts it off. The caller's CSS clips the line. */
export function ClippedText({ text, as: Tag = 'span', ...props }) {
  return <Tip className="vora-pop vora-tooltip" label={text} allow={isClipped}><Tag {...props}>{text}</Tag></Tip>
}

// A press opens the text at once and keeps it: only leaving, a click elsewhere or Escape closes it (U-148).
const keepOpen = event => event.preventDefault()

/** The question mark after a name that needs a sentence of explanation (DESIGN.md §6.6). `label` is its accessible name. */
export function HelpTip({ label, children }) {
  return <Tip className="vora-pop vora-tooltip" label={children}>
    <Button size="icon" variant="ghost" className="vora-help" aria-label={label} onPointerDown={keepOpen} onClick={keepOpen}><Icon name="help" size={14} /></Button>
  </Tip>
}

// The rows of `Menu` and `ContextMenu`: an action, one of several choices (`checked`), a menu of its own (`items`), a
// group's title (`heading`) or a line (`separator`). `badge` is a small mark after the label, `note` a quiet remark, `keys` its shortcut's keycaps, `outside` marks what opens in the browser; `stay` leaves the menu open after it.
// `on` makes it a switch; `control` puts a slider or the like at its end, moved by `onStep(-1 | 1)` with the left and right keys. Both leave the menu open.
function MenuItems({ kit: Kit, items }) {
  const mark = icon => typeof icon === 'string' ? <Icon name={icon} size={16} /> : icon
  return items.map((item, index) => item.separator ? <Kit.Separator key={index} className="vora-separator" />
    : item.heading ? <Kit.Label key={index} className="vora-menu-label">{item.heading}</Kit.Label>
    : item.items ? <Kit.Sub key={item.id ?? index}>
      <Kit.SubTrigger className="vora-item" data-menu-row="" disabled={item.disabled}>
        {mark(item.icon)}<span>{item.label}</span>{item.badge}{item.note && <small>{item.note}</small>}<Icon name="chevronRight" size={14} className="vora-item-end" />
      </Kit.SubTrigger>
      <Kit.Portal><Kit.SubContent className={classes('vora-pop vora-menu', Kit === Context && 'vora-context', item.className)} sideOffset={8} alignOffset={-4} collisionPadding={item.collisionPadding ?? 12}>
        <MenuHighlight /><MenuItems kit={Kit} items={item.items} />
      </Kit.SubContent></Kit.Portal>
    </Kit.Sub>
    : item.on !== undefined ? <Kit.CheckboxItem key={item.id ?? index} className="vora-item" data-menu-row="" checked={item.on} disabled={item.disabled}
      onSelect={event => event.preventDefault()} onCheckedChange={item.onSelect}>
      {mark(item.icon)}<span>{item.label}</span>{item.badge}{item.note && <small>{item.note}</small>}<i aria-hidden="true" className="vora-switch vora-item-end" data-state={item.on ? 'checked' : 'unchecked'}><span /></i>
    </Kit.CheckboxItem>
    // A drag that ends over another row must not choose that row, so the control keeps the pointer.
    : item.control ? <Kit.Item key={item.id ?? index} className="vora-item" data-menu-row="" disabled={item.disabled} onSelect={event => event.preventDefault()}
      onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); item.onStep(event.key === 'ArrowRight' ? 1 : -1) } }}>
      {mark(item.icon)}<span>{item.label}</span><span className="vora-item-end" onPointerDown={event => event.target.setPointerCapture(event.pointerId)}>{item.control}</span>
    </Kit.Item>
    : <Kit.Item key={item.id ?? index} id={item.id} className="vora-item" data-menu-row="" aria-current={item.checked || undefined}
      disabled={item.disabled} onSelect={item.stay ? event => { event.preventDefault(); item.onSelect() } : item.onSelect} data-danger={item.danger || undefined}>
      {mark(item.icon)}<span>{item.label}</span>{item.badge}{item.note && <small>{item.note}</small>}{item.keys && <span className="vora-item-end"><Keys keys={item.keys} /></span>}{item.outside && <Icon name="openOutside" size={14} className="vora-item-end" />}{item.checked && <Icon name="check" size={14} className="vora-item-end" />}
    </Kit.Item>)
}

/** The hover ground its rows (`data-menu-row`) share, as a direct child of the panel that scrolls. */
export function MenuHighlight() {
  const layer = useRef(null)
  useEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  return <span ref={layer} aria-hidden="true" className="vora-highlight" />
}

/** Select using the existing Assistant popper geometry and Radix input handling. An option may be a group: `{ label, options }`. */
export function Select({ options, value, onValueChange, placeholder, disabled, className, side = 'bottom', align = 'end', ...props }) {
  const choice = item => <Choice.Item className="vora-item" data-menu-row="" key={item.value} value={item.value} disabled={item.disabled}>
    <Choice.ItemText>{item.label}</Choice.ItemText>
    <Choice.ItemIndicator><Icon name="check" size={14} /></Choice.ItemIndicator>
  </Choice.Item>
  // Radix blocks the pointer until the list has left, so the trigger holds its open ground that long instead of losing :hover for a moment.
  const [list, setList] = useState(null)
  const follow = useContext(Following)
  return <Choice.Root value={value} onValueChange={next => { follow(() => onValueChange(next)) }} disabled={disabled}>
    <Choice.Trigger className={classes('vora-select', className)} data-held={list ? '' : undefined} {...props}>
      <span><Choice.Value placeholder={placeholder} /></span>
      <Choice.Icon asChild><Icon name="chevronDown" size={14} className="vora-chevron" /></Choice.Icon>
    </Choice.Trigger>
    <Choice.Portal>
      {/* Radix does not take the ref back when the list leaves; it gives the focus back then. */}
      <Choice.Content ref={setList} onCloseAutoFocus={() => setList(null)} className="vora-pop vora-menu vora-options" position="popper" side={side} align={align} sideOffset={6} collisionPadding={12}>
        <Choice.Viewport className="vora-options-list">
          <MenuHighlight />
          {options.map((item, index) => item.options ? <Choice.Group key={'group-' + index}>
            <Choice.Label className="vora-menu-label">{item.label}</Choice.Label>{item.options.map(choice)}
          </Choice.Group> : choice(item))}
        </Choice.Viewport>
      </Choice.Content>
    </Choice.Portal>
  </Choice.Root>
}

/** Right-click menu on `children`, drawn like `Menu`; give a row and its "more" button the same items. */
export function ContextMenu({ items, onOpenChange, children }) {
  if (!items?.length) return children
  return <Context.Root onOpenChange={onOpenChange}>
    <Context.Trigger asChild>{children}</Context.Trigger>
    <Context.Portal>
      <Context.Content className="vora-pop vora-menu vora-context" collisionPadding={12}>
        <MenuHighlight />
        <MenuItems kit={Context} items={items} />
      </Context.Content>
    </Context.Portal>
  </Context.Root>
}

/** Anchored action menu with optional separators and a named trigger. */
export function Menu({ trigger, items, tooltip, side = 'bottom', align = 'start', onOpenChange, open, className }) {
  const provided = useContext(Notify)
  return <Dropdown.Root open={open} onOpenChange={onOpenChange}>
    <Tooltip label={tooltip ?? (provided && trigger?.props?.size === 'icon' ? trigger.props['aria-label'] : null)}><Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger></Tooltip>
    <Dropdown.Portal>
      <Dropdown.Content className={classes('vora-pop vora-menu', className)} side={side} align={align} sideOffset={6} collisionPadding={12}>
        <MenuHighlight />
        <MenuItems kit={Dropdown} items={items} />
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>
}

// Something open over a dialog takes the press on the scrim for itself; a tooltip does not count.
const popupShown = () => Boolean(document.querySelector('[data-radix-popper-content-wrapper] > :not([role="tooltip"], :has([role="tooltip"]))')) || widgetShown()
// Lists drawn with Base UI (the model panel, the effort slider) are unknown to the dialog, which would close with them on Esc.
const widgetShown = () => Boolean(document.querySelector('[data-base-ui-portal] :is([data-open], [data-closed])'))

const LEAVE = {
  zh: { title: '放弃未保存的内容？', stay: '继续编辑', leave: '放弃' },
  en: { title: 'Discard what you entered?', stay: 'Keep editing', leave: 'Discard' },
}

/** The language the page is in, for the few words these parts bring themselves. */
export const pageLanguage = () => document.documentElement.lang.startsWith('en') ? 'en' : 'zh'

/**
 * Modal surface. A click on the scrim, Escape and the header cross all close it (DESIGN.md §6.8); `dismissible={false}` leaves none of them.
 * `dirty` says that something was entered and not saved: those three ask before it is lost. A cancel button of the footer closes at once.
 * A footer normally carries its own cancel, so the header cross shows only without one; pass `closeButton` when the footer has no way out.
 */
export function Dialog({ open, onOpenChange, title, headerAction, description, children, footer, trigger, className, closeLabel = '关闭', dismissible = true, closeButton = !footer, dirty = false }) {
  const provided = useContext(Notify)
  const focus = useRef(null)
  const shown = useRef(false)
  const [leaving, setLeaving] = useState(false)
  const spared = useRef(false)
  const change = next => { if (!next && dirty) setLeaving(true); else onOpenChange?.(next) }
  const cross = dismissible && closeButton
  // Read before the content mounts: a field with autoFocus takes the focus before onOpenAutoFocus is asked.
  if (open !== undefined && open !== shown.current) {
    shown.current = open
    if (open) focus.current = document.activeElement
  }
  return <Modal.Root open={open} onOpenChange={change}>
    {trigger && <Modal.Trigger asChild>{trigger}</Modal.Trigger>}
    <Modal.Portal>
      {/* A whole click, not the press alone: its release would otherwise land on what stands behind. */}
      <Modal.Overlay className="vora-scrim" onPointerDown={() => { spared.current = popupShown() }}
        // The field being written in keeps the focus, for whoever decides to stay.
        onMouseDown={event => event.preventDefault()}
        onClick={() => { if (dismissible && !spared.current) change(false) }} />
      <Modal.Content className={classes('vora-dialog', className)} onInteractOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => { if (!dismissible || widgetShown()) event.preventDefault() }}
        {...(!description && { 'aria-describedby': undefined })}
        // Over another dialog, that one takes the focus back from an autoFocus control before this one holds it.
        onOpenAutoFocus={event => {
          const first = event.currentTarget.querySelector('[data-autofocus]')
          if (first) {
            event.preventDefault()
            first.focus({ preventScroll: true })
          } else if (cross) {
            // The panel, not the cross that comes first in it. A field that took the focus on mount keeps it.
            event.preventDefault()
            if (!event.currentTarget.contains(document.activeElement)) event.currentTarget.focus({ preventScroll: true })
          }
        }}
        // Asked after the content has left. By then another dialog or field may hold the focus, and it keeps it.
        onCloseAutoFocus={event => {
          if (document.activeElement !== document.body) event.preventDefault()
          else if (!trigger && focus.current?.isConnected) {
            event.preventDefault()
            focus.current.focus({ preventScroll: true })
          }
        }}>
        <header><Modal.Title>{title}</Modal.Title>
          {headerAction}
          {cross && <Tooltip label={provided ? closeLabel : null} keys={['Esc']}><Modal.Close asChild><Button size="icon" variant="ghost" aria-label={closeLabel}><Icon name="close" /></Button></Modal.Close></Tooltip>}
        </header>
        {description && <Modal.Description>{description}</Modal.Description>}
        <div className="vora-dialog-body">{children}</div>
        {footer && <footer>{footer}</footer>}
        {leaving && <Leave stay={() => setLeaving(false)} leave={() => { setLeaving(false); onOpenChange(false) }} />}
      </Modal.Content>
    </Modal.Portal>
  </Modal.Root>
}

function Leave({ stay, leave }) {
  const t = LEAVE[pageLanguage()]
  return <Dialog open className="vora-leave" title={t.title} onOpenChange={stay} footer={<>
    <Button autoFocus onClick={stay}>{t.stay}</Button><Button variant="danger" onClick={leave}>{t.leave}</Button></>} />
}

/** The forwarded ref is the scrolling viewport. */
export const ScrollArea = forwardRef(function ScrollArea({ className, children, style, ...props }, ref) {
  return <Scroll.Root className={classes('vora-scroll', className)} type="scroll" scrollHideDelay={900} style={style}>
    <Scroll.Viewport ref={ref} className="vora-scroll-view" {...props}>{children}</Scroll.Viewport>
    <Scroll.Scrollbar orientation="vertical" className="vora-track"><Scroll.Thumb className="vora-thumb" /></Scroll.Scrollbar>
  </Scroll.Root>
})

/** Shared draft input, preserving composition and multiline keyboard input. */
/**
 * One choice among a few short options (DESIGN.md §6.4): arrow keys and WASD move and choose.
 * @param {object} props `options` are `{ value, label }`, with a `hint` for one that cannot be chosen now, saying why; `label` names the group.
 * @returns {React.ReactElement} A radio group with a sliding thumb under the chosen option.
 */
export function Segmented({ options, value, onValueChange, label, disabled, className, id }) {
  const track = useRef(null)
  const follow = useContext(Following)
  const choose = next => { follow(() => onValueChange(next)) }
  useLayoutEffect(() => {
    const chosen = track.current.querySelector('[aria-checked="true"]')
    track.current.style.setProperty('--segment-left', (chosen?.offsetLeft ?? 0) + 'px')
    track.current.style.setProperty('--segment-width', (chosen?.offsetWidth ?? 0) + 'px')
  }, [value, options])
  function onKeyDown(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, d: 1, s: 1, ArrowLeft: -1, ArrowUp: -1, a: -1, w: -1 }[event.key]
    if (!step || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    const open = options.filter(item => !item.hint)
    const next = open[(open.findIndex(item => item.value === value) + step + open.length) % open.length]
    choose(next.value)
    track.current.querySelector(`[data-value="${CSS.escape(next.value)}"]`)?.focus()
  }
  return <div ref={track} id={id} role="radiogroup" aria-label={label} className={classes('vora-segmented', className)} onKeyDown={onKeyDown}>
    <span className="vora-segmented-thumb" aria-hidden="true" />
    {options.map(item => <Tooltip key={item.value} label={item.hint}><button type="button" role="radio" data-value={item.value} aria-checked={item.value === value} aria-disabled={item.hint ? true : undefined}
      tabIndex={item.value === value ? 0 : -1} disabled={disabled} onClick={() => { if (!item.hint && item.value !== value) choose(item.value) }}>{item.label}</button></Tooltip>)}
  </div>
}

const Hearing = createContext(() => {})
/**
 * For voice input within a `Composer`: a function that takes the words heard so far, `{ text, start, end }` with the part of the draft
 * they are going to replace, or null once it is over. Until then the draft can be neither changed nor sent.
 */
export const useHearing = () => useContext(Hearing)
/** The same for a field that is no `Composer`: its `value` is that function. */
export const HearingProvider = Hearing.Provider

/** The draft with what is being heard in it. The field stays under it, holding the draft and the focus. */
function Heard({ value, heard: { text, start, end } }) {
  const frame = useRef(null), last = useRef(null)
  useLayoutEffect(() => {
    // Only the frame scrolls: `scrollIntoView` would move the conversation too.
    const { current: box } = frame, bottom = last.current.offsetTop + last.current.offsetHeight
    if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [text])
  return <div ref={frame} className="pc-input pc-composer-heard" aria-hidden="true" onMouseDown={event => event.preventDefault()}
    onScroll={event => event.currentTarget.parentElement.style.setProperty('--scrolled', `${-event.currentTarget.scrollTop}px`)}>
    {value.slice(0, start)}<span>{text}</span><i ref={last} />{value.slice(end)}
  </div>
}

/** What the user may say next, where the placeholder would be. The keyboard takes it with Tab and a screen reader hears it with the field; the keycap is for the pointer. */
const Suggestion = ({ text, onTake }) => <div className="pc-composer-suggestion" aria-hidden="true"><span>{text}</span><kbd onMouseDown={event => event.preventDefault()} onClick={onTake}>Tab</kbd></div>

/** `suggestion` is what the user may say next; `onTakeSuggestion` hears it when it is taken. */
export const Composer = forwardRef(function Composer({
  id, value, onChange, onSend, InputComponent, chatId, lang, onNotice, onMention, sendId, sendLabel = '发送', sendDisabled, placeholder, disabled,
  leading, attachments, children, mainAction, className, suggestion, onTakeSuggestion, token, onRemoveToken, expandLabel = '展开输入框', shrinkLabel = '收起输入框', ...props
}, ref) {
  const [large, setLarge] = useState(false)
  const [heard, setHeard] = useState(null)
  const frame = useRef(null)
  const stop = sendId === 'stop'
  const offered = heard ? null : suggestion
  // The first line starts after the token, however wide its words are; the token scrolls with that line.
  useLayoutEffect(() => {
    if (!token) return
    const mark = frame.current.querySelector('.pc-composer-token > *')
    const watch = new ResizeObserver(() => frame.current?.style.setProperty('--token', `${mark.offsetWidth + 8}px`))
    watch.observe(mark)
    frame.current.style.setProperty('--token', `${mark.offsetWidth + 8}px`)
    return () => watch.disconnect()
  }, [Boolean(token)])
  const field = {
    ...props, ...(heard && { readOnly: true, onPaste: event => event.preventDefault() }), id, className: 'pc-input', rows: 1, disabled, placeholder: offered ? '' : placeholder, 'aria-label': placeholder, value,
    'aria-description': offered ? `${offered} (Tab)` : undefined,
    onScroll: event => frame.current.style.setProperty('--scrolled', `${-event.currentTarget.scrollTop}px`),
    onKeyDown(event) {
      const { selectionStart, selectionEnd } = event.currentTarget
      if (token && !disabled && event.key === 'Backspace' && !selectionStart && !selectionEnd && !event.nativeEvent.isComposing && event.keyCode !== 229) {
        event.preventDefault()
        onRemoveToken()
        return
      }
      if (offered && event.key === 'Tab' && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
        event.preventDefault()
        onTakeSuggestion(offered)
        return
      }
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229 || stop) return
      event.preventDefault()
      if (!disabled && !sendDisabled) onSend()
    },
  }
  return <div className={classes('pc-composer', className)} data-large={large}>
    <Tooltip label={large ? shrinkLabel : expandLabel}>
      <Button size="icon" variant="ghost" className="pc-composer-size" aria-label={large ? shrinkLabel : expandLabel}
        aria-expanded={large} onClick={() => setLarge(!large)}><Icon name={large ? 'shrink' : 'expand'} size={14} /></Button>
    </Tooltip>
    {attachments}
    <div className="pc-composer-field" ref={frame} data-token={Boolean(token)}>
      {token && <div className="pc-composer-token">{token}</div>}
      {InputComponent && chatId
        ? <InputComponent {...field} inputRef={ref} call={window.vora.request} chatId={chatId}
            onText={onChange} onMention={onMention} readOnly={disabled || Boolean(heard)} />
        : <textarea ref={ref} {...field} onInput={event => onChange(event.currentTarget.value)} onChange={() => {}} />}
      {heard?.text && <Heard {...{ value, heard }} />}
      {offered && <Suggestion text={offered} onTake={() => onTakeSuggestion(offered)} />}
    </div>
    <div className="pc-composer-tools">
      {leading && <div className="pc-composer-add">{leading}</div>}
      <Hearing.Provider value={setHeard}>{children}</Hearing.Provider>
      {mainAction ?? <Tooltip label={sendLabel}>
        <Button id={sendId} className="pc-composer-main" size="icon" variant="primary"
          aria-label={sendLabel} disabled={disabled || sendDisabled || Boolean(heard) && !stop} onClick={() => onSend()}>
          {/* The arrow is drawn smaller within its frame than the other icons of the row. */}
          <Icon name={stop ? 'stop' : 'arrowUp'} size={stop ? 16 : 18} />
        </Button>
      </Tooltip>}
    </div>
  </div>
})

/** Assistant timeline row. */
export function Message({ role, children, className, ...props }) {
  return <article data-role={role} className={classes(role === 'user' ? 'pc-user' : 'pc-assistant', className)} {...props}>{children}</article>
}

/** Tool output remains available through the disclosure. */
export function ToolCard({ title, children, className, ...props }) {
  return <details className={classes('pc-tool', className)} {...props}>
    <summary><Icon name="tool" size={16} />{title}<Icon name="chevronDown" size={14} /></summary>
    {children}
  </details>
}

/**
 * The nine pixels that say something is being worked on, wherever it is said (DESIGN §8.2).
 * `label` tells a screen reader where nothing else does.
 */
export function WorkingLamp({ label }) {
  return <span className="vora-lamp" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ animationDelay: `${((index % 3) + Math.abs(Math.floor(index / 3) - 1)) * 90}ms` }} />)}
  </span>
}
