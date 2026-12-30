/** What a partner may ask the user for with a system ability (core/partners/abilities.js): how the card of each reads. The answers under it are the same for all. */
import React from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { ruleText } from '../schedules/words.mjs'
import { Face } from './parts.jsx'

const Detail = ({ label, text }) => <p className="pc-card-text">{label && <b>{label}</b>}{text}</p>

/** The folder of a new project: the user's alone to give, with the yes. */
function Folder({ t, folder, choose, busy }) {
  return <p className="pc-card-text gc-folder"><b>{t.folder}</b>{folder
    ? <><Tooltip label={folder.path}><span tabIndex={0}>{folder.name}</span></Tooltip><Tooltip label={t.removeFolder}><Button size="icon" variant="ghost" disabled={busy} aria-label={t.removeFolder} onClick={() => choose(null)}><Icon name="close" size={14} /></Button></Tooltip></>
    : <Button size="sm" disabled={busy} onClick={() => choose()}>{t.chooseFolder}</Button>}</p>
}

/** By ability. `title(name, row, t)` says who wants what; `Body` shows what the user agrees to, and takes what only the user gives to it. */
export const REQUESTS = {
  groups: {
    title: (name, row, t) => row.groupId ? t.asksToAdd(name, row.name) : t.asksToOpen(name, row.name),
    Body: ({ row, t }) => <>{row.reason && <Detail text={row.reason} />}
      <ul className="gc-called">{row.members.map(member => <li key={member.id}><Face id={member.id} /><b>{member.name}</b><span>{member.duty}</span></li>)}</ul>
      {row.goal && <Detail label={t.goal} text={row.goal} />}
      {row.projectName && <Detail label={t.project} text={row.projectName} />}</>,
  },
  conversations: {
    title: (name, row, t) => t.asksToStart(name, row.name),
    Body: ({ row, t }) => <>{row.reason && <Detail text={row.reason} />}<Detail label={t.goal} text={row.goal} /><Detail label={t.project} text={row.projectName} /></>,
  },
  projects: {
    title: (name, row, t) => t.asksForProject(name, row.name),
    Body: ({ row, t, ...folder }) => <>{row.reason && <Detail text={row.reason} />}<Detail label={t.workers} text={row.members.map(member => member.name).join('、')} /><Folder t={t} {...folder} /></>,
  },
  partners: {
    title: (name, row, t) => t.asksForPartner(name, row.name),
    Body: ({ row, t }) => <>{row.reason && <Detail text={row.reason} />}
      {[[t.jobTitle, row.jobTitle], [t.duties, row.description], [t.personality, row.personality], [t.first, row.first], [t.project, row.projectName]].map(([label, text]) => text && <Detail key={label} {...{ label, text }} />)}</>,
  },
  schedules: {
    title: (name, row, t) => t.asksToSchedule[row.change](name, row.name),
    Body: ({ row, t }) => (row.rule || row.words) && <>{row.rule && <Detail label={t.when} text={ruleText(row.rule, t.lang)} />}{row.words && <Detail label={t.toDo} text={row.words} />}</>,
  },
}
