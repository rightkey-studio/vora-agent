/** How full every conversation is, and what each partner carries before a word is said. */
import React, { useMemo, useState } from 'react'
import { engineName } from '../../../packages/partners/core/engine/engine-names.js'
import { Button, ClippedText, ScrollArea, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { Help, Rows, useShared } from '../context/shared.jsx'
import { count, share, short } from '../context/words.mjs'
import { Face } from '../groups/parts.jsx'
import { ActivityRibbon } from './ActivityRibbon.jsx'
import { useCarried } from './world.mjs'

const FIRST = 8
const KINDS = ['engine', 'tools', 'partner', 'you']
const fullness = ({ usage }) => usage.window ? usage.used / usage.window : 0

/** @param {object} props `d` is the words; `today` the tokens of each hour, `look` opens a conversation's context, `visit` a partner. */
export function Overview({ d, talks, partners, today, ago, look, visit, visible }) {
  const { t, lang } = useShared(), hours = useMemo(() => today.map((value, hour) => ({ label: `${String(hour).padStart(2, '0')}:00`, value })), [today]), [all, setAll] = useState(false), carried = useCarried(talks, visible, t)
  const rows = talks.filter(talk => talk.usage).sort((a, b) => fullness(b) - fullness(a) || b.usage.used - a.usage.used), older = talks.length - rows.length
  const fixed = partners.filter(partner => carried[partner.id]), most = Math.max(1, ...fixed.map(partner => carried[partner.id].total))
  return <ScrollArea className="ci-scroll"><div className="ci-over">
    {today.some(Boolean) && <ActivityRibbon data={hours} now={new Date().getHours()} label={d.today} help={<Help name={d.today} text={d.todayHelp} />} unit="tokens" format={count} short={value => short(value, lang)} against={d.sinceHour} />}
    <section><h2>{d.usage}<Help name={d.usage} text={d.usageHelp} /></h2>
      {rows.length ? <Rows><table><thead><tr><th>{d.talk}</th><th>{d.engine}</th><th>{d.used}</th><th /><th>{d.last}</th></tr></thead><tbody>{rows.slice(0, all ? undefined : FIRST).map(talk => <tr key={talk.id} data-menu-row="" onClick={() => look(talk)}>
        <td><span>{talk.who ? <Face id={talk.who} /> : <Icon name="message" size={16} />}<span><button type="button" onClick={event => { event.stopPropagation(); look(talk) }}><ClippedText text={talk.name} /></button><small>{talk.where}</small></span></span></td><td>{engineName(talk.usage.engine)}</td>
        <td>{talk.usage.window && <Tooltip label={d.ofWindow(count(talk.usage.used), count(talk.usage.window))}><span className="ci-meter"><i style={{ width: `max(2px, ${Math.min(1, fullness(talk)) * 100}%)` }} /></span></Tooltip>}</td><td>{talk.usage.window ? share(talk.usage.used, talk.usage.window) : count(talk.usage.used)}</td><td>{ago(talk.usage.at)}</td></tr>)}</tbody></table></Rows>
        : <p className="ci-none">{d.noTalks}</p>}
      {(rows.length > FIRST && !all || older > 0) && <footer>{rows.length > FIRST && !all && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>{d.showAll(rows.length)}</Button>}{older > 0 && <span>{d.uncounted(older)}</span>}</footer>}</section>
    <section><header><h2>{d.fixed}<Help name={d.fixed} text={d.fixedHelp} /></h2><ul className="ci-legend">{KINDS.map(kind => <li key={kind} data-kind={kind}><b />{t.categories[kind]}<Help name={t.categories[kind]} text={t.help[kind]} /></li>)}</ul></header>
      {fixed.length ? <Rows><ul className="ci-carried">{fixed.map(({ id, name }) => { const { parts, total, unseen } = carried[id]; return <li key={id}><button type="button" data-menu-row="" onClick={() => visit(id)}><Face id={id} /><span>{name}</span>
        <u style={{ '--full': total / most }}><s>{KINDS.filter(kind => parts[kind]).map(kind => <Tooltip key={kind} label={`${t.categories[kind]} ${count(parts[kind])}`}><i data-kind={kind} style={{ flexGrow: parts[kind] }} /></Tooltip>)}</s></u><small>{unseen ? d.withoutEngine(count(total)) : count(total)}</small></button></li> })}</ul></Rows>
        : <p className="ci-none">{d.noFixed}</p>}</section>
  </div></ScrollArea>
}
