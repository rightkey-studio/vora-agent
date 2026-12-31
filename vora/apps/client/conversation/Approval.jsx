/** An action the agent may only take when the user allows it, and the line that says what became of it. */
import React, { useContext } from 'react'
import { Button, Tooltip } from '../../../packages/ui/index.jsx'
import { wantOf } from '../../../packages/partners/core/engine/wants.js'
import { InstallApproval } from '../win-aigc/InstallCard.jsx'
import { useGeneral } from '../general/index.jsx'
import { Asks, Frame, scopeName, toolName, useAskWords, Wanted } from './Ask.jsx'

/** The agent's own words for it, where it has any; else the tool of an app it uses. */
const gistOf = ({ want, aim, why }, { connector }) => aim || (connector ? toolName(connector) : want === 'other' ? why : '')

/**
 * @param {object} props
 * @param {string} [props.outcome] How it was answered, while the card still says so.
 * @param {(decision: 'reject' | 'allow' | 'always') => void} props.onAnswer
 * @param {(name: string) => string | undefined} [props.own] Names the page's own controls; a page with several cards has none.
 * @param {object} [props.clear] The page's words for clearing a chat: `title`, `text`, `no`, `yes`.
 */
export function Approval({ interaction, outcome, own = () => undefined, disabled, onAnswer, clear }) {
  const t = useAskWords(), { openPage } = useGeneral()
  if (interaction.id.startsWith('host:') && interaction.confirm?.app === 'win-aigc') {
    return outcome ? null : <InstallApproval key={interaction.id} card={interaction.confirm} {...{ own, disabled, onAnswer }} />
  }
  // The cards of a page may each stand for a moment after the answer: only the one that asks bears the names.
  const idOf = name => outcome ? undefined : own(name)
  const button = (name, label, variant) => <Button id={idOf(name)} size="sm" variant={variant} aria-disabled={disabled || undefined} onClick={disabled ? undefined : () => onAnswer(name)}>{label}</Button>
  if (interaction.confirm === 'clear') {
    return <Frame id={idOf('approval')} ask={interaction.id} kind="clear" title={clear.title} state={outcome ?? 'asking'} stays={false} choices={<>{button('reject', clear.no)}{button('allow', clear.yes, 'danger')}</>}><p className="ak-text">{clear.text}</p></Frame>
  }
  const want = wantOf(interaction), gist = gistOf(want, interaction), { always } = interaction
  return <Frame id={idOf('approval')} ask={interaction.id} kind={want.want} name={gist && t.kinds[want.want]} title={gist || t.bare[want.want]} state={outcome ?? 'asking'} stays={false}
    look={openPage && want.files.some(file => file.diff) && <Button size="sm" variant="ghost" onClick={() => openPage({ type: 'changes', key: interaction.id, name: t.viewChanges, files: want.files })}>{t.viewChanges}</Button>}
    choices={<>{button('reject', t.reject)}{button('allow', t.allow, 'primary')}{always && <Tooltip label={t.noMore(scopeName(always, t))}>{button('always', t.always)}</Tooltip>}</>}>
    <Wanted {...{ want, interaction }} titled={gist} />
  </Frame>
}

/** @param {object} props `row` is a stored approval with the `call` it was about, where that is known. */
export function Settled({ row, seq }) {
  const t = useAskWords(), { allowed, forget, settling } = useContext(Asks)
  if (settling.has(row.id)) return null
  if (row.toolName === 'chat_clear') return <Frame kind="clear" state="kept" seq={seq} />
  const want = wantOf(row), title = gistOf(want, row) || want.why || want.what.split('\n', 1)[0], { always } = row
  return <Frame kind={want.want} state={row.outcome} title={title} by={row.by} seq={seq}
    note={always?.keys.some(key => allowed.includes(key)) && <span className="ak-kept">{t.noMore(scopeName(always, t))}<Button size="sm" variant="ghost" onClick={() => forget(always.keys)}>{t.askAgain}</Button></span>}>
    <Wanted {...{ want, interaction: row }} titled={title} />
  </Frame>
}
