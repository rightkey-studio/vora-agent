/** Cropping a picture of the board and cutting it into a grid. The parts are made here, uploaded as files of the user's own and stand beside the picture; the picture stays as it is. */
import { NODE_WIDTH } from './actions.mjs'
import { allCells, fitRatio, gridCells, initialBox, splitLayout } from './model/cut.mjs'
import { GROUP_PAD } from './model/groups.mjs'
import { nodeId } from './model/nodes.mjs'
import { pixelScale } from './model/scale.mjs'
import { isUploading } from './model/state.mjs'
import { nodePicture } from './model/tasks.mjs'
import { createStore } from './store.mjs'

const CAPTION = 28
const GAP = 24
// The more columns, the narrower the cells, so that the group stays near its picture.
const cellWidthOf = cols => cols >= 4 ? 160 : cols === 3 ? 200 : 240
const rectOf = box => [box.x, box.y, box.width, box.height]
const idle = { mode: null, peek: null, picture: null, box: null, ratio: 'free', grid: null, picked: null, busy: false, issue: null }

/** @returns {{ asset: object, width: number, height: number, name: string } | null} The still picture of a node that can be cut. */
export function cuttable(node) {
  if (!node || node.type === 'app_run' || isUploading(node)) return null
  const picture = nodePicture(node)
  return picture?.width > 0 && picture.height > 0 ? picture : null
}

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./document.mjs').createDocument>} options.document
 * @param {ReturnType<typeof import('./actions.mjs').createActions>} options.actions
 * @param {ReturnType<typeof import('./uploads.mjs').createUploads>} options.uploads
 * @param {(operation: string, payload: object) => Promise<any>} options.request
 * @param {() => 'uniform' | 'resolution'} options.sizing
 * @param {(kind: string, values?: object) => string} options.words
 * @param {(asset: object, boxes: object[]) => Promise<{ blobs: Blob[], ext: string }>} options.cut
 * @returns The state as a store of its own, so that dragging the frame redraws nothing else: `mode` `{ id, op: 'crop' | 'split' }` while a picture is being cut, `peek` a grid that is
 *   only pointed at, `issue` `read` or `full` when nothing was saved.
 */
export function createCut({ document, actions, uploads, request, sizing, words, cut }) {
  const store = createStore(idle)
  const { get, set } = store
  const change = make => set(state => state.mode && !state.busy ? { issue: null, ...make(state) } : {})

  function parts({ mode, box, grid, picture, picked }, name, ext) {
    const file = title => ({ title, name: title + '.' + ext })
    if (mode.op === 'crop') return { files: [{ ...file(words('croppedName', { name })), box }] }
    return { files: gridCells(grid, picture).filter(cell => picked.has(cell.index)).map(cell => ({ ...file(name + ' ' + (cell.index + 1)), box: cell.box })) }
  }
  function put(state, source, { blobs, ext }) {
    const { mode, grid, picture, picked, box } = state
    const name = source.name || words('picture')
    const { files } = parts(state, name, ext)
    const entries = files.map((file, index) => ({
      file: new File([blobs[index]], file.name, { type: blobs[index].type }), size: { width: file.box.width, height: file.box.height },
      node: { id: nodeId('n'), type: 'media', data: { title: file.title, width: file.box.width, height: file.box.height, origin: { node: mode.id, op: mode.op, rect: rectOf(file.box) } } },
    }))
    if (mode.op === 'crop') {
      const width = sizing() === 'resolution' ? Math.round(NODE_WIDTH * pixelScale(box.width)) : NODE_WIDTH
      uploads.begin(entries, nodes => actions.placeCut(mode.id, nodes, { width, height: Math.round(width * box.height / box.width) + CAPTION }))
      return entries[0].node.id
    }
    // Drawn by resolution a cell is as wide as its pixels say, and its node keeps no width of its own.
    const own = sizing() === 'resolution' ? null : cellWidthOf(grid.cols)
    const laid = splitLayout(grid, picture, picked, { cellWidth: own ?? Math.round(NODE_WIDTH * pixelScale(picture.width / grid.cols)), gap: GAP, caption: CAPTION, pad: GROUP_PAD })
    const group = { id: nodeId('g'), type: 'group', width: laid.width, height: laid.height, data: { title: words('splitName', { name }), origin: { node: mode.id, op: 'split' } } }
    uploads.begin(entries, nodes => actions.placeCut(mode.id, [group, ...nodes.map((node, index) => ({ ...node, parentId: group.id, position: laid.cells[index].position, ...(own && { width: own }) }))], laid))
    return group.id
  }

  return {
    get, subscribe: store.subscribe,
    /** @param {{ rows: number, cols: number }} [grid] For a split. */
    start(id, op, grid) {
      const picture = cuttable(document.node(id))
      if (!picture) return
      const size = { id: picture.asset.id, width: picture.width, height: picture.height }
      set({ ...idle, mode: { id, op }, picture: size, ...(op === 'crop' ? { box: initialBox(size) } : { grid, picked: allCells(grid) }) })
    },
    stop: () => set(idle),
    /** Shows a grid on the picture without choosing it. */
    peek: grid => set({ peek: grid }),
    setBox: box => change(() => ({ box })),
    setRatio: ratio => change(({ picture, box }) => ({ ratio, box: fitRatio(ratio, picture) ?? box })),
    setGrid: grid => change(() => ({ grid, picked: allCells(grid), peek: null })),
    toggle: index => change(({ picked }) => {
      const next = new Set(picked)
      if (!next.delete(index)) next.add(index)
      return { picked: next }
    }),
    /**
     * Makes the parts and puts them on the board. All of them are kept, or none.
     * @returns {Promise<string | null>} The node, or the group, that came of it.
     */
    async finish() {
      const state = get()
      const { mode, busy, picked, picture } = state
      if (!mode || busy || (mode.op === 'split' && !picked.size)) return null
      const source = cuttable(document.node(mode.id))
      // Another picture has come under the frame meanwhile.
      if (!source || source.asset.id !== picture.id) { set(idle); return null }
      set({ busy: true, issue: null })
      // Another cut may have been begun, or this one given up.
      const mine = () => get().mode === mode
      const fail = issue => { if (mine()) set({ busy: false, issue }); return null }
      let made
      try { made = await cut(source.asset, parts(state, '', '').files.map(file => file.box)) } catch { return fail('read') }
      let free = null
      try { ({ free } = await request('canvas/board/room', {})) } catch { /* Not known: the upload itself tells. */ }
      if (free !== null && made.blobs.reduce((sum, blob) => sum + blob.size, 0) > free) return fail('full')
      if (!mine() || !document.node(mode.id)) return null
      const id = put(state, source, made)
      set(idle)
      return id
    },
  }
}
