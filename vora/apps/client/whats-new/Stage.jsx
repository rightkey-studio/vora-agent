/** The stage: a sample conversation drawn with the product's own rows and cards, over the dark. It plays by itself; only where a step asks for it does it take a press. */
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, Composer, ScrollArea } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { CrewProvider, Face, GroupFace, namePlugins } from '../groups/parts.jsx'
import { Line, Mine } from '../groups/Line.jsx'
import { Made } from '../groups/Made.jsx'
import { Handed, Reported } from '../groups/Handed.jsx'
import { Whose } from '../groups/Errands.jsx'
import { MarkdownText } from '../conversation/Text.jsx'
import { useTalkMotion } from '../talk/motion.mjs'
import { ReplyContext } from '../conversation/ReplyFile.jsx'
import { strings } from '../locale.mjs'
import { sampleOf } from './plays.mjs'
import { wordsOf } from './steps.mjs'

const NOW = Date.now(), Sample = createContext(null)
const useSample = () => useContext(Sample)
const nothing = () => {}
const run = (state, frames) => frames.reduce((now, [, change]) => change(now), state)

/** Plays one piece, over and over; `answer` goes on from what the user pressed. Without motion its end stands there at once. */
function usePlay(name) {
  const { PLAYS, ANSWERED } = useSample(), { from, then, rest } = PLAYS[name]
  const [state, setState] = useState(from), [round, setRound] = useState(0), timers = useRef([]), answered = useRef(false)
  const follow = (frames, end) => {
    if (still()) return setState(old => run(old, frames))
    let at = 0
    for (const [wait, change] of frames) timers.current.push(setTimeout(() => setState(change), at += wait))
    if (end) timers.current.push(setTimeout(end, at + rest))
  }
  useEffect(() => {
    answered.current = false
    setState(from)
    follow(then, then.length ? () => setRound(count => count + 1) : null)
    return () => { timers.current.forEach(clearTimeout); timers.current = [] }
  }, [name, round])
  return [state, outcome => { if (answered.current) return; answered.current = true; follow(ANSWERED[outcome]) }, round]
}

const ids = new WeakMap()
/** A row as the product keeps it. */
function messageOf(row, { party, nameOf }) {
  if (!ids.has(row)) ids.set(row, 'wn' + Math.random().toString(36).slice(2))
  return { id: ids.get(row), groupId: party.id, seq: 0, createdAt: NOW, author: row.by === 'me' ? { kind: 'user' } : { kind: 'partner', id: row.by, name: nameOf(row.by) }, content: { text: row.text ?? '', images: [], files: [] }, reads: [] }
}
const callOf = ask => ({ kind: 'approval', toolName: 'bash', call: { name: 'bash', arguments: { command: ask.code, description: ask.aim } } })
/** A piece of work as the group is told of it. */
const workOf = (job, ask) => ({ id: job.id, partnerId: job.who, sessionId: 'guide-' + job.id, title: job.title, state: job.state, done: 0, total: 0, request: {}, answered: job.answer ? [{ ...callOf(ask), id: 'was', outcome: job.answer, reason: '' }] : [],
  attention: job.asks ? { chatId: 'guide', interactions: [{ ...callOf(ask), id: ask.id, reason: ask.why }], folder: '~/sites/new-year' } : null })

function Typing({ by }) {
  const { g, nameOf } = useSample()
  return <article className="gc-bubble"><p className="gc-typing" role="status" aria-label={nameOf(by) + ' ' + g.typing}>{g.typing}<i /><i /><i /></p></article>
}

/** A view that scrolls and moves as the product's talks do. */
function Scene({ kind, chat, rows, children, dock: foot }) {
  const view = useRef(null), list = useRef(null), dock = useRef(null), sent = useRef(null)
  useTalkMotion({ view, list, dock }, { rows, sent, chat, ready: true, visible: true })
  return <div className="task-stage"><ScrollArea ref={view} className="pt-scroll"><div ref={list} className={kind}>{children}</div></ScrollArea><div ref={dock} className="task-dock pt-dock" inert="">{foot}</div></div>
}

function Group({ state, answer, call }) {
  const sample = useSample(), { g, lang, names, plugins, nameOf, ASK } = sample
  const { rows, jobs, typing } = state, act = { nameOf, mention: nothing, copy: nothing, quote: nothing, jump: nothing, wrong: nothing, stop: nothing, openWork: nothing, report: nothing, roomy: false, request: async (_, { answer: { decision } }) => { answer(decision === 'allow' ? 'allowed' : 'rejected') } }
  const drawn = useMemo(() => [...rows, ...(typing ? [{ by: typing, typing: true }] : [])], [rows, typing, jobs])
  return <Scene kind="gc-talk" chat="party" rows={drawn} dock={<Composer value="" onChange={nothing} placeholder={g.say} sendDisabled onSend={nothing} leading={<Plus />} />}>
    {drawn.map((row, index) => {
      const key = row.typing ? 'typing' : messageOf(row, sample).id, job = row.job && jobs[row.job]
      if (row.by === 'me') return <Mine key={key} rowKey={key} message={messageOf(row, sample)} names={names} lang={lang} clock={strings[lang]} t={g} act={act} wait={5} />
      return <div key={key} data-key={key} className="news-row" data-job={row.job} data-call={call && job?.asks ? '' : undefined}><Line by={row.by} message={row.typing ? undefined : messageOf(row, sample)} typing={row.typing ? 'typing' : undefined} first={drawn[index - 1]?.by !== row.by} work={job ? [workOf(job, ASK)] : []} plugins={plugins} t={g} act={act} wait={5} /></div>
    })}</Scene>
}
const Plus = () => <Button size="icon" variant="ghost" aria-label={useSample().g.add}><Icon name="plus" size={18} /></Button>

function Chat({ state }) {
  const sample = useSample(), { lang, words, nameOf, partners } = sample, { rows, chat, typing } = state, drawn = useMemo(() => [...rows, ...(typing ? [{ by: typing, typing: true }] : [])], [rows, typing])
  return <Scene kind="pt-talk" chat={chat} rows={drawn} dock={<Composer value="" onChange={nothing} placeholder={words.message(nameOf(chat))} sendDisabled onSend={nothing} leading={<Plus />} />}>
    {drawn.map(row => { const key = row.typing ? 'typing' : messageOf(row, sample).id, own = row.by === 'me'
      return <div key={key} data-key={key} className="pt-row pc-row" data-typing={row.typing ? '' : undefined} data-role={own ? 'user' : 'assistant'}>{row.made ? <Made lang={lang} onOpenGroup={nothing} rows={partners.filter(({ id }) => id === row.made).map(({ id, name, avatar, jobTitle }) => ({ id, content: { made: { kind: 'partner', id }, name, avatar, jobTitle } }))} />
        : <div className="pt-said" data-by={own ? 'me' : 'partner'}>{own ? <article className="pc-user"><div className="pc-user-text">{row.text}</div></article> : row.typing ? <Typing by={row.by} /> : <article className="gc-bubble"><div className="pc-assistant"><MarkdownText text={row.text} /></div></article>}</div>}</div> })}</Scene>
}

/** The work itself: who handed it over, what was done and that the result went back. */
function Work({ state }) {
  const { g, lang, partners, nameOf, party, task, ASK } = useSample(), { log, draft, sideTyping } = state, rows = useMemo(() => [...log, ...(sideTyping ? [{ typing: true }] : [])], [log, sideTyping]), group = { groupId: party.id, groupName: party.name }
  return <section className="task-page news-work" data-partner="kai" data-compact="true"><header className="task-heading preview-heading" data-errand=""><Face id="kai" /><span className="preview-title"><b><Whose name={nameOf('kai')} t={g} /></b><small>{task}</small></span></header>
    <Scene kind="pt-talk news-log" chat="job" rows={rows} dock={<Composer value={draft} onChange={nothing} placeholder={g.demand(nameOf('kai'))} sendDisabled={!draft} onSend={nothing} leading={<Plus />} />}>{rows.map((row, index) => <div key={index} data-key={'log' + index} className="news-step">
      {row.handed ? <Handed partners={partners} lang={lang} onOpenGroup={nothing} message={{ seq: 0, content: { group, by: { id: 'clara', name: nameOf('clara') }, said: [{ id: 'handed', author: { kind: 'partner', id: 'clara', name: nameOf('clara') }, text: row.handed, images: [], files: [] }] } }} />
        : row.steps ? <ul className="news-steps">{row.steps.map(([icon, text]) => <li key={text}><Icon name={icon} size={14} />{text}</li>)}</ul>
        : row.answer ? <div className="pc-decision" data-kind="approval" data-outcome={row.answer}><Icon name="check" size={14} /><span>{g.decided(row.answer)}{ASK.aim}</span></div>
        : row.sent ? <Reported message={{ seq: 1, content: { group } }} lang={lang} onOpenGroup={nothing} />
        : row.typing ? <Typing by="kai" />
        : row.by === 'me' ? <div className="pc-row" data-role="user"><article className="pc-user"><div className="pc-user-text">{row.text}</div></article></div>
        : <div className="pc-assistant"><MarkdownText text={row.text} /></div>}</div>)}</Scene></section>
}

/** The pointer that shows where one would press. */
function Pointer({ at, stage }) {
  const [spot, setSpot] = useState(null)
  useLayoutEffect(() => {
    const node = at && stage.current.querySelector(at.at)
    if (!node) return setSpot(null)
    const box = node.getBoundingClientRect(), whole = stage.current.getBoundingClientRect()
    setSpot({ x: box.left - whole.left + Math.min(box.width * .6, 180), y: box.top - whole.top + box.height * .55 })
  }, [at])
  return <span className="news-pointer" data-on={spot ? '' : undefined} data-press={at?.press || undefined} style={spot ? { transform: `translate(${spot.x}px,${spot.y}px)` } : undefined} aria-hidden="true"><i /><svg viewBox="0 0 24 24" width="24" height="24"><path d="M5 3.2 19.2 12l-6.5 1.4L9.2 19.4Z" /></svg></span>
}

function Acted({ play, stage, hands, onAnswer }) {
  const { party, nameOf, words } = useSample(), [state, answer, round] = usePlay(play), { chat, side } = state, group = chat === 'party'
  return <><div key={round + chat} className="news-scene"><header className="news-band">{group ? <GroupFace id={party.id} avatar={party.avatar} /> : <Face id={chat} />}<h2>{group ? party.name : nameOf(chat)}</h2><span className="news-tag">{words.demo}</span></header>
    <div className="news-room" data-side={side || undefined}><div className={'task-page' + (group ? ' gc-page' : '')} data-crew={group || undefined} data-partner={group ? undefined : chat} data-compact="true">
      {group ? <Group state={state} call={hands} answer={outcome => { answer(outcome); onAnswer(outcome) }} /> : <Chat state={state} />}</div>{side && <Work state={state} />}</div></div>
    <Pointer at={state.point} stage={stage} /></>
}

/** @param {object} props `play` is which piece, `box` where the stage stands, `hands` that it can be pressed, `onAnswer` hears what the user chose. */
export function Stage({ play, box, lang, leaving, hands, onAnswer }) {
  const stage = useRef(null)
  const sample = useMemo(() => {
    const made = sampleOf(lang), names = made.partners.map(row => row.name)
    return { ...made, lang, names, plugins: namePlugins(names), g: strings[lang].group, words: wordsOf(lang), reply: { t: strings[lang].conversation, notify: nothing, fileOf: () => null, onGrow: nothing } }
  }, [lang])
  return <Sample.Provider value={sample}><CrewProvider partners={sample.partners}><ReplyContext.Provider value={sample.reply}>
    <section ref={stage} className="news-stage" data-leaving={leaving || undefined} style={{ left: box.left, top: box.top, width: box.width, height: box.height }} aria-label={sample.words.demo} inert={hands ? undefined : ''}>
      <Acted key={play + lang} {...{ play, stage, hands, onAnswer }} /></section></ReplyContext.Provider></CrewProvider></Sample.Provider>
}
