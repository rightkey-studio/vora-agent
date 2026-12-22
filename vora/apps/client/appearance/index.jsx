/** Theme, text size, colors and the Vora wallpaper gallery on the shared settings rows. */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { art, PANEL_CSS, WallpaperGallery } from 'vora-appearance:gallery'
import { Button, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import { DEFAULT_APPEARANCE, PRESETS } from '../../../packages/theme/appearance.js'
import { change, loadAppearance, remove, snapshot, subscribe, upload } from './store.mjs'
import { applyPalette, contrast, defaults, hex, readPalettes } from './palette.mjs'
import './appearance.css'

const labels = {
  zh: {
    theme: '外观', light: '浅色', dark: '深色', system: '跟随系统', font: '文字大小', help: '适用于界面和会话', standard: '默认',
    palette: { light: '浅色配色', dark: '深色配色' }, background: '背景色', foreground: '前景色', accent: '强调色', picker: '选择', restore: '重置',
    warning: '前景色和背景色对比度较低，文字可能难以辨认。', invalid: '请输入六位十六进制颜色，例如 #181818',
    reset: '恢复默认', wallpaper: '壁纸',
    tip: '支持 PNG、JPEG 和 WebP，每张不超过 20 MB，仅保存在本机', upload: '上传壁纸', remove: '删除壁纸',
    confirm: '确认删除', none: '无', opacity: '背景不透明度', blur: '壁纸模糊', reduced: '减少动态效果',
    error: '壁纸读取或保存失败，请检查图片格式和可用空间。', retry: '重新读取',
  },
  en: {
    theme: 'Appearance', light: 'Light', dark: 'Dark', system: 'System', font: 'Text size', help: 'Interface and conversation text', standard: 'default',
    palette: { light: 'Light colors', dark: 'Dark colors' }, background: 'Background', foreground: 'Foreground', accent: 'Accent', picker: 'Choose ', restore: 'Reset ',
    warning: 'Low contrast between text and background may make reading difficult.', invalid: 'Enter a six-digit hex color, such as #181818',
    reset: 'Restore defaults', wallpaper: 'Wallpaper',
    tip: 'PNG, JPEG or WebP, up to 20 MB each, stored on this device only', upload: 'Upload wallpaper', remove: 'Delete wallpaper',
    confirm: 'Confirm deletion', none: 'None', opacity: 'Background opacity', blur: 'Wallpaper blur', reduced: 'Reduce motion',
    error: 'Could not read or save wallpaper. Check the image and available space.', retry: 'Reload',
    presets: ['Portrait', 'Coffee', 'White blazer', 'White shirt', 'Turtleneck', 'Black blazer', 'Street', 'Window', 'Tower'],
  },
}
const modes = ['light', 'dark', 'system']
const sizes = [12, 13, 14, 15, 16, 17, 18]
const validSize = value => sizes.includes(value)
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
    theme: modes.includes(data?.theme) ? data.theme : 'dark',
    reduced: data?.reduced === true,
    textSize: validSize(data?.textSize) ? data.textSize : 13,
    // Keep a previous conversation-only choice until the user sets a common size.
    fontSize: Number.isInteger(data?.fontSize) && data.fontSize >= 10 && data.fontSize <= 22 ? data.fontSize : undefined,
    palettes: readPalettes(data?.palettes),
    wallpaperRevision: Number.isSafeInteger(data?.wallpaperRevision) ? data.wallpaperRevision : 0,
  }
}

/** Apply shell choices independently of the lifetime of the settings dialog. */
export function useAppearance(preferences) {
  const { theme, reduced, wallpaperRevision, textSize, fontSize, palettes } = preferences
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
    if (url && enabled) {
      root.style.setProperty('--vora-wallpaper', 'url(' + JSON.stringify(url) + ')')
      root.style.setProperty('--vora-wallpaper-opacity', 100 - config.wallpaperVisibility + '%')
      root.style.setProperty('--vora-wallpaper-blur', config.wallpaperBlur + 'px')
      root.dataset.wallpaper = 'true'
    } else {
      delete root.dataset.wallpaper
      root.style.removeProperty('--vora-wallpaper')
    }
  }, [config, uploads, enabled])
}

function ColorRow({ t, role, value, custom, changeColor }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && !hex(draft)
  const label = t[role]
  return <SettingRow label={label} error={invalid && t.invalid} reset={custom && (() => changeColor())} resetLabel={t.restore + label}>
    <span className="appearance-swatch" data-invalid={invalid || undefined}>
      <Tooltip label={t.picker + label}><input type="color" aria-label={t.picker + label} value={value} onChange={event => changeColor(hex(event.target.value))} /></Tooltip>
      <input type="text" id={'hex-' + role} aria-label={label} value={draft ?? value} spellCheck={false} autoComplete="off" aria-invalid={invalid}
        onChange={event => {
          const input = event.target.value
          setDraft(input)
          const color = hex(input)
          if (color) changeColor(color)
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
    </span>
  </SettingRow>
}

function Palette({ t, mode, palettes, update }) {
  const custom = palettes[mode]
  const values = { ...defaults[mode], ...custom }
  const save = colors => update({ palettes: readPalettes({ ...palettes, [mode]: colors }) })
  const low = contrast(values.background, values.foreground) < 4.5
  return <SettingGroup className="appearance-palette" data-low={low} title={t.palette[mode]}
    action={Object.keys(custom).length > 0 && <Button id="palette-reset" variant="ghost" onClick={() => save({})}>{t.reset}</Button>}>
    {Object.keys(values).map(role => <ColorRow key={role} t={t} role={role} value={values[role]} custom={custom[role]}
      changeColor={color => save({ ...custom, [role]: color })} />)}
    {low && <p role="status">{t.warning}</p>}
  </SettingGroup>
}

/** @returns {React.ReactElement} Theme, colors, text size, wallpaper and motion controls. */
export function Appearance({ lang, preferences, update, notify }) {
  const t = labels[lang]
  const file = useRef(null)
  const { config, uploads, ready, error, busy, enabled } = useSyncExternalStore(subscribe, snapshot)
  const { theme, textSize, palettes, reduced } = preferences
  const mode = useMode(theme)
  const [confirm, setConfirm] = useState('')
  const custom = config.wallpaper.startsWith('custom:') && config.wallpaper.slice(7)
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
  const range = (key, label, unit, value, max, toConfig) => <SettingRow label={label} resetLabel={t.restore + label}
    reset={config[key] !== DEFAULT_APPEARANCE[key] && (() => change({ [key]: DEFAULT_APPEARANCE[key] }))}>
    <Slider label={label} unit={unit} min={0} max={max} value={value} onChange={next => change({ [key]: toConfig(next) })} />
  </SettingRow>
  return <div className="vora-appearance">
    <style>{PANEL_CSS}</style>
    <SettingRow label={t.theme}>
      <Segmented id="theme" label={t.theme} value={theme} options={modes.map(value => ({ value, label: t[value] }))}
        onValueChange={value => update({ theme: value })} />
    </SettingRow>
    <SettingRow label={t.font} hint={t.help}>
      <Select id="text-size" aria-label={t.font} value={String(textSize)}
        options={sizes.map(size => ({ value: String(size), label: size + ' px' + (size === 13 ? (lang === 'en' ? ` (${t.standard})` : `（${t.standard}）`) : '') }))}
        onValueChange={size => update({ textSize: Number(size), fontSize: undefined })} />
    </SettingRow>
    <SettingRow label={t.reduced}>
      <Switch id="motion-toggle" label={t.reduced} checked={reduced} onChange={next => update({ reduced: next })} />
    </SettingRow>
    <Palette key={mode} {...{ t, mode, palettes, update }} />
    <SettingGroup title={t.wallpaper} hint={t.tip} action={ready && enabled && <>
      {custom && <Button disabled={busy} variant={confirm === custom ? 'danger' : 'ghost'} onClick={() => {
        if (confirm === custom) void remove(custom)
        else setConfirm(custom)
      }}>{confirm === custom ? t.confirm : t.remove}</Button>}
      <Button disabled={busy} onClick={() => file.current.click()}>{t.upload}</Button>
    </>}>
      {error && <SettingAlert action={<Button size="sm" variant="ghost" onClick={() => loadAppearance()}>{t.retry}</Button>}>{t.error}</SettingAlert>}
      {ready && enabled && <>
        <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={file} onChange={async event => {
          const image = event.target.files?.[0]
          event.target.value = ''
          if (image && !await upload(image)) notify(t.error)
        }} />
        <WallpaperGallery label={t.wallpaper} none={t.none} value={config.wallpaper} options={options}
          onChange={wallpaper => { if (!busy) { setConfirm(''); void change({ wallpaper }) } }} />
        {config.wallpaper !== 'none' && <>
          {range('wallpaperVisibility', t.opacity, '%', 100 - config.wallpaperVisibility, 100, value => 100 - value)}
          {range('wallpaperBlur', t.blur, 'px', config.wallpaperBlur, 40, value => value)}
        </>}
      </>}
    </SettingGroup>
  </div>
}
