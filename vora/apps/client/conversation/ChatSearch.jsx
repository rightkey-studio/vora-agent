/** Search the same conversation summaries the sidebar receives. */
import React, { useLayoutEffect, useRef, useState } from 'react'
import { Button, Dialog, Input } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { plainText } from '../../../packages/partners/ui/timeline.js'

/** @param {object} props Current sidebar rows, the groups, localized labels and navigation actions. A partner kept out of the sidebar is reached from here. */
export function ChatSearch({ rows, groups = [], t, target, close, failed }) {
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(0)
  const input = useRef(null)
  const selected = useRef(null)
  const term = query.trim().toLocaleLowerCase()
  const matches = [...groups, ...rows.partners, ...rows.hidden, ...rows.dialogues].map(item => ({
    id: item.id, title: item.name || item.title || t.untitled, project: item.project?.name,
    preview: plainText(item.preview?.text || '') || item.description || '',
  })).filter(item => [item.title, item.project, item.preview].some(value => value?.toLocaleLowerCase().includes(term)))
  const index = Math.min(selection, matches.length - 1)
  useLayoutEffect(() => { input.current?.focus() }, [])
  useLayoutEffect(() => { selected.current?.scrollIntoView({ block: 'nearest' }) }, [index, query])
  function choose(item) {
    close()
    target(item.id)
  }
  return <Dialog open className="chat-search" title={t.searchChats} closeLabel={t.dismiss} onOpenChange={open => { if (!open) close() }}>
    <Input ref={input} type="search" id="chat-query" aria-label={t.searchChats} placeholder={t.searchHint}
      value={query} onChange={event => { setQuery(event.target.value); setSelection(0) }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229 || !matches.length) return
        if (event.key === 'Enter') { event.preventDefault(); choose(matches[index]) }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          setSelection((index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
        }
      }} />
    <div className="chat-matches">
      {failed ? <p role="alert">{t.unable}</p> : !matches.length && <p role="status">{t.noChatsFound}</p>}
      {matches.map((item, i) => <Button key={item.id} variant="ghost" ref={i === index ? selected : undefined}
        aria-current={i === index ? 'true' : undefined} onClick={() => choose(item)}>
        <Icon name={item.project ? 'folder' : 'message'} size={16} />
        <span>{item.title}{(item.project || item.preview) && <small>{[item.project, item.preview].filter(Boolean).join(' · ')}</small>}</span>
      </Button>)}
    </div>
  </Dialog>
}
