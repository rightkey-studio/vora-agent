/** 外观 · 悬浮球: what most people change stands open, the finer settings behind one row. All of it is seen on the ball above while it is changed. */
import React, { useState } from 'react'
import { Button, Segmented, Select } from '../../../packages/ui/index.jsx'
import { SettingGroup, SettingItem, SettingRow, Slider, Switch } from '../../../packages/ui/settings.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { ColorRow, Swatches } from '../appearance/colors.jsx'
import { PartnerBall } from './Ball.jsx'
import { labels } from './labels.mjs'
import { RANGES, SIZES, USUAL, isChanged, orbProps, pinnedOf } from './look.mjs'

const options = names => Object.entries(names).map(([value, label]) => ({ value, label }))

/** @param {object} props `t` has the words of 外观, `partners` everyone the ball can stand for, `partner` whose it is now. */
export function OrbSettings({ t: page, lang, preferences, update, partners, partner }) {
  const t = labels[lang], { orb, reduced } = preferences, shown = orbProps(preferences), fixed = pinnedOf(orb, partners)
  const [state, setState] = useState('idle'), [loud, setLoud] = useState(null)
  const set = patch => update({ orb: { ...orb, ...patch } })
  const back = key => orb[key] !== USUAL[key] && (() => set({ [key]: USUAL[key] }))
  // Loudness is only seen on a ball that listens or speaks.
  const voiced = () => { if (state !== 'listening' && state !== 'speaking') setState('speaking') }
  const percent = (key, change = () => {}) => <SettingRow label={t[key]} reset={back(key)} resetLabel={page.restore + t[key]}>
    <Slider label={t[key]} unit="%" min={RANGES[key][0] * 100} max={RANGES[key][1] * 100} step={5} value={Math.round(orb[key] * 100)} onChange={value => { change(); return set({ [key]: value / 100 }) }} /></SettingRow>
  const still = orb.still || reduced
  const faces = [{ value: 'none', label: t.none }, { value: 'talk', label: t.whoever },
    ...(partners.length ? [{ label: t.fixed, options: partners.map(row => ({ value: row.id, label: <span className="orb-who"><PartnerAvatar partner={row} />{row.name}</span> })) }] : [])]
  return <SettingGroup className="orb-settings" title={t.title} hint={orb.on ? t.shown : t.hidden} action={<>
    {orb.on && isChanged(orb) && <Button variant="ghost" onClick={() => { set(USUAL); setLoud(null) }}>{page.reset}</Button>}
    <Switch id="orb-toggle" label={t.showBall} checked={orb.on} onChange={on => set({ on })} /></>}>
    {orb.on && <>
      <div className="orb-preview"><div>
        <PartnerBall preferences={preferences} partner={partner} size={SIZES[orb.size] * 2} state={state} level={loud === null ? undefined : loud / 100} aria-label={t.preview} />
        <Segmented label={t.previewState} value={state} onValueChange={setState} options={options(t.states)} /></div></div>
      <SettingRow label={t.color} hint={orb.color ? undefined : t.follows} reset={back('color')} resetLabel={t.followAgain}>
        <Swatches t={page} label={t.colorOf} value={shown.color} changeColor={color => set({ color })} /></SettingRow>
      <ColorRow t={page} role="orb" label={page.custom} name={t.colorOf} value={shown.color} changeColor={color => set({ color })} />
      <SettingRow label={t.face} hint={fixed ? t.talksTo(fixed.name) : orb.face === 'none' ? undefined : t.changes}>
        <Select id="orb-face" aria-label={t.face} value={fixed || orb.face === 'none' ? orb.face : 'talk'} options={faces} onValueChange={face => set({ face })} /></SettingRow>
      <SettingRow label={t.size}><Segmented id="orb-size" label={t.size} value={orb.size} onValueChange={size => set({ size })} options={options(t.sizes)} /></SettingRow>
      <SettingItem name={t.more} sub={t.moreSub}>
        <ColorRow t={page} role="orb-light" label={t.light} value={shown.highlight} custom={orb.light} changeColor={light => set({ light })} />
        {percent('brightness')}
        <SettingRow label={t.still} hint={t.stillHint}><Switch label={t.still} checked={still} disabled={reduced} reason={t.reduced} onChange={next => set({ still: next })} /></SettingRow>
        {!still && percent('flow')}
        {!still && <SettingRow label={t.follow} hint={t.followHint}><Switch label={t.follow} checked={orb.follow} onChange={follow => set({ follow })} /></SettingRow>}
        {percent('response', voiced)}
        <SettingRow label={t.test} hint={t.testHint} reset={loud !== null && (() => setLoud(null))} resetLabel={t.testEnd}>
          <Slider label={t.test} unit="%" min={0} max={100} step={5} value={loud ?? 50} onChange={value => { voiced(); setLoud(value) }} /></SettingRow>
      </SettingItem>
    </>}
  </SettingGroup>
}
