/** Which links a canvas takes, and what each one carries. */
import { canConnect } from './model/graph.mjs'
import { resolveModel } from './model/models.mjs'
import { isToolType, nodeId } from './model/nodes.mjs'
import { mainResult, toolLinkRefusal } from './model/tasks.mjs'
import { edgeLive, isVideoGen, liveEdges, modeLimits, nodeMode, sourceKind, videoLink, videoModes } from './model/video.mjs'

const main = node => mainResult(node.data.tasks, node.data.selected)
const lengthOf = node => node?.type === 'media' ? Number(node.data.duration_ms) || 0 : node?.type === 'generate' ? Number(main(node)?.image.duration_ms) || 0 : 0
const isGif = ({ data }) => data.gif || data.asset?.content_type === 'image/gif'

/** What a link into `target` carries, `{ refusal, values }` when the node will not have it, and null for a plain one. */
function into(target, source, { edges, node, settings, slot }) {
  if (target?.type === 'media') return { refusal: 'canvas.mediaTakesNoInput' }
  if (target?.type === 'app_run') return { refusal: 'app.card.noInput' }
  if (isToolType(target?.type)) {
    const refusal = toolLinkRefusal(target, source, edges)
    return refusal ? { refusal } : null
  }
  if (!isVideoGen(target)) return null
  const mode = nodeMode(target, settings)
  const slotted = mode === 'frames' || mode === 'edit'
  const held = edges.filter(edge => edge.target === target.id && edgeLive(edge, mode))
    .map(edge => ({ kind: sourceKind(node(edge.source), main), slot: slotted && edge.mode === mode ? edge.slot || '' : '', ms: lengthOf(node(edge.source)) }))
    .filter(item => mode !== 'frames' || item.slot)
  return videoLink({ mode, limits: modeLimits(resolveModel(settings, target.data.draft?.model, 'video'), mode), kind: sourceKind(source, main), held, slot, ms: lengthOf(source) })
}

/**
 * Whether one node may be linked into another: no loop, no repeat, nothing the target's model or mode will not have.
 * @param {object} source A node; one being placed is not on the board yet.
 * @param {object} target
 * @param {{ nodes: object[], edges: object[], settings: object | null, slot?: string }} board
 * @returns {{ mode?: string, slot?: string } | { refusal: string, values?: object }}
 */
export function admit(source, target, { nodes, edges, settings, slot = '' }) {
  const node = id => id === source?.id ? source : id === target?.id ? target : nodes.find(item => item.id === id)
  if (!source || !target || !canConnect({ source: source.id, target: target.id }, liveEdges(edges, videoModes(nodes, settings)))) return { refusal: 'canvas.invalidConnection' }
  const made = into(target, source, { edges, node, settings, slot })
  if (!made && source.type === 'media' && target.type === 'generate') {
    if (source.data.video) return { refusal: 'canvas.referenceVideo' }
    if (source.data.audio) return { refusal: 'canvas.referenceAudio' }
    if (isGif(source)) return { refusal: 'canvas.referenceGif' }
  }
  return made ?? {}
}

/** @returns {object} The edge a link that was let in becomes. */
export const edgeOf = (source, target, { mode, slot } = {}) => ({ id: nodeId('e'), source, target, ...(mode ? { mode, ...(slot ? { slot } : {}) } : {}) })
