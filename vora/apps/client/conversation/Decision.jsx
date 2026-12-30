/** What became of something the partner needed the user for: a line for an approval, the questions with their answers for a question. */
import React, { Suspense } from 'react'
import { ApprovedIcon, RejectedIcon } from '../../../packages/partners/ui/icons.js'
import { Replied } from './Question.jsx'

const InstallReceipt = React.lazy(() => import('../win-aigc/InstallCard.jsx').then(({ InstallReceipt }) => ({ default: InstallReceipt })))
const OUTCOMES = { allowed: '已批准', rejected: '已拒绝', cancelled: '审批已取消' }

/** @param {object} props `nested` in a work item, which lists this row's seq itself. */
export function Decision({ item, partnerName, nested = false }) {
  const { content, clientId, seq: stored } = item.message, seq = nested ? undefined : stored
  if (item.kind === 'question') return <Replied {...{ questions: content.questions, answer: content.answer, outcome: content.outcome, by: content.by, name: partnerName, seq }} id={clientId?.replace(/^question:/, '')} />
  if (content.outcome === 'allowed' && content.receipt?.app === 'win-aigc' && content.receipt.batch) return <Suspense fallback={null}><InstallReceipt batch={content.receipt.batch} seq={seq} /></Suspense>
  // A chat that was cleared shows nothing of it, so this one was turned down.
  const cleared = content.toolName === 'chat_clear', outcome = OUTCOMES[content.outcome] ?? content.outcome
  return <div className="pc-decision" data-kind="approval" data-outcome={content.outcome} data-seq={seq}>{content.outcome === 'allowed' && !cleared ? <ApprovedIcon /> : <RejectedIcon />}
    <span>{cleared ? '没有清空聊天记录' : `${content.by ? `${outcome}（${content.by}）` : outcome}：${content.reason || content.toolName || '操作'}`}</span></div>
}

/** The decisions of a work item, as its children. */
export const decisionsOf = (item, partnerName) => item.decisions.map(row => <Decision key={row.key} item={row} partnerName={partnerName} nested />)
