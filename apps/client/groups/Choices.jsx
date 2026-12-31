/** Members and projects of a group, chosen in the same two parts when it is made and in its settings. */
import React, { useId, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Button, Input, ScrollArea } from '../../../packages/ui/index.jsx'
import { SettingGroup } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { jobLine } from '../partners/job.mjs'
import { Face, Small } from './parts.jsx'

const LEAST = 2
const matching = (options, query) => {
  const word = query.trim().toLocaleLowerCase()
  return options.filter(row => (row.name + ' ' + (row.note ?? '')).toLocaleLowerCase().includes(word))
}
const toggled = (value, id) => value.includes(id) ? value.filter(row => row !== id) : [...value, id]
const Check = ({ on }) => <span className="gc-check" data-on={on || undefined} aria-hidden="true">{on && <Icon name="check" size={12} />}</span>

/**
 * @param {object} props `rows` are `{ id, name, note, face }`; the row `at` is the one Enter takes. With `locked` nothing chosen can be left out.
 *   In a `menu` the focus stays in the field that names the row it stands on.
 */
function Options({ id, rows, value, at, toggle, label, none, locked, menu }) {
  return <div id={id} className="gc-options" role={menu ? 'menu' : 'group'} aria-label={label}>
    {rows.map((row, index) => {
      const on = value.includes(row.id)
      return <button type="button" key={row.id} id={id + '-' + index} role={menu ? 'menuitemcheckbox' : 'checkbox'} aria-checked={on} aria-label={row.name} tabIndex={menu ? -1 : undefined} disabled={locked && on} data-at={index === at || undefined}
        onPointerDown={event => event.preventDefault()} onClick={() => toggle(row.id)}>
        <Check on={on} />{row.face}<span className="gc-why"><span>{row.name}</span>{row.note && <small>{row.note}</small>}</span></button>
    })}
    {!rows.length && <p role="status">{none}</p>}
  </div>
}

/**
 * Everyone on the left, whoever is chosen on the right.
 * @param {object} props `partners` is everyone; with `keep` the group never falls under two members.
 */
export function Members({ partners, value, onChange, keep, autoFocus, mark, t }) {
  const list = useId()
  const [query, setQuery] = useState('')
  const people = partners.map(row => ({ id: row.id, name: row.name, note: jobLine(row), face: <Face id={row.id} /> }))
  const rows = matching(people, query), chosen = value.map(id => people.find(row => row.id === id)).filter(Boolean)
  const locked = keep && value.length <= LEAST
  const toggle = id => onChange(toggled(value, id))
  function take(event) {
    if (event.key !== 'Enter' || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing || !query.trim() || !rows.length) return
    event.preventDefault()
    if (locked && value.includes(rows[0].id)) return
    toggle(rows[0].id)
    setQuery('')
  }
  return <SettingGroup title={t.members} mark={mark} action={(value.length === 1 || locked) && <small>{locked ? t.atLeastTwo : t.oneMore}</small>}>
    {partners.length ? <div className="gc-columns">
      <div><label className="gc-find"><Icon name="search" size={14} /><Input autoFocus={autoFocus} value={query} placeholder={t.findPartner} aria-label={t.findPartner} aria-controls={list} onChange={event => setQuery(event.target.value)} onKeyDown={take} /></label>
        <ScrollArea className="gc-list"><Options {...{ rows, value, locked, toggle }} id={list} at={query.trim() ? 0 : -1} label={t.members} none={t.noMatch(query.trim())} /></ScrollArea></div>
      <div><p>{t.chosen(chosen.length)}</p>
        <ScrollArea className="gc-list"><ul className="gc-options">{chosen.map(row => <li key={row.id}>{row.face}<span className="gc-why"><span>{row.name}</span></span>
          {!locked && <Small icon="close" label={t.removeMember(row.name)} onClick={() => toggle(row.id)} />}</li>)}</ul></ScrollArea></div>
    </div> : <p className="setting-empty">{t.noPartners}</p>}
  </SettingGroup>
}

/** A field that holds the projects chosen and searches the rest. */
export function Projects({ projects, value, onChange, mark, t }) {
  const list = useId(), input = useRef(null)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(-1)
  const [open, setOpen] = useState(false)
  const options = projects.map(row => ({ id: row.id, name: row.name, face: <Icon name="folder" size={16} absoluteStrokeWidth={false} /> }))
  const rows = matching(options, query), chosen = value.map(id => options.find(row => row.id === id)).filter(Boolean)
  const toggle = id => onChange(toggled(value, id))
  function keys(event) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && rows.length) {
      const next = at < 0 ? step > 0 ? 0 : rows.length - 1 : (at + step + rows.length) % rows.length
      setOpen(true)
      setAt(next)
      requestAnimationFrame(() => document.getElementById(list + '-' + next)?.scrollIntoView({ block: 'nearest' }))
    } else if (event.key === 'Enter' && open && rows[at]) {
      toggle(rows[at].id)
      setQuery('')
      if (query) setAt(-1)
    } else if (event.key === 'Backspace' && !query && chosen.length) onChange(value.slice(0, -1))
    else if (event.key === 'Escape' && open) {
      setOpen(false)
      event.stopPropagation()
    } else return
    event.preventDefault()
  }
  const field = <div className="gc-field" onPointerDown={event => {
    if (event.target === input.current || event.target.closest('button')) return
    event.preventDefault()
    input.current.focus()
    setOpen(true)
  }}>
    {chosen.map(row => <span key={row.id} className="link-chip">{row.face}<span>{row.name}</span>
      <Button size="icon" variant="ghost" aria-label={t.remove + ' ' + row.name} onClick={() => toggle(row.id)}><Icon name="close" size={12} /></Button></span>)}
    <input ref={input} aria-label={t.projects} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? list : undefined} aria-activedescendant={open && at >= 0 ? list + '-' + at : undefined} autoComplete="off" spellCheck={false}
      value={query} placeholder={chosen.length ? '' : t.findProject} onClick={() => setOpen(true)} onBlur={() => { setOpen(false); setQuery('') }} onKeyDown={keys}
      onChange={event => { setQuery(event.target.value); setAt(event.target.value.trim() ? 0 : -1); setOpen(true) }} />
  </div>
  return <SettingGroup title={t.projects} mark={mark} help={t.projectsHelp}>
    <Popover.Root open={open}><Popover.Anchor asChild>{field}</Popover.Anchor><Popover.Portal>
      {/* The dialog keeps the wheel to itself, so the list takes its own before the document hears of it. */}
      <Popover.Content className="vora-pop vora-menu gc-choices" align="start" sideOffset={6} collisionPadding={12} onWheel={event => event.stopPropagation()}
        onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}>
        <Options menu {...{ rows, value, at, toggle }} id={list} label={t.projects} none={query.trim() ? t.noMatch(query.trim()) : t.noProjects} /></Popover.Content></Popover.Portal></Popover.Root>
  </SettingGroup>
}
