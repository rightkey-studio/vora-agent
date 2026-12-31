/** Where a piece of work came from, on top of it in the conversation it is done in: who handed it over in which group, or which conversation it was opened from, and the words. */
import React, { useContext, useMemo } from 'react'
import { MarkdownText, SentText } from '../conversation/Text.jsx'
import { ReplyContext } from '../conversation/ReplyFile.jsx'
import { openLinked } from '../conversation/references.jsx'
import { showTask } from '../schedules/Told.jsx'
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
      : <UserSaid key={row.id} text={row.content.text} {...{ lang, names }}><Attached message={row} /></UserSaid>)}
  </ReplyContext.Provider>
}

// The user's own words, brought along from where they were said.
const UserSaid = ({ text, lang, names, children }) => <div className="pc-row gc-said" data-role="user"><article className="pc-user">
  {text && <div className="pc-user-text"><SentText text={text} lang={lang} draw={text => <Words {...{ text, names }} />} /></div>}{children}</article></div>

/** What a conversation a partner opened is for: where the user asked for it, and in which words. */
export function Opened({ message, partners, lang }) {
  const { from, said } = message.content
  const [before, after] = strings[lang].group.startedFrom(partners.some(row => row.id === from.id))
  const names = partners.map(row => row.name)
  return <>
    <div className="pc-divider" role="separator" data-seq={message.seq}><span>{before}<button type="button" className="gc-from" onClick={() => openLinked(from.id)}>{from.title}</button>{after}</span></div>
    {said.map(row => <UserSaid key={row.id} text={row.text} {...{ lang, names }} />)}
  </>
}

/** That the group was told what came of the work above. */
export function Reported({ message, lang, onOpenGroup }) {
  const { groupId, groupName } = message.content.group, [before, after] = strings[lang].group.resultSent
  return <div className="pc-divider" role="separator" data-seq={message.seq}><span>{before}<button type="button" className="gc-from" onClick={() => onOpenGroup(groupId)}>{groupName}</button>{after}</span></div>
}

/** What became of what a partner asked for: the user's answer, or that nothing is left to answer. What was made is a press away. */
export function Answered({ message, lang, onOpenGroup }) {
  const { ability, state, made, name } = message.content
  return <div className="pc-divider" role="separator" data-seq={message.seq}><span>{strings[lang].group.abilities[ability][state]}{made && made.kind !== 'project'
    ? <button type="button" className="gc-from" onClick={() => made.kind === 'group' ? onOpenGroup(made.id) : made.kind === 'schedule' ? showTask(made.id) : openLinked(made.id)}>{name}</button> : name}</span></div>
}
