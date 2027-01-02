/**
 * The companion's right-click menu. Its window is clear and covers the screen she stands on: the menu has room on
 * either side of her, and a press anywhere else closes it.
 */
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import catalog from '../../../../packages/companion/catalog.json' with { type: 'json' }
import { wearOf } from '../../../../packages/companion/wear.mjs'
import { Menu } from '../../../../packages/ui/index.jsx'
import { Slider } from '../../../../packages/ui/settings.jsx'
import '../../../../packages/design-tokens/index.css'
import { followSystemTheme } from '../theme.mjs'
import './menu.css'

const labels = {
  zh: { chat: '打开聊天', outfit: '更换衣服', size: '调整大小', follow: '眼神跟随', only: '仅短袖', settings: '更多设置', away: '收起伙伴' },
  en: { chat: 'Open chat', outfit: 'Clothes', size: 'Size', follow: 'Eyes follow', only: 'Short sleeves only', settings: 'More settings', away: 'Put away' },
}
const SIZE = catalog.scale
const { say, subscribe } = window.companion
followSystemTheme()

function CompanionMenu() {
  const [shown, setShown] = useState(null)
  const [open, setOpen] = useState(false)
  const now = useRef(null)
  now.current = shown?.view

  function close() {
    setOpen(false)
    say({ type: 'closed' })
  }
  useEffect(() => {
    const stop = subscribe(event => {
      if (event.type === 'open') { setShown(event); setOpen(true) }
      else if (event.type === 'close') close()
    })
    say({ type: 'ready' })
    return stop
  }, [])
  if (!shown) return null

  const { lang, view, season, figure } = shown
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  const t = labels[lang]
  const set = changes => {
    setShown(old => ({ ...old, view: { ...old.view, ...changes } }))
    say({ type: 'set', changes })
  }
  const resize = delta => set({ scale: Math.min(SIZE.max, Math.max(SIZE.min, now.current.scale + delta * SIZE.step)) })
  const worn = wearOf(season)
  const outfit = catalog.outfits.find(row => row.id === view.outfit)
  // On the side with more room, and the next level away from her: she stays in sight while her clothes change.
  const side = figure.x + figure.width / 2 > innerWidth / 2 ? 'left' : 'right'
  const items = [
    { icon: 'chat', label: t.chat, onSelect: () => say({ type: 'chat' }) },
    { separator: true },
    { icon: 'shirt', label: t.outfit, className: 'cp-outfits', collisionPadding: side === 'left' ? { top: 12, bottom: 12, left: 12, right: innerWidth - figure.x } : 12, items: [
      ...catalog.outfits.map(({ id, name }) => ({ id, icon: <img src={`companion/${id}/preview.png`} alt="" draggable={false} />, label: name[lang], checked: id === view.outfit, stay: true, onSelect: () => set({ outfit: id }) })),
      ...(worn ? [{ separator: true }, { label: worn.name[lang], on: view.accessory, onSelect: value => set({ accessory: value }) }] : []),
    ] },
    { icon: 'expand', label: t.size, onStep: resize, control: <Slider label={t.size} unit="%" tabIndex={-1} {...SIZE} value={view.scale} onChange={scale => set({ scale })} /> },
    // The other clothes have no pictures of her turning; the row stays, so that it can be found and the menu keeps its height.
    { icon: 'eye', label: t.follow, note: outfit.turns ? undefined : t.only, disabled: !outfit.turns, on: Boolean(outfit.turns) && view.follow, onSelect: value => set({ follow: value }) },
    { separator: true },
    { icon: 'settings', label: t.settings, onSelect: () => say({ type: 'settings' }) },
    { icon: 'close', label: t.away, onSelect: () => say({ type: 'away' }) },
  ]
  return <Menu open={open} onOpenChange={next => { if (!next) close() }} side={side} align="start" className="cp-menu" items={items}
    trigger={<span className="cp-anchor" style={{ left: figure.x, top: figure.y, width: figure.width, height: figure.height }} />} />
}
createRoot(document.getElementById('menu')).render(<CompanionMenu />)
addEventListener('contextmenu', event => event.preventDefault())
