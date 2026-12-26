/** The partners to start from: a list by kind of work, and beside it who the chosen one is. */
import React, { useRef, useState } from 'react'
import { Button, Dialog, Input, Keys, Segmented } from '../../../packages/ui/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { shortcutLabel } from '../general/preferences.mjs'
import { Ambience } from './parts.jsx'
import { GROUPS, TEMPLATES, findTemplates } from './templates.mjs'

export const submitKeys = shortcutLabel('Enter').split(/ (?:\+ )?/u).map(key => key === 'Enter' ? '↵' : key)
const KINDS = [{ value: '', label: '全部' }, ...GROUPS.map(row => ({ value: row.id, label: row.name }))]
const STEPS = { ArrowDown: 1, ArrowRight: 1, s: 1, d: 1, ArrowUp: -1, ArrowLeft: -1, w: -1, a: -1 }

const Face = ({ template }) => <PartnerAvatar partner={{ kind: 'custom', avatar: 'gallery:' + template.id }} />

/** @param {{ onClose: () => void, onUse: (template: object) => void }} props */
export function Templates({ onClose, onUse }) {
  const [group, setGroup] = useState('')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(TEMPLATES[0].id)
  const list = useRef(null)
  const found = findTemplates(group, query)
  const shown = found.flatMap(row => row.templates)
  // The chosen one while it is listed, else the first that is.
  const current = shown.find(item => item.id === picked) ?? shown[0]

  function move(event) {
    const step = STEPS[event.key]
    if (!step || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    const next = shown[(shown.indexOf(current) + step + shown.length) % shown.length]
    setPicked(next.id)
    list.current.querySelector(`[data-template="${next.id}"]`).focus()
  }

  return <Dialog open className="partner-templates" title="伙伴模板" onOpenChange={open => { if (!open) onClose() }}>
    <div className="partner-templates-panes" onKeyDown={event => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing && current) { event.preventDefault(); onUse(current) }
    }}>
      <div className="partner-templates-side">
        <div className="partner-templates-bar">
          <Input type="search" aria-label="搜索模板" placeholder="搜索模板" autoFocus value={query} onChange={event => setQuery(event.target.value)} />
          <Segmented label="类别" value={group} onValueChange={setGroup} options={KINDS} />
        </div>
        <div ref={list} className="partner-templates-list" role="radiogroup" aria-label="模板" onKeyDown={move}>
          {found.map(row => <section key={row.id} aria-label={row.name}>
            {!group && <h3>{row.name}</h3>}
            {row.templates.map(item => <button key={item.id} type="button" role="radio" data-template={item.id} aria-checked={item === current} tabIndex={item === current ? 0 : -1} onClick={() => setPicked(item.id)}>
              <Face template={item} /><span><b>{item.name}</b><small>{item.jobTitle}</small></span></button>)}
          </section>)}
          {!current && <p className="setting-empty">没有匹配的模板</p>}
        </div>
      </div>
      <aside aria-label={current?.name}>{current && <>
        <Ambience><Face key={current.id} template={current} /></Ambience>
        <div key={current.id} className="partner-template">
          <header><Face template={current} /><div><h3>{current.name}</h3><p>{current.jobTitle}</p></div></header>
          <p className="partner-template-line">{current.line}</p>
          <blockquote>{current.greeting}</blockquote>
          <section><h4>擅长</h4><ul>{current.strengths.map(text => <li key={text}>{text}</li>)}</ul></section>
          <section><h4>适合</h4><ul>{current.tasks.map(text => <li key={text}>{text}</li>)}</ul></section>
          <section><h4>性格</h4><p>{current.personality}</p></section>
          <section><h4>说话习惯</h4><p>{current.tone}</p></section>
        </div>
        <footer><Button variant="primary" className="partner-submit" onClick={() => onUse(current)}>使用模板<Keys keys={submitKeys} /></Button></footer>
      </>}</aside>
    </div>
  </Dialog>
}
