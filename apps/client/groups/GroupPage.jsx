/** One group: what is said in it, what waits for the user, and the composer. */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Button, Composer, ScrollArea, Tooltip, WorkingLamp } from '../../../packages/ui/index.jsx'
import { still } from '../../../packages/ui/motion.mjs'
import { attachMenuHighlight } from '../../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { AddPicker, conversationNote, useConversations } from '../../../packages/partners/ui/composer-tools.js'
import { PortalContainer, TooltipProvider } from '../../../packages/partners/ui/controls.js'
import { useGeneral } from '../general/index.jsx'
import { shortcutLabel } from '../general/preferences.mjs'
import { useGateClear } from '../gate.mjs'
import { Attachments } from '../conversation/Attachments.jsx'
import { Gallery, ReplyContext } from '../conversation/ReplyFile.jsx'
import { VoiceButton } from '../conversation/VoiceButton.jsx'
import { pasteReference } from '../conversation/references.jsx'
import { strings } from '../locale.mjs'
import { jobLine } from '../partners/job.mjs'
import { GroupSettings } from './GroupDialogs.jsx'
import { GroupSearch } from './GroupSearch.jsx'
import { fileFinder } from './Attached.jsx'
import { Brief, Line, Mine } from './Line.jsx'
import { CrewProvider, Face, GroupFaceOf, namePlugins, useCrew } from './parts.jsx'
import { groupSession } from './session.mjs'
import { asksOf, holdsOf, isBusy, mentionAt, namesOf, plain, referAt, rowsOf, workOf } from './state.mjs'
import { Waiting } from './Waiting.jsx'
import { useUnseen } from './Asked.jsx'
import { Quoted } from '../talk/Quoted.jsx'
import { useTalkMotion } from '../talk/motion.mjs'
import '../talk/talk.css'

const FLASH_MS = 1600
const FIND = shortcutLabel('KeyF').split(/ (?:\+ )?/u)
const MENTIONS = 'group-mentions'

/** The faces beside the group's name say how many there are and open the list of them. */
function Members({ state, t, act }) {
  const [open, setOpen] = useState(false)
  const chosen = useRef(false)
  const crew = useCrew()
  const { members } = state.group
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Tooltip label={t.seeMembers} side="bottom"><Popover.Trigger asChild><Button variant="ghost" size="sm" className="gc-members" aria-label={t.showMembers(members.length)}>
      <span className="partner-stack">{members.slice(0, 3).map(({ id }) => <Face key={id} id={id} />)}</span>{members.length}</Button></Popover.Trigger></Tooltip>
    <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-pop gc-roster" side="bottom" align="start" sideOffset={6} collisionPadding={12} aria-label={t.members}
      onOpenAutoFocus={event => { event.preventDefault(); event.currentTarget.focus() }}
      onCloseAutoFocus={event => { if (chosen.current) event.preventDefault(); chosen.current = false }}>
      <ul>{members.map(({ id, resting }) => {
        const work = workOf(state, id), name = act.nameOf(id)
        return <li key={id}><button type="button" aria-label={t.mention(name)} onClick={() => { chosen.current = true; setOpen(false); act.mention(id) }}><Face id={id} />
          <span className="gc-why"><span>{name}</span><small>{resting ? t.resting : work ? t.doing(work.title) : jobLine(crew.get(id))}</small></span>
          {work && <WorkingLamp label={t.working} />}<i aria-hidden="true">@</i></button></li>
      })}</ul></Popover.Content></Popover.Portal></Popover.Root>
}

/** What the group is there for, however long: it takes no room of the talk. */
const Goal = ({ goal, t }) => <Popover.Root><Popover.Trigger asChild><Button variant="ghost" size="sm" className="gc-goal"><Icon name="goal" size={16} />{t.groupGoal}</Button></Popover.Trigger>
  <Popover.Portal><Popover.Content className="vora-pop vora-menu gc-goal-pop" side="bottom" align="end" sideOffset={6} collisionPadding={12} aria-label={t.groupGoal}><ScrollArea><p>{goal}</p></ScrollArea></Popover.Content></Popover.Portal></Popover.Root>

/** What the host says of the group. */
const noteOf = ({ content }, t, act) => content.kind === 'opened' ? t.opened(act.nameOf(content.by.id) || content.by.name, content.members.map(row => act.nameOf(row.id) || row.name)) : t[content.kind] ?? content.text

/** Members, and conversations to bring along, offered while a word starting with @ is typed. The focus stays in the field, which names the row it stands on. */
function Mentions({ rows, at, choose, field, t }) {
  const layer = useRef(null)
  const crew = useCrew()
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current, { keyboardSource: field }), [field])
  return <div id={MENTIONS} className="vora-pop vora-menu gc-mentions" role="menu" aria-label={t.mentions}><span ref={layer} aria-hidden="true" className="vora-highlight" />
    {rows.map((row, index) => <div key={row.id} id={MENTIONS + '-' + index} role="menuitem" data-menu-row="" data-highlighted={index === at ? '' : undefined} className="vora-item"
      onPointerDown={event => { event.preventDefault(); choose(row) }}>{row.conversation
        ? <><Icon name="message" size={16} /><span>{row.conversation.title}</span><small>{conversationNote(row.conversation)}</small></>
        : <><Face id={row.id} /><span>{crew.get(row.id)?.name ?? row.name}</span><small>{jobLine(crew.get(row.id))}</small></>}</div>)}</div>
}

/**
 * @param {object} props
 * @param {string} props.groupId
 * @param {(chatId: string) => void} props.onOpenChat Opens the conversation a piece of work is done in.
 * @param {(chatId: string, page: { name: string, partner: object }) => void} props.onOpenBeside The same in a tab beside the group, for which `roomy` says there is room.
 * @param {(chatId: string, name: string) => void} props.onOpenWindow The same in the small window over it.
 * @param {(deleted: boolean) => void} props.onGone The group is no more.
 * @param {number} props.settingsRequest Opens the group's settings when it changes.
 */
export function GroupPage(props) {
  return <CrewProvider><Chat key={props.groupId} {...props} /></CrewProvider>
}

function Chat({ groupId, visible, compact, lang, notify, workspaceOpen, onVisit, roomy, onContext, onOpenChat, onOpenBeside, onOpenWindow, onGone, settingsRequest }) {
  const clock = strings[lang], t = clock.group
  const { preferences } = useGeneral()
  const crew = useCrew()
  const uncovered = useGateClear()
  const [view, render] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [container, setContainer] = useState(null)
  const session = useRef(null)
  const input = useRef(null), chooser = useRef(null), scroll = useRef(null), column = useRef(null), dock = useRef(null), sent = useRef(null)
  useEffect(() => {
    const live = session.current = groupSession(groupId, render)
    const reload = () => void live.reload()
    window.addEventListener('vora:task-reload', reload)
    return () => { window.removeEventListener('vora:task-reload', reload); live.dispose() }
  }, [groupId])
  const state = view?.state ?? null, ready = Boolean(view?.ready)
  const group = state?.group
  const gone = Boolean(view?.gone)
  useEffect(() => { if (gone) { notify(t.deleted); onGone() } }, [gone])
  const opened = useRef(settingsRequest)
  useEffect(() => {
    if (opened.current === settingsRequest || !group) return
    opened.current = settingsRequest
    setDialog('settings')
  }, [settingsRequest, group])

  // ── where its files lie ──
  // Of several projects the first is the one whose files stand beside the group.
  const projectId = group?.projectIds[0] ?? null
  const [folder, setFolder] = useState(null)
  useEffect(() => {
    if (!projectId) return setFolder(null)
    let live = true
    const read = () => Promise.all([window.vora.request('workspaces/list', {}), window.vora.request('projects/list', {})]).then(([{ workspaces }, { projects }]) => {
      const path = projects.find(row => row.id === projectId)?.folders[0]?.path
      if (live) setFolder(workspaces.find(row => row.path === path) ?? null)
    }, () => { /* The workspace opens without the project's files, and is read again with the lists. */ })
    void read()
    window.addEventListener('vora:roster-change', read)
    return () => { live = false; window.removeEventListener('vora:roster-change', read) }
  }, [projectId])
  useLayoutEffect(() => {
    if (group) onContext({ groupId, title: group.name, group: { id: group.id, avatar: group.avatar }, projectId: projectId ?? undefined, project: folder && { ...folder, projectId } || undefined })
  }, [onContext, groupId, Boolean(group), group?.name, group?.avatar, projectId, folder])

  // ── what the rows do ──
  const now = useRef({})
  now.current = { ...now.current, view, notify, t, onOpenChat, onOpenBeside, onOpenWindow, onVisit }
  const roster = group?.members.map(row => row.id + ':' + row.name).join('\n') ?? ''
  const act = useMemo(() => {
    const names = new Map(group?.members.map(row => [row.id, row.name]))
    const focus = () => requestAnimationFrame(() => {
      const node = input.current
      node?.focus()
      node?.setSelectionRange(node.value.length, node.value.length)
    })
    const nameOf = (id, message) => crew.get(id)?.name ?? names.get(id) ?? message?.author.name ?? ''
    const beside = work => now.current.onOpenBeside(work.sessionId, { name: work.title, partner: crew.get(work.partnerId) }), over = work => now.current.onOpenWindow(work.sessionId, work.title)
    const report = error => now.current.notify(error?.message || now.current.t.failed)
    const show = (id, flash) => {
      const node = document.getElementById('m-' + id)
      if (!node) return
      now.current.free()
      node.scrollIntoView({ block: 'center', behavior: flash || still() ? 'auto' : 'smooth' })
      if (!flash) return
      node.dataset.flash = 'true'
      setTimeout(() => { delete node.dataset.flash }, FLASH_MS)
    }
    return {
      nameOf, report, focus,
      stop: () => void session.current.request('groups/stop').catch(report),
      again: key => session.current.again(key), drop: key => session.current.drop(key),
      copy: text => void navigator.clipboard.writeText(text).then(() => now.current.notify(now.current.t.copied), () => now.current.notify(now.current.t.copyFailed)),
      mention(id) {
        const { text } = now.current.view
        session.current.save(text + (text && !/\s$/u.test(text) ? ' ' : '') + '@' + nameOf(id) + ' ')
        focus()
      },
      quote(message) {
        session.current.modify({ quote: { messageId: message.id, text: (plain(message.content.text ?? '') || namesOf(message)).slice(0, 120) } })
        focus()
      },
      wrong: (messageId, partnerId, wrong) => void session.current.request('groups/read/wrong', { messageId, partnerId, wrong }).then(session.current.marked, report),
      roomy,
      request: (op, payload) => window.vora.request(op, payload),
      openWork: work => roomy ? beside(work) : over(work), openBeside: beside, openWindow: over,
      enterWork: work => now.current.onOpenChat(work.sessionId),
      /** Goes to a message, however long ago it was said. */
      async jump(id, flash = false) {
        const loaded = Boolean(document.getElementById('m-' + id))
        if (!loaded) now.current.free()
        const found = loaded || await session.current.reach(id)
        if (!found) return now.current.notify(found === null ? now.current.t.olderFailed : now.current.t.missing)
        requestAnimationFrame(() => show(id, flash || !loaded))
      },
    }
  }, [crew, roster, roomy])
  const names = useMemo(() => [...new Set(group?.members.flatMap(row => [row.name, crew.get(row.id)?.name ?? row.name]))], [crew, roster])
  const plugins = useMemo(() => namePlugins(names), [names])
  const messages = useRef([])
  messages.current = state?.messages ?? []
  const fileOf = useMemo(() => fileFinder(id => messages.current.find(row => row.id === id)), [groupId])
  const count = messages.current.length
  const rows = useMemo(() => state ? rowsOf(state, view.outbox) : [], [state, view?.outbox])
  const busy = Boolean(state) && isBusy(state)
  const holds = useMemo(() => state ? holdsOf(state) : [], [state])
  const asks = useMemo(() => state ? [...state.work.values()].flatMap(asksOf) : [], [state])

  const empty = ready && !rows.length
  const free = useTalkMotion({ view: scroll, list: column, dock }, { rows, sent, chat: groupId, ready, visible })
  const reply = useMemo(() => ({ t, notify, fileOf, onUnfold: free, revision: count }), [t, notify, fileOf, free, count])
  now.current.free = free
  const away = useUnseen({ view: scroll, dock, asks, rows: count, jump: id => act.jump(id) })

  // ── the composer ──
  const { text = '', images = [], files = [], quote } = view ?? {}
  const [caret, setCaret] = useState(0)
  const [at, setAt] = useState(0)
  const [shut, setShut] = useState(null)
  const locked = !ready
  const typing = group && !locked && shut !== text
  const named = typing ? mentionAt(text, caret, group.members) : null
  const sought = typing ? referAt(text, caret, group.members) : null
  const talks = useConversations(window.vora.request, { on: Boolean(sought), query: sought?.query ?? '', except: groupId }).rows
  const offered = [...(named?.rows ?? []), ...(sought ? talks.map(row => ({ id: row.id, conversation: row })) : [])]
  const word = offered.length ? { ...(named ?? sought), rows: offered } : null
  const typed = word && text.slice(word.start, word.end)
  useEffect(() => { setAt(0) }, [typed])
  useLayoutEffect(() => {
    if (visible && ready && uncovered && !document.querySelector('[role="dialog"]')) input.current?.focus({ preventScroll: true })
  }, [visible, ready, uncovered])
  function refer(conversation) {
    session.current.refer(conversation)
    input.current?.focus()
  }
  function choose({ id, conversation }) {
    if (conversation) refer(conversation)
    const before = text.slice(0, word.start) + (conversation ? '' : '@' + act.nameOf(id) + ' ')
    const after = text.slice(word.end).replace(/^ /u, '')
    session.current.save(before + after)
    setCaret(before.length)
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(before.length, before.length) })
  }
  function keys(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (word) {
      const move = { ArrowDown: 1, ArrowUp: -1 }[event.key], total = word.rows.length
      if (move) setAt((at + move + total) % total)
      else if (['Enter', 'Tab'].includes(event.key) && !event.shiftKey) choose(word.rows[Math.min(at, total - 1)])
      else if (event.key === 'Escape') setShut(text)
      else return
      event.preventDefault()
      event.stopPropagation()
    } else if (preferences.sendKey === 'modEnter' && event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey) event.stopPropagation()
  }
  const nothing = !text.trim() && !images.length && !files.length
  const placeholder = !group ? '' : group.answers === 'one' ? t.sayOne(act.nameOf(group.answererId)) : group.answers === 'mentioned' ? t.sayMentioned : t.say

  useEffect(() => {
    if (!visible || !group) return
    function key(event) {
      if (event.defaultPrevented || event.code !== 'KeyF' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || !count) return
      if (document.querySelector('[role=dialog],[role=menu]') || event.target.closest?.('.workspace-panel')) return
      event.preventDefault()
      setDialog('search')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [visible, Boolean(group), Boolean(count)])

  return <PortalContainer.Provider value={container}><TooltipProvider><ReplyContext.Provider value={reply}><Gallery>
    <section ref={setContainer} className="task-page gc-page" hidden={!visible} data-crew="true" data-compact={compact} data-empty={empty || undefined} aria-label={t.messages}
      onDropCapture={event => { if (event.nativeEvent.isTrusted && event.dataTransfer.files.length && !locked) session.current.beginDrop() }}>
      <header className="task-heading">
        {group && <div className="gc-title"><GroupFaceOf group={group} /><h1 className="task-title">{group.name}</h1><Members {...{ state, t, act }} /></div>}
        <span className="gc-connection" role="status">{view && !ready && (view.connection === 'offline' ? t.offline : view.failed ? t.unreadable : view.state ? '' : t.connecting)}</span>
        {group?.goal && <Goal goal={group.goal} t={t} />}
        <Tooltip label={t.search} keys={FIND} side="bottom"><Button id="group-search" size="icon" variant="ghost" aria-label={t.search} disabled={!count} onClick={() => setDialog('search')}><Icon name="search" size={16} /></Button></Tooltip>
        <Tooltip label={t.settings} side="bottom"><Button id="group-settings" size="icon" variant="ghost" aria-label={t.settings} disabled={!ready} onClick={() => setDialog('settings')}><Icon name="settings" size={16} /></Button></Tooltip>
        {!compact && !workspaceOpen && <Tooltip label={t.workspace} side="bottom"><Button id="open-workspace" size="icon" variant="ghost" aria-label={t.workspace} disabled={!ready} onClick={() => onVisit('workspace')}><Icon name="panelRight" size={16} absoluteStrokeWidth={false} /></Button></Tooltip>}
      </header>
      <div className="task-stage">
        {empty ? <div className="gc-hello"><GroupFaceOf group={group} /><h2>{group.name}</h2></div>
          : <ScrollArea id="group-messages" ref={scroll} className="task-scroll gc-scroll pt-scroll" aria-label={t.messages} role="log"><div ref={column} className="gc-talk">
            {state?.hasMore && <Button variant="ghost" className="pc-older" disabled={!ready || view.loadingOlder} onClick={() => void session.current.older()}>{t.older}</Button>}
            {rows.map(row => row.kind === 'note' ? <div key={row.key} id={'m-' + row.key} data-key={row.key} className="pc-divider"><span>{noteOf(row.message, t, act)}</span></div>
              : row.kind === 'brief' ? <Brief key={row.key} rowKey={row.key} message={row.message} {...{ names, lang, t }} />
              : row.kind === 'mine' ? <Mine key={row.key} rowKey={row.key} message={row.message} failed={row.failed} reason={row.reason} busy={row.latest && busy} quoteId={row.quote?.id} quoted={row.quote?.message} latest={row.latest} wait={group.waitMinutes} {...{ names, lang, clock, t, act }} />
              : <Line key={row.key} rowKey={row.key} by={row.by} message={row.message} typing={row.typing} from={row.from} first={row.first} work={row.work} quoteId={row.quote?.id} quoted={row.quote?.message} wait={group.waitMinutes} {...{ plugins, t, act }} />)}
          </div></ScrollArea>}
        <div ref={dock} className="gc-dock task-dock pt-dock" onKeyDownCapture={event => { if (event.target === input.current) keys(event) }}>
          {away.count > 0 && <Button size="sm" className="gc-unseen" onClick={away.reach}><Icon name={away.way === 'up' ? 'arrowUp' : 'arrowDown'} size={14} />{t.unseen(away.count)}</Button>}
          <Waiting asks={holds} {...{ t, act }} request={act.request} groupRequest={(...args) => session.current.request(...args)} />
          <div className="gc-entry">
            {word && <Mentions key={input.current ? 'on' : 'off'} {...{ at, choose, t }} rows={word.rows} field={input.current} />}
            <div className="task-feedback"><span id="group-status" role="status">{view?.status && (t[view.status] ?? view.status)}</span></div>
            <input hidden type="file" multiple ref={chooser} onChange={event => { void session.current.attach([...event.target.files]); event.target.value = '' }} />
            <Composer id="group-draft" ref={input} value={text} disabled={locked} placeholder={placeholder} expandLabel={t.expand} shrinkLabel={t.shrink}
              aria-controls={word ? MENTIONS : undefined} aria-activedescendant={word ? MENTIONS + '-' + Math.min(at, word.rows.length - 1) : undefined}
              onChange={value => { session.current.save(value); setCaret(input.current.selectionStart); setShut(null) }} onSelect={event => setCaret(event.currentTarget.selectionStart)}
              onPaste={event => {
                if (event.clipboardData.files.length) { event.preventDefault(); void session.current.attach([...event.clipboardData.files]); return }
                const { selectionStart: start, selectionEnd: end, value } = event.currentTarget
                pasteReference(event, { chatId: groupId, refer: session.current.refer, insert: words => session.current.save(value.slice(0, start) + words + value.slice(end)), notify, t: clock.references })
              }}
              sendId="send" sendLabel={t.send} sendDisabled={nothing} onSend={() => { sent.current = session.current.send() }}
              attachments={<>{quote && <Quoted text={quote.text || t.image} label={t.remove} onRemove={() => session.current.modify({ quote: null })} />}<Attachments {...{ t, files, images }} onChange={patch => session.current.modify(patch)} /></>}
              leading={<AddPicker call={window.vora.request} except={groupId} busy={locked} onClose={() => input.current?.focus()}
                onRefer={refer} onAttach={() => chooser.current.click()} />}>
              <VoiceButton key={groupId} {...{ lang, notify, input }} /></Composer>
          </div>
        </div>
      </div>
    </section>
    {dialog === 'search' && visible && <GroupSearch {...{ t, clock, act }} request={(...args) => session.current.request(...args)} close={() => setDialog(null)} jump={id => { setDialog(null); void act.jump(id, true) }} />}
    {dialog === 'settings' && group && <GroupSettings {...{ group, t, lang }} request={(...args) => session.current.request(...args)} changed={next => session.current.changed(next)} close={() => setDialog(null)}
      deleted={() => session.current.gone()} />}
  </Gallery></ReplyContext.Provider></TooltipProvider></PortalContainer.Provider>
}
