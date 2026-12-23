/** File tree subscriptions follow expanded directories. Text edits retain the loaded revision. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Button, ClippedText, Dialog, Menu, ScrollArea, Textarea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { message } from './labels.mjs'

const request = window.vora.request
const join = (prefix, name) => prefix ? prefix + '/' + name : name
const release = fileId => {
  if (fileId) request('project-files/release', { fileId }).catch(() => {
    // The owning window also revokes its grants at teardown.
  })
}

function Directory({ workspaceId, visible, path, depth, selected, select, revision, onListing, t }) {
  const [entries, setEntries] = useState(null)
  const [expanded, setExpanded] = useState([])
  const [error, setError] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!visible) return
    const id = crypto.randomUUID()
    let live = true
    async function observe() {
      while (live) {
        try {
          const payload = { workspaceId, path }
          const rows = await request('project-files/tree', payload, id)
          if (!live) return
          setEntries(rows)
          setError(null)
          onListing(path, rows)
          await request('project-files/watch', payload, id)
        } catch (cause) {
          if (live) setError(cause)
          return
        }
      }
    }
    void observe()
    return () => {
      live = false
      request('desktop/cancel', { id }).catch(() => { /* An already closed window has no pending watch. */ })
    }
  }, [workspaceId, path, visible, revision, retry, onListing])

  if (error) return <div role="alert" className="workspace-note">{message(t, error)} <Button size="sm" onClick={() => setRetry(retry + 1)}>{t.retry}</Button></div>
  if (!entries?.length) return <p className="workspace-note">{entries ? t.empty : t.loading}</p>
  return entries.map(({ name, directory }) => {
    const child = join(path, name)
    const open = directory && expanded.includes(name)
    return <React.Fragment key={name}>
      <Button className="workspace-file" data-path={child} aria-current={child === selected ? 'true' : undefined}
        aria-expanded={directory ? open : undefined} style={{ paddingInlineStart: Math.min(depth, 7) * 12 + 8 }}
        size="sm" variant="ghost" onClick={() => {
          if (!directory) return select(child)
          setExpanded(open ? expanded.filter(item => item !== name) : [...expanded, name])
        }}>
        <Icon name={directory ? open ? 'chevronDown' : 'chevronRight' : 'attachment'} size={14} />
        <ClippedText text={name} />
      </Button>
      {open && <Directory {...{ workspaceId, visible, selected, select, revision, onListing, t }} path={child} depth={depth + 1} />}
    </React.Fragment>
  })
}

function Media({ doc, path, t }) {
  const url = '/media/' + doc.fileId
  const [failed, setFailed] = useState(false)
  if (failed) return <p role="alert">{t.unsupported}</p>
  const props = { src: url, onError: () => setFailed(true) }
  if (doc.kind === 'image') return <img {...props} alt={path} />
  if (doc.kind === 'audio') return <audio {...props} controls aria-label={path} />
  return <Video {...props} path={path} t={t} />
}

const clock = seconds => Number.isFinite(seconds) ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : '0:00'

/** Video or sound with the app's own controls: click or Space toggles, the bar seeks. */
export function Video({ src, onError, path, t, autoPlay }) {
  const video = useRef(null)
  const [state, setState] = useState({ playing: false, at: 0, length: 0 })
  const sync = () => setState({ playing: !video.current.paused, at: video.current.currentTime, length: video.current.duration })
  const toggle = () => { void (video.current.paused ? video.current.play() : video.current.pause()) }
  const seek = event => {
    const bar = event.currentTarget.getBoundingClientRect()
    video.current.currentTime = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width)) * (video.current.duration || 0)
  }
  const step = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    video.current.currentTime += event.key === 'ArrowLeft' ? -5 : 5
  }
  return <div className="workspace-video">
    <video ref={video} src={src} onError={onError} aria-label={path} autoPlay={autoPlay} playsInline preload="metadata" onClick={toggle}
      onPlay={sync} onPause={sync} onTimeUpdate={sync} onLoadedMetadata={sync} />
    <div className="workspace-video-bar">
      <Tooltip label={state.playing ? t.pause : t.play}><Button size="icon" variant="ghost" aria-label={state.playing ? t.pause : t.play} onClick={toggle}>
        <Icon name={state.playing ? 'pause' : 'play'} size={16} /></Button></Tooltip>
      <div className="workspace-video-track" role="slider" tabIndex={0} aria-label={t.seek} aria-valuemin={0}
        aria-valuemax={Math.round(state.length || 0)} aria-valuenow={Math.round(state.at)} aria-valuetext={clock(state.at)}
        onPointerDown={seek} onKeyDown={step}>
        <span style={{ width: (state.length ? state.at / state.length * 100 : 0) + '%' }} />
      </div>
      <small>{clock(state.at)} / {clock(state.length)}</small>
    </div>
  </div>
}

/** @param {object} props Project identity, localized labels and the shell's unsaved-change guard. */
export function Files({ project, visible, t, notify, revision, refresh, dirty, setDirty, guard, onTitle, onSaving }) {
  const workspaceId = project.id
  const [path, setPath] = useState('')
  const [doc, setDoc] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [changed, setChanged] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [reload, setReload] = useState(0)
  const [suspended, setSuspended] = useState(false)
  const current = useRef(null)
  current.current = { path, doc }
  const onListing = useCallback((folder, rows) => {
    const { path, doc } = current.current
    if (!doc || path.split('/').slice(0, -1).join('/') !== folder) return
    const entry = rows.find(row => join(folder, row.name) === path)
    setChanged(!entry ? 'missing' : entry.version !== doc.version ? 'changed' : '')
  }, [])

  function select(next) {
    if (saving) return
    guard(() => {
      setPath(next)
      onTitle(next.split('/').at(-1))
      setChanged('')
      setDoc(null)
      setError(null)
      setDirty(false)
      setReload(value => value + 1)
    })
  }

  // Keep unsaved text in memory while hidden. Unmount media and revoke its URL.
  useEffect(() => {
    if (!visible && doc?.fileId) {
      setSuspended(true)
      setDoc(null)
    } else if (visible && suspended) setSuspended(false)
  }, [visible, doc, suspended])

  useEffect(() => {
    if (!path || suspended) return
    let live = true
    let fileId
    const id = crypto.randomUUID()
    request('project-files/preview', { workspaceId, path }, id).then(result => {
      if (!live) return release(result.fileId)
      fileId = result.fileId
      setDoc(result)
      setText(result.text ?? '')
      setError(null)
    }, error => { if (live) setError(error) })
    return () => {
      live = false
      release(fileId)
      request('desktop/cancel', { id }).catch(() => { /* The window has closed. */ })
    }
  }, [workspaceId, path, reload, suspended])

  async function save() {
    if (!dirty || saving || !doc) return
    onSaving(true)
    setSaving(true)
    try {
      const updated = await request('project-files/save', { workspaceId, path, text, revision: doc.revision })
      if (current.current.path !== path) return
      setDoc(updated)
      setDirty(false)
      setChanged('')
      notify(t.saved)
      refresh()
    } catch (error) {
      if (error.code === 'conflict') setChanged('changed')
      notify(message(t, error))
    } finally { setSaving(false); onSaving(false) }
  }

  async function external(action) {
    setConfirm(false)
    try { await request('project-files/' + action, { workspaceId, path }) }
    catch (error) { notify(message(t, error)) }
  }

  return <div hidden={!visible} className="workspace-files" data-selected={Boolean(path)}>
    <aside className="project-tree">
      <div className="project-line">
        <ClippedText className="project-name" text={project.title || project.path} />
        <Tooltip label={t.refresh}><Button id={visible ? 'workspace-refresh' : undefined} variant="ghost" size="icon" onClick={refresh} aria-label={t.refresh}>
          <Icon name="refresh" size={16} /></Button></Tooltip>
      </div>
      <ScrollArea>
        <Directory {...{ workspaceId, visible, select, revision, onListing, t }} selected={path} path="" depth={0} />
      </ScrollArea>
    </aside>
    {!path ? <div className="workspace-empty">{t.choose}</div> :
      <section className="project-document">
        <div className="project-line">
          <Button size="icon" variant="ghost" aria-label={t.close} disabled={saving} onClick={() => select('')}><Icon name="close" size={16} /></Button>
          <ClippedText className="project-name" text={path} />
          {dirty && <Tooltip label={t.unsaved}><span role="img" aria-label={t.unsaved}>●</span></Tooltip>}
          {doc?.kind === 'text' && <Button size="sm" id={visible ? 'workspace-save' : undefined} disabled={!dirty} busy={saving} onClick={save}>{t.save}</Button>}
          <Menu trigger={<Button variant="ghost" size="icon" id={visible ? 'workspace-actions' : undefined} aria-label={t.files}><Icon name="more" size={16} /></Button>}
            align="end" items={[
              { id: 'workspace-reload', label: t.reload, onSelect: () => select(path) },
              { id: 'workspace-reveal', label: t.reveal, onSelect: () => external('reveal') },
              { id: 'workspace-open', label: t.open, onSelect: () => setConfirm(true) },
            ]} />
        </div>
        {changed && <div className="project-line" role="status">{t[changed]} <Button size="sm" onClick={() => select(path)}>{t.reload}</Button></div>}
        {error ? <div className="workspace-empty" role="alert">{message(t, error)}</div> :
          !doc ? <div className="workspace-empty">{t.loading}</div> :
          doc.kind === 'text' ? <Textarea className="workspace-editor" id={visible ? 'workspace-editor' : undefined} aria-label={path} spellCheck={false} readOnly={saving} value={text}
            onKeyDown={event => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save() }
            }} onChange={event => {
              const value = doc.text.includes('\r\n') ? event.target.value.replace(/\n/gu, '\r\n') : event.target.value
              setText(value)
              setDirty(value !== doc.text)
            }} /> : visible && <div className="project-media"><Media key={doc.fileId} {...{ doc, path, t }} /></div>}
        <Dialog open={confirm} onOpenChange={setConfirm} title={t.open} description={t.external} closeLabel={t.close}
          footer={<><Button onClick={() => setConfirm(false)}>{t.cancel}</Button><Button variant="primary" onClick={() => external('open')}>{t.open}</Button></>}>
          {path}
        </Dialog>
      </section>}
  </div>
}
