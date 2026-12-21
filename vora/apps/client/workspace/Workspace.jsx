/** Independent project panel. The shell keeps this component mounted across page switches. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dialog, Menu, Select, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { HugeiconsIcon } from '@hugeicons/react'
import { Folder01Icon, Globe02Icon, TerminalIcon, Wrench01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '../../../packages/icons/index.jsx'
import { Browser } from './Browser.jsx'
import { Files } from './Files.jsx'
import { Jobs } from './Jobs.jsx'
import { Terminal } from './Terminal.jsx'
import { labels, message } from './labels.mjs'
import './workspace.css'

const request = window.vora.request
const baseModes = ['files', 'terminal', 'browser']
const glyphs = { files: Folder01Icon, terminal: TerminalIcon, browser: Globe02Icon, jobs: Wrench01Icon }
function Glyph({ name, size = 16 }) {
  return <HugeiconsIcon icon={glyphs[name]} size={size} aria-hidden="true" data-glyph={name} />
}

/**
 * @param {object} props Locale, visibility, optional sidebar target and callbacks to open a project task and reload the sidebar.
 * @returns {React.ReactElement} Scoped project controls, files, terminal and web preview.
 */
export function Workspace({ projectRef, pageRequest, lang, chatId, visible = true, notify, onOpenTask, onProjectsChange, initialWorkspaceId }) {
  const toast = useToast()
  notify ??= toast
  const t = labels[lang] ?? labels.zh
  const [list, setList] = useState([])
  const [selected, setSelected] = useState(initialWorkspaceId)
  const [mode, setMode] = useState(() => baseModes.includes(localStorage.workspaceMode) ? localStorage.workspaceMode : 'files')
  useEffect(() => { localStorage.workspaceMode = mode }, [mode])
  const [revision, setRevision] = useState(0)
  const [branches, setBranches] = useState(null)
  const [jobsState, setJobsState] = useState({ supported: false, data: null })
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const version = useRef(0)
  const jobsVersion = useRef(0)
  const target = useRef(initialWorkspaceId)
  const project = list.find(item => item.id === selected)
  useEffect(() => {
    if (projectRef) projectRef.current = project?.id
  }, [projectRef, project])
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  const refreshJobs = useCallback(async () => {
    const token = ++jobsVersion.current
    if (!chatId) {
      setJobsState({ supported: false, data: null })
      return
    }
    try {
      const data = await request('automation/progress', { chatId })
      if (token === jobsVersion.current) setJobsState({ supported: true, data })
    } catch {
      if (token === jobsVersion.current) setJobsState({ supported: false, data: null })
    }
  }, [chatId])

  useEffect(() => {
    if (!visible) return
    void refreshJobs()
    return () => { jobsVersion.current++ }
  }, [visible, refreshJobs])

  useEffect(() => {
    if (mode === 'jobs' && !jobsState.supported) setMode('files')
  }, [mode, jobsState.supported])

  const reload = useCallback(async preferred => {
    const token = ++version.current
    try {
      const { workspaces } = await request('workspaces/list')
      if (token !== version.current) return
      setList(workspaces)
      setSelected(id => workspaces.some(item => item.id === (preferred ?? id)) ? (preferred ?? id) : workspaces[0]?.id)
      setFailed(false)
    } catch { if (token === version.current) setFailed(true) }
    finally { if (token === version.current) setLoading(false) }
  }, [])

  useEffect(() => {
    if (!visible) return
    void reload()
    const stop = window.vora.subscribe(event => {
      if (event.type === 'host.status' && event.state === 'ready') void reload()
    })
    return () => { stop(); version.current++ }
  }, [visible, reload])

  useEffect(() => {
    if (!visible || !selected) return
    let live = true
    setBranches(null)
    request('workspace/branches', { workspaceId: selected }).then(result => {
      if (live) setBranches(result)
    }, error => { if (live) notify(message(t, error)) })
    return () => { live = false }
  }, [visible, selected, revision, t, notify])

  function guard(action) {
    if (dirty) setDialog({ id: 'discard', title: t.discard, hint: t.discardHint, action })
    else action()
  }

  function select(id) {
    if (id === selected) return
    guard(() => {
      setSelected(id)
      setMode('files')
      setDirty(false)
    })
  }

  useEffect(() => {
    if (!visible || !initialWorkspaceId || target.current === initialWorkspaceId) return
    target.current = initialWorkspaceId
    select(initialWorkspaceId)
  }, [visible, initialWorkspaceId])

  useEffect(() => {
    if (!pageRequest) return
    if (pageRequest.action === 'refreshPage') {
      void reload()
      refresh()
    } else setMode(pageRequest.action)
  }, [pageRequest, reload, refresh])

  async function run(action) {
    if (busy) return
    setBusy(true)
    try { await action() }
    catch (error) { notify(error.code === 'conflict' ? t.branchConflict : message(t, error)) }
    finally { setBusy(false) }
  }

  async function add() {
    const item = await request('desktop/addProject')
    if (!item) return
    await reload()
    onProjectsChange?.()
    select(item.id)
  }

  async function create() {
    const projectId = project?.projectIds?.[0]
    if (!projectId) return
    const { id } = await request('tasks/draft', { projectId })
    onOpenTask(id)
  }

  function switchBranch(branch) {
    if (branch === branches?.current) return
    setDialog({ id: 'change', title: t.change, hint: t.changeHint, detail: branch, action: async () => {
      await request('workspace/switch', { workspaceId: selected, branch })
      refresh()
    } })
  }

  const active = visible && !dialog
  const modes = jobsState.supported ? [...baseModes, 'jobs'] : baseModes
  const runningJobs = jobsState.data?.jobs?.filter(row => row.status === 'running').length ?? 0
  useEffect(() => {
    if (failed && project) notify(t.error)
  }, [failed, project, notify, t])
  return <section hidden={!visible} className="content-page project-page">
    <header className="content-band">
      <div className="project-tabs">
        {modes.map(key => <Button key={key} size="sm" variant="ghost" id={'workspace-' + key}
          aria-pressed={mode === key} onClick={() => setMode(key)}>
          <Glyph name={key} />{t[key]}
          {key === 'jobs' && runningJobs > 0 && <span className="jobs-badge">{runningJobs}</span>}
        </Button>)}
        <Menu trigger={<Button size="icon" variant="ghost" id="workspace-more" aria-label={t.more}><Icon name="plus" size={16} /></Button>}
          items={[{ label: t.add, onSelect: () => run(add) },
            ...(project?.projectIds?.length && onOpenTask ? [{ id: 'workspace-task', label: t.task, onSelect: () => run(create) }] : [])]} />
      </div>
    </header>
    <div className="share-stage project-stage">
      {mode !== 'jobs' && <div className="project-line project-picker">
        {project && <Select id="workspace-project" value={selected} onValueChange={select} aria-label={t.select}
          options={list.map(item => ({ value: item.id, label: item.title || item.path }))} />}
        <Tooltip label={t.add}><Button id="workspace-add" variant="ghost" size="icon" busy={busy} onClick={() => run(add)} aria-label={t.add}>
          <Icon name="plus" size={16} /></Button></Tooltip>
        {branches?.repository && branches.branches.length > 0 &&
          <Select id="workspace-branches" value={branches.current ?? ''} placeholder={branches.commit ?? t.branches}
            disabled={busy || dirty} aria-label={t.branches} onValueChange={switchBranch}
            options={branches.branches.map(branch => ({ value: branch, label: branch }))} />}
        <div className="project-spacer" />
        {project && onOpenTask && <Button id="workspace-task" variant="ghost" size="sm" busy={busy}
          disabled={!project.projectIds?.length} onClick={() => run(create)}>{t.task}</Button>}
      </div>}
      {mode === 'jobs' ? <Jobs {...{ chatId, t, lang, notify }} visible={visible && mode === 'jobs'} data={jobsState.data} onRefresh={refreshJobs} /> :
        failed && !project ? <div className="workspace-empty" role="alert">{t.error}<Button onClick={() => reload()}>{t.retry}</Button></div> :
        !project ? <div className="workspace-empty">{loading ? t.loading : <Button variant="primary" busy={busy} onClick={() => run(add)}>{t.add}</Button>}</div> :
          <React.Fragment key={selected}>
            <Files {...{ project, t, notify, revision, refresh, dirty, setDirty, guard }} visible={visible && mode === 'files'} />
            <Terminal {...{ project, t, notify }} visible={visible && mode === 'terminal'} />
            {active && mode === 'browser' && <Browser workspaceId={selected} t={t} />}
          </React.Fragment>}
    </div>
    {dialog && <Dialog open title={dialog.title} description={dialog.hint} closeLabel={t.close} onOpenChange={open => { if (!open) setDialog(null) }}
      footer={<><Button onClick={() => setDialog(null)}>{t.cancel}</Button>
        <Button id={'workspace-' + dialog.id + '-confirm'} variant={dialog.id === 'change' ? 'primary' : 'danger'} busy={busy}
          onClick={() => { setDialog(null); void run(dialog.action) }}>{dialog.title}</Button></>}>
      {dialog.detail}
    </Dialog>}
  </section>
}
