/** Where a piece of work came from, on top of it in the conversation it is done in: who handed it over in which group, and the words. */
import React, { useContext, useMemo } from 'react'
import { MarkdownText, SentText } from '../conversation/Text.jsx'
import { ReplyContext } from '../conversation/ReplyFile.jsx'
import { CrewFace } from '../partners/crew.jsx'
import { strings } from '../locale.mjs'
import { Attached, fileFinder } from './Attached.jsx'
import { Words, namePlugins } from './parts.jsx'

/**
 * @param {object} props
 * @param {object} props.message The `group-work` row. What was said is in it, so it stays when the group is deleted.
 * @param {object[]} props.partners Everyone, for faces and names of today.
 * @param {(groupId: string) => void} props.onOpenGroup
 */
export function Handed({ message, partners, lang, onOpenGroup }) {
  const { group, by, said, again } = message.content
  const t = strings[lang].group
  const today = row => partners.find(partner => partner.id === row.id) ?? row
  const names = partners.map(row => row.name)
  const plugins = useMemo(() => namePlugins(names), [names.join('\n')])
  const outer = useContext(ReplyContext)
  const messages = useMemo(() => said.map(({ id, author, text, images, files }) => ({ id, groupId: group.groupId, author, content: { text, images, files } })), [message])
  const context = useMemo(() => ({ ...outer, fileOf: fileFinder(id => messages.find(row => row.id === id)) }), [outer, messages])
  const [before, after] = t.handed(by && today(by).name, again)
  return <ReplyContext.Provider value={context}>
    <div className="pc-divider" role="separator" data-seq={message.seq}><span>{before}<button type="button" className="gc-from" onClick={() => onOpenGroup(group.groupId)}>{group.groupName}</button>{after}</span></div>
    {messages.map(row => row.author.kind === 'partner'
      ? <div key={row.id} className="pc-row pc-side gc-line gc-said" data-role="assistant" data-first=""><CrewFace partner={today(row.author)} />
        <div className="gc-body"><span className="gc-name">{today(row.author).name}</span><article className="gc-bubble">
          {row.content.text && <div className="pc-assistant"><MarkdownText messageId={row.id} text={row.content.text} plugins={plugins} /></div>}<Attached message={row} /></article></div></div>
      : <div key={row.id} className="pc-row gc-said" data-role="user"><article className="pc-user">
        {row.content.text && <div className="pc-user-text"><SentText text={row.content.text} lang={lang} draw={text => <Words {...{ text, names }} />} /></div>}<Attached message={row} /></article></div>)}
  </ReplyContext.Provider>
}

/** What became of a partner's wish to open a group: the user's answer, or that nothing is left to answer. */
export function Answered({ message, lang, onOpenGroup }) {
  const { state, groupId, name } = message.content
  return <div className="pc-divider" role="separator" data-seq={message.seq}><span>{strings[lang].group.answered[state]}{state === 'granted' && groupId
    ? <button type="button" className="gc-from" onClick={() => onOpenGroup(groupId)}>{name}</button> : name}</span></div>
}
