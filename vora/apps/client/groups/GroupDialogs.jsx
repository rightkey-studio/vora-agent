/** Making a group, and its settings. */
import React, { useRef, useState } from 'react'
import { Button, Dialog, Keys, Select, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow } from '../../../packages/ui/settings.jsx'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { NAME_MAX, Portrait, reason, useProjects, useSavedText } from '../partners/parts.jsx'
import { submitKeys } from '../partners/Templates.jsx'
import { Members, Projects } from './Choices.jsx'
import { CrewProvider, GroupFace, ICONS, useCrew } from './parts.jsx'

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

/** A choice that shows at once and is saved behind: of several made in a row only the latest is still sent. */
function useChoice(saved, save) {
  const [chosen, setChosen] = useState(null)
  const latest = useRef(null)
  const writes = useRef(Promise.resolve())
  return [chosen ?? saved, next => {
    latest.current = next
    setChosen(next)
    writes.current = writes.current.then(() => latest.current === next && save(next)).then(() => { if (latest.current === next) setChosen(null) })
  }]
}

/** @param {object} props `partners` is everyone who can be in a group. */
export function CreateGroup({ partners, avatars, ...props }) {
  return <CrewProvider {...{ partners, avatars }}><Create partners={partners} {...props} /></CrewProvider>
}
function Create({ partners, t, close, done }) {
  const notify = useToast()
  const { value: projects } = useProjects(call)
  const [form, setForm] = useState({ name: '', avatar: '', members: [], projectIds: [], upload: null })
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
      const group = await call('groups/create', { members, avatar: form.avatar, projectIds: form.projectIds, ...(name && { name }) })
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
      <Identity group={form} picture={upload?.url} t={t} name={form.name} placeholder={own.slice(0, NAME_MAX) || t.name} onName={name => change({ name })}
        onAvatar={async avatar => change({ avatar, upload: null })} onUpload={async upload => change({ upload })} />
      <Members autoFocus partners={partners} value={members} onChange={members => change({ members })} t={t} />
      <Projects projects={projects ?? []} value={form.projectIds} onChange={projectIds => change({ projectIds })} t={t} />
    </div></Dialog>
}

/** @param {object} props Every choice is saved at once. `request` asks about this group and `changed` is told what it answers. */
export function GroupSettings({ group, t, request, changed, close, deleted }) {
  const notify = useToast()
  const { value: projects } = useProjects(call)
  const crew = useCrew()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const save = async patch => changed(await request('groups/update', patch))
  const change = patch => void save(patch).catch(refused)
  const name = useSavedText(group.name, async text => { if (text.trim()) await save({ name: text.trim() }) })
  const refused = error => notify(reason(error))
  const [ids, chooseMembers] = useChoice(group.members.map(row => row.id), members => save({ members }).catch(refused))
  const [projectIds, chooseProjects] = useChoice(group.projectIds, projectIds => save({ projectIds }).catch(refused))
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
      <Members keep partners={[...crew.values()]} value={ids} onChange={chooseMembers} t={t} />
      <Projects projects={projects ?? []} value={projectIds} onChange={chooseProjects} t={t} />
      <SettingGroup title={t.answering}>
        <SettingRow label={t.who} help={t.whoHelp}><Select aria-label={t.who} value={answers === 'one' ? answererId : answers}
          onValueChange={value => change(['all', 'mentioned'].includes(value) ? { answers: value, answererId: null } : { answers: 'one', answererId: value })}
          options={[{ value: 'all', label: t.everyone }, { value: 'mentioned', label: t.onlyMentioned }, { label: t.appointed, options: group.members.map(row => ({ value: row.id, label: crew.get(row.id)?.name ?? row.name })) }]} /></SettingRow>
        <SettingRow label={t.busy} help={t.busyHelp}><Select aria-label={t.busy} value={String(group.waitMinutes)} onValueChange={value => change({ waitMinutes: Number(value) })}
          options={[0, 1, 2, 5].map(minutes => ({ value: String(minutes), label: minutes ? t.within(minutes) : t.atOnce }))} /></SettingRow>
        <SettingRow label={t.most} help={t.mostHelp}><Select aria-label={t.most} value={String(group.maxSpeakers)} onValueChange={value => change({ maxSpeakers: Number(value) })}
          options={[...new Set([1, 2, 3, 5, 8, group.maxSpeakers])].sort((a, b) => a - b).map(count => ({ value: String(count), label: t.upTo(count) }))} /></SettingRow>
      </SettingGroup>
      <Button variant="ghost" className="gc-remove" onClick={() => setSure(true)}>{t.delete}</Button>
    </div>
    {sure && <Dialog open className="gc-sure" title={t.deleteSure(group.name)} closeLabel={t.close} onOpenChange={() => { if (!busy) setSure(false) }}
      footer={<><Button data-autofocus disabled={busy} onClick={() => setSure(false)}>{t.cancel}</Button><Button variant="danger" busy={busy} onClick={remove}>{t.confirmDelete}</Button></>}><p>{t.deleteWarning}</p></Dialog>}
  </Dialog>
}
