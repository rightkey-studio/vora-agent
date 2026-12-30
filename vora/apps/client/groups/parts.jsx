/** What every view of a group draws: its picture, its members' faces and the words they say. */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AvatarCache, PartnerAvatar, createAvatarCache } from '../../../packages/partners/ui/avatars.js'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { readAvatar } from '../../../packages/partners/core/groups/avatar.js'
import { markAlone } from '../conversation/files.mjs'
import { useRead } from '../partners/parts.jsx'
import { mentionsIn } from './state.mjs'
import './groups.css'

/**
 * An answer of the user's. Once given, its card stays as it is until it is told that it is settled, so nothing is answered twice; one that fails can be given again.
 * @param {(error: Error) => void} report
 * @returns {[boolean, (run: () => Promise<unknown>) => Promise<void>]}
 */
export function useSettle(report) {
  const [busy, setBusy] = useState(false), settling = useRef(false)
  return [busy, async run => {
    if (settling.current) return
    settling.current = true
    setBusy(true)
    try { await run() } catch (error) {
      report(error)
      settling.current = false
      setBusy(false)
    }
  }]
}

/** Everyone there is, by ID: a group knows its members by ID and name alone. */
const Crew = createContext(new Map())
export const useCrew = () => useContext(Crew)

/** @param {object} props `partners` is everyone; without it they are read, and read again when they change. */
export function CrewProvider({ partners, avatars, children }) {
  return partners ? <CrewOf {...{ partners, avatars }}>{children}</CrewOf> : <ReadCrew avatars={avatars}>{children}</ReadCrew>
}
function ReadCrew(props) {
  const { value, reload } = useRead(async () => {
    const { partners, hidden } = await window.vora.request('partners/list', {})
    return [...partners, ...hidden]
  })
  useEffect(() => {
    window.addEventListener('vora:roster-change', reload)
    const unsubscribe = window.vora.subscribe(event => { if (event.type === 'partners.changed') reload() })
    return () => { window.removeEventListener('vora:roster-change', reload); unsubscribe() }
  }, [reload])
  return <CrewOf partners={value ?? []} {...props} />
}
function CrewOf({ partners, avatars, children }) {
  const crew = useMemo(() => new Map(partners.map(row => [row.id, row])), [partners])
  const [own] = useState(() => avatars ?? createAvatarCache(partnerId => window.vora.request('partners/avatar', { partnerId })))
  return <AvatarCache.Provider value={own}><Crew.Provider value={crew}>{children}</Crew.Provider></AvatarCache.Provider>
}

/** A partner's face by its ID. One that is gone, or not read yet, has the plain one. */
export function Face({ id }) {
  return <PartnerAvatar partner={useCrew().get(id) ?? { id, kind: 'partner', avatar: '' }} />
}

export const Small = ({ icon, label, ...props }) => <Tooltip label={label}><Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={14} /></Button></Tooltip>

const pictures = createAvatarCache(groupId => window.vora.request('groups/avatar', { groupId }))
function Uploaded({ id, avatar }) {
  const [url, setUrl] = useState(() => pictures.loaded({ id, avatar }))
  useEffect(() => {
    let live = true
    setUrl(pictures.loaded({ id, avatar }))
    pictures.url({ id, avatar }).then(value => { if (live) setUrl(value) }, () => { /* The empty tile stays. */ })
    return () => { live = false }
  }, [id, avatar])
  return url && <img src={url} alt="" draggable={false} />
}

/**
 * A group's picture, the size of its place.
 * @param {object} props `picture` is a chosen image the Host does not have yet; `small` is where only one letter of words can be read.
 */
export function GroupFace({ id, avatar, picture, small }) {
  if (picture) return <span className="gc-tile" aria-hidden="true"><img src={picture} alt="" draggable={false} /></span>
  const { kind, icon, words, hue } = readAvatar(avatar) ?? {}
  if (!kind) return <span className="gc-tile" aria-hidden="true"><Uploaded id={id} avatar={avatar} /></span>
  return <span className="gc-tile" data-kind={kind} style={{ '--hue': hue }} aria-hidden="true">{icon ? <Icon name={icon} /> : <Letters words={small ? words.slice(0, 1) : words} />}</span>
}
export const GroupFaceOf = ({ group, small }) => <GroupFace id={group.id} avatar={group.avatar} small={small} />

/** Latin words stay on one line; others stand two by two. */
function Letters({ words }) {
  const narrow = words.every(word => /^[\x21-\x7e]$/.test(word))
  const lines = words.length > 2 && !narrow ? [words.slice(0, 2), words.slice(2)] : [words]
  return <b data-fit={narrow ? Math.ceil(words.length / 2) : words.length > 2 ? 3 : words.length}>{lines.map((line, index) => <span key={index}>{line.join('')}</span>)}</b>
}

/** Names after an @, in the user's plain words. */
export const Words = ({ text, names }) => mentionsIn(text, names).map((part, index) => part.named ? <b key={index} className="gc-at">{part.text}</b> : part.text)

/** The same in the Markdown of a partner: HTML plugins for `MarkdownText`. Code and links keep their words. */
export function namePlugins(names) {
  const named = () => tree => {
    ;(function walk(node) {
      if (node.tagName === 'code' || node.tagName === 'a' || !node.children) return
      node.children = node.children.flatMap(child => {
        if (child.type !== 'text') { walk(child); return [child] }
        return mentionsIn(child.value, names).map(part => part.named ? { type: 'element', tagName: 'b', properties: { className: ['gc-at'] }, children: [{ type: 'text', value: part.text }] } : { type: 'text', value: part.text })
      })
    })(tree)
  }
  return [markAlone, named]
}
