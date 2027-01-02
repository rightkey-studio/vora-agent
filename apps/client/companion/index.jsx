/** 桌面伙伴: the switch, what she wears and how big she is (docs/desktop-companion). */
import { ToggleGroup } from 'radix-ui'
import React from 'react'
import catalog from '../../../packages/companion/catalog.json' with { type: 'json' }
import { wearOf } from '../../../packages/companion/wear.mjs'
import { seasonAt } from '../../../packages/theme/season/calendar.mjs'
import { SettingGroup, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import { Followed } from '../../../packages/ui/saving.jsx'
import { useCompanion } from './settings.mjs'
import './companion.css'

const labels = {
  zh: { enabled: '显示桌面伙伴', enabledHint: '让 Vora 站在桌面上，你没在看她的聊天时，用气泡提醒新消息', outfit: '衣服', size: '大小', follow: '眼神跟随鼠标', followHint: '她会转头看向鼠标，关掉就一直看向前方', followOnly: '只有短袖画了转头的动作', loading: '读取中' },
  en: { enabled: 'Show desktop companion', enabledHint: 'Vora stands on your desktop and tells you of new messages while you are not in her chat', outfit: 'Clothes', size: 'Size', follow: 'Eyes follow the pointer', followHint: 'She turns her head towards the pointer; when off, she looks ahead', followOnly: 'Only the short sleeves have pictures of her turning', loading: 'Loading' },
}

export function Companion({ lang, notify }) {
  const t = labels[lang]
  const [view, set] = useCompanion(notify)
  if (!view) return <p className="setting-empty" role="status">{t.loading}</p>

  const outfit = catalog.outfits.find(row => row.id === view.outfit)
  const worn = wearOf(seasonAt(new Date())?.id)
  return <>
    <SettingRow label={t.enabled} hint={t.enabledHint}><Switch id="companion-enabled" label={t.enabled} checked={view.enabled} onChange={value => set('enabled', value)} /></SettingRow>
    {view.enabled && <>
      <SettingGroup title={t.outfit}>
        <Followed>{follow => <ToggleGroup.Root type="single" className="companion-outfits" aria-label={t.outfit} loop value={view.outfit} onValueChange={id => { if (id) follow(() => set('outfit', id)) }}>
          {catalog.outfits.map(({ id, name }) => <ToggleGroup.Item key={id} value={id}><img src={`companion/${id}/preview.png`} alt="" draggable={false} /><span>{name[lang]}</span></ToggleGroup.Item>)}
        </ToggleGroup.Root>}</Followed>
      </SettingGroup>
      {worn && <SettingRow label={worn.name[lang]}><Switch id="companion-accessory" label={worn.name[lang]} checked={view.accessory} onChange={value => set('accessory', value)} /></SettingRow>}
      <SettingRow label={t.size}><Slider id="companion-size" label={t.size} unit="%" {...catalog.scale} value={view.scale} onChange={value => set('scale', value)} /></SettingRow>
      <SettingRow label={t.follow} hint={outfit.turns ? t.followHint : t.followOnly}><Switch id="companion-follow" label={t.follow} disabled={!outfit.turns} checked={Boolean(outfit.turns) && view.follow} onChange={value => set('follow', value)} /></SettingRow>
    </>}
  </>
}
