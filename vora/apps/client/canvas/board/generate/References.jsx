/** What a node is given to read: the row of its references, and the list of what the canvas has to add. */
import { Popover } from 'radix-ui'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button, MenuHighlight, Tooltip } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { Picture } from '../../Picture.jsx'
import { useBoard } from '../context.jsx'
import { fileOf } from '../media.jsx'
import { hasThumbnail } from '../model/detail.mjs'
import { Popup, Sheet } from './Popup.jsx'
import { formatOf, megabytes } from './words.mjs'

const HOLD = 220
const SLIP = 4

/** The width to read a small picture at: one that is not larger than a thumbnail has none. */
const MOST_MB = 64
export const thumbSize = ({ asset, width, gif }, size = 256) => hasThumbnail({ asset, width, gif }) ? size : undefined
export function Still({ item, size }) {
  if (item.kind === 'text') return <Icon name="words" size={18} />
  if (item.kind === 'audio') return <Icon name="music" size={18} />
  if (item.pending) return <Icon name={item.kind === 'video' ? 'video' : 'image'} size={18} />
  return <Picture asset={fileOf(item.asset, item.kind === 'video')} size={item.kind === 'video' ? undefined : thumbSize(item, size)} fallback={<Icon name="alert" size={16} />} />
}

/** Holding or dragging a thumb moves it along the row, and the others make room. Alt with the arrow keys does the same. */
function useReorder(bar, keys, onMove) {
  const [drag, setDrag] = useState(null)
  const settling = useRef(null)
  const order = keys.join(' ')
  useLayoutEffect(() => {
    const settle = settling.current
    settling.current = null
    if (settle && !still()) bar.current.querySelector(`[data-key="${CSS.escape(settle.key)}"]`)?.animate([{ transform: `translateX(${settle.offset}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.25,1,.5,1)' })
  }, [order, bar])
  function move(from, to, offset = 0) {
    if (from === to) return
    const next = keys.toSpliced(from, 1).toSpliced(to, 0, keys[from])
    settling.current = offset ? { key: keys[from], offset } : null
    onMove(next)
  }
  function slide(at) {
    if (!drag) return 0
    if (at === drag.from) return drag.dx
    return drag.from < at && at <= drag.to ? -drag.step : drag.to <= at && at < drag.from ? drag.step : 0
  }
  function press(event, at) {
    if (event.button !== 0 || event.target.closest('button, .board-look, .board-issue')) return
    const element = event.currentTarget
    const { clientX: x, clientY: y, pointerId } = event
    const thumbs = bar.current.querySelectorAll('[data-key]')
    const step = thumbs.length > 1 ? thumbs[1].offsetLeft - thumbs[0].offsetLeft : element.offsetWidth
    let held = null
    const lift = () => { clearTimeout(timer); held = { key: keys[at], from: at, to: at, dx: 0, step }; element.setPointerCapture(pointerId); setDrag(held) }
    const timer = setTimeout(lift, HOLD)
    const stop = new AbortController()
    const end = kept => { clearTimeout(timer); stop.abort(); if (!held) return; setDrag(null); if (kept) move(held.from, held.to, (held.from - held.to) * step + held.dx) }
    element.addEventListener('pointermove', next => {
      if (!held) { if (Math.hypot(next.clientX - x, next.clientY - y) <= SLIP) return; lift() }
      const dx = next.clientX - x
      held = { ...held, dx, to: Math.max(0, Math.min(keys.length - 1, Math.round(at + dx / step))) }
      setDrag(held)
    }, { signal: stop.signal })
    element.addEventListener('pointerup', () => end(true), { signal: stop.signal })
    element.addEventListener('pointercancel', () => end(false), { signal: stop.signal })
  }
  function nudge(event, at) {
    const to = event.altKey && event.target === event.currentTarget ? { ArrowLeft: at - 1, ArrowRight: at + 1 }[event.key] : undefined
    if (to === undefined || to < 0 || to >= keys.length) return
    event.preventDefault()
    move(at, to)
  }
  return { drag, slide, press, nudge }
}

/** What is wrong with a reference for the model, under its picture. */
function Issue({ issue, name, model, onRemove, onConvert }) {
  const { say } = useBoard()
  const large = issue.reason === 'too_large'
  const format = formatOf(issue.type)
  const [busy, setBusy] = useState(false)
  const remove = <Button size="sm" onClick={onRemove}>{say('take')}</Button>
  if (issue.reason === 'unreadable') return <div className="board-issue" onPointerDown={event => event.stopPropagation()}><b>{say('inputUnreadable', { name })}</b><p>{say('inputUnreadableHint')}</p>{remove}</div>
  return <div className="board-issue" onPointerDown={event => event.stopPropagation()}>
    <b>{large ? say('inputTooLarge', { name, model }) : say('inputType', { name, type: format })}</b>
    {large ? <>{issue.size > 0 && issue.limit > 0 && <i aria-hidden="true"><i style={{ width: issue.limit / issue.size * 100 + '%' }} /></i>}
      <p>{issue.size > 0 && <span>{megabytes(issue.size)} MB {format}</span>}{issue.limit > 0 && <span>{say('inputLimit', { size: megabytes(issue.limit) })}</span>}</p></> : <p>{say('inputTypeHint', { model })}</p>}
    <footer>{onConvert && <Button size="sm" variant="primary" busy={busy} onClick={async () => { setBusy(true); try { await onConvert() } finally { setBusy(false) } }}>{say('inputConvert')}</Button>}{remove}</footer>
  </div>
}

/** One reference: its picture, what it is, and what is wrong with it. `at` is its place in the row; without one it cannot be moved. */
function Thumb({ item, at, reorder, issue, pinned, model, hint, say, onRemove, onLocate, onConvert, preview: Preview }) {
  const remove = () => onRemove(item)
  const convert = issue && onConvert?.(item, issue)
  const moves = at !== undefined
  // A video in the card over its thumb is read, and plays, only while the card is looked at.
  const [looked, setLooked] = useState(false)
  // A prompt speaks of a video's files by these names, so they stand on them.
  const name = item.tag ? item.tag + ' ' + item.label : item.label
  return <div className="board-reference" data-key={moves ? item.edge : undefined} data-kind={item.kind} data-tagged={item.tag ? '' : undefined} data-issue={issue ? '' : undefined} data-pinned={issue && pinned ? '' : undefined} data-held={moves && reorder.drag?.key === item.edge ? '' : undefined}
    style={moves && reorder.drag ? { transform: `translateX(${reorder.slide(at)}px)` } : undefined} tabIndex={0} role="group" aria-label={name} aria-description={hint}
    onPointerEnter={() => setLooked(true)} onPointerLeave={() => setLooked(false)} onFocus={() => setLooked(true)} onBlur={() => setLooked(false)}
    onPointerDown={moves ? event => reorder.press(event, at) : undefined} onKeyDown={moves ? event => reorder.nudge(event, at) : undefined}>
    <Preview item={item} />
    {item.tag && <span className="board-reference-tag" aria-hidden="true">{item.slotName ?? item.tag}</span>}
    <button type="button" className="board-reference-off" aria-label={say('takeReference', { name: item.label })} onClick={remove}><Icon name="close" size={10} /></button>
    {issue && <span className="board-problem" role="img" aria-label={say('inputProblem')}>!</span>}
    {issue && <Issue {...{ issue, model }} name={item.tag ?? item.label} onRemove={remove} onConvert={convert} />}
    <div className="board-look" data-kind={item.kind}>
      {item.kind === 'text' ? <><b>{item.label}</b><p>{item.text.trim() || say('textEmpty')}</p></> : item.pending ? <p>{say('pendingReference')}</p> : item.kind === 'audio' ? <p>{item.label}</p>
        : item.kind === 'video' ? looked && <Picture asset={fileOf(item.asset, true)} autoPlay={!still()} loop fallback={<Icon name="alert" size={18} />} /> : <Preview item={item} size={1024} />}
      <Tooltip label={say('locate')}><button type="button" aria-label={say('locate')} onClick={() => onLocate(item)}><Icon name="locate" size={16} /></button></Tooltip>
    </div>
  </div>
}
/**
 * The button that adds a reference, and the list it opens.
 * @param {{ label: string, name?: string, others: () => object[], onPick: (item: object) => void, onUpload?: () => void, none?: string }} props `name` stands on the button where it is for one place.
 */
export function Adder(props) {
  const { say } = useBoard()
  return <ReferenceButton say={say} {...props} />
}

/** @param {object} props Image slots and canvas references share a picker with their own labels and thumbnails. */
export function ReferenceButton({ say, preview, label, name, others, onPick, onUpload, none }) {
  return <Popup label={label} hint={name ? undefined : label} chip="board-reference-add" sheet="board-reference-list" data-named={name ? '' : undefined} face={<><Icon name="plus" size={name ? 14 : 18} />{name && <span aria-hidden="true">{name}</span>}</>}>
    {close => <ReferencePicker {...{ none, say, preview }} references={[]} others={others()} onPick={item => { close(); onPick(item) }} onUpload={onUpload && (() => { close(); onUpload() })} />}
  </Popup>
}

/**
 * @param {object} props
 * @param {object[]} props.references With `label`, the name each is shown under.
 * @param {Map<string, object>} props.issues What is wrong, by link.
 * @param {string} props.pinned The link whose problem held a press back: its card stays open.
 * @param {{ slot: string, name: string, add: React.ReactNode }[]} [props.places] Places of their own at the head of the row, each with what stands in it while it is empty.
 * @param {() => void} [props.onSwap] Two places change what they hold.
 */
export function References(props) {
  const { actions, say, document, view, generator } = useBoard()
  function convert(item, issue) {
    // A conversion takes whole megabytes only.
    const most = Math.min(MOST_MB, Math.floor((issue?.limit ?? 0) / 2 ** 20))
    return issue?.reason === 'too_large' && item.kind === 'image' && item.asset && most >= 1 ? async () => {
      await generator.readTools()
      const made = actions.convertReference(item.edge, most)
      // Its own panel says why nothing came of it.
      if (made && !await generator.generate(made)) document.select([made])
    } : undefined
  }
  return <ReferenceRow {...props} say={say} onOrder={actions.orderReferences} onConvert={convert}
    onRemove={item => document.remove([], [item.edge])} onLocate={item => view.get().ready.reveal([item.id])} />
}

/** @param {object} props Named slots swap adjacent inputs. Unbound references may be reordered freely. */
export function ReferenceRow({ references, issues, pinned, model, places = [], onSwap, children, say, onOrder, onRemove, onLocate, onConvert, preview = Still }) {
  const bar = useRef(null)
  const free = references.filter(item => !item.slot)
  const reorder = useReorder(bar, free.map(item => item.edge), onOrder)
  const shared = item => ({ item, reorder, model, say, onRemove, onLocate, onConvert, preview, issue: issues?.get(item.edge), pinned: pinned === item.edge })
  return <div ref={bar} className="board-references" data-dragging={reorder.drag ? '' : undefined}>
    {places.map(({ slot, name, add }, index) => {
      const item = references.find(one => one.slot === slot)
      return <React.Fragment key={slot}>
        {index > 0 && <Tooltip label={say('swapFrames')}><button type="button" className="board-chip board-chip-icon" aria-label={say('swapFrames')} disabled={!references.some(one => one.slot)} onClick={() => onSwap(places[index - 1].slot, slot)}><Icon name="convert" size={16} /></button></Tooltip>}
        {item ? <Thumb key={item.edge} {...shared({ ...item, slotName: name })} /> : add}
      </React.Fragment>
    })}
    {free.map((item, at) => <Thumb key={item.edge} {...shared(item)} at={at} hint={free.length > 1 ? say('reorderHint') : undefined} />)}
    {children}
  </div>
}

/**
 * What can be cited or added, by name or by its number. It stands at the place in the text that asked for it.
 * @param {object} props
 * @param {(refocus: boolean) => void} props.close `refocus` is false when something else was pressed.
 * @param {object[]} props.references What is linked already.
 * @param {object[]} props.others Nodes of the canvas that could be linked, drawn like references.
 * @param {(item: object) => void} props.onPick
 * @param {() => void} [props.onUpload] Adds files of this computer.
 * @param {string} [props.none] Why there is nothing to add.
 */
export function ReferenceList(props) {
  const { say } = useBoard()
  const at = useRef(null)
  const { close, label, ...list } = props
  return <Popover.Root open><Popover.Anchor asChild><span ref={at} className="board-mention-at" /></Popover.Anchor>
    <Sheet anchor={at} label={label} className="board-reference-list" onEscapeKeyDown={event => { event.preventDefault(); close(true) }} onInteractOutside={() => close(false)} onCloseAutoFocus={event => event.preventDefault()}>
      <ReferencePicker {...list} say={say} />
    </Sheet></Popover.Root>
}

function ReferencePicker({ references, others, onPick, onUpload, none, say, preview: Preview = Still }) {
  const [query, setQuery] = useState('')
  const root = useRef(null)
  const search = useRef(null)
  useEffect(() => { search.current.focus({ preventScroll: true }) }, [])
  const words = query.trim().toLowerCase()
  const fits = (item, number) => !words || item.label.toLowerCase().includes(words) || item.tag?.includes(words) || String(number) === words || item.kind === 'text' && item.text.toLowerCase().includes(words)
  const linked = references.map((item, index) => ({ item, number: index + 1 })).filter(({ item, number }) => fits(item, number))
  const free = others.filter(item => fits(item, 0))
  function key(event) {
    const rows = [...root.current.querySelectorAll('[data-menu-row]')]
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step) {
      event.preventDefault()
      const at = rows.indexOf(document.activeElement) + step
      if (at < 0) search.current.focus(); else rows[Math.min(at, rows.length - 1)]?.focus()
    } else if (event.key === 'Enter' && event.target === search.current && !event.nativeEvent.isComposing) { event.preventDefault(); rows[0]?.click() }
  }
  const row = (item, number) => <button key={item.id} type="button" className="board-row" data-menu-row="" onClick={() => onPick(item)}>
    <span className="board-row-still"><Preview item={item} /></span><span>{item.label}</span>{number && <small>{item.tag ?? number}</small>}</button>
  return <div ref={root} className="board-list" onKeyDown={key}>
    <label className="board-search"><Icon name="search" size={16} /><input ref={search} value={query} placeholder={say(references.length ? 'pickReference' : 'searchNodes')} aria-label={say('searchNodes')} onChange={event => setQuery(event.target.value)} /></label>
    <div className="board-sheet-scroll">
      <MenuHighlight />
      {onUpload && !words && <button type="button" className="board-row" data-menu-row="" onClick={onUpload}><span className="board-row-still"><Icon name="upload" size={16} /></span><span>{say('upload')}</span></button>}
      {linked.length > 0 && <p className="vora-menu-label">{say('linkedReferences')}</p>}{linked.map(({ item, number }) => row(item, number))}
      {free.length > 0 && <p className="vora-menu-label">{say('onCanvas')}</p>}{free.map(item => row(item))}
      {!linked.length && !free.length && (words || !onUpload) && <p className="board-none">{words ? say('referenceNone') : none ?? say('nothingToAdd')}</p>}
    </div>
  </div>
}
