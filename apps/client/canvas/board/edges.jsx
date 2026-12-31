/** Links between nodes, and the line that follows the pointer while one is made. */
import React, { memo, useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BaseEdge, EdgeLabelRenderer, getBezierPath, Position, useReactFlow, useStore, ViewportPortal } from '@xyflow/react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Tooltip } from '../../../../packages/ui/index.jsx'
import { usePart, useBoard } from './context.jsx'
import { nodeBoundary } from './model/graph.mjs'

const PORT_OUTSIDE = 26
// How far a port's hit area reaches beyond its node (board.css). A link ends at the node, not at the port, and is
// worked out from the port: asking for both nodes would wake every link of the board at every step of a drag.
const PORT_REACH = 66
const DRAG = 4
// Out of the right side of one node, into the left side of the next.
const curve = (from, to) => getBezierPath({ sourceX: from.x, sourceY: from.y, sourcePosition: Position.Right, targetX: to.x, targetY: to.y, targetPosition: Position.Left })

export const BoardEdge = memo(function BoardEdge({ id, sourceX, sourceY, targetX, targetY, selected, data }) {
  const { document, say } = useBoard()
  const [path, x, y] = curve({ x: sourceX - PORT_REACH, y: sourceY }, { x: targetX + PORT_REACH, y: targetY })
  return <>
    <BaseEdge id={id} path={path} interactionWidth={24} />
    {data?.linked && <g className="board-glow" aria-hidden="true"><path className="board-glow-halo" d={path} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(layer => <path key={layer} className="board-glow-run" d={path} pathLength={100} />)}</g>}
    {selected && <EdgeLabelRenderer>
      <Tooltip label={say('cut')}><button type="button" className="board-cut nodrag nopan" style={{ transform: `translate(-50%,-50%) translate(${x}px,${y}px)` }} aria-label={say('cut')} onClick={() => document.remove([], [id])}>
        <Icon name="scissors" size={14} /></button></Tooltip>
    </EdgeLabelRenderer>}
  </>
})

const Line = ({ path, from, to, id, refused }) => <g className="board-line" data-refused={refused || undefined}>
  <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1={from.x} y1={from.y} x2={to.x} y2={to.y}>
    <stop offset="0" stopColor="var(--vora-ink)" stopOpacity=".35" /><stop offset="1" stopColor="var(--vora-ink)" /></linearGradient></defs>
  <path className="board-line-halo" d={path} style={{ stroke: refused ? undefined : `url(#${id})` }} /><path d={path} style={{ stroke: refused ? undefined : `url(#${id})` }} />
</g>

/** Follows the pointer to the end, over a node too: the node answers, the line never jumps to its side early. */
export function DraggedLine({ fromNode, fromPosition, toX, toY }) {
  const { view } = useBoard()
  const target = usePart(view, state => state.target)
  const layer = useStore(state => state.domNode?.querySelector('.react-flow__renderer'))
  const [x, y, zoom] = useStore(state => state.transform)
  if (!layer) return null
  const start = nodeBoundary(fromNode, fromPosition)
  const end = { x: toX, y: toY }
  const [path] = fromPosition === Position.Left ? curve(end, start) : curve(start, end)
  return createPortal(<svg className="board-over" aria-hidden="true"><g transform={`translate(${x} ${y}) scale(${zoom})`}>
    <Line path={path} from={start} to={end} id="board-line-fade" refused={target && !target.valid} /></g></svg>, layer)
}

/**
 * From a picture to what was cut out of it. Nothing flows along these lines, so they are no links: they cannot be chosen or cut.
 * A grid has one, to its group; a cell taken out of the group has its own.
 */
export function SourceLines() {
  const { nameOf, say } = useBoard()
  const lines = useStore(({ nodeLookup }) => {
    const found = []
    for (const node of nodeLookup.values()) {
      const origin = node.data?.origin
      const from = origin?.node && nodeLookup.get(origin.node)
      if (!from || (node.parentId && nodeLookup.get(node.parentId)?.data?.origin?.node === origin.node)) continue
      found.push([node.id, curve(nodeBoundary(from, 'right'), nodeBoundary(node, 'left'))[0], origin.op, nameOf(from)])
    }
    return found
  }, sameLines)
  if (!lines.length) return null
  return <ViewportPortal><svg className="board-lines board-sources">{lines.map(([id, path, op, name]) => {
    const label = say(op === 'split' ? 'fromSplit' : 'fromCrop', { name })
    return <g key={id}><path d={path} /><Tooltip label={label}><path className="board-source-hit" d={path} role="img" aria-label={label} /></Tooltip></g>
  })}</svg></ViewportPortal>
}
const sameLines = (a, b) => a.length === b.length && a.every((line, index) => line.every((part, at) => part === b[index][at]))

/**
 * The one handle several selected nodes share. Dragged, it links all of them into one node; pressed, it adds a node they all feed.
 * @param {{ ids: string[], bounds: { right: number, top: number, bottom: number }, onHover: (event: PointerEvent | null) => void, onDrop: (event: PointerEvent) => void, onMenu: (at: DOMRect) => void }} props
 */
export function SelectionLink({ ids, bounds, onHover, onDrop, onMenu }) {
  const { say, view } = useBoard()
  const { getInternalNode, screenToFlowPosition } = useReactFlow()
  const target = usePart(view, state => state.target)
  const [point, setPoint] = useState(null)
  const press = useRef(null)
  const frame = useRef(null)
  // While this handle is up the nodes' own ports are hidden. The mark is an attribute because `:has()` restyled every port at each step of a drag.
  const mark = useCallback(button => {
    if (button) frame.current = button.closest('.board-frame')
    frame.current?.toggleAttribute('data-sharing', Boolean(button))
  }, [])
  const at = { x: bounds.right + PORT_OUTSIDE, y: (bounds.top + bounds.bottom) / 2 }
  const over = target && getInternalNode(target.id)
  const move = event => {
    if (!press.current || (!press.current.moved && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) < DRAG)) return
    press.current.moved = true
    setPoint(screenToFlowPosition({ x: event.clientX, y: event.clientY }))
    onHover(event)
  }
  const end = event => {
    const held = press.current
    press.current = null
    setPoint(null)
    if (held?.moved) onDrop(event)
    else if (held) onMenu(event.currentTarget.getBoundingClientRect())
  }
  return <ViewportPortal>
    {point && <svg className="board-lines" aria-hidden="true">{ids.map(id => getInternalNode(id)).filter(Boolean).map((node, index) => {
      const from = nodeBoundary(node, 'right')
      return <Line key={node.id} path={curve(from, point)[0]} from={from} to={point} id={'board-lines-' + index} refused={target && !target.valid} />
    })}</svg>}
    {point && over && target.count > 0 && <div className="board-line-count" role="status" style={{ transform: `translate(${over.internals.positionAbsolute.x + (over.measured?.width ?? 0) / 2}px,${over.internals.positionAbsolute.y}px)` }}>{say('linkHere', { count: target.count })}</div>}
    <button ref={mark} type="button" className="board-shared nodrag nopan" data-dragging={point ? '' : undefined} style={{ transform: `translate(${at.x}px,${at.y}px)` }} aria-label={say('linkSelection', { count: ids.length })}
      onPointerDown={event => { if (event.button) return; event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); press.current = { x: event.clientX, y: event.clientY, moved: false } }}
      onPointerMove={move} onPointerUp={end} onLostPointerCapture={() => { if (press.current) { press.current = null; setPoint(null); onHover(null) } }}
      onClick={event => { if (event.detail === 0) onMenu(event.currentTarget.getBoundingClientRect()) }}><span className="board-port-face"><Icon name="plus" size={14} /></span></button>
  </ViewportPortal>
}
