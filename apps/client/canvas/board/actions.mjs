/** What a user does to an open canvas. Each is one undo step. */
import { boardTidyLayout, duplicateNodes, estimatedHeight, freeRow, freeSpot, groupTidyLayout, markLayout, spotChanges } from './model/graph.mjs'
import { absolute, besideAnchor, groupable, groupNodes, intoGroup, isGroup, settleGroups, ungroupNodes, withMembers } from './model/groups.mjs'
import { present } from './model/marks.mjs'
import { reorderEdges } from './model/edges.mjs'
import { isToolType, nodeId } from './model/nodes.mjs'
import { isUploading } from './model/state.mjs'
import { pixelScale } from './model/scale.mjs'
import { isVideoFile, nodePicture } from './model/tasks.mjs'
import { swapFrames } from './model/video.mjs'
import { admit, edgeOf } from './links.mjs'

export const NODE_WIDTH = 320
const SWING = 750
const BESIDE = 80
const GAP = 24
// The line from a picture to what was cut out of it needs room to be seen.
const CUT_BESIDE = 110
const sizeOf = node => ({ w: node.measured?.width ?? node.width ?? NODE_WIDTH, h: node.measured?.height ?? node.height ?? estimatedHeight(node, NODE_WIDTH) })

/** Nodes that can be added empty, by name. */
export const fresh = {
  text: () => ({ id: nodeId('n'), type: 'text', data: { title: '', text: '' } }),
  image: () => ({ id: nodeId('n'), type: 'generate', data: {} }),
  video: () => ({ id: nodeId('n'), type: 'generate', data: { draft: { output: 'video' } } }),
  upscale: () => ({ id: nodeId('n'), type: 'upscale', data: {} }),
  convert: () => ({ id: nodeId('n'), type: 'convert', data: {} }),
}

// Copied nodes, for another canvas of this window too. The clipboard carries their names, which also tell that nothing else was copied since.
let held = null

/**
 * @param {object} options
 * @param {ReturnType<typeof import('./document.mjs').createDocument>} options.document
 * @param {ReturnType<typeof import('./store.mjs').createStore>} options.view `flashes`: nodes that swing because a link was made, by id.
 * @param {ReturnType<typeof import('./store.mjs').createPreferences>} options.preferences
 * @param {() => { x: number, y: number }} options.center Middle of what is on screen, in canvas units.
 * @param {(ids: string[] | null) => void} options.reveal Brings nodes into sight, or everything.
 * @param {(node: object) => string} options.nameOf What a node is called on screen.
 * @param {(kind: string, values?: object) => void} options.say
 * @param {(question: object) => void} options.ask Asks before a group goes with what it holds.
 */
export function createActions({ document, view, preferences, center, reveal, nameOf, say, ask }) {
  const chosen = () => document.nodes.filter(node => node.selected && present(node))
  const chosenIds = () => chosen().map(node => node.id)
  const board = () => ({ nodes: document.nodes, edges: document.edges, settings: document.getSnapshot().settings })

  function swing(roles) {
    const key = Date.now() + Math.random()
    view.set(({ flashes }) => ({ flashes: { ...flashes, ...Object.fromEntries(Object.entries(roles).map(([id, role]) => [id, { role, key }])) } }))
    setTimeout(() => view.set(({ flashes }) => ({ flashes: Object.fromEntries(Object.entries(flashes).filter(([, flash]) => flash.key !== key)) })), SWING)
  }

  /**
   * @param {string} [felt] The node that already answered while the link was dragged over it.
   * @param {string} [slot] The place of a video node it is meant for: `first`, `last` or `source`.
   */
  function connect({ source, target }, felt, slot) {
    const made = admit(document.node(source), document.node(target), { ...board(), slot })
    if (made.refusal) { say(made.refusal, made.values); return false }
    document.add({ edges: [edgeOf(source, target, made)], keepSelection: true })
    swing({ ...(felt !== source && { [source]: 'source' }), ...(felt !== target && { [target]: 'target' }) })
    return true
  }
  /** Several nodes into one, each link let in or refused on its own. */
  function connectAll(sources, target) {
    const { nodes, settings } = board()
    let edges = document.edges
    let refused = null
    const added = []
    for (const source of sources) {
      const made = admit(document.node(source), document.node(target), { nodes, edges, settings })
      if (made.refusal) { refused ??= made; continue }
      const edge = edgeOf(source, target, made)
      added.push(edge)
      edges = [...edges, edge]
    }
    if (!added.length) { say(refused.refusal, refused.values); return }
    document.add({ edges: added, keepSelection: true })
    swing(Object.fromEntries(added.map(edge => [edge.source, 'source'])))
    if (added.length < sources.length) say('linkedSome', { count: added.length, skipped: sources.length - added.length })
  }
  /** How many of the nodes could be linked into this one. */
  function countInto(sources, target) {
    const { nodes, settings } = board()
    let edges = document.edges
    let count = 0
    for (const source of sources) {
      const made = admit(document.node(source), document.node(target), { nodes, edges, settings })
      if (made.refusal) continue
      count++
      edges = [...edges, edgeOf(source, target, made)]
    }
    return count
  }

  /** Whether this node takes something that is not on the board yet. */
  const takes = (source, id) => !admit(source, document.node(id), board()).refusal

  /**
   * Puts new nodes on the board: beside a node and linked to it, at a point, or at the free spot nearest `near` or the middle.
   * @param {object[]} created Nodes without a position.
   * @param {{ nodeId?: string, side?: 'left' | 'right', position?: { x: number, y: number }, near?: { x: number, y: number }, sources?: string[], slot?: string }} [link] `slot`: the place of a video node that files on its left are meant for.
   */
  function place(created, link = null) {
    // Several on the left stand in a row away from the node, wherever the line was let go.
    if (link?.position && link.side === 'left' && created.length > 1) link = { ...link, position: undefined }
    const anchor = link?.nodeId ? document.node(link.nodeId) : null
    const { board: all, at, home, obstacles } = besideAnchor(document.nodes.filter(present), anchor && !link.position ? anchor.id : null)
    const sizes = created.map(node => {
      const picture = node.type === 'media' && !node.data.audio ? node.data : null
      const width = preferences.get().sizing === 'resolution' && picture ? Math.round(NODE_WIDTH * pixelScale(picture.width)) : NODE_WIDTH
      return { width, height: picture?.width > 0 && picture.height > 0 ? Math.round(width * picture.height / picture.width) : estimatedHeight(node, width) }
    })
    const width = Math.max(...sizes.map(size => size.width))
    const height = Math.max(...sizes.map(size => size.height))
    const row = width + GAP
    const direction = anchor && link.side === 'left' && !link.position ? -1 : 1
    const span = direction * (created.length - 1) * row
    const middle = link?.near ?? center()
    const origin = link?.position || (anchor
      ? freeRow({ x: link.side === 'right' ? at.x + sizeOf(anchor).w + BESIDE : at.x - width - BESIDE, y: at.y }, span, obstacles, { width, height, away: link.side === 'right' ? 1 : -1 })
      : freeSpot({ x: middle.x - NODE_WIDTH / 2, y: middle.y - (link?.near ? Math.min(height, NODE_WIDTH) / 2 : 120) }, { width: Math.abs(span) + width, height }, all, { width }))
    const placed = created.map((node, index) => ({ ...node, ...intoGroup({ x: origin.x + direction * index * row, y: origin.y }, home), selected: index === created.length - 1 }))
    const { nodes, settings } = board()
    let edges = document.edges
    let refused = null
    const added = []
    const link1 = (source, target) => {
      const made = admit(source, target, { nodes: [...nodes, ...placed], edges, settings, slot: link.side === 'left' ? link.slot : '' })
      if (made.refusal) { refused ??= made; return }
      const edge = edgeOf(source.id, target.id, made)
      added.push(edge)
      edges = [...edges, edge]
    }
    if (anchor) for (const node of placed) {
      if (link.side === 'right') for (const source of link.sources ?? [anchor.id]) link1(document.node(source), node)
      else link1(node, anchor)
    }
    document.add({ nodes: placed, edges: added })
    if (refused) say(refused.refusal, refused.values)
    return placed
  }

  function remove(ids = chosenIds(), edgeIds = document.edges.filter(edge => edge.selected).map(edge => edge.id)) {
    const nodes = document.nodes
    const groups = nodes.filter(node => ids.includes(node.id) && isGroup(node))
    const count = withMembers(nodes, groups.map(group => group.id)).length - groups.length
    if (count) { ask({ kind: 'removeGroup', ids, name: groups[0].data.title, count }); return }
    removeNow(ids, edgeIds)
  }
  function removeNow(ids, edgeIds = []) {
    document.remove(withMembers(document.nodes, ids), edgeIds)
  }

  function put(copy) {
    if (!copy.nodes.length) return
    document.add(copy)
  }
  // A file still on its way has nothing to copy yet.
  const copyable = () => document.nodes.filter(node => present(node) && !isUploading(node))
  function duplicate(ids = chosenIds()) { put(duplicateNodes(copyable(), document.edges, ids)) }
  /** @returns {string} The nodes' names, for the clipboard. */
  function copy(ids = chosenIds()) {
    const nodes = copyable()
    if (!nodes.some(node => ids.includes(node.id))) return ''
    held = { canvasId: document.canvasId, ids, nodes, edges: document.edges, names: nodes.filter(node => ids.includes(node.id)).map(node => nameOf(node)).join('\n') }
    return held.names
  }
  /** Whether the clipboard's words stand for the nodes copied last. */
  const holds = words => held !== null && words.replaceAll('\r\n', '\n') === held.names
  /** Puts back what the clipboard's words stand for: the nodes copied last, else a text node that holds them. */
  function pasteWords(words, link = null) {
    if (holds(words)) paste()
    else if (words.trim()) place([{ ...fresh.text(), data: { title: '', text: words } }], link)
  }
  function paste() {
    if (!held) return
    if (held.canvasId === document.canvasId) { put(duplicateNodes(held.nodes, held.edges, held.ids)); return }
    // From another canvas the copies land as one block near the middle, clear of what is there.
    const copied = duplicateNodes(held.nodes, held.edges, held.ids, { x: 0, y: 0 })
    const loose = copied.nodes.filter(node => !node.parentId)
    if (!loose.length) return
    const left = Math.min(...loose.map(node => node.position.x))
    const top = Math.min(...loose.map(node => node.position.y))
    const width = Math.max(...loose.map(node => node.position.x + sizeOf(node).w)) - left
    const height = Math.max(...loose.map(node => node.position.y + sizeOf(node).h)) - top
    const middle = center()
    const origin = freeSpot({ x: Math.round(middle.x - width / 2), y: Math.round(middle.y - height / 2) }, { width, height }, document.nodes.filter(node => !node.parentId), { width: NODE_WIDTH })
    put({ edges: copied.edges, nodes: copied.nodes.map(node => node.parentId ? node : { ...node, position: { x: Math.round(origin.x + node.position.x - left), y: Math.round(origin.y + node.position.y - top) } }) })
    reveal(copied.nodes.map(node => node.id))
  }

  function group(ids = chosenIds()) {
    const why = groupable(document.nodes, ids)
    if (why) { say(why === 'few' ? 'groupFew' : 'groupGrouped'); return }
    const next = groupNodes(document.nodes, ids, { id: nodeId('g'), data: { title: '' }, selected: true })
    if (!next) return
    document.commit()
    document.setNodes(next.map(node => ({ ...node, selected: isGroup(node) && node.selected })))
    document.commit()
  }
  function ungroup(ids = chosen().filter(isGroup).map(node => node.id)) {
    if (!ids.length) return
    const members = new Set(document.nodes.filter(node => ids.includes(node.parentId)).map(node => node.id))
    document.commit()
    document.setNodes(old => ids.reduce((nodes, id) => ungroupNodes(nodes, id), old).map(node => ({ ...node, selected: members.has(node.id) })))
    document.commit()
  }

  function settleTidy(spots, all, whole) {
    const byId = new Map(all.map(node => [node.id, node]))
    const changed = [...spots].filter(([id, spot]) => spotChanges(byId.get(id), spot))
    if (!changed.length) return false
    // What is still waiting to be saved is a step of its own, so undo takes back the tidying alone.
    document.commit()
    document.glide(new Map(changed), { done: () => { document.commit(); if (whole) reveal(null) } })
    say('tidied', { count: changed.filter(([id]) => !isGroup(byId.get(id))).length || changed.length })
    return true
  }
  /** Tidies the selection when several nodes are selected, one group's inside when only it is, else the whole board. */
  function tidy({ mode = preferences.get().tidyMode, byMark = false } = {}) {
    if (document.moving) return
    const all = document.nodes.filter(present)
    const picked = chosen()
    if (!byMark && picked.length === 1 && isGroup(picked[0])) {
      const spots = groupTidyLayout(all, document.edges, picked[0].id, { mode })
      if (!spots.size) say('tidyEmpty')
      else if (!settleTidy(spots, all, false)) say('tidyAlready')
      return
    }
    const top = all.filter(node => !node.parentId)
    const some = top.filter(node => node.selected)
    const scope = some.length > 1 ? some : top
    if (byMark && !scope.some(node => node.data?.mark === 'ok' || node.data?.mark === 'ng')) { say('tidyMarksNone'); return }
    const spots = byMark ? new Map([...markLayout(scope, document.edges)].map(([id, position]) => [id, { position }]))
      : boardTidyLayout(all, document.edges, { scope: new Set(scope.map(node => node.id)), mode })
    if (!settleTidy(spots, all, scope === top)) say(scope.length < 2 && !byMark && !isGroup(scope[0]) ? 'tidyNothing' : 'tidyAlready')
  }

  return {
    takes,
    chosenIds, connect, connectAll, countInto, place, remove, removeNow, duplicate, copy, holds, paste, pasteWords, group, ungroup, tidy,
    canPaste: () => held !== null,
    canLink: (source, target) => !admit(document.node(source), document.node(target), board()).refusal,
    addNode: (kind, link) => place([fresh[kind]()], link)[0],
    /** One result of a generation as a node of its own, below the node that made it. The selection stays, so that several can be taken. */
    takeOut(id, asset, image) {
      const node = document.node(id)
      const at = absolute(document.nodes).get(id)
      const picture = { id: nodeId('n'), type: 'media', data: { title: node.data.title || '', asset, width: image.width, height: image.height, ...(image.content_type === 'image/gif' && { gif: true }), ...(isVideoFile(image) && { video: true, ...(image.duration_ms > 0 && { duration_ms: image.duration_ms }) }) } }
      const height = image.width > 0 && image.height > 0 ? Math.round(NODE_WIDTH * image.height / image.width) : NODE_WIDTH
      const position = freeSpot({ x: at.x, y: at.y + sizeOf(node).h + BESIDE }, { width: NODE_WIDTH, height }, document.nodes.filter(item => !item.parentId && present(item)), { width: NODE_WIDTH })
      document.add({ nodes: [{ ...picture, position }], keepSelection: true })
      say('takenOut')
    },
    /**
     * Puts what was cut out of a picture beside it, clear of what is there.
     * @param {string} id The picture's node.
     * @param {object[]} made Nodes without a place, or one group first and then its members with their places in it.
     * @param {{ width: number, height: number }} size What they take up.
     */
    placeCut(id, made, size) {
      const { board: all, at, home, obstacles } = besideAnchor(document.nodes.filter(present), id)
      const [first, ...members] = made
      // Groups do not nest: a grid goes beside the group its picture is in.
      const inside = isGroup(first) ? null : home
      const spot = freeRow({ x: at.x + sizeOf(document.node(id)).w + CUT_BESIDE, y: at.y }, 0, inside ? obstacles : all, { ...size, away: 1 })
      document.commit()
      document.add({ nodes: [{ ...first, ...intoGroup(spot, inside), selected: true }, ...members] })
    },
    /**
     * Has a reference converted to what its model takes: a 转格式 node of the picture takes its place, in the prompt too.
     * @param {string} edgeId The link of the reference.
     * @param {number} most Its size limit in MB.
     * @returns {string | null} The new node, still to be run.
     */
    convertReference(edgeId, most) {
      const edge = document.edges.find(item => item.id === edgeId)
      const from = edge && document.node(edge.source)
      if (!from || !nodePicture(from)) return null
      const node = { ...fresh.convert(), data: { parameters: { max_mb: String(most) } } }
      const { at, home, obstacles } = besideAnchor(document.nodes.filter(present), from.id)
      const spot = freeRow({ x: at.x + sizeOf(from).w + BESIDE, y: at.y }, 0, obstacles, { width: NODE_WIDTH, height: sizeOf(from).h, away: 1 })
      document.commit()
      document.add({ nodes: [{ ...node, ...intoGroup(spot, home) }], edges: [edgeOf(from.id, node.id)], keepSelection: true })
      document.setEdges(edges => edges.map(item => item.id === edgeId ? { ...item, id: nodeId('e'), source: node.id } : item))
      document.setNodes(nodes => nodes.map(item => item.id !== edge.target || !item.data.draft?.segments ? item
        : { ...item, data: { ...item.data, draft: { ...item.data.draft, segments: item.data.draft.segments.map(segment => segment?.ref === from.id ? { ...segment, ref: node.id } : segment) } } }))
      document.commit()
      return node.id
    },
    swapFrames: id => document.setEdges(edges => swapFrames(edges, id)),
    /** Sets the order a node reads its references in. */
    orderReferences: ids => document.setEdges(edges => reorderEdges(edges, ids)),
    /** A setting tied to an option of the group: the other nodes tied to it follow. */
    shareParameter(id, name, value) {
      const { parentId, data } = document.node(id)
      const key = data.bind?.[name]
      if (!parentId || !key) return
      document.setNodes(nodes => nodes.map(node => node.id !== id && node.parentId === parentId && node.type === 'generate' && node.data.bind?.[name] === key && node.data.draft
        ? { ...node, data: { ...node.data, draft: { ...node.data.draft, parameters: { ...node.data.draft.parameters, [name]: value } } } } : node))
    },
    settle: ids => document.setNodes(nodes => settleGroups(nodes, ids)),
    rename(id, title) {
      const node = document.node(id)
      if (node?.type === 'text') document.editText(id, { title })
      else document.updateData(id, { title })
    },
    bounds: ids => {
      const spots = absolute(document.nodes)
      const boxes = document.nodes.filter(node => ids.includes(node.id)).map(node => ({ ...spots.get(node.id), ...sizeOf(node) }))
      return boxes.length ? { left: Math.min(...boxes.map(box => box.x)), top: Math.min(...boxes.map(box => box.y)), right: Math.max(...boxes.map(box => box.x + box.w)), bottom: Math.max(...boxes.map(box => box.y + box.h)) } : null
    },
  }
}
