/** What became of something the partner needed the user for: a line for an approval, the questions with their answers for a question. */
import React, { Suspense } from 'react'
import { Settled } from './Approval.jsx'
import { Replied } from './Question.jsx'

const InstallReceipt = React.lazy(() => import('../win-aigc/InstallCard.jsx').then(({ InstallReceipt }) => ({ default: InstallReceipt })))

/** @param {object} props `nested` in a work item, which lists this row's seq itself. */
export function Decision({ item, partnerName, nested = false }) {
  const { content, clientId, seq: stored } = item.message, seq = nested ? undefined : stored
  if (item.kind === 'question') return <Replied {...{ questions: content.questions, answer: content.answer, outcome: content.outcome, by: content.by, name: partnerName, seq }} id={clientId?.replace(/^question:/, '')} />
  if (content.outcome === 'allowed' && content.receipt?.app === 'win-aigc' && content.receipt.batch) return <Suspense fallback={null}><InstallReceipt batch={content.receipt.batch} seq={seq} /></Suspense>
  return <Settled row={{ ...content, call: item.call, id: clientId?.replace(/^approval:/, '') }} seq={seq} />
}

/** The decisions of a work item, as its children. */
export const decisionsOf = (item, partnerName) => item.decisions.map(row => <Decision key={row.key} item={row} partnerName={partnerName} nested />)
