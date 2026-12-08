import { ACTION_IDS } from './model-manifest.js'
import { DEFAULT_SKIN_ID, skinOf } from './skins.js'

const KEY = 'eva-immersive-view-v1'
export const DEFAULT_VIEW = Object.freeze({ x: 0, y: 0, scale: 1, tracking: true, motion: true, theme: 'light', action: 'idle', model: DEFAULT_SKIN_ID })
export function normalizeView(value) {
  const v = value && typeof value === 'object' ? value : {}
  const range = (key, min, max) => Number.isFinite(v[key]) ? Math.max(min, Math.min(max, v[key])) : DEFAULT_VIEW[key]
  return { x: range('x', -45, 45), y: range('y', -40, 40), scale: range('scale', .5, 1.8), tracking: v.tracking !== false, motion: v.motion !== false, theme: v.theme === 'dark' ? 'dark' : 'light', action: ACTION_IDS.includes(v.action) ? v.action : 'idle', model: skinOf(v.model).id }
}
export function loadView(storage = localStorage) {
  try {
    const raw = storage.getItem(KEY), value = normalizeView(JSON.parse(raw))
    if (raw !== null && raw !== JSON.stringify(value)) saveView(value, storage)
    return value
  } catch { return { ...DEFAULT_VIEW } }
}
export function saveView(view, storage = localStorage) {
  try { storage.setItem(KEY, JSON.stringify(normalizeView(view))) } catch { /* The stage still works with storage disabled. */ }
}
