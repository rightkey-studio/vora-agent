/** The original over the result of a tool, parted by a line that is dragged. */
import React, { useEffect, useRef, useState } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button } from '../../../../../packages/ui/index.jsx'
import { Picture } from '../../Picture.jsx'
import { useBoard, usePart, useSame } from '../context.jsx'
import { fileOf } from '../media.jsx'
import { toolResult } from '../model/tasks.mjs'
import { toolOriginal, toolSource } from '../model/tools.mjs'

const STEP = 5

/** Only the line takes the pointer, so a node under it is still moved and selected by its picture. */
export function Seam({ asset }) {
  const { say } = useBoard()
  const box = useRef(null)
  const [at, setAt] = useState(50)
  const [held, setHeld] = useState(false)
  const move = event => {
    const { left, width } = box.current.getBoundingClientRect()
    setAt(Math.round(Math.min(1, Math.max(0, (event.clientX - left) / width)) * 1000) / 10)
  }
  return <div ref={box} className="board-seam" data-held={held || undefined} style={{ '--seam': at + '%' }}>
    <div className="board-seam-before"><Picture asset={fileOf(asset)} size={2048} fallback={<span />} /><span>{say('original')}</span></div>
    <span className="board-seam-line nodrag nopan" role="slider" tabIndex={0} aria-label={say('compareSeam')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at)}
      onPointerDown={event => { if (event.button) return; event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); setHeld(true); move(event) }}
      onPointerMove={event => { if (held) move(event) }} onLostPointerCapture={() => setHeld(false)} onDoubleClick={event => event.stopPropagation()}
      onKeyDown={event => {
        const step = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key]
        if (!step) return
        event.preventDefault()
        event.stopPropagation()
        setAt(old => Math.min(100, Math.max(0, old + step)))
      }}><span aria-hidden="true"><Icon name="chevronLeft" size={12} emphasis /><Icon name="chevronRight" size={12} emphasis /></span></span>
  </div>
}

/** The picture a tool's result on the board was made from; null when it can no longer be named. */
export const useOriginal = (id, wanted = true) => {
  const { document } = useBoard()
  return useSame(document, ({ nodes, edges }) => {
    const result = wanted && toolResult(nodes.find(node => node.id === id)?.data.tasks)
    return result ? toolOriginal(result.task, toolSource(id, nodes, edges)) : null
  })
}

/** Both pictures as large as the window lets them be. */
export function Compare() {
  const { view } = useBoard()
  const id = usePart(view, state => state.compare)
  return id && <Compared key={id} id={id} />
}
function Compared({ id }) {
  const { document, view, say } = useBoard()
  const result = useSame(document, ({ nodes }) => { const made = toolResult(nodes.find(node => node.id === id)?.data.tasks); return made && { asset: made.asset, width: made.width, height: made.height } })
  const original = useOriginal(id)
  const close = () => view.set({ compare: null })
  const gone = !result || !original
  useEffect(() => { if (gone) view.set({ compare: null }) }, [gone, view])
  if (gone) return null
  return <Modal.Root open onOpenChange={open => { if (!open) close() }}><Modal.Portal><Modal.Overlay className="vora-scrim" />
    <Modal.Content className="board-compare" aria-describedby={undefined} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <Modal.Title hidden>{say('compare')}</Modal.Title>
      <div style={{ '--ratio': result.width / result.height || 1 }}><Picture asset={fileOf(result.asset)} size={4096} /><Seam asset={original} /></div>
      <Button size="icon" variant="ghost" aria-label={say('close')} onClick={close}><Icon name="close" size={20} /></Button>
    </Modal.Content></Modal.Portal></Modal.Root>
}
