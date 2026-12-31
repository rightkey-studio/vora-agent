/** What waits for the user and belongs to no message, one at a time: above a group's composer, or at the end of a partner's chat. */
import React, { useReducer, useRef, useState } from 'react'
import { Button, ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { Face, Small, useSettle } from './parts.jsx'
import { REQUESTS } from './Requests.jsx'

/** @param {object} props `asks` as `holdsOf` and `requestsOf` give them; `groupRequest` asks about this group. */
export function Waiting({ asks, t, act, request, groupRequest }) {
  // The one on show stays while others come and go around it, so nobody answers what they were not looking at.
  const shown = useRef({ id: null, index: 0 })
  const [, draw] = useReducer(count => count + 1, 0)
  const found = asks.findIndex(row => row.id === shown.current.id)
  const index = found < 0 ? Math.min(shown.current.index, asks.length - 1) : found, ask = asks[index]
  shown.current = { id: ask?.id ?? null, index: Math.max(index, 0) }
  const turnTo = index => { shown.current = { id: asks[index].id, index }; draw() }
  if (!ask) return null
  return <section className="pc-card gc-wait" aria-label={t.asks} key={ask.id}>
    <Ask {...{ ask, t, act, request, groupRequest }}>{asks.length > 1 && <span className="gc-pager"><Small icon="chevronLeft" label={t.previousAsk} disabled={!index} onClick={() => turnTo(index - 1)} />
      <small>{index + 1}/{asks.length}</small><Small icon="chevronRight" label={t.nextAsk} disabled={index === asks.length - 1} onClick={() => turnTo(index + 1)} /></span>}</Ask>
  </section>
}

function Ask({ ask, t, act, request, groupRequest, children }) {
  const [busy, settle] = useSettle(act.report)
  const { kind, work, chatId } = ask
  // The folder of a project a partner asks for: picked in the system's own dialog, and sent with the yes.
  const [folder, setFolder] = useState(null)
  const chooseFolder = async (none = false) => {
    if (none === null) return setFolder(null)
    try {
      const picked = await request('desktop/addProject', {})
      if (picked?.path) setFolder({ path: picked.path, name: picked.title || picked.path })
    } catch (error) { act.report(error) }
  }
  const button = (label, run, variant) => <Button key={label} variant={variant} aria-disabled={busy || undefined} onClick={busy ? undefined : run}>{label}</Button>
  const name = ask.partnerId ? act.nameOf(ask.partnerId) : ''
  let title, body = null, actions
  if (kind === 'asking') {
    title = t.talked(ask.partners.map(id => act.nameOf(id)), ask.count)
    actions = <>{button(t.stop, () => settle(() => groupRequest('groups/stop')))}{button(t.goOn, () => settle(() => groupRequest('groups/continue')), 'primary')}</>
  } else if (kind === 'request') {
    const { asked: row } = ask, { title: titleOf, Body } = REQUESTS[row.ability], answer = decision => settle(() => request('partners/request/answer', { requestId: row.id, decision, ...(folder && decision !== 'refuse' && { folders: [folder.path] }) }))
    title = titleOf(name, row, t)
    body = <Body {...{ row, t, folder, busy, choose: chooseFolder }} />
    actions = <>{button(t.reject, () => answer('refuse'))}{button(t.allowOnce, () => answer('once'), 'primary')}{!row.always && <Tooltip label={t.abilities[row.ability].always(name)}>{button(t.allowAlways, () => answer('always'))}</Tooltip>}</>
  } else {
    title = t.held(name, work.title)
    body = <p className="pc-card-text">{t.holds[ask.held.reason] ?? t.holds.other}</p>
    actions = button(t.resume, () => settle(() => request('partners/queue/resume', { chatId })), 'primary')
  }
  return <>
    <header><span className="gc-asker">{(ask.partners ?? [ask.partnerId]).filter(Boolean).map(id => <Face key={id} id={id} />)}</span><h3 className="pc-card-title">{title}</h3>{children}</header>
    {body && <ScrollArea className="gc-ask"><div>{body}</div></ScrollArea>}
    {(work || actions) && <div className="pc-card-actions">{work && <Button variant="ghost" className="gc-look" onClick={() => act.openWork(work)}>{t.look}</Button>}{actions}</div>}
  </>
}
