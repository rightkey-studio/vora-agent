/** 精选: published works to look through, keep and start one's own canvas from. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, ScrollArea, Segmented, Select, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { caseFiles, caseTile, columnsOf, plainPrompt, promptParts } from './cases.mjs'
import { createPages } from './library.mjs'
import { sideways } from './stage.mjs'
import { Face, hoverPlay, useReadOn } from './Tile.jsx'
import { Viewer } from './Viewer.jsx'
import './featured.css'

const KIND = 'canvasFeatured'
const COLUMN = 240
const TYPING_MS = 250
const request = window.vora.request

/** What is typed, once the typing pauses. */
function useSettled(value) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (value === settled) return
    const timer = setTimeout(() => setSettled(value), TYPING_MS)
    return () => clearTimeout(timer)
  }, [value, settled])
  return settled
}

/** The user's own likes and favorites, shown at once and taken back when Vora refuses them. */
function useReactions(t) {
  const notify = useToast()
  const [changed, setChanged] = useState({})
  const sending = useRef(new Set())
  const put = (id, patch) => setChanged(old => ({ ...old, [id]: { ...old[id], ...patch } }))
  async function react(kind, item) {
    const key = kind + item.id
    if (sending.current.has(key)) return
    sending.current.add(key)
    const field = kind === 'like' ? 'liked' : 'favorited', on = !item[field]
    const said = ({ likes, liked, favorited }) => kind === 'like' ? { likes, liked } : { favorited }
    put(item.id, said({ likes: Math.max(0, item.likes + (on ? 1 : -1)), liked: on, favorited: on }))
    try { put(item.id, said((await request('canvas/cases/' + kind, { caseId: item.id, on })).case)) }
    catch { put(item.id, said(item)); notify(t.error) }
    finally { sending.current.delete(key) }
  }
  return [item => changed[item.id] ? { ...item, ...changed[item.id] } : item, react]
}

const Favorite = ({ t, item, react, ...rest }) => <Tooltip label={item.favorited ? t.unfavorite : t.favorite}>
  <Button size="icon" aria-label={t.favorite} aria-pressed={item.favorited} onClick={() => react('favorite', item)} {...rest}><Icon name="star" size={16} /></Button></Tooltip>

function Card({ t, tile, open, take, react }) {
  const { item } = tile
  return <li className="canvas-case" data-case={item.id} data-kind={item.kind} style={{ '--ratio': item.kind === 'video' ? 16 / 9 : tile.ratio }}>
    <button type="button" className="canvas-case-open" aria-label={tile.name} onClick={() => open(tile.key)} {...hoverPlay}>
      <Face tile={tile} />
      {item.kind === 'video' ? <span className="canvas-case-name"><b>{tile.name}</b><small>{item.author}</small></span>
        : <span className="canvas-case-by" aria-hidden="true"><span>{item.author}</span>{item.likes > 0 && <span><Icon name="heart" size={12} />{item.likes}</span>}</span>}
    </button>
    <div className="canvas-case-tools"><Button size="sm" variant="primary" onClick={() => take(tile)}>{t.remake}</Button><Favorite {...{ t, item, react }} /></div>
  </li>
}

function Wall({ t, kind, tiles, busy, ...card }) {
  const [wall, setWall] = useState(null)
  const [count, setCount] = useState(4)
  useLayoutEffect(() => {
    if (!wall) return
    const read = () => { if (wall.clientWidth) setCount(Math.max(1, Math.round(wall.clientWidth / COLUMN))) }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(wall)
    return () => watch.disconnect()
  }, [wall])
  const waiting = Array.from({ length: kind === 'video' ? 6 : 8 }, (_, index) => ({ key: index, ratio: .75 }))
  const draw = tile => tile.item ? <Card key={tile.key} {...{ t, tile }} {...card} /> : <li key={tile.key} className="canvas-case-waiting canvas-field" aria-hidden="true" />
  if (kind === 'video') return <ul className="canvas-cases" data-kind="video" aria-busy={busy || undefined}>{(tiles ?? waiting).map(draw)}</ul>
  return <div ref={setWall} className="canvas-cases" data-kind="image" aria-busy={busy || undefined}>
    {columnsOf(tiles ?? waiting, count).map((column, index) => <ul key={index}>{column.map(draw)}</ul>)}</div>
}

/** What stands beside a work in the viewer. */
function About({ t, lang, tile, show, take, react }) {
  const notify = useToast()
  const { item } = tile
  const files = caseFiles(item, lang)
  const copy = () => navigator.clipboard.writeText(plainPrompt(tile.prompt)).then(() => notify(t.copied), () => notify(t.error))
  return <aside className="canvas-about">
    {item.author && <small>{item.author}</small>}
    {files.length > 1 && <div className="canvas-about-files">{files.map((file, index) => <button key={file.key} type="button" aria-label={t.fileAt(index + 1, files.length)}
      aria-current={file.key === tile.key || undefined} onClick={() => show(file.key)}><Face tile={file} size={256} /></button>)}</div>}
    {tile.prompt.trim() ? <>
      <header><h3>{t.prompt}</h3><Tooltip label={t.copyPrompt}><Button size="icon" variant="ghost" aria-label={t.copyPrompt} onClick={copy}><Icon name="copy" size={16} /></Button></Tooltip></header>
      <ScrollArea key={tile.key} className="canvas-about-prompt"><p>{promptParts(tile.prompt).map((part, index) => part.slot ? <mark key={index}>{part.text}</mark> : part.text)}</p></ScrollArea>
    </> : <p className="canvas-about-prompt">{t.noPrompt}</p>}
    <footer><Button variant="primary" onClick={() => take(tile)}>{t.remake}</Button>
      <Tooltip label={item.liked ? t.unlike : t.like}><Button className="canvas-about-like" aria-label={t.like} aria-pressed={item.liked} onClick={() => react('like', item)}><Icon name="heart" size={16} />{item.likes > 0 && item.likes}</Button></Tooltip>
      <Favorite {...{ t, item, react }} /></footer>
  </aside>
}

/** The industries as one row that a wheel turns sideways; a menu where there is no room for them. */
function Industries({ t, lang, industries, value, choose }) {
  const row = useRef(null)
  useEffect(() => {
    const node = row.current
    if (!node) return
    const mark = () => { node.dataset.more = node.scrollLeft + node.clientWidth < node.scrollWidth - 1 ? 'end' : '' }
    const turn = event => {
      const by = sideways(event, node)
      if (by) { event.preventDefault(); node.scrollLeft += by }
    }
    mark()
    node.addEventListener('scroll', mark, { passive: true })
    node.addEventListener('wheel', turn, { passive: false })
    const watch = new ResizeObserver(mark)
    watch.observe(node)
    return () => { node.removeEventListener('scroll', mark); node.removeEventListener('wheel', turn); watch.disconnect() }
  }, [industries])
  const shown = industries.filter(item => item.count || item.code === value)
  if (!shown.length) return null
  return <>
    <div ref={row} className="canvas-industries" role="group" aria-label={t.industry}>
      <Button size="sm" variant="ghost" aria-pressed={!value} onClick={() => choose('')}>{t.allIndustries}</Button>
      {shown.map(item => <Button key={item.code} size="sm" variant="ghost" aria-pressed={item.code === value} onClick={() => choose(item.code)}>{item.name[lang]}<small>{item.count}</small></Button>)}
    </div>
    <Select className="canvas-industry" aria-label={t.industry} value={value || 'all'} onValueChange={next => choose(next === 'all' ? '' : next)}
      options={[{ value: 'all', label: t.allIndustries }, ...shown.map(item => ({ value: item.code, label: item.name[lang] }))]} />
  </>
}

/**
 * @param {object} props
 * @param {'zh' | 'en'} props.lang
 * @param {object} props.t Copy of the mode.
 * @param {boolean} props.hidden Another page is open: this one keeps its filters and place in the list behind it.
 * @param {boolean} props.visible It is on screen.
 * @param {(tile: object) => void} props.onTake Start a canvas from this file of a work.
 */
export function Featured({ lang, t, hidden, visible, onTake }) {
  const [kind, setKind] = useState(() => localStorage.getItem(KIND) === 'image' ? 'image' : 'video')
  const [industry, setIndustry] = useState('')
  const [typed, setTyped] = useState('')
  const [favorites, setFavorites] = useState(false)
  const [industries, setIndustries] = useState([])
  const [viewed, setViewed] = useState(null)
  const [looks, setLooks] = useState(0)
  const [pages] = useState(createPages)
  const state = useSyncExternalStore(pages.subscribe, pages.getSnapshot)
  const [current, react] = useReactions(t)
  const list = useRef(null), end = useRef(null), last = useRef(null)
  const keyword = useSettled(typed.trim())
  const filter = { kind, ...(keyword && { keyword }), ...(favorites && { favorites }) }

  useEffect(() => {
    const keep = last.current === kind
    last.current = kind
    list.current?.scrollTo({ top: 0 })
    void pages.show(async cursor => {
      const page = await request('canvas/cases/list', { ...filter, ...(industry && { industry }), ...(cursor && { cursor }) })
      return { tiles: page.cases.map(item => ({ key: item.id, name: item.title.zh, asset: null, item })), cursor: page.cursor }
    }, { keep })
  }, [kind, industry, keyword, favorites])
  useEffect(() => {
    let live = true
    request('canvas/cases/industries', filter).then(answer => { if (live) setIndustries(answer.industries) }, () => { /* The list below says what is wrong; the row keeps what it had. */ })
    return () => { live = false }
  }, [kind, keyword, favorites, looks])
  useEffect(() => {
    if (!visible) return
    const look = () => { if (document.visibilityState === 'visible') { setLooks(count => count + 1); void pages.refresh() } }
    look()
    window.addEventListener('focus', look)
    return () => window.removeEventListener('focus', look)
  }, [visible])
  useReadOn(end, state, pages)

  const items = useMemo(() => state.tiles?.map(row => current(row.item)), [state.tiles, current])
  const tiles = items?.map(item => caseTile(item, lang)) ?? null
  const files = viewed ? items?.flatMap(item => caseFiles(item, lang)) ?? [] : []
  useEffect(() => { if (viewed && files.findIndex(tile => tile.key === viewed) > files.length - 6) void pages.more() }, [viewed, files.length])
  const shown = files.find(tile => tile.key === viewed)
  const take = tile => { setViewed(null); onTake(tile) }
  const none = tiles && !tiles.length && !state.busy
  return <>
    <header className="content-band canvas-featured-band" data-away={hidden || undefined}><h1>{t.featured}</h1>
      <Segmented label={t.type} value={kind} onValueChange={next => { localStorage.setItem(KIND, next); setKind(next); setIndustry('') }}
        options={[{ value: 'video', label: t.videos }, { value: 'image', label: t.pictures }]} />
      <Industries {...{ t, lang, industries }} value={industry} choose={setIndustry} />
      <div className="canvas-band-end"><Input type="search" value={typed} maxLength={100} aria-label={t.searchFeatured} placeholder={t.searchFeatured} onChange={event => setTyped(event.target.value)} />
        <Tooltip label={t.onlyFavorites} side="bottom"><Button size="icon" variant="ghost" className="canvas-only" aria-label={t.onlyFavorites} aria-pressed={favorites} onClick={() => setFavorites(!favorites)}><Icon name="star" size={16} /></Button></Tooltip></div>
    </header>
    <ScrollArea ref={list} className={'share-stage canvas-featured' + (hidden ? ' canvas-away' : '')}>
      {state.failed === 'first' ? <div className="canvas-assets-say" role="alert"><p>{t.filesFailed}</p><Button size="sm" onClick={pages.retry}>{t.retry}</Button></div>
        : none ? <div className="canvas-assets-say"><p>{keyword || industry ? t.noMatchFiles : favorites ? t.noFavorites : t.noFeatured}</p></div>
        : <Wall {...{ t, kind, tiles, react, take }} busy={state.busy} open={setViewed} />}
      <div ref={end} className="canvas-files-end">{state.failed === 'more' && <Button size="sm" onClick={pages.retry}>{t.retry}</Button>}</div>
    </ScrollArea>
    {shown && <Viewer {...{ t }} tiles={files} at={viewed} go={setViewed} close={() => setViewed(null)}
      origin={() => list.current?.querySelector(`[data-case="${CSS.escape(shown.item.id)}"] .canvas-face`)}
      side={<About {...{ t, lang, take, react }} tile={shown} show={setViewed} />} />}
  </>
}
