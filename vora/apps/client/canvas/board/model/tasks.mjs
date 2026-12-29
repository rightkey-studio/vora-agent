/** What generation and image tool runs say, and which result a node shows. */
import { draftParameters } from './models.mjs'
import { asPicture, isToolType } from './nodes.mjs'

export const isVideoFile = file => String(file?.content_type || '').startsWith('video/')

export const activeStatuses = new Set(['queued', 'running', 'saving'])
// Generation tasks a canvas has read, shared by its generation nodes. A task is fetched until it is
// known and settled (pendingTasks). A generation node shows its tasks' images itself: they
// are read from the task records and never copied into the canvas.
export function pendingTasks(ids, known) {
  return ids.filter(id => !known.has(id) || activeStatuses.has(known.get(id).status))
}
// The shape a task asked for, as height over width: an explicit aspect ratio ("2:3") or pixel size
// ("1024x1536") from its parameters, aspect_ratio first. "auto" or nothing set gives none, so a running
// card takes the asked-for shape at once without guessing one the user never chose.
export function taskAspect(task) {
  const params = draftParameters(task?.input)
  for (const key of ['aspect_ratio', 'size']) {
    const match = /^(\d+(?:\.\d+)?)\s*[:x×]\s*(\d+(?:\.\d+)?)$/i.exec(params[key] || '')
    if (match && Number(match[1]) > 0 && Number(match[2]) > 0) return Number(match[2]) / Number(match[1])
  }
  return null
}
// How many pixels wide a task's picture will come back, from what it asked for, so a node drawn by
// resolution keeps one size from the draft to the result: a pixel size ("1024x1536") gives
// its width; a resolution tier gives about that tier's square in area at the asked ratio (2K at 1:1 is
// 2048 wide, at 3:4 about 1774; Seedream returned 1728), and a video's "720p" its shorter side. Null when
// it asked for neither; the picture's own width counts once it is back.
export function requestedWidth(task) {
  const params = draftParameters(task?.input)
  const size = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(params.size || '')
  if (size && Number(size[1]) > 0) return Number(size[1])
  const aspect = taskAspect(task) || 1
  const tier = /^(\d+(?:\.\d+)?)\s*k$/i.exec(params.resolution || '')
  if (tier && Number(tier[1]) > 0) return Math.round(Number(tier[1]) * 1024 / Math.sqrt(aspect))
  const lines = /^(\d+)\s*p$/i.exec(params.resolution || '')
  if (lines && Number(lines[1]) > 0) return Math.round(aspect <= 1 ? Number(lines[1]) / aspect : Number(lines[1]))
  return null
}
// Stores what a read returned; says whether the task has just finished while it was being watched.
export function recordTask(known, task) {
  const before = known.get(task.generation_id)
  known.set(task.generation_id, task)
  return task.status === 'succeeded' && Boolean(before) && activeStatuses.has(before.status)
}
export function mainResult(tasks = [], selected) {
  const done = tasks.filter(task => task?.status === 'succeeded' && task.images?.length)
  for (const task of done) {
    const image = selected && task.images.find(item => item.file_id === selected)
    if (image) return { task, image }
  }
  const task = done.at(-1)
  return task ? { task, image: task.images[0] } : null
}
// Each image of a generation is its own upstream request: a generation of N images can come
// back partly, succeeded with the images that came and `failures` for the slots that did not. A failed
// slot is open until one of the node's tasks retries it (retry_of + retry_slot); a retried slot is shown
// by that retry's own record instead.
export function openFailures(task, tasks = []) {
  const retried = new Set(tasks.filter(item => item?.retry_of === task?.generation_id && item.retry_slot !== undefined && item.retry_slot !== null).map(item => item.retry_slot))
  return task?.status === 'succeeded' ? (task.failures || []).filter(failure => !retried.has(failure.slot)) : []
}
export const resultCount = (tasks = []) => tasks.reduce((sum, task) => sum + (task?.status === 'succeeded' ? task.images?.length || 0 : 0), 0)
// A text record's answer: what the model wrote, '' while it runs or when it failed.
export const taskText = task => task?.status === 'succeeded' && typeof task.text === 'string' ? task.text : ''

// A material reference as the tools take it: { kind: 'generation' | 'upload', id }.
export const sourceRef = asset => asset && (asset.kind === 'generation' || asset.kind === 'upload') && asset.id ? { kind: asset.kind, id: asset.id } : null

// The run a node shows: its newest succeeded one. Its result is an upload material.
export function toolResult(tasks) {
  const task = [...(tasks || [])].reverse().find(item => item.status === 'succeeded' && item.result?.id)
  return task ? { task, asset: { kind: 'upload', id: task.result.id }, width: task.output_width, height: task.output_height } : null
}

/*
 * The picture a node passes on, with its size when known: a media node's own file, a generation node's
 * main result, a tool node's newest result. Null for anything that is not a still picture the tools can
 * read (a text, a video, an audio file, a GIF, a subject's reference item, a node with no result yet).
 */
export function nodePicture(card) {
  const node = asPicture(card)
  if (!node) return null
  if (isToolType(node.type)) { const result = toolResult(node.data?.tasks); return result ? { asset: result.asset, width: result.width, height: result.height, name: node.data?.title || '' } : null }
  if (node.type === 'generate') {
    const main = mainResult(node.data?.tasks, node.data?.selected)
    if (!main || isVideoFile(main.image) || main.image.content_type === 'image/gif') return null
    return { asset: { kind: 'generation', id: main.image.file_id, generation_id: main.task.generation_id }, width: main.image.width, height: main.image.height, name: node.data?.title || '' }
  }
  if (node.type === 'media' && node.data?.asset && !node.data.video && !node.data.audio && !node.data.gif && sourceRef(node.data.asset)) {
    return { asset: node.data.asset, width: node.data.width, height: node.data.height, name: node.data.title || '' }
  }
  return null
}

// Whether `target` (a tool node) may take a link from `source` given the edges in hand: a tool node holds
// one input, and only from a node that shows a still picture (or will: a generation node). Returns the
// message key of the refusal, or ''.
export function toolLinkRefusal(target, source, edges) {
  if (!isToolType(target?.type)) return ''
  if (edges.some(edge => edge.target === target.id)) return 'tool.link.one'
  const still = source?.type === 'generate' || isToolType(source?.type) || (source?.type === 'media' && !source.data?.video && !source.data?.audio && !source.data?.gif)
  return still ? '' : 'tool.link.picture'
}
