import { readAppearance, useAppearance } from './appearance/index.jsx'
import { GeneralProvider, generalSettings } from './general/index.jsx'
/** Independent desktop shell. Product registrations own their page lifetime, never the global navigation. */
import { Workbench } from './workbench/index.jsx'
import { WinAigc } from './win-aigc/index.jsx'
import { SkillMap } from './skill-map/index.jsx'
import { AccountButton, Login } from './account/index.jsx'
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { createRegistry, arrange } from '../../packages/plugin-sdk/index.mjs'
import { navigation } from '../../packages/client-api/navigation.mjs'
import { Button, Menu, ScrollArea, Tooltip, UIProvider, useToast } from '../../packages/ui/index.jsx'
import { attachMenuHighlight } from '../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { AvatarCache, PartnerAvatar, createAvatarCache } from '../../packages/dsh-assistant/dsh/ui/avatars.js'
import { plainText } from '../../packages/dsh-assistant/dsh/ui/timeline.js'
import { Workspace } from './workspace/Workspace.jsx'
import { Automation } from './automation/index.jsx'
import { Mcp } from './tools/Mcp.jsx'
import { ChatSearch } from './conversation/ChatSearch.jsx'
import { Task } from './Task.jsx'
import { Content } from './Content.jsx'
import { Settings, NavigationEditor } from './Settings.jsx'
import { RequiredBanner, RequiredPage, UpdateCard, WhatsNew } from './updates/index.jsx'
import { strings } from './locale.mjs'
import './shell.css'

const registry = createRegistry()
registry.register({ id: 'partners', icon: 'message', Page: Task })
registry.register({ id: 'settings', icon: 'settings', Page: Settings })
registry.register({ id: 'plugins', icon: 'puzzle', Page: Settings })
registry.register({ id: 'schedules', icon: 'schedule', Page: Automation })
registry.register({ id: 'workspace', placement: 'more', icon: 'folder', Page: Workspace })
registry.register({ id: 'progress', placement: 'more', icon: 'check', Page: Automation })
registry.register({ id: 'jobs', placement: 'more', icon: 'tool', Page: Automation })
registry.register({ id: 'mcp', placement: 'more', icon: 'link', Page: Mcp })
const workbench = { id: 'dsh-workbench', placement: 'more', icon: 'folder', Page: Workbench, companion: true }
const content = { companion: true, id: 'dsh-content', placement: 'more', icon: 'link', Page: Content }
const winAigc = { companion: true, id: 'win-aigc', placement: 'more', icon: 'sparkles', Page: WinAigc }
const skillMap = { companion: true, id: 'dsh-skill-map', placement: 'more', icon: 'maps', Page: SkillMap }
const narrow = matchMedia('(max-width: 880px)')
const request = window.vora.request
const storageKey = 'vora.shell.v1'
const focus = id => requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))

function readPreferences() {
  let data
  try { data = JSON.parse(localStorage.getItem(storageKey)) }
  catch { data = null }
  return {
    ...generalSettings(data),
    lang: data?.lang === 'en' ? 'en' : 'zh',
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

function Group({ id, t, prefs, save, children, action }) {
  const folded = prefs?.collapsed[id]
  return <section className="side-group">
    <Button className="side-group-toggle" variant="ghost" aria-expanded={!folded} disabled={!prefs}
      onClick={() => save({ ...prefs, collapsed: { ...prefs.collapsed, [id]: !folded } })}>
      {t[id]}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />
    </Button>
    {action}
    <div hidden={folded}>{children}</div>
  </section>
}

function PartnerLabel({ item, t }) {
  const { preview, updatedAt } = item
  const minutes = Math.floor((Date.now() - updatedAt) / 60000)
  const date = new Date(updatedAt)
  const time = item.status === 'paused' ? t.paused
    : !Number.isFinite(updatedAt) || updatedAt <= 0 ? ''
    : minutes < 1 ? t.justNow
    : minutes < 60 ? minutes + t.ago[0]
    : minutes < 1440 ? Math.floor(minutes / 60) + t.ago[1]
    : minutes < 10080 ? Math.floor(minutes / 1440) + t.ago[2]
    : (date.getMonth() + 1) + '/' + date.getDate()
  const text = preview ? plainText(preview.text) || (preview.images ? t.image : '') : item.description
  return <span className="partner-label">
    <span><span>{item.name}</span><small>{time}</small></span>
    {text && <small>{preview?.role === 'user' && t.sent}{text}</small>}
  </span>
}

function Sidebar({ t, lang, search, setSearch, addFolder, pages, prefs, save, active, collapsed, visit, target, manage, showSettings, toggle, setPortal, edit, setEdit }) {
  const [avatars] = useState(() => createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  const [rows, setRows] = useState({ partners: [], projects: [], dialogues: [] })
  const [failed, setFailed] = useState(false)
  const glide = useRef(null)
  const notify = useToast()
  const apps = pages.filter(page => !['partners','settings'].includes(page.id))
  const more = apps.filter(page => page.placement === 'more')
  useLayoutEffect(() => {
    const layer = glide.current
    if (layer) return attachMenuHighlight(layer.parentElement, layer)
  }, [pages, edit])
  useEffect(() => {
    let version = 0
    async function refresh() {
      const current = ++version
      try {
        const [{ partners }, { tasks }, { workspaces }] = await Promise.all([
          request('partners/list', {}), request('tasks/list', {}), request('workspaces/list', {}),
        ])
        if (current !== version) return
        setRows({ partners, projects: workspaces, dialogues: tasks })
        setFailed(false)
      } catch { if (current === version) setFailed(true) }
    }
    void refresh()
    const unsubscribe = window.vora.subscribe(event => {
      if (event.type === 'host.status' && event.state === 'ready') void refresh()
      if (event.type === 'chat-changed' && !['delta','stream'].includes(event.kind)) void refresh()
    })
    window.addEventListener('vora:roster-change', refresh)
    return () => { version++; unsubscribe(); window.removeEventListener('vora:roster-change', refresh) }
  }, [])
  async function project(item) {
    try { target((await request('tasks/draft', { workingDir: item.path })).id) }
    catch { notify(t.generalError) }
  }
  function row(id, label, icon, selected, action) {
    const button = <Button id={id} variant="ghost" className="nav-row" aria-label={label}
      aria-current={selected ? 'page' : undefined} data-menu-row="" onClick={action}>
      <Icon name={icon} size={16} absoluteStrokeWidth={false} /><span>{label}</span>
    </Button>
    return collapsed ? <Tooltip key={id} label={label} side="right">{button}</Tooltip> : React.cloneElement(button, { key: id })
  }
  return <aside className="side-rail">
    <div className="rail-top"><Tool id="collapse" icon="panelLeft" label={collapsed ? t.expand : t.collapse} action={toggle} /></div>
    <ScrollArea className="rail-scroll">
      <div id="task-create" ref={setPortal} />
      {edit && prefs && !collapsed ? <NavigationEditor pages={apps} t={t} prefs={prefs} save={save} close={() => setEdit(false)} />
        : <nav className="nav-rows" aria-label={t.navigation}>
          <span ref={glide} className="vora-highlight" aria-hidden="true" />
          {apps.filter(page => page.placement === 'top').map(page =>
            row('nav-' + page.id, t[page.id], page.icon, active === page.id, () => visit(page.id)))}
          <Menu side="right" align="start" tooltip={collapsed ? t.more : undefined}
            trigger={<Button id="nav-more" variant="ghost" className="nav-row" data-menu-row="" aria-label={t.more}
              aria-current={more.some(item => item.id === active) ? 'page' : undefined}>
              <Icon name="more" size={16} absoluteStrokeWidth={false} /><span>{t.more}</span>
            </Button>}
            items={[...more.map(page => ({ id: 'nav-' + page.id, label: t[page.id], icon: page.icon, onSelect: () => visit(page.id) })),
              ...(more.length ? [{ separator: true }] : []),
              { label: t.navigation, icon: 'settings', disabled: !prefs || !apps.length,
                onSelect: () => { setEdit(true) } }]} />
        </nav>}
      {failed && <span role="alert">{t.unable}</span>}
      {collapsed ? row('nav-partners', t.partners, 'message', active === 'partners', () => visit('partners')) :
        <>
          <Group id="partners" {...{ t, prefs, save }} action={<Tool id="add-partner" label={t.createPartner} icon="plus" action={() => manage({ createPartner: true })} />}>
            {rows.partners.map((item, index) =>
              <div key={item.id} className="partner-item">
              <Button aria-current={active === 'partners' && localStorage.activeChat === item.id ? 'page' : undefined} id={index ? undefined : 'nav-partners'} variant="ghost" className="partner-row"
                onClick={() => target(item.id)}>
                <AvatarCache.Provider value={avatars}><PartnerAvatar partner={item} /></AvatarCache.Provider>
                <PartnerLabel item={item} t={t} />
              </Button>
              <Tool label={t.manage} icon="settings" action={() => manage({ managePartner: item.id })} />
              </div>)}
            {!rows.partners.length && row('nav-partners', t.chat, 'message', active === 'partners', () => visit('partners'))}
          </Group>
          <Group id="projects" {...{ t, prefs, save }} action={<Tool id="add-project" label={t.addProject} icon="folderAdd" action={addFolder} />}>
            {rows.projects.map(item => row('project-' + item.id, item.title || item.path, 'folder', false, () => project(item)))}
          </Group>
          <Group id="dialogues" {...{ t, prefs, save }} action={<Tool id="add-chat" label={t.newChat} icon="plus" action={() => document.getElementById('new')?.click()} />}>
            {rows.dialogues.map(item => row('task-' + item.id, item.title || t.untitled, 'message',
              active === 'partners' && localStorage.activeChat === item.id, () => target(item.id)))}
            {!rows.dialogues.length && <p className="no-chats">{t.none}</p>}
          </Group>
        </>}
    </ScrollArea>
    {search && <ChatSearch {...{ rows, t, failed, target }} close={() => setSearch(false)} />}
    <div className="rail-bottom">
      <UpdateCard lang={lang} collapsed={collapsed} notify={notify} />
      <AccountButton {...{ collapsed, showSettings }} />
    </div>
  </aside>
}

function rosterChanged() { window.dispatchEvent(new Event('vora:roster-change')) }

function Shell() {
  const [projectId, setProjectId] = useState()
  const [search, setSearch] = useState(false)
  const [workspacePage, setWorkspacePage] = useState(null)
  const chatProject = useRef()
  const workspaceProject = useRef()
  const [full, setFull] = useState(false)
  const [workspaceMounted, setWorkspaceMounted] = useState(false)
  const [chatId, setChatId] = useState(localStorage.activeChat)
  useEffect(() => {
    const updateChat = () => setChatId(localStorage.activeChat)
    window.addEventListener('vora:roster-change', updateChat)
    return () => window.removeEventListener('vora:roster-change', updateChat)
  }, [])
  const [preferences, setPreferences] = useState(readPreferences)
  useAppearance(preferences)
  const [portal, setPortal] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [navError, setNavError] = useState(false)
  const [edit, setEdit] = useState(false)
  const [settings, setSettings] = useState(false)
  const [settingsTab, setSettingsTab] = useState('general')
  const [active, setActive] = useState('partners')
  const [target, setTarget] = useState(null)
  const [panel, setPanel] = useState(false)
  const [back, setBack] = useState(false)
  const [small, setSmall] = useState(narrow.matches)
  const entries = useSyncExternalStore(registry.subscribe, registry.getSnapshot)
  const pages = React.useMemo(() => arrange(entries, prefs), [entries, prefs])
  const t = strings[preferences.lang]
  const notify = useToast()
  const collapsed = !edit && (preferences.collapsed || small)
  const [mounted, setMounted] = useState([])
  const inContent = pages.some(page => page.companion && page.id === active)
  const compact = Boolean(inContent && panel)
  const openTask = useCallback(() => { setPanel(false); setActive('partners'); setBack(false) }, [])
  const workspaceOpen = active === 'workspace'
  const [canSplit, setCanSplit] = useState(innerWidth >= 1120)
  useEffect(() => {
    const resize = () => setCanSplit(innerWidth >= 1120)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const split = workspaceOpen && !full && canSplit
  const taskVisible = active === 'partners' || compact || split
  const other = pages.find(item => item.id === active && ['jobs','progress','schedules','mcp'].includes(item.id))
  function visit(id, workspaceId) {
    if (id === 'plugins') {
      setSettingsTab('plugins')
      setSettings(true)
      return
    }
    if (id === 'workspace') {
      setWorkspaceMounted(true)
      setProjectId(workspaceId)
      setFull(false)
    }
    if (pages.some(page => page.companion && page.id === id)) setMounted(ids => ids.includes(id) ? ids : [...ids, id])
    setActive(id); setPanel(false); setBack(false); setEdit(false)
  }
  function manage(next) { setTarget(next); openTask() }
  function prepare(text) {
    openTask()
    requestAnimationFrame(() => {
      const draft = document.getElementById('draft')
      if (!draft || draft.disabled) return notify(t.generalError)
      draft.focus()
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(draft, draft.value + text)
      draft.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  function targetChat(chatId) { setTarget({ chatId }); openTask() }
  function update(patch) {
    setPreferences(prev => ({ ...prev, ...patch }))
    if (patch.content === false) openTask()
  }
  function expand() { setActive('partners'); setBack(active); setPanel(false); focus('draft') }
  function closePanel() { setPanel(false); focus('panel-toggle') }
  async function addFolder() {
    try {
      const item = await request('desktop/addProject', {})
      if (item?.id) { rosterChanged(); visit('workspace', item.id) }
    } catch { notify(t.generalError) }
  }
  function command(action) {
    switch (action) {
      case 'collapse': return update({ collapsed: !collapsed })
      case 'newChat': return document.getElementById('new')?.click()
      case 'settings': return showSettings()
      case 'focus':
        if (!taskVisible) openTask()
        return focus('draft')
      case 'addWorkspace': return void addFolder()
      case 'search': return setSearch(true)
      case 'rename': return manage({ rename: true })
      case 'openLocal': {
        const workspaceId = workspaceOpen ? workspaceProject.current : chatProject.current
        if (!workspaceId) return notify(t.chooseProject)
        return void request('project-files/reveal', { workspaceId, path: '' }).catch(() => notify(t.generalError))
      }
      case 'toggleRight':
        if (workspaceOpen) return openTask()
        if (inContent) return panel ? closePanel() : small ? expand() : setPanel(true)
        return visit('workspace', chatProject.current)
      case 'split':
      case 'fullscreen':
        if (!canSplit) return notify(t.needsSpace)
        if (!workspaceOpen) visit('workspace', chatProject.current)
        return setFull(action === 'fullscreen' && (!workspaceOpen || !full))
      case 'files':
      case 'browser':
      case 'terminal':
        if (!workspaceOpen) visit('workspace', chatProject.current)
        return setWorkspacePage({ action })
      case 'closePage':
        if (workspaceOpen) return openTask()
        if (panel) return closePanel()
        if (back) return visit(back)
        return false
      case 'refreshPage': {
        const reload = document.getElementById('preview-reload')
        if (workspaceOpen && reload && !reload.disabled && reload.getClientRects().length) return reload.click()
        if (workspaceOpen) return setWorkspacePage({ action })
        if (taskVisible) return document.getElementById('refresh')?.click()
        return notify(t.panelRequired)
      }
      default: return false
    }
  }
  function showSettings() {
    document.getElementById('settings')?.focus({ preventScroll: true })
    setSettings(true)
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
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)) }
    catch { notify(t.saveFailed) }
  }, [preferences])
  const [enabled, setEnabled] = useState([])
  async function refreshPlugins() {
    try {
      const { plugins } = await request('plugins/list', {})
      setEnabled(plugins.filter(row => row.enabled && row.fiberPhase === 'active').map(row => row.moduleName))
    } catch { notify(t.unavailable) }
  }
  useEffect(() => { void refreshPlugins() }, [])
  useEffect(() => {
    const products = [workbench, ...(preferences.content ? [content] : []), winAigc, skillMap]
    const dispose = products.map(page => registry.register(page))
    return () => dispose.forEach(remove => remove())
  }, [preferences.content])
  useEffect(() => { void load() }, [])
  useEffect(() => {
    const resize = () => {
      setSmall(narrow.matches)
      if (narrow.matches && panel) expand()
    }
    narrow.addEventListener('change', resize)
    return () => narrow.removeEventListener('change', resize)
  }, [panel])
  useEffect(() => {
    let disconnected = false
    return window.vora.subscribe(event => {
      if (event.type === 'desktop.command' && event.command === 'settings') showSettings()
      if (event.type === 'desktop.error') notify(t.generalError)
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
      if (event.key !== 'Escape') return
      if (edit) { setEdit(false); focus('nav-more') }
      else if (workspaceOpen) { openTask(); focus('open-workspace') }
      else if (panel) closePanel()
      else if (back) { visit(back); focus('panel-toggle') }
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [settings, collapsed, panel, edit, back, workspaceOpen])
  return <GeneralProvider {...{ preferences, notify, update }} onCommand={command}>
    <div className={'app-shell' + (collapsed ? ' is-collapsed' : '')}>
    <Login />
    <Sidebar {...{ t, search, setSearch, addFolder, pages, prefs, save, active, collapsed, visit, manage, showSettings, setPortal, edit, setEdit }}
      lang={preferences.lang} target={targetChat} toggle={() => update({ collapsed: !collapsed })} />
    <main className="app-stage" data-panel={compact} data-split={split}>
      {other && <Recover key={active} t={t}><other.Page lang={preferences.lang} section={active === 'schedules' ? 'automation' : active} chatId={chatId}
        prepare={prepare} onOpenChat={targetChat} /></Recover>}
      {pages.filter(page => page.companion && mounted.includes(page.id)).map(product =>
        <section key={product.id} className="content-page" hidden={active !== product.id}>
          <Recover t={t}><product.Page lang={preferences.lang} visible={active === product.id} notify={notify} onOpenChat={targetChat} /></Recover>
          {active === product.id && !compact && <Button id="panel-toggle" className="chat-pill" onClick={() => small ? expand() : setPanel(true)}>
            <Icon name="message" size={16} />{t.chat}
          </Button>}
        </section>)}
      <div className="task-holder" hidden={!taskVisible} data-compact={compact}>
        {portal && <Recover t={t}><Task projectRef={chatProject} lang={preferences.lang} settingsOpen={settings}
          openProviders={() => { setSettingsTab('providers'); setSettings(true) }} visible={taskVisible} compact={compact}
          workspaceOpen={workspaceOpen}
          onWorkspace={workspace => workspaceOpen ? openTask() : visit('workspace', workspace?.id)}
          notify={notify} onOpen={openTask} target={target} collapsed={collapsed} /></Recover>}
        {compact && <div className="panel-tools">
          <Tool id="panel-expand" label={t.full} icon="expand" action={expand} />
          <Tool id="panel-close" label={t.close} icon="close" action={closePanel} />
        </div>}
        {back && <Button id="content-back" className="back-link" size="sm" onClick={() => visit(back)}>
          <Icon name="chevronLeft" size={14} />{preferences.lang === 'zh' ? '返回' : 'Back to '}{t[back]}</Button>}
      </div>
      {workspaceMounted && <div className="workspace-panel" hidden={!workspaceOpen}>
        <Recover t={t}><Workspace lang={preferences.lang} visible={workspaceOpen} notify={notify}
          initialWorkspaceId={projectId} projectRef={workspaceProject} pageRequest={workspacePage} onOpenTask={targetChat} onProjectsChange={rosterChanged} /></Recover>
        <div className="panel-tools">
          {canSplit && <Tool id="workspace-expand" label={split ? t.fullPanel : t.split} icon={split ? 'expand' : 'shrink'} action={() => setFull(!full)} />}
          <Tool id="workspace-close" label={t.closePanel} icon="close" action={openTask} />
        </div>
      </div>}
      {navError && <div role="alert" className="nav-failure">{t.unable}<Button onClick={load}>{t.retry}</Button></div>}
      <RequiredBanner lang={preferences.lang} notify={notify} />
    </main>
    <Settings {...{ t, preferences, update, notify, refreshPlugins }} open={settings} setOpen={setSettings}
      tab={settingsTab} setTab={setSettingsTab} />
    <RequiredPage lang={preferences.lang} notify={notify} />
    <WhatsNew lang={preferences.lang} />
    </div>
  </GeneralProvider>
}

createRoot(document.getElementById('root')).render(<UIProvider><Recover t={strings.zh}><Shell /></Recover></UIProvider>)
