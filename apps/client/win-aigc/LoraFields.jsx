/** What the picker and the page of LoRAs share. */
import { useState } from 'react'
import { Button, Input, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Slider } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { LoraFace } from './parts.jsx'
import { SORTS, titleOf } from './loras.mjs'

/** A choice of layout or order lasts beyond the card it was made in. */
export function useKept(key, first) {
  const [value, set] = useState(() => {
    const saved = localStorage['wl-' + key]
    return (key === 'sort' ? Object.hasOwn(SORTS, saved) : ['grid', 'list'].includes(saved)) ? saved : first
  })
  return [value, next => { localStorage['wl-' + key] = next; set(next) }]
}
const LEAST = -4, MOST = 4

/** The picker can unmount before blur. Update its draft immediately, but commit library edits once per gesture. */
export function Strength({ label, value, onChange, save }) {
  const [draft, setDraft] = useState(null)
  function change(text) {
    setDraft(text)
    if (!save && text.trim() && Number.isFinite(Number(text))) onChange(rounded(text))
  }
  const rounded = text => Math.round(Math.min(MOST, Math.max(LEAST, Number(text))) * 100) / 100
  function settle() {
    if (save && draft?.trim() && Number.isFinite(Number(draft))) save(rounded(draft))
    setDraft(null)
  }
  const commit = save && (() => save())
  return <span className="wl-strength"><Slider label={label} value={Math.min(2, Math.max(0, value))} min={0} max={2} step={0.05} onChange={next => onChange(rounded(next))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    <Tooltip label="可填 -4 到 4"><input inputMode="decimal" aria-label={label + '数值'} value={draft ?? value} onFocus={event => event.target.select()} onChange={event => change(event.target.value)} onBlur={settle}
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur() } }} /></Tooltip></span>
}

export const Face = ({ row }) => <LoraFace key={row.sample} sample={row.sample} />

/** `quiet`: seen on its row only while pointed at, unless it is set. */
export function Star({ row, act, quiet }) {
  const words = row.star ? '取消收藏' : '收藏'
  return <Tooltip label={words}><Button size="icon" variant="ghost" className="wl-star" aria-label={words + ' ' + titleOf(row)} aria-pressed={row.star} data-quiet={quiet && !row.star || undefined}
    onClick={event => { event.stopPropagation(); void act.tune([row.name], { star: !row.star }) }}><Icon name="star" size={16} /></Button></Tooltip>
}
export const Starred = ({ on, set }) => <Tooltip label={on ? '显示全部' : '只看收藏'}><Button size="icon" variant="ghost" className="wl-star" aria-label="只看收藏" aria-pressed={on} onClick={() => set(!on)}><Icon name="star" size={16} /></Button></Tooltip>
export const Order = ({ value, set }) => <Select className="wn-filter wl-order" aria-label="排序" value={value} onValueChange={set} options={Object.entries(SORTS).map(([value, { label }]) => ({ value, label }))} />
const LAYOUTS = [['list', 'bullets', '列表'], ['grid', 'grid', '宫格']]
export const Layout = ({ value, set }) => <Segmented className="wl-layout" label="显示方式" value={value} onValueChange={set}
  options={LAYOUTS.map(([value, icon, name]) => ({ value, label: <Tooltip label={name}><span role="img" aria-label={name}><Icon name={icon} size={16} /></span></Tooltip> }))} />
export const Find = ({ value, set, ...props }) => <label className="wn-search wl-find"><Icon name="search" size={14} /><Input value={value} maxLength={200} placeholder="搜索 LoRA" aria-label="搜索 LoRA" onChange={event => set(event.target.value)} {...props} />
  {value && <Tooltip label="清除"><button type="button" aria-label="清除搜索" onClick={() => set('')}><Icon name="close" size={14} /></button></Tooltip>}</label>
export const Tags = ({ row }) => row.tags.length > 0 && <span className="wl-tags">{row.tags.map(tag => <span key={tag} className="wl-tag">{tag}</span>)}</span>

/** Tags taken by typing or from those already in use; both go through `add`. */
export function TagInput({ has, known, add, drop, autoFocus }) {
  const [words, setWords] = useState('')
  const take = tag => { const next = tag.trim(); if (next && !has.includes(next)) add(next); setWords('') }
  const rest = known.filter(tag => !has.includes(tag) && tag.includes(words.trim())).slice(0, 30)
  return <div className="wl-tagging">
    <div className="wl-tag-box">{has.map(tag => <span key={tag} className="wl-tag">{tag}<button type="button" aria-label={'去掉 ' + tag} onClick={() => drop(tag)}><Icon name="close" size={12} /></button></span>)}
      <input value={words} autoFocus={autoFocus} maxLength={12} aria-label="添加标签" placeholder={has.length ? '' : '添加标签'} onChange={event => setWords(event.target.value)} onBlur={() => words.trim() && take(words)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') { event.preventDefault(); take(words) }
          else if (event.key === 'Backspace' && !words && has.length) drop(has.at(-1))
        }} /></div>
    {rest.length > 0 && <div className="wl-known" role="group" aria-label="已有的标签">{rest.map(tag => <button key={tag} type="button" className="wl-tag" onMouseDown={event => event.preventDefault()} onClick={() => take(tag)}><Icon name="plus" size={12} />{tag}</button>)}</div>}
  </div>
}
