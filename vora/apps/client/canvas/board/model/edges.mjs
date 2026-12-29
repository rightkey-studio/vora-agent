/** A canvas link as Vora stores it, and the order of a node's references. */

// A canvas edge as it is stored:
// { id, source, target, mode?, slot? }. `mode` ('reference' | 'frames' | 'edit') says which of a video node's
// generation modes the link belongs to; a link without one belongs to no mode in particular (a text
// node's, an agent's). `slot` ('first' | 'last') is the frame it fills in frames mode; 'source' marks the
// video an edit-mode node edits. The order
// of a node's incoming edges in `canvas.edges` is the order of its references. Kept free of everything
// so the stores, the stream and the page share one reading.

// Links only carry data: an edge has no condition; the
// `when` a branch node's exits once carried is no longer written.
export function edgeOut({ id, source, target, mode, slot }) {
  return { id, source, target, ...(mode ? { mode } : {}), ...((mode === 'frames' || mode === 'edit') && slot ? { slot } : {}) }
}
// Two edges are one link when they join the same nodes in the same mode: a picture may feed a video node
// once as a reference and once as a frame.
export const sameLink = (a, b) => a.source === b.source && a.target === b.target && (a.mode || '') === (b.mode || '')
export const sameModeSlot = (a, b) => (a.mode || '') === (b.mode || '') && (a.slot || '') === (b.slot || '')

// The edges with the listed ones in a new order: the places those edges hold are filled again in the
// order of `ids`, every other edge stays where it is. Ids the list does not have are skipped.
export function reorderEdges(edges, ids) {
  const byId = new Map(edges.map(edge => [edge.id, edge]))
  const queue = [...new Set(ids)].filter(id => byId.has(id)).map(id => byId.get(id))
  const listed = new Set(queue.map(edge => edge.id))
  let next = 0
  return edges.map(edge => listed.has(edge.id) ? queue[next++] : edge)
}
// A put_edge of an event on a list of edges: a new edge goes to the end, a changed one stays in place.
export function putEdge(edges, edge) {
  const stored = edgeOut(edge), at = edges.findIndex(item => item.id === stored.id)
  return at < 0 ? [...edges, stored] : edges.map((item, index) => index === at ? { ...item, mode: undefined, slot: undefined, ...stored } : item)
}
// The ids of the edges into one node, in order.
export const incoming = (edges, target) => edges.filter(edge => edge.target === target).map(edge => edge.id)
