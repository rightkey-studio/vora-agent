/** Files between a canvas and this computer: what a canvas takes in, and what of it can be taken out. */
import { FILE_LIMIT, mediaKinds } from '../../../../../packages/client-api/canvas.mjs'
import { absolute, withMembers } from './groups.mjs'
import { present } from './marks.mjs'
import { asPicture, isToolType } from './nodes.mjs'
import { isVideoFile, mainResult, toolResult } from './tasks.mjs'

// Some systems name a sound by an older or a vendor's type, and some name no type at all.
const aliases = { 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/mp3': 'audio/mpeg', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-aac': 'audio/aac', 'audio/x-flac': 'audio/flac', 'image/jpg': 'image/jpeg' }
const extensions = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', mov: 'video/quicktime', mp4: 'video/mp4', webm: 'video/webm' }

/**
 * What a file picker offers; the extensions are for files a system knows by another type.
 * @param {string[]} [kinds] Of `image`, `gif`, `video` and `audio`. Everything a canvas takes without them.
 */
export const acceptOf = kinds => {
  const fits = type => !kinds || kinds.includes(mediaKinds[type])
  return [...Object.keys(mediaKinds).filter(fits), ...Object.keys(extensions).filter(extension => fits(extensions[extension])).map(extension => '.' + extension)].join(',')
}

/** @returns {string} The type storage keeps a file under, or '' for one it does not take. */
export function typeOf({ type = '', name = '' }) {
  const told = type.toLowerCase()
  const known = told ? aliases[told] ?? told : extensions[name.split('.').pop().toLowerCase()] ?? ''
  return Object.hasOwn(mediaKinds, known) ? known : ''
}
export const kindOf = type => mediaKinds[type] ?? ''
export const titleOf = name => name.replace(/\.[^.]+$/u, '').slice(0, 100)

/** Sorts files into those a canvas takes and those it does not. @returns {{ taken: File[], unsupported: number, large: number, empty: number }} */
export function sortFiles(files) {
  const taken = []
  const left = { unsupported: 0, large: 0, empty: 0 }
  for (const file of files) {
    if (!typeOf(file)) left.unsupported++
    else if (!file.size) left.empty++
    else if (file.size > FILE_LIMIT) left.large++
    else taken.push(file)
  }
  return { taken, ...left }
}

/**
 * The one file a node shows.
 * @returns {{ asset: { kind: string, id: string, generation_id?: string }, type: 'image' | 'gif' | 'video' | 'audio', width?: number, height?: number, durationMs?: number } | null}
 */
export function shownFile(card) {
  const node = asPicture(card)
  const data = node?.data ?? {}
  if (isToolType(node?.type)) {
    const made = toolResult(data.tasks)
    return made ? { asset: made.asset, type: 'image', width: made.width, height: made.height } : null
  }
  if (node?.type === 'generate') {
    const main = mainResult(data.tasks, data.selected)
    return main ? recordFile(main.task, main.image) : null
  }
  if (node?.type !== 'media' || !data.asset?.id || !['upload', 'generation'].includes(data.asset.kind) || data.asset.kind === 'generation' && !data.asset.generation_id) return null
  return { asset: data.asset, type: data.audio ? 'audio' : data.video ? 'video' : data.gif || data.asset.content_type === 'image/gif' ? 'gif' : 'image', width: data.width, height: data.height, durationMs: data.duration_ms }
}
/** A file of a generation, drawn like `shownFile`. */
export const recordFile = (task, image) => ({ asset: { kind: 'generation', id: image.file_id, generation_id: task.generation_id },
  type: isVideoFile(image) ? 'video' : image.content_type === 'image/gif' ? 'gif' : 'image', width: image.width, height: image.height, durationMs: image.duration_ms })

/** Rows from top to bottom, each from left to right. What starts above the middle of a row's first node stands in that row. */
function readingOrder(nodes, spots) {
  const rows = []
  for (const node of [...nodes].sort((a, b) => spots.get(a.id).y - spots.get(b.id).y || spots.get(a.id).x - spots.get(b.id).x)) {
    const row = rows.at(-1)
    if (row && spots.get(node.id).y < row.limit) row.nodes.push(node)
    else rows.push({ limit: spots.get(node.id).y + (node.measured?.height ?? 0) / 2, nodes: [node] })
  }
  return rows.flatMap(row => row.nodes.sort((a, b) => spots.get(a.id).x - spots.get(b.id).x))
}

/** The nodes among `ids`, and in the groups among them, that show a file. */
export function withFiles(nodes, ids) {
  const wanted = new Set(withMembers(nodes, ids))
  return nodes.filter(node => wanted.has(node.id) && present(node) && shownFile(node))
}
/** The same nodes as the board reads. */
export const nodesWithFiles = (nodes, ids) => readingOrder(withFiles(nodes, ids), absolute(nodes))
