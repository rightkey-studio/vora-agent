/** What every view of a group draws: its picture, its members' faces and the words they say. */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { AvatarCache, PartnerAvatar, createAvatarCache } from '../../../packages/partners/ui/avatars.js'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { markAlone } from '../conversation/files.mjs'
import { useRead } from '../partners/parts.jsx'
import { mentionsIn } from './state.mjs'
import './groups.css'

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

/** The pictures a group may have without one of its own. */
export const ICONS = ['tasks:255', 'paint:40', 'terminal:170', 'chat:300', 'play:40', 'star:70', 'globe:170', 'heart:40', 'music:300', 'folder:118', 'puzzle:255'].map(name => 'icon:' + name)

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
 * A group's picture, the size of its place. Without one it wears its members' faces, four at most.
 * @param {object} props `members` are IDs; `picture` is a chosen image the Host does not have yet.
 */
export function GroupFace({ id, avatar, members, picture }) {
  const [kind, icon, hue] = avatar.split(':')
  if (picture) return <span className="gc-tile" aria-hidden="true"><img src={picture} alt="" draggable={false} /></span>
  if (kind === 'icon') return <span className="gc-tile" data-kind="icon" style={{ '--hue': hue }} aria-hidden="true"><Icon name={icon} /></span>
  if (kind === 'upload') return <span className="gc-tile" aria-hidden="true"><Uploaded id={id} avatar={avatar} /></span>
  const shown = members.slice(0, 4)
  return <span className="gc-tile" data-kind="faces" data-count={shown.length} aria-hidden="true">{shown.length ? shown.map(id => <Face key={id} id={id} />) : <Icon name="chat" />}</span>
}
export const GroupFaceOf = ({ group }) => <GroupFace id={group.id} avatar={group.avatar} members={group.members.map(row => row.id)} />

/** Marks a conversation that a group handed out. */
export const FromGroup = ({ name, t }) => <Tooltip label={t.from(name)}><span className="from-group" role="img" aria-label={t.from(name)}><Icon name="group" size={14} absoluteStrokeWidth={false} /></span></Tooltip>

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
