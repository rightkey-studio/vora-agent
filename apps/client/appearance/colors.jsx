/** The ways a color is chosen in the settings: one of a few, or any. */
import { ToggleGroup } from 'radix-ui'
import React, { useState } from 'react'
import { Icon } from '../../../packages/icons/index.jsx'
import { Tooltip } from '../../../packages/ui/index.jsx'
import { Followed } from '../../../packages/ui/saving.jsx'
import { SettingRow } from '../../../packages/ui/settings.jsx'
import { BUBBLES, hex } from './palette.mjs'

/** @param {object} props `changeColor` is called without a color to go back to the usual one, which `custom` offers. */
export function ColorRow({ t, role, label = t[role], name = label, value, custom, changeColor }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && !hex(draft)
  return <SettingRow label={label} error={invalid && t.invalid} reset={custom && (() => changeColor())} resetLabel={t.restore + name}>
    <Followed>{follow => <span className="appearance-swatch" data-invalid={invalid || undefined}>
      <Tooltip label={t.picker + name}><input type="color" aria-label={t.picker + name} value={value} onChange={event => { const color = hex(event.target.value); follow(() => changeColor(color)) }} /></Tooltip>
      <input type="text" id={'hex-' + role} aria-label={name} value={draft ?? value} spellCheck={false} autoComplete="off" aria-invalid={invalid}
        onChange={event => {
          const input = event.target.value
          setDraft(input)
          const color = hex(input)
          if (color) follow(() => changeColor(color))
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
    </span>}</Followed>
  </SettingRow>
}

/** The colors a chat bubble has, and the ball that goes with it. */
export function Swatches({ t, label, value, changeColor }) {
  return <Followed>{follow => <ToggleGroup.Root type="single" className="appearance-bubbles" aria-label={label} loop value={value} onValueChange={option => { if (option) follow(() => changeColor(option)) }}>
    {BUBBLES.map((option, index) => <Tooltip key={option} label={t.bubbleNames[index]}><ToggleGroup.Item value={option} aria-label={t.bubbleNames[index]} style={{ background: option }}><Icon name="check" size={14} emphasis /></ToggleGroup.Item></Tooltip>)}
  </ToggleGroup.Root>}</Followed>
}
