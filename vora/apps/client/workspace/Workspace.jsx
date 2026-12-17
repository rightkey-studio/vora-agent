/** Independent project panel. The shell keeps this component mounted across page switches. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Dialog, Menu, Select, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { HugeiconsIcon } from '@hugeicons/react'
import { Compass01Icon, Folder01Icon, Globe02Icon, TerminalIcon, Grid2X2PlusIcon } from '@hugeicons/core-free-icons'
import { Icon } from '../../../packages/icons/index.jsx'
import { Browser } from './Browser.jsx'
import { Files } from './Files.jsx'
import { Terminal } from './Terminal.jsx'
import { labels, message } from './labels.mjs'
import './workspace.css'

const request = window.vora.request
const modes = ['files', 'terminal', 'browser']
const glyphs = { start: Compass01Icon, files: Folder01Icon, terminal: TerminalIcon, browser: Globe02Icon, more: Grid2X2PlusIcon }
function Glyph({ name, size = 16 }) {
  return <HugeiconsIcon icon={glyphs[name]} size={size} aria-hidden="true" data-glyph={name} />
}

function Start({ t, choose, add, create, project }) {
  return <div className="workspace-start">
    <div>
      <Glyph name="start" size={48} />
      {[
        ['files', t.homeFiles, t.browse],
        ['terminal', t.homeTerminal, t.execute],
        ['browser', t.homeBrowser, t.web],
      ].map(([key, title, description]) =>
        <Button key={key} variant="ghost" id={'workspace-' + key} onClick={() => choose(key)}>
          <Glyph name={key} size={20} /><span>{title}<small>{description}</small></span>
        </Button>)}
      <Menu trigger={<Button variant="ghost" id="workspace-more"><Glyph name="more" size={20} />{t.more}</Button>}
        items={[{ id: 'workspace-add', label: t.add, onSelect: add },
          ...(project && create ? [{ id: 'workspace-task', label: t.task, onSelect: create }] : [])]} />
    </div>
  </div>
}

/**
 * @param {object} props Locale, visibility, optional sidebar target and callbacks to open a project task and reload the sidebar.
 * @returns {React.ReactElement} Scoped project controls, files, terminal and web preview.
 */
export function Workspace({ projectRef, pageRequest, lang, visible = true, notify, onOpenTask, onProjectsChange, initialWorkspaceId }) {
  const toast = useToast()
  notify ??= toast
  const t = labels[lang] ?? labels.zh
  const [list, setList] = useState([])
  const [selected, setSelected] = useState(initialWorkspaceId)
  const [mode, setMode] = useState('start')
  const [revision, setRevision] = useState(0)
  const [branches, setBranches] = useState(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const version = useRef(0)
  const target = useRef(initialWorkspaceId)
  const project = list.find(item => item.id === selected)
  useEffect(() => {
    if (projectRef) projectRef.current = project?.id
  }, [projectRef, project])
  const refresh = useCallback(() => setRevision(value => value + 1), [])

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

  async function remove() {
    await request('workspace/remove', { workspaceId: selected })
    setDirty(false)
    await reload()
    onProjectsChange?.()
  }

  async function create() {
    const { id } = await request('tasks/draft', { workingDir: project.path })
    onOpenTask(id)
  }

  function switchBranch(branch) {
    if (branch === branches?.current) return
    setDialog({ id: 'change', title: t.change, hint: t.changeHint, detail: branch, action: async () => {
      await request('workspace/switch', { workspaceId: selected, branch })
      refresh()
    } })
  }

  const name = project?.title || project?.path
  const active = visible && !dialog
  useEffect(() => {
    if (failed && project) notify(t.error)
  }, [failed, project, notify, t])
  return <section hidden={!visible} className="content-page project-page">
    <header className="content-band">
      {mode === 'start' ? <h1><Glyph name="start" />{t.start}</h1> : <div className="project-tabs">
        {modes.map(key => <Button key={key} size="sm" variant="ghost" id={'workspace-' + key}
          aria-pressed={mode === key} onClick={() => setMode(key)}><Glyph name={key} />{t[key]}</Button>)}
        <Tooltip label={t.start}><Button size="icon" variant="ghost" aria-label={t.start} onClick={() => setMode('start')}>
          <Icon name="plus" size={16} />
        </Button></Tooltip>
      </div>}
    </header>
    {mode === 'start' && <Start t={t} choose={setMode} project={project} add={() => run(add)} create={onOpenTask && (() => run(create))} />}
    <div hidden={mode === 'start'} className="share-stage project-stage">
      {mode !== 'start' && <div className="project-line project-picker">
        {project && <Select id="workspace-project" value={selected} onValueChange={select} aria-label={t.select}
          options={list.map(item => ({ value: item.id, label: item.title || item.path }))} />}
        <Tooltip label={t.add}><Button id="workspace-add" variant="ghost" size="icon" busy={busy} onClick={() => run(add)} aria-label={t.add}>
          <Icon name="plus" size={16} /></Button></Tooltip>
        {branches?.repository && branches.branches.length > 0 &&
          <Select id="workspace-branches" value={branches.current ?? ''} placeholder={branches.commit ?? t.branches}
            disabled={busy || dirty} aria-label={t.branches} onValueChange={switchBranch}
            options={branches.branches.map(branch => ({ value: branch, label: branch }))} />}
        <div className="project-spacer" />
        {project && onOpenTask && <Button id="workspace-task" variant="ghost" size="sm" busy={busy} onClick={() => run(create)}>{t.task}</Button>}
        {project && <Menu align="end" trigger={<Button id="workspace-more" variant="ghost" size="icon" aria-label={t.workspace}><Icon name="more" size={16} /></Button>}
          items={[{ id: 'workspace-remove', label: t.remove, onSelect: () => setDialog({
            id: 'remove', title: t.remove, hint: (dirty ? t.discardHint + ' ' : '') + t.removeHint, detail: name, action: remove,
          }) }]} />}
      </div>}
      {failed && !project ? <div className="workspace-empty" role="alert">{t.error}<Button onClick={() => reload()}>{t.retry}</Button></div> :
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
