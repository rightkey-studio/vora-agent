/** 资产: the user's cloud files, subjects and folders beside whatever page is open. */
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, ScrollArea, Segmented, Select, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { hoverPlay } from '../../../packages/ui/player.jsx'
import { Face, dragged, useLabel, useReadOn } from './Tile.jsx'
import { Viewer } from './Viewer.jsx'
import { FolderTree, WaitingRows } from './Folders.jsx'
import { createFolderLists, createPages, fileTile, pictureTile, subjectTile } from './library.mjs'
import './assets.css'
import './folders.css'

const FILE_TYPES = ['image', 'gif', 'video', 'audio', 'text']
const SUBJECT_TYPES = ['character', 'scene', 'prop', 'style']
const TYPING_MS = 250
const request = window.vora.request

/** Where the panel stands: a tab, and inside 文件夹 or 主体库 what was opened. */
const sources = {
  files: ({ type, keyword }) => async cursor => {
    const page = await request('canvas/files/list', { ...(type && { type }), ...(keyword && { keyword }), ...(cursor && { cursor }) })
    return { tiles: page.files.map(fileTile), cursor: page.cursor }
  },
  subjects: ({ type, keyword }) => async cursor => {
    const page = await request('canvas/subjects/list', { ...(type && { type }), ...(keyword && { keyword }), ...(cursor && { cursor }) })
    return { tiles: page.subjects.map(subjectTile), cursor: page.cursor }
  },
  folder: ({ id }) => async cursor => {
    const page = await request('canvas/folders/items', { folderId: id, ...(cursor && { cursor }) })
    return { tiles: page.items.map(item => item.file ? fileTile(item.file) : subjectTile(item.subject)), cursor: page.cursor }
  },
  subject: ({ id }) => async () => ({ tiles: (await request('canvas/subjects/read', { subjectId: id })).pictures.map(pictureTile), cursor: null }),
}

/** The folders, read again whenever the panel is looked at. */
function useFolders(wanted, looks) {
  const [state, setState] = useState({ folders: null, failed: false })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!wanted) return
    let live = true
    request('canvas/folders/list', {}).then(({ folders }) => { if (live) setState({ folders, failed: false }) }, () => { if (live) setState(old => ({ ...old, failed: !old.folders })) })
    return () => { live = false }
  }, [wanted, looks, tries])
  return { ...state, retry: () => { setState({ folders: null, failed: false }); setTries(tries + 1) } }
}

function Wall({ t, state, pages, empty, open, use, lead }) {
  const end = useRef(null)
  const { tiles, busy, failed } = state
  useReadOn(end, state, pages)
  if (failed === 'first') return <div className="canvas-assets-say" role="alert"><p>{t.filesFailed}</p><Button size="sm" onClick={pages.retry}>{t.retry}</Button></div>
  if (tiles && !tiles.length && !busy) return lead ? null : <div className="canvas-assets-say"><p>{empty}</p></div>
  return <>
    <ul className="canvas-files" aria-busy={busy || undefined}>
      {tiles ? tiles.map(tile => <li key={tile.key} data-tile={tile.key}>
        <button type="button" className="canvas-file" onClick={() => open(tile)} {...hoverPlay} {...dragged(use, tile)}>
          <Face tile={tile} /><span><b>{tile.name}</b>{tile.type === 'subject' && <small>{t.subjectTypes[tile.subject]}</small>}</span></button>
        {use && <Tooltip label={useLabel(t, use, tile)}><Button size="icon" className="canvas-file-use" aria-label={useLabel(t, use, tile) + ' ' + tile.name} aria-pressed={use.drags ? undefined : use.has(tile)} onClick={() => use.toggle(tile)}>
          <Icon name={use.has(tile) ? 'check' : 'plus'} size={16} /></Button></Tooltip>}
      </li>) : Array.from({ length: 6 }, (_, index) => <li key={index} className="canvas-file-waiting canvas-field" aria-hidden="true" />)}
    </ul>
    <div ref={end} className="canvas-files-end">{failed === 'more' && <Button size="sm" onClick={pages.retry}>{t.retry}</Button>}</div>
  </>
}

function Library({ t, visible, use }) {
  const [tab, setTab] = useState('files')
  const [type, setType] = useState({ files: '', subjects: '' })
  const [words, setWords] = useState({ files: '', subjects: '' })
  // What was opened on the way in, the innermost last: a folder's own page, and a subject anywhere.
  const [path, setPath] = useState([])
  const [unfolded, setUnfolded] = useState(() => new Set())
  // The file shown large, and the folder of the tree it was opened in.
  const [viewed, setViewed] = useState(null)
  const [looks, setLooks] = useState(0)
  const [pages] = useState(createPages)
  const state = useSyncExternalStore(pages.subscribe, pages.getSnapshot)
  const [lists] = useState(() => createFolderLists(id => sources.folder({ id })))
  const list = useRef(null), shownAt = useRef(null), treeTop = useRef(0)
  const here = path.at(-1)
  const folders = useFolders(visible && tab === 'folders', looks)
  const kind = here?.kind ?? tab
  const typed = words[kind]?.trim() ?? '', chosen = type[kind] ?? ''
  const place = kind + ':' + (here?.id ?? '')

  useEffect(() => {
    if (kind === 'folders') return
    const again = shownAt.current?.place === place
    const show = () => {
      shownAt.current = { place, typed }
      list.current?.scrollTo({ top: 0 })
      void pages.show(sources[kind](here ?? { type: chosen, keyword: typed }), { keep: again })
    }
    if (!again || shownAt.current.typed === typed) return show()
    const timer = setTimeout(show, TYPING_MS)
    return () => clearTimeout(timer)
  }, [place, typed, chosen])
  // The same library is also filled from the website and by partners.
  useEffect(() => {
    if (!visible) return
    const look = () => { if (document.visibilityState === 'visible') { setLooks(count => count + 1); if (shownAt.current) void pages.refresh() } }
    look()
    window.addEventListener('focus', look)
    return () => window.removeEventListener('focus', look)
  }, [visible])
  // The tree is found again where it was left.
  useLayoutEffect(() => { if (kind === 'folders') list.current?.scrollTo({ top: treeTop.current }) }, [kind])
  // What the arrows of the viewer go through ends with the pages read so far; coming near the end reads on.
  const viewing = viewed?.folder ? lists.of(viewed.folder) : pages
  const files = useSyncExternalStore(viewing.subscribe, viewing.getSnapshot).tiles?.filter(tile => tile.type !== 'subject') ?? []
  useEffect(() => { if (viewed && files.findIndex(tile => tile.key === viewed.key) > files.length - 6) void viewing.more() }, [viewed, files.length])

  const enter = next => { setPath([...path, next]) }
  const open = (tile, folder) => tile.type === 'subject' ? enter({ kind: 'subject', id: tile.id, name: tile.name }) : setViewed({ key: tile.key, folder })
  const parent = here?.id ?? null
  const inside = tab === 'folders' && here?.kind !== 'subject' && folders.folders?.some(folder => folder.parentId === parent)
  const opened = { has: id => unfolded.has(id), toggle: id => setUnfolded(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next }) }
  const options = (types, names) => [{ value: 'all', label: t.allTypes }, ...types.map(value => ({ value, label: names[value] }))]
  const wall = tile => use && { label: useLabel(t, use, tile), act: () => { use.toggle(tile); if (use.drags) setViewed(null) } }
  const current = viewed && files.find(tile => tile.key === viewed.key), action = current && wall(current)
  return <div className="share-stage canvas-assets-body">
    <Segmented label={t.assets} value={tab} onValueChange={next => { setTab(next); setPath([]) }}
      options={[{ value: 'files', label: t.allFiles }, { value: 'subjects', label: t.subjects }, { value: 'folders', label: t.folders }]} />
    {here ? <div className="canvas-find"><Tooltip label={t.back}><Button size="icon" variant="ghost" aria-label={t.back} onClick={() => setPath(path.slice(0, -1))}><Icon name="chevronLeft" size={16} /></Button></Tooltip><h2>{here.name}</h2></div>
      : tab !== 'folders' && <div className="canvas-find">
        <Input key={tab} type="search" value={words[tab]} maxLength={100} aria-label={t.searchIn[tab]} placeholder={t.searchIn[tab]} onChange={event => setWords({ ...words, [tab]: event.target.value })} />
        <Select key={tab + '-type'} aria-label={t.type} value={type[tab] || 'all'} onValueChange={value => setType({ ...type, [tab]: value === 'all' ? '' : value })}
          options={tab === 'files' ? options(FILE_TYPES, t.fileTypes) : options(SUBJECT_TYPES, t.subjectTypes)} /></div>}
    <ScrollArea ref={list} className="canvas-assets-list" onScroll={event => { if (kind === 'folders') treeTop.current = event.currentTarget.scrollTop }}>
      {inside && <FolderTree {...{ t, parent, opened, lists, looks, use, open }} folders={folders.folders} seeAll={({ id, name }) => enter({ kind: 'folder', id, name })} />}
      {kind === 'folders' ? folders.failed ? <div className="canvas-assets-say" role="alert"><p>{t.foldersFailed}</p><Button size="sm" onClick={folders.retry}>{t.retry}</Button></div>
        : !folders.folders ? <ul className="canvas-tree" aria-busy="true"><WaitingRows rows={4} /></ul> : !inside && <div className="canvas-assets-say"><p>{t.noFolders}</p></div>
        : <Wall key={place} {...{ t, state, pages, open, use }} lead={inside} empty={typed || chosen ? t.noMatchFiles : kind === 'folder' ? t.emptyFolder : kind === 'subject' ? t.emptySubject : t.noneOf[kind]} />}
    </ScrollArea>
    {current && <Viewer {...{ t }} tiles={files} at={viewed.key} go={key => setViewed({ ...viewed, key })} close={() => setViewed(null)}
      origin={key => list.current?.querySelector(`${viewed.folder ? `[data-in="${CSS.escape(viewed.folder)}"]` : ''}[data-tile="${CSS.escape(key)}"] .canvas-face`)}
      action={action && <Button size="sm" onClick={action.act}><Icon name={use.has(current) ? 'check' : 'plus'} size={14} />{action.label}</Button>} />}
  </div>
}

/**
 * @param {object} props
 * @param {'side' | 'full' | null} props.open Beside the page, in its place, or closed.
 * @param {(next: 'side' | 'full' | null) => void} props.setOpen
 * @param {{ say: string, does: string, act: () => void } | undefined} props.stop What keeps the library from being read.
 * @param {string | null | undefined} props.account Whose library it is.
 * @param {{ drags?: boolean, has(tile: object): boolean, toggle(tile: object): void } | null} props.use Takes files along with what is written on the page. `drags`: they are put on the open canvas instead, also by dragging.
 */
export function Assets({ t, open, setOpen, stop, account, use }) {
  // Opened once, it keeps its place in the list while it is closed.
  const [opened, setOpened] = useState(false)
  useEffect(() => { if (open) setOpened(true) }, [open])
  const full = open === 'full'
  const size = full ? t.toSide : t.toFull
  return <section id="canvas-assets" className="canvas-assets" aria-label={t.assets} inert={!open} data-open={open ?? undefined}><div className="canvas-assets-in">
    <header className="content-band"><h1>{t.assets}</h1><div className="canvas-band-end">
      <Tooltip label={size} side="bottom"><Button size="icon" variant="ghost" aria-label={size} aria-pressed={full} onClick={() => setOpen(full ? 'side' : 'full')}><Icon name={full ? 'shrink' : 'expand'} size={16} /></Button></Tooltip>
      <Tooltip label={t.close} side="bottom" keys={['Esc']}><Button size="icon" variant="ghost" aria-label={t.close} onClick={() => setOpen(null)}><Icon name="close" size={16} /></Button></Tooltip></div></header>
    {stop ? <div className="share-stage canvas-blank"><p>{stop.say}</p><Button onClick={stop.act}>{stop.does}</Button></div>
      : opened && account ? <Library key={account} {...{ t, use }} visible={Boolean(open)} /> : <div className="share-stage" />}
  </div></section>
}
