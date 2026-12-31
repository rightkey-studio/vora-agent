import { readAppearance, useAppearance } from './appearance/index.jsx'
import { GeneralProvider, generalSettings } from './general/index.jsx'
/** Independent desktop shell. Product registrations own their page lifetime, never the global navigation. */
// Before shell.css, whose room for the window buttons on Windows wins over it.
import './lead.css'
import { WinAigc } from './win-aigc/index.jsx'
import { useInstallGuide } from './win-aigc/install-guide.mjs'
import { DeveloperTools } from './developer/index.jsx'
import { Login, modelSession, session } from './account/index.jsx'
import { AccountButton } from './account/AccountButton.jsx'
import { CallCard } from './call/CallCard.jsx'
import { CallDetails } from './call/CallDetails.jsx'
import { Keychain } from './keychain/index.jsx'
import { Setup, beginSetup } from './setup/index.jsx'
import { Tours } from './tour/index.jsx'
import { MoreShown, UpdateGuide } from './whats-new/index.jsx'
import { guide as updateGuide } from './whats-new/state.mjs'
import { VoiceKey } from './voice/KeyDialog.jsx'
import { playForCompanion } from './companion/sound.mjs'
import { Fetching } from './voice/Fetching.jsx'
import { VoiceModel } from './voice/ModelDialog.jsx'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { still } from '../../packages/ui/motion.mjs'
import { createRegistry, arrange } from '../../packages/plugin-sdk/index.mjs'
import { navigation } from '../../packages/client-api/navigation.mjs'
import { Button, ContextMenu, Dialog, Input, Menu, ScrollArea, Tooltip, UIProvider, WorkingLamp, useToast } from '../../packages/ui/index.jsx'
import { attachMenuHighlight } from '../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { PartnerAvatar, createAvatarCache } from '../../packages/partners/ui/avatars.js'
import { plain } from './groups/state.mjs'
import { Splitter } from './workspace/Splitter.jsx'
import { RailDivider } from './RailDivider.jsx'
import { rail } from './rail.mjs'
import { Workspace } from './workspace/Workspace.jsx'
import { RemotePage } from './remote/Intro.jsx'
import { Beside, Page as SchedulesPage } from './schedules/List.jsx'
import { schedules, useSchedules, writeWords } from './schedules/store.mjs'
import { clockOf, copy as scheduleCopy, daysTo, nextOf, whenText } from './schedules/words.mjs'
import { ChatSearch } from './conversation/ChatSearch.jsx'
import { copyMenu, copyRows, openLinked } from './conversation/references.jsx'
import { PreviewWindow, Previews, UNPLACED, WindowSides, dropPreview, useWindow } from './conversation/Preview.jsx'
import { Ball } from './orb/Ball.jsx'
import { SIDE, useFoot } from './orb/foot.mjs'
import { SIZES, partnerOf } from './orb/look.mjs'
import { useBallPartner } from './orb/partner.mjs'
import { Task } from './Task.jsx'
import { Content } from './Content.jsx'
import { Beta } from './beta.jsx'
import { NavigationEditor } from './NavigationEditor.jsx'
import { Settings } from './Settings.jsx'
import { ProjectDialog } from './projects/ProjectDialog.jsx'
import { CreateGroup } from './groups/GroupDialogs.jsx'
import { GroupRows, lastOf, useGroups } from './groups/GroupList.jsx'
import { GroupPage } from './groups/GroupPage.jsx'
import { CrewProvider, GroupFaceOf } from './groups/parts.jsx'
import { FaceStrip, Few } from './rail-rows.jsx'
import { turnPage } from './page-turn.mjs'
import { useRevealed } from './rail-reveal.mjs'
import { CrewFace, CrewPicker, crewMenu, teamMenu } from './partners/crew.jsx'
import { RequiredBanner, RequiredPage, UpdateCard, UpdateRow, WhatsNew, firstRun } from './updates/index.jsx'
import { openingLanguage } from './languages.mjs'
import { strings } from './locale.mjs'
import { timeAgo } from './time.mjs'
import canvas from './canvas/index.jsx'
import './shell.css'
import './window.css'

const registry = createRegistry()
registry.register({ id: 'partners', icon: 'message', Page: Task })
registry.register({ id: 'settings', icon: 'settings', Page: Settings })
registry.register({ id: 'remote', icon: 'phone', Page: RemotePage, companion: true })
registry.register({ id: 'schedules', placement: 'more', icon: 'schedule', Page: SchedulesPage, companion: true })
const content = { companion: true, id: 'dsh-content', placement: 'more', icon: 'link', Page: Content }
const winAigc = { companion: true, id: 'win-aigc', placement: 'more', icon: 'sparkles', Page: WinAigc }
const pageBadge = page => page.id === winAigc.id
  ? <span className="we-nav-tags"><i className="vora-badge">ComfyUI</i><i className="vora-badge">Tela</i></span>
  : <Beta of={page.id} />
const developer = { companion: true, id: 'developer-tools', placement: 'more', icon: 'code', Page: DeveloperTools }
const narrow = matchMedia(rail.narrow)
const request = window.vora.request
const setupStart = beginSetup(firstRun, session)
const storageKey = 'vora.shell.v1'
// How a group stands where otherwise the ID of a chat does.
const GROUP = 'group:'
// Room for 资产, a canvas and a conversation side by side.
const THREE = 1280
// Between the ball and the window that opens over it, and how long that waits for the partner's chat to be read.
const OVER_BALL = 14, READ_MS = 600
/** Waits for what the shell was asked to show; after `most` milliseconds it goes on without. */
async function until(there, most = 3000) {
  for (const end = Date.now() + most; !there() && Date.now() < end;) await new Promise(resolve => setTimeout(resolve, 40))
}
const focus = id => requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))

function readPreferences() {
  let data
  try { data = JSON.parse(localStorage.getItem(storageKey)) }
  catch { data = null }
  return {
    ...generalSettings(data),
    lang: openingLanguage(data, navigator.language),
    ...readAppearance(data),
    content: data?.content !== false,
    collapsed: data?.collapsed === true,
  }
}

class Recover extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    const { t, children } = this.props
    return this.state.failed ? <div role="alert" className="shell-recovery">
      <p>{t.failed}</p><Button onClick={() => this.setState({ failed: false })}>{t.retry}</Button>
    </div> : children
  }
}

function Tool({ id, label, icon, action }) {
  return <Tooltip label={label}><Button id={id} aria-label={label} variant="ghost" size="icon" onClick={action}>
    <Icon name={icon} size={16} absoluteStrokeWidth={false} />
  </Button></Tooltip>
}

// `strip` stands in for the rows while the group is folded. Both lie on one place: folding fades one into the other
// while the height goes straight from the one to the other, so what is below moves one way only.
function Group({ id, t, prefs, save, children, action, strip }) {
  const folded = Boolean(prefs?.collapsed[id])
  const views = useRef(null)
  const before = useRef(null)
  const moving = useRef(null)
  useLayoutEffect(() => {
    const was = before.current
    before.current = prefs ? folded : null
    if (was === null || was === folded || !views.current || still()) return
    const [rows, line] = views.current.children
    const [from, to] = folded ? [rows, line] : [line, rows]
    // Turned around halfway, it goes on from where it is.
    const start = moving.current?.playState === 'running' ? views.current.offsetHeight : from.offsetHeight
    moving.current?.cancel()
    moving.current = views.current.animate([{ height: start + 'px' }, { height: to.offsetHeight + 'px' }], { duration: 240, easing: 'cubic-bezier(.4, 0, .2, 1)' })
  }, [folded, prefs])
  return <section id={'rail-' + id} className="side-group">
    <Button className="side-group-toggle" variant="ghost" aria-expanded={!folded} disabled={!prefs}
      onClick={() => save({ ...prefs, collapsed: { ...prefs.collapsed, [id]: !folded } })}>
      {t[id]}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />
    </Button>
    {action}
    {strip ? <div ref={views} className="group-views">
      <div inert={folded ? '' : undefined}>{children}</div>
      <div inert={folded ? undefined : ''}>{strip}</div>
    </div> : <div hidden={folded}>{children}</div>}
  </section>
}

function PartnerLabel({ item, t }) {
  const { preview, updatedAt } = item
  const time = item.status === 'paused' ? t.paused : timeAgo(t, updatedAt)
  const text = preview ? plain(preview.text) || (preview.images ? t.image : '') : item.description
  return <span className="partner-label">
    <span><span>{item.name}</span>{item.running ? <WorkingLamp label={t.working} /> : <small>{time}</small>}</span>
    {text && <small>{preview?.role === 'user' && t.sent}{preview?.spoken && t.spoken}{text}</small>}
  </span>
}

// `openProject` is the project of the open chat, which `rows` does not know while that chat is still an empty draft; `renew` puts a new
// chat in its place. `talkTo` opens a partner's chat, `onPartners` is told who there is.
function Sidebar({ avatars, onPartners, talkTo, t, lang, search, setSearch, pages, prefs, save, active, errandOf, hidden, visit, target, groupId, openGroup, openProject, renew, manage, showSettings, showVoice, showLog, restart, update, setPortal, edit, setEdit, desk }) {
  const [rows, setRows] = useState({ partners: [], hidden: [], projects: [], dialogues: [] })
  const [failed, setFailed] = useState(false)
  const groups = useGroups()
  const due = nextOf(useSchedules().tasks)
  const [groupDialog, setGroupDialog] = useState(false)
  const [projectDialog, setProjectDialog] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [taskDialog, setTaskDialog] = useState(null)
  const [collapsedProjects, setCollapsedProjects] = useState({})
  const glide = useRef(null)
  const notify = useToast()
  const apps = pages.filter(page => !['partners','settings'].includes(page.id))
  const more = apps.filter(page => page.placement === 'more')
  useLayoutEffect(() => {
    const layer = glide.current
    if (layer) return attachMenuHighlight(layer.parentElement, layer)
  }, [pages, edit, desk.mode])
  useEffect(() => {
    let version = 0
    async function refresh() {
      const current = ++version
      try {
        const [{ partners, hidden }, { tasks }, { projects }] = await Promise.all([
          request('partners/list', {}), request('tasks/list', {}), request('projects/list', {}),
        ])
        if (current !== version) return
        setRows({ partners, hidden, projects, dialogues: tasks })
        onPartners(partners)
        setFailed(false)
      } catch { if (current === version) setFailed(true) }
    }
    void refresh()
    const unsubscribe = window.vora.subscribe(event => {
      if (event.type === 'host.status' && event.state === 'ready') void refresh()
      if (event.type === 'chat-changed' && !['delta','stream'].includes(event.kind) || event.type === 'voice.message') void refresh()
    })
    window.addEventListener('vora:roster-change', refresh)
    const openCreate = event => setProjectDialog({ mode: 'create', done: event.detail })
    window.addEventListener('vora:create-project', openCreate)
    return () => { version++; unsubscribe(); window.removeEventListener('vora:roster-change', refresh); window.removeEventListener('vora:create-project', openCreate) }
  }, [])
  function isProjectCollapsed(projectId) {
    if (Object.hasOwn(collapsedProjects, projectId)) return collapsedProjects[projectId]
    return localStorage.getItem('projectCollapsed:' + projectId) === '1'
  }
  function toggleProject(projectId) {
    const next = !isProjectCollapsed(projectId)
    localStorage.setItem('projectCollapsed:' + projectId, next ? '1' : '0')
    setCollapsedProjects(prev => ({ ...prev, [projectId]: next }))
  }
  async function openProjectDraft(projectId) {
    try { target((await request('tasks/draft', { projectId })).id) }
    catch { notify(t.generalError) }
  }
  async function updateProject(projectId, patch) {
    try {
      await request('projects/update', { projectId, ...patch })
      rosterChanged()
      if (patch.archived && openProject === projectId) renew()
    } catch { notify(t.generalError); rosterChanged() }
  }
  // Shown at once, so that ticking a second one starts from the first.
  function linkPartners(projectId, partners) {
    setRows(old => ({ ...old, projects: old.projects.map(item => item.id === projectId ? { ...item, partners: partners.map(id => everyone.find(partner => partner.id === id)).filter(Boolean) } : item) }))
    void updateProject(projectId, { partners })
  }
  async function confirmDeleteProject() {
    if (!deleteConfirm) return
    const item = deleteConfirm
    setDeleteConfirm(null)
    try {
      await request('projects/delete', { projectId: item.id })
      rosterChanged()
      if (openProject === item.id) renew()
    } catch { notify(t.generalError) }
  }
  async function changeTask(action, task, title) {
    try {
      await request('tasks/' + action, { sessionId: task.id, ...(action === 'rename' && { title }), ...(action === 'archive' && { archived: true }) })
      if (action === 'delete') for (const prefix of ['pending:', 'unsaved:', 'lastSend:']) localStorage.removeItem(prefix + task.id)
      setTaskDialog(null)
      if (action !== 'rename') dropPreview(task.id)
      rosterChanged()
      if (action !== 'rename' && localStorage.activeChat === task.id) renew()
    } catch { notify(t.generalError) }
  }
  async function assignTask(task, partnerId) {
    try {
      await request('tasks/assign', { sessionId: task.id, partnerId })
      rosterChanged()
    } catch { notify(t.generalError) }
  }
  const taskMenu = task => [
    { label: t.renameTask, onSelect: () => setTaskDialog({ action: 'rename', task, title: task.title ?? '' }) },
    ...(task.project ? [{ ...crewMenu({ lang, partners: rows.partners, current: task.partner, onChoose: partnerId => assignTask(task, partnerId),
      onCreate: () => manage({ chatId: task.id, createPartner: true, projectId: task.project.id }),
      linked: rows.projects.find(item => item.id === task.project.id)?.partners ?? [] }), disabled: task.running }] : []),
    copyMenu({ id: task.id, folder: task.project?.folders?.[0]?.path, t: t.references, notify }),
    { label: t.archiveTask, onSelect: () => changeTask('archive', task) },
    { separator: true },
    { label: t.deleteTask, danger: true, onSelect: () => setTaskDialog({ action: 'delete', task }) },
  ]
  const projectMenu = (item, count) => [
    { label: item.pinned ? t.unpinProject : t.pinProject, onSelect: () => updateProject(item.id, { pinned: !item.pinned }) },
    { label: t.copyProjectName, onSelect: () => navigator.clipboard.writeText(item.name).then(() => notify(t.copied), () => notify(t.generalError)) },
    teamMenu({ lang, linked: item.partners ?? [], partners: everyone.filter(partner => rows.partners.includes(partner) || item.partners?.some(row => row.id === partner.id)),
      onChange: ids => linkPartners(item.id, ids) }),
    { label: t.projectSettings, onSelect: () => setProjectDialog({ mode: 'edit', project: item }) },
    { label: t.archiveProject, onSelect: () => updateProject(item.id, { archived: true }) },
    { separator: true },
    { label: t.deleteProject, danger: true, onSelect: () => setDeleteConfirm({ ...item, taskCount: count }) },
  ]
  const everyone = useMemo(() => [...rows.partners, ...rows.hidden], [rows])
  const standaloneDialogues = rows.dialogues.filter(item => !item.project)
  function row(id, label, icon, selected, action, menu, { running, waiting, badge, note } = {}) {
    const mark = typeof icon === 'string' ? <Icon name={icon} size={16} absoluteStrokeWidth={false} /> : icon
    const button = <Button id={id} variant="ghost" className="nav-row" aria-label={waiting ? label + '，' + t.wantsYou : running ? label + '，' + t.working : label}
      aria-current={selected ? 'page' : undefined} data-menu-row="" onClick={action}>
      {mark}<span>{label}</span>{badge}{waiting ? <small className="row-wants">{t.wantsYou}</small> : running ? <WorkingLamp /> : note}
    </Button>
    if (!menu) return React.cloneElement(button, { key: id })
    return <div key={id} className="chat-item">
      <ContextMenu items={menu}>{button}</ContextMenu>
      <Menu align="end" items={menu} trigger={<Button size="icon" variant="ghost" aria-label={t.more}><Icon name="more" size={14} /></Button>} />
    </div>
  }
  const isOpen = task => active === 'partners' && localStorage.activeChat === task.id
  // A conversation done for a group has no row of its own: its partner's stands for it.
  const openPartner = active === 'partners' ? errandOf ?? localStorage.activeChat : null
  const view = useRef(null)
  useRevealed(view, desk.mode === 'canvas' ? null : active === 'partners' ? localStorage.activeChat : active === 'group' ? groupId : null, () => {
    // A folded list of groups or partners still shows the open one, as a face.
    if (active === 'group' || rows.partners.some(item => item.id === localStorage.activeChat)) return true
    const task = rows.dialogues.find(isOpen)
    if (!task || !prefs) return false
    const list = task.project ? 'projects' : 'dialogues'
    if (task.project && isProjectCollapsed(task.project.id)) toggleProject(task.project.id)
    if (prefs.collapsed[list]) void save({ ...prefs, collapsed: { ...prefs.collapsed, [list]: false } })
    return true
  })
  const isKept = task => task.running || Boolean(task.waiting) || isOpen(task)
  const taskRow = task => row('task-' + task.id, task.title || t.untitled, task.partner ? <CrewFace partner={task.partner} /> : 'message', isOpen(task), () => target(task.id), taskMenu(task), task)
  const few = tasks => <Few t={t} rows={tasks.map(task => ({ kept: isKept(task), draw: () => taskRow(task) }))} />
  const drawing = desk.mode === 'canvas'
  return <CrewProvider {...{ avatars }} partners={everyone}><aside className="side-rail" inert={hidden ? '' : undefined}>
    <canvas.ModeSwitch lang={lang} mode={desk.mode} onChange={desk.change} />
    <ScrollArea ref={view} className="rail-scroll">
      <div id="task-create" ref={setPortal} hidden={drawing} />
      {drawing ? <canvas.Rows lang={lang} place={desk.place} go={desk.go} assets={desk.assets} showAssets={desk.showAssets} /> : edit && prefs ? <NavigationEditor pages={apps} t={t} prefs={prefs} save={save} close={() => setEdit(false)} />
        : <nav className="nav-rows" aria-label={t.navigation}>
          <span ref={glide} className="vora-highlight" aria-hidden="true" />
          {apps.filter(page => page.placement === 'top').map(page =>
            row('nav-' + page.id, t[page.id], page.icon, active === page.id, () => visit(page.id), undefined, { badge: pageBadge(page), note: page.id === 'schedules' && due ? <Tooltip label={scheduleCopy[lang].upcoming(due.title)}><small className="nav-note">{daysTo(due.nextAt, Date.now()) === 0 ? clockOf(due.nextAt) : whenText(due.nextAt, lang)}</small></Tooltip> : undefined }))}
          <Menu side="right" align="start"
            trigger={<Button id="nav-more" variant="ghost" className="nav-row" data-menu-row="" aria-label={t.more}
              aria-current={more.some(item => item.id === active) ? 'page' : undefined}>
              <Icon name="more" size={16} absoluteStrokeWidth={false} /><span>{t.more}</span>
            </Button>}
            items={[...more.map(page => ({ id: 'nav-' + page.id, label: t[page.id], badge: pageBadge(page), icon: page.icon, onSelect: () => visit(page.id) })),
              ...(more.length ? [{ separator: true }] : []),
              { label: t.navigation, icon: 'settings', disabled: !prefs || !apps.length,
                onSelect: () => { setEdit(true) } }]} />
        </nav>}
      {failed && <span role="alert">{t.unable}</span>}
      {!drawing && <Group id="groups" {...{ t, prefs, save }} action={<Tool id="add-group" label={t.createGroup} icon="plus" action={() => setGroupDialog(true)} />}
        strip={groups.length > 0 && <FaceStrip current={active === 'group' ? groupId : null} open={openGroup} t={t} items={groups.map(group => ({ id: group.id, name: group.name, face: <GroupFaceOf group={group} />, running: group.working > 0, wants: group.asking }))} />}>
        <GroupRows {...{ groups, t }} menu={group => copyRows({ id: group.id, t: t.references, notify })} current={active === 'group' ? groupId : null} open={openGroup} />
        {!groups.length && <p className="no-chats">{t.noGroups}</p>}
      </Group>}
      <Group id="partners" {...{ t, prefs, save }} action={<Tool id="add-partner" label={t.createPartner} icon="plus" action={() => manage({ createPartner: true })} />}
        strip={rows.partners.length > 0 && <FaceStrip current={openPartner} open={talkTo} t={t} items={rows.partners.map(item => ({ id: item.id, name: item.name, face: <PartnerAvatar partner={item} />, running: item.running }))} />}>
        {rows.partners.map((item, index) =>
          <div key={item.id} className="partner-item">
          <ContextMenu items={[{ label: t.manage, onSelect: () => manage({ managePartner: item.id }) }, copyMenu({ id: item.id, t: t.references, notify })]}><Button aria-current={openPartner === item.id ? 'page' : undefined} id={index ? undefined : 'nav-partners'} variant="ghost" className="partner-row"
            onClick={() => talkTo(item.id)}>
            <PartnerAvatar partner={item} />
            <PartnerLabel item={item} t={t} />
          </Button></ContextMenu>
          <Tool label={t.manage} icon="settings" action={() => manage({ managePartner: item.id })} />
          </div>)}
        {!rows.partners.length && row('nav-partners', t.chat, 'message', active === 'partners', () => visit('partners'))}
      </Group>
      {drawing ? <canvas.Projects lang={lang} place={desk.place} go={desk.go} /> : <><Group id="projects" {...{ t, prefs, save }} action={<Tool id="add-project" label={t.addProject} icon="folderAdd" action={() => setProjectDialog({ mode: 'create' })} />}>
        {rows.projects.map(item => {
          const folded = isProjectCollapsed(item.id)
          const projectTasks = rows.dialogues.filter(task => task.project?.id === item.id)
          return <div key={item.id} className="project-item">
            <div className="project-head">
              <ContextMenu items={projectMenu(item, projectTasks.length)}>
              <Button id={'project-' + item.id} variant="ghost" className="nav-row" aria-expanded={!folded}
                data-menu-row="" onClick={() => toggleProject(item.id)}>
                <Icon name="folder" size={16} absoluteStrokeWidth={false} />
                <span>{item.name}</span>
                {item.pinned && <Tooltip label={t.pinned}><span className="project-pin" role="img" aria-label={t.pinned}><Icon name="pin" size={12} absoluteStrokeWidth={false} /></span></Tooltip>}
                {folded && (projectTasks.some(task => task.waiting) ? <small className="row-wants">{t.wantsYou}</small> : projectTasks.some(task => task.running) && <WorkingLamp label={t.working} />)}
                <Icon name="chevronDown" size={12} className="project-chevron" />
              </Button>
              </ContextMenu>
              <div className="project-head-actions">
                <Menu align="end" trigger={
                  <Button size="icon" variant="ghost" aria-label={t.projectMenu}><Icon name="more" size={14} /></Button>
                } items={projectMenu(item, projectTasks.length)} />
                <Tooltip label={t.newProjectChat}>
                  <Button size="icon" variant="ghost" aria-label={t.newProjectChat} onClick={() => openProjectDraft(item.id)}>
                    <Icon name="plus" size={14} />
                  </Button>
                </Tooltip>
              </div>
            </div>
            {!folded && projectTasks.length > 0 && <div className="project-chats">
              {few(projectTasks)}
            </div>}
          </div>
        })}
        {!rows.projects.length && <p className="no-chats">{t.noProjects}</p>}
      </Group>
      <Group id="dialogues" {...{ t, prefs, save }}>
        {few(standaloneDialogues)}
        {!standaloneDialogues.length && <p className="no-chats">{t.none}</p>}
      </Group></>}
    </ScrollArea>
    {search && <ChatSearch {...{ rows, t, failed }} groups={groups.map(row => ({ ...row, description: lastOf(row) }))} target={id => groups.some(item => item.id === id) ? openGroup(id) : target(id, rows.dialogues.some(item => item.id === id))} close={() => setSearch(false)} />}
    {groupDialog && <CreateGroup partners={rows.partners} groups={groups} avatars={avatars} t={t.group} close={() => setGroupDialog(false)} done={group => { setGroupDialog(false); openGroup(group.id) }} />}
    {projectDialog && <ProjectDialog mode={projectDialog.mode} project={projectDialog.project} lang={lang} notify={notify} avatars={avatars} nested={Boolean(projectDialog.done)}
      close={() => setProjectDialog(null)} onSaved={project => { rosterChanged(); projectDialog.done?.(project) }} />}
    {deleteConfirm && <Dialog open onOpenChange={open => { if (!open) setDeleteConfirm(null) }}
      title={t.deleteProject} description={t.deleteProjectWarning(deleteConfirm.name, deleteConfirm.taskCount)} closeLabel={t.cancel}
      footer={<>
        <Button onClick={() => setDeleteConfirm(null)}>{t.cancel}</Button>
        <Button variant="danger" onClick={confirmDeleteProject}>{t.deleteProject}</Button>
      </>} />}
    {taskDialog && <Dialog open dirty={taskDialog.action === 'rename' && taskDialog.title !== (taskDialog.task.title ?? '')} onOpenChange={open => { if (!open) setTaskDialog(null) }} closeLabel={t.cancel}
      title={taskDialog.action === 'rename' ? t.renameTask : t.deleteTask} description={taskDialog.action === 'delete' ? t.deleteTaskWarning : undefined}
      footer={<>
        <Button onClick={() => setTaskDialog(null)}>{t.cancel}</Button>
        <Button variant={taskDialog.action === 'delete' ? 'danger' : 'primary'} disabled={taskDialog.action === 'rename' && !taskDialog.title.trim()}
          onClick={() => changeTask(taskDialog.action, taskDialog.task, taskDialog.title?.trim())}>{taskDialog.action === 'rename' ? t.renameTask : t.deleteTask}</Button>
      </>}>
      {taskDialog.action === 'rename' && <Input autoFocus value={taskDialog.title} maxLength={80} aria-label={t.renameTask}
        onChange={event => setTaskDialog({ ...taskDialog, title: event.target.value })}
        onKeyDown={event => { if (event.key === 'Enter' && taskDialog.title.trim() && !event.nativeEvent.isComposing) void changeTask('rename', taskDialog.task, taskDialog.title.trim()) }} />}
    </Dialog>}
    <div className="rail-bottom">
      <UpdateRow lang={lang} />
      <Fetching lang={lang} open={showVoice} />
      <AccountButton {...{ showSettings, showLog, restart, update }} vora={rows.partners.find(row => row.kind === 'default')} />
    </div>
  </aside></CrewProvider>
}

function rosterChanged() { window.dispatchEvent(new Event('vora:roster-change')) }

function Shell() {
  const [context, setContext] = useState({})
  const [edits, setEdits] = useState(new Map())
  const [search, setSearch] = useState(false)
  const [workspacePage, setWorkspacePage] = useState(null)
  const [full, setFull] = useState(false)
  const [workspaceMounted, setWorkspaceMounted] = useState(false)
  const [preferences, setPreferences] = useState(readPreferences)
  useAppearance(preferences)
  const [portal, setPortal] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [navError, setNavError] = useState(false)
  const [edit, setEdit] = useState(false)
  const [settings, setSettings] = useState(false)
  // How often the user asked for the first-run pages again.
  const [setupRound, setSetupRound] = useState(0)
  const [settingsTab, setSettingsTab] = useState('general')
  const [active, setActive] = useState(canvas.starts() ? 'canvas' : 'partners')
  const [target, setTarget] = useState(null)
  const [panel, setPanel] = useState(false)
  const [back, setBack] = useState(false)
  const [small, setSmall] = useState(narrow.matches)
  const entries = useSyncExternalStore(registry.subscribe, registry.getSnapshot)
  const pages = React.useMemo(() => arrange(entries, prefs), [entries, prefs])
  const t = strings[preferences.lang]
  const notify = useToast()
  // The step of the guide after an update that points into the sidebar, folded or not.
  const [pointing, setPointing] = useState(null)
  const collapsed = !edit && !pointing && (preferences.collapsed || small)
  const [mounted, setMounted] = useState([])
  const [canSplit, setCanSplit] = useState(innerWidth >= 1120)
  // Where the conversation stands when another page leads: the small window over it, or a tab of the workspace where there is
  // room for one. The last choice stays.
  const [spot, setSpot] = useState(() => localStorage.chatSpot === 'side' ? 'side' : 'window')
  // A group takes the conversation's place on its page; the conversation stays as it is behind it.
  const [groupId, setGroupId] = useState(() => localStorage.activeGroup || null)
  const desk = canvas.useDesk({ active, chat: groupId ? { chatId: GROUP + groupId } : context, show(id, chatId) {
    // A page that leads has no conversation of its own to come back with.
    if (!isLeading(id)) {
      if (chatId?.startsWith(GROUP)) enterGroup(chatId.slice(GROUP.length))
      else if (chatId) {
        enterGroup(null)
        if (chatId !== localStorage.activeChat) setTarget({ chatId })
      }
    }
    visit(id)
  } })
  // Every page that is not a conversation leads, with a partner's chat over or beside it.
  const isLeading = id => id === 'canvas' || pages.some(page => page.companion && page.id === id)
  const leads = isLeading(active)
  const canvasId = active === 'canvas' && desk.place.kind === 'canvas' ? desk.place.canvasId : null
  const studio = active === winAigc.id
  const compact = leads && panel
  // 资产 on the whole page takes the place a tab would stand at.
  const covered = active === 'canvas' && desk.assets === 'full'
  const canStandBeside = canSplit && !covered
  const windowed = compact && (spot === 'window' || !canStandBeside)
  const beside = compact && !windowed
  // Whether the conversation is the tab in front there; a file it opened may be.
  const [chatInFront, setChatInFront] = useState(true)
  const holder = useRef(null)
  const ballSize = SIZES[preferences.orb.size], ballLayer = useRef(null)
  const foot = useFoot(ballLayer, ballSize, leads && !beside)
  const windowPlace = useWindow(holder, { on: windowed, close: () => closePanel(), above: foot + ballSize + OVER_BALL, kept: 'chatWindow' })
  // The window goes back into the ball before the conversation is put away.
  const [leaving, setLeaving] = useState(false)
  // The conversation the window opens for once it is read.
  const opening = useRef(null)
  // The conversation being read to stand beside what leads the page, which stays as it is.
  const quiet = useRef(null)
  // The conversation asked for beside what leads the page, and the one a canvas is opened with.
  const brought = useRef(null), summoned = useRef(null)
  const [avatars] = useState(() => createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  const [crew, setCrew] = useState([])
  const [groupContext, setGroupContext] = useState({})
  // The group whose work was opened, and the conversation it is done in, for the way back.
  const [cameFrom, setCameFrom] = useState(null)
  // The part of a page someone was sent to; a new object each time, so the same one opens again.
  const [part, setPart] = useState(null)
  // The conversation in the small window over the page: `{ chatId, name }`.
  const [floating, setFloating] = useState(null)
  const [groupSettings, askGroupSettings] = React.useReducer(count => count + 1, 0)
  // What the stage shows now, for the callbacks below.
  const stage = useRef({})
  const enterGroup = useCallback((id, way) => {
    if (id) localStorage.activeGroup = id
    else delete localStorage.activeGroup
    const change = () => setGroupId(localStorage.activeGroup || null)
    if (stage.current.seen && Boolean(stage.current.groupId) !== Boolean(id)) turnPage(change, way)
    else change()
  }, [])
  // Whether the open conversation is work of this group, entered from it.
  const isWork = id => stage.current.cameFrom?.id === id && stage.current.cameFrom.chatId === localStorage.activeChat
  const openTask = useCallback(() => { setPanel(false); setActive('partners'); setBack(false) }, [])
  const openConversation = useCallback(() => {
    if (quiet.current) {
      quiet.current = null
      return enterGroup(null)
    }
    enterGroup(null, isWork(stage.current.groupId) ? 'in' : undefined)
    openTask()
  }, [])
  // Before the group is read its context is still that of the last one.
  const place = !groupId ? context : groupContext.groupId === groupId ? groupContext : { groupId }
  const workspaceOpen = active === 'workspace'
  useEffect(() => {
    const resize = () => setCanSplit(innerWidth >= 1120)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const split = workspaceOpen && !full && canSplit
  const taskVisible = active === 'partners' || compact && (!beside || chatInFront) || split
  Object.assign(stage.current, { active, leads, groupId, mode: desk.mode, chatId: context.chatId, seen: taskVisible })
  /** @param {string} [view] The part of the page to open at, where it has several. */
  function visit(id, view) {
    if (view) setPart({ view })
    if (['connectors', 'providers'].includes(id)) {
      setSettingsTab(id)
      setSettings(true)
      return
    }
    if (id === 'workspace') {
      setWorkspaceMounted(true)
      setFull(false)
    }
    if (pages.some(page => page.companion && page.id === id)) setMounted(ids => ids.includes(id) ? ids : [...ids, id])
    setActive(id); setPanel(open => open && isLeading(id)); setBack(false); setEdit(false)
  }
  // A partner's dialogs open over the canvas page; whatever they lead to opens the chat itself.
  function manage(next) { quiet.current = null; setTarget(next); if (active !== 'canvas') openTask() }
  // On the page a conversation needs no window of its own.
  function targetChat(chatId, work, messageId) {
    quiet.current = null
    setFloating(old => old?.chatId === chatId ? null : old)
    if (work) desk.enter('work')
    setTarget({ chatId, messageId })
    // Another one comes forward by itself once it is read (`onOpen` of the conversation).
    if (chatId === context.chatId) openConversation()
  }
  // Behind a group the conversation is replaced without coming forward.
  function renew() { if (groupId) setTarget({ renew: true }); else document.getElementById('new')?.click() }
  function openGroup(id) {
    quiet.current = null
    desk.enter('work')
    enterGroup(id, isWork(id) ? 'out' : undefined)
    openTask()
  }
  // A link to a conversation, from words, from a message that brought one, or from outside the app.
  const follow = useRef(null)
  follow.current = async id => {
    try {
      const { conversation } = await window.vora.request('conversations/get', { chatId: id })
      const { kind, errand, title, partner } = conversation
      kind === 'group' ? openGroup(id) : errand && taskVisible && id !== inSight ? watchErrand(id, { name: title, partner }) : targetChat(id, true)
    } catch (error) { notify(error.code === 'not-found' ? t.references.gone : t.unavailable) }
  }
  useEffect(() => {
    const open = event => void follow.current(event.detail)
    window.addEventListener('vora:open-conversation', open)
    return () => window.removeEventListener('vora:open-conversation', open)
  }, [])
  // Answers whether it was kept: written once the page has drawn it, below.
  const preferencesKept = useRef(true)
  function update(patch) {
    setPreferences(prev => ({ ...prev, ...patch }))
    if (patch.content === false) openTask()
    return new Promise(resolve => setTimeout(() => resolve(preferencesKept.current)))
  }
  const composer = groupId ? 'group-draft' : 'draft'
  function expand() { setActive('partners'); setBack(active); setPanel(false); focus(composer) }
  // Beside the chat it was opened from: out of the panel next to another page, the whole conversation comes along.
  const showPage = page => {
    // What leads goes on leading: what the conversation opens is a tab next to it.
    if (windowed && canSplit) {
      if (covered) desk.showAssets(null)
      setSpot('side')
    }
    else if (!workspaceOpen && !beside) visit('workspace')
    setWorkspacePage({ action: 'show', page })
  }
  /** The settings something is changed in, from the place that shows it. The page behind them stays. */
  function openPlace({ to, tab, id, page }) {
    if (to === 'settings') {
      setSettingsTab(tab)
      setSettings(true)
    } else if (to === 'partner') setTarget({ managePartner: id, page })
    else {
      openGroup(id)
      // Its page opens them for a request that comes once it stands.
      setTimeout(askGroupSettings)
    }
  }
  // What shows a setting elsewhere reads it again.
  useEffect(() => settings ? () => window.dispatchEvent(new Event('vora:settings-close')) : undefined, [settings])
  function enterChat(chatId) {
    if (groupId) setCameFrom(stage.current.cameFrom = { id: groupId, chatId })
    targetChat(chatId, true)
  }
  function placeChat(where) {
    localStorage.chatSpot = where
    setSpot(where)
  }
  /** Shows a partner's chat beside what leads the page. */
  function bring(chatId) {
    brought.current = chatId
    if (chatId === context.chatId) enterGroup(null)
    else {
      quiet.current = chatId
      setTarget({ chatId })
    }
    if (chatId === inSight) setWorkspacePage({ action: 'chat' })
  }
  /** Opens a partner's chat over or beside what leads the page. The window waits for the chat, so that it never comes out with another one. */
  function openChat(chatId) {
    if (!chatId) return
    setLeaving(false)
    bring(chatId)
    if (panel || chatId === inSight) return setPanel(true)
    opening.current = chatId
    setTimeout(showOpened, READ_MS, chatId)
  }
  function showOpened(chatId) {
    if (!chatId || opening.current !== chatId) return
    opening.current = null
    if (!stage.current.leads) return
    setWorkspacePage({ action: 'chat' })
    setPanel(true)
  }
  /** What the ball does. */
  function pressBall() { panel && !leaving ? closePanel() : openChat(ballPartner?.id) }
  /** Vora's chat, the default partner's. */
  async function voraChat() {
    const { partners } = await request('partners/list', {}).catch(() => ({ partners: [] }))
    return (partners.find(row => row.kind === 'default') ?? partners[0])?.id ?? context.chatId
  }
  /** Opens a canvas with this conversation beside it. */
  function workOn({ projectId, id }, chatId) {
    const own = chatId ?? canvasPartner(id)
    if (canvasId === id) return openChat(own)
    summoned.current = own
    desk.go({ kind: 'canvas', projectId, canvasId: id })
  }
  const guide = useInstallGuide({ visible: studio && !settings, open: showStudioChat, notify, models: modelSession })
  function showStudioChat(id) { if (stage.current.active === winAigc.id) openChat(id) }
  /** From the figure on the desktop: her chat takes the page, whatever was there. */
  async function enterVora() {
    const chatId = await voraChat()
    setSettings(false)
    enterGroup(null)
    targetChat(chatId, true)
  }
  /** What a tour points at is in sight: the sidebar with its partners, and what the mode begins with. */
  function prepareTour(mode) {
    if (preferences.collapsed) update({ collapsed: false })
    if (prefs?.collapsed.partners) void save({ ...prefs, collapsed: { ...prefs.collapsed, partners: false } })
    if (mode === 'canvas') desk.go({ kind: 'home' })
    else void enterVora()
  }
  // The guide after an update: where the user was before it brought something forward.
  const { shown: guiding } = useSyncExternalStore(updateGuide.subscribe, updateGuide.getSnapshot)
  const toolsAt = pages.find(page => page.id === developer.id)?.placement ?? 'hidden'
  const wasAt = useRef(null)
  /** Opens what a step of that guide lights. For 上下文 it answers whether the `panel` shows one or only the `button` that opens it is there. */
  async function prepareGuide(id) {
    const was = wasAt.current ??= { mode: desk.mode, active }
    setPointing(id === 'canvas' ? id : null)
    if (id === 'canvas') return until(() => document.querySelector('.mode-switch')?.getBoundingClientRect().left > 0)
    if (id !== 'context' && id !== 'tools') return
    // A conversation is on the page, the one that was there or Vora's.
    if (desk.mode === 'canvas' || !['partners', 'workspace'].includes(active)) {
      const chatId = await voraChat()
      enterGroup(null)
      targetChat(chatId, true)
      await until(() => stage.current.mode === 'work' && stage.current.active === 'partners' && stage.current.chatId === chatId)
    }
    if (id === 'tools') {
      if (stage.current.active === 'workspace' && was.active !== 'workspace') openTask()
      setEdit(false)
      setPointing(id)
      await until(() => document.getElementById(toolsAt === 'more' ? 'nav-more' : 'nav-developer-tools')?.getBoundingClientRect().width)
      return document.getElementById('nav-developer-tools')?.scrollIntoView({ block: 'nearest' })
    }
    const { chatId, groupId } = stage.current
    const lanes = await (groupId ? request('groups/context/lanes', { groupId }).then(({ members }) => members.flatMap(member => member.lanes)) : request('partners/context/lanes', { chatId }).then(value => value.lanes)).catch(() => [])
    if (stage.current.active !== 'workspace' && !lanes.some(lane => lane.messages.length)) return 'button'
    // The last step may have been asked for meanwhile.
    if (!updateGuide.getSnapshot().shown) return
    showPage({ type: 'context' })
    await until(() => document.querySelector('.workspace-panel .ci-view'), 1500)
    return 'panel'
  }
  /** Puts back what the guide moved. */
  function leaveGuide(how) {
    const was = wasAt.current
    wasAt.current = null
    setPointing(null)
    if (was.mode === 'canvas') { if (desk.mode !== 'canvas') desk.change('canvas') }
    else if (was.active !== active) was.active === 'partners' ? openTask() : visit(was.active)
    if (how === 'log') showLog()
    else if (was.mode === 'work' && was.active === 'partners') focus(composer)
  }
  /** Leaves the user at the end of these words in the composer of a conversation; without one, of Vora's. */
  async function compose(chatId, words) {
    if (!chatId) {
      const { partners } = await request('partners/list', {})
      chatId = (partners.find(row => row.kind === 'default') ?? partners[0])?.id
      if (!chatId) return notify(scheduleCopy[preferences.lang].noPartner)
    }
    await writeWords(chatId, words)
    const beside = taskVisible && !groupId && chatId === context.chatId
    if (!beside) targetChat(chatId, true)
    // The menu it was asked from gives the focus back first, and another conversation is read first.
    const end = Date.now() + 3000, place = () => {
      const input = document.getElementById('draft')
      if (localStorage.activeChat !== chatId || input?.value.endsWith(words) !== true) return Date.now() < end && setTimeout(place, 60)
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
    }
    setTimeout(place, 240)
  }
  const openSchedule = useRef(null)
  openSchedule.current = taskId => {
    schedules.set({ open: taskId })
    showPage({ type: 'schedules' })
  }
  useEffect(() => {
    const open = event => openSchedule.current(event.detail)
    window.addEventListener('vora:open-schedule', open)
    return () => window.removeEventListener('vora:open-schedule', open)
  }, [])
  const scheduleProps = { lang: preferences.lang, notify, compose, openChat: (chatId, messageId) => targetChat(chatId, true, messageId) }
  function openBeside(chatId, { name, partner }) { showPage({ type: 'chat', key: chatId, name, partner }) }
  /** What a partner does for a group is looked at without leaving the page: beside it where there is room, over it where there is none. */
  function watchErrand(chatId, page) { canDock ? openBeside(chatId, page) : setFloating({ chatId, name: page.name }) }
  function closeFloating() {
    setFloating(null)
    if (taskVisible) focus(composer)
  }
  const inSight = place.groupId ?? place.chatId
  // One that was open before has its own tabs already; its chat comes forward among them.
  useLayoutEffect(() => { if (beside && inSight && brought.current === inSight) setWorkspacePage({ action: 'chat' }) }, [inSight])
  useEffect(() => { if (beside) setWorkspaceMounted(true) }, [beside])
  useLayoutEffect(() => showOpened(inSight), [inSight])
  // A canvas that was opened for a conversation has it over it from the start.
  useEffect(() => {
    const chatId = summoned.current
    summoned.current = null
    if (canvasId && chatId) openChat(chatId)
  }, [canvasId])
  // Put away in another way, the window has nothing to go back for.
  useEffect(() => { if (!windowed) setLeaving(false) }, [windowed])
  useEffect(() => {
    const open = ({ detail }) => workOn({ projectId: detail.projectId, id: detail.canvasId }, context.partner && !groupId ? context.chatId : null)
    window.addEventListener('vora:open-canvas', open)
    return () => window.removeEventListener('vora:open-canvas', open)
  })
  // 资产, the page and the chat do not all fit in most windows: the one opened last stays.
  const assetsOpen = Boolean(desk.assets), had = useRef({ assetsOpen, beside })
  useEffect(() => {
    const before = had.current
    had.current = { assetsOpen, beside }
    if (active !== 'canvas' || !assetsOpen || !beside || document.querySelector('.canvas-area').clientWidth >= THREE) return
    if (before.beside && !before.assetsOpen) setPanel(false)
    else desk.showAssets(null)
  }, [active, assetsOpen, beside])
  const canDock = canSplit && taskVisible && (!compact || beside)
  const onPage = taskVisible && !groupId ? context.chatId : null
  useEffect(() => { if (onPage) setFloating(old => old?.chatId === onPage ? null : old) }, [onPage])
  function putAway() { setPanel(false); setLeaving(false) }
  function closePanel() {
    if (windowed && !still()) setLeaving(true)
    else putAway()
    if (preferences.orb.on) focus('orb')
  }
  function command(action) {
    if (desk.mode === 'canvas') {
      if (action === 'newChat') return desk.go({ kind: 'home' })
      // These act on a chat or a local project, and the canvas pages have neither.
      if (leads && action === 'toggleRight') return pressBall()
      const usable = ['collapse', 'settings', 'search', ...compact ? ['focus', 'closePage', 'refreshPage', 'rename'] : [], ...beside ? ['files', 'browser', 'terminal'] : []]
      if (action === 'addWorkspace' || active === 'canvas' && !usable.includes(action)) return false
    }
    switch (action) {
      case 'collapse': return update({ collapsed: !collapsed })
      case 'newChat': return document.getElementById('new')?.click()
      case 'settings': return showSettings()
      case 'focus':
        if (!taskVisible) openTask()
        return focus(composer)
      case 'addWorkspace': return window.dispatchEvent(new Event('vora:create-project'))
      case 'search': return setSearch(true)
      case 'rename': return groupId ? askGroupSettings() : manage({ rename: true })
      case 'openLocal': {
        const workspaceId = place.project?.id
        if (!workspaceId) return notify(t.chooseProject)
        return void request('project-files/reveal', { workspaceId, path: '' }).catch(() => notify(t.generalError))
      }
      case 'toggleRight':
        if (workspaceOpen) return openTask()
        if (leads) return pressBall()
        return visit('workspace')
      case 'split':
      case 'fullscreen':
        if (!canSplit) return notify(t.needsSpace)
        if (!workspaceOpen) visit('workspace')
        return setFull(action === 'fullscreen' && (!workspaceOpen || !full))
      case 'files':
      case 'browser':
      case 'terminal':
        if (!workspaceOpen && !beside) visit('workspace')
        return setWorkspacePage({ action })
      case 'closePage':
        if (workspaceOpen || beside) return setWorkspacePage({ action })
        if (panel) return closePanel()
        if (back) return visit(back)
        return false
      case 'refreshPage': {
        const reload = document.getElementById('preview-reload')
        if ((workspaceOpen || beside) && reload && !reload.disabled && reload.getClientRects().length) return reload.click()
        if (workspaceOpen || beside && !chatInFront) return setWorkspacePage({ action })
        if (taskVisible) return window.dispatchEvent(new Event('vora:task-reload'))
        return notify(t.panelRequired)
      }
      default: return false
    }
  }
  function showSettings() {
    document.getElementById('settings')?.focus({ preventScroll: true })
    setSettings(true)
  }
  function showBallSettings() {
    setSettingsTab('appearance')
    showSettings()
    void until(() => document.querySelector('.orb-settings')).then(() => document.querySelector('.orb-settings')?.scrollIntoView({ block: 'start' }))
  }
  function showLog() {
    setSettingsTab('changes')
    showSettings()
  }
  function showVoice() {
    setSettingsTab('voice')
    showSettings()
  }
  async function load() {
    try {
      const value = await request('navigation/get', {})
      if (!navigation(value)) throw Error('invalid-navigation')
      setPrefs(value)
      setNavError(false)
    } catch { setNavError(true) }
  }
  async function save(next) {
    try {
      const result = await request('navigation/set', next)
      if (!navigation(result)) throw Error('invalid-navigation')
      setPrefs(result)
      return true
    } catch { notify(t.saveFailed); return false }
  }
  useLayoutEffect(() => {
    const node = document.documentElement
    node.lang = preferences.lang === 'zh' ? 'zh-CN' : 'en'
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences))
      preferencesKept.current = true
    } catch { preferencesKept.current = false; notify(t.saveFailed) }
  }, [preferences])
  const [enabled, setEnabled] = useState([])
  async function refreshPlugins() {
    try {
      const { plugins } = await request('plugins/list', {})
      setEnabled(plugins.filter(row => row.enabled && row.fiberPhase === 'active').map(row => row.moduleName))
    } catch (error) { if (error.code !== 'cancelled') notify(t.unavailable) /* Called off: the app is quitting. */ }
  }
  useEffect(() => { void refreshPlugins() }, [])
  useEffect(() => {
    const products = [content, winAigc, developer]
    const dispose = products.map(page => registry.register(page))
    return () => dispose.forEach(remove => remove())
  }, [])
  useEffect(() => { void load() }, [])
  useEffect(() => {
    const resize = () => setSmall(narrow.matches)
    narrow.addEventListener('change', resize)
    return () => narrow.removeEventListener('change', resize)
  }, [])
  useEffect(playForCompanion, [])
  useEffect(() => {
    let disconnected = false
    return window.vora.subscribe(event => {
      if (event.type === 'desktop.command' && event.command === 'settings') showSettings()
      if (event.type === 'desktop.command' && event.command === 'companion') { setSettingsTab('companion'); showSettings() }
      if (event.type === 'desktop.command' && event.command === 'vora') void enterVora()
      if (event.type === 'desktop.error') notify(t.generalError)
      if (event.type === 'desktop.link' && event.conversation) openLinked(event.conversation)
      if (event.type === 'host.error') notify(t.unavailable)
      if (event.type === 'host.status' && event.state === 'disconnected') { disconnected = true; notify(t.offline) }
      if (event.type === 'host.status' && event.state === 'ready' && disconnected) {
        disconnected = false
        void refreshPlugins()
        notify(t.restored)
        void load()
      }
    })
  }, [t, notify])
  useEffect(() => {
    function key(event) {
      if (event.defaultPrevented || event.isComposing || settings ||
          document.querySelector('[role=menu],[role=listbox],[role=dialog]')) return
      if (event.key !== 'Escape' || event.target.closest?.('.project-terminal')) return
      if (edit) { setEdit(false); focus('nav-more') }
      else if (workspaceOpen) { openTask(); requestAnimationFrame(() => focus('open-workspace')) }
      // Only from within: what leads has its own use of it, as a canvas that lets go of what is selected.
      else if (panel) { if (!event.target.closest?.('#conversation, .workspace-panel') && (canvasId || event.target !== document.body)) return; closePanel() }
      else if (back) { visit(back); focus('orb') }
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [settings, collapsed, panel, edit, back, workspaceOpen, canvasId])
  // Whose chat the ball opens: the one it is set to, else who was last talked to on this canvas, or anywhere.
  const canvasPartner = id => partnerOf(preferences.orb, crew, [localStorage.getItem('canvasChat:' + id), localStorage.recentPartner])?.id
  const talkingTo = compact && context.partner && !groupId ? context.chatId : null
  useEffect(() => { if (taskVisible && context.partner && !groupId) localStorage.recentPartner = context.chatId }, [taskVisible, context.partner, context.chatId, groupId])
  useEffect(() => { if (canvasId && talkingTo) localStorage.setItem('canvasChat:' + canvasId, talkingTo) }, [canvasId, talkingTo])
  const ballPartner = partnerOf(preferences.orb, crew, [talkingTo, canvasId && localStorage.getItem('canvasChat:' + canvasId), onPage, localStorage.recentPartner])
  const doing = useBallPartner(ballPartner?.id, Boolean(ballPartner) && onPage === ballPartner.id && !leaving, preferences.lang)
  const ballShown = leads && !beside && Boolean(ballPartner)
  return <GeneralProvider {...{ preferences, notify, update }} onCommand={command} onPage={showPage} onSettings={openPlace}>
    <div className={'app-shell' + (collapsed ? ' is-collapsed' : '')}>
    <Login lang={preferences.lang} collapsed={collapsed} />
    <div className="rail-top"><Tool id="collapse" icon="panelLeft" label={collapsed ? t.expand : t.collapse} action={() => update({ collapsed: !collapsed })} /></div>
    <Sidebar {...{ avatars, t, search, setSearch, pages, prefs, save, visit, manage, showSettings, showVoice, showLog, restart: () => setSetupRound(round => round + 1), update, setPortal, edit, setEdit, groupId, openGroup }} active={active !== 'partners' && !(workspaceOpen && split) ? active : groupId ? 'group' : 'partners'}
      desk={{ ...desk, place: active === 'canvas' ? desk.place : null }}
      lang={preferences.lang} onPartners={setCrew} target={targetChat} talkTo={id => leads ? openChat(id) : targetChat(id)} openProject={context.projectId} errandOf={context.chatId === localStorage.activeChat ? context.errandOf : null} renew={renew} hidden={collapsed} />
    {!collapsed && <RailDivider lang={preferences.lang} />}
    <canvas.Area {...{ desk, active, workspaceOpen }} ball={ballShown && preferences.orb.on ? ballSize : null} lang={preferences.lang}><main className="app-stage" data-split={split || beside} data-lead={beside || undefined} data-full={(workspaceOpen && !split) || undefined} data-banded={active === 'schedules' || active === developer.id || active === 'remote' || workspaceOpen || studio || active === 'canvas' || undefined}>
      {desk.opened && <section className="content-page canvas-page" hidden={active !== 'canvas'}>
        <Recover t={t}><canvas.Page lang={preferences.lang} place={desk.place} labels={t} visible={active === 'canvas'} go={desk.go} showAssets={desk.showAssets} work={workOn} manage={manage} settingsOpen={settings}
          openProviders={() => { setSettingsTab('providers'); setSettings(true) }} /></Recover>
      </section>}
      {pages.filter(page => page.companion && mounted.includes(page.id)).map(product =>
        <section key={product.id} className={product.id === winAigc.id ? 'content-page board-frame wn-page' : 'content-page'} hidden={active !== product.id}>
          <Recover t={t}><product.Page lang={preferences.lang} visible={active === product.id} notify={notify} onOpenChat={targetChat} {...product.id === developer.id ? { part } : product.id === winAigc.id ? { guide: compact ? null : guide, canvas: () => desk.change('canvas') } : product.id === 'schedules' ? scheduleProps : product.id === 'remote' && { openSettings: () => { setSettingsTab('remote'); setSettings(true) } }} /></Recover>
        </section>)}
      <div ref={holder} id="conversation" className={windowed ? 'task-holder preview-window' : 'task-holder'} data-leaving={windowed && leaving || undefined} onAnimationEnd={event => { if (leaving && event.target === holder.current) putAway() }}
        style={windowed ? windowPlace ? { ...windowPlace, '--from-x': `calc(100% + ${windowPlace.right - SIDE - ballSize / 2}px)`, '--from-y': `calc(100% + ${windowPlace.bottom - foot - ballSize / 2}px)` } : UNPLACED : undefined} hidden={!taskVisible} data-compact={compact} data-spot={beside ? 'tab' : windowed ? 'window' : undefined}>
        {portal && <Recover t={t}><Task canvas={canvas} onCanvas={compact && canvasId ? desk.canvas : null} onContext={setContext}
          lead={compact && context.partner ? <CrewPicker id="chat-partner" side="bottom" none={false} lang={preferences.lang} partners={crew} linked={crew} current={crew.find(row => row.id === context.chatId) ?? context.face} onChoose={openChat} /> : undefined}
          edits={edits} lang={preferences.lang} settingsOpen={settings}
          openProviders={() => { setSettingsTab('providers'); setSettings(true) }} visible={taskVisible && !groupId} compact={compact}
          workspaceOpen={workspaceOpen}
          onVisit={groupId ? undefined : visit} roomy={canSplit}
          notify={notify} onOpen={openConversation} onOpenGroup={openGroup} onWatch={watchErrand} group={cameFrom} target={target} /></Recover>}
        {groupId && <Recover t={t}><GroupPage {...{ groupId, compact, workspaceOpen, notify }} lang={preferences.lang} visible={taskVisible} onVisit={visit} onContext={setGroupContext} roomy={canDock} onOpenChat={enterChat} onOpenBeside={openBeside} onOpenWindow={(chatId, name) => setFloating({ chatId, name })}
          onGone={() => enterGroup(null)} settingsRequest={groupSettings} /></Recover>}
        {compact && <div className="panel-tools">
          {windowed && canStandBeside && <Tool id="panel-dock" label={t.group.openBeside} icon="panelRight" action={() => placeChat('side')} />}
          <Tool id="panel-expand" label={t.group.enterChat} icon="expand" action={expand} />
          {beside ? <Tool id="panel-float" label={t.group.openWindow} icon="pip" action={() => placeChat('window')} /> : <Tool id="panel-close" label={t.putAway} icon="minus" action={closePanel} />}
        </div>}
        {windowed && <WindowSides />}
        {back && <Button id="content-back" className="back-link" size="sm" onClick={() => visit(back)}>
          <Icon name="chevronLeft" size={14} />{preferences.lang === 'zh' ? '返回' : 'Back to '}{t[back]}</Button>}
      </div>
      {(split || beside) && <Splitter key={beside ? 'page' : 'chat'} lang={preferences.lang} lead={beside} />}
      {(workspaceMounted || beside) && <div className="workspace-panel" hidden={!workspaceOpen && !beside}>
        <Recover t={t}><Workspace lang={preferences.lang} context={place} visible={workspaceOpen || beside} chatInFront={beside ? setChatInFront : null} notify={notify}
          pageRequest={workspacePage} setEdits={setEdits} consume={setWorkspacePage} collapse={beside ? closePanel : openTask}
          schedules={visible => <Beside {...scheduleProps} visible={visible} chat={groupId ? null : { id: context.chatId, name: context.face?.name, partner: Boolean(context.face) }} />} /></Recover>
        <div className="panel-tools">
          {canSplit && !beside && <Tool id="workspace-expand" label={split ? t.fullPanel : t.split} icon={split ? 'maximizePanel' : 'restorePanel'} action={() => setFull(!full)} />}
          <Tool id="workspace-close" label={t.closePanel} icon="panelRight" action={beside ? closePanel : openTask} />
        </div>
      </div>}
      {navError && <div role="alert" className="nav-failure">{t.unable}<Button onClick={load}>{t.retry}</Button></div>}
      <RequiredBanner lang={preferences.lang} notify={notify} />
    </main>
      <div ref={ballLayer} className="orb-layer">{ballShown && <CrewProvider partners={crew} avatars={avatars}><Ball {...{ preferences, doing }} partner={ballPartner} open={windowed && !leaving} bottom={foot} press={pressBall} show={on => update({ orb: { ...preferences.orb, on } })} settings={showBallSettings} /></CrewProvider>}</div>
    </canvas.Area>
    {floating && <PreviewWindow chatId={floating.chatId} label={floating.name} close={closeFloating} />}
    <Previews draw={({ chatId, place, visible, close }) => <Recover t={t}><Task canvas={canvas} lang={preferences.lang} settingsOpen={settings} compact
      openProviders={() => { setSettingsTab('providers'); setSettings(true) }} visible={visible} notify={notify} onVisit={visit} onOpenGroup={openGroup} onWatch={watchErrand}
      onOpen={destination => typeof destination === 'string' ? enterChat(destination) : close()}
      preview={{ chatId, place, close, enter: enterChat, dock: canDock ? page => openBeside(chatId, page) : null, float: () => setFloating({ chatId }) }} /></Recover>} />
    <Tours mode={desk.mode} lang={preferences.lang} preferences={preferences} covered={settings || guiding} prepare={prepareTour} done={mode => { if (mode === 'work') focus('draft') }} />
    <UpdateGuide mode={desk.mode} lang={preferences.lang} preferences={preferences} covered={settings} tools={toolsAt} prepare={prepareGuide} done={leaveGuide} />
    {pointing === 'tools' && toolsAt === 'more' && <MoreShown look={developer.id} items={pages.filter(page => page.placement === 'more').map(page => ({ id: page.id, icon: page.icon, label: t[page.id], badge: pageBadge(page) }))} />}
    <Setup key={setupRound} start={setupRound ? 'open' : setupStart} again={setupRound > 0} lang={preferences.lang} desk={desk} preferences={preferences} collapsed={collapsed} onLang={lang => update({ lang })} />
    <CrewProvider partners={crew} avatars={avatars}><Settings {...{ t, preferences, update, notify, refreshPlugins }} partners={crew} partner={ballPartner} open={settings} setOpen={setSettings}
      tab={settingsTab} setTab={setSettingsTab} /></CrewProvider>
    <RequiredPage lang={preferences.lang} notify={notify} />
    <CallCard lang={preferences.lang} />
    <CallDetails lang={preferences.lang} />
    <Keychain lang={preferences.lang} held={guiding} />
    <VoiceKey lang={preferences.lang} />
    <VoiceModel lang={preferences.lang} railed={!collapsed} />
    <UpdateCard lang={preferences.lang} notify={notify} />
    <WhatsNew lang={preferences.lang} />
    </div>
  </GeneralProvider>
}

// Resolve saved colors in the render-blocking entry before the first frame.
const root = createRoot(document.getElementById('root'))
flushSync(() => root.render(<UIProvider><Recover t={strings.zh}><Shell /></Recover></UIProvider>))
