/** What a generation node sends: its references, its settings as its model takes them, its prompt, and why it cannot be sent yet. */
import { edgeLive, fileNames, filesRefusal, isVideoGen, MEDIA, modeLimits, modeOperation, MODES, resolveMode, roleOf, sentFiles, videoLayout, videoOperation } from './video.mjs'
import { fillSegments, formOf, groupOf, promptTexts } from './form.mjs'
import { modelAccess, modelLocked, resolveModel, unavailable, withoutLegacy } from './models.mjs'
import { asPicture, isToolType } from './nodes.mjs'
import { accept, applies, editorParameters, fitParameters, operationOf, promptLimit, referenceLimit } from './params.mjs'
import { isVideoFile, mainResult, toolResult } from './tasks.mjs'

/** The most generations Vora keeps on one node. */
export const MAX_TASKS = 100
/** Pictures every model reads. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const GIF = 'image/gif'

/**
 * What is linked into a node, in the order the model reads it.
 * @param {string} [mode] The mode a video node is in: links of its other modes are left out.
 * @returns {{ id: string, edge: string, slot?: 'first' | 'last' | 'source', tag?: string, ms?: number, kind: 'image' | 'video' | 'audio' | 'text', name: string, asset?: object, pending?: boolean, gif?: boolean,
 *   size?: number, type?: string, width?: number, text?: string }[]} `id` is the linked node; `pending` has no result yet; `size` and `type` where the board knows them.
 *   For a video node `slot` is the place of its own a file fills, `tag` what the prompt calls it, and `ms` the length of a video.
 */
export function referencesOf(id, nodes, edges, mode = '') {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const found = []
  for (const edge of edges) {
    if (edge.target !== id || !edgeLive(edge, mode)) continue
    const node = asPicture(byId.get(edge.source))
    if (!node) continue
    const { data } = node
    const base = { id: node.id, edge: edge.id, name: typeof data.title === 'string' ? data.title.trim() : '' }
    if (node.type === 'text') { found.push({ ...base, kind: 'text', text: data.text || '' }); continue }
    // A file linked without a frame is a reference, and frames take none.
    if (mode === 'frames' && !edge.slot) continue
    if (mode && edge.mode === mode && edge.slot) base.slot = edge.slot
    if (isToolType(node.type)) {
      const made = toolResult(data.tasks)
      found.push({ ...base, kind: 'image', pending: !made, ...(made && { asset: made.asset, width: made.width }) })
    } else if (node.type === 'generate') {
      const main = mainResult(data.tasks, data.selected)
      const file = main?.image
      found.push({ ...base, kind: (main ? isVideoFile(file) : isVideoGen(node)) ? 'video' : 'image', pending: !main,
        ...(main && { asset: { kind: 'generation', id: file.file_id, generation_id: main.task.generation_id }, gif: file.content_type === GIF, width: file.width, ...(file.duration_ms > 0 && { ms: file.duration_ms }), ...(file.size_bytes > 0 && { size: file.size_bytes, type: file.content_type }) }) })
    } else if (node.type === 'media' && (data.asset || data.upload)) {
      found.push({ ...base, kind: data.video ? 'video' : data.audio ? 'audio' : 'image', ...(data.asset ? { asset: data.asset } : { pending: true }), gif: Boolean(data.gif), width: data.width, ...(data.duration_ms > 0 && { ms: data.duration_ms }) })
    }
  }
  if (!mode) return found
  const names = fileNames(mode, found)
  return found.map(item => names.has(item.edge) ? { ...item, tag: names.get(item.edge) } : item)
}

/** The place a picture has among the pictures sent, from 1; 0 for anything else. */
export const pictureNumber = (references, id) => references.filter(item => item.kind === 'image').findIndex(item => item.id === id) + 1

/** The model a node starts from: the one Vora names, else the first that can be used. */
export const usualModel = settings => (resolveModel(settings, settings?.model) ?? resolveModel(settings, ''))?.model ?? ''

const OUTPUTS = ['image', 'text', 'video']
/**
 * A node's settings as they are shown and sent. What the user chose stays stored; what the model does not take is named in `unsupported`.
 * @param {object[]} references What is linked into a picture node: with a picture among them it runs another operation. A video node's do not matter.
 * @returns {{ model: string, entry: object | null, op: object | null, mode: string, limits: object | null, parameters: Record<string, string>, unsupported: string[], stored: object }} `mode` is empty and `limits` null for a picture.
 */
export function draftOf(data, settings, references = []) {
  const saved = data.draft ?? {}
  const video = saved.output === 'video'
  const output = video ? 'video' : 'image'
  // A model that makes something else was no choice for this node.
  const own = saved.model && (resolveModel(settings, saved.model, output) || !OUTPUTS.some(other => resolveModel(settings, saved.model, other)))
  const entry = resolveModel(settings, own ? saved.model : video ? '' : usualModel(settings), output)
  const model = entry?.model ?? (own ? saved.model : '')
  const gone = settings && !entry && own ? ['model'] : []
  if (video) {
    const mode = entry ? resolveMode(entry, saved.mode) : MODES.includes(saved.mode) ? saved.mode : MODES[0]
    const op = modeOperation(entry, mode)
    // A choice only this mode does not take waits for the others.
    const all = videoOperation(entry)?.parameters
    const chosen = Object.fromEntries(Object.entries(saved.parameters ?? {}).filter(([name, value]) => !op?.parameters[name] || accept(op.parameters[name], value) !== null || accept(all[name], value) === null))
    const { params, unsupported } = fitParameters(op, { parameters: chosen })
    const shown = Object.values(videoLayout(op, params)).filter(Boolean).map(spec => spec.name)
    return { model, entry, op, mode, limits: modeLimits(entry, mode), parameters: editorParameters(op, params, true), unsupported: [...gone, ...unsupported.filter(name => shown.includes(name))],
      stored: { ...saved, model, mode, parameters: { ...saved.parameters } } }
  }
  const hasImages = references.some(item => item.kind === 'image')
  const op = operationOf(settings, model, hasImages)
  const { params, unsupported } = fitParameters(op, saved)
  return { model, entry, op, mode: '', limits: null, parameters: editorParameters(op, params, hasImages), unsupported: [...gone, ...unsupported],
    stored: { ...withoutLegacy(saved), model, parameters: { ...saved.parameters, ...params } } }
}
/** The settings a request carries. */
export function sentParameters({ op, mode, parameters }) {
  const names = mode ? new Set(Object.values(videoLayout(op, parameters)).filter(Boolean).map(spec => spec.name)) : null
  return Object.fromEntries(Object.entries(parameters).filter(([name]) => names ? names.has(name) : applies(op, parameters, name)))
}
/**
 * What a node's price is asked for, as `canvas/board/quote` takes it. A video is priced by its settings and the length of the videos it is given.
 * @param {ReturnType<typeof draftOf>} draft
 * @returns {object | null} Null while there is nothing to price, or the video to edit is still to be chosen.
 */
export function pricedAs(draft, references) {
  const { op, model, mode } = draft
  if (!op || (mode === 'edit' && !references.some(item => item.slot === 'source' && item.asset))) return null
  const parameters = sentParameters(draft)
  if (!mode) return { model, parameters, references: references.filter(item => item.kind === 'image').length }
  const given = pricedVideos(mode, references)
  return { model, parameters, mode, ...(given.length && { inputs: given.map(item => inputOf(item, mode)) }) }
}
/** The videos a price depends on, the one to edit first. */
export const pricedVideos = (mode, references) => !mode || mode === 'frames' ? [] : references.filter(item => item.kind === 'video' && item.asset).toSorted((a, b) => (b.slot === 'source') - (a.slot === 'source'))

/** A file as a request names it. */
export const inputOf = (item, mode = '') => ({ kind: item.asset.kind, id: item.asset.id, ...(item.asset.generation_id && { generationId: item.asset.generation_id }), ...(mode && { role: roleOf(item) }) })

/**
 * The prompt a model reads. A named file becomes its tag or its place among the pictures sent, a named text its words; a text no one names follows.
 * @param {(n: number) => string} label How the n-th picture is called.
 */
export function promptOf(segments, references, label) {
  const names = new Map()
  let pictures = 0
  for (const item of references) names.set(item.id, item.kind === 'text' ? String(item.text ?? '').trim() : item.tag ?? label(++pictures))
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
  if (!MEDIA.includes(reference.kind) || !fact) return null
  if (reference.kind === 'image' && fact.type && !IMAGE_TYPES.includes(fact.type)) return { reason: 'type', type: fact.type }
  const limit = Number(entry?.input_max_bytes?.[reference.kind]) || 0
  return limit > 0 && fact.size > limit ? { reason: 'too_large', size: fact.size, limit, type: fact.type } : null
}

/**
 * A press of 生成, decided on what the page holds. Vora checks all of it again.
 * @param {{ node: object, nodes: object[], edges: object[], settings: object | null, label: (n: number) => string, factOf?: (reference: object) => object | undefined }} press
 * @returns {{ refusal: { reason: string } } | { request: { model: string, mode?: string, prompt: string, parameters: Record<string, string>, inputs: object[] }, sent: object[], priced: object }}
 *   `sent` are the references behind `inputs`, `priced` is what its price is asked for.
 *   A refusal about one reference names its link in `edge`.
 */
export function submissionOf({ node, nodes, edges, settings, label, factOf = () => undefined }) {
  const refuse = (reason, more) => ({ refusal: { reason, ...more } })
  if (!settings) return refuse('settingsUnread')
  if (!settings.enabled || settings.paused) return refuse(settings.paused ? 'paused' : 'disabled')
  const video = isVideoGen(node)
  const settled = video ? draftOf(node.data, settings) : null
  const references = referencesOf(node.id, nodes, edges, settled?.mode)
  const draft = settled ?? draftOf(node.data, settings, references)
  const { model, entry, op, mode, limits, unsupported } = draft
  if (!entry) return refuse('noModel')
  if (unavailable(entry)) return refuse('model')
  if (modelLocked(entry)) return refuse('plan', { model: entry.display_name || model, need: modelAccess(entry).need })
  if (!op) return refuse(references.some(item => item.kind === 'image') ? 'noReferences' : 'needsReference')
  const segments = node.data.draft?.segments ?? []
  if (segments.some(segment => segment?.ref && !references.some(item => item.id === segment.ref))) return refuse('brokenReference')
  const waiting = references.find(item => item.pending)
  if (waiting) return refuse('pendingReference', { edge: waiting.edge })
  const other = !video && references.find(item => item.kind === 'video' || item.kind === 'audio')
  if (other) return refuse(other.kind === 'video' ? 'videoReference' : 'audioReference', { edge: other.edge })
  const sent = sentFiles(mode, references)
  for (const item of sent) {
    const issue = referenceIssue(item, item.size ? item : factOf(item), entry)
    if (issue) return refuse('input', { edge: item.edge, issue })
  }
  const unfit = video && filesRefusal(mode, limits, references)
  if (unfit) return { refusal: unfit }
  const most = referenceLimit(settings, entry)
  if (!video && sent.length > most) return refuse('tooManyReferences', { count: most })
  if ((node.data.generation_ids?.length ?? 0) >= MAX_TASKS) return refuse('nodeFull', { count: MAX_TASKS })
  const group = groupOf(nodes, node)
  const prompt = promptOf(fillSegments(segments, promptTexts(formOf(group), nodes, group?.id)), references, label)
  if (!prompt) return refuse('noPrompt')
  // Counted in characters, as Vora does.
  if ([...prompt].length > promptLimit(op)) return refuse('longPrompt', { count: promptLimit(op) })
  if (unsupported.length) return refuse('unsupported')
  return { sent, priced: pricedAs(draft, references), request: { model, ...(video && { mode }), prompt, parameters: sentParameters(draft), inputs: sent.map(item => inputOf(item, mode)) } }
}
