/** Conversation-owned tabs. Only closing a tab releases its editor, terminal or guest. */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, ClippedText, Dialog, Input, Tooltip } from '../../../packages/ui/index.jsx'
import { HugeiconsIcon } from '@hugeicons/react'
import { File01Icon, Folder01Icon, Globe02Icon, Layers01Icon, TerminalIcon, Wrench01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '../../../packages/icons/index.jsx'
import { AvatarCache, createAvatarCache } from '../../../packages/partners/ui/avatars.js'
import { PreviewSlot } from '../conversation/Preview.jsx'
import { CrewFace } from '../partners/crew.jsx'
import { Browser, webAddress } from './Browser.jsx'
import { Context } from './Context.jsx'
import { FilePage, Files } from './Files.jsx'
import { Jobs } from './Jobs.jsx'
import { Terminal } from './Terminal.jsx'
import { labels } from './labels.mjs'
import './workspace.css'

/** The task board, which the shell draws: it leads to other conversations. */
const Tasks = ({ visible, board }) => board(visible)
const Chat = ({ page, visible, close }) => <PreviewSlot chatId={page.key} place="tab" visible={visible} onLost={close} />

const tools = {
  // Opened from the conversation only.
  file: { Panel: FilePage, icon: File01Icon, available: () => false },
  context: { Panel: Context, icon: Layers01Icon, available: () => false },
  // Another conversation beside this one; the tab wears the face of whose it is.
  chat: { Panel: Chat, available: () => false },
  files: { Panel: Files, icon: Folder01Icon, project: true },
  terminal: { Panel: Terminal, icon: TerminalIcon },
  browser: { Panel: Browser, icon: Globe02Icon },
  board: { Panel: Tasks },
  jobs: { Panel: Jobs, icon: Wrench01Icon, available: data => Boolean(data?.jobs?.length || data?.history?.length) },
}

function Glyph({ type, page }) {
  return type === 'chat' ? <CrewFace partner={page.partner} /> : type === 'start' ? <Icon name="plus" size={16} /> : type === 'board' ? <Icon name="tasks" size={16} /> :
    <HugeiconsIcon icon={tools[type].icon} size={16} aria-hidden="true" />
}

function Start({ t, open, data, project, visible }) {
  const [value, setValue] = useState('')
  const input = useRef(null)
  useEffect(() => { if (visible) input.current?.focus() }, [visible])
  return <div className="tab-start">
    <form onSubmit={event => {
      event.preventDefault()
      if (value.trim()) open('browser', { url: webAddress(value) })
    }}>
      <Icon name="search" size={16} />
      <Input ref={input} value={value} onChange={e => setValue(e.target.value)} aria-label={t.address} placeholder={t.address} />
      {value.trim() && <Button size="icon" variant="ghost" type="submit" aria-label={t.go}><Icon name="chevronRight" size={16} /></Button>}
    </form>
    {Object.entries(tools).map(([type, tool]) => tool.available && !tool.available(data) ? null :
      <Button key={type} variant="ghost" id={visible ? 'workspace-' + type : undefined} disabled={tool.project && !project} onClick={() => open(type)}>
        <Glyph type={type} />{t[type]}
      </Button>)}
    {!project && <p>{t.needsProject}</p>}
  </div>
}

function makeTab(type, number, page) {
  return { type, number, page, id: crypto.randomUUID() }
}

const sameAddress = (one, other) => URL.canParse(one) && URL.canParse(other) && new URL(one).href === new URL(other).href

function Tabs({ visible, board, boardWith, groupId, project, projectId, chatId, lang, notify, pageRequest, consume, collapse, setEdits }) {
  const t = labels[lang]
  const [tabs, setTabs] = useState(() => [makeTab(boardWith && boardWith === (chatId ?? groupId) ? 'board' : 'start')])
  const [active, activate] = useState(tabs[0].id)
  // The tab that open() just made: { id, added }. `added` (the strip grew) lasts for the tab's entrance; the page keeps its
  // entrance until another tab is shown, because swapping animations on a visible page would replay one.
  const [fresh, setFresh] = useState(null)
  useEffect(() => { setFresh(value => value && value.id !== active ? null : value) }, [active])
  const [dialog, setDialog] = useState(null)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState(null)
  const ticket = useRef(0)
  const rail = useRef(null)
  const moving = useRef(null)
  const dirty = [...new Set(tabs.filter(tab => tab.dirty).map(tab => tab.page?.workspaceId ?? project.id))].join()
  useLayoutEffect(() => {
    if (!dirty) return
    const key = Symbol()
    setEdits(prev => new Map(prev).set(key, dirty.split(',')))
    return () => setEdits(prev => {
      const next = new Map(prev)
      next.delete(key)
      return next
    })
  }, [dirty, setEdits])
  const current = tabs.find(tab => tab.id === active)
  const refresh = () => setRevision(value => value + 1)
  const refreshJobs = useCallback(async () => {
    const token = ++ticket.current
    try {
      const result = await window.vora.request('automation/progress', { chatId })
      if (token === ticket.current) setData(result)
    } catch {
      if (token === ticket.current) setData(null)
    }
  }, [chatId])
  useEffect(() => {
    if (visible && current.type === 'start' && chatId) void refreshJobs()
    return () => { ticket.current++ }
  }, [visible, current.type, chatId, refreshJobs])

  function title(tab) {
    return tab.title || tab.page?.name || (tab.type === 'terminal' ? t.terminal + ' ' + tab.number : t[tab.type])
  }
  function patch(id, fields) {
    setTabs(list => list.map(tab => tab.id === id ? { ...tab, ...fields } : tab))
  }
  function open(type, page) {
    if (tools[type]?.project && !project) return notify(t.needsProject)
    const number = 1 + Math.max(0, ...tabs.filter(tab => tab.type === type).map(tab => tab.number))
    const tab = makeTab(type, number, page)
    const replaces = current.type === 'start' && type !== 'start'
    setTabs(replaces ? tabs.map(item => item === current ? tab : item) : [...tabs, tab])
    setFresh({ id: tab.id, added: !replaces })
    activate(tab.id)
  }
  // A page or file that is open already is shown again, not twice; a file is read anew unless that would lose edits.
  // The contexts of a chat's messages share one tab.
  function show(page) {
    const tab = tabs.find(item => item.type === page.type &&
      (page.url ? sameAddress(item.at ?? item.page?.url, page.url) : item.page?.key === page.key))
    if (!tab) return open(page.type, { ...page, read: 0, visit: 0 })
    if (page.file) patch(tab.id, { page: { ...page, read: tab.page.read + (tab.dirty || tab.saving ? 0 : 1), visit: tab.page.visit + 1 } })
    if (page.type === 'context') patch(tab.id, { page })
    activate(tab.id)
  }
  function guard(tab, action) {
    if (tab.dirty) setDialog({ tab, action })
    else action()
  }
  function close(tab) {
    if (tab.saving) return
    guard(tab, () => {
      if (tabs.length === 1) {
        const start = makeTab('start')
        setTabs([start])
        activate(start.id)
        // A tab can go while another conversation is open.
        if (visible) collapse()
        return
      }
      const index = tabs.indexOf(tab)
      setTabs(list => list.filter(item => item.id !== tab.id))
      if (tab === current) activate((tabs[index + 1] ?? tabs[index - 1]).id)
    })
  }
  useLayoutEffect(() => {
    if (!visible || !pageRequest) return
    consume(null)
    const { action, page } = pageRequest
    if (action === 'refreshPage') refresh()
    else if (action === 'closePage') close(current)
    else if (action === 'show') show(page)
    else open(action)
  }, [visible, pageRequest])
  useLayoutEffect(() => {
    if (!visible) return
    const tab = rail.current.querySelector('[aria-selected=true]').parentElement
    const reveal = () => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const observer = new ResizeObserver(reveal)
    observer.observe(rail.current)
    reveal()
    return () => observer.disconnect()
  }, [visible, active, current.title])

  function move(from, to) {
    if (from === to || from < 0 || to < 0) return
    const list = [...tabs]
    list.splice(to, 0, ...list.splice(from, 1))
    setTabs(list)
  }
  return <section hidden={!visible} className="content-page project-page">
    <header className="content-band">
      <div className="project-tabs" ref={rail} role="tablist" aria-label={t.tabs}
        onWheel={e => { if (!e.deltaX) rail.current.scrollLeft += e.deltaY }}>
        {tabs.map((tab, index) => <div className="workspace-tab" key={tab.id} data-type={tab.type} data-new={fresh?.added && fresh.id === tab.id ? '' : undefined}
          onAnimationEnd={e => { if (e.target === e.currentTarget) setFresh(value => value && { ...value, added: false }) }}
          draggable onDragStart={e => {
            moving.current = tab.id
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', title(tab))
          }} onDragEnd={() => { moving.current = null }}
          onDragOver={e => { if (moving.current) e.preventDefault() }}
          onDrop={e => {
            e.preventDefault()
            move(tabs.findIndex(item => item.id === moving.current), index)
            moving.current = null
          }}>
          <Button role="tab" id={'tab-' + tab.id} aria-selected={tab === current} aria-controls={'page-' + tab.id}
            variant="ghost" tabIndex={tab === current ? 0 : -1} onClick={() => activate(tab.id)}
            onKeyDown={event => {
              if (event.key === 'Delete') return close(tab)
              const count = tabs.length
              const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count, Home: 0, End: count - 1 }[event.key]
              if (next === undefined) return
              event.preventDefault()
              if (event.shiftKey) move(index, next)
              else {
                activate(tabs[next].id)
                document.getElementById('tab-' + tabs[next].id)?.focus()
              }
            }}>
            <Glyph type={tab.type} page={tab.page} /><ClippedText text={title(tab)} />
          </Button>
          <Button className="tab-close" variant="ghost" size="icon" aria-label={t.close + ' ' + title(tab)}
            disabled={tab.saving} onClick={() => close(tab)}>
            {tab.dirty && <span className="tab-dirty" aria-label={t.unsaved} />}<Icon name="close" size={13} />
          </Button>
        </div>)}
      </div>
      <Tooltip label={t.start}><Button size="icon" variant="ghost" id={visible ? 'workspace-more' : undefined}
        aria-label={t.start} onClick={() => open('start')}><Icon name="plus" size={16} /></Button></Tooltip>
    </header>
    <div className="share-stage project-stage">
      {tabs.map(tab => {
        const shown = visible && tab === current
        const Panel = tools[tab.type]?.Panel ?? Start
        return <div role="tabpanel" id={'page-' + tab.id} key={tab.id} aria-labelledby={'tab-' + tab.id} hidden={!shown}
          data-new={fresh?.id === tab.id ? '' : undefined}>
          <Panel {...{ project, projectId, chatId, t, lang, notify, open, data, revision, refresh, board }} visible={shown} onRefresh={refreshJobs}
            page={tab.page} dirty={Boolean(tab.dirty)} saving={Boolean(tab.saving)} guard={action => guard(tab, action)} close={() => close(tab)}
            setDirty={dirty => patch(tab.id, { dirty })} onSaving={saving => patch(tab.id, { saving })}
            onTitle={title => patch(tab.id, { title })} onAddress={at => patch(tab.id, { at })} />
        </div>
      })}
    </div>
    {dialog && visible && <Dialog open title={t.discard} description={t.discardHint} closeLabel={t.close}
      onOpenChange={value => { if (!value) setDialog(null) }} footer={<>
        <Button onClick={() => setDialog(null)}>{t.cancel}</Button>
        <Button variant="danger" id="workspace-discard-confirm" onClick={() => { setDialog(null); dialog.action() }}>{t.discard}</Button>
      </>}>{title(dialog.tab)}</Dialog>}
  </section>
}

/** @param {object} props Active conversation or group, project and shell commands.
 * @returns {React.ReactElement} Only visited conversations retain mounted tools.
 */
export function Workspace({ context, visible, ...props }) {
  const scope = JSON.stringify([context.chatId ?? context.groupId, context.projectId, context.project?.id])
  const [visited, setVisited] = useState(new Map())
  const [avatars] = useState(() => createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  useLayoutEffect(() => {
    if (visible && (context.chatId || context.groupId)) setVisited(prev => prev.get(scope) === context ? prev : new Map(prev).set(scope, context))
  }, [visible, scope, context])
  return <AvatarCache.Provider value={avatars}>{[...visited].map(([key, owner]) =>
    <Tabs key={key} {...props} {...owner} visible={visible && key === scope} />)}</AvatarCache.Provider>
}
