/** What was just made, one press away. The host tells of it, so it never depends on a partner's words. */
import React from 'react'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { Icon } from '../../../packages/icons/index.jsx'
import { openLinked } from '../conversation/references.jsx'
import { ruleText } from '../schedules/words.mjs'
import { showTask } from '../schedules/Told.jsx'
import { strings } from '../locale.mjs'
import { GroupFace } from './parts.jsx'

const SIGNS = { project: 'folder', conversation: 'message', schedule: 'schedule' }

/** @param {object} props `rows` are the `made` rows of what was made in one go. */
export function Made({ rows, lang, onOpenGroup }) {
  const t = strings[lang].group
  const open = {
    group: onOpenGroup, partner: openLinked, conversation: openLinked, schedule: showTask,
    // A project has no page of its own: a new conversation in it is where one goes on.
    project: projectId => void window.vora.request('tasks/draft', { projectId }).then(({ id }) => openLinked(id)),
  }
  return <section className="gc-made" aria-label={t.madeOf}>{rows.map(({ id: key, content }) => {
    const { made: { kind, id }, name, gone } = content
    const facts = gone ? [t.gone] : [t.fresh[kind], { partner: content.jobTitle, group: content.members?.join(t.lang === 'zh' ? '、' : ', '), conversation: content.projectName, schedule: content.rule && ruleText(content.rule, lang) }[kind]].filter(Boolean)
    return <button key={key} type="button" disabled={gone} onClick={() => open[kind](id)}>
      {kind === 'partner' ? <PartnerAvatar partner={{ id, name, avatar: content.avatar }} /> : kind === 'group' ? <GroupFace id={id} avatar={content.avatar} /> : <span className="gc-sign"><Icon name={SIGNS[kind]} size={18} absoluteStrokeWidth={false} /></span>}
      <span className="gc-made-words"><b>{name}</b><small>{facts.map(text => <span key={text}>{text}</span>)}</small></span>{!gone && <Icon name="chevronRight" size={16} />}</button>
  })}</section>
}
