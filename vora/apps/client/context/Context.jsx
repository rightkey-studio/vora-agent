/** The context of one conversation: how full it is and what it is made of. The same in a tab and in the developer tools. */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { engineName } from '../../../packages/partners/core/engine/engine-names.js'
import { Button, Segmented, Select } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { contextTree } from './parts.mjs'
import { Help, useShared } from './shared.jsx'
import { useSources } from './sources.mjs'
import { Tree } from './Tree.jsx'
import { Usage } from './Usage.jsx'

const request = (...args) => window.vora.request(...args)
/** How long the answer of a busy engine is let run before what changed is read again. */
const SETTLE = 600

/**
 * The models that read something in a conversation, kept up while it is in sight.
 * @param {{ chatId?: string, groupId?: string, visible: boolean }} place
 * @returns {{ speakers: { partnerId: string | null, lanes: object[] }[] | null, failed: boolean, round: number, reload: () => void }}
 *   One without a partner for a chat; in a group one for each member who spoke. `round` grows with every reading.
 */
export function useLanes({ chatId, groupId, visible }) {
  const [state, setState] = useState({ speakers: null, failed: false, round: 0 }), [asked, setAsked] = useState(0)
  const reload = () => setAsked(value => value + 1)
  useEffect(() => {
    if (!visible) return
    let live = true
    const read = groupId ? request('groups/context/lanes', { groupId }).then(({ members }) => members.filter(member => member.lanes.length)) : request('partners/context/lanes', { chatId }).then(({ lanes }) => [{ partnerId: null, lanes }])
    read.then(speakers => { if (live) setState(old => ({ speakers, failed: false, round: old.round + 1 })) }, () => { if (live) setState(old => ({ ...old, failed: true })) })
    return () => { live = false }
  }, [visible, chatId, groupId, asked])
  useEffect(() => {
    if (!visible) return
    let timer
    const stop = window.vora.subscribe(event => {
      if (groupId ? event.type !== 'group-changed' || event.groupId !== groupId : event.type !== 'chat-changed' || event.chatId !== chatId || ['delta', 'stream'].includes(event.kind)) return
      clearTimeout(timer)
      timer = setTimeout(reload, SETTLE)
    })
    return () => { clearTimeout(timer); stop() }
  }, [visible, chatId, groupId])
  return { ...state, reload }
}

const lastAt = lanes => Math.max(...lanes.map(lane => lane.messages.at(-1)?.at ?? 0))

/** What was read for one message. The one before stays until the next is here. */
function useMessage({ chatId, groupId, partnerId, messageId, round }) {
  const [state, setState] = useState({ data: null, messageId: null, failed: false }), [asked, setAsked] = useState(0)
  useEffect(() => {
    let live = true
    const read = groupId ? request('groups/context', { groupId, partnerId, messageId }) : request('partners/context', { chatId, messageId })
    read.then(data => { if (live) setState({ data, messageId, failed: false }) }, () => { if (live) setState(old => ({ ...old, failed: true })) })
    return () => { live = false }
  }, [chatId, groupId, partnerId, messageId, round, asked])
  return { ...state, retry: () => setAsked(value => value + 1) }
}

const Said = ({ children, again }) => {
  const { t } = useShared()
  return <div className="workspace-empty" role={again ? 'alert' : 'status'}>{children}{again && <Button onClick={again}>{t.retry}</Button>}</div>
}

function Lane({ lane, place, who, models, partnerId, folder, visible, round, first }) {
  const { t, lang } = useShared()
  const [side, setSide] = useState(first), [lit, setLit] = useState(null), [go, setGo] = useState(null), [chosen, setChosen] = useState(null)
  // While a message is being answered the one before it is still the last that was counted.
  const counted = lane.messages.filter(row => row.usage), messages = counted.length ? counted : lane.messages
  const last = messages.at(-1), looked = messages.find(row => row.id === chosen) ?? last, past = looked !== last
  const { data, messageId, failed, retry } = useMessage({ ...place, messageId: looked.id, round })
  const { sources } = useSources({ partnerId, folder, visible, t, lang })
  const shown = messages.find(row => row.id === messageId) ?? looked
  const tree = useMemo(() => data && contextTree({ context: data, usage: data.usage, sources: shown === last ? sources : null, t }), [data, sources, shown === last, t])
  const pick = path => { setLit(null); setGo({ path }); setSide('parts') }
  const look = id => setChosen(id === last.id ? null : id)
  const engine = engineName(data?.engine ?? lane.engine), note = data && (!data.recorded ? t.notes.unrecorded : data.readable && !data.complete ? t.notes.lost(engine) : '')
  return <section className="ci-view" aria-label={t.title}>
    <header className="ci-head">{who}{models}
      <span className="ci-model">{[data?.engine ?? lane.engine ? engine : '', data?.model ?? lane.model].filter(Boolean).join(t.comma)}</span>
      <Segmented label={t.what} value={side} onValueChange={next => { setSide(next); setGo(null) }} options={[{ value: 'usage', label: t.usage }, { value: 'parts', label: t.parts }]} /><Help name={t[side]} text={t.help[side]} />
    </header>
    {past && <div className="ci-then"><Icon name="history" size={14} /><span>{t.past(looked.number)}</span><Button size="sm" variant="ghost" onClick={() => setChosen(null)}>{t.latest}</Button></div>}
    {note && <p className="ci-soft ci-note">{note}</p>}
    {!tree ? failed ? <Said again={retry}>{t.failed}</Said> : <Said>{t.loading}</Said>
      : side === 'usage' ? <Usage {...{ tree, lit }} messages={counted} tidying={lane.tidying} at={looked.id} onAt={look} onLit={setLit} onPick={pick} />
        : <Tree label={t.order} rows={tree.parts} total={tree.used} {...{ go, lit, past }} onLit={setLit} start={['partner']}
          tail={tree.rest > 0 ? { tokens: tree.rest, unseen: tree.unseen, name: tree.unseen ? t.unseen : t.rest, note: tree.unseen ? t.unseenNote(engine) : t.restNote } : undefined} />}
  </section>
}

/**
 * @param {object} props
 * @param {string} [props.chatId] - or `groupId`, whose members each have a context of their own.
 * @param {string | null} [props.partnerId] - whose own texts the chat carries.
 * @param {{ id: string, path: string } | null} [props.folder] - the registered folder the chat works in.
 * @param {Record<string, string>} [props.names] - of the members of a group.
 * @param {string} [props.speaker] - the member to begin with; none is asked for then.
 * @param {React.ReactNode} [props.who] - stands before the models.
 * @param {'usage' | 'parts'} [props.first]
 */
export function Context({ chatId, groupId, partnerId = null, folder = null, visible, names = {}, speaker, who, first = 'usage' }) {
  const { t } = useShared()
  const { speakers, failed, round, reload } = useLanes({ chatId, groupId, visible })
  const [member, setMember] = useState(null), [model, setModel] = useState(null), kept = useRef(null)
  if (!speakers) return failed ? <Said again={reload}>{t.failed}</Said> : <Said>{t.loading}</Said>
  // The one who spoke last is shown first, and stays while others speak.
  const wanted = speaker ?? member ?? kept.current, open = speakers.find(row => row.partnerId === wanted) ?? (speaker ? null : speakers.toSorted((a, b) => lastAt(b.lanes) - lastAt(a.lanes))[0])
  if (!open?.lanes.length) return <Said>{speaker ? t.noneOfPartner : groupId ? t.noneInGroup : t.none}</Said>
  kept.current = open.partnerId
  const lane = open.lanes.find(row => row.id === model) ?? open.lanes[0]
  const pick = groupId && !speaker && speakers.length > 1 && <Select aria-label={t.whichPartner} align="start" value={open.partnerId} onValueChange={next => { setMember(next); setModel(null) }} options={speakers.map(row => ({ value: row.partnerId, label: names[row.partnerId] ?? row.partnerId }))} />
  const models = open.lanes.length > 1 && <Select aria-label={t.whichModel} align="start" value={lane.id} onValueChange={setModel} options={open.lanes.map(row => ({ value: row.id, label: t.lanes[row.id] }))} />
  return <Lane key={(open.partnerId ?? '') + lane.id} {...{ lane, models, folder, visible, round, first }} who={<>{who}{pick}</>} partnerId={open.partnerId ?? partnerId} place={{ chatId, groupId, partnerId: open.partnerId }} />
}
