import { Appearance } from './appearance/index.jsx'
import { General } from './general/index.jsx'
import { Personalization, Changes } from './preferences/index.jsx'
import { Plugins } from './plugins/index.jsx'
import { Models } from './models/index.jsx'
import { Connectors } from './connectors/index.jsx'
import { Remote } from './remote/index.jsx'
import { ExecutionSettings } from './execution/index.jsx'
import { ArchivedSettings } from './projects/ArchivedSettings.jsx'
/** Shell-owned preferences, using the Hub category rail and setting rows. */
import { AccountSettings } from './account/index.jsx'
import React, { useRef, useState } from 'react'
import { Button, Dialog, ScrollArea, Select, Tooltip } from '../../packages/ui/index.jsx'
import { SettingRow, Switch } from '../../packages/ui/settings.jsx'
import { Icon } from '../../packages/icons/index.jsx'

const sections = { general: 'settings', appearance: 'paint', personal: 'sparkles', providers: 'aiChip', connectors: 'link', remote: 'phone', voice: 'mic', archived: 'folder', changes: 'history', plugins: 'puzzle' }

/** @param {object} props Controlled dialog, application preferences and callbacks. */
export function Settings({ t, open, setOpen, tab, setTab, preferences, update, notify, refreshPlugins }) {
  const { lang } = preferences
  const [opening, setOpening] = useState(false)
  async function openDocument() {
    setOpening(true)
    try { await window.vora.request('desktop/openSettingsDocument', {}) }
    catch (error) { notify(error.code === 'access-denied' ? t.documentDenied : t.documentFailed) }
    finally { setOpening(false) }
  }
  return <Dialog className="preferences" closeLabel={t.dismiss} title={t.settings} open={open} onOpenChange={setOpen}
    headerAction={<Button id="open-settings-document" size="sm" busy={opening} onClick={openDocument}>{t.openDocument}</Button>}>
    <div className="preferences-body">
      <nav aria-label={t.settings}>{Object.entries(sections).map(([id, icon]) =>
        <Button key={id} id={id + '-tab'} variant="ghost" aria-pressed={tab === id} onClick={() => setTab(id)}>
          <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{t[id]}</span>
        </Button>)}</nav>
      <ScrollArea className="pref-content">
        {tab === 'general' && <>
          <AccountSettings close={() => setOpen(false)} />
          <ExecutionSettings {...{ lang, notify }} section="permission" />
          <SettingRow label={t.language}><Select id="language" aria-label={t.language} value={preferences.lang}
            options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]}
            onValueChange={lang => update({ lang })} /></SettingRow>
          <General {...{ lang, preferences, update, notify }} />
          <ExecutionSettings {...{ lang, notify }} section="log" />
        </>}
        {tab === 'appearance' && <Appearance {...{ lang, preferences, update, notify }} />}
        {tab === 'personal' && <Personalization {...{ lang, notify }} />}
        {tab === 'providers' && <Models {...{ lang, notify }} />}
        {tab === 'connectors' && <Connectors {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'remote' && <Remote {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'archived' && <ArchivedSettings {...{ lang, notify }} />}
        {tab === 'changes' && <Changes {...{ lang, notify }} />}
        {tab === 'voice' && <SettingRow label={t.voice} hint={t.voiceHint}>
          <Switch label={t.voice} checked={false} disabled reason={t.soon} />
        </SettingRow>}
        {tab === 'plugins' && <Plugins {...{ lang, notify }} onChange={refreshPlugins}>
          <ExecutionSettings {...{ lang, notify }} section="plugins" />
        </Plugins>}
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
      // Only what differs is kept, so a page the user left alone follows a later default.
      if (reset || page.placement === page.home) delete placement[page.id]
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
