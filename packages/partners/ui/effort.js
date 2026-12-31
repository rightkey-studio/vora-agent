/**
 * How hard the model thinks, beside the model in the composer's toolbar: a slider over the efforts it offers. The slider is
 * blue, and violet at the highest one; the composer itself stays as it is.
 * Adapted from React Bits PromptBar (MIT + Commons Clause, packages/ui/ReactBits-LICENSE.md) onto Base UI and Vora's tokens.
 */
import * as React from 'react'
import { Popover } from '@base-ui/react/popover'
import { Slider } from '@base-ui/react/slider'
import { Hint, PortalContainer } from './controls.js'
import { PICKER_WORDS } from './picker-words.js'

const h = React.createElement
const { useContext, useEffect, useRef, useState } = React
// A change is made once the slider has rested this long, so passing over an effort leaves no note in the conversation.
const REST = 400

/**
 * @param {object} props `choices` are the efforts from low to high (`{ value, label, note? }`), `value` the one in use;
 * `onChoose` makes the change and returns when it is made. `blocked` while the model itself is being changed. `below` opens the slider under the control.
 */
export function EffortPicker({ choices, value, blocked, onChoose, lang = 'zh', below = false }) {
  const t = PICKER_WORDS[lang]
  const container = useContext(PortalContainer)
  const [open, setOpen] = useState(false)
  // Where the slider stands until the change is made.
  const [moved, setMoved] = useState(null)
  const thumb = useRef(null), waiting = useRef(null)
  const last = choices.length - 1
  const at = Math.max(0, choices.findIndex(choice => choice.value === (moved ?? value)))
  const { label, note } = choices[at]
  const most = { 'data-most': at === last ? '' : undefined }

  function settle() {
    if (!waiting.current) return
    const { timer, choice } = waiting.current
    clearTimeout(timer)
    waiting.current = null
    Promise.resolve(choice === value ? undefined : onChoose(choice)).finally(() => { if (!waiting.current) setMoved(null) })
  }
  const latest = useRef(settle)
  latest.current = settle
  function rest(index) {
    clearTimeout(waiting.current?.timer)
    waiting.current = { choice: choices[index].value, timer: setTimeout(() => latest.current(), REST) }
  }
  useEffect(() => () => clearTimeout(waiting.current?.timer), [])

  return h(Popover.Root, { open, onOpenChange: next => { setOpen(next && !blocked); if (!next) settle() } },
      h(Hint, { label: t.effort }, h(Popover.Trigger, {
        className: 'pc-select-trigger pc-effort-trigger', 'data-variant': 'bar', ...most,
        'aria-label': t.effort + t.colon + label, 'aria-disabled': blocked ? 'true' : undefined,
      }, h('span', { className: 'pc-select-value' }, label))),
      h(Popover.Portal, { container },
        // From its left edge: the name of the effort changes the trigger's width, and the slider must not move under the pointer.
        h(Popover.Positioner, { className: 'pc-suggest-positioner', side: below ? 'bottom' : 'top', align: 'start', sideOffset: 8, collisionPadding: 12 },
          h(Popover.Popup, { className: 'pc-menu pc-effort', 'aria-label': t.effort, ...most, initialFocus: thumb },
            h('p', { className: 'pc-effort-level' }, t.effort, h('b', { key: label }, label), note ? h('span', null, note) : null),
            h(Slider.Root, {
              value: at, min: 0, max: last, onValueChange: index => setMoved(choices[index].value), onValueCommitted: rest,
            },
            h(Slider.Control, { className: 'pc-effort-control' },
              h(Slider.Track, { className: 'pc-effort-track', style: { '--at': at / last } },
                h('span', { className: 'pc-effort-fill' }),
                choices.map((choice, index) => h('i', { key: choice.value, 'data-on': index <= at ? '' : undefined, style: { left: `${100 * index / last}%` } })),
                h(Slider.Thumb, { className: 'pc-effort-thumb', inputRef: thumb, getAriaLabel: () => t.effort, getAriaValueText: () => label }))))))))
}
