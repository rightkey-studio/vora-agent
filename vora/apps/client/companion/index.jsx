/** 桌面伙伴: the switch, what she wears and how big she is (docs/desktop-companion). */
import { ToggleGroup } from 'radix-ui'
import React, { useEffect, useRef, useState } from 'react'
import catalog from '../../../packages/companion/catalog.json' with { type: 'json' }
import { ApiError } from '../../../packages/client-api/index.mjs'
import { seasonAt } from '../../../packages/theme/season/calendar.mjs'
import { SettingGroup, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import './companion.css'

const labels = {
  zh: { enabled: '显示桌面伙伴', enabledHint: '让 Vora 站在桌面上，她在想、在回复时头顶有气泡', outfit: '衣服', size: '大小', follow: '眼神跟随鼠标', followHint: '她会转头看向鼠标，关掉就一直看向前方', followOnly: '只有短袖画了转头的动作', loading: '读取中' },
  en: { enabled: 'Show desktop companion', enabledHint: 'Vora stands on your desktop, with a bubble over her head while she thinks and replies', outfit: 'Clothes', size: 'Size', follow: 'Eyes follow the pointer', followHint: 'She turns her head towards the pointer; when off, she looks ahead', followOnly: 'Only the short sleeves have pictures of her turning', loading: 'Loading' },
}
const request = (operation, payload = {}) => window.vora.request('desktop/companion/' + operation, payload).catch(error => { throw new ApiError(error.code) })

export function Companion({ lang, notify }) {
  const t = labels[lang]
  const [view, setView] = useState(null)
  const sending = useRef(Promise.resolve())
  useEffect(() => {
    request('get').then(setView, error => notify(error.message))
    // Her own menu and the menu bar change the same settings.
    return window.vora.subscribe(event => { if (event.type === 'desktop.companion') setView(event.view) })
  }, [])
  if (!view) return <p className="setting-empty" role="status">{t.loading}</p>

  function set(key, value) {
    setView(old => ({ ...old, [key]: value }))
    sending.current = sending.current.then(() => request('set', { [key]: value })).catch(error => {
      notify(error.message)
      return request('get').then(setView, () => {})
    })
  }
  const outfit = catalog.outfits.find(row => row.id === view.outfit)
  const accessory = catalog.accessories.find(row => row.season === seasonAt(new Date())?.id)
  return <>
    <SettingRow label={t.enabled} hint={t.enabledHint}><Switch id="companion-enabled" label={t.enabled} checked={view.enabled} onChange={value => set('enabled', value)} /></SettingRow>
    {view.enabled && <>
      <SettingGroup title={t.outfit}>
        <ToggleGroup.Root type="single" className="companion-outfits" aria-label={t.outfit} loop value={view.outfit} onValueChange={id => { if (id) set('outfit', id) }}>
          {catalog.outfits.map(({ id, name }) => <ToggleGroup.Item key={id} value={id}><img src={`companion/${id}/preview.png`} alt="" draggable={false} /><span>{name[lang]}</span></ToggleGroup.Item>)}
        </ToggleGroup.Root>
      </SettingGroup>
      {accessory && <SettingRow label={accessory.name[lang]}><Switch id="companion-accessory" label={accessory.name[lang]} checked={view.accessory} onChange={value => set('accessory', value)} /></SettingRow>}
      <SettingRow label={t.size}><Slider id="companion-size" label={t.size} unit="%" {...catalog.scale} value={view.scale} onChange={value => set('scale', value)} /></SettingRow>
      <SettingRow label={t.follow} hint={outfit.turns ? t.followHint : t.followOnly}><Switch id="companion-follow" label={t.follow} disabled={!outfit.turns} checked={Boolean(outfit.turns) && view.follow} onChange={value => set('follow', value)} /></SettingRow>
    </>}
  </>
}
