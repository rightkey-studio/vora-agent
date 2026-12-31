/** A file an answer names: shown in place when `markAlone` gives it a row, otherwise words that open it (DESIGN.md §7.7). */
import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, ContextMenu, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Player, clock, hoverPlay } from '../../../packages/ui/player.jsx'
import { Viewer, ViewerPicture } from '../../../packages/ui/viewer.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { useGeneral } from '../general/index.jsx'
import { GalleryContext } from './files.mjs'

const request = (...args) => window.vora.request(...args)

/**
 * What every file of the conversation needs: `{ chatId, t, notify, onGrow, revision }`; a talk adds `onUnfold`, told before long code is unfolded. In a group `fileOf(messageId, href)`
 * says which attachment of the message an address names, null for none; only those are opened there.
 */
export const ReplyContext = createContext(null)

/** Actions on a file of the conversation. `file` is what the desktop process finds it by. */
function useActions() {
  const { t, notify } = useContext(ReplyContext)
  return useMemo(() => {
    const act = async (action, file) => {
      try { return await request('reply-files/' + action, file) }
      catch (error) { notify(error.code === 'not-found' ? t.fileGone : t.fileFailed) }
    }
    return {
      act,
      menu: (file, { external, reveal = true, save = true }) => [
        ...(external ? [{ label: t.openWith, onSelect: () => act('open', file) }] : []),
        ...(reveal ? [{ label: t.reveal, onSelect: () => act('reveal', file) }] : []),
        ...(save ? [{ label: t.download, onSelect: () => act('save', file) }] : []),
      ],
    }
  }, [t, notify])
}

function Shown({ item, t }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <p role="alert">{t.fileFailed}</p>
  if (item.kind !== 'image') return <div className="vora-viewer-player" data-type={item.kind} data-viewed="">
    {item.kind === 'audio' && <Icon name="music" size={32} />}
    <Player src={item.src} name={item.name} sound={item.kind === 'audio'} t={t} autoPlay onError={() => setFailed(true)} /></div>
  return <ViewerPicture src={item.src} name={item.name} size={item.size} onError={() => setFailed(true)} />
}

const placeOf = key => document.querySelector(`[data-view="${CSS.escape(key)}"]`)

/** The conversation's pictures and videos, one at a time over the window. The arrows stay within one answer. */
export function Gallery({ children }) {
  const { t } = useContext(ReplyContext)
  const items = useRef(new Map())
  const [viewed, setViewed] = useState(null)
  const value = useMemo(() => ({
    Stored: StoredPicture,
    add(id, item) {
      items.current.set(id, item)
      return () => { items.current.delete(id) }
    },
    open(id, element) {
      const seen = new Set()
      // A partner's answer may lie in several bubbles.
      const answer = element.closest('[data-answer]')?.dataset.answer
      const places = answer ? document.querySelectorAll(`[data-answer="${CSS.escape(answer)}"] [data-view]`) : element.closest('.pc-row, .pc-side')?.querySelectorAll('[data-view]')
      const around = [...places ?? []].map(node => node.dataset.view)
      const all = (around.includes(id) ? around : [id]).filter(key => items.current.has(key))
      // Shown and linked to in one answer, it is one stop; the place that was clicked stands for it.
      const { same } = items.current.get(id)
      const list = all.map(key => {
        const drawn = placeOf(key)?.querySelector('img')
        return { ...items.current.get(key), key, size: drawn && [drawn.naturalWidth, drawn.naturalHeight] }
      }).filter(item => (item.key === id || item.same !== same) && !seen.has(item.same) && seen.add(item.same))
      setViewed({ list, at: id })
    },
  }), [])
  const item = viewed?.list.find(entry => entry.key === viewed.at)
  return <GalleryContext.Provider value={value}>
    {children}
    {viewed && <Viewer items={viewed.list} at={viewed.at} t={t} go={at => setViewed({ ...viewed, at })} close={() => setViewed(null)}
      origin={placeOf} draw={entry => <Shown item={entry} t={t} />}
      action={item?.menu.length > 0 && <Menu align="end" items={item.menu} trigger={<Button size="icon" variant="ghost" aria-label={t.more}><Icon name="more" size={16} /></Button>} />} />}
  </GalleryContext.Provider>
}

/** A picture kept with the conversation: sent by the user, or made by a tool. */
export function StoredPicture({ image, src, name }) {
  const { chatId } = useContext(ReplyContext)
  const gallery = useContext(GalleryContext)
  const { menu } = useActions()
  const id = useId()
  const items = useMemo(() => menu({ chatId, image: { id: image.id, mediaType: image.mediaType } }, { external: true, reveal: false }), [menu, chatId, image.id])
  useEffect(() => gallery.add(id, { kind: 'image', name, src, same: image.id, menu: items }), [gallery, id, src, name, image.id, items])
  return <ContextMenu items={items}>
    <button type="button" className="pc-media-open" data-view={id} aria-label={name} onClick={event => gallery.open(id, event.currentTarget)}>
      <img className="pc-thumb" src={src} alt="" draggable={false} /></button>
  </ContextMenu>
}

/** Nothing of a picture is seen before all of it can be drawn. */
function Preview({ info, src, name, id, onOpen, onError, menu }) {
  const { onGrow } = useContext(ReplyContext)
  const [ready, setReady] = useState(false)
  const [length, setLength] = useState(null)
  useLayoutEffect(() => { if (ready) onGrow?.() }, [ready])
  async function loaded({ currentTarget: node }) {
    try { await node.decode?.() } catch { /* EncodingError: what the browser could load it draws undecoded. */ }
    setReady(true)
  }
  const video = info.kind === 'video'
  return <span className="pc-media" data-kind={info.kind}>
    {!ready && <span className="pc-media-wait" role="img" aria-label={name} />}
    <ContextMenu items={menu}>
      <button type="button" className="pc-media-open" data-ready={ready || undefined} tabIndex={ready ? undefined : -1} data-view={id} aria-label={name} onClick={onOpen} {...(video && hoverPlay)}>
        {video ? <>
          <video src={src + '#t=0.1'} muted loop playsInline preload="metadata" tabIndex={-1} aria-hidden="true" onError={onError}
            onLoadedMetadata={({ currentTarget: { duration } }) => setLength(duration)} onLoadedData={loaded} />
          <small aria-hidden="true"><Icon name="play" size={10} />{length < Infinity && length ? clock(length) : null}</small>
        </> : <img src={src} alt="" draggable={false} onLoad={loaded} onError={onError} />}
      </button>
    </ContextMenu>
  </span>
}

/**
 * Looks a file up and lets the window at it while it is shown.
 * @param {object | null | undefined} file What the desktop process finds it by.
 * @param {number} [tries] Looks again when it changes.
 * @returns {[object | null, (info: object) => void]} What there is; `kind` says why there is nothing to show.
 */
export function useLook(file, tries = 0) {
  const [info, setInfo] = useState(null)
  useEffect(() => {
    if (!file) return
    let live = true, fileId
    const release = () => { if (fileId) request('reply-files/release', { fileId }).catch(() => { /* The window gives back its grants when it closes. */ }) }
    request('reply-files/look', file).then(found => {
      fileId = found.fileId
      if (live) setInfo(found)
      else release()
    }, ({ code }) => { if (live) setInfo({ kind: code === 'not-found' ? 'missing' : ['access-denied', 'forbidden'].includes(code) ? 'blocked' : 'failed' }) })
    return () => { live = false; release() }
  }, [file, tries])
  return [info, setInfo]
}

/** @returns {object | null} The page of the workspace that shows the file; null for one it has none for. */
function pageFor(info, file, name) {
  // Two messages may each keep a file of the same name.
  const page = { name, key: info.stored ? file.messageId + ':' + name : (info.workspaceId ?? '') + ':' + (info.path ?? info.shown), file, shown: info.shown }
  return info.kind === 'page' ? { ...page, type: 'browser' } : info.kind === 'text' ? { ...page, type: 'file', line: info.line, workspaceId: info.workspaceId, path: info.path } : null
}

/** @returns {(file: { messageId: string, href: string, title: string }) => Promise<void>} Shows a file read for an answer: here where the workspace can, else in its own app or its folder. */
export function useOpenFile() {
  const { chatId, t, notify } = useContext(ReplyContext)
  const { openPage } = useGeneral()
  const { act } = useActions()
  return async ({ messageId, href, title }) => {
    const file = { chatId, messageId, href }
    let info
    try { info = await request('reply-files/look', file) }
    catch (error) { return notify(error.code === 'not-found' ? t.fileGone : ['access-denied', 'forbidden'].includes(error.code) ? t.fileBlocked : t.fileFailed) }
    if (info.fileId) void request('reply-files/release', { fileId: info.fileId }).catch(() => { /* The window gives back its grants when it closes. */ })
    const page = pageFor(info, file, info.name ?? title)
    if (page) openPage(page)
    else await act(info.external ? 'open' : 'reveal', file)
  }
}

/**
 * @param {object} props
 * @param {string} [props.messageId] The answer that names it; none while the answer is still being written.
 * @param {string} props.href The address as the answer has it.
 * @param {object} [props.file] What finds it instead, for a file kept with a group.
 * @param {React.ReactNode} props.label
 * @param {boolean} [props.alone] It is shown in a row of its own.
 * @param {boolean} [props.picture] The answer means to show it, so its place is kept from the start.
 */
export function ReplyFile({ messageId, href, file: given, label, alone = false, picture = false }) {
  const { chatId, t, revision } = useContext(ReplyContext)
  const { openPage } = useGeneral()
  const gallery = useContext(GalleryContext)
  const { act, menu } = useActions()
  const id = useId()
  const file = useMemo(() => given ?? (messageId && { chatId, messageId, href }), [given, chatId, messageId, href])
  const [tries, setTries] = useState(0)
  const [info, setInfo] = useLook(file, tries)
  const reread = useRef(false)
  const again = useCallback(() => setTries(count => count + 1), [])

  // A file that was not there is looked for again as the conversation goes on: an answer may name what it makes next.
  useEffect(() => { if (info?.kind === 'missing') again() }, [revision])

  const kind = info?.kind
  const name = info?.name ?? String(label)
  const src = info?.fileId && '/media/' + info.fileId
  const items = useMemo(() => info?.shown ? menu(file, { external: info.external, reveal: !info.stored, save: kind !== 'directory' }) : [], [menu, file, info])
  useEffect(() => src ? gallery.add(id, { kind, name, src, same: info.shown, menu: items }) : undefined, [gallery, id, kind, name, src, items])

  if (alone && picture && (!info || !file)) return <span className="pc-media"><span className="pc-media-wait" role="img" aria-label={name} /></span>
  if (!info) return <span className="pc-link" data-kind="waiting">{label}</span>
  if (kind === 'missing') return <span className="pc-link" data-kind="missing">{label}<small>{t.fileGone}</small></span>
  if (kind === 'blocked') return <Tooltip label={t.fileBlocked}><span className="pc-link" data-kind="blocked">{label}</span></Tooltip>

  // Read again once: the file was written over after the window was let at it.
  const onError = () => {
    if (reread.current) return setInfo({ ...info, kind: 'other', fileId: null })
    reread.current = true
    again()
  }
  if (alone && (kind === 'image' || kind === 'video')) return <Preview key={src} {...{ info, src, name, id, onError }} menu={items} onOpen={event => gallery.open(id, event.currentTarget)} />
  if (alone && kind === 'audio') return <ContextMenu items={items}><span className="pc-media" data-kind="audio"><span className="pc-media-name">{name}</span><Player sound src={src} name={name} t={t} onError={onError} /></span></ContextMenu>

  function open(event) {
    const page = pageFor(info, file, name)
    if (kind === 'failed') again()
    else if (src) gallery.open(id, event.currentTarget)
    else if (page) openPage(page)
    else void act(kind === 'document' ? 'open' : info.stored ? 'save' : 'reveal', file)
  }
  const place = info.shown && info.shown !== String(label) ? info.shown : null
  return <Tooltip label={place}><span className="pc-link-place"><ContextMenu items={items}>
    <Button variant="ghost" size="sm" className="pc-link" data-kind={kind} data-view={src ? id : undefined} onClick={open}>{label}</Button>
  </ContextMenu></span></Tooltip>
}

/** A web page an answer links to. */
export function WebLink({ href, children }) {
  const { t, notify } = useContext(ReplyContext)
  const { openLink, openOutside } = useGeneral()
  const items = [
    { label: t.openOutside, onSelect: () => openOutside(href) },
    { label: t.copyLink, onSelect: () => { void navigator.clipboard.writeText(href).then(() => notify(t.copied), () => notify(t.failed)) } },
  ]
  return <Tooltip label={href === String(children) ? null : href}><span className="pc-link-place"><ContextMenu items={items}>
    <Button variant="ghost" size="sm" className="pc-link" onClick={() => openLink(href)}>{children}</Button>
  </ContextMenu></span></Tooltip>
}
