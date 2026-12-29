/** The agent's list of steps in the conversation (DESIGN.md §7.7). */
import * as React from 'react'
import { StateGlyph } from '../product/StateGlyph.mjs'
import { still } from '../../../packages/ui/motion.mjs'
import { DisclosureHead, Doing } from './Cards.mjs'
import { countOf } from './step-list.mjs'

const h = React.createElement
const { useLayoutEffect, useRef, useState } = React

const GLYPHS = { failed: 'dropped' }
const copy = {
  zh: { title: '步骤', done: '已完成', doing: '进行中', todo: '未开始', dropped: '已取消', failed: '失败', count: (done, total) => `完成 ${done} 步，共 ${total} 步` },
  en: { title: 'Steps', done: 'Done', doing: 'In progress', todo: 'Not started', dropped: 'Cancelled', failed: 'Failed', count: (done, total) => `${done} of ${total} steps done` },
}
/** How many steps are done, as `2/7`. */
export function StepCount({ steps, lang }) {
  const { done, total } = countOf(steps)
  return h('span', { className: 'pc-steps-count', 'aria-label': copy[lang].count(done, total) }, `${done}/${total}`)
}

/** Every step in full. When the agent changes the list, rows glide to their new places. */
export function StepRows({ id, steps, lang }) {
  const t = copy[lang]
  const root = useRef(null)
  const places = useRef(null)
  useLayoutEffect(() => {
    const rows = [...root.current.children]
    const next = new Map(rows.map(row => [row.dataset.step, row.offsetTop]))
    if (places.current && !still()) {
      for (const row of rows) {
        const old = places.current.get(row.dataset.step)
        const at = next.get(row.dataset.step)
        if (old === undefined) row.animate([{ opacity: 0 }, {}], { duration: 200 })
        else if (old !== at) row.animate([{ translate: `0 ${old - at}px` }, {}], { duration: 240, easing: 'cubic-bezier(.25,1,.5,1)' })
      }
    }
    places.current = next
  }, [steps])
  return h('ol', { id, ref: root, className: 'pc-steps' }, steps.map((step, index) => {
    // Two steps can read the same.
    const key = step.text + ':' + steps.slice(0, index).filter(other => other.text === step.text).length
    return h('li', { key, 'data-step': key, 'data-state': step.state, 'aria-current': step.state === 'doing' ? 'step' : undefined },
      h(StateGlyph, { state: GLYPHS[step.state] ?? step.state, label: t[step.state] }), h('span', null, step.text),
      step.state === 'failed' ? h('small', { 'aria-hidden': true }, t.failed) : null)
  }))
}

/** The list where the agent first wrote it: open while `going`, then one line with how many are done. */
export function StepList({ steps, going, lang }) {
  // A choice of the user's holds until the list starts or ends.
  const [chosen, choose] = useState(null)
  const open = chosen?.going === going ? chosen.open : going
  return h('div', { className: 'pc-work pc-steps-list' },
    h(DisclosureHead, { className: 'pc-work-head', open, onToggle: () => choose({ going, open: !open }) },
      h(Doing, { verb: copy[lang].title }), h(StepCount, { steps, lang })),
    open ? h(StepRows, { steps, lang }) : null)
}
