/** What a picture node sends: its references, its settings as its model takes them, its prompt, and why it cannot be sent yet. */
import { edgeLive, isVideoGen } from './video.mjs'
import { fillSegments, formOf, groupOf, promptTexts } from './form.mjs'
import { modelAccess, modelLocked, resolveModel, unavailable, withoutLegacy } from './models.mjs'
import { asPicture, isToolType } from './nodes.mjs'
import { applies, editorParameters, fitParameters, operationOf, promptLimit, referenceLimit } from './params.mjs'
import { isVideoFile, mainResult, toolResult } from './tasks.mjs'

/** The most generations Vora keeps on one node. */
export const MAX_TASKS = 100
/** Pictures every model reads. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const GIF = 'image/gif'

/**
 * What is linked into a node, in the order the model reads it.
 * @returns {{ id: string, edge: string, kind: 'image' | 'video' | 'audio' | 'text', name: string, asset?: object, pending?: boolean, gif?: boolean,
 *   size?: number, type?: string, width?: number, text?: string }[]} `id` is the linked node; `pending` has no result yet; `size` and `type` where the board knows them.
 */
export function referencesOf(id, nodes, edges) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const found = []
  for (const edge of edges) {
    if (edge.target !== id || !edgeLive(edge, '')) continue
    const node = asPicture(byId.get(edge.source))
    if (!node) continue
    const { data } = node
    const base = { id: node.id, edge: edge.id, name: typeof data.title === 'string' ? data.title.trim() : '' }
    if (node.type === 'text') found.push({ ...base, kind: 'text', text: data.text || '' })
    else if (isToolType(node.type)) {
      const made = toolResult(data.tasks)
      found.push({ ...base, kind: 'image', pending: !made, ...(made && { asset: made.asset, width: made.width }) })
    } else if (node.type === 'generate') {
      const main = mainResult(data.tasks, data.selected)
      const file = main?.image
      found.push({ ...base, kind: (main ? isVideoFile(file) : isVideoGen(node)) ? 'video' : 'image', pending: !main,
        ...(main && { asset: { kind: 'generation', id: file.file_id, generation_id: main.task.generation_id }, gif: file.content_type === GIF, width: file.width, ...(file.size_bytes > 0 && { size: file.size_bytes, type: file.content_type }) }) })
    } else if (node.type === 'media' && (data.asset || data.upload)) {
      found.push({ ...base, kind: data.video ? 'video' : data.audio ? 'audio' : 'image', ...(data.asset ? { asset: data.asset } : { pending: true }), gif: Boolean(data.gif), width: data.width })
    }
  }
  return found
}

/** The place a picture has among the pictures sent, from 1; 0 for anything else. */
export const pictureNumber = (references, id) => references.filter(item => item.kind === 'image').findIndex(item => item.id === id) + 1

/** The model a node starts from: the one Vora names, else the first that can be used. */
export const usualModel = settings => (resolveModel(settings, settings?.model) ?? resolveModel(settings, ''))?.model ?? ''

/**
 * A node's settings as they are shown and sent. What the user chose stays stored; what the model does not take is named in `unsupported`.
 * @returns {{ model: string, entry: object | null, op: object | null, parameters: Record<string, string>, unsupported: string[], stored: object }}
 */
export function draftOf(data, settings, references) {
  const hasImages = references.some(item => item.kind === 'image')
  const saved = data.draft ?? {}
  // A model that makes something else was no choice for this node.
  const own = saved.model && (resolveModel(settings, saved.model) || !['text', 'video'].some(output => resolveModel(settings, saved.model, output)))
  const entry = resolveModel(settings, own ? saved.model : usualModel(settings))
  const model = entry?.model ?? (own ? saved.model : '')
  const op = operationOf(settings, model, hasImages)
  const { params, unsupported } = fitParameters(op, saved)
  return { model, entry, op, parameters: editorParameters(op, params, hasImages), unsupported: settings && !entry && own ? ['model', ...unsupported] : unsupported,
    stored: { ...withoutLegacy(saved), model, parameters: { ...saved.parameters, ...params } } }
}

/**
 * The prompt a model reads. A named picture becomes its place among those sent, a named text its words; a text no one names follows.
 * @param {(n: number) => string} label How the n-th picture is called.
 */
export function promptOf(segments, references, label) {
  const names = new Map()
  let pictures = 0
  for (const item of references) names.set(item.id, item.kind === 'text' ? String(item.text ?? '').trim() : label(++pictures))
  const named = new Set()
  const body = (segments ?? []).map(segment => {
    if (typeof segment === 'string') return segment
    if (typeof segment.slot === 'string') return segment.slot
    if (segment.var) return segment.var
    named.add(segment.ref)
    return names.get(segment.ref) ?? ''
  }).join('').trim()
  return [body, ...references.filter(item => item.kind === 'text' && !named.has(item.id)).map(item => names.get(item.id))].filter(Boolean).join('\n\n')
}

/**
 * What is wrong with a reference for the model. Nothing is said about a file whose facts are not known.
 * @param {{ size: number, type: string } | undefined} fact
 */
export function referenceIssue(reference, fact, entry) {
  if (reference.gif) return { reason: 'type', type: GIF }
  if (reference.kind !== 'image' || !fact) return null
  if (fact.type && !IMAGE_TYPES.includes(fact.type)) return { reason: 'type', type: fact.type }
  const limit = Number(entry?.input_max_bytes?.image) || 0
  return limit > 0 && fact.size > limit ? { reason: 'too_large', size: fact.size, limit, type: fact.type } : null
}

/**
 * A press of 生成, decided on what the page holds. Vora checks all of it again.
 * @param {{ node: object, nodes: object[], edges: object[], settings: object | null, label: (n: number) => string, factOf?: (reference: object) => object | undefined }} press
 * @returns {{ refusal: { reason: string } } | { request: { model: string, prompt: string, parameters: Record<string, string>, images: object[] }, pictures: object[] }}
 *   A refusal about one reference names its link in `edge`.
 */
export function submissionOf({ node, nodes, edges, settings, label, factOf = () => undefined }) {
  const refuse = (reason, more) => ({ refusal: { reason, ...more } })
  if (!settings) return refuse('settingsUnread')
  if (!settings.enabled || settings.paused) return refuse(settings.paused ? 'paused' : 'disabled')
  const references = referencesOf(node.id, nodes, edges)
  const { model, entry, op, parameters, unsupported } = draftOf(node.data, settings, references)
  if (!entry) return refuse('noModel')
  if (unavailable(entry)) return refuse('model')
  if (modelLocked(entry)) return refuse('plan', { model: entry.display_name || model, need: modelAccess(entry).need })
  if (!op) return refuse(references.some(item => item.kind === 'image') ? 'noReferences' : 'needsReference')
  const segments = node.data.draft?.segments ?? []
  if (segments.some(segment => segment?.ref && !references.some(item => item.id === segment.ref))) return refuse('brokenReference')
  const waiting = references.find(item => item.pending)
  if (waiting) return refuse('pendingReference', { edge: waiting.edge })
  const other = references.find(item => item.kind === 'video' || item.kind === 'audio')
  if (other) return refuse(other.kind === 'video' ? 'videoReference' : 'audioReference', { edge: other.edge })
  const pictures = references.filter(item => item.kind === 'image')
  for (const item of pictures) {
    const issue = referenceIssue(item, item.size ? item : factOf(item), entry)
    if (issue) return refuse('input', { edge: item.edge, issue })
  }
  const most = referenceLimit(settings, entry)
  if (pictures.length > most) return refuse('tooManyReferences', { count: most })
  if ((node.data.generation_ids?.length ?? 0) >= MAX_TASKS) return refuse('nodeFull', { count: MAX_TASKS })
  const group = groupOf(nodes, node)
  const prompt = promptOf(fillSegments(segments, promptTexts(formOf(group), nodes, group?.id)), references, label)
  if (!prompt) return refuse('noPrompt')
  // Counted in characters, as Vora does.
  if ([...prompt].length > promptLimit(op)) return refuse('longPrompt', { count: promptLimit(op) })
  if (unsupported.length) return refuse('unsupported')
  return { pictures, request: {
    model, prompt, parameters: Object.fromEntries(Object.entries(parameters).filter(([name]) => applies(op, parameters, name))),
    images: pictures.map(({ asset }) => ({ kind: asset.kind, id: asset.id, ...(asset.generation_id && { generationId: asset.generation_id }) })),
  } }
}
