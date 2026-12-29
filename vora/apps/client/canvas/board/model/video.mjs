/** Generation modes of a video node and the links each mode takes. */
import { resolveModel, VIDEO } from './models.mjs'
import { asPicture, isToolType } from './nodes.mjs'
import { isVideoFile } from './tasks.mjs'

/*
 * Video generation. A video node is a generation
 * node whose draft says `output: 'video'` and names a generation mode, a Vora concept the upstream never sees:
 *   reference (参考): reference pictures and videos, each kind up to the mode's limit; none is text-to-video.
 *   frames (首尾帧): a first frame and a last frame, still pictures, either may be missing but not both.
 *   edit (视频编辑): one video to edit (its fixed slot `source`, 视频1) and reference pictures, videos
 *     and audio beside it. Only a model that declares it has it; the result is as long as the video edited,
 *     so it takes no length, and the videos together stay within the mode's `max_video_seconds`.
 * Each mode keeps its own references and its own prompt:
 *   - an edge into a video node carries the mode it belongs to (`edge.mode`), and in frames mode the frame
 *     it fills (`edge.slot`, 'first' or 'last'). One picture used by both modes is two edges. An edge
 *     without a mode belongs to none in particular: a text node's words count in both; a picture or video
 *     linked that way (an agent's) is a reference in reference mode and nothing in frames mode.
 *   - the draft's `segments` is the prompt of the mode in use; `mode_segments` keeps the other modes'.
 * Nothing else is chosen or stored about a material. What the request calls its role follows from what it
 * is: a frame by its slot, a reference by its kind (a picture is a reference image, a video a reference
 * video), named 图1, 视频1 by its place among the references of its kind.
 */
export const MODES = ['reference', 'frames', 'edit']
// What stands in when a model's entry lists no modes (an older server): the widest one request carries.
// The server lists every video model's modes from what the upstream declares: a model that
// takes no reference media has a reference mode with every limit 0 (text-to-video only), and 首尾帧
// says whether each frame is `required`, `optional` or `unsupported` (`first_frame`, `last_frame`).
export const DEFAULT_MODES = [{ mode: 'reference', max_images: 10, max_videos: 5, max_audios: 5, max_total: 20 }, { mode: 'frames', max_images: 2 }]

const count = value => Number.isInteger(value) && value >= 0 ? value : Infinity
// The modes a model declares, in its order (the first is its default); unknown ones are left out.
export function modesOf(entry) {
  if (!entry?.operations?.[VIDEO]) return []
  const declared = Array.isArray(entry.modes) ? entry.modes.filter(item => MODES.includes(item?.mode)) : []
  const seen = new Set()
  return (declared.length ? declared : DEFAULT_MODES).filter(item => !seen.has(item.mode) && seen.add(item.mode))
}
// The mode in use: the stored one while the model has it, else the model's first.
export function resolveMode(entry, stored) {
  const modes = modesOf(entry)
  if (!modes.length) return MODES.includes(stored) ? stored : MODES[0]
  return modes.some(item => item.mode === stored) ? stored : modes[0].mode
}
export function modeLimits(entry, mode) {
  const found = modesOf(entry).find(item => item.mode === mode) || DEFAULT_MODES.find(item => item.mode === mode) || {}
  // 首尾帧 holds a first frame, and a last one unless the model takes a single picture there.
  if (mode === 'frames') {
    const frames = found.max_images === 1 ? 1 : 2
    const rule = (value, fallback) => ['required', 'optional', 'unsupported'].includes(value) ? value : fallback
    return { images: frames, videos: 0, audios: 0, total: frames, first: rule(found.first_frame, 'optional'), last: rule(found.last_frame, frames === 1 ? 'unsupported' : 'optional') }
  }
  // 视频编辑: `videos` are the reference videos beside the one edited, `total` counts it too; `seconds` bounds every video together.
  const seconds = Number.isFinite(found.max_video_seconds) && found.max_video_seconds > 0 ? found.max_video_seconds : 0
  return { images: count(found.max_images), videos: count(found.max_videos), audios: count(found.max_audios), total: count(found.max_total), ...(seconds ? { seconds } : {}) }
}

// A generation node that makes video, and the mode its draft names.
export const isVideoGen = node => node?.type === 'generate' && node.data?.draft?.output === 'video'
export const storedMode = node => { const mode = isVideoGen(node) ? node.data.draft.mode : ''; return MODES.includes(mode) ? mode : '' }
// The mode a video node is in, read against its model once the models are known.
export function nodeMode(node, settings) {
  if (!isVideoGen(node)) return ''
  const entry = settings ? resolveModel(settings, node.data.draft.model, 'video') : null
  return entry ? resolveMode(entry, storedMode(node)) : storedMode(node) || MODES[0]
}

// Whether an edge into a video node in `mode` is one of its inputs now.
export const edgeLive = (edge, mode) => !edge?.mode || !mode || edge.mode === mode
// The edges that are inputs now: every edge but those a video node keeps for the mode it is not in.
// `modes`: Map of video node id → its mode.
export const liveEdges = (edges, modes) => modes.size ? edges.filter(edge => !modes.has(edge.target) || edgeLive(edge, modes.get(edge.target))) : edges
export function videoModes(nodes, settings) {
  const modes = new Map()
  for (const node of nodes) if (isVideoGen(node)) modes.set(node.id, nodeMode(node, settings))
  return modes
}

// What a canvas node would be as a generation node's input: 'text', 'image', 'video', 'audio', 'gif', or '' (not
// an input). An image tool node (高清放大, 转格式) passes on a picture; an app run card, the result it shows.
export function sourceKind(card, mainOf = () => null) {
  const node = asPicture(card)
  if (node?.type === 'text') return 'text'
  if (isToolType(node?.type)) return 'image'
  if (node?.type === 'media') {
    if (node.data?.video) return 'video'
    if (node.data?.audio) return 'audio'
    if (node.data?.gif || node.data?.asset?.content_type === 'image/gif') return 'gif'
    return 'image'
  }
  if (node?.type !== 'generate') return ''
  const main = mainOf(node)
  if (main) return isVideoFile(main.image) ? 'video' : main.image.content_type === 'image/gif' ? 'gif' : 'image'
  return isVideoGen(node) ? 'video' : 'image'
}

/*
 * A new link into a video node: what its edge carries ({ mode, slot }; nothing for a text node's), or why
 * the node refuses it ({ refusal, values }: a page key and its values). `kind` is the source's
 * (sourceKind), `held` the kinds and slots of the links the mode already has: [{ kind, slot, ms }]. `slot`
 * asks for one frame (or 视频编辑's `source`); without it the first free one is taken. `ms`: the source's
 * length when it is a video, which 视频编辑 holds to the mode's total.
 */
export function videoLink({ mode, limits, kind, held = [], slot = '', ms = 0 }) {
  if (kind === 'text') return {}
  if (!kind) return { refusal: 'canvas.invalidConnection' }
  if (kind === 'gif') return { refusal: 'canvas.video.noGif' }
  if (mode === 'frames') {
    if (kind !== 'image') return { refusal: 'canvas.video.framesImageOnly' }
    const taken = new Set(held.map(item => item.slot).filter(Boolean))
    const open = frameNames(limits)
    const free = slot && open.includes(slot) && !taken.has(slot) ? slot : open.find(item => !taken.has(item))
    if (!free) return { refusal: open.length === 1 ? 'canvas.video.firstFrameOnly' : 'canvas.video.framesFull' }
    return { mode: 'frames', slot: free }
  }
  if (mode === 'edit') {
    const media = held.filter(item => MEDIA.includes(item.kind))
    const source = media.find(item => item.slot === 'source')
    // The videos together, the one edited included, stay within the mode's length.
    const longer = kind === 'video' && limits.seconds > 0 && ms > 0 && media.filter(item => item.kind === 'video').reduce((sum, item) => sum + (item.ms || 0), ms) > limits.seconds * 1000
    if (longer) return { refusal: 'canvas.video.editTooLong', values: { limit: limits.seconds } }
    // The video to edit: asked for by its slot, or the first video linked while the slot is empty.
    if (slot === 'source' || (kind === 'video' && !source && !slot)) {
      if (kind !== 'video') return { refusal: 'canvas.video.editSourceVideoOnly' }
      if (source) return { refusal: 'canvas.video.editSourceTaken' }
      if (media.length >= limits.total) return { refusal: 'canvas.video.limitTotal', values: { count: limits.total } }
      return { mode: 'edit', slot: 'source' }
    }
    const made = referenceLink(limits, kind, media.filter(item => item.slot !== 'source'), media.length)
    return made.refusal ? made : { mode: 'edit' }
  }
  return referenceLink(limits, kind, held.filter(item => MEDIA.includes(item.kind)))
}
// A reference beside the materials `media` (`count`: every material toward the total).
function referenceLink(limits, kind, media, count = media.length) {
  if (count >= limits.total) return { refusal: 'canvas.video.limitTotal', values: { count: limits.total } }
  const same = media.filter(item => item.kind === kind).length
  if (kind === 'image' && same >= limits.images) return { refusal: 'canvas.video.limitImages', values: { count: limits.images } }
  if (kind === 'video' && same >= limits.videos) return { refusal: limits.videos ? 'canvas.video.limitVideos' : 'canvas.video.noVideos', values: { count: limits.videos } }
  if (kind === 'audio' && same >= limits.audios) return { refusal: limits.audios ? 'canvas.video.limitAudios' : 'canvas.video.noAudios', values: { count: limits.audios } }
  return { mode: 'reference' }
}
// The kinds a reference-mode node sends as files.
const MEDIA = ['image', 'video', 'audio']
// The frames a model's 首尾帧 has: both, or the first alone.
export const frameNames = limits => limits?.images === 1 || limits?.last === 'unsupported' ? ['first'] : ['first', 'last']
// A video's shape as height over width: its own size, else the ratio it was asked for, else 16:9.
export function videoAspect(file, asked) {
  if (file?.width > 0 && file?.height > 0) return file.height / file.width
  return asked || 9 / 16
}
