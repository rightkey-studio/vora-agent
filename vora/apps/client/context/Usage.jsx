/** How full a context is, what fills it, and how it grew. */
import React, { useMemo, useState } from 'react'
import { ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { findings } from './parts.mjs'
import { Help, Rows, useShared } from './shared.jsx'
import { count, share, short } from './words.mjs'

/** How many columns stand beside each other; a longer chat shows its last ones. */
const COLUMNS = 60
const STEPS = [500, 1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000]
/** How many lines of a category are listed before the rest is summed up. */
const LISTED = 9

/** The window, and under it the part in use drawn out to the full width: what is a sliver above can be told apart below. */
function Band({ tree, tidying, lit, onLit, onPick }) {
  const { t, lang } = useShared(), { used, window: size, parts, rest, unseen } = tree, filled = Math.max(size ? Math.min(used / size * 100, 100) : 0, .8), other = unseen ? t.unseen : t.rest
  return <div className="ci-band">
    {size && <><div className="ci-window" role="img" aria-label={t.windowLabel(count(used), count(size))}><i style={{ width: `max(3px, ${filled}%)` }} />{tidying && <Tooltip label={t.tidyingAt(short(size * tidying.share, lang), Math.round(tidying.afterMs / 60_000))}><b tabIndex={0} aria-label={t.tidyingPlace} style={{ left: tidying.share * 100 + '%' }} /></Tooltip>}</div>
      <svg className="ci-lens" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H${filled}C${filled} 6 100 4 100 10H0Z`} /></svg></>}
    <div className="ci-parts" data-whole={size ? undefined : ''} onPointerLeave={() => onLit(null)}>
      {parts.filter(row => row.tokens).map(row => <Tooltip key={row.id} label={t.part(row.name, count(row.tokens), share(row.tokens, used))}><button type="button" data-kind={row.kind} data-dim={lit && lit !== row.kind ? '' : undefined} aria-label={row.name} style={{ flexGrow: row.tokens }}
        onPointerEnter={() => onLit(row.kind)} onFocus={() => onLit(row.kind)} onBlur={() => onLit(null)} onClick={() => onPick([row.id])} /></Tooltip>)}
      {rest > 0 && <Tooltip label={t.part(other, count(rest), share(rest, used))}><span tabIndex={0} aria-label={other} data-dim={lit ? '' : undefined} style={{ flexGrow: rest }} /></Tooltip>}
    </div>
  </div>
}

function Kinds({ tree, lit, onLit, onPick }) {
  const { t } = useShared(), [open, setOpen] = useState(null), { parts, used, rest, unseen } = tree, other = unseen ? t.unseen : t.rest
  return <Rows className="ci-kinds-box"><ul className="ci-kinds" onPointerLeave={() => onLit(null)}>
    {parts.map(row => {
      const items = row.children.filter(item => !item.off).toSorted((a, b) => b.tokens - a.tokens), most = items[0]?.tokens || 1, shown = items.length > LISTED ? LISTED - 1 : LISTED, unfolded = open === row.id
      return <li key={row.id} data-kind={row.kind} data-lit={lit === row.kind ? '' : undefined}>
        <div className="ci-kind" data-menu-row="" data-open={unfolded || undefined} onPointerEnter={() => onLit(row.kind)} onClick={() => setOpen(unfolded ? null : row.id)}><b /><button type="button" aria-expanded={unfolded}>{row.name}</button><Help name={row.name} text={t.help[row.help]} /><small>{count(row.tokens)}</small><i>{share(row.tokens, used)}</i><Icon name="chevronDown" size={12} /></div>
        {unfolded && <ul>
          {items.slice(0, shown).map(item => <li key={item.id}><button type="button" data-menu-row="" onClick={() => onPick([row.id, item.id])}><span>{item.name}</span><u><s style={{ width: `max(2px, ${item.tokens / most * 100}%)` }} /></u><small>{count(item.tokens)}</small></button></li>)}
          {items.length > shown && <li><button type="button" data-menu-row="" onClick={() => onPick([row.id])}><span>{t.others(items.length - shown)}</span><u /><small>{count(items.slice(shown).reduce((total, item) => total + item.tokens, 0))}</small></button></li>}
        </ul>}
      </li>
    })}
    {rest > 0 && <li data-rest=""><div className="ci-kind"><b /><span>{other}</span><Help name={other} text={unseen ? t.help.unseen : t.help.rest} /><small>{count(rest)}</small><i>{share(rest, used)}</i></div></li>}
  </ul></Rows>
}

/** One column a message. Pressing one looks at the context as it stood then. */
function Growth({ messages, at, onAt, tidying }) {
  const { t, lang } = useShared(), [over, setOver] = useState(null)
  const index = messages.findIndex(row => row.id === at), from = Math.min(index, Math.max(0, messages.length - COLUMNS)), rows = messages.slice(from, from + COLUMNS)
  const sent = ({ usage }) => usage.input ?? usage.used, size = messages[index].usage.window
  const top = Math.max(...rows.map(sent), 1) * 1.08, trim = size && tidying ? size * tidying.share : Infinity, roof = Math.max(top, trim < top * 1.25 ? trim * 1.04 : 0)
  const step = STEPS.find(value => roof / value <= 4.2) ?? STEPS.at(-1), ticks = Array.from({ length: Math.floor(roof / step) }, (_, place) => (place + 1) * step).filter(value => trim >= roof || Math.abs(value - trim) > roof * .09)
  const shown = messages.find(row => row.id === over) ?? messages[index], { usage } = shown
  const all = messages.reduce((sum, { usage }) => ({ input: sum.input + usage.total.input, cached: sum.cached + usage.total.cached, output: sum.output + usage.output }), { input: 0, cached: 0, output: 0 })
  function move(event) {
    const next = messages[index + ({ ArrowRight: 1, ArrowLeft: -1 }[event.key] ?? 0)]
    if (!['ArrowRight', 'ArrowLeft'].includes(event.key)) return
    event.preventDefault()
    if (next) onAt(next.id)
  }
  // An engine that only says how full the window is leaves the rest out.
  const figures = [
    ...(usage.input === null ? [[t.occupied, count(usage.used), t.help.occupied]] : [[t.input, count(usage.input), t.help.input], [t.kept, count(usage.cached), t.help.kept, 'kept'], [t.missed, count(usage.input - usage.cached), t.help.missed, 'missed']]),
    ...(usage.output ? [[t.output, count(usage.output), t.help.output]] : []), ...(usage.requests ? [[t.requests, t.times(usage.requests), t.help.requests]] : []),
  ]
  return <section className="ci-growth"><h2>{t.eachMessage}<Help name={t.eachMessage} text={t.help.eachMessage} /></h2>
    <p className="ci-say" aria-live="polite"><b>{t.nth(shown.number)}</b><span>{shown.title || t.untitled}</span></p>
    <dl>{figures.map(([name, value, help, mark]) =>
      <div key={name}><dt>{mark && <b data-kept={mark === 'kept' ? '' : undefined} />}{name}<Help name={name} text={help} /></dt><dd>{value}</dd></div>)}</dl>
    <div className="ci-plot" onPointerLeave={() => setOver(null)}>
      <div className="ci-grid" aria-hidden="true">{ticks.map(value => <i key={value} style={{ bottom: value / roof * 100 + '%' }}><span>{short(value, lang)}</span></i>)}{trim < roof && <i data-trim="" style={{ bottom: trim / roof * 100 + '%' }}><span>{t.tidying}</span></i>}</div>
      <div className="ci-columns" role="slider" tabIndex={0} aria-label={t.whichMessage} aria-valuemin={1} aria-valuemax={messages.length} aria-valuenow={index + 1} aria-valuetext={t.nthInput(messages[index].number, count(sent(messages[index])))} onKeyDown={move}>
        {rows.map(row => <span key={row.id} data-on={row.id === at || undefined} data-over={row.id === over || undefined} onPointerEnter={() => setOver(row.id)} onClick={() => onAt(row.id)}>
          <i style={{ height: sent(row) / roof * 100 + '%' }}>{row.usage.input ? <b style={{ height: (row.usage.input - row.usage.cached) / row.usage.input * 100 + '%' }} /> : null}</i></span>)}
      </div>
    </div>
    {all.input > 0 && <p className="ci-all">{t.total(short(all.input, lang), share(all.cached, all.input), short(all.output, lang))}</p>}
  </section>
}

/**
 * @param {object} props
 * @param {ReturnType<import('./parts.mjs').contextTree>} props.tree
 * @param {object[]} props.messages - those that were counted, oldest first.
 * @param {string} props.at - the message looked at.
 * @param {(path: string[]) => void} props.onPick - goes to a part of the context.
 */
export function Usage({ tree, messages, tidying, at, onAt, lit, onLit, onPick }) {
  const { t, lang } = useShared(), { used, window: size, counted } = tree
  const found = useMemo(() => findings(tree, messages), [tree, messages])
  const said = {
    copies: row => [t.foundCopies(row.count), t.foundCopiesNote(count(row.tokens))],
    turn: row => [t.foundTurn(row.name), t.foundTurnNote(count(row.tokens), row.files)],
    missed: row => [t.foundMissed(row.numbers.length), t.foundMissedNote(row.numbers.slice(-3), count(row.tokens))],
  }
  return <ScrollArea className="ci-scroll"><div className="ci-usage">
    <section className="ci-full"><p className="ci-total">{!counted && <span>{t.estimated}</span>}<b>{count(used)}</b><span>{size ? t.of(count(size)) : t.tokens}</span><Help name={t.occupied} text={t.help.occupied} />{size && <em>{t.usedShare(share(used, size))}</em>}</p>
      <Band {...{ tree, tidying, lit, onLit, onPick }} /></section>
    <section className="ci-what"><Kinds {...{ tree, lit, onLit, onPick }} /></section>
    {messages.length > 1 && messages.some(row => row.id === at) && <Growth {...{ messages, at, onAt, tidying }} />}
    {found.length > 0 && <section className="ci-found"><h2>{t.found}<Help name={t.found} text={t.help.found} /></h2><Rows><ul>{found.map(row => {
      const [title, note] = said[row.id](row)
      return <li key={row.id}><button type="button" data-menu-row="" onClick={() => row.path ? onPick(row.path) : onAt(row.message)}><span><b>{title}</b><small>{note}</small></span><Icon name="chevronRight" size={14} /></button></li>
    })}</ul></Rows></section>}
  </div></ScrollArea>
}
