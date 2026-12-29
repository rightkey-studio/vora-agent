/** Canvas nodes: the stored fields and the ones the page works with. Stored nodes hold asset references, never signed addresses. */
import { bindOut, formOut, splitVars } from './form.mjs'
import { draftParameters } from './models.mjs'

// The node types that are image tools (each is the tool's id). tools.jsx gives each
// its icon; plain modules (the canvas's stored shape, the references) read the list from here.
export const TOOL_NODE_TYPES = ['upscale', 'convert']
export const isToolType = type => TOOL_NODE_TYPES.includes(type)

export const nodeId = prefix => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

export function mediaNode({ title, asset, width, height }, position = { x: 0, y: 0 }) {
  return { id: nodeId('n'), type: 'media', position, data: { title, asset, width, height } }
}

const defined = entries => Object.fromEntries(entries.filter(([, value]) => value !== undefined && value !== null && value !== ''))

export function assetOut(asset) {
  if (!asset) return undefined
  return defined([['kind', asset.kind], ['id', asset.id], ['generation_id', asset.generation_id], ['exhibit_id', asset.exhibit_id]])
}
// A block is kept in the draft as it stands: the words in
// it and the words it came with, so a node made from a case shows its blocks after a reload, an undo or a
// copy. Emptied, it keeps its `hint` alone; a block with neither is nothing.
const SLOT = 'slot'
const isSlot = segment => Boolean(segment) && typeof segment === 'object' && typeof segment.slot === 'string'
// A workflow parameter in the prompt (编组运行二期) is a block { var: key } in the editor and `{{key}}` in the
// stored text; it joins the text around it.
const joinVars = segments => segments.reduce((out, segment) => {
  const text = typeof segment === 'string' ? segment : segment?.var ? `{{${segment.var}}}` : null
  if (text !== null && typeof out.at(-1) === 'string') out[out.length - 1] += text
  else out.push(text !== null ? text : segment)
  return out
}, [])
export function segmentsOut(segments = []) {
  return joinVars(segments).map(segment => typeof segment === 'string' ? { text: segment }
    : isSlot(segment) ? defined([['text', segment.slot], ['role', SLOT], ['hint', segment.hint]])
      : segment?.ref ? { node_id: segment.ref } : segment?.node_id ? { node_id: segment.node_id }
        : segment?.role === SLOT ? defined([['text', segment.text], ['role', SLOT], ['hint', segment.hint]]) : { text: segment?.text || '' })
    .filter(segment => segment.text || segment.node_id || (segment.role === SLOT && segment.hint))
}
export function segmentsIn(segments = []) {
  return segments.flatMap(segment => segment.node_id ? [{ ref: segment.node_id }] : segment.role === SLOT ? [{ slot: segment.text || '', hint: segment.hint || '' }] : splitVars(segment.text || ''))
    .filter(segment => typeof segment === 'string' ? segment : segment.ref || segment.var || segment.slot || segment.hint)
}

// Every node type may carry its owner's note: plain text for people only, never a generation input.
// An image node (a picture or a generation node) may also carry its owner's review mark, ok or ng.
export const NODE_MARKS = ['ok', 'ng']
export const markable = node => node?.type === 'generate' || isToolType(node?.type) || (node?.type === 'media' && !node.data?.video && !node.data?.audio)
function dataOut(type, data = {}) {
  const note = typeof data.note === 'string' && data.note.trim() ? { note: data.note } : {}
  const mark = (type === 'media' || type === 'generate' || isToolType(type)) && NODE_MARKS.includes(data.mark) ? { mark: data.mark } : {}
  return { ...typedDataOut(type, data), ...note, ...mark, ...originOut(type, data.origin) }
}
// 裁剪与宫格切分: a picture cut on the page, or the group a split made, keeps where it came from:
// the node, how, and the part taken [x, y, width, height] in that picture's pixels. Display only (a source line).
export const ORIGIN_OPS = ['crop', 'split']
function originOut(type, origin) {
  if ((type !== 'media' && type !== 'group') || !origin?.node || !ORIGIN_OPS.includes(origin.op)) return {}
  const rect = Array.isArray(origin.rect) && origin.rect.length === 4 ? origin.rect.map(value => Math.max(0, Math.round(value))) : undefined
  return { origin: defined([['node', origin.node], ['op', origin.op], ['rect', rect]]) }
}
// A generation node's draft (its model and parameters by declared name; fields older nodes stored fold
// into parameters) and its records. A video node's draft also says so (`output: 'video'`),
// names its generation mode, and keeps the prompts of the modes it is not in (`mode_segments`, by mode):
// `segments` is always the prompt of the mode in use.
function modeSegments(held, map) {
  const kept = Object.entries(held || {}).map(([mode, segments]) => [mode, map(segments)]).filter(([, segments]) => segments.length)
  return kept.length ? Object.fromEntries(kept) : undefined
}
function generationOut(data) {
  const parameters = data.draft && draftParameters(data.draft)
  const video = data.draft?.output === 'video'
  const draft = data.draft ? { ...defined([['output', video ? 'video' : undefined], ['model', data.draft.model], ['mode', video ? data.draft.mode : undefined], ['parameters', Object.keys(parameters).length ? parameters : undefined], ['mode_segments', video ? modeSegments(data.draft.mode_segments, segmentsOut) : undefined]]), segments: segmentsOut(data.draft.segments) } : undefined
  // `case_id`: the 灵感 case the node was made from, kept as written and only shown.
  return defined([['generation_ids', data.generation_ids?.length ? data.generation_ids : undefined], ['draft', draft], ['case_id', typeof data.case_id === 'string' && data.case_id ? data.case_id : undefined]])
}
function typedDataOut(type, data = {}) {
  // A media node says what its file is: the server keeps `media_type` and a video's length as
  // written and derives nothing from the asset. A node already in its stored shape keeps its `media_type`: a save
  // writes it out again. On the page they are `data.gif`, `data.video`, `data.audio`, `data.duration_ms`.
  if (type === 'media') {
    const kind = !data.asset ? undefined : data.video ? 'video' : data.audio ? 'audio' : data.gif ? 'gif' : data.media_type
    return defined([['title', data.title], ['asset', assetOut(data.asset)], ['width', data.width], ['height', data.height], ['media_type', kind], ['duration_ms', (kind === 'video' || kind === 'audio') && data.duration_ms > 0 ? Math.round(data.duration_ms) : undefined]])
  }
  // A text node is a text material: only the reference is stored, the name and the words are the
  // material's. One that has no material yet keeps its own until it gets one. it is a
  // generation node too: it keeps its inputs (draft) and the generations it ran, as an image node does.
  if (type === 'text') return { ...(data.asset?.kind === 'text' ? { asset: { kind: 'text', id: data.asset.id } } : defined([['title', data.title], ['text', data.text]])), ...generationOut(data) }
  // `bind` (二期): a model parameter bound to a param option of the node's group.
  if (type === 'generate') return defined([['title', data.title], ['selected', data.selected], ...Object.entries(generationOut(data)), ['bind', bindOut(data.bind)]])
  // An image tool node : its name, its settings as the user left them and the runs it started.
  // The runs read (`tasks`) stay on the page.
  if (isToolType(type)) return defined([['title', data.title], ['parameters', data.parameters && Object.keys(data.parameters).length ? data.parameters : undefined], ['task_ids', data.task_ids?.length ? data.task_ids : undefined]])
  // A group is a frame: its name; its size is the node's (groups).
  // Its workflow parameters (`form`, 二期) are the group's own.
  if (type === 'group') return defined([['title', data.title], ['form', formOut(data.form)]])
  // An app run card: the run it shows and the result it passes on; its state,
  // steps and credits are the run's. The server puts it down; a write only moves, renames or repicks it.
  if (type === 'app_run') return defined([['title', data.title], ['run_id', data.run_id], ['asset', assetOut(data.asset)], ['width', data.width], ['height', data.height], ['media_type', data.asset && data.video ? 'video' : undefined]])
  // An input node (no longer made): one still stored goes back as it came, until its owner removes it.
  if (type === 'input') return defined([['title', data.title], ['input', data.input]])
  // A type this client does not know yet: every field goes back as it came, so nothing is lost when it is
  // removed and brought back. Only what the page itself put on the node stays behind.
  const { author: _author, tasks: _tasks, upload: _upload, ...kept } = data
  return kept
}

// A resized node's board size, stored beside data in whole canvas pixels; the server takes 1–10000.
// Not data.width/height, which is a media node's image size in pixels.
export const NODE_SIZE_MAX = 10000
const sizeOut = value => value > 0 ? Math.min(NODE_SIZE_MAX, Math.max(1, Math.round(value))) : undefined

// The stored shape: selection and the tasks a generation node read stay on the page.
export function nodeOut(node) {
  return { id: node.id, type: node.type, position: { x: node.position.x, y: node.position.y }, ...defined([['width', sizeOut(node.width)], ['height', sizeOut(node.height ?? node.room)], ['parent_id', node.parentId || node.parent_id || undefined]]), data: dataOut(node.type, node.data) }
}
export function nodeIn(node) {
  const data = { ...(node.data || {}) }
  if (data.draft) {
    const held = modeSegments(data.draft.mode_segments, segmentsIn)
    const { mode_segments: _held, ...draft } = data.draft
    data.draft = { ...draft, segments: segmentsIn(data.draft.segments), ...(held ? { mode_segments: held } : {}) }
  }
  if (node.type === 'app_run') {
    if (data.media_type === 'video') data.video = true
    delete data.media_type
  }
  if (node.type === 'media') {
    if (data.media_type === 'video') data.video = true
    else if (data.media_type === 'audio') data.audio = true
    else if (data.media_type === 'gif') data.gif = true
    delete data.media_type
  }
  // A generation node sizes itself (it is never resized on the board); a stored size, which an agent can
  // write, would stretch its wrapper past the card and pull its edges off the ports. So does an
  // app run's panel, which grows with its steps; the height the server works out for a finished
  // one is kept as `room`, for what goes under it next, and stored back as it came.
  const sized = node.type !== 'generate' && node.type !== 'app_run' && !isToolType(node.type)
  const room = node.type === 'app_run' && node.height > 0 ? { room: node.height } : {}
  // Who made the node and who changed it last, read only: shown on its caption, never sent.
  if (node.creator || node.editor) data.author = { creator: node.creator || null, editor: node.editor || null }
  return { id: node.id, type: node.type, position: node.position, ...(sized && node.width > 0 ? { width: node.width } : {}), ...(sized && node.height > 0 ? { height: node.height } : {}), ...room, ...(node.parent_id ? { parentId: node.parent_id } : {}), data }
}

// An app run card passes on the result it shows as a media node holding that file does: read as one wherever
// a node's picture is taken (references, tools, copies). One with no result yet passes nothing.
export const asPicture = node => node?.type !== 'app_run' ? node : node.data?.asset ? { ...node, type: 'media', data: { title: node.data.title, asset: node.data.asset, width: node.data.width, height: node.data.height, ...(node.data.video ? { video: true } : {}) } } : null

// A generation node's name: the one its owner gave it (stored as the node's title), else
// none, and the caption reads 未命名 (the prompt's opening made long names crowd the caption row).
// The fixed captions older nodes stored are no names.
const FIXED_TITLES = new Set(['AI Image', '图片生成', 'Image generation'])
export function generationNodeName(title) {
  const own = typeof title === 'string' ? title.trim() : ''
  return own && !FIXED_TITLES.has(own) ? own : ''
}
