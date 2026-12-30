import React, { useEffect, useState } from 'react'
import { Button, Dialog, Input, Keys, Textarea, useToast } from '../../../packages/ui/index.jsx'
import { SettingAlert, SettingRow } from '../../../packages/ui/settings.jsx'
import { reason } from '../../../packages/ui/saving.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { GALLERY } from '../../../packages/partners/ui/avatars.js'
import { faceSpeaker } from '../../../packages/partners/core/partners/face-voices.js'
import { speech } from '../voice/model.mjs'
import { VOICES } from '../voice/speakers.mjs'
import { MessageVoices } from '../voice/VoicePicker.jsx'
import { workModes } from '../models/work-modes.mjs'
import { ModelLine } from './ModelLine.jsx'
import { Templates, submitKeys } from './Templates.jsx'
import { fromTemplate } from './templates.mjs'
import { DUTIES, DUTIES_HINT, DUTIES_MAX, JOB, JOB_HINT, JOB_MAX, SOUL_HINT, Capabilities, SYSTEM, Identity, LinkChips, capabilityLine, newProject, useConnectorList, useProjects, useRead } from './parts.jsx'

const randomFace = () => 'gallery:' + GALLERY[Math.floor(Math.random() * GALLERY.length)].id

const PAGES = { capabilities: '能力', soul: '性格与说话习惯', voice: '音色' }

/**
 * A new partner: only its name is required. Everything it could be given starts switched on, what the system lets it do is asked about first, and the model is the one
 * new tasks take. A template fills in who it is and leaves the rest of the form alone. The voice goes with the avatar until the user chooses one.
 * @param {object} props `onCreated` gets the partner before the dialog closes; `projectId` is a project it starts with.
 */
export function CreatePartner({ lang, call, projectId, onClose, onCreated }) {
  const notify = useToast()
  const [page, setPage] = useState('form')
  const [choosing, setChoosing] = useState(false)
  const [form, setForm] = useState(() => ({ name: '', avatar: randomFace(), upload: null, jobTitle: '', description: '', soul: '', projects: projectId ? [projectId] : [], route: null, off: { app: [], skill: [], connector: [] }, system: Object.fromEntries(SYSTEM.map(row => [row.id, 'ask'])) }))
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Nothing of a voice is offered where none can be made.
  const { model: voices } = speech.use(), speaker = form.speaker ?? faceSpeaker(form.avatar)
  useEffect(() => { speech.read().catch(() => {}) }, [])
  const change = patch => setForm(old => ({ ...old, ...patch }))
  const projects = useProjects(call)
  const models = useRead(() => call('partners/model', {}))
  const route = form.route ?? models.value?.route ?? null
  const modes = workModes((models.value?.workModes ?? []).filter(row => row.engine === route?.engine), lang)
  // Within one engine the way of working stays; another starts on its own.
  const modeOf = engine => engine === route.engine ? route.preset : models.value.workModes.find(row => row.engine === engine && row.isDefault)?.id
  const appList = useRead(async () => (await call('partners/apps', {})).apps)
  const skillList = useRead(async () => route ? (await call('partners/skills', { engine: route.engine })).skills : null, route?.engine)
  const connectorList = useConnectorList(call)
  const apps = (appList.value ?? []).map(app => ({ ...app, enabled: !form.off.app.includes(app.id) }))
  // A skill an App brings goes with the App.
  const skills = (skillList.value ?? []).filter(skill => !form.off.app.includes(skill.app)).map(skill => ({ ...skill, enabled: !form.off.skill.includes(skill.name) }))
  const connectors = (connectorList.value ?? []).map(row => ({ ...row, enabled: !form.off.connector.includes(row.id) }))
  const known = appList.value && connectorList.value && (skillList.value || !route)
  const failed = [models, appList, skillList, connectorList, projects].filter(read => read.error)
  const name = form.name.trim()
  const filled = [form.name, form.jobTitle, form.description, form.soul].some(text => text.trim()) || Boolean(form.upload)

  async function submit() {
    if (!name || busy) return
    setBusy(true)
    setError('')
    try {
      const off = { disabledApps: apps.filter(app => !app.enabled).map(app => app.id), disabledSkills: skills.filter(skill => !skill.enabled).map(skill => skill.name),
        disabledConnectors: connectors.filter(row => !row.enabled).map(row => row.id) }
      const partner = await call('partners/create', { name, avatar: form.avatar, projects: form.projects, ...off, system: form.system, ...(form.speaker ? { speaker: form.speaker } : {}),
        ...(form.jobTitle.trim() ? { jobTitle: form.jobTitle.trim() } : {}), ...(form.description.trim() ? { description: form.description.trim() } : {}), ...(form.soul.trim() ? { soul: form.soul.trim() } : {}), ...(route ? { model: route } : {}) })
      if (form.upload) await upload(partner.id)
      onCreated(partner)
      onClose()
    } catch (failure) {
      if (failure?.code === 'duplicate-name') setNameError(reason(failure))
      else setError(reason(failure))
      setBusy(false)
    }
  }
  // The partner exists by now, so a refused picture leaves it with the face it had.
  async function upload(partnerId) {
    try {
      const { version } = await call('partners/profile', { partnerId })
      await call('partners/avatar/upload', { partnerId, expectedVersion: version, mediaType: form.upload.mediaType, data: form.upload.data })
    } catch { notify('头像没有传上去，可以在伙伴设置里重新上传') }
  }
  const back = () => setPage('form')
  const chip = project => ({ id: project.id, label: project.name, icon: <Icon name="folder" size={14} /> })
  const link = id => setForm(old => ({ ...old, projects: [...new Set([...old.projects, id])] }))

  return <Dialog open className="partner-create" closeButton dirty={!busy && page === 'form' && filled} onOpenChange={open => { if (!open && !busy) page === 'form' ? onClose() : back() }}
    title={page === 'form' ? '新建伙伴' : <span className="partner-title"><Button size="icon" variant="ghost" aria-label="返回" onClick={back}><Icon name="chevronLeft" size={16} /></Button>{PAGES[page]}</span>}
    footer={page === 'form'
      ? <><Button disabled={busy} onClick={() => setChoosing(true)}><Icon name="grid" size={16} />模板</Button>
        <Button variant="primary" className="partner-submit" busy={busy} disabled={!name} onClick={submit}>创建<Keys keys={submitKeys} /></Button></>
      : <Button variant="primary" className="partner-submit" onClick={back}>完成</Button>}>
    {page === 'capabilities' ? <Capabilities {...{ apps, skills, connectors }} system={form.system} onChange={(kind, names, enabled) => setForm(old => kind === 'system' ? { ...old, system: { ...old.system, ...Object.fromEntries(names.map(id => [id, enabled])) } } : ({ ...old,
      off: { ...old.off, [kind]: enabled ? old.off[kind].filter(id => !names.includes(id)) : [...new Set([...old.off[kind], ...names])] } }))} />
      : page === 'soul' ? <Textarea className="partner-soul" aria-label={PAGES.soul} placeholder={SOUL_HINT} autoFocus value={form.soul} onChange={event => change({ soul: event.target.value })} />
      : page === 'voice' ? <MessageVoices {...{ lang, speaker }} onChoose={id => change({ speaker: id })} />
      : <div className="partner-form" onKeyDown={event => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() }
      }}>
        {error && <SettingAlert>{error}</SettingAlert>}
        {failed.length > 0 && <SettingAlert action={<Button size="sm" onClick={() => failed.forEach(read => read.reload())}>重试</Button>}>部分选项没有读到：{failed[0].error}</SettingAlert>}
        <Identity partner={{ kind: 'partner', avatar: form.avatar }} picture={form.upload?.url} name={form.name} nameError={nameError} autoFocus
          onAvatar={async avatar => change({ avatar, upload: null })} onUpload={async upload => change({ upload })} onName={name => { change({ name }); setNameError('') }} />
        <label className="project-field"><span>{JOB}</span><Input placeholder={JOB_HINT} maxLength={JOB_MAX} value={form.jobTitle} onChange={event => change({ jobTitle: event.target.value })} /></label>
        <label className="project-field"><span>{DUTIES}</span><Textarea placeholder={DUTIES_HINT} maxLength={DUTIES_MAX} value={form.description} onChange={event => change({ description: event.target.value })} /></label>
        <div className="partner-choices">
          <SettingRow label="性格"><Button variant="ghost" className="partner-value" onClick={() => setPage('soul')}>{form.soul.trim() ? '已填写' : '未填写'}<Icon name="chevronRight" size={14} /></Button></SettingRow>
          {voices?.phase !== 'unsupported' && <SettingRow label={PAGES.voice}><Button variant="ghost" className="partner-value" onClick={() => setPage('voice')}>{VOICES.find(row => row.id === speaker).name[lang]}<Icon name="chevronRight" size={14} /></Button></SettingRow>}
          <SettingRow label="项目"><LinkChips addLabel="关联项目" removeLabel="移除" create={newProject(link)} onAdd={link}
            items={(projects.value ?? []).filter(row => form.projects.includes(row.id)).map(chip)} options={(projects.value ?? []).filter(row => !form.projects.includes(row.id)).map(chip)}
            onRemove={id => setForm(old => ({ ...old, projects: old.projects.filter(row => row !== id) }))} /></SettingRow>
          <SettingRow label="能力"><Button variant="ghost" className="partner-value" disabled={!known} onClick={() => setPage('capabilities')}>{known ? capabilityLine(apps, skills, connectors) : '读取中'}<Icon name="chevronRight" size={14} /></Button></SettingRow>
          <SettingRow label="模型">{route
            ? <ModelLine {...{ call, lang, modes, route }} catalog={models.value.catalog} picks={models.value.picks} onPicks={picks => models.set(old => ({ ...old, picks }))}
              onRoute={next => { const preset = modeOf(next.engine); change({ route: { ...next, ...(preset ? { preset } : {}) } }) }} onMode={mode => change({ route: { ...route, preset: mode.id } })} />
            : <span className="partner-note">{models.value ? '暂无可用模型，可以创建后再选' : '读取中'}</span>}</SettingRow>
        </div>
      </div>}
    {choosing && <Templates onClose={() => setChoosing(false)} onUse={template => {
      change({ ...fromTemplate(template), upload: null })
      setNameError('')
      setChoosing(false)
    }} />}
  </Dialog>
}
