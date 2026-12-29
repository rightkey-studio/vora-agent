/** Bookkeeping of an open canvas: its last view, and what a failed save does next. */
import { isToolType } from './nodes.mjs'

// Where the board was last looked at is remembered in this browser, per canvas: a pan or a zoom changes
// nothing in the canvas itself, so it sends no save. The server's viewport travels with content saves
// only, and is where a canvas opens in a browser that has not seen it yet.
const VIEW_KEY = 'vora-canvas-view:'
const finite = value => typeof value === 'number' && Number.isFinite(value)
export function readView(canvasId, storage = globalThis.localStorage) {
  try {
    const view = JSON.parse(storage.getItem(VIEW_KEY + canvasId))
    return view && finite(view.x) && finite(view.y) && finite(view.zoom) && view.zoom > 0 ? { x: view.x, y: view.y, zoom: view.zoom } : null
  } catch { return null }
}
export function writeView(canvasId, view, storage = globalThis.localStorage) {
  try { storage.setItem(VIEW_KEY + canvasId, JSON.stringify({ x: view.x, y: view.y, zoom: view.zoom })) } catch { /* The view lasts for this visit. */ }
}

// A node still uploading (data.upload) lives on the page only: it and its edges are left out of a save
// until its upload lands and it becomes a plain image node.
export const isUploading = node => Boolean(node?.data?.upload)
export function withoutUploads(nodes, edges) {
  const pending = new Set(nodes.filter(isUploading).map(node => node.id))
  return { nodes: nodes.filter(node => !pending.has(node.id)), edges: edges.filter(edge => !pending.has(edge.source) && !pending.has(edge.target)) }
}

// Which tasks each generation node holds; a change saves at once instead of after the debounce.
export function generationKey(nodes) {
  return nodes.filter(node => node.type === 'generate' || node.type === 'text' || isToolType(node.type)).map(node => `${node.id}:${(node.data?.generation_ids || node.data?.task_ids || []).join(',')}`).join('|')
}

// What a failed canvas save does next: a missing network, a Vora that does not answer and a write that met
// another are retried with growing waits, up to SAVE_RETRIES times; a rejected reference and
// an oversized canvas say what to remove; anything else keeps the red light and says so.
const passing = new Set(['offline', 'vora-unavailable', 'version-conflict'])
export const SAVE_RETRIES = 3
export const retryDelay = attempt => 1000 * 2 ** attempt
export function saveFailureAction(failure, attempt = 0) {
  if (failure?.code === 'invalid-reference') return 'invalid_reference'
  // A group run holds its group (编组运行): the refused change is taken back.
  if (failure?.code === 'group-running') return 'locked'
  if (failure?.code === 'too-large') return 'too_large'
  if (passing.has(failure?.code) && attempt < SAVE_RETRIES) return 'retry'
  return 'failed'
}
// Nodes to point at when a save is refused: the nodes over the canvas limits.
export function oversizedNodeIds(nodes) {
  return nodes.filter(node => {
    const data = node.data || {}, segments = data.draft?.segments || []
    // a block counts with the words it came with, as the server counts it
    const prompt = segments.reduce((sum, segment) => sum + (typeof segment === 'string' ? segment.length : typeof segment?.slot === 'string' ? segment.slot.length + (segment.hint?.length || 0) : 0), 0)
    return (data.title?.length || 0) > 200 || (data.text?.length || 0) > 20000 || (data.note?.length || 0) > 20000 || prompt > 20000 || segments.length > 500 || (data.generation_ids?.length || 0) > 100 || (data.task_ids?.length || 0) > 100
  }).map(node => node.id)
}

// These projections consume content, membership and selection only. React Flow
// replaces moved nodes even when their data did not change. Keep geometry out
// of this cache so it can never be mistaken for the current save or hit boxes.
export function createNodeContent() {
  let cached = []
  return nodes => {
    if (nodes.length !== cached.length || nodes.some(({ id, type, parentId, data, selected }, i) => {
      const old = cached[i]
      return id !== old.id || type !== old.type || parentId !== old.parentId || data !== old.data || selected !== old.selected
    })) cached = nodes.map(({ id, type, parentId, data, selected }) => ({ id, type, parentId, data, selected }))
    return cached
  }
}
