/** Shell-owned preferences: a grouped category rail beside the pages of setting rows (DESIGN.md §6.7). */
import React, { useRef, useState } from 'react'
import { Button, Dialog, ScrollArea, Select, Tooltip } from '../../packages/ui/index.jsx'
import { SettingRow, Switch } from '../../packages/ui/settings.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { AccountSettings } from './account/index.jsx'
import { Appearance } from './appearance/index.jsx'
import { Connectors } from './connectors/index.jsx'
import { Conversation, General } from './general/index.jsx'
import { ExecutionSettings } from './execution/index.jsx'
import { Models } from './models/index.jsx'
import { Personalization, Changes } from './preferences/index.jsx'
import { Plugins } from './plugins/index.jsx'
import { WorkModes } from './plugins/WorkModes.jsx'
import { ArchivedSettings } from './projects/ArchivedSettings.jsx'
import { Remote } from './remote/index.jsx'

// The app itself, what the agents work with, the ways in from outside, and what is only looked up.
const sections = [
  ['groupApp', { general: 'settings', appearance: 'paint', conversation: 'chat' }],
  ['groupAgent', { personal: 'account', providers: 'model', connectors: 'link', plugins: 'sliders' }],
  ['groupDevice', { remote: 'phone', voice: 'mic' }],
  [null, { changes: 'history', archived: 'archive' }],
]

/** @param {object} props Controlled dialog, application preferences and callbacks. */
export function Settings({ t, open, setOpen, tab, setTab, preferences, update, notify, refreshPlugins }) {
  const { lang } = preferences
  return <Dialog className="preferences" closeLabel={t.dismiss} title={t.settings} open={open} onOpenChange={setOpen}>
    <div className="preferences-body">
      <nav aria-label={t.settings}>{sections.map(([group, pages]) => <div key={group} role="group" aria-label={group ? t[group] : undefined}>
        {group && <span aria-hidden="true">{t[group]}</span>}
        {Object.entries(pages).map(([id, icon]) =>
          <Button key={id} id={id + '-tab'} variant="ghost" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{t[id]}</span>
          </Button>)}
      </div>)}</nav>
      <ScrollArea className="pref-content">
        {tab === 'general' && <>
          <AccountSettings close={() => setOpen(false)} />
          <SettingRow label={t.language}><Select id="language" aria-label={t.language} value={preferences.lang}
            options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]}
            onValueChange={lang => update({ lang })} /></SettingRow>
          <General {...{ lang, preferences, update }} />
        </>}
        {tab === 'appearance' && <Appearance {...{ lang, preferences, update, notify }} />}
        {tab === 'conversation' && <Conversation {...{ lang, preferences, update }} />}
        {tab === 'personal' && <Personalization {...{ lang, notify }} />}
        {tab === 'providers' && <Models {...{ lang, notify }} />}
        {tab === 'connectors' && <Connectors {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'plugins' && <Plugins {...{ lang, notify }} onChange={refreshPlugins}>
          <WorkModes {...{ lang, notify }} />
          <ExecutionSettings {...{ lang, notify }} />
        </Plugins>}
        {tab === 'remote' && <Remote {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'voice' && <SettingRow label={t.voice} hint={t.voiceHint}>
          <Switch label={t.voice} checked={false} disabled reason={t.soon} />
        </SettingRow>}
        {tab === 'changes' && <Changes {...{ lang, notify }} />}
        {tab === 'archived' && <ArchivedSettings {...{ lang, notify }} />}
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
