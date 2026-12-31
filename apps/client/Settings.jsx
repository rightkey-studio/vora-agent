/** Shell-owned preferences: a grouped category rail beside the pages of setting rows (DESIGN.md §6.7). */
import React from 'react'
import { Button, Dialog, ScrollArea, Select } from '../../packages/ui/index.jsx'
import { SettingRow } from '../../packages/ui/settings.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { Beta } from './beta.jsx'
import { Companion } from './companion/index.jsx'
import { AccountSettings } from './account/index.jsx'
import { Appearance } from './appearance/index.jsx'
import { Connectors } from './connectors/index.jsx'
import { Conversation, General } from './general/index.jsx'
import { LANGUAGES } from './languages.mjs'
import { Models } from './models/index.jsx'
import { Personalization, Changes } from './preferences/index.jsx'
import { ArchivedSettings } from './projects/ArchivedSettings.jsx'
import { Remote } from './remote/index.jsx'
import { Voice } from './voice/index.jsx'

// The app itself, what the agents work with, the ways in from outside, and what is only looked up.
const sections = [
  ['groupApp', { general: 'settings', appearance: 'paint', conversation: 'chat', companion: 'smile' }],
  ['groupAgent', { personal: 'account', providers: 'model', connectors: 'link' }],
  ['groupDevice', { remote: 'phone', voice: 'mic' }],
  [null, { changes: 'history', archived: 'archive' }],
]

/** @param {object} props Controlled dialog, application preferences and callbacks; `partners` and `partner` are for the ball (orb/OrbSettings.jsx). */
export function Settings({ t, open, setOpen, tab, setTab, preferences, update, notify, refreshPlugins, partners, partner }) {
  const { lang } = preferences
  return <Dialog className="preferences" closeLabel={t.dismiss} title={t.settings} open={open} onOpenChange={setOpen}>
    <div className="preferences-body">
      <nav aria-label={t.settings}>{sections.map(([group, pages]) => <div key={group} role="group" aria-label={group ? t[group] : undefined}>
        {group && <span aria-hidden="true">{t[group]}</span>}
        {Object.entries(pages).map(([id, icon]) =>
          <Button key={id} id={id + '-tab'} variant="ghost" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{t[id]}</span><Beta of={id} />
          </Button>)}
      </div>)}</nav>
      <ScrollArea className="pref-content">
        {tab === 'general' && <>
          <AccountSettings close={() => setOpen(false)} lang={lang} />
          <SettingRow label={t.language}><Select id="language" aria-label={t.language} value={preferences.lang}
            options={LANGUAGES}
            onValueChange={lang => update({ lang })} /></SettingRow>
          <General {...{ lang, preferences, update }} />
        </>}
        {tab === 'appearance' && <Appearance {...{ lang, preferences, update, notify, partners, partner }} />}
        {tab === 'conversation' && <Conversation {...{ lang, preferences, update }} />}
        {tab === 'companion' && <Companion {...{ lang, notify }} />}
        {tab === 'personal' && <Personalization {...{ lang, notify }} />}
        {tab === 'providers' && <Models {...{ lang, notify }} onPluginsChange={refreshPlugins} />}
        {tab === 'connectors' && <Connectors {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'remote' && <Remote {...{ lang, notify }} close={() => setOpen(false)} />}
        {tab === 'voice' && <Voice lang={lang} />}
        {tab === 'changes' && <Changes {...{ lang, notify }} />}
        {tab === 'archived' && <ArchivedSettings {...{ lang, notify }} />}
      </ScrollArea>
    </div>
  </Dialog>
}
