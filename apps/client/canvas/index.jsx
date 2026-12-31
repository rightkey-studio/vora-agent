/** 画布 mode of the shell: the switch, its navigation and its pages. Projects, canvases and assets all live in the cloud. */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, ClippedText, ContextMenu, Dialog, Input, Menu, Segmented, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { attachMenuHighlight } from '../../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../../packages/icons/index.jsx'
import { session } from '../account/index.jsx'
import { Beta } from '../beta.jsx'
import { AvatarCache, createAvatarCache } from '../../../packages/partners/ui/avatars.js'
import { askKeychain, needKeychain, useKeychain } from '../keychain/store.mjs'
import { shortcutLabel, useGeneral } from '../general/index.jsx'
import { nativeMenuShortcut } from '../general/preferences.mjs'
import { AllProjects } from './AllProjects.jsx'
import { Assets } from './Assets.jsx'
import Board from './board/Board.jsx'
import { Featured } from './Featured.jsx'
import { Picture } from './Picture.jsx'
import { Home, emptyDraft } from './Home.jsx'
import { Face } from './Tile.jsx'
import { remake } from './cases.mjs'
import { carry } from './carry.mjs'
import { readCanvas } from './handover.mjs'
import { createProjects } from './store.mjs'
import { text } from './text.mjs'
import './canvas.css'
import './home.css'

/** The account's credits now. The Host holds the token that reads them; the interface token a canvas works with is refused. */
async function balance() {
  await session.refreshCredits()
  const credits = session.getSnapshot().session?.credits
  return Number.isFinite(credits) ? credits : null
}

const projects = createProjects(window.vora.request)
/** What is typed and attached on 新建画布: kept while another page is open, and filled from 资产 beside it. */
const draft = {
  value: emptyDraft(), listeners: new Set(),
  subscribe(listener) { draft.listeners.add(listener); return () => draft.listeners.delete(listener) },
  get: () => draft.value,
  references: () => draft.value.references,
  set(next) { draft.value = next; for (const listener of draft.listeners) listener() },
}
const accountOf = ({ session: value }) => value === null ? undefined : value.status === 'signed-in' ? value.account.id : null

/** The projects, kept current while the mode is on screen: the same account also works on the website. */
function useProjects(visible) {
  const account = accountOf(useSyncExternalStore(session.subscribe, session.getSnapshot))
  const { state: keys } = useKeychain()
  useEffect(() => { if (account !== undefined) projects.setAccount(account) }, [account])
  useEffect(() => { if (keys === 'ready' && projects.getSnapshot().phase === 'locked') void projects.retry() }, [keys])
  useEffect(() => {
    if (!visible) return
    const refresh = () => { if (document.visibilityState === 'visible') void projects.refresh() }
    refresh()
    window.addEventListener('focus', refresh)
    const off = window.vora.subscribe(event => { if (event.type === 'host.status' && event.state === 'ready') refresh() })
    return () => { window.removeEventListener('focus', refresh); off() }
  }, [visible])
  return useSyncExternalStore(projects.subscribe, projects.getSnapshot)
}

/** Everything the mode's parts do with a project or canvas, each answering the user when it fails. */
function useActions(lang, go, place) {
  const t = text[lang]
  const notify = useToast()
  const { state: keys } = useKeychain()
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(null)
  const attempt = async work => { try { return await work() } catch { notify(t.error) } }
  const open = (projectId, canvasId) => go({ kind: 'canvas', projectId, canvasId })
  const openWeb = (projectId, canvasId) => attempt(() => window.vora.request('desktop/canvas/open', { projectId, canvasId }))
  // A project opens on the canvas it was left on.
  function canvasOf({ id, canvasIds }) {
    const last = localStorage.getItem('canvasLast:' + id)
    return canvasIds.includes(last) ? last : canvasIds[0]
  }
  async function make(key, work) {
    if (busy) return
    setBusy(key)
    const canvas = await attempt(work)
    setBusy(null)
    if (canvas) open(canvas.projectId, canvas.id)
    return canvas
  }
  const copy = name => () => navigator.clipboard.writeText(name).then(() => notify(t.copied), () => notify(t.error))
  const actions = {
    t, busy, open, canvasOf,
    openProject: project => canvasOf(project) ? open(project.id, canvasOf(project)) : actions.createCanvas(project),
    stop(page) {
      const found = stopOf(t, projects.getSnapshot().phase, page, keys)
      return found && { ...found, act: () => Promise.resolve(found.act()).catch(error => notify(error?.code === 'busy' ? t.working : t.error)) }
    },
    // Made for a partner to work on, so these stay in the application.
    addProject: name => projects.createProject(t.unnamed, name),
    addCanvas: (project, name) => projects.createCanvas(project.id, name),
    createProject: () => make('project', () => projects.createProject(t.unnamed, t.canvasName(1))),
    createCanvas: project => make(project.id, () => projects.createCanvas(project.id, t.canvasName(project.canvasIds.length + 1))),
    projectMenu: project => [
      ...(project.system ? [] : [{ label: t.rename, onSelect: () => setDialog({ title: t.renameProject, name: project.name, save: name => projects.renameProject(project.id, name) }) }]),
      { label: t.copyName, onSelect: copy(project.name) },
      ...(project.canvasIds.length ? [{ label: t.openWeb, onSelect: () => openWeb(project.id, canvasOf(project)) }] : []),
    ],
    canvasMenu: canvas => [
      { label: t.rename, onSelect: () => setDialog({ title: t.renameCanvas, name: canvas.name, save: name => projects.renameCanvas(canvas.projectId, canvas.id, name) }) },
      { label: t.copyName, onSelect: copy(canvas.name) },
      { label: t.openWeb, onSelect: () => openWeb(canvas.projectId, canvas.id) },
      { separator: true },
      { label: t.deleteCanvas, danger: true, onSelect: () => setDialog({ remove: canvas }) },
    ],
  }
  async function remove({ projectId, id }) {
    // Whoever looks at it goes elsewhere first: what it still has to write is written while it is there.
    if (place?.canvasId === id) go({ kind: 'all' })
    await projects.removeCanvas(projectId, id)
    for (const key of ['vora-canvas-view:', 'canvasChat:']) localStorage.removeItem(key + id)
  }
  const close = () => setDialog(null)
  return [actions, dialog && (dialog.remove ? <Remove {...{ t, close }} canvas={dialog.remove} remove={() => remove(dialog.remove)} /> : <Rename {...{ t, ...dialog, close }} />)]
}

function Remove({ t, canvas, remove, close }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function confirm() {
    setBusy(true)
    setFailed(false)
    try { await remove(); close() } catch { setFailed(true); setBusy(false) }
  }
  return <Dialog open title={t.deleteTitle(canvas.name)} description={t.deleteHint} closeLabel={t.cancel} onOpenChange={open => { if (!open) close() }}
    footer={<><Button onClick={close}>{t.cancel}</Button><Button variant="danger" busy={busy} onClick={confirm}>{t.deleteCanvas}</Button></>}>
    {failed && <p role="alert" className="canvas-field-error">{t.error}</p>}
  </Dialog>
}

function Rename({ t, title, name: before, save, close }) {
  const [name, setName] = useState(before)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function submit() {
    if (!name.trim() || busy) return
    if (name.trim() === before) return close()
    setBusy(true)
    try { await save(name.trim()); close() } catch { setFailed(true); setBusy(false) }
  }
  return <Dialog open title={title} closeLabel={t.cancel} dirty={!busy && name !== before} onOpenChange={open => { if (!open) close() }}
    footer={<><Button onClick={close}>{t.cancel}</Button><Button variant="primary" busy={busy} disabled={!name.trim()} onClick={submit}>{t.save}</Button></>}>
    <Input autoFocus value={name} maxLength={100} aria-label={t.name} aria-invalid={failed || undefined}
      onChange={event => { setName(event.target.value); setFailed(false) }}
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) void submit() }} />
    {failed && <p role="alert" className="canvas-field-error">{t.error}</p>}
  </Dialog>
}

/** Icons in the window-button row; the names are in the tooltip and the accessible label. */
function ModeSwitch({ lang, mode, onChange }) {
  const t = text[lang]
  const face = (icon, label, badge) => <Tooltip label={<>{label}{badge}</>} side="bottom"><span className="mode-face"><Icon name={icon} size={16} /><b>{label}</b></span></Tooltip>
  return <Segmented className="mode-switch" label={t.mode} value={mode} onValueChange={onChange}
    options={[{ value: 'canvas', label: face('canvas', t.canvasMode, <Beta of="canvas" />) }, { value: 'work', label: face('work', t.workMode) }]} />
}

function Rows({ lang, place, go, assets, showAssets }) {
  const t = text[lang]
  const { preferences } = useGeneral()
  const layer = useRef(null)
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  const row = (kind, icon, props) => <Button variant="ghost" className="nav-row" data-menu-row="" {...props}>
    <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{t[kind]}</span></Button>
  return <>
    <Button id="new-canvas" className="task-new" variant="ghost" onClick={() => go({ kind: 'home' })}>
      <Icon name="addCircle" size={16} absoluteStrokeWidth={false} /><span>{t.create}</span>
      <kbd aria-hidden="true">{shortcutLabel(preferences.shortcuts.newChat || (nativeMenuShortcut('KeyN') && 'KeyN'))}</kbd>
    </Button>
    <nav className="nav-rows" aria-label={t.canvasMode}>
      <span ref={layer} className="vora-highlight" aria-hidden="true" />
      {row('assets', 'assets', { id: 'nav-assets', 'aria-expanded': Boolean(assets), 'aria-controls': 'canvas-assets', onClick: () => showAssets(assets ? null : 'side') })}
      {row('featured', 'featured', { id: 'nav-featured', 'aria-current': place?.kind === 'featured' ? 'page' : undefined, onClick: () => go({ kind: 'featured' }) })}
    </nav>
  </>
}

const remembered = key => localStorage.getItem('canvasOpen:' + key) !== null
function useOpen(key, initial = false) {
  const [open, setOpen] = useState(() => remembered(key) ? localStorage.getItem('canvasOpen:' + key) === '1' : initial)
  return [open, next => { localStorage.setItem('canvasOpen:' + key, next ? '1' : '0'); setOpen(next) }]
}

function ProjectRow({ project, canvases, actions, place }) {
  const { t, busy } = actions
  const [open, setOpen] = useOpen(project.id)
  useEffect(() => { if (open && !canvases) void projects.readCanvases(project.id) }, [open, canvases])
  const menu = actions.projectMenu(project)
  const plain = <span className="canvas-thumb"><Icon name="layers" size={14} /></span>
  return <div className="project-item">
    <div className="project-head">
      <ContextMenu items={menu}>
        <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={open} onClick={() => setOpen(!open)}>
          {project.cover.length ? <Picture key={project.cover[0].file} className="canvas-thumb" asset={project.cover[0]} size={256} fallback={plain} /> : plain}
          <span>{project.name}</span><Icon name="chevronDown" size={12} className="project-chevron" />
        </Button>
      </ContextMenu>
      <div className="project-head-actions">
        <Menu align="end" items={menu} trigger={<Button size="icon" variant="ghost" aria-label={t.projectMenu}><Icon name="more" size={14} /></Button>} />
        <Button size="icon" variant="ghost" aria-label={t.addCanvas} aria-disabled={Boolean(busy)}
          onClick={async () => { if (await actions.createCanvas(project)) setOpen(true) }}><Icon name="plus" size={14} /></Button>
      </div>
    </div>
    {open && <div className="project-chats">
      {canvases?.failed ? <Failed text={t.canvasesFailed} retry={() => projects.readCanvases(project.id)} t={t} />
        : canvases?.items ? canvases.items.map(canvas => <CanvasRow key={canvas.id} {...{ canvas, actions }} current={place?.canvasId === canvas.id} />)
        : <Waiting rows={Math.max(1, project.canvasIds.length)} />}
    </div>}
  </div>
}

function CanvasRow({ canvas, actions, current }) {
  const menu = actions.canvasMenu(canvas)
  return <div className="chat-item">
    <ContextMenu items={menu}><Button variant="ghost" className="nav-row" data-menu-row="" aria-current={current ? 'page' : undefined} onClick={() => actions.open(canvas.projectId, canvas.id)}>
      <Icon name="canvas" size={16} absoluteStrokeWidth={false} /><ClippedText text={canvas.name} /></Button></ContextMenu>
    <Menu align="end" items={menu} trigger={<Button size="icon" variant="ghost" aria-label={actions.t.canvasMenu}><Icon name="more" size={14} /></Button>} />
  </div>
}

const Failed = ({ text, retry, t }) => <p className="no-chats canvas-failed" role="alert">{text}<Button size="sm" onClick={retry}>{t.retry}</Button></p>
/**
 * What stands in for the projects, or for a page that needs the account, with the one thing to do about it.
 * Only 全部项目 and 新建画布 depend on the project list.
 */
const stopOf = (t, phase, page, keys) => ({
  guest: t.guest[page] && { say: t.guest[page], does: t.signIn, act: session.requestSignIn },
  // Signing out opens the sign-in stage again.
  expired: t.expired[page] && { say: t.expired[page], does: t.signAgain, act: session.signOut },
  locked: keys === 'ask' ? { say: page === 'all' ? t.askKeys.all : t.askKeys.page, page: t.askKeys.page, does: t.allow, act: () => askKeychain('canvas') } : t.locked[page] && { say: t.locked[page], page: page === 'all' ? t.locked.home : t.locked[page], does: t.reopen, act: () => window.vora.request('desktop/relaunch', {}) },
  failed: ['all', 'home'].includes(page) && { say: page === 'all' ? t.failed : t.failedPage, page: t.failedPage, does: t.retry, act: projects.retry },
})[phase]
const Waiting = ({ rows }) => Array.from({ length: rows }, (_, index) => <span key={index} className="canvas-waiting" aria-hidden="true" />)

/** Cloud projects in the sidebar, where the work mode has its local ones. */
function Projects({ lang, place, go }) {
  const state = useProjects(true)
  const [actions, dialog] = useActions(lang, go, place)
  const { t, busy } = actions
  const [open, setOpen] = useOpen('group', true)
  const { phase } = state
  const stop = actions.stop('all')
  return <section className="side-group canvas-projects">
    <Button className="side-group-toggle" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
      {t.projects}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
    <div className="side-group-actions">
      <Button size="icon" variant="ghost" aria-label={t.all} aria-pressed={place?.kind === 'all'} onClick={() => go({ kind: 'all' })}><Icon name="grid" size={14} /></Button>
      <Button id="add-canvas-project" size="icon" variant="ghost" aria-label={t.addProject} disabled={phase !== 'ready'} aria-disabled={Boolean(busy)}
        onClick={() => actions.createProject()}><Icon name="folderAdd" size={14} /></Button>
    </div>
    <div hidden={!open}>
      {phase === 'loading' ? <Waiting rows={4} />
        : stop ? <p className="no-chats canvas-failed" role={phase === 'failed' ? 'alert' : undefined}>{stop.say}<Button size="sm" onClick={stop.act}>{stop.does}</Button></p>
        : state.projects.length ? state.projects.map(project => <ProjectRow key={project.id} {...{ project, actions, place }} canvases={state.canvases[project.id]} />)
        : <p className="no-chats">{t.none}</p>}
    </div>
    {dialog}
  </section>
}

/** The canvas a page shows, as the project list knows it. */
const canvasAt = ({ canvases }, { projectId, canvasId }) => canvases[projectId]?.items?.find(item => item.id === canvasId) ?? null

/** The mode's page in the main area. */
function Page({ lang, place, labels, visible, ...shell }) {
  const kept = [useSyncExternalStore(draft.subscribe, draft.get), draft.set]
  const [avatars] = useState(() => createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  const state = useProjects(visible)
  const [actions, dialog] = useActions(lang, shell.go, place)
  const { t } = actions
  const account = accountOf(useSyncExternalStore(session.subscribe, session.getSnapshot))
  const stop = actions.stop(place.kind)
  const title = { all: t.all, featured: t.featured }[place.kind]
  // Opened once, 精选 keeps its filters and place in the list behind the other pages.
  const featured = place.kind === 'featured' && !stop
  const [opened, setOpened] = useState(false)
  useEffect(() => { if (featured) setOpened(true) }, [featured])
  function take(tile) {
    const next = remake(draft.get(), tile)
    localStorage.setItem('canvasDraft', next.text)
    draft.set(next)
    shell.go({ kind: 'home' })
  }
  useEffect(() => { if (place.kind === 'canvas' && account) void projects.readCanvases(place.projectId) }, [place, account])
  const header = <header className="content-band"><h1>{title}</h1></header>
  const page = place.kind === 'home' ? <AvatarCache.Provider value={avatars}><Home {...{ lang, state, actions, visible, kept }} {...shell} /></AvatarCache.Provider>
    : stop ? <>{header}<div className="share-stage canvas-blank"><p>{stop.page ?? stop.say}</p><Button onClick={stop.act}>{stop.does}</Button></div></>
    : place.kind === 'canvas' ? <Board key={place.canvasId} canvasId={place.canvasId} {...{ lang, visible, balance }} name={canvasAt(state, place)?.name} rename={name => projects.renameCanvas(place.projectId, place.canvasId, name)} back={() => shell.go({ kind: 'all' })} lost={() => void projects.retry()} />
    : place.kind === 'all' ? <AllProjects {...{ state, actions, labels }} />
    : !account && <>{header}<div className="share-stage" /></>
  return <>
    {(featured || opened) && account && <Featured key={account} {...{ lang, t }} hidden={!featured} visible={visible && featured} onTake={take} />}
    {page}
    {dialog}
  </>
}

const MODE = 'voraMode'
const starts = () => localStorage.getItem(MODE) === 'canvas'

/**
 * Which mode the shell is in and where each of them was left.
 * @param {object} props
 * @param {string} props.active Page the shell shows; the mode's own pages are `canvas`.
 * @param {{ chatId?: string, partner?: boolean }} props.chat Conversation that is open.
 * @param {(id: string, chatId?: string) => void} props.show Open a page of the shell, with this conversation.
 */
function useDesk({ active, chat, show }) {
  const [mode, setMode] = useState(starts() ? 'canvas' : 'work')
  const [place, setPlace] = useState({ kind: 'home' })
  const [opened, setOpened] = useState(starts)
  const [assets, showAssets] = useState(null)
  const work = useRef(null)
  const list = useSyncExternalStore(projects.subscribe, projects.getSnapshot)
  const at = place.kind === 'canvas' ? canvasAt(list, place) : null
  // A partner's page belongs to neither mode, so returning to one shows its own last page.
  useEffect(() => {
    if (mode === 'work' && active !== 'canvas' && chat.chatId && !(chat.partner && ['partners', 'workspace'].includes(active))) {
      work.current = { active, chatId: chat.chatId }
    }
  }, [mode, active, chat.chatId, chat.partner])
  // Taking the whole width is for sorting files; going anywhere shows that page again.
  useEffect(() => { showAssets(old => old && 'side') }, [active, place, chat.chatId])
  function enter(next) {
    localStorage.setItem(MODE, next)
    setMode(next)
    if (next === 'canvas') setOpened(true)
  }
  // Only for what the user goes to: an app that starts in this mode asks nothing by itself.
  const read = () => { if (accountOf(session.getSnapshot())) needKeychain('canvas') }
  return {
    mode, place, opened, enter, assets,
    showAssets(next) { showAssets(next); if (next) read() },
    /** The open canvas by name, once the list has it: `{ name, url, id }`. */
    canvas: at && { id: at.id, url: at.url, name: [list.projects.find(item => item.id === at.projectId)?.name, at.name].filter(Boolean).join(' / ') },
    go(next) {
      if (next.kind === 'canvas') localStorage.setItem('canvasLast:' + next.projectId, next.canvasId)
      setPlace(next)
      enter('canvas')
      show('canvas')
      read()
    },
    change(next) {
      enter(next)
      if (next === 'canvas') { show('canvas'); read() }
      else show(work.current?.active ?? 'partners', work.current?.chatId)
    },
  }
}

const NARROW = 820
/** Beside an open canvas nothing is chosen: a file goes onto it, by a press or by dragging. */
const onCanvas = { drags: true, has: () => false, toggle: carry.put }

/** The page and, in the 画布 mode, 资产 beside it. */
function Area({ lang, desk, active, workspaceOpen, ball, children }) {
  const { mode, place, assets, showAssets } = desk
  const [actions] = useActions(lang, desk.go, place)
  const account = accountOf(useSyncExternalStore(session.subscribe, session.getSnapshot))
  const references = useSyncExternalStore(draft.subscribe, draft.references)
  const area = useRef(null)
  // The workspace beside a conversation needs the width itself.
  const open = mode === 'canvas' && !workspaceOpen ? assets : null
  useProjects(Boolean(open))
  const started = useRef(false)
  useEffect(() => {
    // Lying over the page, the panel would hide the one just asked for.
    if (started.current && area.current.clientWidth < NARROW) showAssets(null)
    started.current = true
  }, [active, place])
  useEffect(() => () => draft.set({ ...draft.value, references: [] }), [account])
  useEffect(() => {
    if (!open) return
    function key(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || document.querySelector('[role=menu],[role=listbox],[role=dialog]')) return
      if (event.target.closest?.('.canvas-assets input')?.value) return
      // On an open canvas it lets go of what is selected.
      if (event.target.closest?.('.board-page')) return
      event.preventDefault()
      showAssets(null)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  const use = open === 'side' && active === 'canvas' && place.kind === 'home' ? {
    has: tile => references.some(item => item.key === tile.key),
    toggle: tile => draft.set({ ...draft.value, references: use.has(tile) ? references.filter(item => item.key !== tile.key) : [...references, tile] }),
  } : open && active === 'canvas' && place.kind === 'canvas' ? onCanvas : null
  return <div ref={area} className="canvas-area" data-assets={open ?? undefined} data-ball={ball ? '' : undefined} style={ball ? { '--ball': ball + 'px' } : undefined}>
    <Assets {...{ open, account, use }} t={actions.t} setOpen={showAssets} stop={actions.stop('assets')} />
    {children}
  </div>
}

/** What a message was handed over with, in its conversation: the canvas and the files taken along. */
function Place({ lang, canvas: { name, projectId, canvasId, references } }) {
  const t = text[lang] ?? text.zh
  const files = references.map((tile, index) => <Tooltip key={index} label={tile.name}><span className="canvas-reference"><Face tile={{ ...tile, type: !tile.asset ? 'text' : tile.asset.video ? 'video' : 'image' }} size={256} /></span></Tooltip>)
  return <div className="canvas-handed">{files}<Tooltip label={t.open}><Button size="sm" variant="ghost" className="canvas-place"
    onClick={() => window.dispatchEvent(new CustomEvent('vora:open-canvas', { detail: { projectId, canvasId } }))}><Icon name="canvas" size={14} /><span>{name}</span></Button></Tooltip></div>
}

export default { starts, useDesk, ModeSwitch, Rows, Projects, Page, Area, Place, readCanvas }
