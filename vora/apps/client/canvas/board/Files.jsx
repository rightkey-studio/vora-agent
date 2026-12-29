/** Files of a canvas: one on its way up, those on their way down, one at full size, and the folders they are filed in. */
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Button, Dialog, Input, ScrollArea, Tooltip } from '../../../../packages/ui/index.jsx'
import { Viewer } from '../Viewer.jsx'
import { useBoard, usePart } from './context.jsx'
import { fileOf } from './media.jsx'
import { keyOf } from './materials.mjs'
import { recordFile, shownFile } from './model/files.mjs'

const stages = { queued: 'uploadQueued', sending: 'uploadSending', checking: 'uploadChecking', failed: 'uploadFailed' }

/** What the line above a node says while its file is sent. */
export function UploadStage({ id }) {
  const { uploads, say } = useBoard()
  const item = usePart(uploads, state => state.items[id])
  if (!item) return null
  return <span className={item.stage === 'failed' ? 'board-failed' : 'board-busy'}>{say(stages[item.stage])}{item.stage === 'sending' && <time>{Math.floor(item.part * 100)}%</time>}</span>
}

/** A file still on its way: its picture from this computer, dimmed, and how much of it is there. */
export function UploadFace({ id, sound }) {
  const { uploads, actions, say } = useBoard()
  const item = usePart(uploads, state => state.items[id])
  if (!item) return null
  const { stage, part, reason, preview } = item
  return <div className="board-upload" data-stage={stage}>
    {sound ? <Icon name="music" size={24} /> : preview ? <img src={preview} alt="" draggable={false} /> : <span className="canvas-field" />}
    {stage === 'failed' ? <div className="board-upload-failed" role="alert"><p><Icon name="alert" size={16} />{say('upload.' + reason)}</p>
      <span className="nodrag"><button type="button" className="board-record-tool" onClick={() => uploads.retry(id)}><Icon name="refresh" size={14} />{say('retry')}</button>
        <button type="button" className="board-record-tool" onClick={() => actions.removeNow([id])}><Icon name="trash" size={14} />{say('remove')}</button></span></div>
      : <span className="board-upload-track" role="progressbar" aria-label={say(stages[stage])} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><i style={{ scale: part + ' 1' }} /></span>}
  </div>
}

/** Where dragged files would land; it goes with the pointer. */
export function DropSpot() {
  const { view, say } = useBoard()
  const spot = usePart(view, state => state.spot)
  return spot && <div className="board-spot" style={{ width: spot.size, height: spot.height ?? spot.size, transform: `translate(${spot.x - spot.size / 2}px,${spot.y - (spot.height ?? spot.size) / 2}px)` }}>{!spot.material && <span>{say('dropFiles')}</span>}</div>
}

/** The downloads under way, in the canvas's own band. */
export function Transfers() {
  const { transfers, say } = useBoard()
  const items = usePart(transfers, state => state.items)
  return items.map(({ id, count, done, total }) => <span key={id} className="board-transfer" role="status">
    <span>{done === null ? say('downloadWaiting') : count > 1 ? say('packing', { done, total: count }) : say('downloading', { part: total ? Math.floor(done / total * 100) : null })}</span>
    <Tooltip label={say('cancelDownload')} side="bottom"><button type="button" aria-label={say('cancelDownload')} onClick={() => transfers.cancel(id)}><Icon name="close" size={12} /></button></Tooltip></span>)
}

/** The file a node shows over the whole window; for a generation every picture of the node, newest record first. */
export function Look() {
  const { document, view, nameOf, transfers, say } = useBoard()
  const look = usePart(view, state => state.look)
  const node = usePart(document, state => look && state.nodes.find(item => item.id === look.id))
  if (!node) return null
  const name = nameOf(node)
  const shown = shownFile(node)
  const files = node.type === 'generate' ? (node.data.tasks ?? []).filter(task => task.status === 'succeeded').reverse().flatMap(task => (task.images ?? []).map(image => recordFile(task, image))) : shown ? [shown] : []
  const tiles = files.map(({ asset, type, width, height, durationMs }) => ({ key: asset.id, name, type, asset: fileOf(asset, type === 'video' || type === 'audio'), ratio: width > 0 && height > 0 ? width / height : null, durationMs }))
  const at = look.key ?? shown?.asset.id
  const file = files.find(item => item.asset.id === at)
  const t = { close: say('close'), previous: say('previousFile'), next: say('nextFile'), play: say('play'), pause: say('pause'), seek: say('seek'), fileFailed: say('viewFailed'), retry: say('retry') }
  return <Viewer {...{ t, tiles, at }} go={key => view.set({ look: { id: node.id, key } })} close={() => view.set({ look: null })}
    origin={() => window.document.querySelector(`.react-flow__node[data-id="${CSS.escape(node.id)}"] .board-face`)}
    action={file && <>
      {node.type === 'generate' && files.length > 1 && (shown?.asset.id === at ? <span className="board-look-main">{say('isMainPicture')}</span>
        : <Button size="sm" onClick={() => document.updateData(node.id, { selected: at })}>{say('setMain')}</Button>)}
      <Button size="sm" onClick={() => void transfers.download([{ ...file, name }], name)}><Icon name="download" size={14} />{say('download')}</Button></>} />
}

/** Every folder with where the files are now. A press files them there at once; the dialog stays for another folder. */
export function Filing() {
  const { view } = useBoard()
  const filing = usePart(view, state => state.filing)
  return filing && <FilingDialog files={filing} close={() => view.set({ filing: null })} />
}
function FilingDialog({ files, close }) {
  const { materials, say } = useBoard()
  const { files: known, folders, foldersFailed } = usePart(materials, state => state)
  const [busy, setBusy] = useState(null)
  const [failed, setFailed] = useState('')
  const [naming, setNaming] = useState(false)
  const token = useRef(null)
  useEffect(() => {
    void materials.readFolders()
    if (files.length <= 12) for (const file of files) void materials.read(file)
  }, [materials, files])
  const holds = id => files.every(file => known[keyOf(file)]?.folders.includes(id))
  async function store(folder) {
    if (busy || holds(folder.id)) return
    setBusy(folder.id)
    setFailed('')
    if (await materials.store(files, folder.id)) setFailed(say('storeFailed', { name: folder.name }))
    setBusy(null)
  }
  async function create(event) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name').trim()
    if (!name || busy) return
    setBusy('new')
    setFailed('')
    // The same press again makes no second folder.
    if (token.current?.name !== name) token.current = { name, id: crypto.randomUUID() }
    let folder
    try { folder = await materials.createFolder(name, token.current.id) } catch { setBusy(null); setFailed(say('folderFailed')); return }
    token.current = null
    setNaming(false)
    if (await materials.store(files, folder.id)) setFailed(say('storeFailed', { name }))
    setBusy(null)
  }
  const rows = (parent, depth) => (folders ?? []).filter(folder => folder.parentId === parent).flatMap(folder => {
    const stored = holds(folder.id)
    return [<li key={folder.id}><button type="button" className="board-filing-row" style={{ paddingLeft: 10 + depth * 22 }} aria-disabled={stored || undefined} aria-busy={busy === folder.id || undefined} onClick={() => void store(folder)}>
      <Icon name="folder" size={16} /><span>{folder.name}</span><small data-stored={stored || undefined}>{stored && <Icon name="check" size={14} />}{say(stored ? 'stored' : 'storeInto')}</small></button></li>, ...rows(folder.id, depth + 1)]
  })
  return <Dialog open className="board-filing" title={files.length > 1 ? say('saveCount', { count: files.length }) : say('saveToLibrary')} closeLabel={say('close')} onOpenChange={open => { if (!open) close() }}>
    <ScrollArea className="board-filing-list">
      {folders?.length ? <ul>{rows(null, 0)}</ul> : <p className="board-filing-none" role={foldersFailed ? 'alert' : undefined} aria-busy={!folders && !foldersFailed || undefined}>
        {foldersFailed ? <>{say('foldersFailed')}<Button size="sm" onClick={() => void materials.readFolders()}>{say('retry')}</Button></> : folders ? say('noFolders') : <span className="canvas-field" />}</p>}
    </ScrollArea>
    {failed && <p className="board-filing-failed" role="alert">{failed}</p>}
    {naming ? <form className="board-filing-new" onSubmit={create}><Input name="name" autoFocus maxLength={60} aria-label={say('folderName')} placeholder={say('folderName')} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(false) } }} />
      <Button type="submit" variant="primary" busy={busy === 'new'}>{say('storeInto')}</Button></form>
      : <Button className="board-filing-add" variant="ghost" onClick={() => setNaming(true)}><Icon name="folderAdd" size={16} />{say('newFolder')}</Button>}
  </Dialog>
}
