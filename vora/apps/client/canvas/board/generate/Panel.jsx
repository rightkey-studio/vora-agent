/** What a generation node is given, and the press that spends credits. It hangs under the one selected node. */
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button, Tooltip } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { pictureSource } from '../../../../../packages/client-api/canvas.mjs'
import { useBoard, usePart } from '../context.jsx'
import { keysOf } from '../keys.mjs'
import { admit } from '../links.mjs'
import { fileOf } from '../media.jsx'
import { formOf, groupOf } from '../model/form.mjs'
import { present } from '../model/marks.mjs'
import { modelAccess, modelLocked, modelsFor, resolveModel, unavailable } from '../model/models.mjs'
import { keepForModel, operationOf, withChoice } from '../model/params.mjs'
import { draftOf, inputOf, pictureNumber, referenceIssue, referencesOf, sentParameters } from '../model/submission.mjs'
import { activeStatuses } from '../model/tasks.mjs'
import { frameNames, isVideoGen, modesOf, openKinds, resolveMode, switchMode, videoOperation } from '../model/video.mjs'
import { ModeChip, ModelChip } from './Models.jsx'
import { BasicParams, MoreParams, VideoParams } from './Params.jsx'
import { Price, useQuote } from './Price.jsx'
import { Prompt } from './Prompt.jsx'
import { Adder, ReferenceList, References, thumbSize } from './References.jsx'
import { credits, lockedOf, nameOfParam, placeFor } from './words.mjs'

const none = {}
const OPENING = 24

/** Reads a value that is made anew each time, and answers the same one for as long as it says the same. */
function useSame(store, make) {
  const held = useRef({})
  return usePart(store, state => {
    const next = make(state)
    const sign = JSON.stringify(next)
    if (sign !== held.current.sign) held.current = { sign, value: next }
    return held.current.value
  })
}

/** Why a press came to nothing, in words, and what helps. */
function noticeOf({ reason, need, has, count, limit, model }, { say, account, document, generator, id }) {
  const go = (label, place) => ({ label: say(label), run: () => account(place) })
  if (reason === 'plan') return { words: lockedOf(say, need, model), action: go(need === 'paid' ? 'topUp' : 'upgrade', placeFor(need)) }
  if (reason === 'credits') return { words: has !== null && need > has ? say('creditsShort', { need: credits(need), missing: credits(need - has) }) : say('creditsOut'), action: go('topUp', 'credits') }
  if (reason === 'settingsUnread') return { words: say('hold.settingsUnread'), action: { label: say('retry'), run() { generator.dismiss(id); void document.readModels(0) } } }
  return { words: say(reason.startsWith('canvas.') ? reason : 'hold.' + reason, { count, limit }) ?? say('hold.refused') }
}

function Notice({ words, action, quiet, onClose }) {
  const { say } = useBoard()
  return <div className="board-notice" data-quiet={quiet || undefined} role={quiet ? undefined : 'alert'}><Icon name="alert" size={16} /><p>{words}</p>
    {action && <Button size="sm" onClick={action.run}>{action.label}</Button>}
    {onClose && <button type="button" aria-label={say('close')} onClick={onClose}><Icon name="close" size={14} /></button>}</div>
}

export const Panel = memo(function Panel({ id }) {
  const board = useBoard()
  const { document, generator, actions, view, say, nameOf, pick } = board
  const data = usePart(document, state => state.nodes.find(node => node.id === id)?.data)
  const settings = usePart(document, state => state.settings)
  const settingsLost = usePart(document, state => state.settingsFailed)
  const video = isVideoGen({ type: 'generate', data })
  // Only the links of the mode a video node is in are its inputs, so the mode comes first.
  const own = useMemo(() => video ? draftOf(data, settings) : null, [video, data, settings])
  const mode = own?.mode ?? ''
  const linked = useSame(document, ({ nodes, edges }) => referencesOf(id, nodes, edges, mode))
  const form = useSame(document, ({ nodes }) => formOf(groupOf(nodes, nodes.find(node => node.id === id) ?? none)).params.map(({ key, title }) => [key, title]))
  const { notices, sending, sent, facts, said, balance } = usePart(generator, state => state)
  const [expanded, setExpanded] = useState(false)
  const capsule = useRef(null)

  const labelOf = item => item.name || (item.kind === 'image' ? say('pictureNumber', { n: pictureNumber(linked, item.id) }) : item.kind === 'text' ? item.text.trim().slice(0, OPENING) || say('textNode') : say(item.kind))
  const references = useMemo(() => linked.map(item => ({ ...item, label: labelOf(item) })), [linked, say])
  const cited = useMemo(() => new Map(references.map(item => [item.id, citedAs(item)])), [references])
  const titles = useMemo(() => new Map(form), [form])
  const draft = useMemo(() => own ?? draftOf(data ?? none, settings, linked), [own, data, settings, linked])
  const { model, entry, op, parameters, unsupported, stored, limits } = draft
  const pictures = linked.filter(item => item.kind === 'image')
  const editing = mode === 'edit'
  const waits = editing && !linked.some(item => item.slot === 'source' && item.asset)
  // A video is priced by its settings and the length of the videos it is given.
  const given = video && mode !== 'frames' ? linked.filter(item => item.kind === 'video' && item.asset).toSorted((a, b) => (b.slot === 'source') - (a.slot === 'source')) : []
  const quote = useQuote(!op || waits ? null : { model, parameters: sentParameters(draft), ...(video ? { mode, ...(given.length && { inputs: given.map(item => inputOf(item, mode)) }) } : { references: pictures.length }) })
  const models = settings ? modelsFor(settings, video ? 'video' : 'image') : []
  const issues = new Map()
  for (const item of linked) {
    const fact = item.asset && facts[item.asset.kind + ':' + item.asset.id]
    const issue = referenceIssue(item, item.size ? item : fact, entry) ?? (said[item.edge]?.model === model ? said[item.edge].issue : null)
    if (issue) issues.set(item.edge, issue)
  }
  const unpriced = quote?.refusal
  const unread = unpriced?.reason === 'input' ? given[unpriced.index - 1]?.edge : undefined
  if (unread && !issues.has(unread)) issues.set(unread, { reason: unpriced.issue, limit: unpriced.limit, type: unpriced.type })

  useEffect(() => { void document.readModels(); void generator.credits() }, [document, generator])
  useEffect(() => { generator.learn(linked) }, [generator, linked])
  // What is changed answers what was said about it.
  const seen = useRef(null)
  useEffect(() => {
    if (seen.current && (seen.current.draft !== data?.draft || seen.current.linked !== linked)) generator.dismiss(id)
    seen.current = { draft: data?.draft, linked }
  }, [generator, id, data?.draft, linked])

  // The card under a reference that held a press back covers the words: any press beside it puts it away.
  const stuck = Boolean(notices[id]?.edge)
  useEffect(() => {
    if (!stuck) return
    const away = event => { if (!event.target.closest?.('.board-issue, .board-send')) generator.dismiss(id) }
    window.document.addEventListener('pointerdown', away, true)
    return () => window.document.removeEventListener('pointerdown', away, true)
  }, [generator, id, stuck])

  const press = async () => {
    if (unread) generator.hold(id, { reason: 'input', edge: unread, issue: issues.get(unread) })
    else if (await generator.generate(id, unpriced ? null : quote) || still()) return
    if (generator.get().notices[id]) capsule.current?.animate([{ translate: '0' }, { translate: '-3px' }, { translate: '3px' }, { translate: '-2px' }, { translate: '0' }], { duration: 320, easing: 'ease-in-out' })
  }
  const latest = useRef(press)
  latest.current = press
  useLayoutEffect(() => {
    view.set({ press: () => latest.current() })
    return () => view.set({ press: null })
  }, [view])
  if (!data) return null

  // Written over what is stored now: words may have come in since this was drawn.
  const change = make => {
    const now = document.node(id)
    if (now) document.updateData(id, { draft: make(draftOf(now.data, settings, linked).stored) })
  }
  const edit = made => change(old => ({ ...old, ...made }))
  const setParam = (name, value) => { edit({ parameters: withChoice(op, stored.parameters, name, value) }); actions.shareParameter(id, name, value) }
  function pickModel(next) {
    const chosen = resolveModel(settings, next, video ? 'video' : 'image')
    const parameters = keepForModel(video ? videoOperation(chosen) : operationOf(settings, next, pictures.length > 0), stored.parameters)
    change(old => ({ ...(video ? switchMode(old, old.mode, resolveMode(chosen, old.mode)) : old), model: next, parameters }))
  }

  /** Links a node of the canvas, unless it is linked. */
  const take = (item, slot) => linked.some(one => one.id === item.id) || actions.connect({ source: item.id, target: id }, undefined, slot)
  function others(kinds, slot) {
    const { nodes, edges } = document
    const target = document.node(id)
    return nodes.filter(node => present(node) && node.id !== id && !linked.some(item => item.id === node.id) && ['text', 'media', 'generate', 'upscale', 'convert', 'app_run'].includes(node.type) && !admit(node, target, { nodes, edges, settings, slot }).refusal)
      .flatMap(node => referencesOf('', [node], [{ id: '', source: node.id, target: '' }]).filter(item => kinds.includes(item.kind)).map(item => ({ ...item, label: item.name || (item.kind === 'text' && item.text.trim().slice(0, OPENING)) || nameOf(node) })))
  }
  const room = video ? openKinds(mode, limits, linked) : ['image']
  const upload = (kinds, slot) => pick({ nodeId: id, side: 'left', slot }, kinds)
  const place = (slot, kind) => {
    const name = say('slot.' + slot)
    const label = say('addTo.' + slot)
    // A thumb is too narrow for the whole of it.
    return { slot, name: slot === 'source' ? say('sourceTag') : name, add: <Adder key={slot} {...{ name, label }} others={() => others([kind], slot)} onPick={item => take(item, slot)} onUpload={() => upload([kind], slot)} /> }
  }
  const places = mode === 'frames' ? [...new Set([...frameNames(limits), ...linked.map(item => item.slot).filter(Boolean)])].map(slot => place(slot, 'image')) : editing ? [place('source', 'video')] : []
  const readable = mode === 'frames' ? ['text'] : video ? ['image', 'video', 'audio', 'text'] : ['image', 'text']

  const locked = entry && modelLocked(entry)
  const resting = entry && unavailable(entry)
  const again = data.tasks?.some(task => activeStatuses.has(task.status))
  const told = notices[id]
  // An answered shortage goes by itself.
  const held = told && !(told.reason === 'credits' && told.need && balance >= told.need && balance > (told.has ?? -1)) ? told : null
  const pinned = held?.edge && issues.has(held.edge) ? held.edge : ''
  const name = entry?.display_name || model
  const notice = locked && !resting ? noticeOf({ reason: 'plan', need: modelAccess(entry).need, model: entry.display_name || model }, { ...board, id })
    : held && !pinned ? { ...noticeOf(held, { ...board, id }), onClose: () => generator.dismiss(id) }
    : unpriced && !unread ? noticeOf(unpriced, { ...board, id })
    : !settings && settingsLost ? noticeOf({ reason: 'settingsUnread' }, { ...board, id })
    : resting ? { words: say('hold.model'), quiet: true }
    : unsupported.length && models.length ? { quiet: true, words: unsupported.includes('model') ? say('modelGone') : say('unsupportedParams', { names: unsupported.map(name => nameOfParam(say, name)).join(say('listJoin')) }),
      ...(!unsupported.includes('model') && { action: { label: say('dropParams'), run: () => edit({ parameters: Object.fromEntries(Object.entries(stored.parameters).filter(([name]) => !unsupported.includes(name))) }) } }) }
    : null

  const body = <section className="board-editor nodrag nopan" data-expanded={expanded || undefined} aria-label={say(video ? 'videoNode' : 'imageNode')} onDoubleClick={event => event.stopPropagation()}>
    {notice && <Notice {...notice} />}
    <References {...{ references, issues, pinned, places }} model={name} onSwap={() => actions.swapFrames(id)}>
      {mode !== 'frames' && <Adder label={say(video ? 'addFile' : 'addReference')} others={() => others(readable)} onPick={item => take(item)} onUpload={room.length ? () => upload(room) : undefined} none={room.length ? undefined : say('canvas.video.limitTotal', { count: Math.min(limits.total, limits.images + limits.videos + limits.audios + (editing ? 1 : 0)) })} />}
      <Tooltip label={say(expanded ? 'collapseEditor' : 'expandEditor')}><button type="button" className="board-chip board-chip-icon board-editor-size" aria-label={say(expanded ? 'collapseEditor' : 'expandEditor')} onClick={() => setExpanded(!expanded)}><Icon name={expanded ? 'shrink' : 'expand'} size={16} /></button></Tooltip>
    </References>
    <Prompt key={expanded + mode} placeholder={say(mode === 'frames' ? 'framesPlaceholder' : video ? 'videoPlaceholder' : 'promptPlaceholder')} segments={data.draft?.segments} atEnd={expanded} {...{ cited, titles }} onChange={segments => edit({ segments })}
      panel={(close, pick) => <ReferenceList label={say('linkedReferences')} {...{ close }} references={references.filter(item => readable.includes(item.kind))} others={others(readable)} onPick={item => { if (take(item)) pick(item.id, citedAs(item)); else close(true) }} />} />
    <footer>
      <ModelChip {...{ models, entry, model }} reading={!settings} none={say(video ? 'noVideoModels' : 'noImageModels')} onPick={pickModel} />
      {video && <ModeChip {...{ mode }} modes={modesOf(entry).map(item => item.mode)} onPick={next => change(old => switchMode(old, old.mode, next))} />}
      {op && (video ? <VideoParams {...{ op, parameters }} onChange={setParam} /> : <BasicParams {...{ op, parameters }} onChange={setParam} />)}
      <span className="board-editor-end">
        {op && !video && <MoreParams {...{ op, parameters }} onChange={setParam} onReset={() => edit({ parameters: {} })} />}
        <span ref={capsule} className="board-send">
          <Price {...{ quote, name, waits }} edits={editing} />
          {(sent[id] || again) && <span className="board-send-word">{say(sent[id] ? 'sent' : 'generateAgain')}</span>}
          <Tooltip label={say(again ? 'generateAgain' : 'generate')} keys={keysOf('generate')}><Button size="icon" variant="primary" aria-label={say(again ? 'generateAgain' : 'generate')} busy={Boolean(sending[id])}
            disabled={Boolean(sending[id] || sent[id] || locked || resting || (unpriced && !unread) || (settings && !models.length))} onClick={press}><Icon name="arrowUp" size={16} emphasis /></Button></Tooltip>
        </span>
      </span>
    </footer>
  </section>
  if (!expanded) return body
  return <Modal.Root open onOpenChange={open => { if (!open) setExpanded(false) }}><Modal.Portal><Modal.Overlay className="vora-scrim" />
    <Modal.Content className="board-editor-stage" aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()} onEscapeKeyDown={event => { if (window.document.querySelector('.board-editor-stage .board-sheet')) event.preventDefault() }}>
      <Modal.Title hidden>{say('prompt')}</Modal.Title>{body}</Modal.Content></Modal.Portal></Modal.Root>
})

const citedAs = item => ({ kind: item.kind, label: item.tag ?? item.label, ...(item.kind === 'image' && item.asset && !item.pending && { thumb: pictureSource(fileOf(item.asset), thumbSize(item)) }) })
