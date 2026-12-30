import React, { useEffect, useRef, useState } from 'react'
import { Button, ClippedText, Dialog, HelpTip, Input } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { AvatarCache, PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { SavedText, useSaveMark } from '../../../packages/ui/saving.jsx'
import { LinkChips } from '../partners/parts.jsx'
import './projects.css'

const copy = {
  zh: {
    createTitle: '新建项目',
    editTitle: '项目设置',
    nameLabel: '项目名称',
    namePlaceholder: '输入项目名称',
    foldersLabel: '关联文件夹',
    primaryTag: '主文件夹',
    setPrimary: '设为主文件夹',
    removeFolder: '移除文件夹',
    addFolder: '添加文件夹',
    nextMessageHint: '修改文件夹后，已有对话从下一条消息开始生效。',
    partnersLabel: '伙伴',
    partnersHelp: ['伙伴的说明', '伙伴可以带着自己的人格、记忆和能力来做这个项目。在项目里新建对话时选择 TA。'],
    leaveTitle: name => `移除 ${name}？`,
    leaveHint: count => `TA 在这个项目里的 ${count} 个对话会变为未关联伙伴。`,
    addPartner: '添加伙伴',
    removePartner: '移除',
    cancel: '取消',
    create: '创建',
    close: '关闭',
    accessDenied: '文件夹授权已失效，请重新添加',
    failed: '操作失败，请重试',
  },
  en: {
    createTitle: 'New project',
    editTitle: 'Project settings',
    nameLabel: 'Project name',
    namePlaceholder: 'Enter project name',
    foldersLabel: 'Folders',
    primaryTag: 'Primary',
    setPrimary: 'Set as primary',
    removeFolder: 'Remove folder',
    addFolder: 'Add folder',
    nextMessageHint: 'Folder changes apply to existing chats from their next message.',
    partnersLabel: 'Partners',
    partnersHelp: ['About partners', 'A partner can work on this project with its own personality, memory and abilities. Choose it when you start a chat in the project.'],
    leaveTitle: name => `Remove ${name}?`,
    leaveHint: count => `${count} ${count === 1 ? 'chat' : 'chats'} with this partner in the project will have no partner.`,
    addPartner: 'Add partner',
    removePartner: 'Remove',
    cancel: 'Cancel',
    create: 'Create',
    close: 'Close',
    accessDenied: 'Folder permission expired. Please add it again.',
    failed: 'Action failed. Please try again.',
  },
}

function folderName(path) {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts.at(-1) || path
}

const NAME_MAX = 80, FOLDERS_MAX = 16
const shownFolder = item => ({ path: item.path, name: item.name || folderName(item.path) })
const pathsOf = folders => folders.map(item => item.path)
const refused = (t, error) => error?.code === 'access-denied' ? t.accessDenied : t.failed

/** The folders of a project, the primary one first. `change` gets the next list. */
function Folders({ t, folders, disabled, mark, hint, notify, change }) {
  const [picking, setPicking] = useState(false)
  const off = disabled || picking
  async function add() {
    setPicking(true)
    try {
      const picked = await window.vora.request('desktop/addProject', {})
      if (picked?.path && !folders.some(item => item.path === picked.path)) change([...folders, shownFolder({ path: picked.path, name: picked.title })])
    } catch { notify(t.failed) }
    finally { setPicking(false) }
  }
  return <div className="project-field">
    <span className="vora-kept-name">{t.foldersLabel}{mark}</span>
    {folders.length > 0 && <ul className="project-folder-list">
      {folders.map((item, index) => <li key={item.path} className="project-folder-row">
        <Icon name="folder" size={16} absoluteStrokeWidth={false} />
        <div className="project-folder-meta">
          <strong>{item.name}</strong>
          <ClippedText as="small" text={item.path} />
        </div>
        {index === 0
          ? <span className="project-primary-tag">{t.primaryTag}</span>
          : <Button size="sm" variant="ghost" disabled={off} onClick={() => change([item, ...folders.filter(row => row !== item)])}>{t.setPrimary}</Button>}
        <Button size="icon" variant="ghost" disabled={off} aria-label={t.removeFolder} onClick={() => change(folders.filter(row => row !== item))}>
          <Icon name="close" size={14} />
        </Button>
      </li>)}
    </ul>}
    <Button variant="ghost" className="project-add-folder" disabled={off || folders.length >= FOLDERS_MAX} onClick={add}>
      <Icon name="plus" size={15} /><span>{t.addFolder}</span>
    </Button>
    {hint && <p className="project-dialog-hint">{hint}</p>}
  </div>
}

/** The partners linked to a project; `add` and `remove` get one of them. */
function Partners({ t, linked, disabled, mark, avatars, notify, add, remove }) {
  const [partners, setPartners] = useState([])
  useEffect(() => {
    let live = true
    // A project saves without the list; its linked partners are known already.
    window.vora.request('partners/list', {}).then(value => { if (live) setPartners(value.partners) }, () => { if (live) notify(t.failed) })
    return () => { live = false }
  }, [])
  const chip = partner => ({ id: partner.id, label: partner.name, icon: <PartnerAvatar partner={partner} /> })
  return <div className="project-field">
    <span className="project-field-name">{t.partnersLabel}<HelpTip label={t.partnersHelp[0]}>{t.partnersHelp[1]}</HelpTip>{mark}</span>
    <AvatarCache.Provider value={avatars}><LinkChips addLabel={t.addPartner} removeLabel={t.removePartner} disabled={disabled} items={linked.map(chip)}
      options={partners.filter(item => !linked.some(row => row.id === item.id)).map(chip)}
      onAdd={id => add(partners.find(item => item.id === id))} onRemove={id => remove(linked.find(item => item.id === id))} /></AvatarCache.Provider>
  </div>
}

function Create({ t, close, notify, avatars, nested, onSaved }) {
  const [name, setName] = useState('')
  const [folders, setFolders] = useState([])
  const [linked, setLinked] = useState([])
  const [saving, setSaving] = useState(false)
  async function submit() {
    const trimmed = name.trim()
    if (!trimmed || saving) return
    setSaving(true)
    try {
      onSaved?.(await window.vora.request('projects/create', { name: trimmed, folders: pathsOf(folders), ...(nested ? {} : { partners: linked.map(item => item.id) }) }))
      close()
    } catch (error) { notify(refused(t, error)) }
    finally { setSaving(false) }
  }
  return <Dialog open className="project-dialog" dirty={!saving && Boolean(name.trim() || folders.length || linked.length)} onOpenChange={open => { if (!open && !saving) close() }}
    title={t.createTitle} closeLabel={t.cancel}
    footer={<>
      <Button disabled={saving} onClick={close}>{t.cancel}</Button>
      <Button variant="primary" busy={saving} disabled={!name.trim()} onClick={submit}>{t.create}</Button>
    </>}>
    <div className="project-dialog-body">
      <label className="project-field">
        <span>{t.nameLabel}</span>
        <Input autoFocus readOnly={saving} value={name} maxLength={NAME_MAX} placeholder={t.namePlaceholder} aria-label={t.nameLabel}
          onChange={event => setName(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && name.trim() && !event.nativeEvent.isComposing) void submit() }} />
      </label>
      <Folders {...{ t, folders, notify }} disabled={saving} change={next => {
        // The first folder names a project that has no name yet.
        if (next.length > folders.length) setName(now => now.trim() ? now : next.at(-1).name)
        setFolders(next)
      }} />
      {!nested && <Partners {...{ t, linked, avatars, notify }} disabled={saving} add={partner => setLinked(list => [...list, partner])} remove={partner => setLinked(list => list.filter(item => item !== partner))} />}
    </div>
  </Dialog>
}

/** Everything here is saved as it is changed (DESIGN.md §6.7). */
function Edit({ t, project, close, notify, avatars, onSaved }) {
  const [now, setNow] = useState(project)
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(null)
  const folders = useSaveMark(), partners = useSaveMark()
  const folderRows = now.folders.map(shownFolder)
  const latest = useRef(now)
  latest.current = now
  async function save(changes) {
    const next = await window.vora.request('projects/update', { projectId: project.id, ...changes })
    setNow(next)
    onSaved?.(next)
  }
  /** One of several choices made at once; what the Host refuses leaves the list as it was. */
  async function choose(changes) {
    setBusy(true)
    try { await save(changes); return true }
    catch (error) { notify(refused(t, error)); return false }
    finally { setBusy(false) }
  }
  const link = change => partners.follow(() => choose({ partners: change(latest.current.partners.map(item => item.id)) }))
  const unlink = ({ id }) => link(ids => ids.filter(item => item !== id))
  async function remove(partner) {
    setBusy(true)
    try {
      const { tasks } = await window.vora.request('tasks/list', {})
      const count = tasks.filter(task => task.project?.id === project.id && task.partner?.id === partner.id).length
      if (count) setLeaving({ partner, count })
      else await unlink(partner)
    } catch { notify(t.failed) }
    finally { setBusy(false) }
  }
  return <Dialog open className="project-dialog" onOpenChange={open => { if (!open) close() }} title={t.editTitle} closeLabel={t.close}>
    <div className="project-dialog-body">
      <SavedText label={t.nameLabel} value={now.name} maxLength={NAME_MAX} placeholder={t.namePlaceholder} clean={text => text.trim() || now.name}
        onSave={name => save({ name }).catch(() => { throw Error('') })} />
      <Folders {...{ t, notify }} folders={folderRows} disabled={busy} mark={folders.mark} hint={t.nextMessageHint} change={next => folders.follow(() => choose({ folders: pathsOf(next) }))} />
      <Partners {...{ t, avatars, notify }} linked={now.partners} disabled={busy} mark={partners.mark} add={({ id }) => link(ids => [...ids, id])} remove={remove} />
    </div>
    {leaving && <Dialog open title={t.leaveTitle(leaving.partner.name)} description={t.leaveHint(leaving.count)} closeLabel={t.cancel} onOpenChange={open => { if (!open) setLeaving(null) }}
      footer={<><Button autoFocus onClick={() => setLeaving(null)}>{t.cancel}</Button>
        <Button variant="danger" onClick={() => { setLeaving(null); void unlink(leaving.partner) }}>{t.removePartner}</Button></>} />}
  </Dialog>
}

/**
 * Create or edit a multi-folder project.
 * @param {object} props `nested` is a project made while linking it to something, which then links it itself.
 */
export function ProjectDialog({ mode, lang, ...props }) {
  const t = copy[lang] ?? copy.zh
  return mode === 'edit' ? <Edit t={t} {...props} /> : <Create t={t} {...props} />
}
