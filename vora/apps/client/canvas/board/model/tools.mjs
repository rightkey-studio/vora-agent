/** Settings and submissions of the image tools, as Vora declares them (`canvas/board/tools`). */
import { activeStatuses, nodePicture, sourceRef } from './tasks.mjs'

export const MAX_RUNS = 100
/** Settings shown without opening the others. */
const main = { upscale: ['style', 'factor'], convert: ['format', 'max_mb'] }
export const isMain = (tool, name) => (main[tool] ?? []).includes(name)
/** Tools whose result shows the same picture as its source, so that both can be laid over each other. */
export const compares = tool => tool === 'upscale'

export const applies = (parameter, settled) => Object.entries(parameter.when).every(([name, value]) => settled[name] === value)
/**
 * What a run would be sent: each setting that applies, by the user's choice or else its default. One without either stays out.
 * @param {{ parameters: object[] } | null} tool
 * @param {Record<string, string>} chosen
 * @returns {Record<string, string>}
 */
export function settledParameters(tool, chosen = {}) {
  const settled = {}
  for (const parameter of tool?.parameters ?? []) {
    if (!applies(parameter, settled)) continue
    const value = chosen[parameter.name] || parameter.default
    if (value) settled[parameter.name] = value
  }
  return settled
}

/**
 * The picture linked into a tool node.
 * @returns {{ pending: true } | { asset: object, ref: { kind: string, id: string }, width: number, height: number, name: string } | null} Null while nothing is linked.
 */
export function toolSource(id, nodes, edges) {
  const edge = edges.find(item => item.target === id)
  const node = edge && nodes.find(item => item.id === edge.source)
  if (!node) return null
  const picture = nodePicture(node)
  const ref = sourceRef(picture?.asset)
  return ref ? { ...picture, ref } : { pending: true }
}

/**
 * The picture a run was made from, whatever is linked now. A generated one can only be named while it still is what is linked.
 * @returns {object | null} An asset of a node.
 */
export function toolOriginal(task, linked) {
  const source = task?.source
  if (!source?.id) return null
  if (source.kind === 'upload') return { kind: 'upload', id: source.id }
  return linked?.ref?.id === source.id && linked.ref.kind === source.kind ? linked.asset : null
}

/**
 * A press of a tool node's button, decided on what the page holds. Vora checks all of it again.
 * @param {{ node: object, nodes: object[], edges: object[], tools: object[] | null }} press
 * @returns {{ refusal: { reason: string } } | { request: { tool: string, source: object, parameters: Record<string, string> } }}
 */
export function toolSubmission({ node, nodes, edges, tools }) {
  const refuse = (reason, more) => ({ refusal: { reason, ...more } })
  if (!tools) return refuse('toolsUnread')
  const tool = tools.find(item => item.tool === node.type)
  if (!tool?.available) return refuse('toolOff')
  const source = toolSource(node.id, nodes, edges)
  if (!source) return refuse('toolNeedsSource')
  if (source.pending) return refuse('toolWaits')
  if (node.data.tasks?.some(task => activeStatuses.has(task.status))) return refuse('toolBusy')
  if ((node.data.task_ids?.length ?? 0) >= MAX_RUNS) return refuse('nodeFull', { count: MAX_RUNS })
  return { request: { tool: node.type, source: source.ref, parameters: settledParameters(tool, node.data.parameters) } }
}
