/** Every cloud project as a wall of covers. */
import React, { useState } from 'react'
import { Button, ContextMenu, Input, Menu, ScrollArea, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { timeAgo } from '../time.mjs'
import { Picture } from './Picture.jsx'

const COVERS = 3

function Card({ project, actions, labels }) {
  const { t } = actions
  const menu = actions.projectMenu(project)
  const cover = project.cover.slice(0, COVERS)
  return <li className="canvas-card-item">
    <ContextMenu items={menu}>
      <button type="button" className="canvas-card" onClick={() => project.canvasIds.length ? actions.open(project.id, project.canvasIds[0]) : actions.createCanvas(project)}>
        <span className="canvas-cover" data-count={cover.length}>
          {cover.map((asset, index) => <Picture key={asset.file + index} asset={asset} size={index ? 256 : 512} fallback={<i />} />)}
          {!cover.length && t.blank}</span>
        <b>{project.name}</b><small>{t.count(project.canvasIds.length)}<time>{timeAgo(labels, project.updatedAt)}</time></small>
      </button>
    </ContextMenu>
    <Menu align="end" items={menu} trigger={<Button size="icon" className="canvas-card-more" aria-label={t.projectMenu}><Icon name="more" size={16} /></Button>} />
  </li>
}

/**
 * @param {object} props
 * @param {import('./store.mjs').State} props.state
 * @param {object} props.actions Project operations and copy.
 * @param {object} props.labels Shell labels for times.
 */
export function AllProjects({ state, actions, labels }) {
  const { t } = actions
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('updated')
  const wanted = query.trim().toLowerCase()
  const shown = state.projects.filter(item => item.name.toLowerCase().includes(wanted))
  if (sort === 'name') shown.sort((a, b) => a.name.localeCompare(b.name, document.documentElement.lang))
  return <>
    <header className="content-band"><h1>{t.all}</h1><div className="canvas-band-end">
      <Input type="search" value={query} aria-label={t.search} placeholder={t.search} onChange={event => setQuery(event.target.value)} />
      <Select aria-label={t.sort} value={sort} onValueChange={setSort} options={[{ value: 'updated', label: t.updated }, { value: 'name', label: t.byName }]} />
    </div></header>
    <ScrollArea className="share-stage canvas-wall"><ul className="canvas-grid">
      {!wanted && <li><button type="button" className="canvas-add" aria-busy={actions.busy === 'project' || undefined} onClick={actions.createProject}><Icon name="plus" size={20} />{t.addProject}</button></li>}
      {state.phase === 'loading' ? Array.from({ length: 7 }, (_, index) => <li key={index} className="canvas-card-waiting" aria-hidden="true" />)
        : shown.map(project => <Card key={project.id} {...{ project, actions, labels }} />)}
      {wanted && !shown.length && <li className="canvas-none">{t.noMatch(query.trim())}</li>}
    </ul></ScrollArea>
  </>
}
