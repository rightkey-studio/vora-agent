/** What waits for the user, one at a time, whoever asked: above a group's composer, or at the end of a conversation. */
import React, { useReducer, useRef, useState } from 'react'
import { Button, ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { QuestionCard } from '../conversation/Cards.mjs'
import { MarkdownText } from '../conversation/Text.jsx'
import { ReplyFile } from '../conversation/ReplyFile.jsx'
import { bareCommand, seen, toolArguments, toolKind } from '../conversation/work-text.mjs'
import { Face, Small } from './parts.jsx'
import { REQUESTS } from './Requests.jsx'
import { plain } from './state.mjs'

// What an engine asks to do begins its reason (conductor), and names what it is about.
const WANTS = { 命令: 'command', 网址: 'url', 路径: 'path', 文件: 'files' }

// How DSH says in the reason that a call leaves the sandbox, before why.
const ESCALATES = /^escalate sandbox to [\w-]+: /u
const text = value => typeof value === 'string' ? value.trim() : ''

/** What a partner handed in, as it reads in a conversation. */
const Said = ({ id, text }) => <div className="pc-assistant"><MarkdownText messageId={'task:' + id} text={text} /></div>

/** What an approval is for: `want` names the kind of act, `what` is the act itself, `aim` the partner's words for it, `why` its reason and `outside` that it leaves the sandbox. */
export function wantOf({ reason, toolName, call }) {
  const given = seen(text(reason)), why = given.replace(ESCALATES, ''), outside = why !== given
  const [, about, named] = /^(命令|网址|路径|文件)：([\s\S]+)$/u.exec(why) ?? []
  if (about) return { want: WANTS[about], what: named, aim: '', why: '', outside }
  const step = { use: { content: call } }
  const kind = call ? toolKind(step) : 'use'
  const args = call ? toolArguments(step) : {}
  const [want, what] = kind === 'run' ? ['command', bareCommand(args.command)] : kind === 'open' ? ['url', text(args.url)]
    : ['write', 'edit'].includes(kind) ? ['files', text(args.file_path ?? args.path)] : ['read', 'search'].includes(kind) ? ['path', text(args.file_path ?? args.path)] : ['other', '']
  // Nothing says in a word what it is about, so all it was called with is shown.
  if (!what) return { want: 'other', what: [toolName, Object.keys(args).length > 0 && JSON.stringify(args, null, 2)].filter(Boolean).join('\n'), aim: '', why, outside }
  const aim = kind === 'run' ? text(args.description) : ''
  return { want, what, aim, why: why === aim ? '' : why, outside }
}

/** @param {object} props `asks` as `asksOf` gives them; `groupRequest` asks about this group; `say(text, clientId)` says something in it; `act.fileAt(path)` says how a file that was handed in is found; `above` is what was said last, right over the cards. */
export function Waiting({ asks, t, act, request, groupRequest, say, above }) {
  // The one on show stays while others come and go around it, so nobody answers what they were not looking at.
  const shown = useRef({ id: null, index: 0 })
  const [, draw] = useReducer(count => count + 1, 0)
  const found = asks.findIndex(row => row.id === shown.current.id)
  const index = found < 0 ? Math.min(shown.current.index, asks.length - 1) : found, ask = asks[index]
  shown.current = { id: ask?.id ?? null, index: Math.max(index, 0) }
  const turnTo = index => { shown.current = { id: asks[index].id, index }; draw() }
  if (!ask) return null
  return <section className="pc-card gc-wait" aria-label={t.asks} key={ask.id}>
    <Ask {...{ ask, t, act, request, groupRequest, say, above }}>{asks.length > 1 && <span className="gc-pager"><Small icon="chevronLeft" label={t.previousAsk} disabled={!index} onClick={() => turnTo(index - 1)} />
      <small>{index + 1}/{asks.length}</small><Small icon="chevronRight" label={t.nextAsk} disabled={index === asks.length - 1} onClick={() => turnTo(index + 1)} /></span>}</Ask>
  </section>
}

function Ask({ ask, t, act, request, groupRequest, say, above, children }) {
  const [busy, setBusy] = useState(false)
  // What is wrong with the work, while the user says so.
  const [wrong, setWrong] = useState(null)
  const { kind, work, chatId, interaction, task } = ask
  // Answered it stays as it is until the group says it is settled, so it cannot be answered twice.
  const settling = useRef(false)
  const settle = async run => {
    if (settling.current) return
    settling.current = true
    setBusy(true)
    try { await run() } catch (error) {
      act.report(error)
      settling.current = false
      setBusy(false)
    }
  }
  // The folder of a project a partner asks for: picked in the system's own dialog, and sent with the yes.
  const [folder, setFolder] = useState(null)
  const chooseFolder = async (none = false) => {
    if (none === null) return setFolder(null)
    try {
      const picked = await request('desktop/addProject', {})
      if (picked?.path) setFolder({ path: picked.path, name: picked.title || picked.path })
    } catch (error) { act.report(error) }
  }
  // An answer that may not have arrived is the same message when it is tried again.
  const answers = useRef(new Map())
  const answerWith = option => settle(() => {
    if (!answers.current.has(option)) answers.current.set(option, crypto.randomUUID())
    return say(option, answers.current.get(option))
  })
  const respond = answer => settle(() => request('partners/respond', { chatId, interactionId: interaction.id, answer }))
  const button = (label, run, variant) => <Button key={label} variant={variant} aria-disabled={busy || undefined} onClick={busy ? undefined : run}>{label}</Button>
  const name = ask.partnerId ? act.nameOf(ask.partnerId) : ''
  const settleTask = (op, more) => settle(() => request(op, { taskId: task.ask.taskId, ...more }))
  let title, body = null, actions
  if (kind === 'asking') {
    title = t.talked(ask.partners.map(id => act.nameOf(id)), ask.count)
    actions = <>{button(t.stop, () => settle(() => groupRequest('groups/stop')))}{button(t.goOn, () => settle(() => groupRequest('groups/continue')), 'primary')}</>
  } else if (kind === 'approval') {
    const { want, what, aim, why, outside } = wantOf(interaction)
    title = aim ? t.aimsTo(name, aim) : name + t.wantsTo[want]
    body = <>{why && <p className="pc-card-text">{why}</p>}<pre className="pc-code" tabIndex={0}>{what}</pre>{outside && <p className="pc-card-text">{t.outside}</p>}</>
    actions = <>{button(t.reject, () => respond({ decision: 'reject' }))}{button(t.allow, () => respond({ decision: 'allow' }), 'primary')}</>
  } else if (kind === 'choice') {
    const [question] = interaction.questions
    title = t.asksYou(name, question.question)
    body = question.detail && <p className="pc-card-text">{question.detail}</p>
    actions = question.options.map(({ label }) => button(label, () => respond({ answers: [{ id: question.id, selected: [label] }] })))
  } else if (kind === 'led') {
    // Without options it is answered in the composer below.
    title = t.asksYou(name, plain(task.ask.text))
    actions = task.ask.options?.map(option => button(option, () => answerWith(option)))
  } else if (kind === 'question') {
    title = t.asksYou(name, work.title)
    body = <QuestionCard interaction={interaction} onAnswer={respond} />
  } else if (kind === 'plan') {
    title = t.plans(name, ask.plan.title)
    body = ask.plan.summary && <p className="pc-card-text">{ask.plan.summary}</p>
    actions = button(t.start, () => settle(() => request('partners/plan/start', { chatId, planId: ask.plan.id })), 'primary')
  } else if (kind === 'request') {
    const { asked: row } = ask, { title: titleOf, Body } = REQUESTS[row.ability], answer = decision => settle(() => request('partners/request/answer', { requestId: row.id, decision, ...(folder && decision !== 'refuse' && { folders: [folder.path] }) }))
    title = titleOf(name, row, t)
    body = <Body {...{ row, t, folder, busy, choose: chooseFolder }} />
    actions = <>{button(t.reject, () => answer('refuse'))}{button(t.allowOnce, () => answer('once'), 'primary')}{!row.always && <Tooltip label={t.abilities[row.ability].always(name)}>{button(t.allowAlways, () => answer('always'))}</Tooltip>}</>
  } else if (kind === 'review') {
    // Of a part of the task only what is asked is known, not what it came to.
    const result = task.ask.taskId === task.id ? task.result : null, said = result?.text || task.ask.text
    title = t.finished(name, task.ask.title)
    body = <>{said && said.trim() !== above?.trim() && <Said id={task.id} text={said} />}
      {result?.files?.length > 0 && <div className="gc-files">{result.files.map(file => <ReplyFile key={file.path} {...act.fileAt(file.path)} label={file.name} />)}</div>}
      {wrong !== null && <textarea className="pc-textarea" rows={2} autoFocus value={wrong} placeholder={t.whatIsWrong} aria-label={t.whatIsWrong} onChange={event => setWrong(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.keyCode === 229 || event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setWrong(null)
        }} />}</>
    actions = wrong === null ? <>{button(t.giveBack, () => setWrong(''))}{button(t.accept, () => settleTask('board/accept'), 'primary')}</>
      : <>{button(t.cancel, () => setWrong(null))}<Button variant="primary" disabled={!wrong.trim()} aria-disabled={busy || undefined} onClick={busy ? undefined : () => settleTask('board/return', { text: wrong.trim() })}>{t.giveBack}</Button></>
  } else if (kind === 'returns' || kind === 'interrupted') {
    title = kind === 'returns' ? t.returned(task.ask.title, task.ask.returns) : t.broken(task.ask.title)
    body = task.ask.text && <Said id={task.id} text={task.ask.text} />
    actions = <>{button(t.giveUp, () => settleTask('board/drop'))}{button(kind === 'returns' ? t.carryOn : t.goOnWith, () => settleTask('board/carry-on'), 'primary')}</>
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
