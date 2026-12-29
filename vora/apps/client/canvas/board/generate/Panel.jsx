/** What a picture node is given, and the press that spends credits. It hangs under the one selected node. */
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dialog as Modal } from 'radix-ui'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Button, Tooltip } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { pictureSource } from '../../../../../packages/client-api/canvas.mjs'
import { useBoard, usePart } from '../context.jsx'
import { keysOf } from '../keys.mjs'
import { admit, edgeOf } from '../links.mjs'
import { fileOf } from '../media.jsx'
import { formOf, groupOf } from '../model/form.mjs'
import { present } from '../model/marks.mjs'
import { modelAccess, modelLocked, modelsFor, unavailable } from '../model/models.mjs'
import { applies, keepForModel, operationOf, withChoice } from '../model/params.mjs'
import { draftOf, pictureNumber, referenceIssue, referencesOf } from '../model/submission.mjs'
import { activeStatuses } from '../model/tasks.mjs'
import { ModelChip } from './Models.jsx'
import { BasicParams, MoreParams } from './Params.jsx'
import { Price, useQuote } from './Price.jsx'
import { Prompt } from './Prompt.jsx'
import { ReferenceList, References, thumbSize } from './References.jsx'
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
function noticeOf({ reason, need, has, count, model }, { say, account, document, generator, id }) {
  const go = (label, place) => ({ label: say(label), run: () => account(place) })
  if (reason === 'plan') return { words: lockedOf(say, need, model), action: go(need === 'paid' ? 'topUp' : 'upgrade', placeFor(need)) }
  if (reason === 'credits') return { words: has !== null && need > has ? say('creditsShort', { need: credits(need), missing: credits(need - has) }) : say('creditsOut'), action: go('topUp', 'credits') }
  if (reason === 'settingsUnread') return { words: say('hold.settingsUnread'), action: { label: say('retry'), run() { generator.dismiss(id); void document.readModels(0) } } }
  return { words: say('hold.' + reason, { count }) ?? say('hold.refused') }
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
  const unread = usePart(document, state => state.settingsFailed)
  const linked = useSame(document, ({ nodes, edges }) => referencesOf(id, nodes, edges))
  const form = useSame(document, ({ nodes }) => formOf(groupOf(nodes, nodes.find(node => node.id === id) ?? none)).params.map(({ key, title }) => [key, title]))
  const { notices, sending, sent, facts, said, balance } = usePart(generator, state => state)
  const [expanded, setExpanded] = useState(false)
  const [adding, setAdding] = useState(false)
  const capsule = useRef(null)

  const labelOf = item => item.name || (item.kind === 'image' ? say('pictureNumber', { n: pictureNumber(linked, item.id) }) : item.kind === 'text' ? item.text.trim().slice(0, OPENING) || say('textNode') : say(item.kind))
  const references = useMemo(() => linked.map(item => ({ ...item, label: labelOf(item) })), [linked, say])
  const cited = useMemo(() => new Map(references.map(item => [item.id, citedAs(item)])), [references])
  const titles = useMemo(() => new Map(form), [form])
  const draft = useMemo(() => draftOf(data ?? none, settings, linked), [data, settings, linked])
  const { model, entry, op, parameters, unsupported, stored } = draft
  const pictures = linked.filter(item => item.kind === 'image')
  const quote = useQuote(op ? model : '', op && Object.fromEntries(Object.entries(parameters).filter(([name]) => applies(op, parameters, name))), pictures.length)
  const models = settings ? modelsFor(settings, 'image') : []
  const issues = new Map()
  for (const item of linked) {
    const fact = item.asset && facts[item.asset.kind + ':' + item.asset.id]
    const issue = referenceIssue(item, item.size ? item : fact, entry) ?? (said[item.edge]?.model === model ? said[item.edge].issue : null)
    if (issue) issues.set(item.edge, issue)
  }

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
    if (await generator.generate(id, quote) || still()) return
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
  const edit = make => {
    const now = document.node(id)
    if (now) document.updateData(id, { draft: { ...draftOf(now.data, settings, linked).stored, ...make } })
  }
  const setParam = (name, value) => { edit({ parameters: withChoice(op, stored.parameters, name, value) }); actions.shareParameter(id, name, value) }
  const pickModel = next => edit({ model: next, parameters: keepForModel(operationOf(settings, next, pictures.length > 0), stored.parameters) })

  /** Links a node of the canvas, unless it is linked. */
  const take = item => linked.some(one => one.id === item.id) || actions.connect({ source: item.id, target: id })
  function others() {
    const { nodes, edges } = document
    const target = document.node(id)
    return nodes.filter(node => present(node) && node.id !== id && !linked.some(item => item.id === node.id) && ['text', 'media', 'generate', 'upscale', 'convert', 'app_run'].includes(node.type) && !admit(node, target, { nodes, edges, settings }).refusal)
      .flatMap(node => referencesOf('', [node], [{ id: '', source: node.id, target: '' }]).filter(item => item.kind === 'image' || item.kind === 'text').map(item => ({ ...item, label: item.name || (item.kind === 'text' && item.text.trim().slice(0, OPENING)) || nameOf(node) })))
  }

  const locked = entry && modelLocked(entry)
  const resting = entry && unavailable(entry)
  const again = data.tasks?.some(task => activeStatuses.has(task.status))
  const told = notices[id]
  // An answered shortage goes by itself.
  const held = told && !(told.reason === 'credits' && told.need && balance >= told.need && balance > (told.has ?? -1)) ? told : null
  const pinned = held?.edge && issues.has(held.edge) ? held.edge : ''
  const notice = locked && !resting ? noticeOf({ reason: 'plan', need: modelAccess(entry).need, model: entry.display_name || model }, { ...board, id })
    : held && !pinned ? { ...noticeOf(held, { ...board, id }), onClose: () => generator.dismiss(id) }
    : !settings && unread ? noticeOf({ reason: 'settingsUnread' }, { ...board, id })
    : resting ? { words: say('hold.model'), quiet: true }
    : unsupported.length && models.length ? { quiet: true, words: unsupported.includes('model') ? say('modelGone') : say('unsupportedParams', { names: unsupported.map(name => nameOfParam(say, name)).join(say('listJoin')) }),
      ...(!unsupported.includes('model') && { action: { label: say('dropParams'), run: () => edit({ parameters: Object.fromEntries(Object.entries(stored.parameters).filter(([name]) => !unsupported.includes(name))) }) } }) }
    : null
  const name = entry?.display_name || model

  const body = <section className="board-editor nodrag nopan" data-expanded={expanded || undefined} aria-label={say('imageNode')} onDoubleClick={event => event.stopPropagation()}>
    {notice && <Notice {...notice} />}
    <References {...{ references, issues, pinned }} model={name}>
      <div className="board-anchor">
        <Tooltip label={say('addReference')}><button type="button" className="board-reference-add" aria-label={say('addReference')} aria-haspopup="dialog" aria-expanded={adding} onPointerDown={event => { if (adding) event.stopPropagation() }} onClick={() => setAdding(!adding)}><Icon name="plus" size={18} /></button></Tooltip>
        {adding && <ReferenceList label={say('addReference')} references={[]} others={others()} close={() => setAdding(false)} onPick={item => { setAdding(false); take(item) }} onUpload={() => { setAdding(false); pick({ nodeId: id, side: 'left' }, true) }} />}
      </div>
      <Tooltip label={say(expanded ? 'collapseEditor' : 'expandEditor')}><button type="button" className="board-chip board-chip-icon board-editor-size" aria-label={say(expanded ? 'collapseEditor' : 'expandEditor')} onClick={() => setExpanded(!expanded)}><Icon name={expanded ? 'shrink' : 'expand'} size={16} /></button></Tooltip>
    </References>
    <Prompt key={String(expanded)} segments={data.draft?.segments} atEnd={expanded} {...{ cited, titles }} onChange={segments => edit({ segments })}
      panel={(close, pick) => <ReferenceList label={say('linkedReferences')} {...{ references, close }} others={others()} onPick={item => { if (take(item)) pick(item.id, citedAs(item)); else close(true) }} />} />
    <footer>
      <ModelChip {...{ models, entry, model }} reading={!settings} onPick={pickModel} />
      {op && <BasicParams {...{ op, parameters }} onChange={setParam} />}
      <span className="board-editor-end">
        {op && <MoreParams {...{ op, parameters }} onChange={setParam} onReset={() => edit({ parameters: {} })} />}
        <span ref={capsule} className="board-send">
          <Price {...{ quote, name }} />
          {(sent[id] || again) && <span className="board-send-word">{say(sent[id] ? 'sent' : 'generateAgain')}</span>}
          <Tooltip label={say(again ? 'generateAgain' : 'generate')} keys={keysOf('generate')}><Button size="icon" variant="primary" aria-label={say(again ? 'generateAgain' : 'generate')} busy={Boolean(sending[id])}
            disabled={Boolean(sending[id] || sent[id] || locked || resting || (settings && !models.length))} onClick={press}><Icon name="arrowUp" size={16} emphasis /></Button></Tooltip>
        </span>
      </span>
    </footer>
  </section>
  if (!expanded) return body
  return <Modal.Root open onOpenChange={open => { if (!open) setExpanded(false) }}><Modal.Portal><Modal.Overlay className="vora-scrim" />
    <Modal.Content className="board-editor-stage" aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()} onEscapeKeyDown={event => { if (window.document.querySelector('.board-editor-stage .board-sheet')) event.preventDefault() }}>
      <Modal.Title hidden>{say('prompt')}</Modal.Title>{body}</Modal.Content></Modal.Portal></Modal.Root>
})

const citedAs = item => ({ kind: item.kind, label: item.label, ...(item.kind === 'image' && item.asset && !item.pending && { thumb: pictureSource(fileOf(item.asset), thumbSize(item)) }) })
