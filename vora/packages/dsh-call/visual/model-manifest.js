import { DIRECTIONS } from './follow-engine.js'

export const ACTION_IDS = Object.freeze(['idle', 'talk', 'smile', 'angry', 'sad', 'happy', 'acknowledge', 'question'])
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value)
const resource = value => typeof value === 'string' && value.length <= 256 && value.endsWith('.png') && !/[\\:%?#]/.test(value) && value.split('/').every(part => part && !part.startsWith('.'))
function requireField(valid, field) { if (!valid) throw Error(`角色配置无效：${field}。请检查插件资源后重新加载。`) }
function atlas(entry, field) {
  requireField(object(entry) && resource(entry.file), field + '.file')
  requireField(typeof entry.sha256 === 'string' && /^[a-f0-9]{64}$/.test(entry.sha256), field + '.sha256')
}
const SKIN_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const COLOR = /^#[0-9a-f]{6}$/i
const PALETTE = ['accent', 'night', 'environment', 'secondary']

// What every skin says about itself, whatever draws it: who it is in the menus, the
// colours the scene takes from it, and the picture that stands for it.
function validateIdentity(value) {
  requireField(object(value) && value.version === 2, 'manifest')
  requireField(typeof value.id === 'string' && SKIN_ID.test(value.id), 'id')
  for (const field of ['name', 'shortName', 'description', 'credit']) requireField(text(value[field]), field)
  requireField(object(value.palette) && PALETTE.every(key => typeof value.palette[key] === 'string' && COLOR.test(value.palette[key])), 'palette')
  atlas(value.preview, 'preview')
  requireField(Number.isInteger(value.preview.width) && value.preview.width >= 64 && value.preview.width <= 512 && value.preview.height === value.preview.width, 'preview.size')
}

// How a skin is drawn, by the `type` its manifest names. A new way of drawing (a looped
// video, a single picture) is a new entry here and a stage for it in the renderer.
const RENDERERS = { sprite: validateSprite }

export function validateModelManifest(value) {
  validateIdentity(value)
  requireField(Object.hasOwn(RENDERERS, value.type), 'type')
  RENDERERS[value.type](value)
  return value
}

function validateSprite(value) {
  atlas(value.illustration, 'illustration')
  requireField(value.illustration.width === 1024 && value.illustration.height === 1536, 'illustration.size')
  requireField(typeof value.smoothing === 'boolean', 'smoothing')
  const layout = value.layout
  requireField(object(layout) && layout.columns === 4 && layout.rows === 4 && Number.isInteger(layout.frameWidth) && layout.frameWidth >= 64 && layout.frameWidth <= 2048 && Number.isInteger(layout.frameHeight) && layout.frameHeight >= 64 && layout.frameHeight <= 2048 && layout.frameOrder === 'row-major', 'layout')
  requireField(Array.isArray(layout.anchor) && layout.anchor.length === 2 && layout.anchor.every(Number.isFinite) && layout.anchor[0] >= 0 && layout.anchor[0] <= layout.frameWidth && layout.anchor[1] >= 0 && layout.anchor[1] <= layout.frameHeight, 'layout.anchor')
  requireField(Array.isArray(value.actions) && value.actions.length === ACTION_IDS.length, 'actions')
  requireField(new Set(value.actions.map(entry => entry?.id)).size === ACTION_IDS.length, 'actions.id')
  for (const entry of value.actions) {
    atlas(entry, 'actions')
    requireField(ACTION_IDS.includes(entry.id) && text(entry.label), 'actions.id/label')
    requireField(Number.isFinite(entry.fps) && entry.fps >= 1 && entry.fps <= 30, 'actions.fps')
  }
  requireField(Array.isArray(value.directions) && value.directions.length === DIRECTIONS.length, 'directions')
  requireField(new Set(value.directions.map(entry => entry?.id)).size === DIRECTIONS.length, 'directions.id')
  for (const entry of value.directions) {
    atlas(entry, 'directions')
    const direction = DIRECTIONS.find(item => item.id === entry.id)
    requireField(direction && text(entry.label) && Array.isArray(entry.coordinate) && entry.coordinate.length === 2 && entry.coordinate[0] * 2 === direction.x && entry.coordinate[1] * 2 === direction.y, 'directions.coordinate')
  }
  atlas(value.transitions, 'transitions')
  const expected = new Set()
  for (const a of DIRECTIONS) for (const b of DIRECTIONS) if (a !== b && Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)) === 2) expected.add([(a.x+b.x)/4,(a.y+b.y)/4].join(','))
  const coordinates = value.transitions.coordinates
  requireField(Array.isArray(coordinates) && coordinates.length === expected.size, 'transitions.coordinates')
  for (const point of coordinates) requireField(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && expected.delete(point.join(',')), 'transitions.coordinate')
  requireField(expected.size === 0, 'transitions.coverage')
  requireField(Array.isArray(value.frameDurations) && value.frameDurations.length === 16 && value.frameDurations.every(ms => Number.isFinite(ms) && ms >= 20 && ms <= 2000), 'frameDurations')
  requireField(Number.isFinite(value.transitionMs) && value.transitionMs >= 50 && value.transitionMs <= 1000, 'transitionMs')
  const files = new Map()
  for (const entry of [...value.actions, ...value.directions, value.transitions]) {
    requireField(!files.has(entry.file) || files.get(entry.file) === entry.sha256, 'resource.hash')
    files.set(entry.file, entry.sha256)
  }
}
