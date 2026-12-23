/** Who does a project task: the same choices above the composer and in a task's own menu. */
import React from 'react'
import { Button, Menu, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../../packages/partners/ui/avatars.js'
import './crew.css'

const copy = {
  zh: { give: '交给伙伴', to: '交给', linking: '选中后关联到项目', create: '新建伙伴…' },
  en: { give: 'Hand over to', to: 'Hand to', linking: 'Joins the project when chosen', create: 'New partner…' },
}

/** @param {object} props `partner` is null for the plain Agent. */
export function CrewFace({ partner }) {
  return partner ? <PartnerAvatar partner={partner} />
    : <span className="dshp-assistant-avatar crew-agent" aria-hidden="true"><Icon name="aiChip" size={14} absoluteStrokeWidth={false} /></span>
}

// `partners` is everyone, `linked` those of this project, `current` who does the task now. Someone who does not work in
// the project joins it by being chosen, which the title of their group says. `agent` false leaves out the plain Agent.
function crewItems({ lang, partners, linked, current, onChoose, onCreate, agent = true }) {
  const t = copy[lang] ?? copy.zh
  const row = partner => {
    const id = partner?.id ?? null
    const checked = id === (current?.id ?? null)
    return { id: 'crew-' + (id ?? 'agent'), label: partner?.name ?? 'Agent', note: partner?.description, icon: <CrewFace partner={partner} />,
      checked, onSelect: () => { if (!checked) onChoose(id) } }
  }
  const mine = partners.filter(partner => linked.some(item => item.id === partner.id))
  const others = partners.filter(partner => !mine.includes(partner))
  return [...(agent ? [row(null)] : []), ...mine.map(row),
    ...(others.length ? [{ separator: true }, { heading: t.linking }, ...others.map(row)] : []),
    ...(onCreate ? [{ separator: true }, { label: t.create, icon: 'plus', onSelect: onCreate }] : [])]
}

/** The entry of a task's menu that hands it over. */
export const crewMenu = props => ({ label: (copy[props.lang] ?? copy.zh).give, className: 'crew-menu', items: crewItems(props) })

/** The choice on a new conversation, above its composer. `side` is where its menu opens. */
export function CrewPicker({ id = 'crew', disabled, side = 'top', ...props }) {
  const { lang, current } = props
  const t = copy[lang] ?? copy.zh
  const name = current?.name ?? 'Agent'
  return <Menu side={side} align="end" className="crew-menu" items={crewItems(props)} trigger={
    <Button id={id} size="sm" variant="ghost" className="task-choice task-crew" aria-label={t.to + ' ' + name} disabled={disabled}>
      <em>{t.to}</em><CrewFace partner={current} /><span>{name}</span><Icon name="chevronDown" size={12} absoluteStrokeWidth={false} />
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
