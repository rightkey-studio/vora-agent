/** Choosing the model of a node: a search over what is on offer. One that asks for a membership is listed and says so. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { MenuHighlight, Tooltip } from '../../../../../packages/ui/index.jsx'
import { useBoard } from '../context.jsx'
import { modelAccess, unavailable } from '../model/models.mjs'
import { modelDiscountRate, modelTags } from '../model/params.mjs'
import { Popup } from './Popup.jsx'
import { discountOf, needOf, placeFor } from './words.mjs'

const Member = ({ need }) => { const { say } = useBoard(); return <Tooltip label={needOf(say, need)}><span className="board-member" role="img" aria-label={needOf(say, need)}><Icon name="star" size={12} /></span></Tooltip> }
const describe = entry => typeof entry.description === 'string' ? entry.description.trim() : ''
/** What a model this account cannot use would cost a member is not said. */
const offOf = (say, entry) => entry && !modelAccess(entry)?.locked ? discountOf(say, modelDiscountRate(entry)) : ''

function List({ models, value, onPick, close }) {
  const { say, account } = useBoard()
  const [query, setQuery] = useState('')
  const root = useRef(null)
  const search = useRef(null)
  useEffect(() => { search.current.focus({ preventScroll: true }) }, [])
  const words = query.trim().toLowerCase()
  const shown = words ? models.filter(entry => [entry.display_name, entry.model, describe(entry)].some(part => part?.toLowerCase().includes(words))) : models
  function pick(entry) {
    if (unavailable(entry)) return
    const access = modelAccess(entry)
    close()
    if (access?.locked) account(placeFor(access.need)); else onPick(entry.model)
  }
  function key(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    const rows = [...root.current.querySelectorAll('[data-menu-row]')]
    if (step) {
      event.preventDefault()
      const at = rows.indexOf(document.activeElement) + step
      if (at < 0) search.current.focus(); else rows[Math.min(at, rows.length - 1)]?.focus()
    } else if (event.key === 'Enter' && event.target === search.current && !event.nativeEvent.isComposing) {
      event.preventDefault()
      const first = shown.find(entry => !unavailable(entry) && !modelAccess(entry)?.locked)
      if (first) pick(first)
    }
  }
  return <div ref={root} className="board-list" onKeyDown={key}>
    <label className="board-search"><Icon name="search" size={16} /><input ref={search} value={query} placeholder={say('modelSearch')} aria-label={say('modelSearch')} onChange={event => setQuery(event.target.value)} /></label>
    <div className="board-sheet-scroll" role="radiogroup" aria-label={say('model')}>
      <MenuHighlight />
      {shown.map(entry => {
        const out = unavailable(entry)
        const access = modelAccess(entry)
        const off = offOf(say, entry)
        return <button key={entry.model} type="button" role="radio" className="board-model" data-menu-row="" data-disabled={out ? '' : undefined} aria-checked={entry.model === value} aria-disabled={out || undefined} onClick={() => pick(entry)}>
          <Icon name="model" size={20} />
          <span><b><span>{entry.display_name || entry.model}</span>{access && <Member need={access.need} />}{modelTags(entry).map(tag => <em key={tag}>{tag}</em>)}{off && <em>{off}</em>}</b>
            <small>{out ? say('modelUnavailable') : describe(entry) || (access ? needOf(say, access.need) : entry.model)}</small></span>
          {entry.model === value && <Icon name="check" size={14} />}
        </button>
      })}
      {!shown.length && <p className="board-none">{say('modelNone')}</p>}
    </div>
  </div>
}

/** How a video node uses what is linked into it. A model with one way only has no such choice. */
export function ModeChip({ modes, mode, onPick }) {
  const { say } = useBoard()
  if (modes.length < 2) return null
  const name = say('mode.' + mode)
  return <Popup label={say('mode')} value={name} rows sheet="board-modes" face={<><span className="board-summary"><span>{name}</span></span><Icon name="chevronDown" size={14} /></>}>
    {close => <div role="radiogroup" aria-label={say('mode')}>{modes.map(item => <button key={item} type="button" role="radio" className="board-model" data-menu-row="" aria-checked={item === mode} onClick={() => { close(); onPick(item) }}>
      <span><b><span>{say('mode.' + item)}</span></b><small>{say('mode.' + item + '.hint')}</small></span>{item === mode && <Icon name="check" size={14} />}</button>)}</div>}</Popup>
}

/** @param {{ models: object[], entry: object | null, model: string, onPick: (model: string) => void }} props `entry` is missing when the node's model is no longer offered; `none` says that no model is. */
export function ModelChip({ models, entry, model, reading, none, onPick }) {
  const { say } = useBoard()
  const access = entry && modelAccess(entry)
  const off = offOf(say, entry)
  const name = reading ? model || say('modelsReading') : models.length ? entry?.display_name || model || say('pickModel') : none
  return <Popup label={say('model')} value={name} disabled={!models.length} sheet="board-models"
    face={<><Icon name="model" size={14} /><span className="board-summary"><span>{name}</span></span>{access && <span className="board-member"><Icon name="star" size={12} /></span>}{off && <em>{off}</em>}<Icon name="chevronDown" size={14} /></>}>
    {close => <List {...{ models, onPick, close }} value={model} />}</Popup>
}
