import React, { useCallback, useEffect, useState } from 'react'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { SettingGroup, SettingRow } from '../../../packages/ui/settings.jsx'
import { rosterChanged } from '../conversation/session.mjs'
import './projects.css'

const copy = {
  zh: {
    projects: '项目',
    chats: '对话',
    emptyProjects: '没有已归档的项目',
    emptyChats: '没有已归档的对话',
    untitled: '新对话',
    restore: '恢复',
    delete: '删除',
    cancel: '取消',
    deleteProjectTitle: '删除项目',
    deleteProjectWarning: name => `将永久删除项目「${name}」及其中的所有对话。文件夹及其中的文件不会被删除。`,
    deleteChatTitle: '删除对话',
    deleteChatWarning: '这项操作将永久删除对话记录，文件夹及其中的文件不会被删除。',
    failed: '操作失败，请重试',
    loading: '正在加载',
  },
  en: {
    projects: 'Projects',
    chats: 'Chats',
    emptyProjects: 'No archived projects',
    emptyChats: 'No archived chats',
    untitled: 'New chat',
    restore: 'Restore',
    delete: 'Delete',
    cancel: 'Cancel',
    deleteProjectTitle: 'Delete project',
    deleteProjectWarning: name => `This permanently deletes project "${name}" and all its chats. Your folders and files will not be deleted.`,
    deleteChatTitle: 'Delete chat',
    deleteChatWarning: 'This permanently deletes the chat history. Your folders and files will not be deleted.',
    failed: 'Action failed. Please try again.',
    loading: 'Loading',
  },
}

/**
 * Archived projects and conversations management inside Settings.
 * @param {object} props
 */
export function ArchivedSettings({ lang, notify }) {
  const t = copy[lang] ?? copy.zh
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)

  const reload = useCallback(async () => {
    try {
      const [projRes, taskRes] = await Promise.all([
        window.vora.request('projects/list', { archived: true }),
        window.vora.request('tasks/list', { archived: true }),
      ])
      setProjects(projRes.projects ?? [])
      setTasks(taskRes.tasks ?? [])
    } catch {
      notify(t.failed)
    } finally {
      setLoading(false)
    }
  }, [notify, t.failed])

  useEffect(() => { void reload() }, [reload])

  async function run(action) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      rosterChanged()
      await reload()
    } catch {
      notify(t.failed)
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!confirm) return
    const target = confirm
    setConfirm(null)
    await run(async () => {
      if (target.kind === 'project') {
        await window.vora.request('projects/delete', { projectId: target.id })
      } else {
        await window.vora.request('tasks/delete', { sessionId: target.id })
      }
    })
  }

  const row = (kind, item, name, hint, restore) => <SettingRow key={item.id} label={name} hint={hint}>
    <Button variant="ghost" disabled={busy} onClick={() => setConfirm({ kind, id: item.id, name })}>{t.delete}</Button>
    <Button disabled={busy} onClick={() => run(restore)}>{t.restore}</Button>
  </SettingRow>

  return <>
    {loading ? <p className="setting-empty" role="status">{t.loading}</p> : <>
      <SettingGroup title={t.projects}>
        {!projects.length ? <p className="setting-empty">{t.emptyProjects}</p> : projects.map(item =>
          row('project', item, item.name, item.folders.map(folder => folder.name).join(lang === 'en' ? ', ' : '、'),
            () => window.vora.request('projects/update', { projectId: item.id, archived: false })))}
      </SettingGroup>
      <SettingGroup title={t.chats}>
        {!tasks.length ? <p className="setting-empty">{t.emptyChats}</p> : tasks.map(item =>
          row('task', item, item.title || t.untitled, item.project?.name,
            () => window.vora.request('tasks/archive', { sessionId: item.id, archived: false })))}
      </SettingGroup>
    </>}
    {confirm && <Dialog open onOpenChange={open => { if (!open) setConfirm(null) }}
      title={confirm.kind === 'project' ? t.deleteProjectTitle : t.deleteChatTitle}
      description={confirm.kind === 'project' ? t.deleteProjectWarning(confirm.name) : t.deleteChatWarning}
      closeLabel={t.cancel}
      footer={<>
        <Button onClick={() => setConfirm(null)}>{t.cancel}</Button>
        <Button variant="danger" disabled={busy} onClick={confirmDelete}>{t.delete}</Button>
      </>} />}
  </>
}
