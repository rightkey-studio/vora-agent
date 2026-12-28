/** 任务看板: what waits for the user, what is being done, what is planned and what is done. Opening a task opens the conversation it is done in; there is no page of its own. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Dialog, Input, Menu, Textarea } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { CrewProvider, Small, useCrew } from '../groups/parts.jsx'
import { useProjects } from '../partners/parts.jsx'
import { strings } from '../locale.mjs'
import { Beta } from '../beta.jsx'
import { writeTask } from './begin.mjs'
import { Card } from './Card.jsx'
import { COLUMNS, SHORT, allowedFor, chatOf, columnsOf, moveOf, orderOf, placeBefore } from './state.mjs'
import { board, useBoard } from './store.mjs'
import { useLift } from './useLift.mjs'
import './board.css'

/** Cards and headings glide from where they were, across columns too. Places are read from the layout, so one still on its way does not disturb them. */
function useGlide(root, deps) {
  const before = useRef(null)
  useLayoutEffect(() => {
    const now = new Map(), old = before.current
    for (const node of root.current?.querySelectorAll('[data-flip]') ?? []) {
      if (!node.offsetParent) continue
      const at = [node.offsetLeft, node.offsetTop, node.dataset.state], was = old?.get(node.dataset.flip)
      now.set(node.dataset.flip, at)
      if (!old || still()) continue
      if (!was) { node.animate([{ opacity: 0, scale: .96 }, {}], { duration: 280, easing: 'ease-out' }); continue }
      const x = was[0] - at[0], y = was[1] - at[1], carried = was[2] !== at[2], zIndex = carried ? 3 : 1
      if (Math.abs(x) + Math.abs(y) > 1) node.animate([{ translate: `${x}px ${y}px`, zIndex }, { translate: '0 0', zIndex }], { duration: carried ? 620 : 300, easing: 'cubic-bezier(.3,.9,.3,1)' })
    }
    before.current = now
  }, deps)
}

/** One line to note a task down. It is kept when the field is left, too. */
function Note({ t, save, close }) {
  const [text, setText] = useState('')
  const left = useRef(false)
  function keep() {
    const title = text.trim()
    setText('')
    if (title) save(title)
  }
  return <form className="tb-note" onSubmit={event => { event.preventDefault(); keep() }}>
    <Input autoFocus value={text} maxLength={200} aria-label={t.add} placeholder={t.add} onChange={event => setText(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); left.current = true; close() } }}
      onBlur={() => { if (!left.current) { keep(); close() } }} />
  </form>
}

function GoalDialog({ task, t, save, close }) {
  const [text, setText] = useState(task.goal)
  return <Dialog open onOpenChange={open => { if (!open) close() }} title={t.goalTitle} closeLabel={t.cancel} footer={<>
    <Button onClick={close}>{t.cancel}</Button>
    <Button variant="primary" disabled={!text.trim() || text.trim() === task.goal} onClick={() => save(text.trim())}>{t.save}</Button>
  </>}><Textarea autoFocus rows={3} maxLength={2000} value={text} aria-label={t.goalTitle} placeholder={t.goalHint} onChange={event => setText(event.target.value)} /></Dialog>
}

/** What the user asks of a task. Each is shown at once and taken back with the reason when the Host refuses. */
function useActions({ t, notify, openChat }) {
  const failed = error => notify(t.refused[error.code] ?? t.actionFailed)
  const [dialog, setDialog] = useState(null)
  const go = (op, task, change, more) => board.act(op, { taskId: task.id, ...more }, change).catch(error => { failed(error) })
  const close = () => setDialog(null)
  const act = {
    async open(task) {
      try {
        const to = await board.act('board/open', { taskId: task.id })
        if (!to) return
        if (to.draft) await writeTask(task, to.chatId, to.draft)
        board.set({ last: { taskId: task.id, chat: chatOf(to) } })
        openChat(chatOf(to))
      } catch (error) { failed(error) }
    },
    start: task => go('board/start', task, { column: 'doing' }),
    accept: task => go('board/accept', task, { column: 'done', closedAt: Date.now() }),
    finish: task => go('board/accept', task, { column: 'done', closedAt: Date.now() }),
    move: (task, beforeId) => go('board/move', task, { before: beforeId }, { beforeId }),
    assign: (task, owner) => go('board/update', task, undefined, { owner }),
    goal: task => setDialog({ kind: 'goal', task }),
    reopen: task => go('board/reopen', task, { column: 'todo', dropped: false, closedAt: null }),
    delete: task => setDialog({ kind: 'delete', task }),
    async drop(task) {
      if (!await go('board/drop', task, { column: 'done', dropped: true, closedAt: Date.now() })) return
      notify(<span className="tb-notice">{t.droppedNow}<Button size="sm" variant="ghost" onClick={() => act.reopen({ ...task, dropped: true })}>{t.actions.reopen}</Button></span>)
    },
    note: (title, projectId) => board.add({ title, ...(projectId ? { projectId } : {}) }).catch(() => notify(t.addFailed)),
  }
  const shown = dialog?.kind === 'goal' ? <GoalDialog {...{ t, close }} task={dialog.task} save={goal => { close(); void go('board/update', dialog.task, undefined, { goal }) }} />
    : dialog && <Dialog open onOpenChange={open => { if (!open) close() }} title={t.deleteSure(dialog.task.title)} description={t.deleteWarning} closeLabel={t.cancel} footer={<>
      <Button onClick={close}>{t.cancel}</Button>
      <Button variant="danger" onClick={() => { close(); void go('board/delete', dialog.task) }}>{t.actions.delete}</Button>
    </>} />
  return [act, shown]
}

function Columns({ t, shell, notify, chat, openChat, layout }) {
  const view = useBoard(), { tasks, projectId, query, open, all, showDone } = view
  const crew = useCrew()
  const [noting, setNoting] = useState(false)
  const [act, dialog] = useActions({ t, notify, openChat })
  const root = useRef(null), room = useRef(null)
  const columns = columnsOf(tasks, { projectId, query, nameOf: id => crew.get(id)?.name })
  const shortened = column => ['todo', 'done'].includes(column) && !all[column] && !query.trim()
  const [drag, lift] = useLift(root, allowedFor, (task, to) => {
    if (to.column !== task.column) return void act[moveOf(task, to.column)](task)
    const list = columns[to.column].map(row => row.task), shown = (shortened(to.column) ? list.slice(0, SHORT) : list).map(row => row.id)
    const beforeId = placeBefore(orderOf(tasks, task), shown, task.id, to.before)
    if (shown.indexOf(task.id) !== shown.length - 1 || beforeId !== null) void act.move(task, beforeId)
  })
  useGlide(root, [tasks, drag?.to, projectId, query, open, all, showDone, noting, layout])
  useLayoutEffect(() => { if (room.current) room.current.scrollTop = view.scroll }, [view.ready])
  // The conversation in sight belongs to the task it was opened for, or to the one whose group it is.
  const current = view.last && view.last.chat === chat ? view.last.taskId : [...tasks.values()].find(task => task.groupId && 'group:' + task.groupId === chat)?.id
  if (!view.ready) return view.failed && <p className="tb-none" role="alert">{t.failed}</p>
  const total = COLUMNS.reduce((sum, column) => sum + columns[column].length, 0)
  if (!total && query.trim()) return <p className="tb-none">{t.noMatch}</p>
  function rowsOf(column) {
    const rows = columns[column].filter(row => row.task.id !== drag?.task.id)
    if (drag && (drag.to.column ?? drag.task.column) === column) {
      const row = columns[drag.task.column].find(row => row.task.id === drag.task.id)
      const at = drag.to.column === drag.task.column ? drag.to.before ? rows.findIndex(row => row.task.id === drag.to.before) : shortened(column) ? Math.min(rows.length, SHORT - 1) : rows.length
        : drag.to.column ? 0 : columns[column].indexOf(row)
      if (row) rows.splice(at < 0 ? rows.length : at, 0, row)
    }
    return rows
  }
  return <div className="tb-room" ref={room} onScroll={event => board.keepScroll(event.currentTarget.scrollTop)}><div ref={root} className="tb-columns" data-waits={columns.confirm.length > 0 || undefined}>
    {COLUMNS.map(column => {
      const rows = rowsOf(column), shown = shortened(column) ? rows.slice(0, SHORT) : rows, order = columns[column].map(row => row.task.id)
      if (column === 'confirm' && !columns.confirm.length) return null
      const nearOf = id => {
        const at = order.indexOf(id), last = tasks.get(order.at(-1))
        return column === 'done' ? [] : [...(at > 0 ? [[t.actions.up, order[at - 1]]] : []), ...(tasks.get(id) !== last && at >= 0 ? [[t.actions.down, order[at + 2] ?? placeBefore(orderOf(tasks, last), order, id, null)]] : [])]
      }
      return <section key={column} data-column={column} data-empty={!rows.length && column !== 'todo' && !drag || undefined} data-open={column !== 'done' || showDone || Boolean(query.trim()) || undefined}
        data-allowed={drag ? drag.allowed.includes(column) : undefined} data-over={drag?.to.column === column || undefined} aria-label={t.columns[column]}>
        <h2 data-flip={'head-' + column}>{column === 'done'
          ? <button type="button" className="tb-fold" aria-expanded={showDone || Boolean(query.trim())} onClick={() => board.set({ showDone: !showDone })}>{t.columns.done}{rows.length > 0 && <small>{rows.length}</small>}<Icon name="chevronRight" size={12} /></button>
          : <>{t.columns[column]}{rows.length > 0 && <small>{rows.length}</small>}</>}
        {column === 'todo' && <Small icon="plus" label={t.add} onClick={() => setNoting(true)} />}</h2>
        <ul>
          {column === 'todo' && noting && <li><Note t={t} save={title => act.note(title, projectId)} close={() => setNoting(false)} /></li>}
          {column === 'todo' && !tasks.size && !noting && <li className="tb-hint">{t.empty}</li>}
          {shown.map(({ task, parts, within }) => <Card key={task.id} {...{ task, parts, t, shell, act, current, lift }} near={nearOf(task.id)} held={drag?.task.id === task.id}
            open={open[task.id] ?? within} setOpen={value => board.set({ open: { ...open, [task.id]: value } })} />)}
          {shown.length < rows.length && <li><Button size="sm" variant="ghost" className="tb-rest" onClick={() => board.set({ all: { ...all, [column]: true } })}>{shell.showMore(rows.length - shown.length)}</Button></li>}
        </ul>
      </section>
    })}
  </div>{dialog}</div>
}

/** Which project the board shows, and the search. */
function Tools({ t }) {
  const { projectId, query } = useBoard()
  const { value } = useProjects((op, payload) => window.vora.request(op, payload)), projects = value ?? []
  const chosen = projects.find(row => row.id === projectId)
  // A project that is no more hides nothing.
  useEffect(() => { if (value && projectId && !chosen) board.set({ projectId: null }) }, [value, projectId])
  return <>
    {projects.length > 0 && <Menu align="start" items={[{ id: 'board-all', label: t.all, checked: !chosen, onSelect: () => board.set({ projectId: null }) }, { separator: true },
      ...projects.map(row => ({ id: 'board-' + row.id, label: row.name, icon: 'folder', checked: row.id === projectId, onSelect: () => board.set({ projectId: row.id }) }))]}
    trigger={<Button size="sm" variant="ghost" className="tb-pick" aria-label={t.project}><span>{chosen?.name ?? t.all}</span><Icon name="chevronDown" size={12} /></Button>} />}
    <Input className="tb-search" type="search" value={query} aria-label={t.searchTasks} placeholder={t.search} onChange={event => board.set({ query: event.target.value })}
      onKeyDown={event => { if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); board.set({ query: '' }) } }} />
  </>
}

/**
 * The board where it leads the page, or beside the conversation that does.
 * @param {object} props `chat` is the conversation in sight, if any; `openChat` shows the one a task is done in. `beside` is the narrow place in the workspace;
 * `lead` gives the page to the board. `layout` changes when the room for it does.
 */
export function Board({ lang, visible, beside, chat, openChat, lead, layout, notify }) {
  const shell = strings[lang], t = shell.board
  const columns = <Columns {...{ t, shell, notify, chat, openChat, layout }} />
  return <CrewProvider>{visible && (beside ? <section className="tb-beside" aria-label={shell['dsh-workbench']}>
    <div className="tb-bar"><Tools t={t} /><Button id="board-lead" size="sm" variant="ghost" onClick={lead}>{t.lead}</Button></div>
    {columns}
  </section> : <>
    <header className="content-band"><h1>{shell['dsh-workbench']}</h1><Beta of="dsh-workbench" /><Tools t={t} /></header>
    <div className="share-stage">{columns}</div>
  </>)}</CrewProvider>
}
