/** A partner's own chat, read like a talk with a person: what was said stands in bubbles, and the work behind it is asked for. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, ContextMenu, Dialog, Textarea, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { DeleteIcon, QuoteIcon } from '../../../packages/partners/ui/icons.js'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { displayRow } from '../../../packages/client-api/tool-details.mjs'
import { buildTimeline, everyStep } from '../../../packages/partners/ui/timeline.js'
import { useGeneral } from '../general/index.jsx'
import { Approval } from '../conversation/Approval.jsx'
import { Doing, Elapsed, HostNote, Images, QuoteBlock, WorkItem, WorkspaceChangesCard } from '../conversation/Cards.mjs'
import { Decision } from '../conversation/Decision.jsx'
import { Made } from '../groups/Made.jsx'
import { AskQuestion } from '../conversation/Ask.jsx'
import { Gallery, ReplyContext, ReplyFile } from '../conversation/ReplyFile.jsx'
import { SentContent } from '../conversation/Timeline.jsx'
import { StepList } from '../conversation/Steps.mjs'
import { Sources } from '../conversation/Sources.jsx'
import { mediaAlone } from '../conversation/pictures.mjs'
import { MarkdownText } from '../conversation/Text.jsx'
import { foldLists } from '../conversation/step-list.mjs'
import { turnFailure } from '../conversation/turn-failure.mjs'
import { foldWork, withoutModelNotes, workItem, workNotes } from '../conversation/work-rows.mjs'
import { activity } from '../conversation/work-text.mjs'
import { Answered, Handed } from '../groups/Handed.jsx'
import { jobLine } from '../partners/job.mjs'
import { feedbackCopy, rateAnswer } from '../tools/Feedback.jsx'
import { Failed, Fired, useRetry, useTasksOf } from '../schedules/Told.jsx'
import { Noted } from './first.jsx'
import { useTalkMotion } from './motion.mjs'
import { Voice } from './Voice.jsx'
import { hush } from '../voice/player.mjs'
import { momentText, talkKeys, talkRows, toolAtWork } from './rows.mjs'

const copy = {
  zh: { typing: '正在输入', thinking: '正在思考', speaking: '正在讲话', recalling: '正在回顾之前的聊天', stop: '停下', look: '查看过程', added: '收到补充', next: '接下来', sent: '已送达', read: '已读', failed: '没发出去', again: '重发', drop: '删除', copy: '复制', copyWords: '复制文字', toWords: '转文字', hideWords: '收起文字', quote: '引用', thanks: '已记下', nothing: '这次没有可看的过程' },
  en: { typing: 'Typing', thinking: 'Thinking', speaking: 'Speaking', recalling: 'Looking back over the chat', stop: 'Stop', look: 'View work', added: 'Received', next: 'Up next', sent: 'Delivered', read: 'Read', failed: 'Not sent', again: 'Resend', drop: 'Delete', copy: 'Copy', copyWords: 'Copy text', toWords: 'Show text', hideWords: 'Hide text', quote: 'Quote', thanks: 'Noted', nothing: 'Nothing to see for this one' },
}
const ACTIONS = ['quote', 'again', 'drop', 'stop', 'stopTask', 'answer', 'respond', 'older', 'jump', 'openChat', 'openGroup', 'fail', 'retry']
// A person reads before writing.
const READING_MS = 650
// Having spoken it is most likely done, though its turn takes a moment to end.
const DONE_MS = 3000
// What a partner is at stays long enough to be read, however short the step.
const STEP_MS = 1500

const Small = ({ icon, label, ...props }) => <Tooltip label={label}><Button size="icon" variant="ghost" aria-label={label} {...props}>{typeof icon === 'string' ? <Icon name={icon} size={14} absoluteStrokeWidth={false} /> : icon}</Button></Tooltip>

/** @returns {object | null} The tool at work, each for at least STEP_MS; those that came and went meanwhile are left out. */
function useSteady(use) {
  const [shown, show] = useState(use), since = useRef(0)
  const key = use?.label, same = shown?.label === key
  useEffect(() => {
    if (same) return
    const timer = setTimeout(() => { since.current = Date.now(); show(use) }, shown ? Math.max(0, since.current + STEP_MS - Date.now()) : 0)
    return () => clearTimeout(timer)
  }, [key, same])
  return shown
}

/** @returns {boolean} Whether `key` has been the same for `ms`, as one that was there from the start has. True without one. */
function useStood(key, ms) {
  const [stood, stand] = useState(key)
  useEffect(() => {
    if (!key || stood === key) return
    const timer = setTimeout(() => stand(key), ms)
    return () => clearTimeout(timer)
  }, [key, stood])
  return !key || stood === key
}

/** Keeps the end of a dialog in view whenever `on` changes, unless the reader went up to read. It stands inside, for a dialog mounts what it holds after itself. */
function Follow({ on }) {
  const end = useRef(null), follows = useRef(true)
  useEffect(() => {
    const body = end.current.closest('.vora-dialog-body')
    const scrolled = () => { follows.current = body.scrollHeight - body.scrollTop - body.clientHeight < 24 }
    body.addEventListener('scroll', scrolled, { passive: true })
    return () => body.removeEventListener('scroll', scrolled)
  }, [])
  useLayoutEffect(() => {
    const body = end.current.closest('.vora-dialog-body')
    if (follows.current) body.scrollTop = body.scrollHeight
  }, on)
  return <span ref={end} hidden />
}

/**
 * What stands behind a reply: the steps in full and the files they changed. While the partner is still at it, `work` grows, `thinking` is the
 * thought it is in the middle of, and `since` is when it began. A task it does while it talks is `row.task`, and `row.next` are those that wait for it.
 */
function Behind({ row, close, onDrop, chatId, sent, store, startOf, lang, live, thinking, since }) {
  const { preferences } = useGeneral()
  const [shut, setShut] = useState(() => new Set())
  const [turns, setTurns] = useState([])
  const seqs = [row.message?.seq, ...row.work.flatMap(item => item.seqs ?? [])]
  useEffect(() => {
    if (!preferences.codeView || preferences.transcript === 'compact') return
    let current = true
    window.vora.request('workspace/changes', { chatId }).then(({ turns }) => { if (current) setTurns(turns ?? []) }, () => { /* The steps are there without them. */ })
    return () => { current = false }
  }, [chatId])
  const last = row.work.at(-1)
  const toggle = (key, open) => setShut(old => { const next = new Set(old); open ? next.delete(key) : next.add(key); return next })
  return <Dialog open onOpenChange={close} title={copy[lang].look} description={row.task?.text ?? row.message?.model} className="pt-behind">
    {!row.work.length && !live && <p className="pc-meta">{copy[lang].nothing}</p>}
    {row.work.map(item => item.kind === 'steps' ? <StepList key={item.key} steps={item.list} going lang={lang} />
      : <WorkItem key={item.key} item={item} live={live && item === last} streamingReasoning={Boolean(thinking)} expanded={!shut.has(item.key)} onExpanded={open => toggle(item.key, open)}
        {...{ lang, startOf, store, chatId }} transcript={preferences.transcript} codeView={preferences.codeView} />)}
    {live && last?.kind !== 'work' && <div className="pc-work" data-now><span className="pc-work-head"><Doing verb={row.recalls ? copy[lang].recalling : activity([], thinking, lang).verb} busy /><Elapsed startedAt={since} lang={lang} /></span></div>}
    {live && thinking && !shut.has(last?.key) && <p className="pc-thought">{thinking}</p>}
    {row.task && workNotes(row.task.steps ?? []).map(note => <div key={note.id} className="pc-step-head" data-static="true"><Doing verb={copy[lang].added} target={note.content.text} /></div>)}
    {row.next?.length > 0 && <section className="pt-next"><h3 className="pc-meta">{copy[lang].next}</h3>
      <ol className="pc-queue-list">{row.next.map(task => <li key={task.id} className="pc-queue-item"><span className="pc-queue-text">{task.text}</span><Small icon={<DeleteIcon />} label={copy[lang].drop} onClick={() => onDrop(task.id)} /></li>)}</ol></section>}
    {live && <Follow on={[thinking, row.work]} />}
    {!live && <Sources work={row.work.flatMap(item => item.steps ?? [])} sent={sent} lang={lang} />}
    {turns.filter(turn => turn.anchorSeq !== null && seqs.includes(turn.anchorSeq)).map(turn => <WorkspaceChangesCard key={turn.seq} summary={turn} chatId={chatId} lang={lang} />)}
  </Dialog>
}

function Note({ save, close, lang }) {
  const t = feedbackCopy[lang]
  const [text, setText] = useState('')
  return <Dialog open onOpenChange={close} title={t.negative} closeButton dirty={Boolean(text.trim())} footer={<Button variant="primary" disabled={!text.trim()} onClick={() => { save(text.trim()); close() }}>{t.submit}</Button>}>
    <Textarea autoFocus maxLength={500} value={text} placeholder={t.note} aria-label={t.note} onChange={event => setText(event.target.value)} />
  </Dialog>
}

/** What the partner is at, at the end of the talk. A press shows the work behind it. */
function Status({ row: { use, words: idle }, name, onLook, lang }) {
  const words = use?.words ?? idle, { look } = copy[lang]
  return <article className="gc-bubble pt-status"><span role="status">{name + ' ' + words}</span>
    <Tooltip label={use?.icon ? use.label : look}><button type="button" className="gc-typing" aria-label={name + ' ' + (use?.label ?? idle) + (lang === 'en' ? ', ' : '，') + look} onClick={onLook}>
      {use?.icon && <span key={use.icon} className="pt-use"><Icon name={use.icon} size={14} absoluteStrokeWidth={false} /></span>}<span key={words}>{words}</span><i /><i /><i /></button></Tooltip></article>
}

/** Something said, by the user or the partner, with what can be done with it. `latest` is the newest row, `last` the newest of the user's. */
function Said({ row, latest, last, name, parts, act, lang }) {
  const t = copy[lang], mine = row.kind === 'mine', typing = row.kind === 'typing', failed = row.state === 'failed'
  const text = mine ? row.content.text : row.message?.content.text
  // Without its sound a voice message is read.
  const spoken = Boolean(row.message?.content.spoken), voice = spoken && row.message.voice?.phase !== 'failed' ? row.message.voice : null
  const [words, setWords] = useState(false)
  // Of the bubbles of one reply the last one has the button; the menu of each has it.
  const looks = row.last && row.work?.length > 0
  const items = [
    ...(!typing && row.at ? [{ heading: momentText(row.at, lang) }] : []),
    ...(failed ? [{ label: t.again, onSelect: () => act.again(row) }] : []),
    ...(voice?.phase === 'ready' ? [{ label: words ? t.hideWords : t.toWords, onSelect: () => setWords(!words) }] : []),
    ...(text ? [{ label: spoken ? t.copyWords : t.copy, onSelect: () => act.copy(text) }] : []),
    ...(!typing && row.id ? [{ label: t.quote, onSelect: () => act.quote(row) }] : []),
    ...(typing || row.work?.length ? [{ label: t.look, onSelect: () => act.look(row) }] : []),
    ...(typing || last && act.live ? [{ label: t.stop, onSelect: () => act.stop(row) }] : []),
    ...(row.kind === 'said' ? [{ separator: true }, { label: feedbackCopy[lang].positive, icon: 'thumbUp', onSelect: () => act.rate(row, 'positive') }, { label: feedbackCopy[lang].negative, icon: 'thumbDown', onSelect: () => act.rate(row, 'negative') }] : []),
    ...(failed ? [{ separator: true }, { label: t.drop, danger: true, onSelect: () => act.drop(row) }] : []),
  ]
  const acts = typing ? <span className="pt-acts"><Small icon="stop" label={t.stop} onClick={() => act.stop(row)} /></span>
    : (row.id || looks) && <span className="pt-acts">{row.id && <Small icon={<QuoteIcon />} label={t.quote} onClick={() => act.quote(row)} />}{looks && <Small icon="eye" label={t.look} onClick={() => act.look(row)} />}</span>
  const bubble = mine ? <article className="pc-user"><SentContent content={row.content} name={name} {...parts} /></article>
    : typing ? <Status {...{ row, name, lang }} onLook={() => act.look(row)} />
    : voice ? <Voice view={voice} chatId={parts.chatId} id={row.message.id} words={words && row.text} lang={lang}
      making={<article className="gc-bubble"><p className="gc-typing" role="status" aria-label={name + ' ' + t.speaking}><span>{t.speaking}</span><i /><i /><i /></p></article>} />
    : row.kind === 'pictures' ? <Images store={parts.store} chatId={parts.chatId} images={row.images} produced />
    : row.kind === 'files' ? <div className="pt-files">{row.files.map(file => <ReplyFile key={file.href} {...file} label={file.href.split(/[\\/]/).at(-1)} alone />)}</div>
    : <article className="gc-bubble" data-picture={mediaAlone(row.text) ? '' : undefined}>
      {row.quote && <QuoteBlock quote={{ role: 'user', text: row.quote.text }} partnerName={name} onJump={() => parts.onJump(row.quote.messageId)} />}
      <div className="pc-assistant"><MarkdownText messageId={row.message.id} text={row.text} /></div></article>
  return <>
    <ContextMenu items={items}><div className="pt-said" data-by={mine ? 'me' : 'partner'}>{mine && acts}{bubble}{!mine && acts}</div></ContextMenu>
    {row.stopped && <div className="pc-meta">{parts.t.interrupted}</div>}
    {failed ? <div className="pt-under" data-failed="" role="alert">{row.reason || t.failed}<Button size="sm" variant="ghost" onClick={() => act.again(row)}>{t.again}</Button></div>
      : mine && latest && t[row.state] && <div className="pt-under"><span key={row.state} role="status">{t[row.state]}</span></div>}
  </>
}

/**
 * @param {object} props
 * @param {object} props.chat The partner's own chat as the Host tells it, without what a cleared screen hides (screen.mjs).
 * @param {object[]} props.sending What was sent and is not in it yet (outbox.mjs).
 * @param {boolean} props.live Whether the partner is answering or waits for the user.
 * @param {{ view: object, dock: object, sent: object }} props.refs What scrolls, what lies over its end, and the key of the message just sent.
 * @param {object} props.on What the page does: everything in ACTIONS.
 * @param {React.ReactNode} props.requests What the partner asks for with its system abilities, after everything said.
 * @param {'typing' | 'speaking' | null} props.writing What the partner is at of its own accord (first.jsx).
 * @param {string[] | null} props.greeting What it says in an empty chat while nothing can be answered.
 */
export function Talk({ canvas, chat: given, chatId, partners, store, sending, live: busy, visible, ready, loadingOlder, refs, on, requests, writing, greeting, own, approval, questions, t, lang }) {
  const notify = useToast()
  const { partner, queue } = given
  const name = partner.name
  const list = useRef(null)
  const departing = queue.inputs.some(input => input.departing)
  const live = busy && !departing && !queue.starting
  const chat = useMemo(() => ({ ...given, messages: foldWork(withoutModelNotes(given.messages), given.work) }), [given])
  const items = useMemo(() => foldLists(buildTimeline(chat.messages.map(displayRow))), [chat.messages])
  const asked = useMemo(() => [...(approval ? [approval] : []), ...questions], [approval?.row, approval?.busy, approval?.outcome, questions.map(({ row, busy }) => row.id + busy).join()]), waits = asked.some(ask => !ask.outcome)
  const scheduled = useTasksOf(chatId), again = useRetry()
  const { rows: said, work, use, coming } = useMemo(() => talkRows({ items, inputs: queue.inputs, paused: queue.paused, sending, live, asks: asked, scheduled, lang }), [items, queue, sending, live, asked, scheduled, lang])

  // Read, then typing: a message that just arrived is not answered in the same instant.
  const replies = live && !waits
  const newest = said.at(-1)
  const unread = replies && newest?.kind === 'mine' ? newest.key : null
  const read = useStood(unread, READING_MS)
  // Whether it goes on after what it said shows in what it does.
  const writes = Boolean(chat.streaming?.text.trim()), did = work.some(item => item.list || everyStep(item.steps).some(step => step.kind === 'tool'))
  const goesOn = use || writes || did
  const over = useStood(replies && !goesOn && newest?.side === 'partner' ? newest.key : null, DONE_MS)
  // Older parts of the chat are being summed up while the user waits: that is not writing.
  const recalls = Boolean(chat.compacting)
  const typing = Boolean(writing) || replies && read && over
  // What it does while it talks goes on in the same bubble whenever it says nothing itself, from the moment it waits for its turn.
  const tasks = given.work ?? [], task = tasks.find(row => row.startedAt) ?? tasks[0]
  const works = Boolean(task) && !task.waiting && !waits
  const doing = useMemo(() => {
    const item = task && workItem(task.id, (task.steps ?? []).map(displayRow))
    return item ? [...(item.list ? [{ kind: 'steps', key: 'steps:' + item.key, list: item.list }] : []), ...(item.steps.length ? [item] : [])] : []
  }, [task?.id, task?.steps])
  const step = useSteady(recalls || coming ? null : typing ? use : works ? toolAtWork(doing, lang) : null)
  const [keys] = useState(talkKeys)
  // One bubble says what it is at, whichever of its models is at it.
  const state = recalls ? 'recalling' : coming || writing === 'speaking' ? 'speaking' : typing ? did && !writes ? 'thinking' : 'typing' : works ? 'thinking' : null
  const rows = useMemo(() => keys.name(said, state && { words: copy[lang][state], use: ['typing', 'thinking'].includes(state) ? step : null, recalls,
    work: task ? doing : coming?.work ?? work, task, next: tasks.filter(row => row !== task) }), [said, state, recalls, step, doing, work, coming, given.work, lang])
  useLayoutEffect(() => { keys.placed(rows) }, [rows])
  // The card comes and goes like a message.
  const asks = Boolean(requests)
  const moving = useMemo(() => asks ? [...rows, 'requests'] : rows, [rows, asks])
  const hid = useRef(false)
  const free = useTalkMotion({ view: refs.view, list, dock: refs.dock }, { rows: moving, sent: refs.sent, chat: chatId, ready, visible, returned: hid.current && !given.hidden })
  useLayoutEffect(() => { hid.current = Boolean(given.hidden) }, [given.hidden])

  useEffect(() => { if (!visible) hush() }, [visible])

  const [looked, look] = useState(null)
  const [noted, note] = useState(null)
  const shown = looked && rows.find(row => row.name === looked)
  const latest = useRef({})
  latest.current = { on, live: busy }
  // Rows are drawn again only when they change, so what they do is looked up when it is done.
  const does = useMemo(() => Object.fromEntries(ACTIONS.map(key => [key, (...args) => latest.current.on[key](...args)])), [])
  const act = useMemo(() => ({
    get live() { return latest.current.live },
    copy: text => void navigator.clipboard.writeText(text).then(() => notify(t.copied), () => notify(t.failed)),
    quote: row => does.quote(row.message ?? { id: row.id, role: 'user', content: row.content }),
    look: row => look(row.name),
    stop: ({ task }) => task ? does.stopTask(task.id) : does.stop(), again: row => does.again(row.key), drop: row => does.drop(row.key),
    rate(row, rating, words) {
      const { task } = row.message.content
      void rateAnswer(chatId, task?.seq ?? row.message.seq, rating, words).then(() => { if (rating === 'negative' && !words) note(row); else notify(copy[lang].thanks) }, () => notify(feedbackCopy[lang].error))
    },
  }), [chatId, t, lang, notify])
  const reply = useMemo(() => ({ chatId, t, notify, onGrow() {}, onUnfold: free, revision: chat.messages.length }), [chatId, t, notify, free, chat.messages.length])
  const parts = useMemo(() => ({ canvas, store, chatId, t, lang, notify, onJump: does.jump }), [canvas, store, chatId, t, lang, notify])
  const times = useMemo(() => new Map(chat.messages.map((row, index) => [row.id, chat.messages[index - 1]?.createdAt])), [chat.messages])

  function other({ item, next, newest: last, scheduled: task }) {
    const { message } = item, { content } = message
    if (content.kind === 'group-work') return <Handed {...{ message, partners, lang }} onOpenGroup={does.openGroup} />
    if (content.kind === 'request-answer') return <Answered {...{ message, lang }} onOpenGroup={does.openGroup} />
    if (item.kind !== 'error' || content.kind !== 'turn-failed') return <HostNote item={item} partnerName={name} onFailureAction={does.fail} onOpenChat={does.openChat} />
    if (next?.kind === 'error' && next.message.content.kind === 'turn-failed' && next.message.content.code === content.code) {
      const title = turnFailure(content, message.engine)?.title ?? t.turnFailed
      return <div className="pc-divider" role="separator" aria-label={title}><span>{title}</span></div>
    }
    const asked = chat.messages.findLast(row => content.asked ? row.id === content.asked : row.role === 'user')
    return <HostNote item={item} partnerName={name} onCopy={act.copy} onFailureAction={content.code !== 'thread-in-use' ? does.fail : undefined}
      onRetry={task ? () => void again(task) : last && !live && !queue.inputs.length && asked ? () => does.retry(asked) : undefined} />
  }
  function body(row, index) {
    switch (row.kind) {
      case 'time': return <time dateTime={new Date(row.at).toISOString()}>{momentText(row.at, lang)}</time>
      case 'work': return <><Button size="sm" variant="ghost" className="pt-look" onClick={() => look(row.name)}>{copy[lang].look}</Button>{row.stopped && <span className="pc-meta">{t.interrupted}</span>}</>
      case 'decision': return <Decision item={row.item} partnerName={name} />
      case 'ask': return row.ask.row.kind === 'approval' ? <Approval interaction={row.ask.row} outcome={row.ask.outcome} own={own} disabled={!ready || row.ask.busy} onAnswer={decision => does.answer(row.ask.row, decision)}
        clear={{ title: t.clearChat, text: t.clearWarning(name), no: t.cancel, yes: t.clear }} />
        : <AskQuestion interaction={row.ask.row} onAnswer={answer => does.respond(row.ask.row, answer)} />
      case 'other': return other(row)
      case 'made': return <Made rows={row.made} lang={lang} onOpenGroup={does.openGroup} />
      case 'noted': return given.noted && <Noted {...{ chatId, notify, lang }} noted={given.noted} />
      case 'fired': return <Fired message={row.message} lang={lang} />
      case 'failed': return <Failed task={row.task} silent={row.silent} lang={lang} />
      default: return <Said {...{ row, name, parts, act, lang }} latest={index === rows.length - 1} last={index === mine} />
    }
  }
  const mine = rows.findLastIndex(row => row.kind === 'mine')
  const drawn = useMemo(() => rows.map((row, index) => {
    const before = rows[index - 1]
    return <div key={row.name} id={row.id && 'pc-message-' + row.id} className={'pt-row pc-row' + (['time', 'fired'].includes(row.kind) ? ' pt-time' : '')} data-key={row.name} data-kind={row.kind} data-seq={row.message?.seq} data-answer={row.kind === 'said' ? row.message.id : undefined}
      data-role={{ me: 'user', partner: 'assistant' }[row.side]} data-typing={row.kind === 'typing' ? '' : undefined}
      data-joined={row.side && before?.side === row.side && before.state !== 'failed' ? '' : undefined}>{body(row, index)}</div>
  }), [rows, parts, act, ready, busy, partners, given.noted])

  return <ReplyContext.Provider value={reply}><Gallery>
    {!moving.length && !greeting && <div className="pt-empty"><PartnerAvatar partner={partner} /><b>{name}</b><small>{jobLine(partner)}</small></div>}
    <div ref={list} className="pt-talk" data-empty={!moving.length && !greeting || undefined}>
      {!moving.length && greeting?.map((line, index) => <div key={line} className="pt-row pc-row" data-kind="said" data-joined={index ? '' : undefined}><div className="pt-said" data-by="partner"><article className="gc-bubble"><p>{line}</p></article></div></div>)}
      {chat.hasMore && <Button variant="ghost" className="pc-older" disabled={loadingOlder} onClick={does.older}>{t.older}</Button>}
      {drawn}
      {requests && <div className="pt-row pc-row" data-key="requests" data-kind="ask">{requests}</div>}
    </div>
    {shown && <Behind row={shown} close={() => look(null)} onDrop={does.stopTask} live={shown.kind === 'typing'} thinking={shown.task ? '' : chat.streaming?.reasoning} since={shown.task?.startedAt ?? chat.messages.at(-1)?.createdAt ?? NaN} startOf={message => shown.task?.startedAt ?? times.get(message.id) ?? message.createdAt ?? NaN} sent={chat.messages.flatMap(row => row.role === 'user' ? row.content.files ?? [] : [])} {...{ chatId, store, lang }} />}
    {noted && <Note lang={lang} close={() => note(null)} save={words => act.rate(noted, 'negative', words)} />}
  </Gallery></ReplyContext.Provider>
}
