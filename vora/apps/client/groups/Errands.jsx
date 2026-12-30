/** What a partner does for groups in conversations of its own: whose such a conversation is, and the list of them in the partner's heading. */
import React, { useState } from 'react'
import { Popover } from 'radix-ui'
import { Button, ClippedText, ScrollArea, Tooltip, WorkingLamp } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { strings } from '../locale.mjs'
import { timeAgo } from '../time.mjs'
import { GroupFace } from './parts.jsx'

const FEW = 5
const UNDER_WAY = new Set(['pending', 'running', 'waiting'])

/** Says whose conversation this is. Only the name is cut when there is no room, so the kind of the thing stays in sight. */
export const Whose = ({ name, t }) => <span className="gc-whose"><Icon name="tidy" size={14} absoluteStrokeWidth={false} /><span>{t.whose[0]}</span><span>{name}</span><span>{t.whose[1]}</span></span>

// partner and part → what the user folded or opened, for as long as the app runs.
const left = new Map()

/** @returns {object[]} The parts of the list that have something in them, each with what is shown of it. */
function useParts(partnerId, errands, t) {
  const [, draw] = useState(0)
  const going = errands.filter(row => UNDER_WAY.has(row.state)), over = errands.filter(row => !UNDER_WAY.has(row.state))
  const keep = (key, value) => { left.set(key, value); draw(count => count + 1) }
  return [['going', going, true], ['over', over, !going.length]].filter(([, rows]) => rows.length).map(([name, rows, first]) => {
    const fold = partnerId + ':' + name, all = fold + ':all', open = left.get(fold) ?? first, full = left.get(all) ?? false
    const shown = full ? rows : rows.filter((row, index) => index < FEW || row.asks), rest = rows.length - shown.length
    return {
      name, label: t.errands[name], count: rows.length, open, shown, wants: !open && rows.some(row => row.asks), toggle: () => keep(fold, !open), rest, full: full && rows.length > FEW,
      turn(event) {
        const button = event.currentTarget
        keep(all, !full)
        // Folded, the list ends far above where the button stood.
        if (full) requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))
      },
    }
  })
}

function Errand({ errand, words, t, onOpen }) {
  const { title, group, state, asks, updatedAt } = errand
  return <li><button type="button" onClick={onOpen}><GroupFace id={group.id} avatar={group.avatar} />
    <span className="gc-errand"><ClippedText text={title} as="b" /><small><span>{t.inGroup(group.name)}</span><time dateTime={new Date(updatedAt).toISOString()}>{timeAgo(words, updatedAt)}</time></small></span>
    {asks ? <em data-wants="">{t.asksFor[asks]}</em> : state === 'running' ? <WorkingLamp label={t.work.running} /> : ['pending', 'waiting', 'ended', 'failed', 'stuck', 'stopped'].includes(state) && <em data-tone={{ failed: 'error', stuck: 'warning' }[state]}>{t.work[state]}</em>}</button></li>
}

/** The parts of the list, each folded as a whole or shown by its first few. What waits for the user is always shown. */
export function Errands({ partnerId, errands, lang, onOpen }) {
  const words = strings[lang], t = words.group, parts = useParts(partnerId, errands, t)
  return <ScrollArea className="gc-errands"><div>{parts.map(part => <section key={part.name}>
    <h2><Button variant="ghost" className="gc-errands-part" aria-expanded={part.open} onClick={part.toggle}>{part.label}<small>{part.count}</small><Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />{part.wants && <em data-wants="">{words.wantsYou}</em>}</Button></h2>
    {part.open && <><ul>{part.shown.map(errand => <Errand key={errand.id} {...{ errand, words, t }} onOpen={() => onOpen(errand)} />)}</ul>
      {(part.rest > 0 || part.full) && <Button variant="ghost" className="gc-errands-more" onClick={part.turn}>{part.rest > 0 ? words.showMore(part.rest) : words.showFewer}</Button>}</>}</section>)}</div></ScrollArea>
}

/**
 * Opens the list from the heading of the partner's own chat; it carries how many are under way. There is none without any.
 * @param {object} props
 * @param {import('../../../packages/client-api').Errand[]} props.errands
 * @param {(errand: object) => void} props.onOpen
 */
export function ErrandsButton({ partnerId, errands, lang, onOpen }) {
  const [open, setOpen] = useState(false)
  if (!errands.length) return null
  const t = strings[lang].group, going = errands.filter(row => UNDER_WAY.has(row.state)).length, label = t.errands.label(going)
  return <Popover.Root open={open} onOpenChange={setOpen}><Tooltip label={label} side="bottom"><Popover.Trigger asChild><Button variant="ghost" size={going ? 'sm' : 'icon'} className="gc-errands-open" aria-label={label}><Icon name="tidy" size={16} absoluteStrokeWidth={false} />{going || null}</Button></Popover.Trigger></Tooltip>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-errands-pop" side="bottom" align="end" sideOffset={6} collisionPadding={12} aria-label={t.errands.name}>
      <Errands {...{ partnerId, errands, lang }} onOpen={errand => { setOpen(false); onOpen(errand) }} /></Popover.Content></Popover.Portal></Popover.Root>
}
