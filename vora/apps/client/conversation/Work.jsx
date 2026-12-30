/** What a partner did while it kept talking, as the conversation shows it once it is done. */
import React from 'react'
import { QuoteBlock, WorkItem } from './Cards.mjs'
import { decisionsOf } from './Decision.jsx'
import { StepList } from './Steps.mjs'
import './work.css'

/** What a finished task was asked for, when other things were said since, and how it went. */
export function TaskResult({ task, lang, store, chatId, transcript, name, shown, onJump }) {
  return <>
    {task.quote && <QuoteBlock quote={{ role: 'user', text: task.quote.text }} partnerName={name} onJump={() => onJump(task.quote.messageId)} />}
    {task.item?.list && <StepList steps={task.item.list} going={false} lang={lang} />}
    {task.item?.steps.length > 0 && <WorkItem item={task.item} live={false} lang={lang} startOf={() => task.startedAt} transcript={transcript} codeView={false} store={store} chatId={chatId} shown={shown}>{decisionsOf(task.item, name)}</WorkItem>}
  </>
}
