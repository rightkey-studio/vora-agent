/** The cloud library's folders as a tree: what is in an open folder hangs from it on branch lines. */
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { hoverPlay } from '../../../packages/ui/player.jsx'
import { Face, dragged, useLabel } from './Tile.jsx'

// An open folder lists this many of its files; the rest are on its own page.
const FILES = 4

/** Rows in the place of a list that takes noticeably long. */
export const WaitingRows = ({ rows }) => Array.from({ length: rows }, (_, index) => <li key={index} className="canvas-kid-waiting" aria-hidden="true" />)

function File({ t, tile, folder, use, open }) {
  const used = use?.has(tile)
  return <li className="canvas-kid" data-in={folder} data-tile={tile.key}>
    <button type="button" className="canvas-kid-open" onClick={() => open(tile, folder)} {...hoverPlay} {...dragged(use, tile)}>
      <Face tile={tile} size={256} /><span>{tile.name}</span>{tile.type === 'subject' && <small>{t.subjectTypes[tile.subject]}</small>}</button>
    {use && <Tooltip label={useLabel(t, use, tile)}><Button size="icon" variant="ghost" className="canvas-kid-use" aria-label={useLabel(t, use, tile) + ' ' + tile.name} aria-pressed={use.drags ? undefined : used} onClick={() => use.toggle(tile)}>
      <Icon name={used ? 'check' : 'plus'} size={16} /></Button></Tooltip>}
  </li>
}

function Contents({ folder, folders, branch, ...shared }) {
  const { t, lists, looks, use, open, seeAll } = shared
  const [list] = useState(() => lists.of(folder.id))
  const { tiles, more, failed } = useSyncExternalStore(list.subscribe, list.getSnapshot)
  useEffect(() => { void list.refresh() }, [looks])
  return <ul aria-busy={!tiles && !failed || undefined}>
    {folders.map(branch)}
    {tiles?.slice(0, FILES).map(tile => <File key={tile.key} {...{ t, tile, use, open }} folder={folder.id} />)}
    {!folders.length && !tiles && !failed && <WaitingRows rows={1} />}
    {failed === 'first' && <li className="canvas-kid-say" role="alert">{t.filesFailed}<Button size="sm" onClick={list.retry}>{t.retry}</Button></li>}
    {!folders.length && tiles?.length === 0 && <li className="canvas-kid-say">{t.emptyFolder}</li>}
    {(more || tiles?.length > FILES) && <li className="canvas-kid-all"><Button size="sm" variant="ghost" onClick={() => seeAll(folder)}>{t.seeAll}<Icon name="chevronRight" size={12} /></Button></li>}
  </ul>
}

/**
 * @param {object} props
 * @param {{ id: string, name: string, parentId: string | null }[]} props.folders Every folder of the account.
 * @param {string | null} props.parent Whose folders stand at the top; null for the outermost.
 * @param {{ has(id: string): boolean, toggle(id: string): void }} props.opened Which folders are open.
 * @param {ReturnType<import('./library.mjs').createFolderLists>} props.lists
 * @param {number} props.looks Counts the times the panel was looked at; open folders are read again with each.
 * @param {{ has(tile: object): boolean, toggle(tile: object): void } | null} props.use
 * @param {(tile: import('./library.mjs').Tile, folder: string) => void} props.open
 * @param {(folder: { id: string, name: string }) => void} props.seeAll
 */
export function FolderTree({ folders, parent, opened, ...shared }) {
  const within = id => folders.filter(folder => folder.parentId === id)
  const branch = folder => {
    const open = opened.has(folder.id)
    return <li key={folder.id}>
      <Button variant="ghost" className="canvas-folder" aria-expanded={open} onPointerEnter={() => { shared.lists.of(folder.id) }} onClick={() => opened.toggle(folder.id)}>
        <Icon name={open ? 'folderOpen' : 'folder'} size={16} absoluteStrokeWidth={false} /><span>{folder.name}</span><Icon name="chevronRight" size={14} /></Button>
      {open && <Contents {...{ folder, branch }} folders={within(folder.id)} {...shared} />}
    </li>
  }
  return <ul className="canvas-tree" aria-label={shared.t.folders}>{within(parent).map(branch)}</ul>
}
