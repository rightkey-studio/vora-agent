/** Making a group, and its settings. */
import React, { useState } from 'react'
import { Button, Dialog, Keys, Menu, Select, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { NAME_MAX, Portrait, reason, useProjects, useSavedText } from '../partners/parts.jsx'
import { submitKeys } from '../partners/Templates.jsx'
import { CrewProvider, Face, GroupFace, ICONS, Small, useCrew } from './parts.jsx'

const NONE = 'none'
const OWN = 'own'
const call = (op, payload) => window.vora.request(op, payload).catch(error => { throw new ApiError(error.code) })

/** Picture and name of a group, laid out as a partner's. */
function Identity({ group, picture, t, onAvatar, ...props }) {
  const members = group.members
  const faces = [{ value: OWN, name: t.ownPicture, avatar: '' }, ...ICONS.map(avatar => ({ value: avatar, name: t.iconPicture, avatar }))]
  return <Portrait {...props} words={{ change: t.changePicture, picture: t.picture, library: t.picture, upload: t.upload, name: t.name, type: t.pictureType, size: t.pictureSize }}
    face={<GroupFace id={group.id} avatar={group.avatar} members={members} picture={picture} />} current={picture ? '' : group.avatar === '' ? OWN : group.avatar}
    faces={faces.map(({ value, name, avatar }) => ({ value, name, face: <GroupFace avatar={avatar} members={members} /> }))}
    onChoose={value => onAvatar(value === OWN ? '' : value)} />
}

function ProjectRow({ value, t, onChange }) {
  const { value: projects } = useProjects(call)
  return <SettingRow label={t.project} help={t.projectHelp}><Select aria-label={t.project} value={value ?? NONE} onValueChange={next => onChange(next === NONE ? null : next)}
    options={[{ value: NONE, label: t.noProject }, ...(projects ?? []).map(row => ({ value: row.id, label: row.name }))]} /></SettingRow>
}

const Person = ({ partner }) => <><Face id={partner.id} /><span className="gc-why"><span>{partner.name}</span><small>{partner.description}</small></span></>

/** @param {object} props `partners` is everyone who can be in a group. */
export function CreateGroup({ partners, avatars, ...props }) {
  return <CrewProvider {...{ partners, avatars }}><Create partners={partners} {...props} /></CrewProvider>
}
function Create({ partners, t, close, done }) {
  const notify = useToast()
  const [form, setForm] = useState({ name: '', avatar: '', members: [], projectId: null, upload: null })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = patch => setForm(old => ({ ...old, ...patch }))
  const { members, upload } = form
  const own = members.map(id => partners.find(row => row.id === id)?.name).filter(Boolean).join('、')
  const ready = members.length > 1
  async function submit() {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const name = form.name.trim()
      const group = await call('groups/create', { members, avatar: form.avatar, projectId: form.projectId, ...(name && { name }) })
      // The group exists by now, so a refused picture leaves it with its members' faces.
      if (upload) await call('groups/avatar/upload', { groupId: group.id, mediaType: upload.mediaType, data: upload.data }).catch(() => notify(t.pictureLater))
      done(group)
    } catch (failure) {
      setError(reason(failure))
      setBusy(false)
    }
  }
  return <Dialog open className="gc-dialog" title={t.createTitle} closeLabel={t.close} closeButton onOpenChange={open => { if (!open && !busy) close() }}
    footer={<Button variant="primary" busy={busy} disabled={!ready} onClick={submit}>{t.create}<Keys keys={submitKeys} /></Button>}>
    <div className="gc-form" onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() } }}>
      {error && <SettingAlert>{error}</SettingAlert>}
      <Identity autoFocus group={form} picture={upload?.url} t={t} name={form.name} placeholder={own.slice(0, NAME_MAX) || t.name} onName={name => change({ name })}
        onAvatar={async avatar => change({ avatar, upload: null })} onUpload={async upload => change({ upload })} />
      <SettingGroup title={t.members} hint={members.length === 1 ? t.oneMore : undefined}><ul className="gc-pick">{partners.map(partner => {
        const on = members.includes(partner.id)
        return <li key={partner.id}><button type="button" role="checkbox" aria-checked={on} aria-label={partner.name} onClick={() => change({ members: on ? members.filter(id => id !== partner.id) : [...members, partner.id] })}>
          <Person partner={partner} />{on && <Icon name="check" size={16} />}</button></li>
      })}</ul>{!partners.length && <p className="setting-empty">{t.noPartners}</p>}</SettingGroup>
      <ProjectRow value={form.projectId} t={t} onChange={projectId => change({ projectId })} />
    </div></Dialog>
}

/** @param {object} props Every choice is saved at once. `request` asks about this group and `changed` is told what it answers. */
export function GroupSettings({ group, t, request, changed, close, deleted }) {
  const notify = useToast()
  const crew = useCrew()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const save = async patch => changed(await request('groups/update', patch))
  const change = patch => void save(patch).catch(error => notify(reason(error)))
  const name = useSavedText(group.name, async text => { if (text.trim()) await save({ name: text.trim() }) })
  const members = group.members.map(row => ({ ...row, ...crew.get(row.id) }))
  const ids = members.map(row => row.id)
  const rest = [...crew.values()].filter(row => !ids.includes(row.id))
  const { answers, answererId } = group
  async function remove() {
    setBusy(true)
    try {
      await request('groups/delete')
      deleted()
    } catch (error) {
      notify(reason(error))
      setBusy(false)
    }
  }
  return <Dialog open className="gc-dialog" title={t.settings} closeLabel={t.close} closeButton onOpenChange={open => { if (!open) close() }}>
    <div className="gc-form">
      <Identity group={{ ...group, members: ids }} t={t} name={name.text} nameError={name.error} onName={name.change} onSettle={() => name.text.trim() ? name.settle() : name.reset()}
        onAvatar={avatar => save({ avatar })} onUpload={async ({ mediaType, data }) => changed(await request('groups/avatar/upload', { mediaType, data }))} />
      <ProjectRow value={group.projectId} t={t} onChange={projectId => change({ projectId })} />
      <SettingGroup title={t.answering}>
        <SettingRow label={t.who} help={t.whoHelp}><Select aria-label={t.who} value={answers === 'one' ? answererId : answers}
          onValueChange={value => change(['all', 'mentioned'].includes(value) ? { answers: value, answererId: null } : { answers: 'one', answererId: value })}
          options={[{ value: 'all', label: t.everyone }, { value: 'mentioned', label: t.onlyMentioned }, { label: t.appointed, options: members.map(row => ({ value: row.id, label: row.name })) }]} /></SettingRow>
        <SettingRow label={t.busy} help={t.busyHelp}><Select aria-label={t.busy} value={String(group.waitMinutes)} onValueChange={value => change({ waitMinutes: Number(value) })}
          options={[0, 1, 2, 5].map(minutes => ({ value: String(minutes), label: minutes ? t.within(minutes) : t.atOnce }))} /></SettingRow>
        <SettingRow label={t.most} help={t.mostHelp}><Select aria-label={t.most} value={String(group.maxSpeakers)} onValueChange={value => change({ maxSpeakers: Number(value) })}
          options={[...new Set([1, 2, 3, 5, 8, group.maxSpeakers])].sort((a, b) => a - b).map(count => ({ value: String(count), label: t.upTo(count) }))} /></SettingRow>
      </SettingGroup>
      <SettingGroup title={t.members} action={rest.length > 0 && <Menu align="end" className="gc-people" trigger={<Button size="sm"><Icon name="plus" size={14} />{t.addMember}</Button>}
        items={rest.map(row => ({ label: row.name, note: row.description, icon: <Face id={row.id} />, onSelect: () => change({ members: [...ids, row.id] }) }))} />}>
        <ul className="gc-pick">{members.map(partner => <li key={partner.id}><div><Person partner={partner} />
          {members.length > 2 && <Small icon="close" label={t.removeMember(partner.name)} onClick={() => change({ members: ids.filter(id => id !== partner.id) })} />}</div></li>)}</ul></SettingGroup>
      <Button variant="ghost" className="gc-remove" onClick={() => setSure(true)}>{t.delete}</Button>
    </div>
    {sure && <Dialog open className="gc-sure" title={t.deleteSure(group.name)} closeLabel={t.close} onOpenChange={() => { if (!busy) setSure(false) }}
      footer={<><Button data-autofocus disabled={busy} onClick={() => setSure(false)}>{t.cancel}</Button><Button variant="danger" busy={busy} onClick={remove}>{t.confirmDelete}</Button></>}><p>{t.deleteWarning}</p></Dialog>}
  </Dialog>
}
