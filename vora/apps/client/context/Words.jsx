/** What one part says, whose it is, where else it can be changed, and the field that changes it. */
import React, { Fragment, useEffect, useRef, useState } from 'react'
import { Button, Input, Segmented, Tooltip } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { MarkdownText } from '../conversation/Text.jsx'
import { shortcutLabel, useGeneral } from '../general/index.jsx'
import { useRead } from '../partners/parts.jsx'
import { reason } from '../../../packages/ui/saving.jsx'
import { OWNER, writable } from './parts.mjs'
import { PromptField } from './PromptField.jsx'
import { Help, Jump, Rows, Shipped, Small, useShared } from './shared.jsx'
import { count } from './words.mjs'

const saveKeys = shortcutLabel('KeyS').split(/ (?:\+ )?/u)
const REPOSITORY = 'https://github.com/rightkey-studio/vora-agent'
/** What was typed and could not be kept, by what it is of: it is there again the next time. */
const drafts = new Map()
const draftKey = row => [row.place?.id, row.path, row.id].join('\n')

function Field({ row }) {
  const { t, notify } = useShared(), key = draftKey(row), owner = OWNER[row.change], live = Boolean(row.live)
  const [draft, setDraft] = useState(() => (live && drafts.get(key)) ?? row.text), [raw, setRaw] = useState(false), [round, setRound] = useState(0)
  const known = useRef(row.text), stored = useRef(null), leave = useRef(null), dirty = live && draft !== row.text
  const put = text => { setDraft(text); setRound(old => old + 1) }
  // What was changed elsewhere shows, unless something is being written here.
  useEffect(() => {
    if (draft !== row.text && (draft === known.current || draft === stored.current)) put(row.text)
    known.current = row.text
  }, [row.text])
  async function store() {
    if (!dirty || stored.current === draft) return
    const text = row.short ? draft.trim() : draft, gone = row.slots?.filter(slot => !text.includes(slot.name)) ?? []
    drafts.set(key, draft)
    if (!row.emptied && !text.trim()) return notify(t.blank)
    if (gone.length) return notify(t.missingSlots(gone.map(slot => slot.name)))
    stored.current = draft
    try {
      await row.save(text)
      drafts.delete(key)
      notify(owner.system && text !== row.shipped ? t.savedShipped : t.saved)
    } catch (error) {
      stored.current = null
      notify(reason(error))
    }
  }
  async function reset() {
    try {
      await row.save(row.shipped)
      drafts.delete(key)
      put(row.shipped)
      notify(t.wasReset)
    } catch (error) { notify(reason(error)) }
  }
  leave.current = store
  // Leaving keeps what was typed.
  useEffect(() => () => void leave.current(), [])
  const undo = () => { drafts.delete(key); put(row.text) }
  const copy = () => navigator.clipboard.writeText(draft).then(() => notify(t.copied), () => notify(t.copyFailed))
  return <div className="ci-text" data-short={row.short && live ? '' : undefined}>
    <div className="ci-acts">{!row.mono && !row.short && <Segmented label={t.display} value={raw ? 'raw' : 'read'} onValueChange={value => setRaw(value === 'raw')} options={[{ value: 'read', label: t.read }, { value: 'raw', label: t.raw }]} />}
      <span className="ci-acts-end">{dirty ? <><Button size="sm" variant="ghost" onClick={undo}>{t.undo}</Button><Tooltip label={t.save} keys={saveKeys}><Button size="sm" variant="primary" onClick={() => void store()}>{t.save}</Button></Tooltip></>
        : live && row.edited && owner.reset && <Button size="sm" variant="ghost" onClick={() => void reset()}><Icon name="undo" size={14} />{t.reset}</Button>}
        <Small icon="copy" size={14} label={t.duplicate} onClick={copy} /></span></div>
    {live && row.short ? <Input aria-label={row.name} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing || event.key === 's' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void store() } }} />
      : live ? <PromptField key={round} text={draft} raw={raw} label={t.body(row.name)} onChange={setDraft} onSave={() => void leave.current()} />
        : raw || row.mono ? <pre>{row.text}</pre> : <div className="pc-assistant ci-read"><MarkdownText text={row.text} /></div>}
    {row.cut && <p className="ci-cut">{t.cut(count(row.text.length))}</p>}
  </div>
}

/** A text that is read once it is looked at, and kept on the revision it was read at. */
function Kept({ row }) {
  const { t } = useShared(), { value, error, set, reload } = useRead(row.read, draftKey(row))
  async function save(text) {
    try { set(await row.write(text, value.revision)) } catch (failure) { reload(); throw failure }
  }
  return value ? <Field row={{ ...row, text: value.text, save }} /> : <p className="ci-soft" role={error ? 'alert' : 'status'}>{error || t.loading}{error && <Button size="sm" variant="ghost" onClick={reload}>{t.retry}</Button>}</p>
}

/**
 * @param {object} props
 * @param {import('./parts.mjs').Part & { facts?: [string, React.ReactNode][], action?: { label: string, run: () => void }, choices?: { value: string, label: string }[], chosen?: string }} props.row
 * @param {boolean} [props.inline] - under its row in the tree, which already names it.
 * @param {(child: object) => void} [props.pick] - goes to one of what it holds.
 * @param {boolean} [props.past] - as it was sent with an earlier message.
 */
export function Words({ row, inline, pick, past }) {
  const { t } = useShared(), { openPage, openOutside, openSettings } = useGeneral()
  const owner = OWNER[row.change], live = !past && writable(row)
  const facts = [
    owner && [t.from, past ? t.sentThen : <>{row.by ?? t.owners[row.change]}{!live && !row.choices && !row.children && !(row.place && row.text === undefined) && t.viewOnly}</>],
    row.scope && [t.scope, row.scope], ...(row.facts ?? []),
    row.path && [t.file, <><code>{row.path}</code>{row.open && <Jump onClick={() => openPage(row.open)}>{t.open}</Jump>}</>],
    row.slots?.length > 0 && [t.slots, <>{row.slots.map(({ name, note }) => <span key={name} className="ci-slot"><code>{name}</code>{note}</span>)}<span>{t.slotsNote}</span></>],
    !past && row.place && [t.setting, <Jump onClick={() => openSettings(row.place)}>{row.place.label}</Jump>],
  ].filter(Boolean)
  return <article className="ci-words" data-inline={inline || undefined} aria-label={row.name}>
    {!inline && <h2>{row.name}<Help name={row.name} text={row.about ?? t.help[row.help]} />{owner?.system && <Shipped />}{row.tokens !== undefined && !row.off && <small>{count(row.tokens)}</small>}</h2>}
    {facts.length > 0 && <dl className="ci-props">{facts.map(([name, value]) => <Fragment key={name}><dt>{name}</dt><dd>{value}</dd></Fragment>)}</dl>}
    {owner?.system && live && <div className="ci-warn" role="note"><Icon name="alert" size={14} /><span>{row.edited ? t.warnEdited : t.warn}</span><Jump onClick={() => openOutside(REPOSITORY)}>{t.github}</Jump></div>}
    {!past && row.next && !owner.system && <p className="ci-soft">{t.changed}</p>}
    {row.action && <div className="ci-acts"><Button size="sm" onClick={row.action.run}>{row.action.label}</Button></div>}
    {row.choices && <Segmented label={row.name} value={row.chosen} onValueChange={row.choose} options={row.choices} />}
    {row.read ? <Kept row={{ ...row, live }} /> : row.text !== undefined && <Field row={{ ...row, live }} />}
    {!inline && row.children?.length > 0 && row.text === undefined && <Rows className="ci-holds-box"><ul className="ci-holds">{row.children.map(child =>
      <li key={child.id}><button type="button" data-menu-row="" onClick={() => pick(child)}><span>{child.name}</span><small>{child.off ?? child.value ?? (child.tokens !== undefined ? count(child.tokens) : '')}</small></button></li>)}</ul></Rows>}
  </article>
}
