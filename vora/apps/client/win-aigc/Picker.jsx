/** LoRAs picked for one generation. What was used last is under the pointer first; everything else is a word away. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, MenuHighlight, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Small } from './parts.jsx'
import { Face, Find, Layout, Order, Star, Starred, Strength, Tags, useKept } from './LoraFields.jsx'
import { SORTS, about, matches, sorted, tagsOf, titleOf } from './loras.mjs'

function Item({ row, on, why, view, sort, act, toggle }) {
  const name = titleOf(row), side = SORTS[sort].show(row)
  return <div className="wl-item" data-on={on || undefined} data-off={why ? '' : undefined} data-menu-row={view === 'list' ? '' : undefined} data-disabled={why ? '' : undefined}>
    <Tooltip label={why || row.name}><button type="button" role="checkbox" aria-checked={on} aria-disabled={why ? true : undefined} aria-label={name} aria-description={why || row.name} onClick={() => { if (!why) toggle(row) }}>
      <i className="wl-check">{on && <Icon name="check" size={12} />}</i><Face row={row} />
      <span className="wl-words"><b>{name}</b>{view === 'list' && <small>{Tags({ row })}<span>{why || about(row)}</span></small>}</span>
      {view === 'list' && side && <time>{side}</time>}
    </button></Tooltip>
    <Star {...{ row, act }} quiet />
  </div>
}

/** @param {object} props `addWords` puts a LoRA's trigger words behind the prompt; they are offered, never added unasked. */
export function Loras({ loras: files, model, act, most, chosen, prompt, addWords, onChange }) {
  const [query, setQuery] = useState(''), [star, setStar] = useState(false), [tag, setTag] = useState(null), [all, setAll] = useState(false)
  const [sort, setSort] = useKept('sort', 'used'), [view, setView] = useKept('view', 'list'), list = useRef(null)
  const rows = [...act.loraInfo.values()]
  const fits = row => !row.incompatible?.includes(model?.id)
  // Neither a star nor a choice moves a row while the card is open.
  const order = useMemo(() => new Map(sorted(rows, sort).map((row, index) => [row.name, { index, used: SORTS[sort].by?.(row) }])), [sort, JSON.stringify(files)])
  const near = rows.filter(row => (!star || row.star) && matches(row, query)), usable = near.filter(fits), tags = tagsOf(usable)
  const held = tag && (tags.some(([name]) => name === tag) ? tag : null)
  const put = found => found.filter(row => !held || row.tags.includes(held)).toSorted((a, b) => order.get(a.name).index - order.get(b.name).index)
  const shown = put(usable), others = put(near.filter(row => !fits(row))), full = chosen.length >= most, has = row => chosen.some(one => one.name === row.name)
  useEffect(() => { list.current?.scrollTo({ top: 0 }) }, [query, star, held, sort, view])
  const toggle = row => onChange(has(row) ? chosen.filter(one => one.name !== row.name) : [...chosen, { name: row.name, weight: row.strength ?? 0.8 }])
  const item = row => <Item key={row.name} {...{ row, view, sort, act, toggle }} on={has(row)} why={!fits(row) ? `只能配 ${row.family}` : full && !has(row) ? `最多选 ${most} 个` : ''} />
  const { split } = SORTS[sort], cut = split ? shown.findIndex(row => !order.get(row.name).used) : -1
  const groups = cut > 0 ? [[split[0], shown.slice(0, cut)], [split[1], shown.slice(cut)]] : [[null, shown]]
  function move(event) {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || event.nativeEvent.isComposing || event.target.type === 'range' || !event.target.matches('.wl-find input,[role=checkbox]')) return
    const boxes = [...list.current.querySelectorAll('[role=checkbox]:not([aria-disabled])')], at = boxes.indexOf(document.activeElement)
    if (!boxes.length) return
    event.preventDefault()
    if (event.key === 'ArrowUp' && at <= 0) event.currentTarget.querySelector('.wl-find input').focus()
    else boxes[Math.min(boxes.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1))].focus()
  }
  // A button that goes away on being pressed hands the keyboard back, or Escape would no longer reach the card.
  const back = event => event.currentTarget.closest('.wl-picker').querySelector('.wl-find input').focus()
  if (!rows.length && !chosen.length) return <div className="wl-picker wl-bare"><p>还没有 LoRA</p><Button size="sm" onClick={act.rescan}>重新检查</Button><Button size="sm" onClick={() => act.folder('comfyui', 'loras')}>打开文件夹</Button></div>
  return <div className="wl-picker" onKeyDown={move}>
    <header><Find value={query} set={setQuery} autoFocus onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && query && shown.length) { event.preventDefault(); if (has(shown[0]) || !full) toggle(shown[0]) } }} />
      <Starred on={star} set={setStar} /><Order value={sort} set={setSort} /><Layout value={view} set={setView} /></header>
    {tags.length > 0 && <div className="wl-kinds" role="radiogroup" aria-label="标签" onWheel={event => { if (!event.deltaX && !event.shiftKey) event.currentTarget.scrollLeft += event.deltaY }}>
      <button type="button" role="radio" className="wl-kind" aria-checked={!held} onClick={() => setTag(null)}>全部<small>{usable.length}</small></button>
      {tags.map(([name, count]) => <button key={name} type="button" role="radio" className="wl-kind" aria-checked={held === name} onClick={() => setTag(held === name ? null : name)}>{name}<small>{count}</small></button>)}</div>}
    <div ref={list} className="wl-list" data-view={view}>{view === 'list' && <MenuHighlight />}
      {groups.map(([label, group]) => group.length > 0 && <section key={label ?? ''}>{label && <p className="vora-menu-label">{label}</p>}<div className="wl-items">{group.map(item)}</div></section>)}
      {!shown.length && !others.length && <div className="wl-bare"><p>没有符合的 LoRA</p><Button size="sm" onClick={() => { setQuery(''); setStar(false); setTag(null) }}>清除筛选</Button></div>}
      {others.length > 0 && <><button type="button" className="wl-others" aria-expanded={all} onClick={() => setAll(!all)}>{others.length} 个不适用于 {model.name}<Icon name="chevronDown" size={14} /></button>{all && <div className="wl-items">{others.map(item)}</div>}</>}
    </div>
    {chosen.length > 0 && <ul className="wl-chosen" aria-label="已选">{chosen.map(({ name, weight }) => {
      const row = act.loraInfo.get(name) ?? { name, tags: [] }, title = titleOf(row), offer = addWords && row.words && !prompt.toLowerCase().includes(row.words.toLowerCase())
      return <li key={name}><Face row={row} /><span className="wl-title">{title}</span>
        {offer && <Tooltip label={'写进提示词：' + row.words}><Button size="sm" onClick={event => { back(event); addWords(row.words) }}>加触发词</Button></Tooltip>}
        <Strength label={title + '强度'} value={weight} onChange={value => onChange(chosen.map(one => one.name === name ? { name, weight: value } : one))} />
        <Small icon="close" size={14} label="移除" onClick={event => { back(event); onChange(chosen.filter(one => one.name !== name)) }} /></li> })}</ul>}
    <footer><span>已选 {chosen.length} / {most}</span><Button size="sm" variant="ghost" onClick={act.manage}>管理 LoRA<Icon name="arrowRight" size={14} /></Button></footer>
  </div>
}
