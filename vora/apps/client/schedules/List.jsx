/** The scheduled tasks as a list that reads like an alarm clock: when, what, on or off. The same beside a conversation and on its own page. */
import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Button, ClippedText, Dialog, Input, Menu, ScrollArea, Segmented, Select } from '../../../packages/ui/index.jsx'
import { Switch } from '../../../packages/ui/settings.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { CrewProvider, Face, Small, useCrew } from '../groups/parts.jsx'
import { schedules, useDshTasks, useSchedules } from './store.mjs'
import { clockOf, copy, dateOf, grouped, repeatText, whenText } from './words.mjs'
import './schedules.css'

const DAY = 86_400_000, MINUTE = 60_000
const REPEATS = ['day', 'work', 'week', 'once']

/** The one thing worth a control of its own: when. What it does is changed in words. A rule the choices do not have stays one of them. */
function When({ task, lang, save, close }) {
  const t = copy[lang], { rule } = task
  const own = rule && !(REPEATS.includes(rule.repeat) && !(rule.days?.length > 1))
  const [repeat, setRepeat] = useState(own ? 'own' : rule?.repeat ?? 'day'), [day, setDay] = useState(String(rule?.days?.[0] ?? 1))
  const [time, setTime] = useState(rule?.time ?? '09:00'), [date, setDate] = useState(rule?.date && rule.date >= dateOf(Date.now()) ? rule.date : dateOf(Date.now() + DAY))
  const timed = repeat !== 'own' || Boolean(rule.time)
  return <form className="sc-edit" onSubmit={event => {
    event.preventDefault()
    save(repeat === 'own' ? { ...rule, ...(timed && { time }) } : { repeat, time, ...(repeat === 'week' && { days: [Number(day)] }), ...(repeat === 'once' && { date }) })
  }} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
    <Select aria-label={t.repeat} align="start" value={repeat} onValueChange={setRepeat} options={[...(own ? [{ value: 'own', label: repeatText(rule, lang) }] : []), ...REPEATS.map(value => ({ value, label: t.repeats[value] }))]} />
    {repeat === 'week' && <Select aria-label={t.day} align="start" value={day} onValueChange={setDay} options={t.days.map((label, index) => ({ value: String(index + 1), label }))} />}
    {repeat === 'once' && <Input type="date" className="sc-date" aria-label={t.date} required min={dateOf(Date.now())} value={date} onChange={event => setDate(event.target.value)} />}
    {timed && <Input type="time" aria-label={t.time} required autoFocus value={time} onChange={event => setTime(event.target.value)} />}
    <Button size="sm" variant="primary" type="submit">{t.save}</Button></form>
}

/** What a time came to, in a line. */
const cameTo = ({ state, result }, t) => state === 'failed' ? t.badly(result) : state === 'done' ? result || t.states.done : t.states[state]

function Item({ task, everyone, open, act, lang }) {
  const t = copy[lang], crew = useCrew(), node = useRef(null)
  const [editing, setEditing] = useState(false)
  const [run] = task.runs, on = task.nextAt !== null, toggle = () => schedules.set({ open: open ? null : task.id })
  useEffect(() => { if (open) node.current.scrollIntoView({ block: 'nearest' }); else setEditing(false) }, [open])
  // Closed it says how the last one went, open when the next one is: the last ones stand below then.
  const failed = !open && !task.resting && run?.state === 'failed'
  const note = task.resting ? t.resting[task.resting] : open || !run ? on ? (run ? t.next : t.first)(whenText(task.nextAt, lang)) : t.paused
    : failed || everyone ? cameTo(run, t) : whenText(run.at, lang) + '　' + cameTo(run, t)
  const whose = task.conversation ?? crew.get(task.partnerId)?.name
  return <li ref={node} className="sc-item" data-open={open || undefined} data-off={!on || task.resting ? '' : undefined}>
    <div className="sc-row"><button type="button" className="sc-cover" aria-expanded={open} aria-label={task.title} onClick={toggle} />
      <span className="sc-when"><b>{task.rule?.time ?? (on ? clockOf(task.nextAt) : '—')}</b><ClippedText as="small" className="sc-clip" text={repeatText(task.rule, lang)} onClick={toggle} /></span>
      <span className="sc-what"><ClippedText className="sc-clip" text={task.title} onClick={toggle} /><small>{everyone && whose && <>{task.partnerId ? <Face id={task.partnerId} /> : <Icon name="message" size={14} absoluteStrokeWidth={false} />}<span className="sc-name">{whose}</span></>}<span className={failed ? 'sc-bad' : undefined}>{note}</span></small></span>
      <span className="sc-more"><Menu align="end" trigger={<Button size="icon" variant="ghost" aria-label={t.more(task.title)}><Icon name="more" size={14} /></Button>} items={[
        { label: t.run, disabled: Boolean(task.resting), onSelect: () => act.run(task) },
        { label: t.retime, onSelect: () => { schedules.set({ open: task.id }); setEditing(true) } },
        ...(task.partnerId && !task.dsh ? [{ label: t.reword, onSelect: () => act.reword(task) }] : []),
        { separator: true }, { label: t.remove, danger: true, onSelect: () => act.remove(task) },
      ]} /></span>
      <Switch label={(on ? t.turnOff : t.turnOn)(task.title)} checked={on} onChange={() => act.turn(task, !on)} /></div>
    {open && <div className="sc-in">{editing && <When {...{ task, lang }} close={() => setEditing(false)} save={async rule => { if (await act.retime(task, rule)) setEditing(false) }} />}
      <p>{task.words}</p>
      {task.runs.length > 0 && <ul aria-label={t.latest}>{task.runs.map(run => <li key={run.id}><button type="button" className="sc-run" disabled={!task.chatId} onClick={() => act.visit(task, run)}>
        <time dateTime={new Date(run.at).toISOString()}>{whenText(run.at, lang)}</time><span className={run.state === 'failed' ? 'sc-bad' : undefined}>{cameTo(run, t)}</span></button></li>)}</ul>}</div>}
  </li>
}

/** What a list does, and what only it asks: whether to delete a task that cannot come back. */
function useActs({ lang, notify, openChat, compose }) {
  const t = copy[lang], [asked, ask] = useState(null)
  const tried = async work => { try { return await work() ?? true } catch (error) { notify(error.message) } }
  const act = {
    turn: (task, on) => tried(() => schedules.turn(task, on)),
    retime: (task, rule) => tried(() => schedules.retime(task, rule)),
    run: task => tried(async () => {
      const { chatId, messageId } = await schedules.run(task)
      chatId ? openChat(chatId, messageId) : notify(t.opened)
    }),
    reword: task => tried(() => compose(task.chatId, t.rewordWith(task.title))),
    visit: (task, run) => openChat(task.chatId, run.messageId),
    remove: task => task.dsh ? ask(task) : tried(async () => {
      await schedules.remove(task)
      notify(<span className="sc-undo">{t.removed(task.title)}<Button size="sm" variant="ghost" onClick={() => tried(() => schedules.restore(task))}>{t.undo}</Button></span>)
    }),
  }
  const dialog = asked && <Dialog open onOpenChange={open => { if (!open) ask(null) }} title={t.confirm(asked.title)} description={t.confirmHint} closeLabel={t.cancel}
    footer={<><Button onClick={() => ask(null)}>{t.cancel}</Button><Button variant="danger" onClick={() => { ask(null); void tried(() => schedules.remove(asked)) }}>{t.remove}</Button></>} />
  return [act, dialog]
}

function List({ tasks, everyone, query = '', begin, visible, state, ...rest }) {
  const { lang } = rest, t = copy[lang], crew = useCrew()
  const [act, dialog] = useActs(rest)
  // The days are named by the clock.
  const [, draw] = useReducer(count => count + 1, 0)
  useEffect(() => {
    if (!visible) return
    const timer = setInterval(draw, MINUTE)
    return () => clearInterval(timer)
  }, [visible])
  const words = query.trim().toLowerCase()
  const hits = words ? tasks.filter(task => [task.title, task.words, task.conversation, crew.get(task.partnerId)?.name].join('\n').toLowerCase().includes(words)) : tasks
  if (!hits.length) return <div className="sc-none" role="status">{state.ready ? <><Icon name="schedule" size={28} absoluteStrokeWidth={false} /><p>{words ? t.noMatch : t.none}</p>{!words && <Button size="sm" onClick={begin}>{t.fresh}</Button>}</> : state.failed && <p>{t.failed}</p>}</div>
  return <ScrollArea className="sc-scroll"><div className="sc-list">{grouped(hits, { lang, flat: !everyone }).map(({ name, tasks }) => <section key={name} aria-label={name || t.name}>{name && <h2>{name}</h2>}
    <ul>{tasks.map(task => <Item key={task.id} {...{ task, everyone, act, lang }} open={state.open === task.id} />)}</ul></section>)}</div>{dialog}</ScrollArea>
}

function useList(visible) {
  const crew = useCrew()
  const isPartner = useCallback(id => crew.has(id), [crew])
  useDshTasks(visible)
  return useSchedules(isPartner)
}

/**
 * Beside a conversation: its own tasks, or everyone's.
 * @param {object} props `chat` is the conversation next to it, `{ id, name, partner }`, if there is one, where `partner` says that somebody is there to set one; `openChat(chatId, messageId)` shows where a task was done;
 *   `compose(chatId, words)` leaves the user at the end of these words in the composer of a conversation, of Vora's without an ID.
 */
export const Beside = ({ ...props }) => <CrewProvider><BesideOf {...props} /></CrewProvider>
function BesideOf({ chat, visible, ...rest }) {
  const { lang, compose } = rest, t = copy[lang], state = useList(visible)
  const [scope, setScope] = useState('here'), here = Boolean(chat) && scope === 'here'
  useEffect(() => {
    if (!visible) return
    schedules.set({ beside: chat?.id ?? null })
    return () => schedules.set({ beside: null })
  }, [visible, chat?.id])
  // The task that was asked for shows, wherever it is.
  useEffect(() => { if (visible && state.open && chat && state.tasks.find(task => task.id === state.open)?.chatId === chat.id) setScope('here') }, [state.open])
  const begin = () => compose(chat?.partner ? chat.id : null, t.begin)
  return <section className="sc-side" aria-label={t.name}>
    <div className="sc-bar">{chat ? <Segmented label={t.scope} value={here ? 'here' : 'all'} onValueChange={setScope} options={[{ value: 'here', label: chat.name || t.here }, { value: 'all', label: t.all }]} /> : <b>{t.all}</b>}<Small icon="plus" label={t.fresh} onClick={begin} /></div>
    <List {...{ ...rest, visible, state, begin }} tasks={here ? state.tasks.filter(task => task.chatId === chat.id) : state.tasks} everyone={!here} /></section>
}

/** Everyone's, on a page of their own. */
export const Page = props => <CrewProvider><PageOf {...props} /></CrewProvider>
function PageOf(props) {
  const { lang, compose, visible } = props, t = copy[lang], state = useList(visible)
  const [query, setQuery] = useState('')
  const begin = () => compose(null, t.begin)
  return <><header className="content-band"><h1>{t.name}</h1><div className="sc-tools">{state.tasks.length > 0 && <Input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t.search} placeholder={t.search} />}<Small icon="plus" label={t.fresh} onClick={begin} /></div></header>
    <div className="share-stage sc-page"><List {...{ ...props, query, state, begin }} tasks={state.tasks} everyone /></div></>
}
