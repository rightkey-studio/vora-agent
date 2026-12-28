/** Shell-owned preferences: a grouped category rail beside the pages of setting rows (DESIGN.md §6.7). */
import React from 'react'
import { Button, Dialog, ScrollArea, Select } from '../../packages/ui/index.jsx'
import { SettingRow, Switch } from '../../packages/ui/settings.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { Beta } from './beta.jsx'
import { Companion } from './companion/index.jsx'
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
  ['groupApp', { general: 'settings', appearance: 'paint', conversation: 'chat', companion: 'smile' }],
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
            <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{t[id]}</span><Beta of={id} />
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
        {tab === 'companion' && <Companion {...{ lang, notify }} />}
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
