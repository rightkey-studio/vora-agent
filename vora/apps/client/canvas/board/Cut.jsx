/** Cropping a picture and cutting it into a grid, on the board: the frame or the grid over the picture, and the bar under it. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { NodeToolbar, Position, useReactFlow, useStore } from '@xyflow/react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Keys } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { useBoard, usePart } from './context.jsx'
import { cuttable } from './cut.mjs'
import { Notice } from './generate/Notice.jsx'
import { RatioIcon } from './generate/Params.jsx'
import { Popup } from './generate/Popup.jsx'
import { keysOf } from './keys.mjs'
import { CROP_RATIOS, dragBox, PICKER_SIZE, SPLIT_PRESETS } from './model/cut.mjs'

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const NUDGE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
// Clear of the band, the tools at the foot and the bar under the picture.
const PADDING = { top: '96px', right: '72px', bottom: '136px', left: '96px' }
const PADDING_NOTICE = '288px'
const CLOSEST = 4
const AFTER = .2
// The parts have to be measured before the view can go to them.
const SETTLE = 80
const share = value => value * 100 + '%'
const samePlace = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.zoom - b.zoom) < .001
/** What is drawn on the picture but held in the hand keeps its size on screen at any zoom. */
const useScreenSize = () => { const scale = useStore(state => 1 / state.transform[2]); return { '--cut-px': scale + 'px', '--cut-scale': scale } }

/** Over the picture of a selected node while that node is being cut. */
export function CutLayer({ id }) {
  const { cut } = useBoard()
  const op = usePart(cut, ({ mode }) => mode?.id === id ? mode.op : null)
  return op === 'crop' ? <CropFrame /> : op === 'split' ? <SplitGrid /> : null
}

function CropFrame() {
  const { cut, say } = useBoard()
  const { box, picture, ratio } = usePart(cut, state => state)
  const [held, setHeld] = useState(null)
  const layer = useRef(null)
  const press = handle => event => {
    if (event.button) return
    event.preventDefault()
    event.stopPropagation()
    // The box keeps the keys, so that the arrows go on from where the hand let go.
    layer.current.querySelector('.board-crop-box').focus({ focusVisible: false })
    event.currentTarget.setPointerCapture(event.pointerId)
    setHeld({ handle, box, x: event.clientX, y: event.clientY, scale: picture.width / layer.current.getBoundingClientRect().width })
  }
  const hold = handle => ({ onPointerDown: press(handle), onLostPointerCapture: () => setHeld(null),
    onPointerMove: event => { if (held?.handle === handle) cut.setBox(dragBox(held.box, handle, (event.clientX - held.x) * held.scale, (event.clientY - held.y) * held.scale, ratio, picture)) } })
  const top = box.y / picture.height
  const left = box.x / picture.width
  const width = box.width / picture.width
  const height = box.height / picture.height
  return <div ref={layer} className="board-crop nodrag nopan" data-held={held ? '' : undefined} style={useScreenSize()} onDoubleClick={event => event.stopPropagation()}>
    <i style={{ inset: `0 0 ${share(1 - top)}` }} /><i style={{ inset: `${share(top + height)} 0 0` }} />
    <i style={{ inset: `${share(top)} ${share(1 - left)} ${share(1 - top - height)} 0` }} /><i style={{ inset: `${share(top)} 0 ${share(1 - top - height)} ${share(left + width)}` }} />
    <div className="board-crop-box" role="group" tabIndex={0} aria-label={say('cropFrame')} style={{ top: share(top), left: share(left), width: share(width), height: share(height) }} {...hold('move')}
      onKeyDown={event => {
        const by = NUDGE[event.key]
        if (!by) return
        event.preventDefault()
        event.stopPropagation()
        const step = Math.max(1, Math.round(picture.width / 100))
        cut.setBox(dragBox(box, 'move', by[0] * step, by[1] * step, ratio, picture))
      }}>
      <b aria-hidden="true" />{HANDLES.map(handle => <span key={handle} data-at={handle} {...hold(handle)} />)}
    </div>
  </div>
}

function SplitGrid() {
  const { cut, say } = useBoard()
  const { grid: chosen, peek, picked } = usePart(cut, state => state)
  const grid = peek ?? chosen
  return <div className="board-split nodrag nopan" style={{ ...useScreenSize(), gridTemplate: `repeat(${grid.rows},1fr) / repeat(${grid.cols},1fr)` }} onDoubleClick={event => event.stopPropagation()}>
    {Array.from({ length: grid.rows * grid.cols }, (_, index) => peek ? <span key={index} />
      : <button key={index} type="button" className="board-cell" aria-pressed={picked.has(index)} aria-label={say('cell', { n: index + 1 })} onClick={() => cut.toggle(index)}><i aria-hidden="true">{picked.has(index) && <Icon name="check" size={12} emphasis />}</i></button>)}
  </div>
}

/** The named grids, and any other drawn on a small one. What is pointed at shows on the picture. */
function Grids({ value, close }) {
  const { cut, say } = useBoard()
  const [over, setOver] = useState(null)
  const peek = grid => { setOver(grid); cut.peek(grid) }
  useEffect(() => () => cut.peek(null), [cut])
  const choose = grid => { close(); cut.setGrid(grid) }
  const same = grid => grid.rows === value.rows && grid.cols === value.cols
  return <div onPointerLeave={() => peek(null)}>
    <div role="radiogroup" aria-label={say('splitBy')}>{SPLIT_PRESETS.map(({ id, rows, cols }) => <button key={id} type="button" role="radio" className="board-row" data-menu-row="" aria-checked={same({ rows, cols })} onPointerEnter={() => peek({ rows, cols })} onFocus={() => peek({ rows, cols })}
      onClick={() => choose({ rows, cols })}><span>{say('preset.' + id)}</span><small>{say('gridShort', { rows, cols })}</small><span className="board-cut-mark">{same({ rows, cols }) && <Icon name="check" size={14} />}</span></button>)}</div>
    <div className="board-picker" role="group" aria-label={say('customGrid')}><p><span>{say('customGrid')}</span><span>{over ? say('gridLong', over) : say('customGridHint')}</span></p>
      <div style={{ gridTemplateColumns: `repeat(${PICKER_SIZE},20px)` }}>{Array.from({ length: PICKER_SIZE ** 2 }, (_, index) => {
        const grid = { rows: Math.floor(index / PICKER_SIZE) + 1, cols: index % PICKER_SIZE + 1 }
        return <button key={index} type="button" aria-label={say('gridLong', grid)} disabled={grid.rows * grid.cols < 2} data-on={over && grid.rows <= over.rows && grid.cols <= over.cols ? '' : undefined} onPointerEnter={() => peek(grid)} onFocus={() => peek(grid)} onClick={() => choose(grid)} />
      })}</div></div>
  </div>
}

/** The bar under a picture being cut. */
export function CutBar({ onDone }) {
  const { cut, say } = useBoard()
  const { mode, box, ratio, picture, grid, picked, busy, issue } = usePart(cut, state => state)
  if (!mode) return null
  const crop = mode.op === 'crop'
  const shape = value => value === 'original' ? picture.width + ':' + picture.height : value
  const ratioName = value => say('ratio.' + value) ?? value
  return <NodeToolbar nodeId={mode.id} isVisible position={Position.Bottom} offset={12}>
    <div className="board-cut-dock nodrag nopan">
      <div className="board-actions board-cut-bar" role="toolbar" aria-label={say(mode.op)}>
        {crop ? <Popup label={say('cropRatio')} value={ratioName(ratio)} rows sheet="board-crop-ratios" face={<><RatioIcon value={shape(ratio)} /><span>{ratioName(ratio)}</span><Icon name="chevronDown" size={14} /></>}>
          {close => <div role="radiogroup" aria-label={say('cropRatio')}>{CROP_RATIOS.map(value => <button key={value} type="button" role="radio" className="board-row" data-menu-row="" aria-checked={value === ratio} onClick={() => { close(); cut.setRatio(value) }}>
            <RatioIcon value={shape(value)} /><span>{ratioName(value)}</span>{value === ratio && <Icon name="check" size={14} />}</button>)}</div>}</Popup>
          : <Popup label={say('splitBy')} value={say('gridLong', grid)} rows sheet="board-grids" face={<><Icon name="split" size={14} /><span>{say('gridShort', grid)}</span><Icon name="chevronDown" size={14} /></>}>{close => <Grids value={grid} close={close} />}</Popup>}
        <span>{crop ? box.width + '×' + box.height : say('cellsKept', { count: picked.size })}</span>
        <Button variant="ghost" onClick={cut.stop}>{say('cancel')}<Keys keys={['Esc']} /></Button>
        <Button variant="primary" busy={busy} disabled={!crop && !picked.size} onClick={onDone}>{say(crop ? 'doCrop' : 'doSplit')}<Keys keys={keysOf('confirm')} /></Button>
      </div>
      {issue && <Notice words={say('cut.' + issue)} />}
    </div>
  </NodeToolbar>
}

/**
 * Goes with a cut from its start to its end: the view closes in on the picture and comes back when it is given up.
 * @param {string[]} chosen The selected nodes: a cut lasts as long as its picture is the one.
 * @returns {{ mode: object | null, done: () => Promise<void> }}
 */
export function useCutting(chosen) {
  const { document, cut, view } = useBoard()
  const flow = useReactFlow()
  const mode = usePart(cut, state => state.mode)
  const issue = usePart(cut, state => state.issue)
  const trip = useRef(null)
  const motion = () => ({ duration: still() ? 0 : 300 })
  const close = useCallback(async (id, bottom) => {
    const mine = trip.current
    await flow.fitView({ nodes: [{ id }], padding: { ...PADDING, bottom }, maxZoom: CLOSEST, ...motion() })
    if (trip.current === mine && mine) mine.after = flow.getViewport()
  }, [flow])
  useEffect(() => {
    if (!mode) return
    view.set({ records: null, menu: null, tool: 'select' })
    const mine = trip.current = { before: flow.getViewport(), after: null, stays: false }
    void close(mode.id, PADDING.bottom)
    return () => {
      trip.current = null
      // Someone who has looked elsewhere meanwhile stays there.
      if (!mine.stays && (!mine.after || samePlace(mine.after, flow.getViewport()))) void flow.setViewport(mine.before, motion())
    }
  }, [mode, flow, view, close])
  // The bar grows by what it says.
  useEffect(() => { if (issue && trip.current?.after && samePlace(trip.current.after, flow.getViewport())) void close(cut.get().mode.id, PADDING_NOTICE) }, [issue, cut, flow, close])
  const alone = mode && chosen.length === 1 && chosen[0] === mode.id
  // Another result may become the node's picture while the frame is on it.
  const shown = usePart(document, state => mode ? cuttable(state.nodes.find(node => node.id === mode.id))?.asset.id : undefined)
  useEffect(() => {
    if (!mode || (alone && shown === cut.get().picture.id)) return
    if (chosen.length && trip.current) trip.current.stays = true
    cut.stop()
  }, [mode, alone, shown])
  const done = useCallback(async () => {
    const { mode: now } = cut.get()
    const mine = trip.current
    const made = await cut.finish()
    if (!made) return
    if (mine) mine.stays = true
    const zoom = mine?.before.zoom ?? 1
    setTimeout(() => void flow.fitView({ nodes: [{ id: now.id }, { id: made }], padding: AFTER, maxZoom: zoom, ...motion() }), SETTLE)
  }, [cut, flow])
  return { mode, done }
}
