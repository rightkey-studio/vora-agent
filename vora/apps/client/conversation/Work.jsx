/** What a partner does while it keeps talking: the tasks above the composer, and a finished one in the conversation. */
import React, { useMemo, useRef, useState } from 'react'
import { IconButton } from '../../../packages/partners/ui/controls.js'
import { DeleteIcon } from '../../../packages/partners/ui/icons.js'
import { Icon } from '../../../packages/icons/index.jsx'
import { HelpTip } from '../../../packages/ui/index.jsx'
import { DisclosureHead, Doing, Elapsed, ExploreStep, QuoteBlock, ThoughtStep, ToolStep, WorkItem } from './Cards.mjs'
import { StepCount, StepList, StepRows, useKeepEnd } from './Steps.mjs'
import { taskList } from './step-list.mjs'
import { workItem, workNotes } from './work-rows.mjs'
import { activity, groupSteps } from './work-text.mjs'
import './work.css'

const copy = {
  zh: { tasks: '后台任务', help: '由工作模型在后台做，做完把结果发到对话里。期间可以继续聊天，也可以补充要求或让它停下。', approval: '等你批准', question: '等你回答', queued: '排队中', stop: '停止任务', remove: '删除任务', noted: '收到补充' },
  en: { tasks: 'Background tasks', help: 'The work model does these in the background and posts the result in the chat. Meanwhile you can keep chatting, add to a task or have it stopped.', approval: 'Waiting for your approval', question: 'Waiting for your answer', queued: 'Queued', stop: 'Stop task', remove: 'Delete task', noted: 'Received' },
}

function Running({ task, lang, transcript, onStop }) {
  const t = copy[lang]
  const [open, setOpen] = useState(false)
  const { steps = [] } = useMemo(() => workItem(task.id, task.steps), [task.steps]) ?? {}
  const notes = workNotes(task.steps)
  const list = useMemo(() => taskList(task.steps ?? []), [task.steps])
  const now = list && (list.find(step => step.state === 'doing') ?? list.find(step => step.state === 'todo'))
  const row = useRef(null)
  useKeepEnd(row, [open, steps.length, notes.length, list?.length])
  const bodyId = 'pc-task-' + task.id
  const trace = { live: true, transcript, lang, codeView: false }
  return <li ref={row}>
    <div className="pc-queue-item" data-state={task.waiting ? 'waiting' : 'running'}>
      <DisclosureHead className="pc-task" open={open} controls={bodyId} onToggle={() => setOpen(!open)}>
        <span className="pc-queue-text">{task.text}</span>
        {(task.waiting || !open || !now) && <span className="pc-task-now">{task.waiting ? t[task.waiting] : <Doing {...now ? { verb: now.text } : activity(steps, false, lang)} busy />}</span>}
        {list && <StepCount steps={list} lang={lang} />}
        <Elapsed startedAt={task.startedAt} lang={lang} />
      </DisclosureHead>
      <IconButton label={t.stop} onClick={onStop}><Icon name="stop" size={14} /></IconButton>
    </div>
    {open && <ol id={bodyId} className="pc-work-body pc-task-steps pc-steps-scroll">
      {list && <li><StepRows steps={list} lang={lang} /></li>}
      {groupSteps(steps).map(step => step.kind === 'explore' ? <ExploreStep key={step.key} steps={step.steps} {...trace} />
        : step.kind === 'tool' ? <ToolStep key={step.key} step={step} {...trace} />
          : <ThoughtStep key={step.key} step={step} startedAt={NaN} transcript={transcript} lang={lang} />)}
      {notes.map(row => <li key={row.id} className="pc-step"><div className="pc-step-head" data-static="true"><Doing verb={t.noted} target={row.content.text} /></div></li>)}
    </ol>}
  </li>
}

/** The task under way, then those that wait for it. */
export function TaskPanel({ work, lang, transcript, onStop }) {
  const t = copy[lang]
  return <section className="pc-queue pc-tasks" aria-label={t.tasks}>
    <div className="pc-queue-head"><span className="pc-queue-title">{t.tasks}</span><HelpTip label={t.tasks}>{t.help}</HelpTip></div>
    <ol className="pc-queue-list">
    {work.map(task => task.startedAt ? <Running key={task.id} {...{ task, lang, transcript }} onStop={() => onStop(task.id)} />
      : <li key={task.id} className="pc-queue-item" data-state="queued"><span className="pc-queue-text">{task.text}</span><span className="pc-task-now">{t.queued}</span>
        <IconButton label={t.remove} onClick={() => onStop(task.id)}><DeleteIcon /></IconButton></li>)}
  </ol></section>
}

/** What a finished task was asked for, when other things were said since, and how it went. */
export function TaskResult({ task, lang, store, chatId, transcript, name, shown, onJump }) {
  return <>
    {task.quote && <QuoteBlock quote={{ role: 'user', text: task.quote.text }} partnerName={name} onJump={() => onJump(task.quote.messageId)} />}
    {task.item?.list && <StepList steps={task.item.list} going={false} lang={lang} />}
    {task.item?.steps.length > 0 && <WorkItem item={task.item} live={false} lang={lang} startOf={() => task.startedAt} transcript={transcript} codeView={false} partnerName={name} store={store} chatId={chatId} shown={shown} />}
  </>
}
