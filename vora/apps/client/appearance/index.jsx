/** Desktop appearance uses the Vora wallpaper gallery and Hub panel controls. */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { RadioGroup } from 'radix-ui'
import { ComputerIcon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { art, PANEL_CSS, WallpaperGallery } from 'vora-appearance:gallery'
import { PANEL_UI, SETTINGS_CSS, Switch } from 'vora-preferences:controls'
import { DEFAULT_APPEARANCE, PRESETS } from '../../../packages/theme/appearance.js'
import { change, loadAppearance, remove, snapshot, subscribe, upload } from './store.mjs'
import { applyPalette, contrast, defaults, hex, readPalettes } from './palette.mjs'
import './appearance.css'

const labels = {
  zh: {
    theme: '外观', light: '浅色', dark: '深色', system: '跟随系统', font: '通用文本大小', help: '适用于界面和会话，默认 13 px',
    palette: '配色', background: '背景色', foreground: '前景色', accent: '强调色', picker: '选择', restore: '重置',
    warning: '前景色和背景色对比度较低，文字可能难以辨认。', invalid: '请输入六位十六进制颜色，例如 #181818',
    title: 'Vora 主题', hint: '关闭后隐藏壁纸，保留当前设置', reset: '恢复默认', wallpaper: '壁纸',
    tip: '支持 PNG、JPEG 和 WebP，每张不超过 20 MB。图片仅保存在本机。', upload: '上传壁纸', remove: '删除此壁纸',
    confirm: '确认删除', none: '无', opacity: '背景不透明度', blur: '壁纸模糊', reduced: '减少动态效果',
    error: '壁纸读取或保存失败，请检查图片格式和可用空间。', retry: '重新读取',
  },
  en: {
    theme: 'Appearance', light: 'Light', dark: 'Dark', system: 'System', font: 'Text size', help: 'Interface and conversation text, 13 px by default',
    palette: 'Colors', background: 'Background', foreground: 'Foreground', accent: 'Accent', picker: 'Choose ', restore: 'Reset ',
    warning: 'Low contrast between text and background may make reading difficult.', invalid: 'Enter a six-digit hex color, such as #181818',
    title: 'Vora theme', hint: 'Turn off to hide the wallpaper and keep your settings.', reset: 'Restore defaults', wallpaper: 'Wallpaper',
    tip: 'PNG, JPEG or WebP, up to 20 MB each. Stored on this device only.', upload: 'Upload wallpaper', remove: 'Delete wallpaper',
    confirm: 'Confirm deletion', none: 'None', opacity: 'Background opacity', blur: 'Wallpaper blur', reduced: 'Reduce motion',
    error: 'Could not read or save wallpaper. Check the image and available space.', retry: 'Reload',
    presets: ['Portrait', 'Coffee', 'White blazer', 'White shirt', 'Turtleneck', 'Black blazer', 'Street', 'Window', 'Tower'],
  },
}
const modes = { light: Sun03Icon, dark: Moon02Icon, system: ComputerIcon }
const { Row, Section, Range, Button } = PANEL_UI
const validSize = value => Number.isInteger(value) && value >= 12 && value <= 18
const scheme = matchMedia('(prefers-color-scheme: dark)')
const watchScheme = notify => {
  scheme.addEventListener('change', notify)
  return () => scheme.removeEventListener('change', notify)
}
function useMode(theme) {
  const system = useSyncExternalStore(watchScheme, () => scheme.matches ? 'dark' : 'light')
  return theme === 'system' ? system : theme
}

/** @returns {object} Shell-only preferences. Wallpaper content and settings belong to the theme plugin. */
export function readAppearance(data) {
  return {
    theme: Object.hasOwn(modes, data?.theme) ? data.theme : 'dark',
    reduced: data?.reduced === true,
    textSize: validSize(data?.textSize) ? data.textSize : 13,
    // Keep a previous conversation-only choice until the user sets a common size.
    fontSize: Number.isInteger(data?.fontSize) && data.fontSize >= 10 && data.fontSize <= 22 ? data.fontSize : undefined,
    palettes: readPalettes(data?.palettes),
    themeEnabled: data?.themeEnabled !== false,
    wallpaperRevision: Number.isSafeInteger(data?.wallpaperRevision) ? data.wallpaperRevision : 0,
  }
}

/** Apply shell choices independently of the lifetime of the settings dialog. */
export function useAppearance(preferences) {
  const { theme, reduced, wallpaperRevision, themeEnabled, textSize, fontSize, palettes } = preferences
  const mode = useMode(theme)
  const { config, uploads, enabled } = useSyncExternalStore(subscribe, snapshot)
  useEffect(() => {
    void loadAppearance(wallpaperRevision)
    return window.vora.subscribe(event => {
      if (event.type === 'host.status' && event.state === 'ready') void loadAppearance(wallpaperRevision)
    })
  }, [wallpaperRevision])
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = mode
    root.dataset.motion = reduced ? 'reduced' : 'system'
    root.style.setProperty('--vora-text', textSize + 'px')
    root.style.setProperty('--vora-conversation-size', (fontSize ?? textSize + 1) + 'px')
    applyPalette(root, palettes[mode])
  }, [mode, reduced, textSize, fontSize, palettes])
  useLayoutEffect(() => {
    const root = document.documentElement
    const [kind, id] = config.wallpaper.split(':')
    const url = kind === 'preset' ? art[id]?.full : uploads.find(row => row.id === id)?.url
    if (url && enabled && themeEnabled) {
      root.style.setProperty('--vora-wallpaper', 'url(' + JSON.stringify(url) + ')')
      root.style.setProperty('--vora-wallpaper-opacity', 100 - config.wallpaperVisibility + '%')
      root.style.setProperty('--vora-wallpaper-blur', config.wallpaperBlur + 'px')
      root.dataset.wallpaper = 'true'
    } else {
      delete root.dataset.wallpaper
      root.style.removeProperty('--vora-wallpaper')
    }
  }, [themeEnabled, config, uploads, enabled])
}

function FontSize({ t, size, update }) {
  const [draft, setDraft] = useState(null)
  const settle = () => {
    const value = Number(draft)
    if (draft !== null && validSize(value)) update({ textSize: value, fontSize: undefined })
    setDraft(null)
  }
  return <label className="appearance-row"><span>{t.font}<small>{t.help}</small></span>
    <span><input type="number" min={12} max={18} step={1} id="text-size" aria-label={t.font} value={draft ?? size}
      onChange={event => setDraft(event.target.value)} onBlur={settle}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} /> px</span>
  </label>
}

function ColorRow({ t, role, value, custom, changeColor }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && !hex(draft)
  const label = t[role]
  return <div className="appearance-color">
    <label htmlFor={'hex-' + role}>{label}</label>
    <div className="appearance-swatch">
      <input type="color" aria-label={t.picker + label} value={value} onChange={event => changeColor(hex(event.target.value))} />
      <input type="text" id={'hex-' + role} value={draft ?? value} spellCheck={false} autoComplete="off"
        aria-invalid={invalid} aria-describedby={invalid ? 'invalid-' + role : undefined}
        onChange={event => {
          const input = event.target.value
          setDraft(input)
          const color = hex(input)
          if (color) changeColor(color)
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
    </div>
    <button type="button" className="appearance-reset" aria-label={t.restore + label} disabled={!custom}
      onClick={() => changeColor()}>{t.restore}</button>
    {invalid && <small id={'invalid-' + role}>{t.invalid}</small>}
  </div>
}

function Palette({ t, mode, palettes, update }) {
  const custom = palettes[mode]
  const values = { ...defaults[mode], ...custom }
  const save = colors => update({ palettes: readPalettes({ ...palettes, [mode]: colors }) })
  const low = contrast(values.background, values.foreground) < 4.5
  return <section className="appearance-palette" aria-labelledby="palette-title" data-low={low}>
    <header><h3 id="palette-title">{t.palette} · {t[mode]}</h3>
      <button type="button" className="appearance-reset" disabled={!Object.keys(custom).length}
        onClick={() => save({})}>{t.reset}</button></header>
    {Object.keys(values).map(role => <ColorRow key={role} t={t} role={role} value={values[role]} custom={custom[role]}
      changeColor={color => save({ ...custom, [role]: color })} />)}
    {low && <p role="status">{t.warning}</p>}
  </section>
}

/** @returns {React.ReactElement} Theme, colors, text size, wallpaper and motion controls. */
export function Appearance({ lang, preferences, update, notify }) {
  const t = labels[lang]
  const file = useRef(null)
  const { config, uploads, ready, error, busy, enabled } = useSyncExternalStore(subscribe, snapshot)
  const { theme, textSize, palettes, themeEnabled, reduced } = preferences
  const mode = useMode(theme)
  const [confirm, setConfirm] = useState('')
  const custom = config.wallpaper.startsWith('custom:') && config.wallpaper.slice(7)
  const off = config.wallpaper === 'none'
  useEffect(() => {
    if (!confirm) return
    const timer = setTimeout(() => setConfirm(''), 4000)
    return () => clearTimeout(timer)
  }, [confirm])
  const options = [
    { value: 'none', label: t.none },
    ...PRESETS.map(({ id, label }, index) => ({ value: 'preset:' + id, label: t.presets?.[index] ?? label, url: art[id].thumb })),
    ...uploads.map(({ id, url }, index) => ({ value: 'custom:' + id, label: t.wallpaper + ' ' + (index + 1), url })),
  ]
  return <div className="dshp-section vora-appearance">
    <style>{SETTINGS_CSS + PANEL_CSS}</style>
    <div className="appearance-row">{t.theme}
      <RadioGroup.Root id="theme" aria-label={t.theme} value={theme} onValueChange={value => update({ theme: value })}>
        {Object.entries(modes).map(([value, icon]) => <RadioGroup.Item key={value} value={value}>
          <HugeiconsIcon icon={icon} size={14} aria-hidden="true" />{t[value]}
        </RadioGroup.Item>)}
      </RadioGroup.Root>
    </div>
    <FontSize t={t} size={textSize} update={update} />
    <Palette key={mode} {...{ t, mode, palettes, update }} />
    {error && <div role="alert" className="dshp-alert">{t.error} <Button onClick={() => loadAppearance()}>{t.retry}</Button></div>}
    <div className="dshp-card" data-open={themeEnabled}>
      <div className="dshp-card-header">
        <div className="dshp-card-lead"><span className="dshp-row-name">{t.title}</span><span className="dshp-card-hint">{t.hint}</span></div>
        <div className="dshp-card-trail">
          <Button disabled={!enabled || busy || Object.keys(DEFAULT_APPEARANCE).every(key => config[key] === DEFAULT_APPEARANCE[key])}
            onClick={() => change(DEFAULT_APPEARANCE)}>{t.reset}</Button>
          <Switch label={t.title} checked={themeEnabled && !!enabled} disabled={!enabled} onToggle={() => update({ themeEnabled: !themeEnabled })} />
        </div>
      </div>
      {ready && enabled && themeEnabled && <div className="dshp-card-body">
        <Section title={t.wallpaper} help={t.tip} actions={<div className="vora-theme-actions">
          {custom && <Button disabled={busy} variant="danger" onClick={() => {
            if (confirm === custom) void remove(custom)
            else setConfirm(custom)
          }}>{confirm === custom ? t.confirm : t.remove}</Button>}
          <Button disabled={busy} onClick={() => file.current.click()}>{t.upload}</Button>
        </div>}>
          <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={file} onChange={async event => {
            const image = event.target.files?.[0]
            event.target.value = ''
            if (image && !await upload(image)) notify(t.error)
          }} />
          <WallpaperGallery label={t.wallpaper} none={t.none} value={config.wallpaper} options={options}
            onChange={wallpaper => { if (!busy) { setConfirm(''); void change({ wallpaper }) } }} />
        </Section>
        <Row label={t.opacity}><Range label={t.opacity} unit="%" min={0} max={100} step={1} disabled={off}
          value={100 - config.wallpaperVisibility} onChange={value => change({ wallpaperVisibility: 100 - value })} /></Row>
        <Row label={t.blur}><Range label={t.blur} unit="px" min={0} max={40} step={1} disabled={off}
          value={config.wallpaperBlur} onChange={wallpaperBlur => change({ wallpaperBlur })} /></Row>
      </div>}
    </div>
    <div className="appearance-row">{t.reduced}
      <button id="motion-toggle" type="button" role="switch" className="dshp-switch" aria-checked={reduced} aria-label={t.reduced}
        onClick={() => update({ reduced: !reduced })}><span className="dshp-switch-track" /><span className="dshp-switch-knob" /></button>
    </div>
  </div>
}
