/** File tree subscriptions follow expanded directories. Text edits retain the loaded revision. */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, ClippedText, Dialog, Menu, ScrollArea, Segmented, Textarea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Player } from '../../../packages/ui/player.jsx'
import { MarkdownFile } from './MarkdownFile.jsx'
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
  return <Player {...props} name={path} sound={doc.kind === 'audio'} t={t} />
}

const LINE = 20, TOP = 12
const markdown = /\.(?:md|markdown)$/iu

/** The line a link points at stays marked until the text changes under it. */
function Editor({ line, visit, marked, ...props }) {
  const area = useRef(null)
  useLayoutEffect(() => {
    if (line) area.current.scrollTop = TOP + (line - 1) * LINE - area.current.clientHeight / 3
  }, [line, visit])
  return <Textarea ref={area} className="workspace-editor" data-marked={marked && line ? '' : undefined}
    style={{ '--line': line ? TOP + (line - 1) * LINE + 'px' : undefined }} spellCheck={false} {...props} />
}

/**
 * One file with what can be done with it. Text of the project can be edited; a file an answer names elsewhere is only read.
 * Markdown is shown as it reads, unless a line of it is asked for.
 * @param {object} props
 * @param {string} [props.workspaceId] Project folder that holds it, with `path` inside that folder.
 * @param {object} [props.file] Without one: what the answer calls it, for `reply-files/`.
 * @param {string} props.path Shown above it.
 * @param {number} [props.line] Line to bring into view.
 * @param {number} [props.visit] A new value brings the line into view again.
 * @param {() => void} props.reload Reads the file again, once unsaved edits are dealt with.
 * @param {() => void} [props.close]
 * @param {{ current: Function | null }} [props.listing] Told the rows of the file's folder as they change.
 */
export function Document({ workspaceId, file, path, line, visit, visible, t, notify, refresh, dirty, setDirty, onSaving, reload, close, listing }) {
  const [doc, setDoc] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [changed, setChanged] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [suspended, setSuspended] = useState(false)
  const [edited, setEdited] = useState(false)
  const [reading, setReading] = useState(!line)
  const mounted = useRef(true)
  const target = useMemo(() => workspaceId ? { workspaceId, path } : file, [workspaceId, path, file])
  const area = workspaceId ? 'project-files/' : 'reply-files/'
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => { setEdited(false); if (line) setReading(false) }, [visit])
  if (listing) listing.current = rows => {
    if (!doc) return
    const entry = rows.find(row => row.name === path.split('/').at(-1))
    setChanged(!entry ? 'missing' : entry.version !== doc.version ? 'changed' : '')
  }

  // Keep unsaved text in memory while hidden. Unmount media and revoke its URL.
  useEffect(() => {
    if (!visible && doc?.fileId) {
      setSuspended(true)
      setDoc(null)
    } else if (visible && suspended) setSuspended(false)
  }, [visible, doc, suspended])

  // What may change while nobody looks, and is not told of, is read again when it is looked at.
  const asleep = suspended || !workspaceId && !visible
  useEffect(() => {
    if (asleep) return
    let live = true
    let fileId
    const id = crypto.randomUUID()
    request(area + (workspaceId ? 'preview' : 'read'), target, id).then(result => {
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
  }, [area, target, workspaceId, asleep])

  async function save() {
    if (!dirty || saving || !doc) return
    onSaving(true)
    setSaving(true)
    try {
      const updated = await request('project-files/save', { workspaceId, path, text, revision: doc.revision })
      if (!mounted.current) return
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
    try { await request(area + action, target) }
    catch (error) { notify(message(t, error)) }
  }

  const readable = doc?.kind === 'text' && markdown.test(path)
  return <section className="project-document">
    <div className="project-line">
      {close && <Button size="icon" variant="ghost" aria-label={t.close} disabled={saving} onClick={close}><Icon name="close" size={16} /></Button>}
      <ClippedText className="project-name" text={path} />
      {dirty && <Tooltip label={t.unsaved}><span role="img" aria-label={t.unsaved}>●</span></Tooltip>}
      {readable && workspaceId && <Segmented label={t.view} value={reading ? 'read' : 'edit'} onValueChange={value => setReading(value === 'read')} options={[{ value: 'read', label: t.preview }, { value: 'edit', label: t.edit }]} />}
      {!workspaceId ? <small>{t.readOnly}</small> :
        doc?.kind === 'text' && <Button size="sm" id={visible ? 'workspace-save' : undefined} disabled={!dirty} busy={saving} onClick={save}>{t.save}</Button>}
      <Menu trigger={<Button variant="ghost" size="icon" id={visible ? 'workspace-actions' : undefined} aria-label={t.files}><Icon name="more" size={16} /></Button>}
        align="end" items={[
          { id: 'workspace-reload', label: t.reload, onSelect: reload },
          { id: 'workspace-reveal', label: t.reveal, onSelect: () => external('reveal') },
          { id: 'workspace-open', label: t.open, onSelect: () => setConfirm(true) },
        ]} />
    </div>
    {changed && <div className="project-line" role="status">{t[changed]} <Button size="sm" onClick={reload}>{t.reload}</Button></div>}
    {error ? <div className="workspace-empty" role="alert">{message(t, error)}</div> :
      !doc ? <div className="workspace-empty">{t.loading}</div> :
      readable && reading ? <MarkdownFile alerts={t.alerts}>{text}</MarkdownFile> :
      doc.kind === 'text' ? <Editor id={visible ? 'workspace-editor' : undefined} aria-label={path} readOnly={saving || !workspaceId} value={text} line={line} visit={visit} marked={!edited}
        onKeyDown={event => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save() }
        }} onChange={event => {
          const value = doc.text.includes('\r\n') ? event.target.value.replace(/\n/gu, '\r\n') : event.target.value
          setText(value)
          setEdited(true)
          setDirty(value !== doc.text)
        }} /> : visible && <div className="project-media"><Media key={doc.fileId} {...{ doc, path, t }} /></div>}
    <Dialog open={confirm} onOpenChange={setConfirm} title={t.open} description={t.external} closeLabel={t.close}
      footer={<><Button onClick={() => setConfirm(false)}>{t.cancel}</Button><Button variant="primary" onClick={() => external('open')}>{t.open}</Button></>}>
      {path}
    </Dialog>
  </section>
}

/** @param {object} props Project identity, localized labels and the shell's unsaved-change guard. */
export function Files({ project, visible, t, notify, revision, refresh, dirty, setDirty, guard, onTitle, onSaving, saving }) {
  const workspaceId = project.id
  const [path, setPath] = useState('')
  const [read, setRead] = useState(0)
  const listing = useRef(null)
  const shown = useRef('')
  shown.current = path
  const onListing = useCallback((folder, rows) => {
    if (shown.current && shown.current.split('/').slice(0, -1).join('/') === folder) listing.current?.(rows)
  }, [])

  function select(next) {
    if (saving) return
    guard(() => {
      setPath(next)
      onTitle(next.split('/').at(-1))
      setDirty(false)
      setRead(value => value + 1)
    })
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
      <Document key={path + ':' + read} {...{ workspaceId, path, visible, t, notify, refresh, dirty, setDirty, onSaving, listing }}
        reload={() => select(path)} close={() => select('')} />}
  </div>
}

/** One file in a tab of its own, opened from the conversation. */
export function FilePage({ page, visible, guard, setDirty, t, notify, refresh, dirty, onSaving }) {
  const [read, setRead] = useState(0)
  return <Document key={page.read + ':' + read} {...{ visible, t, notify, refresh, dirty, setDirty, onSaving }}
    workspaceId={page.workspaceId} file={page.file} path={page.path ?? page.shown} line={page.line} visit={page.visit}
    reload={() => guard(() => { setDirty(false); setRead(read + 1) })} />
}
