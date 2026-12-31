/** Making a group, and its settings. */
import React, { useRef, useState } from 'react'
import { Button, Dialog, Keys, Select, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingGroup, SettingRow } from '../../../packages/ui/settings.jsx'
import { reason, useSaveMark, useSavedText } from '../../../packages/ui/saving.jsx'
import { freshAvatar } from '../../../packages/partners/core/groups/avatar.js'
import { ApiError } from '../../../packages/client-api/index.mjs'
import { NAME_MAX, Portrait, useProjects } from '../partners/parts.jsx'
import { submitKeys } from '../partners/Templates.jsx'
import { Members, Projects } from './Choices.jsx'
import { FacePicker } from './FacePicker.jsx'
import { CrewProvider, GroupFace, useCrew } from './parts.jsx'

const call = (op, payload) => window.vora.request(op, payload).catch(error => { throw new ApiError(error.code) })

/** Picture and name of a group, laid out as a partner's. */
function Identity({ group, picture, t, onAvatar, ...props }) {
  return <Portrait {...props} words={{ change: t.changePicture, picture: t.picture, upload: t.upload, name: t.name, type: t.pictureType, size: t.pictureSize }}
    face={<GroupFace id={group.id} avatar={group.avatar} picture={picture} />} library={<FacePicker avatar={picture ? '' : group.avatar} onChange={onAvatar} t={t} />} />
}

/** A choice that shows at once and is saved behind: of several made in a row only the latest is still sent. The third part is its mark. */
function useChoice(saved, save) {
  const { mark, follow } = useSaveMark()
  const [chosen, setChosen] = useState(null)
  const latest = useRef(null)
  const writes = useRef(Promise.resolve())
  return [chosen ?? saved, next => {
    void follow(() => {
      latest.current = next
      setChosen(next)
      // One that a later choice took the place of says nothing: the later one tells.
      const kept = writes.current.then(() => latest.current !== next || save(next))
      writes.current = kept.then(() => { if (latest.current === next) setChosen(null) })
      return kept
    })
  }, mark]
}

/** @param {object} props `partners` is everyone who can be in a group; `groups` are those there are, whose colours the new one avoids. */
export function CreateGroup({ partners, avatars, ...props }) {
  return <CrewProvider {...{ partners, avatars }}><Create partners={partners} {...props} /></CrewProvider>
}
function Create({ partners, groups, t, close, done }) {
  const notify = useToast()
  const { value: projects } = useProjects(call)
  const [form, setForm] = useState(() => ({ name: '', avatar: freshAvatar(groups.map(group => group.avatar)), members: [], projectIds: [], upload: null }))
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
      // The group exists by now, so a refused picture leaves it with the one it had here before.
      if (upload) await call('groups/avatar/upload', { groupId: group.id, mediaType: upload.mediaType, data: upload.data }).catch(() => notify(t.pictureLater))
      done(group)
    } catch (failure) {
      setError(reason(failure))
      setBusy(false)
    }
  }
  return <Dialog open className="gc-dialog" title={t.createTitle} closeLabel={t.close} closeButton dirty={!busy && Boolean(form.name.trim() || upload || form.projectIds.length || members.length)} onOpenChange={open => { if (!open && !busy) close() }}
    footer={<Button variant="primary" busy={busy} disabled={!ready} onClick={submit}>{t.create}<Keys keys={submitKeys} /></Button>}>
    <div className="gc-form" onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() } }}>
      {error && <SettingAlert>{error}</SettingAlert>}
      <Identity group={form} picture={upload?.url} t={t} name={form.name} placeholder={own.slice(0, NAME_MAX) || t.name} onName={name => change({ name })}
        onAvatar={avatar => change({ avatar, upload: null })} onUpload={async upload => change({ upload })} />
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
  const refused = error => { notify(reason(error)); return false }
  const change = patch => save(patch).catch(refused)
  const name = useSavedText(group.name, name => save({ name }), text => text.trim() || group.name)
  const upload = useSaveMark()
  const [ids, chooseMembers, membersKept] = useChoice(group.members.map(row => row.id), members => save({ members }).catch(refused))
  const [projectIds, chooseProjects, projectsKept] = useChoice(group.projectIds, projectIds => save({ projectIds }).catch(refused))
  const [avatar, chooseAvatar, avatarKept] = useChoice(group.avatar, avatar => save({ avatar }).catch(refused))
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
      <Identity group={{ ...group, avatar }} t={t} name={name.text} nameError={name.error} mark={name.mark ?? avatarKept ?? upload.mark} onName={name.change} onSettle={() => name.text.trim() ? name.settle() : name.reset()}
        onAvatar={chooseAvatar} onUpload={async ({ mediaType, data }) => { changed(await request('groups/avatar/upload', { mediaType, data })); upload.follow(() => true) }} />
      <Members keep partners={[...crew.values()]} value={ids} onChange={chooseMembers} mark={membersKept} t={t} />
      <Projects projects={projects ?? []} value={projectIds} onChange={chooseProjects} mark={projectsKept} t={t} />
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
