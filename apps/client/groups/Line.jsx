/** The rows of a group: what the user said and who read it, what a partner said and the work it began. */
import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Button, ContextMenu, Tooltip } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { timeAgo } from '../time.mjs'
import { MarkdownText, SentText } from '../conversation/Text.jsx'
import { usePreviewed } from '../conversation/Preview.jsx'
import { Asked } from './Asked.jsx'
import { Attached, Drafted } from './Attached.jsx'
import { Face, Small, Words } from './parts.jsx'
import { namesOf, plain, readersOf, standing } from './state.mjs'

// How long the faces stay after everyone made up their mind.
const DECIDED_MS = 1300
const FLIGHT = { duration: 320, easing: 'cubic-bezier(.25,1,.5,1)' }

const Mark = ({ mark, t }) => <span className="gc-mark" data-state={mark}>{mark === 'done' && <Icon name="check" size={12} />}{t.marks[mark]}</span>

/** Where each partner stands with a message, and why; the user may say one decided wrongly. */
function Readers({ message, rows, trigger, t, act, wait, align = 'end' }) {
  return <Popover.Root><Popover.Trigger asChild>{trigger}</Popover.Trigger>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-pop" side="top" align={align} sideOffset={6} collisionPadding={12} aria-label={t.readers}
      onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus() }}>
      <ul>{rows.map(read => <li key={read.partnerId} data-state={read.mark}><Face id={read.partnerId} />
        <span className="gc-why"><span>{act.nameOf(read.partnerId)}</span><small>{read.reason || read.mark === 'unread' && t.busyFor(wait)}</small></span>
        {!['unread', 'thinking'].includes(read.mark) && <Tooltip label={read.wrong ? t.notWrong : t.wrong}><Button size="icon" variant="ghost" aria-label={(read.wrong ? t.notWrong : t.wrong) + ' ' + act.nameOf(read.partnerId)} aria-pressed={read.wrong}
          onClick={() => act.wrong(message.id, read.partnerId, !read.wrong)}><Icon name="thumbDown" size={14} /></Button></Tooltip>}
        <Mark mark={read.mark} t={t} /></li>)}</ul>
    </Popover.Content></Popover.Portal></Popover.Root>
}

/** Who has read the user's message: faces while they think, one button when all have made up their mind. */
function Reads({ message, t, act, wait }) {
  const { rows, seen, thinking, failed } = readersOf(message)
  const [held, hold] = useState(thinking)
  useEffect(() => {
    if (thinking) return hold(true)
    if (!held) return
    const timer = setTimeout(() => hold(false), DECIDED_MS)
    return () => clearTimeout(timer)
  }, [thinking, held])
  if (!rows.length) return null
  if (thinking || held) return <span className="gc-reads" role="status" aria-label={t.read(seen)}>{(message.reads ?? []).filter(read => read.state !== 'unread').map(read =>
    <span key={read.partnerId} className="gc-read" data-state={read.state} data-read={message.id + ':' + read.partnerId}><Face id={read.partnerId} /></span>)}</span>
  return <Readers {...{ message, rows, t, act, wait }} trigger={<button type="button" className="gc-seen" data-failed={failed.length > 0 || undefined}>
    {failed.length > 0 && <b>{t.failedBy(failed.map(read => act.nameOf(read.partnerId)))}</b>}<span>{seen ? t.read(seen) : t.marks.unread}</span></button>} />
}

const Quoted = ({ quote, t, act }) => <button type="button" className="pc-quote" onClick={() => act.jump(quote.id)}>
  <span className="pc-quote-text">{quote.message ? plain(quote.message.content.text) || namesOf(quote.message) : t.olderQuote}</span></button>

/** What can be done with a message. `busy`: somebody is at it, and can be stopped. */
function Bubble({ message, busy, failed, t, act, children }) {
  const items = [
    ...(failed ? [{ label: t.again, onSelect: () => act.again(message.clientId) }] : []),
    ...(message.content.text ? [{ label: t.copy, onSelect: () => act.copy(message.content.text) }] : []),
    ...(message.id ? [{ label: t.quote, onSelect: () => act.quote(message) }] : []),
    ...(busy ? [{ label: t.stopAll, onSelect: act.stop }] : []),
    ...(failed ? [{ separator: true }, { label: t.drop, danger: true, onSelect: () => act.drop(message.clientId) }] : []),
  ]
  return <ContextMenu items={items}>{children}</ContextMenu>
}

/** What the user said. Without an `id` it is on its way, or `failed` to go out. */
export const Mine = memo(function Mine({ message, rowKey, failed, reason, busy, quoteId, quoted, latest, names, lang, clock, t, act, wait }) {
  const { text } = message.content
  return <div id={message.id && 'm-' + message.id} data-key={rowKey} className="pc-row gc-mine" data-role="user" data-latest={latest || undefined}>
    <Bubble {...{ message, busy, failed, t, act }}><article className="pc-user">
      {quoteId && <Quoted quote={{ id: quoteId, message: quoted }} {...{ t, act }} />}
      {text && <div className="pc-user-text"><SentText text={text} lang={lang} draw={text => <Words {...{ text, names }} />} /></div>}
      {message.id ? <Attached message={message} /> : <Drafted {...message.content} />}</article></Bubble>
    {failed ? <div className="pt-under" data-failed="" role="alert">{reason || t.notSent}<Button size="sm" variant="ghost" onClick={() => act.again(message.clientId)}>{t.again}</Button></div> : <div className="gc-under"><span className="gc-acts"><time className="pc-message-time" dateTime={new Date(message.createdAt).toISOString()}>{timeAgo(clock, message.createdAt)}</time>
      {text && <Small icon="copy" label={t.copy} onClick={() => act.copy(text)} />}
      {busy && <Small icon="stop" label={t.stopAll} onClick={act.stop} />}</span>{message.id && <Reads {...{ message, t, act, wait }} />}</div>}</div>
})

/** What the user had said elsewhere to the partner that opened the group, word for word. */
export const Brief = memo(function Brief({ message, rowKey, names, lang, t }) {
  return <section id={'m-' + message.id} data-key={rowKey} className="gc-brief" aria-label={t.briefed}><span className="gc-name">{t.briefed}</span>
    {message.content.said.map(({ id, text, images, files }) => <div key={id} className="pc-row gc-said" data-role="user"><article className="pc-user">
      {text && <div className="pc-user-text"><SentText text={text} lang={lang} draw={text => <Words {...{ text, names }} />} /></div>}
      <Attached message={{ ...message, content: { images, files } }} /></article></div>)}</section>
})

/** The work a message set off: one quiet line that opens the conversation it is done in, beside the group or over it. */
export function Job({ work, t, act }) {
  const { done, total, title, attention } = work, state = standing(work)
  const asked = attention && (attention.interactions[0]?.kind ?? (attention.plan ? 'plan' : 'held')), held = asked === 'held'
  const words = asked ? t.asksFor[asked] : state === 'waiting' ? t.waitingFor(act.nameOf(work.waitingFor)) : state === 'running' && total ? `${done}/${total}` : t.work[state]
  const verb = work.request.continues ? t.sentAgain : t.sent
  const shown = usePreviewed(work.sessionId)
  const inside = <><Icon name={state === 'done' ? 'check' : ['failed', 'stuck'].includes(state) || held ? 'alert' : 'tidy'} size={14} absoluteStrokeWidth={false} /><em>{verb}</em><span>{title}</span><small>{words}</small></>
  const tone = state === 'failed' ? 'error' : held || state === 'stuck' ? 'warning' : undefined
  if (!work.sessionId) return <span className="gc-job" data-tone={tone}>{inside}</span>
  const beside = () => act.openBeside(work), over = () => act.openWindow(work)
  return <ContextMenu items={[
    ...(act.roomy ? [{ label: t.openBeside, icon: 'panelRight', onSelect: beside }] : []),
    { label: t.openWindow, icon: 'pip', onSelect: over },
    { label: t.enterChat, icon: 'expand', onSelect: () => act.enterWork(work) },
  ]}><div className="gc-work" data-shown={shown || undefined}>
    <button type="button" className="gc-job" data-tone={tone} aria-label={t.openWork(`${verb} ${title}，${words}`)} onClick={() => act.openWork(work)}>{inside}<Icon name="chevronRight" size={12} /></button>
    {act.roomy && <span className="gc-ways"><Small icon="pip" label={t.openWindow} onClick={over} /></span>}</div></ContextMenu>
}

/** What a partner said, or the place where it is saying it. */
export const Line = memo(function Line({ by, message, rowKey, typing, from, first, quoteId, quoted, work, plugins, t, act, wait }) {
  const node = useRef(null)
  // The face of whoever answers travels from under the message to its own line.
  useLayoutEffect(() => {
    if (!from || still()) return
    const face = node.current.querySelector('.dshp-assistant-avatar'), start = document.querySelector(`[data-read="${CSS.escape(from + ':' + by)}"]`)?.getBoundingClientRect(), end = face?.getBoundingClientRect()
    if (!start?.width || !end) return
    // Its coming is this flight (talk/motion.mjs).
    node.current.dataset.flown = ''
    face.animate([{ transform: `translate(${start.x + start.width / 2 - end.x - end.width / 2}px,${start.y + start.height / 2 - end.y - end.height / 2}px) scale(${start.width / end.width})` }, { transform: 'none' }], FLIGHT)
    node.current.querySelector('.gc-body').animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: 360 })
  }, [])
  const name = act.nameOf(by, message)
  const { rows, failed } = message ? readersOf(message) : { failed: [] }
  const bubble = <article className="gc-bubble" data-typing={typing}>
    {quoteId && <Quoted quote={{ id: quoteId, message: quoted }} {...{ t, act }} />}
    {typing === 'later' ? <Tooltip label={t.laterWhy}><p className="gc-later" tabIndex={0}>{t.later}</p></Tooltip>
      : typing ? <p className="gc-typing" role="status" aria-label={name + ' ' + t.typing}>{t.typing}<i /><i /><i /></p>
      : <>{message.content.text && <div className="pc-assistant"><MarkdownText messageId={message.id} text={message.content.text} plugins={plugins} /></div>}<Attached message={message} /></>}
  </article>
  return <div ref={node} id={message && 'm-' + message.id} data-key={rowKey} data-typing={typing} className="pc-row pc-side gc-line" data-role="assistant" data-first={first || undefined}>
    {first ? <Tooltip label={t.mention(name)}><button type="button" className="gc-face" aria-label={t.mention(name)} onClick={() => act.mention(by)}><Face id={by} /></button></Tooltip> : <span className="pc-side-gap" />}
    <div className="gc-body">{first && <span className="gc-name">{name}</span>}
      {message ? <Bubble {...{ message, t, act }}>{bubble}</Bubble> : typing === 'later' ? bubble
        : <ContextMenu items={[{ label: t.stopAll, onSelect: act.stop }]}><div className="pt-said">{bubble}<span className="pt-acts"><Small icon="stop" label={t.stopAll} onClick={act.stop} /></span></div></ContextMenu>}
      {work.map(row => <React.Fragment key={row.id}><Job work={row} {...{ t, act }} /><Asked work={row} {...{ t, act }} request={act.request} /></React.Fragment>)}
      {failed.length > 0 && <Readers {...{ message, rows, t, act, wait }} align="start" trigger={<button type="button" className="gc-seen" data-failed=""><b>{t.failedBy(failed.map(read => act.nameOf(read.partnerId)))}</b></button>} />}
    </div></div>
}, (a, b) => Object.keys(b).every(key => key === 'work' ? a.work.length === b.work.length && a.work.every((row, index) => row === b.work[index]) : a[key] === b[key]))
