/** What goes from 资产 onto the open canvas, dragged or with a press. */
import { nodeId } from './board/model/nodes.mjs'

/** Marks a drag from 资产. What is dragged can only be read from the drag itself once it is let go, so it is also kept here. */
export const MATERIAL = 'application/x-vora-material'

let held = null
let receive = null
export const carry = {
  /** @returns {import('./library.mjs').Tile | null} What is being dragged. */
  held: () => held,
  take(tile) { held = tile },
  drop() { held = null },
  /** The canvas on screen takes what is put on it. @param {(tile: import('./library.mjs').Tile) => void} open @returns {() => void} */
  onto(open) {
    receive = open
    return () => { if (receive === open) receive = null }
  },
  put(tile) { receive?.(tile) },
}

/** The file as a node keeps it. @param {{ kind: string, id: string, file: string }} asset Its address on a page. */
const kept = ({ kind, id, file }) => kind === 'generation' ? { kind, id: file, generation_id: id } : { kind, id }
const media = ({ name, type, asset, width, height, durationMs }) => ({ id: nodeId('n'), type: 'media', data: {
  title: name.slice(0, 100), asset, ...(width > 0 && height > 0 && { width, height }), ...(durationMs > 0 && { duration_ms: durationMs }),
  ...(type === 'gif' && { gif: true }), ...(type === 'video' && { video: true }), ...(type === 'audio' && { audio: true }),
} })

/** Enough of a node to ask which others take it, while its words or pictures are not read yet. */
export const probeOf = ({ type }) => type === 'text' ? { id: 'held', type, data: { text: ' ' } } : media({ name: '', type: type === 'subject' ? 'image' : type, asset: { kind: 'upload', id: 'held' } })

/**
 * The nodes a thing of the library becomes on a canvas: a subject becomes its pictures, anything else one node.
 * @param {import('./library.mjs').Tile} tile
 * @param {(operation: string, payload: object) => Promise<any>} request
 * @returns {Promise<object[]>} Nodes without a position. Rejects when what they show could not be read.
 */
export async function nodesOf(tile, request) {
  const { type, name, asset, stored, source } = tile
  if (type === 'subject') {
    const { pictures } = await request('canvas/subjects/read', { subjectId: tile.id })
    return pictures.filter(picture => picture.stored).map(picture => media({ name: [name, picture.name].filter(Boolean).join(' '), type: 'image', asset: picture.stored, width: picture.width, height: picture.height }))
  }
  if (type === 'text') {
    const { text } = await request('canvas/texts/read', { textId: source.id })
    return [{ id: nodeId('n'), type: 'text', data: { title: name.slice(0, 100), text, asset: { kind: 'text', id: source.id } } }]
  }
  const own = stored ?? (asset && ['upload', 'generation'].includes(asset.kind) ? kept(asset) : null)
  // A sound has no picture to draw, so its tile names no file to show.
  const plain = !own && tile.source.kind === 'upload' ? { kind: 'upload', id: tile.source.id } : own
  return plain ? [media({ ...tile, asset: plain })] : []
}
