/** What was said and sent in a group. Choosing a result goes to it in the conversation. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, Dialog, Input, Segmented } from '../../../packages/ui/index.jsx'
import { clock as lengthOf } from '../../../packages/ui/player.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { timeAgo } from '../time.mjs'
import { maskText } from '../../../packages/client-api/tool-details.mjs'
import { useLook } from '../conversation/ReplyFile.jsx'
import { Face } from './parts.jsx'
import { foundIn, isImage, isVideo, namesOf, plain } from './state.mjs'

const KINDS = ['text', 'image', 'video', 'link', 'file']
const PAUSE_MS = 150
const PAGE = 50

/** A picture or video as large as its place; its file is read when it comes near. */
function Shot({ message, attachment, name, video, onClick }) {
  const place = useRef(null)
  const [near, setNear] = useState(false)
  const [length, setLength] = useState(null)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setNear(true); watch.disconnect() } }, { rootMargin: '200px' })
    watch.observe(place.current)
    return () => watch.disconnect()
  }, [])
  const file = useMemo(() => near ? { groupId: message.groupId, messageId: message.id, attachment } : null, [near])
  const [info] = useLook(file)
  const src = info?.fileId && '/media/' + info.fileId
  return <button ref={place} type="button" className="gc-shot" aria-label={name} onClick={onClick}>
    {src && (video ? <video src={src + '#t=0.1'} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" onLoadedMetadata={({ currentTarget: { duration } }) => setLength(duration)} /> : <img src={src} alt="" draggable={false} />)}
    {video && <span aria-hidden="true"><Icon name="play" size={12} />{length > 0 && length < Infinity && lengthOf(length)}</span>}</button>
}

/** What a message brings of one kind: `{ key, attachment, name }` of a picture or video, `{ key, name }` of the rest. */
function broughtBy({ content: { images = [], files = [], links = [] } }, kind) {
  const file = row => ({ key: row.id ?? row.path, name: row.name, attachment: row.id ? { id: row.id } : { path: row.path } })
  if (kind === 'image') return [...images.map(row => ({ key: row.id, name: row.name, attachment: { id: row.id, mediaType: row.mediaType } })), ...files.filter(row => isImage(row.name)).map(file)]
  if (kind === 'video') return files.filter(row => isVideo(row.name)).map(file)
  if (kind === 'link') return links.map(link => ({ key: link, name: maskText(link) }))
  return files.filter(row => !isImage(row.name) && !isVideo(row.name)).map(file)
}

/** @param {object} props `request` asks about this group; `jump` takes the ID of a message. */
export function GroupSearch({ t, clock, act, request, close, jump }) {
  const [kind, setKind] = useState('text')
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  // What was found, and for what: the last results stay until the next are there.
  const [found, setFound] = useState({ kind: 'text', term: '', messages: [], hasMore: false })
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState(false)
  const current = useRef(null)
  const turn = useRef(0)
  const term = query.trim()
  const read = async (beforeSeq, messages = []) => {
    const mine = ++turn.current
    setReading(true)
    try {
      const page = kind === 'text' && !term ? { messages: [], hasMore: false } : await request('groups/search', { query: term, kind, limit: PAGE, ...(beforeSeq && { beforeSeq }) })
      if (mine !== turn.current) return
      setFound({ kind, term, messages: [...messages, ...page.messages], hasMore: page.hasMore })
      setFailed(false)
    } catch { if (mine === turn.current) setFailed(true) }
    finally { if (mine === turn.current) setReading(false) }
  }
  useEffect(() => {
    const timer = setTimeout(read, term && term !== found.term ? PAUSE_MS : 0)
    return () => { clearTimeout(timer); turn.current++ }
  }, [term, kind])
  const media = found.kind === 'image' || found.kind === 'video'
  const rows = useMemo(() => found.kind === 'text' ? found.messages.map(message => ({ message, key: message.id, name: plain(message.content.text ?? '') || namesOf(message) }))
    : found.messages.flatMap(message => broughtBy(message, found.kind).map(row => ({ ...row, message, key: message.id + ':' + row.key }))), [found])
  const index = Math.min(at, rows.length - 1)
  useLayoutEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }) }, [index])
  const whose = ({ author }) => author.kind === 'user' ? t.you : act.nameOf(author.id, { author })
  const marked = text => {
    const [before, word, after] = foundIn(text, found.term)
    return <>{before}{word && <mark>{word}</mark>}{after}</>
  }
  const settled = !reading && found.kind === kind && found.term === term
  const keys = event => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || !rows.length) return
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (event.key === 'Enter') { event.preventDefault(); if (settled) jump(rows[index].message.id) }
    else if (move && !media) { event.preventDefault(); setAt((index + move + rows.length) % rows.length) }
  }
  return <Dialog open className="chat-search gc-search" title={t.search} closeLabel={t.close} onOpenChange={open => { if (!open) close() }}>
    <Input autoFocus type="search" id="group-query" aria-label={t.search} placeholder={t.searchHint[kind]} value={query} onChange={event => { setQuery(event.target.value); setAt(0) }} onKeyDown={keys} />
    <Segmented label={t.kind} value={kind} onValueChange={next => { setKind(next); setAt(0) }} options={KINDS.map(value => ({ value, label: t.kinds[value] }))} />
    <div className="chat-matches">
      {failed ? <p role="alert">{t.searchFailed}</p> : media ? <div className="gc-wall">{rows.map(row => <Shot key={row.key} {...row} video={found.kind === 'video'} onClick={() => jump(row.message.id)} />)}</div>
        : rows.map((row, order) => <Button key={row.key} variant="ghost" ref={order === index ? current : undefined} aria-current={order === index ? 'true' : undefined} onClick={() => jump(row.message.id)}>
          {row.message.author.kind === 'user' ? <span className="gc-me" aria-hidden="true">{t.you}</span> : <Face id={row.message.author.id} />}
          <span className="gc-why"><span>{marked(row.name)}</span><small>{whose(row.message)}</small></span><small>{timeAgo(clock, row.message.createdAt)}</small></Button>)}
      {!failed && found.hasMore && <Button variant="ghost" className="gc-more" disabled={reading} onClick={() => read(found.messages.at(-1).seq, found.messages)}>{t.moreResults}</Button>}
      {!failed && settled && !rows.length && (kind !== 'text' || term) && <p role="status">{term ? t.noMatch(term) : t.noneOf(t.kinds[kind])}</p>}
    </div>
  </Dialog>
}
