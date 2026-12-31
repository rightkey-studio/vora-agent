/** How wide a picture node is drawn. */

export const SIZINGS = ['uniform', 'resolution']
// In 'resolution', a picture this many pixels wide is drawn at the node width (320px).
export const REFERENCE_PIXELS = 1024
const MIN_SCALE = 0.5, MAX_SCALE = 8

// The factor a picture this many pixels wide is drawn at under 'resolution'; 1 when the width is unknown.
export function pixelScale(pixels) {
  pixels = Number(pixels)
  if (!(pixels > 0)) return 1
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, pixels / REFERENCE_PIXELS))
}

// The factor a node is drawn at under 'resolution': picture nodes whose pixel width is known; 1 otherwise.
// An image tool node stores no picture size (its result is read from its runs), so it scales itself by
// the same rule (ToolNode): its result must never stand smaller than the picture it was made from.
export function pictureScale(node) {
  return node?.type === 'media' ? pixelScale(node.data?.width) : 1
}

// The nodes as the page draws them. A node keeps its own resized size, scaled; one never resized gets
// the node width scaled and its height from the picture's ratio. Unscaled nodes are passed through as is.
export function sizedNodes(nodes, sizing, width = 320) {
  if (sizing !== 'resolution') return nodes
  return nodes.map(node => {
    const scale = pictureScale(node)
    if (scale === 1) return node
    return { ...node, width: (node.width ?? width) * scale, ...(node.height ? { height: node.height * scale } : {}) }
  })
}

// A node read back from the page (React Flow's updateNodeData, getNodes) carries its drawn size; the
// board keeps the size it stored. Without this, renaming a picture or marking it stored the drawn size,
// and the next draw scaled it again, so each edit grew the picture by its scale.
export function unsizedNode(shown, stored) {
  if (!stored || pictureScale(stored) === 1 || (shown.width === stored.width && shown.height === stored.height)) return shown
  const next = { ...shown }
  delete next.width; delete next.height
  return { ...next, ...(stored.width !== undefined ? { width: stored.width } : {}), ...(stored.height !== undefined ? { height: stored.height } : {}) }
}
export function unsizedNodes(shown, stored, sizing) {
  if (sizing !== 'resolution') return shown
  const byId = new Map(stored.map(node => [node.id, node]))
  return shown.map(node => unsizedNode(node, byId.get(node.id)))
}

// A resize made on the page is a size on screen; the board stores it unscaled. A node replaced from the
// page (a rename, a mark, a picture's size learnt on load) keeps the size the board stored.
export function unsizedChanges(changes, nodes, sizing) {
  if (sizing !== 'resolution' || !changes.some(change => change.type === 'replace' || change.type === 'dimensions')) return changes
  const byId = new Map(nodes.map(node => [node.id, node]))
  return changes.map(change => {
    if (change.type === 'replace' && change.item) {
      const item = unsizedNode(change.item, byId.get(change.id))
      return item === change.item ? change : { ...change, item }
    }
    if (change.type !== 'dimensions' || !change.setAttributes || !change.dimensions) return change
    const scale = pictureScale(byId.get(change.id))
    if (scale === 1) return change
    return { ...change, dimensions: { width: change.dimensions.width / scale, height: change.dimensions.height / scale } }
  })
}
