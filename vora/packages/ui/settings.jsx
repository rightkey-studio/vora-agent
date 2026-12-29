/**
 * One set of form parts for every settings page (DESIGN.md §6.7): flat rows with the text on the left and one control
 * on the right, set apart by a hairline and never boxed into a card.
 */
import React, { useId, useState } from 'react'
import { Icon } from '../icons/index.jsx'
import { Button, HelpTip, Input, Tooltip } from './index.jsx'
import './settings.css'

const classes = (...values) => values.filter(Boolean).join(' ')

// A plain explanation goes into a tooltip; a `Guide` brings its own question mark.
const Help = ({ label, children }) => typeof children === 'string' ? <HelpTip label={label}>{children}</HelpTip> : children || null

/** @param {object} props `title` names the group, `help` explains it behind a question mark (text, or a `Guide`), `hint` is one line under it and `action` sits at the right of the title. */
export function SettingGroup({ title, help, hint, action, className, children, ...props }) {
  const id = useId()
  return <section className={classes('setting-group', className)} aria-labelledby={title ? id : undefined} {...props}>
    {title && <header>
      <div><div className="setting-group-title"><h3 id={id}>{title}</h3><Help label={title}>{help}</Help></div>{hint && <small>{hint}</small>}</div>
      {action && <div className="setting-group-action">{action}</div>}
    </header>}
    {children}
  </section>
}

/**
 * @param {object} props `help` explains the label behind a question mark (text, or a `Guide`). `reset` restores this one value: a function while it is customised, otherwise empty. The button
 * appears before the control, so the control never moves.
 */
export function SettingRow({ label, help, hint, error, reset, resetLabel, badge, className, children, ...props }) {
  return <div className={classes('setting-row', className)} {...props}>
    <div className="setting-text"><span>{label}{badge && <i className="setting-badge">{badge}</i>}<Help label={label}>{help}</Help></span>
      {hint && <small>{hint}</small>}
      {error && <small role="alert" data-tone="error">{error}</small>}
    </div>
    {(children || reset) && <div className="setting-control">
      {reset && <Button size="icon" variant="ghost" className="setting-reset" aria-label={resetLabel} onClick={reset}><Icon name="undo" size={16} /></Button>}
      {children}
    </div>}
  </div>
}

/** @param {object} props `reason` explains a switch that cannot be used (U-125). */
export function Switch({ label, checked, onChange, disabled, busy, reason, ...props }) {
  const node = <button type="button" role="switch" aria-label={label} aria-checked={checked} className="vora-switch" disabled={disabled && !reason}
    aria-disabled={disabled || undefined} aria-busy={busy || undefined} {...props}
    onClick={() => { if (!disabled && !busy) onChange(!checked) }}><span /></button>
  return disabled && reason ? <Tooltip label={reason}>{node}</Tooltip> : node
}

/**
 * Whole-number field without a browser spinner. A complete valid value is saved on blur or Enter; an out-of-range
 * value returns to the stored one.
 */
export function NumberField({ value, min = 0, max = Number.MAX_SAFE_INTEGER, unit, label, onCommit, ...props }) {
  const [draft, setDraft] = useState(null)
  const valid = text => /^\d+$/u.test(text.trim()) && Number(text) >= min && Number(text) <= max
  const step = delta => {
    const from = draft !== null && valid(draft) ? Number(draft) : value ?? min
    setDraft(String(Math.min(max, Math.max(min, from + delta))))
  }
  return <span className="setting-number" data-invalid={draft !== null && !valid(draft) || undefined}>
    <input type="text" inputMode="numeric" autoComplete="off" aria-label={label} aria-invalid={draft !== null && !valid(draft)}
      value={draft ?? value ?? ''} {...props} onChange={event => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && valid(draft) && Number(draft) !== value) onCommit(Number(draft))
        setDraft(null)
      }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); step(event.key === 'ArrowUp' ? 1 : -1) }
      }} />
    {unit && <span aria-hidden="true">{unit}</span>}
  </span>
}

/** A row whose text is saved on blur or Enter. `onCommit` receives the trimmed draft; an invalid one stays with its reason. */
export function TextField({ id, label, hint, value = '', type = 'text', placeholder, disabled, autoFocus, validate = () => '', onCommit, children }) {
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  async function settle() {
    const next = draft?.trim()
    if (draft === null || next === value) { setDraft(null); setError(''); return }
    const reason = validate(next)
    setError(reason)
    if (reason) return
    await onCommit(next)
    setDraft(null)
  }
  return <SettingRow label={label} hint={hint} error={error}>
    <Input id={id} aria-label={label} type={type} placeholder={placeholder} autoFocus={autoFocus} value={draft ?? value} disabled={disabled}
      autoComplete={type === 'password' ? 'new-password' : 'off'} spellCheck={false} aria-invalid={Boolean(error)}
      onChange={event => { setDraft(event.target.value); setError('') }} onBlur={settle}
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />
    {children}
  </SettingRow>
}

/** Labelled slider with its value at the right. */
export function Slider({ label, unit = '', value, min, max, step = 1, track, onChange, ...props }) {
  return <span className="setting-slider">
    <input type="range" aria-label={label} aria-valuetext={value + unit} {...{ min, max, step, value }} {...props}
      style={{ '--fill': (value - min) / (max - min), '--track': track }} onChange={event => onChange(Number(event.target.value))} />
    <output>{value}{unit}</output>
  </span>
}

/**
 * One object in a list of like objects (U-090): mark, name, status and one fixed action. Clicking anywhere on the row
 * except the action and the help opens `children` in place.
 * @param {object} props `status` is `[text, tone]` with tone `ok | off | warn | error`; `action` is
 * `{ label, run, busy, disabled, hint }` or a rendered control. `help` is a question mark after the name.
 */
export function SettingItem({ mark, name, help, sub, status, action, children, open: controlled, onOpenChange, label, ...props }) {
  const [own, setOwn] = useState(false)
  const id = useId()
  const expandable = children != null && children !== false
  const open = expandable && (controlled ?? own)
  const head = <>
    {mark && <span className="setting-item-mark" aria-hidden="true">{mark}</span>}
    <span className="setting-text"><span className="setting-item-name"><span id={id + '-name'}>{name}</span>{help}{expandable && <Icon name="chevronDown" size={14} className="setting-item-chevron" />}</span>{sub && <small>{sub}</small>}</span>
  </>
  const toggle = { type: 'button', 'aria-label': label, 'aria-expanded': open, 'aria-controls': id, onClick: () => { setOwn(!open); onOpenChange?.(!open) } }
  const control = action && !React.isValidElement(action)
    ? <Button className="setting-item-button" busy={action.busy} aria-disabled={action.disabled || undefined}
      onClick={() => action.run()}>{action.label}</Button> : action
  return <div className="setting-item" data-open={open || undefined} {...props}>
    <div className="setting-item-row" data-expandable={expandable || undefined}>
      {expandable && !help ? <button {...toggle} className="setting-item-head">{head}</button>
        // A button cannot hold another: beside a question mark, the one that opens the row lies under it.
        : <div className="setting-item-head">{head}{expandable && <button {...toggle} className="setting-item-toggle" aria-labelledby={label ? undefined : id + '-name'} />}</div>}
      {status && <span className="setting-status" data-tone={status[1]}><i aria-hidden="true" />{status[0]}</span>}
      {control && <span className="setting-item-action">{action.hint ? <Tooltip label={action.hint}>{control}</Tooltip> : control}</span>}
    </div>
    {open && <div id={id} className="setting-item-details" data-marked={mark ? '' : undefined}>{children}</div>}
  </div>
}

/** What to know before changing anything on the page. The first thing on it, it stays in view while the rest scrolls. */
export function SettingNotice({ children }) {
  return <div role="note" className="setting-notice"><p>{children}</p></div>
}

/** A failure of the whole panel with one way out. */
export function SettingAlert({ children, action }) {
  return <div role="alert" className="setting-alert"><span>{children}</span>{action}</div>
}
