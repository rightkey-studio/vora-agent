/** Who does a project task: the same choices above the composer and in a task's own menu. */
import React from 'react'
import { Button, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import { jobLine } from './job.mjs'
import './crew.css'

const copy = {
  zh: { give: '关联伙伴', none: '未关联伙伴', linking: '选中后加入项目', create: '新建伙伴…' },
  en: { give: 'Link a partner', none: 'No partner', linking: 'Joins the project when chosen', create: 'New partner…' },
}

/** @param {object} props `partner` is null for a conversation of nobody's, which has the icon it has in the sidebar. */
export function CrewFace({ partner }) {
  return partner ? <PartnerAvatar partner={partner} />
    : <span className="dshp-assistant-avatar crew-none" aria-hidden="true"><Icon name="message" size={14} absoluteStrokeWidth={false} /></span>
}

// `partners` is everyone, `linked` those of this project, `current` who does the task now. Someone who does not work in
// the project joins it by being chosen, which the title of their group says. `none` false leaves out having no partner.
function crewItems({ lang, partners, linked, current, onChoose, onCreate, none = true }) {
  const t = copy[lang] ?? copy.zh
  const row = partner => {
    const id = partner?.id ?? null
    const checked = id === (current?.id ?? null)
    return { id: 'crew-' + (id ?? 'none'), label: partner?.name ?? t.none, note: jobLine(partner), icon: <CrewFace partner={partner} />,
      checked, onSelect: () => { if (!checked) onChoose(id) } }
  }
  const mine = partners.filter(partner => linked.some(item => item.id === partner.id))
  const others = partners.filter(partner => !mine.includes(partner))
  return [...(none ? [row(null)] : []), ...mine.map(row),
    ...(others.length ? [{ separator: true }, { heading: t.linking }, ...others.map(row)] : []),
    ...(onCreate ? [{ separator: true }, { label: t.create, icon: 'plus', onSelect: onCreate }] : [])]
}

/** The entry of a task's menu that links a partner to it. */
export const crewMenu = props => ({ label: (copy[props.lang] ?? copy.zh).give, className: 'crew-menu', items: crewItems(props) })

/** The entry of a project's menu that says who works in it: each is ticked or not. `partners` includes those `linked`; `onChange` takes the IDs chosen now. */
export function teamMenu({ lang, partners, linked, onChange }) {
  const ids = linked.map(partner => partner.id)
  return { label: (copy[lang] ?? copy.zh).give, className: 'crew-menu', disabled: !partners.length, items: partners.map(partner => {
    const checked = ids.includes(partner.id)
    return { id: 'team-' + partner.id, label: partner.name, note: jobLine(partner), icon: <CrewFace partner={partner} />, checked, stay: true,
      onSelect: () => onChange(checked ? ids.filter(id => id !== partner.id) : [...ids, partner.id]) }
  }) }
}

/** The choice on a new conversation, above its composer: a partner shows as a face, whose name the page has already. `side` is where its menu opens. */
export function CrewPicker({ id = 'crew', disabled, side = 'top', ...props }) {
  const { lang, current } = props
  const t = copy[lang] ?? copy.zh
  return <Menu side={side} align="end" className="crew-menu" items={crewItems(props)} tooltip={current?.name} trigger={
    <Button id={id} size="sm" variant="ghost" className="task-choice task-crew" aria-label={current ? t.give + (lang === 'en' ? ': ' : '：') + current.name : t.none} disabled={disabled}>
      {current ? <CrewFace partner={current} /> : <span>{t.none}</span>}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />
    </Button>} />
}

/** The partner takes the brand's place on a new conversation's page, at the same size. */
export function CrewHero({ partner }) {
  return <div className="task-brand crew-hero"><PartnerAvatar partner={partner} /><strong>{partner.name}</strong></div>
}

/** Whose conversation it is, beside its title. */
export function CrewBadge({ partner }) {
  return <Tooltip label={partner.name}><span className="crew-badge" role="img" aria-label={partner.name}><PartnerAvatar partner={partner} /></span></Tooltip>
}
