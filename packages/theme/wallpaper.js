import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { APPEARANCE_GLOBAL, DEFAULT_APPEARANCE, LIMITS, PRESETS, ROUTE, UPLOAD_MAX_BYTES, presetUrl, resolveAppearance, wallpaperSelection } from './appearance.js'
import { VORA_COLORS } from './palette.js'
import { STAGE_SELECTORS } from './shell.js'

const h = React.createElement

// The wallpaper (DESIGN.md §5.5): one fixed layer behind the whole window, the image blurred once and covered by a
// veil of the shell colour; "visibility" is how much of the image the veil lets through. The window's own surfaces turn
// see-through over it: the frame and the rail paint nothing (the layer's veil is their colour), and the stage panel
// becomes a lighter glass step of the stage colour at half the veil, so it still reads as the panel above the shell.
// Everything that paints the stage (the panel, the composer seat, product pages that draw their own panel) reads
// `--vora-stage`, so re-declaring it here carries the translucency into all of them without touching their rules.
// Reduced transparency and forced colours drop the wallpaper and keep the solid shell.
const { frame, rail } = STAGE_SELECTORS
const sidebar = '[data-slot="sidebar"] > *'
const scrollFade = '[data-sidebar-scrollport] + [aria-hidden="true"]'
// The band's two panel toggles sit straight on the wallpaper, where a bright patch swallows their muted icon: each gets a
// disc of bar glass and an ink icon, no edge (DESIGN.md §5.5).
const toggles = ':root:root body :is([data-sidebar-toggle],[data-sidebar-right-expand])'
const wash = 'color-mix(in srgb, var(--vora-ink) 10%, transparent)'
const STAGE_SHARE = 0.5
const veiled = (color, percent) => `color-mix(in srgb, ${color} ${percent}%, transparent)`

export function wallpaperCss({ wallpaperVisibility, wallpaperBlur }) {
  const veil = 100 - wallpaperVisibility
  const stage = Math.round(veil * STAGE_SHARE)
  return `body{isolation:isolate}
:root:root body{--vora-stage:${veiled(VORA_COLORS.light.stage, stage)}}
:root:root body[data-ds-dark-theme]{--vora-stage:${veiled(VORA_COLORS.dark.stage, stage)}}
.dsh-theme-wallpaper{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:var(--vora-shell)}
.dsh-theme-wallpaper>i{position:absolute;inset:${-wallpaperBlur * 3}px;background:center/cover no-repeat;filter:blur(${wallpaperBlur}px);opacity:0;transition:opacity 150ms cubic-bezier(.4,0,.2,1)}
.dsh-theme-wallpaper>i[data-ready]{opacity:1}
.dsh-theme-wallpaper::after{content:"";position:absolute;inset:0;background:${veiled('var(--vora-shell)', veil)}}
:root:root body ${frame},:root:root body ${rail},:root:root body ${sidebar}{background:transparent}
:root:root body ${scrollFade}{display:none}
@media (prefers-reduced-transparency: reduce), (forced-colors: active){.dsh-theme-wallpaper{display:none}:root:root body ${frame}{background:var(--dsw-alias-bg-base)}:root:root body ${rail},:root:root body ${sidebar}{background:var(--dsw-specific-sidebar-fill)}:root:root body ${scrollFade}{display:revert}:root:root body,:root:root body[data-ds-dark-theme]{--vora-stage:initial}}
@media (prefers-reduced-transparency: no-preference) and (forced-colors: none){${toggles}{border-radius:var(--vora-radius-full,9999px);background:var(--vora-glass-bar);-webkit-backdrop-filter:var(--vora-glass-bar-filter);backdrop-filter:var(--vora-glass-bar-filter);color:var(--vora-ink)}${toggles}:hover:not(:disabled){background:linear-gradient(${wash},${wash}),var(--vora-glass-bar)}}
@media (prefers-reduced-motion: reduce){.dsh-theme-wallpaper>i{transition:none}}`
}

// The wallpaper section of the theme's settings card in the Hub; it reads only contract tokens. No focus rings
// (U-034): the tiles and buttons respond to the pointer, the radio group keeps arrow keys.
export const PANEL_CSS = `
.dsh-theme-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:12px;padding:10px 0 14px}
.dsh-theme-tile{appearance:none;display:flex;flex-direction:column;gap:6px;min-width:0;padding:0;border:0;background:none;color:var(--vora-muted);font:inherit;font-size:12px;font-weight:500;line-height:1.5;text-align:left;cursor:pointer;outline:none}
.dsh-theme-tile[aria-checked=true]{color:var(--vora-ink)}
.dsh-theme-thumb{display:grid;place-items:center;aspect-ratio:16/10;border-radius:var(--vora-radius-sm);background:var(--vora-control) center/cover no-repeat;box-shadow:inset 0 0 0 1px var(--vora-edge-inner);color:var(--vora-faint);transition:box-shadow var(--vora-duration-feedback)}
.dsh-theme-tile:hover .dsh-theme-thumb{box-shadow:inset 0 0 0 1px var(--vora-edge-rail)}
.dsh-theme-tile[aria-checked=true] .dsh-theme-tile-label::before{content:"";display:inline-block;width:9px;height:5px;margin:0 6px 3px 1px;border:solid currentColor;border-width:0 0 1.5px 1.5px;transform:rotate(-45deg)}
.dsh-theme-tile-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-theme-actions{display:flex;align-items:center;gap:8px}
.dsh-theme-error{margin:0 0 10px;color:var(--vora-error);font-size:12px;line-height:1.5}
@media (prefers-reduced-motion: reduce){.dsh-theme-thumb{transition:none}}`

export class AppearanceStore {
  constructor(initial) {
    this.listeners = new Set()
    this.state = { saved: initial?.appearance ?? DEFAULT_APPEARANCE, preview: null, uploads: initial?.uploads ?? [], busy: false, error: '' }
  }
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  snapshot = () => this.state
  set(patch) { this.state = { ...this.state, ...patch }; for (const listener of this.listeners) listener() }
  // What the page shows: the panel's live values until the Host has stored them, otherwise the saved values.
  applied() { return resolveAppearance(this.state.preview ?? this.state.saved, this.state.uploads) }
  async request(path, init) {
    const response = await fetch(ROUTE + path, init)
    const body = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(body.error || '壁纸服务不可用')
    return body
  }
  async load() {
    try { const state = await this.request('/state'); this.set({ saved: state.appearance, uploads: state.uploads, preview: null }) }
    catch (error) { console.error('[dsh-theme] state', error) }
  }
  preview(values) { if (JSON.stringify(values) !== JSON.stringify(this.state.preview)) this.set({ preview: values }) }
  commit(config) { const saved = resolveAppearance(config, this.state.uploads); if (JSON.stringify(saved) !== JSON.stringify(this.state.saved)) this.set({ saved }) }
  async mutate(run) {
    if (this.state.busy) return null
    this.set({ busy: true, error: '' })
    try { return await run() }
    catch (error) { this.set({ error: error.message }); return null }
    finally { this.set({ busy: false }) }
  }
  upload(file) {
    return this.mutate(async () => {
      if (file.size > UPLOAD_MAX_BYTES) throw new Error('图片超过 20 MB')
      const body = await this.request('/wallpapers', { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file })
      this.set({ uploads: body.uploads })
      return body.upload.id
    })
  }
  remove(id) {
    return this.mutate(async () => { this.set({ uploads: (await this.request('/wallpapers/' + id, { method: 'DELETE' })).uploads }); return id })
  }
}

function WallpaperGallery({ value, options, onChange }) {
  const buttons = useRef([])
  const selected = Math.max(0, options.findIndex(option => option.value === value))
  const move = (index, delta) => {
    const next = (index + delta + options.length) % options.length
    onChange(options[next].value); buttons.current[next]?.focus()
  }
  return h('div', { className: 'dsh-theme-gallery', role: 'radiogroup', 'aria-label': '壁纸' },
    options.map((option, index) => h('button', {
      key: option.value, ref: node => { buttons.current[index] = node }, type: 'button', role: 'radio', className: 'dsh-theme-tile',
      'aria-checked': index === selected && option.value === value, tabIndex: index === selected ? 0 : -1, onClick: () => onChange(option.value),
      onKeyDown: event => {
        const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, KeyD: 1, KeyS: 1, KeyA: -1, KeyW: -1 }[event.key.startsWith('Arrow') ? event.key : event.code]
        if (delta && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) { event.preventDefault(); move(index, delta) }
      },
    },
    h('span', { className: 'dsh-theme-thumb', 'aria-hidden': true, style: option.fill ? { backgroundImage: option.fill } : option.url ? { backgroundImage: `url(${JSON.stringify(option.url)})` } : undefined }, option.fill || option.url ? null : '无'),
    h('span', { className: 'dsh-theme-tile-label' }, option.label))))
}

export function createPanel(store) {
  return function ThemePanel({ plugin, draft, setField, save, ui }) {
    const state = useSyncExternalStore(store.subscribe, store.snapshot)
    const [confirming, setConfirming] = useState(false)
    const fileInput = useRef(null)
    const values = { wallpaper: draft.wallpaper, wallpaperVisibility: Number(draft.wallpaperVisibility), wallpaperBlur: Number(draft.wallpaperBlur) }
    const valuesKey = JSON.stringify(values)
    useEffect(() => { store.preview(JSON.parse(valuesKey)) }, [valuesKey])
    // Settings save as they change; on closing, keep showing the values until the last save lands, then read them back.
    useEffect(() => () => { save().catch(() => {}).finally(() => store.load()) }, [])
    useEffect(() => { store.commit(plugin.config) }, [plugin.revision])
    useEffect(() => { setConfirming(false) }, [draft.wallpaper])
    useEffect(() => {
      if (!confirming) return undefined
      const timer = setTimeout(() => setConfirming(false), 4000)
      return () => clearTimeout(timer)
    }, [confirming])
    const shown = resolveAppearance(values, state.uploads)
    const options = [
      { value: 'none', label: '无' },
      ...PRESETS.map(preset => ({ value: 'preset:' + preset.id, label: preset.label, url: presetUrl(preset, 'thumb') })),
      ...state.uploads.map((upload, index) => ({ value: 'custom:' + upload.id, label: `壁纸 ${index + 1}`, url: upload.url })),
    ]
    const custom = shown.wallpaper.startsWith('custom:') ? shown.wallpaper.slice(7) : null
    const choose = async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      const id = await store.upload(file)
      if (id) setField('wallpaper', 'custom:' + id)
    }
    const remove = async () => {
      if (!confirming) { setConfirming(true); return }
      setConfirming(false)
      if (await store.remove(custom)) setField('wallpaper', 'none')
    }
    const off = shown.wallpaper === 'none'
    return h(React.Fragment, null,
      h(ui.Section, {
        title: '壁纸',
        help: '可以直接选内置壁纸，也可以上传自己的：支持 PNG、JPEG、WebP，单张不超过 20 MB，只保存在这台设备上。导航与页面共用一张壁纸。',
        actions: h('div', { className: 'dsh-theme-actions' },
          custom ? h(ui.Button, { variant: 'danger', disabled: state.busy, onClick: remove }, confirming ? '确认删除' : '删除此壁纸') : null,
          h(ui.Button, { disabled: state.busy, onClick: () => fileInput.current?.click() }, state.busy ? '处理中…' : '上传壁纸')),
      },
      h('input', { ref: fileInput, type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onChange: choose }),
      h(WallpaperGallery, { value: shown.wallpaper, options, onChange: next => setField('wallpaper', next) }),
      state.error ? h('p', { className: 'dsh-theme-error', role: 'alert' }, state.error) : null),
      h(ui.Row, { label: '背景不透明度', help: '盖在壁纸上的那层底色。0% 完全透出壁纸，100% 是实色。' },
        h(ui.Range, { label: '背景不透明度', unit: '%', min: 0, max: 100, step: 1, value: 100 - shown.wallpaperVisibility, disabled: off, onChange: next => setField('wallpaperVisibility', 100 - next) })),
      h(ui.Row, { label: '壁纸模糊', help: '只模糊壁纸图像，0 为不模糊。' },
        h(ui.Range, { label: '壁纸模糊', unit: 'px', min: LIMITS.wallpaperBlur.min, max: LIMITS.wallpaperBlur.max, step: 1, value: shown.wallpaperBlur, disabled: off, onChange: next => setField('wallpaperBlur', next) })))
  }
}

// Paints one appearance and repaints only what changed; the image fades in after it decodes, so switching never
// flashes an empty layer.
export function createWallpaperRenderer(styleElement) {
  const style = styleElement('wallpaper', '')
  let layer = null, image = null, lastUrl = null
  const render = (appearance, url) => {
    style.textContent = url ? wallpaperCss(appearance) : ''
    if (url && !layer) {
      layer = document.createElement('div')
      layer.className = 'dsh-theme-wallpaper'
      layer.setAttribute('aria-hidden', 'true')
      document.body.prepend(layer)
    }
    if (url === lastUrl) return
    image?.remove(); image = null
    if (url) {
      const next = document.createElement('i')
      next.style.backgroundImage = `url(${JSON.stringify(url)})`
      layer.append(next)
      image = next
      const probe = new Image()
      probe.onload = () => { if (image === next) next.dataset.ready = '' }
      probe.onerror = () => console.error('[dsh-theme] wallpaper failed to load', url)
      probe.src = url
    } else { layer?.remove(); layer = null }
    lastUrl = url
  }
  const dispose = () => { style.remove(); layer?.remove() }
  return { render, dispose }
}

export function mountWallpaper(ctx, styleElement) {
  const store = new AppearanceStore(globalThis[APPEARANCE_GLOBAL])
  ctx.effect(() => {
    const panel = styleElement('panel', PANEL_CSS)
    const renderer = createWallpaperRenderer(styleElement)
    const paint = () => { const appearance = store.applied(); renderer.render(appearance, wallpaperSelection(appearance.wallpaper, store.state.uploads)) }
    paint()
    const unsubscribe = store.subscribe(paint)
    void store.load()
    return () => { unsubscribe(); renderer.dispose(); panel.remove() }
  }, 'dsh-theme: wallpaper')
  return store
}
