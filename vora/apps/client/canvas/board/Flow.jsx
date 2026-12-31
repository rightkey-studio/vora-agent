/** The board itself: nodes and links on an endless ground, and everything done to them with a pointer or a key. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { applyEdgeChanges, applyNodeChanges, Background, NodeToolbar, Position, ReactFlow, SelectionMode, useReactFlow, useStoreApi, ViewportPortal } from '@xyflow/react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Menu, Tooltip } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { MATERIAL, carry, probeOf } from '../carry.mjs'
import { NODE_WIDTH } from './actions.mjs'
import { Batch } from './Batch.jsx'
import { useBoard, usePart } from './context.jsx'
import { cuttable } from './cut.mjs'
import { CutBar, useCutting } from './Cut.jsx'
import { BoardEdge, DraggedLine, SelectionLink, SourceLines } from './edges.jsx'
import { DropSpot } from './Files.jsx'
import { commandOf, keysOf } from './keys.mjs'
import { alignSnap, boundsOf } from './model/align.mjs'
import { SPLIT_PRESETS } from './model/cut.mjs'
import { shownFile, withFiles } from './model/files.mjs'
import { estimatedHeight } from './model/graph.mjs'
import { absolute, groupable, isGroup, makeRoom, parentsFirst } from './model/groups.mjs'
import { EXITING, present } from './model/marks.mjs'
import { isToolType } from './model/nodes.mjs'
import { sizedNodes, unsizedChanges } from './model/scale.mjs'
import { createNodeContent, isUploading, readView, writeView } from './model/state.mjs'
import { edgeLive, isVideoGen, videoModes } from './model/video.mjs'
import { MAX_ZOOM, MIN_ZOOM, viewWriter, wheelDevice, wheelFrames } from './model/wheel.mjs'
import { areaOf, covers, nearEdges } from './near.mjs'
import { nodeTypes, UNKNOWN } from './nodes.jsx'
import { Panel } from './generate/Panel.jsx'
import { Records } from './generate/Records.jsx'
import { ToolPanel } from './generate/ToolPanel.jsx'
import './generate/generate.css'
import { addItems, Toolbar } from './Toolbar.jsx'

const edgeTypes = { default: BoardEdge }
const GRID = [20, 20]
const ALIGN_REACH = 6
const TILT = 7
const FOCUS_PADDING = .15
const pointerHabits = { wheel: 'zoom', trackpad: 'pan', zoomSpeed: 5, panSpeed: 5 }
const typing = element => element instanceof Element && Boolean(element.closest('input, textarea, [contenteditable="true"]'))
const inPanel = element => element instanceof Element && Boolean(element.closest('.board-editor, .board-sheet'))
const covered = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]'))
const boxOf = node => ({ w: node.measured?.width ?? node.width ?? NODE_WIDTH, h: node.measured?.height ?? node.height ?? estimatedHeight(node, NODE_WIDTH) })
const close = (a, b) => a && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.zoom - b.zoom) < .001

// A kind this version does not know keeps its own type in the canvas and is only drawn as another. The drawn copy is
// kept, as React Flow takes a new object for a changed node.
const drawn = new WeakMap()
function drawable(node) {
  if (Object.hasOwn(nodeTypes, node.type) && node.type !== UNKNOWN) return node
  if (!drawn.has(node)) drawn.set(node, { ...node, type: UNKNOWN })
  return drawn.get(node)
}

/** While nodes are dragged they snap to the edges and middles of the others in view; ⌘ or Ctrl lets go of it. */
function createAligner({ flow, store, preferences, view, frame, free }) {
  let raw = new Map()
  let shift = { dx: 0, dy: 0 }
  let key = ''
  const draw = guides => {
    const next = JSON.stringify(guides)
    if (next !== key) { key = next; view.set({ guides }) }
  }
  return changes => {
    const moves = changes.filter(change => change.type === 'position' && change.position)
    if (!moves.length) return changes
    const by = ({ dx, dy }, takes) => dx || dy ? changes.map(change => change.type === 'position' && change.position && takes(change) ? { ...change, position: { x: change.position.x + dx, y: change.position.y + dy } } : change) : changes
    // The drag ends by telling where the pointer left each node: it keeps the snap it was shown with.
    if (!moves.some(change => change.dragging)) {
      const at = raw
      const kept = by(shift, change => { const last = at.get(change.id); return last && Math.abs(last.x - change.position.x) < .01 && Math.abs(last.y - change.position.y) < .01 })
      raw = new Map()
      shift = { dx: 0, dy: 0 }
      draw([])
      return kept
    }
    const { snap } = preferences.get()
    const { x, y, zoom } = flow.getViewport()
    // getNodes() would copy the whole board for every frame.
    const { nodes, nodeLookup } = store.getState()
    const ids = new Set(moves.map(change => change.id))
    const moving = boundsOf(moves.filter(change => nodeLookup.has(change.id)).map(change => ({ ...change.position, ...boxOf(nodeLookup.get(change.id)) })))
    const { clientWidth, clientHeight } = frame.current
    const seen = { left: -x / zoom, top: -y / zoom, right: (clientWidth - x) / zoom, bottom: (clientHeight - y) / zoom }
    const others = []
    if (!free.current) for (const node of nodes) {
      if (ids.has(node.id) || node.className === EXITING || node.position.x >= seen.right || node.position.y >= seen.bottom) continue
      const box = boxOf(node)
      if (node.position.x + box.w > seen.left && node.position.y + box.h > seen.top) others.push({ ...node.position, ...box })
    }
    const found = alignSnap(moving, others, { threshold: snap ? .5 : ALIGN_REACH / zoom })
    raw = new Map(moves.map(change => [change.id, change.position]))
    shift = snap ? { dx: 0, dy: 0 } : { dx: found.dx, dy: found.dy }
    draw(found.guides)
    return by(shift, () => true)
  }
}

function Guides() {
  const { view } = useBoard()
  const guides = usePart(view, state => state.guides)
  return guides.length > 0 && <ViewportPortal><svg className="board-guides" aria-hidden="true">
    {guides.map(({ axis, at, from, to }) => <line key={axis + at} {...(axis === 'x' ? { x1: at, x2: at, y1: from, y2: to } : { x1: from, x2: to, y1: at, y2: at })} />)}</svg></ViewportPortal>
}

/** What can be done with the selection, above it. */
function Actions({ ids, single, items, content }) {
  const { actions, cut, view, say, download, file } = useBoard()
  const count = ids.length
  const tool = (icon, kind, command, onSelect) => <Tooltip key={kind} label={say(kind)} keys={command && keysOf(command)}><Button size="icon" variant="ghost" aria-label={say(kind)} onClick={onSelect}><Icon name={icon} size={20} /></Button></Tooltip>
  return <div className="board-actions" role="toolbar" aria-label={say('nodeTools')}>
    {count > 1 && <span>{say('selected', { count })}</span>}
    {(count > 1 || single?.type === 'group') && <Batch {...{ ids, content }} />}
    {count > 1 && items.group && tool('frame', 'group', 'group', () => actions.group())}
    {items.ungroup && tool('ungroup', 'ungroup', 'ungroup', () => actions.ungroup())}
    {(count > 1 || single?.type === 'group') && tool('tidy', count > 1 ? 'tidyThese' : 'tidyGroup', 'tidy', () => actions.tidy())}
    {single?.type === 'text' && !single.data.deleted && tool('words', 'editText', null, () => view.set({ writing: single.id }))}
    {items.look && tool('expand', 'view', null, () => view.set({ look: { id: single.id } }))}
    {items.cut && tool('crop', 'crop', null, () => cut.start(single.id, 'crop'))}
    {items.cut && tool('split', 'split', null, () => cut.start(single.id, 'split', SPLIT_PRESETS[0]))}
    {items.files > 0 && tool('download', 'download', null, () => download(ids))}
    {items.files > 0 && tool('folderAdd', 'saveToLibrary', null, () => file(ids))}
    {items.copy && tool('duplicate', 'duplicate', 'duplicate', () => actions.duplicate())}
    {tool('trash', 'remove', 'remove', () => actions.remove())}
  </div>
}

export function Flow({ visible, canvasId }) {
  const { document: board, actions, uploads, cut, materials, view, preferences, say, bring, copyNodes, copyPicture, pick, download, file } = useBoard()
  const nodes = usePart(board, state => state.nodes)
  const edges = usePart(board, state => state.edges)
  const settings = usePart(board, state => state.settings)
  const { tool, hidden, writing } = usePart(view, state => state)
  const { snap, sizing } = usePart(preferences, state => state)
  const flow = useReactFlow()
  const store = useStoreApi()
  const frame = useRef(null)
  const free = useRef(false)
  // Every node has been measured once.
  const opened = useRef(false)
  const linking = useRef(null)
  // Where a paste goes; null while the pointer is elsewhere.
  const pointer = useRef(null)
  const focused = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [adding, setAdding] = useState(false)
  const [align] = useState(() => createAligner({ flow, store, preferences, view, frame, free }))
  const [views] = useState(() => viewWriter(next => writeView(canvasId, next)))
  // Vora gives a canvas nobody has looked at, such as one a partner laid out, its zero view: there everything is shown instead.
  const [start] = useState(() => {
    const kept = readView(canvasId) ?? board.getSnapshot().viewport
    return kept && (kept.x || kept.y || kept.zoom !== 1) ? kept : null
  })

  const shown = useMemo(() => parentsFirst(sizedNodes(nodes, sizing, NODE_WIDTH)).map(drawable), [nodes, sizing])
  const nodesChange = useCallback(changes => {
    const old = board.nodes
    const byId = new Map(old.map(node => [node.id, node]))
    const measured = changes.some(change => change.type === 'dimensions' && change.dimensions)
    const grown = new Map()
    if (measured) for (const change of changes) {
      const node = change.type === 'dimensions' && !change.setAttributes && change.dimensions && byId.get(change.id)
      const was = node?.measured
      if (!was?.width || !was.height || !(node.type === 'generate' || isToolType(node.type))) continue
      if (change.dimensions.height > was.height + .5 || change.dimensions.width > was.width + .5) grown.set(change.id, { w: was.width, h: was.height })
    }
    const next = applyNodeChanges(unsizedChanges(align(changes), old, preferences.get().sizing), old)
    // A frame always holds what is in it, and what grew pushes what it would cover.
    const room = measured && !next.some(node => node.parentId && !node.measured?.width) ? makeRoom(next, grown) : next
    // Written when the hand lets go. Until then, and for selecting and measuring, it is only drawn.
    const done = changes.some(change => (change.type === 'position' && change.position && !change.dragging) || (change.type === 'dimensions' && change.resizing === false))
    const opening = measured && !opened.current
    if (opening) opened.current = next.every(node => node.measured?.width)
    if (opening && room !== next) board.adjust(room)
    else if (done || room !== next) board.setNodes(room)
    else board.show(room)
  }, [board, align, preferences])
  // A marquee is about nodes; the links of the ones it touches are not chosen along with them.
  const edgesChange = useCallback(changes => {
    const taken = store.getState().userSelectionActive ? changes.filter(change => change.type !== 'select' || !change.selected) : changes
    board.show(board.nodes, applyEdgeChanges(taken, board.edges))
  }, [board, store])

  const [contentOf] = useState(createNodeContent)
  const content = contentOf(nodes)
  const styled = useMemo(() => {
    const makers = new Set()
    const selected = new Set()
    for (const node of content) {
      if (node.type === 'generate') makers.add(node.id)
      if (node.selected) selected.add(node.id)
    }
    // A video node keeps the links of every mode it can be in; those of the others are not its inputs now.
    const modes = videoModes(content, settings)
    return edges.map(edge => {
      if (hidden || (modes.has(edge.target) && !edgeLive(edge, modes.get(edge.target)))) return { ...edge, hidden: true, selected: false }
      const linked = selected.has(edge.source) || selected.has(edge.target)
      return { ...edge, type: 'default', data: { linked }, className: linked || makers.has(edge.target) ? 'board-edge-on' : undefined }
    })
  }, [edges, content, settings, hidden])
  // The links near the screen, as the same list for as long as it holds the same ones.
  const [area, setArea] = useState(null)
  const near = useRef([])
  const links = useMemo(() => {
    if (!area) return styled
    const { nodeLookup } = store.getState()
    const moved = new Map(nodes.map(node => [node.id, node]))
    const spot = id => {
      const node = moved.get(id)
      const parent = node?.parentId && moved.get(node.parentId)
      return node && nodeLookup.has(id) ? { x: node.position.x + (parent?.position.x ?? 0), y: node.position.y + (parent?.position.y ?? 0), ...boxOf(nodeLookup.get(id)) } : undefined
    }
    const next = nearEdges(styled, spot, area)
    if (next.length !== near.current.length || next.some((edge, index) => edge !== near.current[index])) near.current = next
    return near.current
  }, [styled, nodes, area, store])
  const look = useCallback(next => {
    const { clientWidth, clientHeight } = frame.current
    setArea(old => old && covers(old, next, clientWidth, clientHeight) ? old : areaOf(next, clientWidth, clientHeight))
  }, [])
  const chosen = content.filter(node => node.selected && nodes.some(item => item.id === node.id && present(item)))
  const ids = chosen.map(node => node.id)
  const single = chosen.length === 1 ? chosen[0] : null
  const filed = useMemo(() => withFiles(content, content.filter(node => node.selected).map(node => node.id)).length, [content])
  const shows = single && shownFile(single)
  const material = usePart(materials, state => shows ? state.files[shows.asset.kind + ':' + shows.asset.id] : undefined)
  const can = { files: filed, look: Boolean(shows) && shows.type !== 'audio', cut: Boolean(cuttable(single)), copy: chosen.some(node => !isUploading(node)), group: ids.length > 1 && !groupable(nodes, ids), ungroup: chosen.some(isGroup) }

  const records = usePart(view, state => state.records)
  const reading = records !== null && single?.id === records
  useEffect(() => { if (records && !reading) view.set({ records: null }) }, [records, reading, view])
  const cutting = useCutting(ids)
  const below = !single || reading || cutting.mode || tool !== 'select' ? null : single.type === 'generate' ? <Panel key={single.id} id={single.id} />
    : isToolType(single.type) ? <ToolPanel key={single.id} id={single.id} type={single.type} /> : null

  // --- Looking around ---

  const motion = duration => ({ duration: still() ? 0 : duration })
  const fit = () => void flow.fitView({ padding: .2, maxZoom: 1, ...motion(300) })
  const middle = () => {
    const box = frame.current.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  }
  const openMenu = useCallback((at, link = null) => view.set({ menu: { ...at, link: link ?? { position: flow.screenToFlowPosition(at) } } }), [view, flow])
  useEffect(() => {
    view.set({ ready: { center: () => flow.screenToFlowPosition(middle()), viewport: () => flow.getViewport(), openMenu,
      /** Goes to nodes just placed when none of them can be seen. */
      show(ids) {
        const pane = frame.current.getBoundingClientRect()
        const at = absolute(board.nodes)
        const spots = ids.map(id => at.get(id)).filter(Boolean)
        const inside = ({ x, y }) => { const seen = flow.flowToScreenPosition({ x: x + NODE_WIDTH / 2, y: y + 40 }); return seen.x > pane.left && seen.x < pane.right && seen.y > pane.top && seen.y < pane.bottom }
        if (spots.length && !spots.some(inside)) void flow.setCenter(spots[0].x + NODE_WIDTH / 2, spots[0].y + NODE_WIDTH / 2, { zoom: flow.getZoom(), ...motion(300) })
      },
      reveal: some => void flow.fitView({ ...(some && { nodes: some.map(id => ({ id })) }), padding: .2, maxZoom: 1, ...motion(300) }) } })
    return () => view.set({ ready: null })
  }, [flow, view, openMenu])

  useEffect(() => {
    const wrap = frame.current
    const pane = wrap.querySelector('.react-flow')
    let last = null
    const frames = wheelFrames(() => ({ view: flow.getViewport(), bounds: pane.getBoundingClientRect() }), next => { views.remember(next); void flow.setViewport(next) })
    function wheel(event) {
      if (event.target.closest('.react-flow') !== pane || event.target.closest('.nowheel')) return
      event.preventDefault()
      event.stopPropagation()
      const device = wheelDevice(event, last, window.vora.pageZoom())
      last = { device, at: event.timeStamp }
      frames.push(event, device, pointerHabits)
    }
    const finish = () => { frames.flush(); views.flush() }
    wrap.addEventListener('wheel', wheel, { passive: false, capture: true })
    wrap.addEventListener('pointerdown', frames.flush, true)
    window.addEventListener('pagehide', finish)
    return () => {
      wrap.removeEventListener('wheel', wheel, true)
      wrap.removeEventListener('pointerdown', frames.flush, true)
      window.removeEventListener('pagehide', finish)
      finish()
    }
  }, [flow, views])

  // A second double click goes back to where the first one came from.
  async function focus(event, node) {
    if (node.type === 'text' || node.type === 'group' || event.target.closest('button, input, .nodrag')) return
    const now = flow.getViewport()
    if (focused.current?.id === node.id && close(focused.current.after, now)) {
      const { before } = focused.current
      focused.current = null
      await flow.setViewport(before, motion(300))
      return
    }
    await flow.fitView({ nodes: [{ id: node.id }], padding: FOCUS_PADDING, maxZoom: MAX_ZOOM, ...motion(300) })
    focused.current = { id: node.id, before: now, after: flow.getViewport() }
  }

  // --- Linking: a node takes a line anywhere on it, and leans where it is touched ---

  function lean(id, point) {
    const held = linking.current
    const body = id ? frame.current.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"] > .board-node`) : null
    if (held.body && held.body !== body) {
      delete held.body.dataset.tilt
      held.body.style.removeProperty('--tilt-x')
      held.body.style.removeProperty('--tilt-y')
    }
    held.body = body
    if (!body || still()) return
    const box = body.parentElement.getBoundingClientRect()
    const at = (value, from, size) => Math.min(1, Math.max(0, (value - from) / size)) - .5
    body.dataset.tilt = ''
    body.style.setProperty('--tilt-x', (-at(point.clientY, box.top, box.height) * 2 * TILT).toFixed(2) + 'deg')
    body.style.setProperty('--tilt-y', (at(point.clientX, box.left, box.width) * 2 * TILT).toFixed(2) + 'deg')
  }
  function under(point, skip) {
    const id = point && document.elementFromPoint(point.clientX, point.clientY)?.closest('.react-flow__node')?.dataset.id
    return id && !skip.includes(id) ? id : null
  }
  const linkOf = ({ from, type }, other) => type === 'target' ? { source: other, target: from } : { source: from, target: other }
  function connectStart(_, { nodeId: from, handleType: type }) {
    const move = event => {
      const id = under(event, [from])
      lean(id, event)
      if (view.get().target?.id === id) return
      const link = id && linkOf(linking.current, id)
      view.set({ target: link ? { id, valid: actions.canLink(link.source, link.target) } : null })
    }
    linking.current = { from, type, stop() { removeEventListener('pointermove', move); lean(null) } }
    addEventListener('pointermove', move)
  }
  function connectEnd(event, { fromNode }) {
    const held = linking.current
    if (!held) return
    const point = event.changedTouches?.[0] ?? event
    const over = under(point, [held.from])
    held.stop()
    linking.current = null
    view.set({ target: null })
    if (!fromNode) return
    if (over) { actions.connect(linkOf(held, over), over); return }
    // Let go over the node it came from: nothing was meant.
    if (under(point, [])) return
    const side = held.type === 'target' ? 'left' : 'right'
    const drop = flow.screenToFlowPosition({ x: point.clientX, y: point.clientY })
    openMenu({ x: point.clientX, y: point.clientY }, { nodeId: held.from, side, position: { x: side === 'left' ? drop.x - NODE_WIDTH : drop.x, y: drop.y - 60 } })
  }
  function sharedHover(point) {
    linking.current ??= {}
    const id = under(point, ids)
    lean(id, point)
    if (view.get().target?.id !== id) {
      const count = id ? actions.countInto(ids, id) : 0
      view.set({ target: id ? { id, valid: count > 0, count } : null })
    }
    if (!point) linking.current = null
  }
  function sharedDrop(point) {
    const id = under(point, ids)
    sharedHover(null)
    if (id) actions.connectAll(ids, id)
  }
  function sharedMenu(box) {
    const right = node => node.position.x + boxOf(node).w
    const last = nodes.filter(node => ids.includes(node.id)).reduce((best, node) => !best || right(node) > right(best) ? node : best, null)
    openMenu({ x: box.right, y: box.top }, { nodeId: last.id, sources: ids, side: 'right' })
  }

  // --- Keys and the clipboard ---

  const run = {
    select: () => view.set({ tool: 'select' }), hand: () => view.set({ tool: 'hand' }), add: () => setAdding(true),
    text() { view.set({ writing: actions.addNode('text').id }) }, image: () => actions.addNode('image'), video: () => actions.addNode('video'), upload: () => pick(),
    rename() { if (single && !single.data.deleted && Object.hasOwn(nodeTypes, single.type)) view.set({ renaming: single.id }) },
    remove: () => actions.remove(), undo: () => board.travel(-1), redo: () => board.travel(1),
    escape() { if (tool === 'hand') view.set({ tool: 'select' }); else board.select([]) },
    all: () => board.select(nodes.filter(present).map(node => node.id)), duplicate: () => actions.duplicate(), group: () => actions.group(), ungroup: () => actions.ungroup(),
    tidy: () => actions.tidy(), tidyMarks: () => actions.tidy({ byMark: true }), snap: () => preferences.set({ snap: !preferences.get().snap }),
    zoomIn: () => void flow.zoomIn(motion(150)), zoomOut: () => void flow.zoomOut(motion(150)), zoomReset: () => void flow.zoomTo(1, motion(150)), fit,
    generate: () => void view.get().press?.(),
    fitChosen() { if (ids.length) view.get().ready.reveal(ids) },
  }
  const latest = useRef(null)
  // A picture being cut has the board to itself.
  latest.current = cutting.mode ? { zoomIn: run.zoomIn, zoomOut: run.zoomOut, zoomReset: run.zoomReset, fit: run.fit, escape: cut.stop, confirm: () => void cutting.done() } : run
  useEffect(() => {
    if (!visible || writing) return
    const loosen = event => { free.current = event.metaKey || event.ctrlKey }
    function key(event) {
      loosen(event)
      if (event.defaultPrevented || event.isComposing) return
      const command = commandOf(event)
      // A cell is picked with a click or the space bar; every other button keeps Enter for itself.
      if (command === 'confirm' && event.target.closest?.('button:not(.board-cell)')) return
      // The panel under a node keeps its keys, but for the one that generates.
      if (inPanel(event.target) ? command !== 'generate' : typing(event.target) || covered()) return
      const act = latest.current[command]
      // Copying and pasting are the clipboard's own events.
      if (!act) return
      event.preventDefault()
      // The shell would take the same key for something of its own.
      event.stopImmediatePropagation()
      act()
    }
    const ours = event => !typing(event.target) && !covered() && !cut.get().mode
    function copy(event) {
      // Words marked on the page are what is meant.
      if (!ours(event) || getSelection()?.toString()) return
      const words = actions.copy()
      if (!words) return
      event.preventDefault()
      event.clipboardData.setData('text/plain', words)
      copyPicture(words)
    }
    function paste(event) {
      if (!ours(event)) return
      event.preventDefault()
      const words = event.clipboardData.getData('text/plain')
      const link = pointer.current && { near: flow.screenToFlowPosition(pointer.current) }
      if (event.clipboardData.files.length && !actions.holds(words)) void uploads.take([...event.clipboardData.files], link)
      else actions.pasteWords(words, link)
    }
    addEventListener('keydown', key, true)
    addEventListener('keyup', loosen, true)
    addEventListener('copy', copy)
    addEventListener('paste', paste)
    return () => {
      removeEventListener('keydown', key, true)
      removeEventListener('keyup', loosen, true)
      removeEventListener('copy', copy)
      removeEventListener('paste', paste)
    }
  }, [visible, writing, actions, uploads, cut, flow, copyPicture])

  // --- Menus ---

  const nodeItems = [
    ...(single?.type === 'text' && !single.data.deleted ? [{ label: say('editText'), icon: 'words', onSelect: () => view.set({ writing: single.id }) }] : []),
    ...(single && Object.hasOwn(nodeTypes, single.type) && !single.data.deleted ? [{ label: say('rename'), icon: 'edit', keys: keysOf('rename'), onSelect: () => view.set({ renaming: single.id }) }] : []),
    ...(can.copy ? [{ label: say('copy'), icon: 'copy', keys: keysOf('copy'), onSelect: copyNodes }, { label: say('duplicate'), icon: 'duplicate', keys: keysOf('duplicate'), onSelect: () => actions.duplicate() }] : []),
    ...(filed ? [{ separator: true }] : []),
    ...(can.look ? [{ label: say('view'), icon: 'expand', onSelect: () => view.set({ look: { id: single.id } }) }] : []),
    ...(can.cut ? [{ label: say('crop'), icon: 'crop', onSelect: () => cut.start(single.id, 'crop') },
      { label: say('split'), icon: 'split', items: SPLIT_PRESETS.map(grid => ({ label: say('preset.' + grid.id), note: say('gridShort', grid), onSelect: () => cut.start(single.id, 'split', grid) })) }] : []),
    ...(filed ? [{ label: filed > 1 ? say('downloadCount', { count: filed }) : say('download'), icon: 'download', onSelect: () => download(ids) }] : []),
    // A file that turns out not to be in this library has neither.
    ...(filed && material !== null ? [{ label: say('saveToLibrary'), icon: 'folderAdd', onSelect: () => file(ids) }] : []),
    ...(shows && material !== null ? [{ label: say(material?.favorite ? 'unfavorite' : 'favorite'), icon: 'star', onSelect: () => void materials.favorite(shows.asset, !material?.favorite) }] : []),
    ...(can.group || can.ungroup ? [{ separator: true }] : []),
    ...(can.group ? [{ label: say('group'), icon: 'frame', keys: keysOf('group'), onSelect: () => actions.group() }] : []),
    ...(can.ungroup ? [{ label: say('ungroup'), icon: 'ungroup', keys: keysOf('ungroup'), onSelect: () => actions.ungroup() }] : []),
    ...(ids.length > 1 || single?.type === 'group' ? [{ label: say(single ? 'tidyGroup' : 'tidyThese'), icon: 'tidy', keys: keysOf('tidy'), onSelect: () => actions.tidy() }] : []),
    { separator: true },
    { label: say('remove'), icon: 'trash', keys: keysOf('remove'), danger: true, onSelect: () => actions.remove() },
  ]
  // The node under a right click becomes the selection first, so the menu is about what is marked.
  function nodeMenu(event, node) {
    if (typing(event.target)) return
    event.preventDefault()
    if (cut.get().mode) return
    if (node && !board.node(node.id)?.selected) board.select([node.id])
    const about = node && shownFile(board.node(node.id))
    if (about) void materials.read(about.asset)
    view.set({ menu: { x: event.clientX, y: event.clientY, nodes: true } })
  }

  // --- Files dragged in, from the computer or from 资产 ---

  const carries = event => event.dataTransfer.types.includes('Files')
  const holds = event => event.dataTransfer.types.includes(MATERIAL) && carry.held()
  /** The node under the pointer that would take what is dragged. */
  function aim(event, tile) {
    const id = under(event, [])
    return id && actions.takes(probeOf(tile), id) ? id : null
  }
  function dragMaterial(event, tile) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    const id = aim(event, tile), box = frame.current.getBoundingClientRect(), size = NODE_WIDTH * flow.getZoom()
    if (view.get().target?.id !== id) view.set({ target: id ? { id, valid: true } : null })
    view.set({ spot: id ? null : { x: event.clientX - box.left, y: event.clientY - box.top, size, height: tile.ratio ? size / tile.ratio : tile.type === 'text' ? size * .6 : size, material: true } })
  }
  function dropMaterial(event, tile) {
    event.preventDefault()
    const id = aim(event, tile)
    calm()
    carry.drop()
    void bring(tile, id ? { nodeId: id, side: 'left' } : { near: flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }) })
    frame.current.focus?.({ preventScroll: true })
  }
  // Leaving one node for the next names no element it goes to.
  const within = ({ clientX, clientY }) => { const box = frame.current.getBoundingClientRect(); return clientX > box.left && clientX < box.right && clientY > box.top && clientY < box.bottom }
  const calm = () => view.set({ spot: null, ...(carry.held() && { target: null }) })
  useEffect(() => visible ? carry.onto(tile => void bring(tile)) : undefined, [visible, bring])
  function dragFiles(event) {
    if (cut.get().mode) return
    const tile = holds(event)
    if (tile) return dragMaterial(event, tile)
    if (!carries(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    const box = frame.current.getBoundingClientRect()
    view.set({ spot: { x: event.clientX - box.left, y: event.clientY - box.top, size: NODE_WIDTH * flow.getZoom() } })
  }
  function dropFiles(event) {
    if (cut.get().mode) return
    const tile = holds(event)
    if (tile) return dropMaterial(event, tile)
    if (!carries(event)) return
    event.preventDefault()
    view.set({ spot: null })
    void uploads.take([...event.dataTransfer.files], { near: flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }) })
  }

  return <div ref={frame} className="board-frame" data-tool={tool} data-cutting={cutting.mode ? '' : undefined} onDragOver={dragFiles} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget) && !within(event)) calm() }} onDrop={dropFiles}
    onPointerMove={event => { pointer.current = { x: event.clientX, y: event.clientY } }} onPointerLeave={() => { pointer.current = null }}
    onDoubleClick={event => { if (event.target.classList.contains('react-flow__pane')) openMenu({ x: event.clientX, y: event.clientY }) }}>
    <ReactFlow nodes={shown} edges={links} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={nodesChange} onEdgesChange={edgesChange}
      connectionLineComponent={DraggedLine} connectionRadius={0} onConnectStart={connectStart} onConnectEnd={connectEnd} onNodeDoubleClick={focus} onNodeContextMenu={nodeMenu} onSelectionContextMenu={event => nodeMenu(event)}
      onPaneContextMenu={event => { event.preventDefault(); openMenu({ x: event.clientX, y: event.clientY }) }}
      onNodeDragStart={() => setDragging(true)} onSelectionDragStart={() => setDragging(true)}
      onNodeDragStop={(_, node, moved) => { setDragging(false); actions.settle(moved.map(item => item.id)) }} onSelectionDragStop={(_, moved) => { setDragging(false); actions.settle(moved.map(item => item.id)) }}
      onInit={() => look(flow.getViewport())} onMove={(_, next) => look(next)} onMoveEnd={(_, next) => views.remember(next)} defaultViewport={start ?? undefined} fitView={!start} fitViewOptions={{ padding: .3, maxZoom: 1 }} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM}
      snapToGrid={snap} snapGrid={GRID} nodesDraggable={tool === 'select'} elementsSelectable={tool === 'select'} panOnDrag={tool === 'hand' ? true : [1, 2]} selectionOnDrag={tool === 'select'}
      selectionMode={SelectionMode.Partial} panOnScroll={false} zoomOnScroll={false} zoomOnPinch={false} zoomOnDoubleClick={false} multiSelectionKeyCode={['Meta', 'Control', 'Shift']} deleteKeyCode={null}
      proOptions={{ hideAttribution: true }}>
      <Background gap={20} size={1.2} color="var(--vora-line)" />
      <NodeToolbar nodeId={ids} isVisible={ids.length > 0 && !dragging && !cutting.mode} position={Position.Top} offset={36}><Actions {...{ ids, single, content }} items={can} /></NodeToolbar>
      {below && <NodeToolbar nodeId={single.id} isVisible={!dragging} position={Position.Bottom} offset={12}>{below}</NodeToolbar>}
      {reading && !dragging && <Records key={records} id={records} />}
      <CutBar onDone={() => void cutting.done()} />
      {!hidden && <SourceLines />}
      <Guides />
      {ids.length > 1 && !dragging && tool === 'select' && <SelectionLink ids={ids} bounds={actions.bounds(ids)} onHover={sharedHover} onDrop={sharedDrop} onMenu={sharedMenu} />}
    </ReactFlow>
    {nodes.length === 0 && <p className="board-empty">{say('empty')}</p>}
    <Toolbar {...{ fit, adding, setAdding }} />
    <DropSpot />
    <PointMenu nodeItems={nodeItems} />
  </div>
}

/** The menu opened where the pointer is: what can be added there, or what can be done with the selection. */
function PointMenu({ nodeItems }) {
  const { actions, view, say, pick } = useBoard()
  const menu = usePart(view, state => state.menu)
  return menu && <Menu open onOpenChange={open => { if (!open) view.set({ menu: null }) }} items={menu.nodes ? nodeItems : addItems({ say, actions, pick, link: menu.link, writes: id => view.set({ writing: id }) })}
    trigger={<span className="board-point" style={{ left: menu.x, top: menu.y }} />} />
}
