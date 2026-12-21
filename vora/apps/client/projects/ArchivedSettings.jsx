import React, { useCallback, useEffect, useState } from 'react'
import { Button, Dialog } from '../../../packages/ui/index.jsx'
import { rosterChanged } from '../conversation/session.mjs'
import './projects.css'

const copy = {
  zh: {
    heading: '已归档',
    projects: '项目',
    chats: '会话',
    emptyProjects: '没有已归档的项目',
    emptyChats: '没有已归档的会话',
    untitled: '新任务',
    restore: '恢复',
    delete: '删除',
    cancel: '取消',
    deleteProjectTitle: '删除项目',
    deleteProjectWarning: name => `将永久删除项目「${name}」及其中的所有会话。文件夹及其中的文件不会被删除。`,
    deleteChatTitle: '删除会话',
    deleteChatWarning: '这项操作将永久删除会话记录，文件夹及其中的文件不会被删除。',
    failed: '操作失败，请重试',
    loading: '正在加载',
  },
  en: {
    heading: 'Archived',
    projects: 'Projects',
    chats: 'Chats',
    emptyProjects: 'No archived projects',
    emptyChats: 'No archived chats',
    untitled: 'New task',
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

  return <div className="archived-settings">
    <h3>{t.heading}</h3>
    {loading ? <p className="archived-empty">{t.loading}</p> : <>
      <section className="archived-section">
        <h4>{t.projects}</h4>
        {!projects.length ? <p className="archived-empty">{t.emptyProjects}</p> : projects.map(item => (
          <div key={item.id} className="pref-row archived-row">
            <span className="archived-meta">
              <strong>{item.name}</strong>
              {item.folders.length > 0 && <small>{item.folders.map(f => f.name).join(' · ')}</small>}
            </span>
            <div>
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={() => run(() => window.vora.request('projects/update', { projectId: item.id, archived: false }))}>{t.restore}</Button>
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={() => setConfirm({ kind: 'project', id: item.id, name: item.name })}>{t.delete}</Button>
            </div>
          </div>
        ))}
      </section>
      <section className="archived-section">
        <h4>{t.chats}</h4>
        {!tasks.length ? <p className="archived-empty">{t.emptyChats}</p> : tasks.map(item => (
          <div key={item.id} className="pref-row archived-row">
            <span className="archived-meta">
              <strong>{item.title || t.untitled}</strong>
              {item.project && <small>{item.project.name}</small>}
            </span>
            <div>
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={() => run(() => window.vora.request('tasks/archive', { sessionId: item.id, archived: false }))}>{t.restore}</Button>
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={() => setConfirm({ kind: 'task', id: item.id, name: item.title || t.untitled })}>{t.delete}</Button>
            </div>
          </div>
        ))}
      </section>
    </>}
    {confirm && <Dialog open onOpenChange={open => { if (!open) setConfirm(null) }}
      title={confirm.kind === 'project' ? t.deleteProjectTitle : t.deleteChatTitle}
      description={confirm.kind === 'project' ? t.deleteProjectWarning(confirm.name) : t.deleteChatWarning}
      closeLabel={t.cancel}
      footer={<>
        <Button onClick={() => setConfirm(null)}>{t.cancel}</Button>
        <Button variant="danger" disabled={busy} onClick={confirmDelete}>{t.delete}</Button>
      </>} />}
  </div>
}
