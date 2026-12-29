/** 画布 operations: the user's cloud projects, canvases and assets. Field names are fixed here; Vora checks ownership. */
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const shape = (required = {}, optional = {}) => {
  const fields = { ...required, ...optional }
  return value => record(value) && Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(fields, key) && fields[key](value[key]))
}
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/u.test(value)
const name = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100 && !value.includes('\0')
const keyword = value => typeof value === 'string' && value.length <= 100 && !value.includes('\0')
const cursor = value => typeof value === 'string' && /^[\w=+/-]{1,512}$/u.test(value)
const choice = (...values) => value => values.includes(value)
const flag = value => typeof value === 'boolean'
const mark = value => typeof value === 'string' && value.length > 0 && value.length <= 128 && !value.includes('\0')
const marks = value => Array.isArray(value) && value.length <= 10_000 && value.every(id)
const words = limit => value => typeof value === 'string' && value.length <= limit
const revision = value => Number.isSafeInteger(value) && value >= 0
const operations = value => Array.isArray(value) && value.length > 0 && value.every(item => record(item) && typeof item.op === 'string')
const settings = value => record(value) && Object.keys(value).length <= 100 && Object.values(value).every(words(4000))
const some = (limit, check) => value => Array.isArray(value) && value.length <= limit && value.every(check)
const count = limit => value => Number.isInteger(value) && value >= 0 && value <= limit
const viewport = shape({ x: Number.isFinite, y: Number.isFinite, zoom: value => Number.isFinite(value) && value > 0 })
const caseKind = choice('image', 'video')
const stream = shape({ streamId: value => typeof value === 'string' && /^[a-f0-9]{32}$/u.test(value) })

/** Picture widths Vora scales to. Every other size is the original file. */
export const pictureWidths = [256, 512, 1024, 2048, 4096]
const width = value => pictureWidths.includes(value)

/** What the cloud keeps, by the name storage gives it. */
export const mediaKinds = { 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/gif': 'gif', 'video/mp4': 'video', 'video/quicktime': 'video', 'video/webm': 'video',
  'audio/mpeg': 'audio', 'audio/wav': 'audio', 'audio/ogg': 'audio', 'audio/mp4': 'audio', 'audio/aac': 'audio', 'audio/flac': 'audio' }
/** The largest file storage takes, and the largest piece of one a page hands over at a time. */
export const FILE_LIMIT = 5 * 2 ** 30
export const PIECE = 2 ** 20
const between = (least, most) => value => Number.isSafeInteger(value) && value >= least && value <= most
const material = { kind: choice('upload', 'generation', 'text'), id }
const original = value => { const found = readPictureSource(value); return found !== null && found.width === null }

const picture = /^\/canvas-media\/(upload|generation|character|case)\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})\/(256|512|1024|2048|4096|file)$/u

/**
 * Where a page shows a cloud picture or video. The address names the file for good; the Host signs and reads it.
 * @param {{ kind: string, id: string, file: string, video?: boolean }} asset Asset of a canvas operation's result.
 * @param {number} [size] One of `pictureWidths`; videos and omitted sizes give the original file.
 * @returns {string} Same-origin path.
 */
export function pictureSource(asset, size) {
  return ['/canvas-media', asset.kind, asset.id, asset.file, size && !asset.video ? size : 'file'].join('/')
}

/**
 * @param {string} path Requested media path.
 * @returns {{ kind: string, id: string, file: string, width: number | null } | null} The file named, or null.
 */
export function readPictureSource(path) {
  const match = typeof path === 'string' ? picture.exec(path) : null
  return match && { kind: match[1], id: match[2], file: match[3], width: match[4] === 'file' ? null : Number(match[4]) }
}

const videoMode = choice('reference', 'frames', 'edit')
/** Files of a generation. For a video each says what it is there. */
const inputs = some(100, shape({ kind: choice('upload', 'generation'), id }, { generationId: id, role: choice('first_frame', 'last_frame', 'edit_video', 'reference_image', 'reference_video', 'reference_audio') }))

const stored = shape({ kind: choice('upload', 'generation'), id })

export const canvasOperations = {
  'canvas/projects/list': shape(),
  'canvas/projects/create': shape({ clientToken: id, name, canvasName: name }),
  'canvas/projects/rename': shape({ projectId: id, name }),
  'canvas/canvases/list': shape({ projectId: id }),
  'canvas/canvases/create': shape({ projectId: id, clientToken: id, name }),
  'canvas/canvases/rename': shape({ canvasId: id, name }),
  'canvas/canvases/delete': shape({ canvasId: id }),
  'canvas/canvases/preview': shape({ canvasId: id, width }),
  'canvas/share/read': shape({ canvasId: id }),
  'canvas/share/set': shape({ canvasId: id, on: flag, prompt: flag, download: flag, clone: flag }),
  'canvas/board/read': shape({ canvasId: id }),
  'canvas/board/commit': shape({ canvasId: id, ops: operations }, { viewport }),
  'canvas/board/history': shape({ canvasId: id, history: words(256 * 1024) }),
  'canvas/board/results': shape({}, { generations: marks, tasks: marks }),
  'canvas/board/models': shape(),
  'canvas/board/text': shape({ canvasId: id, nodeId: mark, title: name, body: words(20_000) }),
  'canvas/board/follow': shape({ canvasId: id, after: revision }),
  'canvas/board/unfollow': shape({ canvasId: id }),
  'canvas/board/settled': shape(),
  'canvas/board/quote': shape({ model: mark, parameters: settings }, { references: count(100), mode: videoMode, inputs }),
  'canvas/board/generate': shape({ canvasId: id, projectId: id, nodeId: mark, clientToken: id, model: mark, prompt: words(200_000), parameters: settings, inputs }, { mode: videoMode }),
  'canvas/board/retry': shape({ generationId: id, slot: count(100), clientToken: id }),
  'canvas/board/tools': shape(),
  'canvas/board/tool-quote': shape({ tool: mark, source: stored, parameters: settings }),
  'canvas/board/tool-run': shape({ canvasId: id, projectId: id, nodeId: mark, clientToken: id, tool: mark, source: stored, parameters: settings }),
  'canvas/board/room': shape(),
  'canvas/board/facts': shape({ files: some(100, stored) }),
  'canvas/uploads/start': shape({ name: words(255), type: value => Object.hasOwn(mediaKinds, value), size: between(1, FILE_LIMIT) }, { width: between(1, 1e6), height: between(1, 1e6), durationMs: between(1, 86_400_000) }),
  'canvas/uploads/send': shape({ uploadId: id, bytes: value => ArrayBuffer.isView(value) && value.byteLength > 0 && value.byteLength <= PIECE }),
  'canvas/uploads/finish': shape({ uploadId: id }),
  'canvas/uploads/cancel': shape({ uploadId: id }),
  'canvas/files/save': shape({ transferId: id, path: original, name: words(255) }),
  'canvas/files/pack': shape({ transferId: id, files: value => value?.length > 0 && some(2000, shape({ path: original, name: words(255) }))(value), name: words(255) }),
  'canvas/files/copy': shape({ words: words(20_000), bytes: value => ArrayBuffer.isView(value) && value.byteLength > 0 && value.byteLength <= 2 ** 28 }),
  'canvas/files/read': shape(material),
  'canvas/files/favorite': shape({ ...material, on: flag }),
  'canvas/files/list': shape({}, { type: choice('image', 'gif', 'video', 'audio', 'text'), projectId: id, keyword, cursor }),
  'canvas/texts/read': shape({ textId: id }),
  'canvas/folders/list': shape(),
  'canvas/folders/items': shape({ folderId: id }, { cursor }),
  'canvas/folders/create': shape({ clientToken: id, name }, { parentId: id }),
  'canvas/folders/put': shape({ folderId: id, ...material, on: flag }),
  'canvas/subjects/list': shape({}, { type: choice('character', 'scene', 'prop', 'style'), keyword, cursor }),
  'canvas/subjects/read': shape({ subjectId: id }),
  'canvas/cases/list': shape({ kind: caseKind }, { industry: id, keyword, favorites: flag, cursor }),
  'canvas/cases/industries': shape({ kind: caseKind }, { keyword, favorites: flag }),
  'canvas/cases/like': shape({ caseId: id, on: flag }),
  'canvas/cases/favorite': shape({ caseId: id, on: flag }),
  'canvas/media/open': shape({ path: value => readPictureSource(value) !== null },
    { range: value => typeof value === 'string' && /^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/u.test(value) }),
  'canvas/media/read': stream,
  'canvas/media/close': stream,
}

export const canvasExamples = {
  'canvas/projects/list': {},
  'canvas/projects/create': { clientToken: 'token', name: '未命名项目', canvasName: '画布 1' },
  'canvas/projects/rename': { projectId: 'p1', name: '夏季大片' },
  'canvas/canvases/list': { projectId: 'p1' },
  'canvas/canvases/create': { projectId: 'p1', clientToken: 'token', name: '画布 2' },
  'canvas/canvases/rename': { canvasId: 'c1', name: '主视觉' },
  'canvas/canvases/delete': { canvasId: 'c1' },
  'canvas/canvases/preview': { canvasId: 'c1', width: 512 },
  'canvas/share/read': { canvasId: 'c1' },
  'canvas/share/set': { canvasId: 'c1', on: true, prompt: true, download: false, clone: true },
  'canvas/board/read': { canvasId: 'c1' },
  'canvas/board/commit': { canvasId: 'c1', ops: [{ op: 'remove_node', node_id: 'n1' }], viewport: { x: 0, y: 0, zoom: 1 } },
  'canvas/board/history': { canvasId: 'c1', history: '' },
  'canvas/board/results': { generations: ['g1'], tasks: ['t1'] },
  'canvas/board/models': {},
  'canvas/board/text': { canvasId: 'c1', nodeId: 'n1', title: '文本', body: '' },
  'canvas/board/follow': { canvasId: 'c1', after: 4 },
  'canvas/board/unfollow': { canvasId: 'c1' },
  'canvas/board/settled': {},
  'canvas/board/quote': { model: 'image-1', parameters: { n: '2' }, references: 1 },
  'canvas/board/generate': { canvasId: 'c1', projectId: 'p1', nodeId: 'n1', clientToken: 'token', model: 'image-1', prompt: '一只猫', parameters: { n: '1' }, inputs: [{ kind: 'generation', id: 'f1', generationId: 'g1', role: 'reference_video' }], mode: 'reference' },
  'canvas/board/retry': { generationId: 'g1', slot: 0, clientToken: 'token' },
  'canvas/board/tools': {},
  'canvas/board/tool-quote': { tool: 'upscale', source: { kind: 'upload', id: 'u1' }, parameters: { factor: '2' } },
  'canvas/board/tool-run': { canvasId: 'c1', projectId: 'p1', nodeId: 'n1', clientToken: 'token', tool: 'upscale', source: { kind: 'generation', id: 'f1' }, parameters: { factor: '2' } },
  'canvas/board/room': {},
  'canvas/board/facts': { files: [{ kind: 'upload', id: 'u1' }] },
  'canvas/uploads/start': { name: '侧光.png', type: 'image/png', size: 3, width: 1, height: 1 },
  'canvas/uploads/send': { uploadId: 'u1', bytes: new Uint8Array([1, 2, 3]) },
  'canvas/uploads/finish': { uploadId: 'u1' },
  'canvas/uploads/cancel': { uploadId: 'u1' },
  'canvas/files/save': { transferId: 't1', path: '/canvas-media/upload/u1/u1/file', name: '侧光' },
  'canvas/files/pack': { transferId: 't1', files: [{ path: '/canvas-media/upload/u1/u1/file', name: '侧光' }], name: '夏季大片' },
  'canvas/files/copy': { words: '侧光', bytes: new Uint8Array([1]) },
  'canvas/files/read': { kind: 'upload', id: 'u1' },
  'canvas/files/favorite': { kind: 'upload', id: 'u1', on: true },
  'canvas/files/list': { type: 'image', keyword: '侧光' },
  'canvas/texts/read': { textId: 't1' },
  'canvas/folders/list': {},
  'canvas/folders/items': { folderId: 'f1' },
  'canvas/folders/create': { clientToken: 'token', name: '参考', parentId: 'f1' },
  'canvas/folders/put': { folderId: 'f1', kind: 'upload', id: 'u1', on: true },
  'canvas/subjects/list': { type: 'character' },
  'canvas/subjects/read': { subjectId: 's1' },
  'canvas/cases/list': { kind: 'image', industry: 'ecommerce', favorites: true, cursor: '2' },
  'canvas/cases/industries': { kind: 'video', keyword: '香水' },
  'canvas/cases/like': { caseId: 'k1', on: true },
  'canvas/cases/favorite': { caseId: 'k1', on: false },
  'canvas/media/open': { path: '/canvas-media/upload/u1/u1/512' },
  'canvas/media/read': { streamId: 'a'.repeat(32) },
  'canvas/media/close': { streamId: 'a'.repeat(32) },
}
