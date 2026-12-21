/** Timing values remain in the selected IANA time zone until the DSH rule parser validates them. */
import React, { useState } from 'react'
import { Button, Input, Select, Textarea } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const localDate = value => {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function timing(kind, data, weekdays) {
  const local = { time: data.time, time_zone: data.time_zone }
  if (kind === 'at') return { kind, at: new Date(data.at).toISOString() }
  if (kind === 'after' || kind === 'every') return { kind, [kind + '_seconds']: Number(data.seconds) }
  if (kind === 'daily') return { kind, daily: local }
  if (kind === 'weekly') return { kind, weekly: { ...local, weekdays } }
  if (kind === 'cron') return { kind, cron: { time_zone: data.time_zone, expression: data.rule } }
  return { kind, rrule: data.rule }
}

/** Edit only changed fields. Unchanged rules keep their pending occurrence and reserved chat. */
export function Editor({ item, catalog, t, lang, close, submit, busy, touch }) {
  const [kind, setKind] = useState(item?.kind ?? 'at')
  const [days, setDays] = useState(item?.weekdays ?? [1])
  const [target, setTarget] = useState(item?.target.chatId ?? item?.target.kind ?? 'new_once')
  const [workspace, setWorkspace] = useState(item?.target.workspaceId ?? 'default')
  const [changed, setChanged] = useState(false)
  const creating = ['new', 'new_once'].includes(target)
  const options = keys => keys.map(value => ({ value, label: t[value] }))
  function save(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    const patch = { title: data.title.trim(), prompt: data.prompt }
    if (!item || changed) patch.timing = timing(kind, data, days)
    const destination = creating ? { kind: target, ...(workspace !== 'default' && { workspaceId: workspace }) } : { kind: 'session', chatId: target }
    if (target !== 'native' && JSON.stringify(destination) !== JSON.stringify(item?.target)) patch.target = destination
    submit(patch)
  }
  return <form className="va-form" onSubmit={save} onInput={touch} onChange={touch}>
    <header><h2>{item ? t.edit : t.add}</h2><Button variant="ghost" size="icon" aria-label={t.close} onClick={close}><Icon name="close" /></Button></header>
    <label>{t.name}<Input id="automation-title" name="title" required autoFocus maxLength={512} defaultValue={item?.title} /></label>
    <label>{t.prompt}<Textarea id="automation-prompt" name="prompt" rows={5} required maxLength={65536} defaultValue={item?.prompt} /></label>
    <fieldset onChange={() => setChanged(true)}>
      <label>{t.frequency}<Select aria-label={t.frequency} options={options(['at', 'after', 'every', 'daily', 'weekly', 'cron', 'rrule'])}
        value={kind} onValueChange={value => { setChanged(true); setKind(value) }} /></label>
      {kind === 'at' && <label>{t.when}<Input name="at" type="datetime-local" defaultValue={localDate(item?.scheduledAt ?? Date.now() + 3600000)} required /></label>}
      {['after', 'every'].includes(kind) && <label>{t.seconds}<Input name="seconds" type="number" min={kind === 'every' ? 60 : 1}
        defaultValue={item?.afterSeconds ?? item?.everySeconds ?? 3600} required /></label>}
      {kind === 'weekly' && <div className="va-actions" role="group" aria-label={t.days}>{[1,2,3,4,5,6,7].map(day =>
        <Button key={day} variant="ghost" size="sm" aria-pressed={days.includes(day)}
          onClick={() => {
            setChanged(true)
            setDays(days.includes(day) ? days.filter(item => item !== day) : [...days, day].sort())
          }}>{new Date(2024, 0, day).toLocaleDateString(lang, { weekday: 'narrow' })}</Button>)}</div>}
      {['daily', 'weekly'].includes(kind) && <label>{t.when}<Input type="time" name="time" required defaultValue={item?.time ?? '09:00'} /></label>}
      {['cron', 'rrule'].includes(kind) && <label>{t.rule}<Input name="rule" required defaultValue={item?.expression ?? item?.rrule} /></label>}
      {['cron', 'daily', 'weekly'].includes(kind) && <label>{t.zone}<Input name="time_zone" required defaultValue={item?.timeZone ?? zone()} list="automation-zones" /></label>}
      <datalist id="automation-zones">{['UTC', ...Intl.supportedValuesOf('timeZone')].map(value => <option key={value} value={value} />)}</datalist>
    </fieldset>
    <label>{t.target}<Select aria-label={t.target} value={target} onValueChange={setTarget} options={[...options(item?.target.kind === 'native' ? ['native', 'new_once', 'new'] : ['new_once', 'new']),
      ...catalog.chats.map(item => ({ value: item.id, label: item.title }))]} /></label>
    {creating && <label>{t.project}<Select aria-label={t.project} value={workspace} onValueChange={setWorkspace} options={[{ value: 'default', label: t.defaultProject },
      ...catalog.workspaces.map(item => ({ value: item.id, label: item.title || item.path }))]} /></label>}
    <div className="va-actions"><Button variant="primary" id="automation-save" type="submit" busy={busy} disabled={kind === 'weekly' && !days.length}>{item ? t.save : t.create}</Button>
      <Button onClick={close}>{t.cancel}</Button></div>
  </form>
}
