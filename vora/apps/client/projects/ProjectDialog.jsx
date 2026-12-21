import React, { useState } from 'react'
import { Button, Dialog, Input } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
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
    nextMessageHint: '修改文件夹后，已有会话从下一条消息开始生效。',
    cancel: '取消',
    create: '创建',
    save: '保存',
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
    cancel: 'Cancel',
    create: 'Create',
    save: 'Save',
    accessDenied: 'Folder permission expired. Please add it again.',
    failed: 'Action failed. Please try again.',
  },
}

function folderName(path) {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts.at(-1) || path
}

/**
 * Create or edit a multi-folder project.
 * @param {object} props
 */
export function ProjectDialog({ mode, project, lang, close, notify, onSaved }) {
  const t = copy[lang] ?? copy.zh
  const [name, setName] = useState(project?.name ?? '')
  const [folders, setFolders] = useState(() => (project?.folders ?? []).map(item => ({ path: item.path, name: item.name || folderName(item.path) })))
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)

  async function addFolder() {
    if (busy || folders.length >= 16) return
    setBusy(true)
    try {
      const picked = await window.vora.request('desktop/addProject', {})
      if (!picked?.path) return
      setFolders(prev => {
        if (prev.some(item => item.path === picked.path)) return prev
        return [...prev, { path: picked.path, name: picked.title || folderName(picked.path) }]
      })
      setName(prev => (prev.trim() ? prev : (picked.title || folderName(picked.path))))
    } catch {
      notify(t.failed)
    } finally {
      setBusy(false)
    }
  }

  function makePrimary(index) {
    setFolders(prev => {
      if (index <= 0 || index >= prev.length) return prev
      const next = [...prev]
      const [chosen] = next.splice(index, 1)
      return [chosen, ...next]
    })
  }

  function removeFolder(index) {
    setFolders(prev => prev.filter((_, i) => i !== index))
  }

  async function submit() {
    const trimmed = name.trim()
    if (!trimmed || busy || saving) return
    setSaving(true)
    try {
      const paths = folders.map(item => item.path)
      const saved = mode === 'edit'
        ? await window.vora.request('projects/update', { projectId: project.id, name: trimmed, folders: paths })
        : await window.vora.request('projects/create', { name: trimmed, folders: paths })
      onSaved?.(saved)
      close()
    } catch (error) {
      notify(error?.code === 'access-denied' ? t.accessDenied : t.failed)
    } finally {
      setSaving(false)
    }
  }

  return <Dialog open className="project-dialog" onOpenChange={open => { if (!open && !saving) close() }}
    title={mode === 'edit' ? t.editTitle : t.createTitle} closeLabel={t.cancel}
    footer={<>
      <Button disabled={saving} onClick={close}>{t.cancel}</Button>
      <Button variant="primary" busy={saving} disabled={busy || !name.trim()} onClick={submit}>{mode === 'edit' ? t.save : t.create}</Button>
    </>}>
    <div className="project-dialog-body">
      <label className="project-field">
        <span>{t.nameLabel}</span>
        <Input autoFocus readOnly={saving} value={name} maxLength={80} placeholder={t.namePlaceholder} aria-label={t.nameLabel}
          onChange={event => setName(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && name.trim() && !event.nativeEvent.isComposing) void submit() }} />
      </label>
      <div className="project-field">
        <span>{t.foldersLabel}</span>
        {folders.length > 0 && <ul className="project-folder-list">
          {folders.map((item, index) => <li key={item.path} className="project-folder-row">
            <Icon name="folder" size={16} absoluteStrokeWidth={false} />
            <div className="project-folder-meta">
              <strong>{item.name}</strong>
              <small title={item.path}>{item.path}</small>
            </div>
            {index === 0
              ? <span className="project-primary-tag">{t.primaryTag}</span>
              : <Button size="sm" variant="ghost" disabled={busy || saving} onClick={() => makePrimary(index)}>{t.setPrimary}</Button>}
            <Button size="icon" variant="ghost" disabled={busy || saving} aria-label={t.removeFolder} onClick={() => removeFolder(index)}>
              <Icon name="close" size={14} />
            </Button>
          </li>)}
        </ul>}
        <Button variant="ghost" className="project-add-folder" disabled={busy || saving || folders.length >= 16} onClick={addFolder}>
          <Icon name="plus" size={15} /><span>{t.addFolder}</span>
        </Button>
        {mode === 'edit' && <p className="project-dialog-hint">{t.nextMessageHint}</p>}
      </div>
    </div>
  </Dialog>
}
