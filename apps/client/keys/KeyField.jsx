/** A secret key as it is entered: what was pasted is told by its ends and its length, and all of it shows while the eye is held. After KeyReveal of React Bits. */
import React, { useEffect, useId, useState } from 'react'
import { Button, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import './keys.css'

const words = {
  zh: { hold: '按住查看', release: '松开隐藏', gap: '中间有空格，重新复制一次', length: number => `共 ${number} 位`, comma: '，' },
  en: { hold: 'Hold to show', release: 'Release to hide', gap: 'There is a space inside. Copy it again', length: number => `${number} characters`, comma: ', ' },
}
const SHOWN = 8, LAST = 4
/** So much of a key stays unsaid that its ends give nothing away. */
const UNSAID = 8

/** @param {object} props Those of an Input. `value` is the key; `label` names the field for a screen reader where nothing beside it does. */
export function KeyField({ lang, value, label, ...props }) {
  const t = words[lang], [seen, setSeen] = useState(false), id = useId(), key = value.trim(), gap = /\s/u.test(key), hide = () => setSeen(false)
  useEffect(() => { window.addEventListener('blur', hide); return () => window.removeEventListener('blur', hide) }, [])
  const ends = key.length >= SHOWN + LAST + UNSAID ? `${key.slice(0, SHOWN)}…${key.slice(-LAST)}` : null
  return <div className="key-field"><div data-seen={seen || undefined}>
    <Input type="password" autoComplete="new-password" spellCheck={false} aria-label={label} {...props} value={value} aria-invalid={props['aria-invalid'] || gap || undefined} aria-describedby={[props['aria-describedby'], key && id].filter(Boolean).join(' ') || undefined} />
    {seen && <code aria-hidden="true">{[...value].map((char, at) => <i key={at} data-gap={/\s/u.test(char) || undefined} style={{ animationDelay: Math.min(at * 6, 260) + 'ms' }}>{char}</i>)}</code>}
    <Tooltip label={seen ? t.release : t.hold}><Button size="icon" variant="ghost" aria-label={t.hold} aria-pressed={seen} disabled={!key}
      onPointerDown={event => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); setSeen(true) }} onPointerUp={hide} onPointerCancel={hide} onLostPointerCapture={hide} onBlur={hide} onContextMenu={event => event.preventDefault()}
      onKeyDown={event => { if (event.key !== ' ' && event.key !== 'Enter') return; event.preventDefault(); setSeen(true) }} onKeyUp={hide}><Icon name="eye" size={16} /></Button></Tooltip></div>
    {key && <small id={id} data-tone={gap ? 'error' : undefined} role="status">{gap ? t.gap : <>{ends && <><code>{ends}</code>{t.comma}</>}{t.length(key.length)}</>}</small>}</div>
}
