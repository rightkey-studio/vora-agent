/** Theme, text size, colors and the Vora wallpaper gallery on the shared settings rows. */
import { ToggleGroup } from 'radix-ui'
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { art, PANEL_CSS, WallpaperGallery } from 'vora-appearance:gallery'
import { Button, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import { Followed } from '../../../packages/ui/saving.jsx'
import { COLORS, CUSTOM_COLOR, DEFAULT_APPEARANCE, HUE_TRACK, PRESETS, colorFill, customColor, defaultVisibility, findColor, saturationTrack } from '../../../packages/theme/appearance.js'
import { seasonAt, seasonEnd } from '../../../packages/theme/season/calendar.mjs'
import { change, choose, loadAppearance, remove, snapshot, subscribe, upload } from './store.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { applyBubble, applyPalette, BUBBLES, contrast, defaults, hex, readBubble, readPalettes } from './palette.mjs'
import './appearance.css'

const labels = {
  zh: {
    theme: '外观', light: '浅色', dark: '深色', system: '跟随系统', font: '文字大小', help: '适用于界面和对话', standard: '默认',
    palette: { light: '浅色配色', dark: '深色配色' }, background: '背景色', foreground: '前景色', accent: '强调色', picker: '选择', restore: '重置',
    warning: '前景色和背景色对比度较低，文字可能难以辨认。', invalid: '请输入六位十六进制颜色，例如 #181818',
    reset: '恢复默认', wallpaper: '壁纸',
    tip: '支持 PNG、JPEG 和 WebP，每张不超过 20 MB，仅保存在本机', upload: '上传壁纸', remove: '删除壁纸',
    confirm: '确认删除', none: '无', opacity: '背景不透明度', blur: '壁纸模糊', custom: '自定义', hue: '色相', saturation: '饱和度', reduced: '减少动态效果',
    seasonal: '季节性点缀', until: date => `截至 ${date.getMonth() + 1} 月 ${date.getDate()} 日`, calm: '减少动态效果时不显示',
    error: '壁纸读取或保存失败，请检查图片格式和可用空间。', retry: '重新读取',
    bubbles: '聊天气泡', bubblesHelp: '你在伙伴私聊和群聊里的气泡', color: '颜色', bubble: '气泡颜色', said: '标题我想了几个，要看吗？', answered: '要，发来看看',
    bubbleNames: ['蓝', '绿', '紫', '粉', '橙', '灰'],
  },
  en: {
    theme: 'Appearance', light: 'Light', dark: 'Dark', system: 'System', font: 'Text size', help: 'Interface and conversation text', standard: 'default',
    palette: { light: 'Light colors', dark: 'Dark colors' }, background: 'Background', foreground: 'Foreground', accent: 'Accent', picker: 'Choose ', restore: 'Reset ',
    warning: 'Low contrast between text and background may make reading difficult.', invalid: 'Enter a six-digit hex color, such as #181818',
    reset: 'Restore defaults', wallpaper: 'Wallpaper',
    tip: 'PNG, JPEG or WebP, up to 20 MB each, stored on this device only', upload: 'Upload wallpaper', remove: 'Delete wallpaper',
    confirm: 'Confirm deletion', none: 'None', opacity: 'Background opacity', blur: 'Wallpaper blur', custom: 'Custom', hue: 'Hue', saturation: 'Saturation', reduced: 'Reduce motion',
    seasonal: 'Seasonal touches', until: date => 'Until ' + date.toLocaleDateString('en', { month: 'long', day: 'numeric' }), calm: 'Not shown while motion is reduced',
    error: 'Could not read or save wallpaper. Check the image and available space.', retry: 'Reload',
    bubbles: 'Chat bubbles', bubblesHelp: 'Your bubbles in chats with partners and in groups', color: 'Color', bubble: 'bubble color', said: 'I have a few titles. Want to see them?', answered: 'Yes, send them over',
    bubbleNames: ['Blue', 'Green', 'Purple', 'Pink', 'Orange', 'Gray'],
    colors: ['Mist', 'Pine', 'Dusk', 'Clay', 'Moss', 'Stone'],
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
    theme: modes.includes(data?.theme) ? data.theme : 'light',
    reduced: data?.reduced === true,
    seasonal: data?.seasonal !== false,
    textSize: validSize(data?.textSize) ? data.textSize : 13,
    // Keep a previous conversation-only choice until the user sets a common size.
    fontSize: Number.isInteger(data?.fontSize) && data.fontSize >= 10 && data.fontSize <= 22 ? data.fontSize : undefined,
    palettes: readPalettes(data?.palettes),
    bubble: readBubble(data?.bubble),
    wallpaperRevision: Number.isSafeInteger(data?.wallpaperRevision) ? data.wallpaperRevision : 0,
  }
}

// The app may stay open over the first or the last day of a season.
const watchDay = notify => {
  const timer = setInterval(notify, 60_000)
  return () => clearInterval(timer)
}
const useToday = () => useSyncExternalStore(watchDay, () => seasonAt(new Date()))

/** @returns {object | undefined} The calendar entry the app is decorated for, which is none while the switch is off or motion is reduced. */
export function useSeason({ seasonal, reduced }) {
  const today = useToday()
  return seasonal && !reduced ? today : undefined
}

/** @returns {string | undefined} What Vora wears in a new conversation. By a light theme it is day in her office, by a dark one night. */
export function useOutfit(preferences) {
  const outfit = useSeason(preferences)?.outfit, mode = useMode(preferences.theme)
  return outfit && mode === 'light' ? outfit + '-day' : outfit
}

/** Apply shell choices independently of the lifetime of the settings dialog. */
export function useAppearance(preferences) {
  const { theme, reduced, wallpaperRevision, textSize, fontSize, palettes, bubble } = preferences
  const mode = useMode(theme)
  const season = useSeason(preferences)?.id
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
  useLayoutEffect(() => applyBubble(document.documentElement, bubble), [bubble])
  useLayoutEffect(() => {
    if (season) document.documentElement.dataset.season = season
    else delete document.documentElement.dataset.season
  }, [season])
  useLayoutEffect(() => {
    const root = document.documentElement
    const [kind, id] = config.wallpaper.split(':')
    const color = findColor(config.wallpaper, config)
    const url = kind === 'preset' ? art[id]?.full : uploads.find(row => row.id === id)?.url
    root.toggleAttribute('data-backdrop', !!color && !!enabled)
    if ((url || color) && enabled) {
      root.style.setProperty('--vora-wallpaper', color ? colorFill(color) : 'url(' + JSON.stringify(url) + ')')
      root.style.setProperty('--vora-wallpaper-opacity', 100 - config.wallpaperVisibility + '%')
      root.style.setProperty('--vora-wallpaper-blur', (color ? 0 : config.wallpaperBlur) + 'px')
      root.dataset.wallpaper = 'true'
    } else {
      delete root.dataset.wallpaper
      root.style.removeProperty('--vora-wallpaper')
    }
  }, [config, uploads, enabled])
}

function ColorRow({ t, role, label = t[role], name = label, value, custom, changeColor }) {
  const [draft, setDraft] = useState(null)
  const invalid = draft !== null && !hex(draft)
  return <SettingRow label={label} error={invalid && t.invalid} reset={custom && (() => changeColor())} resetLabel={t.restore + name}>
    <Followed>{follow => <span className="appearance-swatch" data-invalid={invalid || undefined}>
      <Tooltip label={t.picker + name}><input type="color" aria-label={t.picker + name} value={value} onChange={event => { const color = hex(event.target.value); follow(() => changeColor(color)) }} /></Tooltip>
      <input type="text" id={'hex-' + role} aria-label={name} value={draft ?? value} spellCheck={false} autoComplete="off" aria-invalid={invalid}
        onChange={event => {
          const input = event.target.value
          setDraft(input)
          const color = hex(input)
          if (color) follow(() => changeColor(color))
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
    </span>}</Followed>
  </SettingRow>
}

function Palette({ t, mode, palettes, update }) {
  const custom = palettes[mode]
  const values = { ...defaults[mode], ...custom }
  const save = colors => update({ palettes: readPalettes({ ...palettes, [mode]: colors }) })
  const low = contrast(values.background, values.foreground) < 4.5
  return <SettingGroup className="appearance-palette" data-low={low} title={t.palette[mode]}
    action={Object.keys(custom).length > 0 && <Followed>{follow => <Button id="palette-reset" variant="ghost" onClick={() => follow(() => save({}))}>{t.reset}</Button>}</Followed>}>
    {Object.keys(values).map(role => <ColorRow key={role} t={t} role={role} value={values[role]} custom={custom[role]}
      changeColor={color => save({ ...custom, [role]: color })} />)}
    {low && <p role="status">{t.warning}</p>}
  </SettingGroup>
}

/** What the user says to partners, shown on the bubbles it colors. */
function Bubbles({ t, color, save }) {
  const value = color ?? BUBBLES[0]
  return <SettingGroup title={t.bubbles} hint={t.bubblesHelp}
    action={color && <Followed>{follow => <Button id="bubble-reset" variant="ghost" onClick={() => follow(() => save())}>{t.reset}</Button>}</Followed>}>
    <div className="appearance-talk" aria-hidden="true"><p>{t.said}</p><p>{t.answered}</p></div>
    <SettingRow label={t.color}>
      <Followed>{follow => <ToggleGroup.Root type="single" className="appearance-bubbles" aria-label={t.bubble} loop value={value} onValueChange={option => { if (option) follow(() => save(option)) }}>
        {BUBBLES.map((option, index) => <Tooltip key={option} label={t.bubbleNames[index]}><ToggleGroup.Item value={option} aria-label={t.bubbleNames[index]} style={{ background: option }}><Icon name="check" size={14} emphasis /></ToggleGroup.Item></Tooltip>)}
      </ToggleGroup.Root>}</Followed>
    </SettingRow>
    <ColorRow {...{ t, value }} role="bubble" label={t.custom} name={t.bubble} changeColor={save} />
  </SettingGroup>
}

/** @returns {React.ReactElement} Theme, colors, text size, wallpaper and motion controls. */
export function Appearance({ lang, preferences, update, notify }) {
  const t = labels[lang]
  const file = useRef(null)
  const { config, uploads, ready, error, busy, enabled } = useSyncExternalStore(subscribe, snapshot)
  const { theme, textSize, palettes, reduced, seasonal, bubble } = preferences
  const mode = useMode(theme)
  const ends = useToday() && seasonEnd(new Date())
  const [confirm, setConfirm] = useState('')
  // The sliders sit below a gallery taller than the dialog, so choosing the custom backdrop brings them into view.
  const mixer = useRef(null)
  const picked = useRef(null)
  useEffect(() => {
    if (picked.current === CUSTOM_COLOR) mixer.current?.scrollIntoView({ block: 'nearest' })
    picked.current = null
  }, [config.wallpaper])
  const custom = config.wallpaper.startsWith('custom:') && config.wallpaper.slice(7)
  useEffect(() => {
    if (!confirm) return
    const timer = setTimeout(() => setConfirm(''), 4000)
    return () => clearTimeout(timer)
  }, [confirm])
  const options = [
    { value: 'none', label: t.none },
    ...COLORS.map((color, index) => ({ value: 'color:' + color.id, label: t.colors?.[index] ?? color.label, fill: colorFill(color) })),
    { value: CUSTOM_COLOR, label: t.custom, fill: colorFill(customColor(config)) },
    ...PRESETS.map(({ id, label }, index) => ({ value: 'preset:' + id, label: t.presets?.[index] ?? label, url: art[id].thumb })),
    ...uploads.map(({ id, url }, index) => ({ value: 'custom:' + id, label: t.wallpaper + ' ' + (index + 1), url })),
  ]
  const range = (key, label, unit, value, max, toConfig, initial = DEFAULT_APPEARANCE[key], track) => <SettingRow label={label} resetLabel={t.restore + label}
    reset={config[key] !== initial && (() => change({ [key]: initial }))}>
    <Slider label={label} unit={unit} min={0} max={max} value={value} track={track} onChange={next => change({ [key]: toConfig(next) })} />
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
    {ends && <SettingRow label={t.seasonal} hint={t.until(ends)}>
      <Switch id="season-toggle" label={t.seasonal} checked={seasonal && !reduced} disabled={reduced} reason={t.calm} onChange={next => update({ seasonal: next })} />
    </SettingRow>}
    <Bubbles t={t} color={bubble} save={color => update({ bubble: readBubble(color) })} />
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
        <Followed>{follow => <WallpaperGallery label={t.wallpaper} none={t.none} value={config.wallpaper} options={options}
          onChange={wallpaper => { if (!busy) { setConfirm(''); picked.current = wallpaper; follow(() => choose(wallpaper)) } }} />}</Followed>
        {config.wallpaper !== 'none' && <div ref={mixer}>
          {config.wallpaper === CUSTOM_COLOR && <>
            {range('wallpaperHue', t.hue, '°', config.wallpaperHue, 360, value => value, undefined, HUE_TRACK)}
            {range('wallpaperSaturation', t.saturation, '%', config.wallpaperSaturation, 100, value => value, undefined, saturationTrack(config.wallpaperHue))}
          </>}
          {range('wallpaperVisibility', t.opacity, '%', 100 - config.wallpaperVisibility, 100, value => 100 - value, defaultVisibility(config.wallpaper))}
          {!findColor(config.wallpaper) && range('wallpaperBlur', t.blur, 'px', config.wallpaperBlur, 40, value => value)}
        </div>}
      </>}
    </SettingGroup>
  </div>
}
