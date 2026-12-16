/** Shell-owned preferences, using the Hub category rail and setting rows. */
import React, { useEffect, useRef, useState } from 'react'
import { Button, Dialog, ScrollArea, Select, Tooltip } from '../../packages/ui/index.jsx'
import { Icon } from '../../packages/icons/index.jsx'

const sections = { general: 'settings', appearance: 'panelLeft', plugins: 'link' }

function Row({ label, children }) {
  return <div className="pref-row"><span>{label}</span><div>{children}</div></div>
}

function Toggle({ id, label, checked, set }) {
  return <Button id={id} role="switch" aria-label={label} aria-checked={checked}
    className="pref-switch" onClick={() => set(!checked)}><span /></Button>
}

/** @param {object} props Controlled dialog, application preferences and callbacks. */
export function Settings({ t, open, setOpen, preferences, update, notify }) {
  const [tab, setTab] = useState('general')
  const input = useRef(null)
  const [image, setImage] = useState(false)
  const ctrl = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+'
  useEffect(() => {
    if (!preferences.wallpaperRevision) return
    let disposed = false
    let url
    async function showWallpaper() {
      const cache = await caches.open('vora-wallpaper-v1')
      const stored = await cache.match('/wallpaper')
      if (!stored) return
      const blob = await stored.blob()
      if (disposed) return
      url = URL.createObjectURL(blob)
      document.documentElement.style.setProperty('--vora-wallpaper', 'url("' + url + '")')
      document.documentElement.dataset.wallpaper = 'true'
      setImage(true)
    }
    showWallpaper().catch(() => notify(t.wallpaperError))
    return () => { disposed = true; if (url) URL.revokeObjectURL(url) }
  }, [preferences.wallpaperRevision])
  async function changeImage(file) {
    try {
      const cache = await caches.open('vora-wallpaper-v1')
      if (!file) {
        await cache.delete('/wallpaper')
        document.documentElement.style.removeProperty('--vora-wallpaper')
        delete document.documentElement.dataset.wallpaper
        setImage(false)
      } else {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error('format')
        const bitmap = await createImageBitmap(file)
        bitmap.close()
        await cache.put('/wallpaper', new Response(file))
      }
      update({ wallpaperRevision: Date.now() })
    } catch { notify(t.wallpaperError) }
  }
  return <Dialog className="preferences" closeLabel={t.dismiss} title={t.settings} open={open} onOpenChange={setOpen}>
    <div className="preferences-body">
      <nav aria-label={t.settings}>{Object.entries(sections).map(([id, icon]) =>
        <Button key={id} id={id + '-tab'} variant="ghost" aria-pressed={tab === id} onClick={() => setTab(id)}>
          <Icon name={icon} size={16} /><span>{t[id]}</span>
        </Button>)}</nav>
      <ScrollArea className="pref-content">
        {tab === 'general' && <>
          <Row label={t.language}><Select id="language" aria-label={t.language} value={preferences.lang}
            options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]}
            onValueChange={lang => update({ lang })} /></Row>
          <h3>{t.shortcuts}</h3>
          <Row label={t.newChat}><kbd>{ctrl}N</kbd></Row>
          <Row label={t.settings}><kbd>{ctrl},</kbd></Row>
          <Row label={t.collapse}><kbd>{ctrl}B</kbd></Row>
        </>}
        {tab === 'appearance' && <>
          <Row label={t.theme}><Select id="theme" aria-label={t.theme} value={preferences.theme}
            options={['dark','light'].map(value => ({ value, label: t[value] }))}
            onValueChange={theme => update({ theme })} /></Row>
          <Row label={t.motion}><Toggle id="motion-toggle" label={t.motion} checked={preferences.reduced} set={reduced => update({ reduced })} /></Row>
          <Row label={t.wallpaper}>
            <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={input} onChange={event => {
              const file = event.target.files[0]
              event.target.value = ''
              if (file) void changeImage(file)
            }} />
            {image && <Button variant="ghost" onClick={() => changeImage(null)}>{t.clear}</Button>}
            <Button onClick={() => input.current.click()}>{t.choose}</Button>
          </Row>
        </>}
        {tab === 'plugins' && <Row label={t.contentToggle}><Toggle id="content-toggle" label={t.contentToggle}
          checked={preferences.content} set={content => update({ content })} /></Row>}
      </ScrollArea>
    </div>
  </Dialog>
}

/** @param {object} props Active entries and shared ordering preferences. */
export function NavigationEditor({ t, pages, prefs, close, save }) {
  const [rows, setRows] = useState(pages)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const drag = useRef(null)
  function move(index, to) {
    if (to < 0 || to >= rows.length || index === to) return
    const items = [...rows]
    items.splice(to, 0, items.splice(index, 1)[0])
    setRows(items)
  }
  async function commit(reset) {
    setBusy(true)
    const ids = rows.map(page => page.id)
    const existing = prefs.apps.order
    const moved = ids.some((id, index) => id !== pages[index].id)
    const remaining = [...ids]
    const order = reset ? existing.filter(id => !ids.includes(id)) : moved
      ? [...existing.map(id => ids.includes(id) ? remaining.shift() : id), ...remaining] : existing
    const placement = { ...prefs.apps.placement }
    for (const page of rows) {
      if (reset) delete placement[page.id]
      else placement[page.id] = page.placement
    }
    if (await save({ ...prefs, apps: { order, placement } })) close()
    else { setError(true); setBusy(false) }
  }
  return <section className="nav-editor">
    <header><strong>{t.navigation}</strong><Button size="sm" disabled={busy} onClick={() => commit(false)}>{t.done}</Button></header>
    {rows.map((page, i) => <div key={page.id} className="nav-editor-row" draggable onDragStart={() => { drag.current = i }}
      onDragEnd={() => { drag.current = null }} onDragOver={event => event.preventDefault()}
      onDrop={() => { if (drag.current !== null) move(drag.current, i) }}>
      <span>{t[page.id]}</span>
      <Select aria-label={t[page.id] + ' ' + t.placement} options={['top','more','hidden'].map(value => ({ value, label: t[value] }))}
        value={page.placement} onValueChange={placement => setRows(rows.map(row => row === page ? { ...row, placement } : row))} />
      {rows.length > 1 && <Tooltip label={i ? t.up : t.down}><Button variant="ghost" size="icon" onClick={() => move(i, i ? i - 1 : i + 1)}
        aria-label={i ? t.up : t.down}><Icon name={i ? 'arrowUp' : 'arrowDown'} size={16} /></Button></Tooltip>}
    </div>)}
    {error && <span role="alert">{t.saveFailed}</span>}
    <Button variant="ghost" size="sm" disabled={busy} onClick={() => commit(true)}>{t.reset}</Button>
  </section>
}
