/** What a conversation tells of its scheduled tasks: where one began, that it did not work, and that there are some. */
import React, { useMemo, useState } from 'react'
import { Button, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { schedules, useSchedules } from './store.mjs'
import { copy, lateText, whenText } from './words.mjs'
import './schedules.css'

/** Shows a task in the list beside its conversation; the shell opens it (`openSchedule` in main.jsx). */
export const showTask = taskId => window.dispatchEvent(new CustomEvent('vora:open-schedule', { detail: taskId ?? null }))

/** Where the time of a task began a turn: in the place of the time line. `message` keeps the title, for a task that is gone. */
export function Fired({ message, lang }) {
  const { taskId, title, dueAt, late } = message.content, task = useSchedules().tasks.find(row => row.id === taskId)
  return <button type="button" className="sc-from" disabled={!task} onClick={() => showTask(taskId)}><Icon name="schedule" size={12} absoluteStrokeWidth={false} />
    <span><time dateTime={new Date(message.createdAt).toISOString()}>{whenText(message.createdAt, lang)}</time> · {task?.title ?? title}{late && lateText(dueAt, message.createdAt, lang)}</span></button>
}

/** @returns {object[]} The tasks of a conversation. */
export function useTasksOf(chatId) {
  const { tasks } = useSchedules()
  return useMemo(() => tasks.filter(task => task.chatId === chatId), [tasks, chatId])
}

/** Has a task done again; where it is done is where the user is. */
export function useRetry() {
  const notify = useToast()
  return task => schedules.run(task).catch(error => notify(error.message))
}

/** Under the last words of a time that did not work. `silent` when nobody said there why. */
export function Failed({ task, silent, lang }) {
  const t = copy[lang], retry = useRetry(), [busy, setBusy] = useState(false)
  return <div className="sc-failed" role="status"><span>{t.badly(silent ? task.runs[0].result : '')}</span><Button size="sm" variant="ghost" busy={busy} onClick={() => { setBusy(true); void retry(task).finally(() => setBusy(false)) }}>{t.retry}</Button></div>
}

/** In the heading of a conversation that has tasks, unless they stand beside it already. */
export function TasksButton({ chatId, lang }) {
  const { beside } = useSchedules(), { length } = useTasksOf(chatId), label = copy[lang].count(length)
  return length > 0 && beside !== chatId && <Tooltip label={label}><Button size="icon" variant="ghost" aria-label={label} onClick={() => showTask()}><Icon name="schedule" size={16} absoluteStrokeWidth={false} /></Button></Tooltip>
}
