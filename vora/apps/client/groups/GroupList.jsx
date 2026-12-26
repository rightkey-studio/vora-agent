/** The groups in the sidebar. */
import React, { useEffect, useState } from 'react'
import { Button } from '../../../packages/ui/index.jsx'
import { timeAgo } from '../time.mjs'
import { CrewProvider, GroupFaceOf } from './parts.jsx'
import { namesOf, plain } from './state.mjs'

/** The user's groups, read again whenever one of them changes. */
export function useGroups() {
  const [groups, setGroups] = useState([])
  useEffect(() => {
    let version = 0
    const refresh = () => {
      const current = ++version
      window.vora.request('groups/list', {}).then(({ groups }) => { if (current === version) setGroups(groups) }, () => { /* The lists beside this one say the Host is away; the last rows stay. */ })
    }
    refresh()
    const unsubscribe = window.vora.subscribe(event => {
      if (event.type === 'groups.changed' || event.type === 'host.status' && event.state === 'ready') refresh()
    })
    window.addEventListener('vora:roster-change', refresh)
    return () => { version++; unsubscribe(); window.removeEventListener('vora:roster-change', refresh) }
  }, [])
  return groups
}

/** What was said last, with who said it, unless that was the user. */
export function lastOf({ last }) {
  if (!last) return ''
  const text = plain(last.content.text ?? '') || namesOf(last)
  return last.author.kind === 'partner' ? last.author.name + '：' + text : text
}

/** @param {object} props `partners` is everyone, for their faces; `current` is the open group. */
export function GroupRows({ groups, partners, avatars, current, t, open }) {
  return <CrewProvider {...{ partners, avatars }}>{groups.map(group => <div key={group.id} className="partner-item">
    <Button variant="ghost" className="partner-row" aria-current={current === group.id ? 'page' : undefined} onClick={() => open(group.id)}><GroupFaceOf group={group} />
      <span className="partner-label"><span><span>{group.name}</span>{group.asking ? <small className="gc-wants">{t.wantsYou}</small> : group.last && <small>{timeAgo(t, group.last.createdAt)}</small>}</span>
        <small>{lastOf(group) || t.nothingSaid}</small></span></Button></div>)}</CrewProvider>
}
