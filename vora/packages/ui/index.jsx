/** Vora desktop primitives, adapted from Assistant controls and composer. */
import React, { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Dialog as Modal, DropdownMenu as Dropdown, ScrollArea as Scroll, Select as Choice, Toast as Notice, Tooltip as Hint } from 'radix-ui'
import { Icon } from '../icons/index.jsx'
import { attachMenuHighlight } from './menu-highlight.mjs'
import '../design-tokens/index.css'
import './controls.css'

const classes = (...values) => values.filter(Boolean).join(' ')
const Notify = createContext(null)

/** Shared tooltip timing and a single replaceable notification per window. */
export function UIProvider({ children }) {
  const [notice, setNotice] = useState(null)
  const show = useCallback(message => setNotice({ message }), [])
  return <Hint.Provider delayDuration={400} skipDelayDuration={200}>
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

/** Button preserving the focused element during pending work. */
export const Button = forwardRef(function Button({ variant = 'secondary', size = 'md', className, children, busy, onClick, ...props }, ref) {
  const blocked = busy || props['aria-disabled'] === 'true' || props['aria-disabled'] === true
  return <button type="button" ref={ref} className={classes('vora-button', className)}
    data-variant={variant} data-size={size} {...props} aria-busy={busy || undefined}
    aria-disabled={blocked || undefined} onClick={blocked ? event => event.preventDefault() : onClick}>{children}</button>
})

/** Single-line field with standard DOM value and focus handling. */
export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={classes('vora-input', className)} {...props} />
})

/** Multiline field for settings and detail forms. */
export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={classes('vora-input', className)} {...props} />
})

/** The trigger must accept a ref. Its accessible name remains available without hover. */
export function Tooltip({ label, children, side = 'top' }) {
  if (!label) return children
  return <Hint.Root>
    <Hint.Trigger asChild>{children}</Hint.Trigger>
    <Hint.Portal><Hint.Content className="vora-pop vora-tooltip" side={side} sideOffset={6} collisionPadding={8}>
      {label}<Hint.Arrow width={10} height={5} />
    </Hint.Content></Hint.Portal>
  </Hint.Root>
}

function Highlight() {
  const layer = useRef(null)
  useEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  return <span ref={layer} aria-hidden="true" className="vora-highlight" />
}

/** Select using the existing Assistant popper geometry and Radix input handling. */
export function Select({ options, value, onValueChange, placeholder, disabled, className, side = 'bottom', align = 'end', ...props }) {
  return <Choice.Root value={value} onValueChange={onValueChange} disabled={disabled}>
    <Choice.Trigger className={classes('vora-select', className)} {...props}>
      <span><Choice.Value placeholder={placeholder} /></span>
      <Choice.Icon asChild><Icon name="chevronDown" size={14} className="vora-chevron" /></Choice.Icon>
    </Choice.Trigger>
    <Choice.Portal>
      <Choice.Content className="vora-pop vora-menu vora-options" position="popper" side={side} align={align} sideOffset={6} collisionPadding={12}>
        <Choice.Viewport className="vora-options-list">
          <Highlight />
          {options.map(item => <Choice.Item className="vora-item" data-menu-row="" key={item.value} value={item.value} disabled={item.disabled}>
            <Choice.ItemText>{item.label}</Choice.ItemText>
            <Choice.ItemIndicator><Icon name="check" size={14} /></Choice.ItemIndicator>
          </Choice.Item>)}
        </Choice.Viewport>
      </Choice.Content>
    </Choice.Portal>
  </Choice.Root>
}

/** Anchored action menu with optional separators and a named trigger. */
export function Menu({ trigger, items, tooltip, side = 'bottom', align = 'start', onOpenChange, open, className }) {
  return <Dropdown.Root open={open} onOpenChange={onOpenChange}>
    <Tooltip label={tooltip}><Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger></Tooltip>
    <Dropdown.Portal>
      <Dropdown.Content className={classes('vora-pop vora-menu', className)} side={side} align={align} sideOffset={6} collisionPadding={12}>
        <Highlight />
        {items.map((item, index) => item.separator
          ? <Dropdown.Separator key={index} className="vora-separator" />
          : <Dropdown.Item key={item.id ?? index} id={item.id} className="vora-item" data-menu-row=""
            disabled={item.disabled} onSelect={item.onSelect} data-danger={item.danger || undefined}>
            {typeof item.icon === 'string' ? <Icon name={item.icon} size={16} /> : item.icon}
            <span>{item.label}</span>
          </Dropdown.Item>)}
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>
}

/** Modal surface. Outside clicks keep pending edits open; `dismissible={false}` also drops the close button and Escape. */
export function Dialog({ open, onOpenChange, title, headerAction, description, children, footer, trigger, className, closeLabel = '关闭', dismissible = true }) {
  const focus = useRef(null)
  return <Modal.Root open={open} onOpenChange={onOpenChange}>
    {trigger && <Modal.Trigger asChild>{trigger}</Modal.Trigger>}
    <Modal.Portal>
      <Modal.Overlay className="vora-scrim" />
      <Modal.Content className={classes('vora-dialog', className)} onInteractOutside={event => event.preventDefault()}
        {...(!dismissible && { onEscapeKeyDown: event => event.preventDefault() })}
        {...(!description && { 'aria-describedby': undefined })}
        onOpenAutoFocus={() => { focus.current = document.activeElement }}
        onCloseAutoFocus={event => {
          if (!trigger && focus.current?.isConnected) {
            event.preventDefault()
            focus.current.focus({ preventScroll: true })
          }
        }}>
        <header><Modal.Title>{title}</Modal.Title>
          {headerAction}
          {dismissible && <Modal.Close asChild><Button size="icon" variant="ghost" aria-label={closeLabel}><Icon name="close" /></Button></Modal.Close>}
        </header>
        {description && <Modal.Description>{description}</Modal.Description>}
        <div className="vora-dialog-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </Modal.Content>
    </Modal.Portal>
  </Modal.Root>
}

/** The forwarded ref is the scrolling viewport. */
export const ScrollArea = forwardRef(function ScrollArea({ className, children, style, ...props }, ref) {
  return <Scroll.Root className={classes('vora-scroll', className)} type="scroll" scrollHideDelay={900} style={style}>
    <Scroll.Viewport ref={ref} className="vora-scroll-view" {...props}>{children}</Scroll.Viewport>
    <Scroll.Scrollbar orientation="vertical" className="vora-track"><Scroll.Thumb className="vora-thumb" /></Scroll.Scrollbar>
  </Scroll.Root>
})

/** Shared draft input, preserving composition and multiline keyboard input. */
export const Composer = forwardRef(function Composer({
  id, value, onChange, onSend, InputComponent, chatId, lang, onNotice, onMention, sendId, sendLabel = '发送', sendDisabled, placeholder, disabled,
  header, leading, children, mainAction, className, expandLabel = '展开输入框', shrinkLabel = '收起输入框', ...props
}, ref) {
  const [large, setLarge] = useState(false)
  const stop = sendId === 'stop'
  const field = {
    ...props, id, className: 'pc-input', rows: 1, disabled, placeholder, 'aria-label': placeholder, value,
    onKeyDown(event) {
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229 || stop) return
      event.preventDefault()
      if (!disabled && !sendDisabled) onSend()
    },
  }
  return <div className={classes('pc-composer', className)} data-large={large}>
    {header && <div className="pc-composer-head">{header}</div>}
    <Tooltip label={large ? shrinkLabel : expandLabel}>
      <Button size="icon" variant="ghost" className="pc-composer-size" aria-label={large ? shrinkLabel : expandLabel}
        aria-expanded={large} onClick={() => setLarge(!large)}><Icon name={large ? 'shrink' : 'expand'} size={14} /></Button>
    </Tooltip>
    <div className="pc-composer-field">
      {InputComponent && chatId
        ? <InputComponent {...field} inputRef={ref} call={window.vora.request} chatId={chatId}
            onText={onChange} onMention={onMention} readOnly={disabled} />
        : <textarea ref={ref} {...field} onInput={event => onChange(event.currentTarget.value)} onChange={() => {}} />}
    </div>
    <div className="pc-composer-tools">
      {leading && <div className="pc-composer-add">{leading}</div>}
      {children}
      {mainAction ?? <Tooltip label={sendLabel}>
        <Button id={sendId} className="pc-composer-main" size="icon" variant="primary"
          aria-label={sendLabel} disabled={disabled || sendDisabled} onClick={() => onSend()}>
          <Icon name={stop ? 'stop' : 'arrowUp'} size={18} />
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
