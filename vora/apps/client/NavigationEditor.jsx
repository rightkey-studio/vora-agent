/** Editor of the navigation rows: pages are dragged between the sidebar and 「更多」 (DESIGN.md §7.1). */
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, closestCenter, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button } from '../../packages/ui/index.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { Beta } from './beta.jsx'
import { DIVIDER, EMPTY_MORE, EMPTY_TOP, neighbour, place, readOrder, writeOrder } from './navigation-order.mjs'

// --vora-motion-highlight, for the library's own animations.
const MOTION = { duration: 180, easing: 'cubic-bezier(.16, 1, .3, 1)' }
const STEPS = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }
const vertical = ({ transform }) => ({ ...transform, x: 0 })
const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches

const Face = ({ page, t }) => <>
  <Icon name={page.icon} size={16} absoluteStrokeWidth={false} /><span>{t[page.id]}</span><Beta of={page.id} /><Icon name="grip" size={16} />
</>

function useRow(id, t, options) {
  const { setNodeRef, transform, transition, ...row } = useSortable({
    id, animateLayoutChanges: () => true, transition: still() ? null : MOTION,
    attributes: { roleDescription: t.navDraggable }, ...options,
  })
  return { ...row, props: { ref: setNodeRef, style: { transform: CSS.Translate.toString(transform), transition } } }
}

function Row({ page, t }) {
  const { props, attributes, listeners, isDragging } = useRow(page.id, t)
  return <div {...props} {...attributes} {...listeners} className="nav-editor-row" data-id={page.id} data-lifted={isDragging || undefined}>
    <Face page={page} t={t} />
  </div>
}

function Divider({ t }) {
  const { props } = useRow(DIVIDER, t, { disabled: { draggable: true } })
  return <div {...props} className="nav-editor-label" data-divider="">{t.more}</div>
}

function Empty({ id, t }) {
  const { setNodeRef } = useDroppable({ id })
  return <div ref={setNodeRef} className="nav-editor-empty">{t.navEmpty}</div>
}

/** @param {object} props Pages of the navigation, saved preferences and callbacks. */
export function NavigationEditor({ t, pages, prefs, close, save }) {
  const [items, setItems] = useState(() => readOrder(pages))
  const [active, setActive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const latest = useRef(items)
  const before = useRef(items)
  latest.current = items
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter(event, { active: id, currentCoordinates, context }) {
      const step = STEPS[event.code]
      if (!step) return
      event.preventDefault()
      const rect = context.droppableRects.get(neighbour(latest.current, id, step))
      return rect && { ...currentCoordinates, y: rect.top }
    } }),
  )
  useEffect(() => {
    if (!active) return
    // Esc puts a lifted page back; the shell closes the editor only on an Esc nobody handled.
    const hold = event => { if (event.key === 'Escape') event.preventDefault() }
    document.addEventListener('keydown', hold, true)
    return () => document.removeEventListener('keydown', hold, true)
  }, [active])
  const byId = Object.fromEntries(pages.map(page => [page.id, page]))
  const cut = items.indexOf(DIVIDER)
  const rows = list => list.map(id => <Row key={id} page={byId[id]} t={t} />)
  async function commit(next) {
    setBusy(true)
    if (await save({ ...prefs, apps: writeOrder(prefs.apps, pages, next) })) close()
    else { setError(true); setBusy(false) }
  }
  const spot = id => {
    const index = latest.current.indexOf(id), divider = latest.current.indexOf(DIVIDER), top = index < divider
    return t.navSpot(t[id], top ? t.top : t.more, top ? index + 1 : index - divider)
  }
  return <section className="nav-editor">
    <header><strong>{t.navigation}</strong><Button size="sm" disabled={busy} onClick={() => commit(items)}>{t.done}</Button></header>
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[vertical]} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ screenReaderInstructions: { draggable: t.navHelp }, announcements: {
        onDragStart: ({ active }) => spot(active.id), onDragOver: ({ active }) => spot(active.id),
        onDragEnd: ({ active }) => spot(active.id), onDragCancel: ({ active }) => spot(active.id),
      } }}
      onDragStart={({ active }) => { before.current = items; setActive(active.id) }}
      onDragOver={({ active, over }) => { if (over) setItems(current => place(current, active.id, over.id)) }}
      onDragEnd={() => setActive(null)}
      onDragCancel={() => { setItems(before.current); setActive(null) }}>
      <SortableContext items={items} strategy={() => null}>
        <div className="nav-editor-list">
          <div className="nav-editor-label">{t.top}</div>
          {cut ? rows(items.slice(0, cut)) : <Empty id={EMPTY_TOP} t={t} />}
          <Divider t={t} />
          {cut < items.length - 1 ? rows(items.slice(cut + 1)) : <Empty id={EMPTY_MORE} t={t} />}
        </div>
      </SortableContext>
      {createPortal(<DragOverlay dropAnimation={still() ? null : { ...MOTION, sideEffects: null }}>
        {active && <div className="nav-editor-row" data-overlay=""><Face page={byId[active]} t={t} /></div>}
      </DragOverlay>, document.body)}
    </DndContext>
    {error && <span role="alert">{t.saveFailed}</span>}
    <Button variant="ghost" size="sm" disabled={busy} onClick={() => commit(null)}>{t.reset}</Button>
  </section>
}
