/** Every generation of a node, newest first, on the board beside it. A failed picture is made again here, and any picture made the main one. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReactFlow, useStore, useStoreApi, ViewportPortal } from '@xyflow/react'
import { Icon } from '../../../../../packages/icons/index.jsx'
import { Segmented, Tooltip } from '../../../../../packages/ui/index.jsx'
import { still } from '../../../../../packages/ui/motion.mjs'
import { NODE_WIDTH } from '../actions.mjs'
import { useBoard, usePart } from '../context.jsx'
import { failureOf } from '../failures.mjs'
import { NodeVideo } from '../media.jsx'
import { recordFile } from '../model/files.mjs'
import { activeStatuses, isVideoFile, mainResult } from '../model/tasks.mjs'
import { Busy } from '../nodes.jsx'
import { Picture } from '../../Picture.jsx'
import { fileOf } from '../media.jsx'
import { askedOf, factsOf, isFilm, madeAt, slidesOf } from './records.mjs'
import { thumbSize } from './References.jsx'

const GAP = 24
const WIDTH = 640
const CARD = 72
const CARD_GAP = 6
const PEEK = 9
const PREVIEW = 420
const wait = { fan: 60, fold: 200, preview: 140, gone: 160 }

const assetOf = (task, image) => ({ kind: 'generation', id: image.file_id, generation_id: task.generation_id })
function Shot({ task, image, size }) {
  const asset = assetOf(task, image)
  if (isVideoFile(image)) return <NodeVideo asset={asset} />
  return <Picture asset={fileOf(asset)} size={thumbSize({ asset, width: image.width, gif: image.content_type === 'image/gif' }, size)} fallback={<Icon name="alert" size={18} />} />
}

/** Why a picture did not come back, and the press that makes it again. */
function Lost({ node, task, failure }) {
  const { generator, say } = useBoard()
  const retrying = usePart(generator, state => state.retrying[task.generation_id + ':' + failure.slot])
  const busy = retrying === 'busy'
  return <div className="board-record-state" data-failed=""><Icon name="alert" size={20} /><p>{say(failureOf(failure))}</p><small>{say('notCharged')}</small>
    <button type="button" className="board-record-tool" aria-busy={busy || undefined} disabled={busy} onClick={() => void generator.retry(node, task.generation_id, failure.slot)}><Icon name="refresh" size={14} />{say(busy ? 'retryingPicture' : 'retry')}</button>
    {retrying && !busy && <small role="alert">{say('hold.' + retrying) ?? say('hold.refused')}</small>}</div>
}
/** A record with no picture: still under way, or failed as a whole. */
function State({ task }) {
  const { say } = useBoard()
  if (activeStatuses.has(task.status)) return <span className="canvas-field" />
  return <div className="board-record-state" data-failed=""><Icon name="alert" size={20} /><p>{say(failureOf(task))}</p><small>{say(task.error_code === 'prompt_blocked' ? 'notCharged' : 'refunded')}</small></div>
}
function Tools({ node, task, image, main }) {
  const { actions, document, transfers, view, nameOf, say } = useBoard()
  const icon = (name, kind, run) => <Tooltip label={say(kind)}><button type="button" className="board-record-tool" aria-label={say(kind)} onClick={run}><Icon name={name} size={16} /></button></Tooltip>
  return <span className="board-record-tools">
    {icon('expand', 'view', () => view.set({ look: { id: node, key: image.file_id } }))}
    {icon('download', 'download', () => void transfers.download([{ ...recordFile(task, image), name: nameOf(document.node(node)) }], ''))}
    {icon('duplicate', isVideoFile(image) ? 'takeOutVideo' : 'takeOut', () => actions.takeOut(node, assetOf(task, image), image))}
    {main ? <span className="board-record-tool">{say('isMain')}</span> : <button type="button" className="board-record-tool" onClick={() => document.updateData(node, { selected: image.file_id })}>{say('setMain')}</button>}
  </span>
}
function Facts({ task, facts, count, children }) {
  const { say, copyWords, lang } = useBoard()
  const at = madeAt(task)
  const today = new Date(at).toDateString() === new Date().toDateString()
  return <div className="board-record-facts">
    <p><b>{facts.model || '—'}</b>{count > 0 && <span>{say(isFilm(task) ? 'videosMade' : 'picturesMade', { count })}</span>}{at > 0 && <time>{new Date(at).toLocaleString(lang, { hour: '2-digit', minute: '2-digit', hour12: false, ...(!today && { month: 'numeric', day: 'numeric' }) })}</time>}</p>
    {children}
    <div>{facts.chips.map(chip => <span key={chip}>{chip}</span>)}{facts.prompt && <button type="button" onClick={() => copyWords(facts.prompt)}><Icon name="copy" size={12} />{say('copyPrompt')}</button>}</div>
  </div>
}

/** A record as a card whose picture is paged through. */
function Card({ node, task, tasks, facts, main }) {
  const { say } = useBoard()
  const slides = slidesOf(task, tasks)
  const [at, setAt] = useState(() => Math.max(0, slides.findIndex(slide => slide.key === main)))
  const index = Math.min(at, Math.max(0, slides.length - 1))
  const slide = slides[index]
  const go = step => setAt((index + step + slides.length) % slides.length)
  return <article className="board-record-card">
    <div className="board-record-frame" data-main={slide && slide.key === main ? '' : undefined}>
      {slide?.image ? <Shot key={slide.key} task={task} image={slide.image} size={1024} /> : slide ? <Lost {...{ node, task }} failure={slide.failure} /> : <State task={task} />}
      {slides.length > 1 && <><span className="board-record-count" aria-live="polite">{index + 1}/{slides.length}</span>
        <button type="button" className="board-record-tool board-record-step" aria-label={say(isFilm(task) ? 'previousVideo' : 'previousPicture')} onClick={() => go(-1)}><Icon name="chevronLeft" size={16} /></button>
        <button type="button" className="board-record-tool board-record-step" data-next="" aria-label={say(isFilm(task) ? 'nextVideo' : 'nextPicture')} onClick={() => go(1)}><Icon name="chevronRight" size={16} /></button></>}
      {slide?.image && <Tools {...{ node, task }} image={slide.image} main={slide.key === main} />}
    </div>
    <Facts {...{ task, facts }} count={task.images?.length ?? 0}>{activeStatuses.has(task.status) && <Busy task={task} />}</Facts>
  </article>
}

/** A record as a row. Its pictures lie in a stack that fans out under the pointer; one of them held for a moment is shown large. */
function Row({ node, task, tasks, facts, main, onLook, onAway }) {
  const { document, say } = useBoard()
  const slides = slidesOf(task, tasks)
  const [open, setOpen] = useState(false)
  const timer = useRef(null)
  const stack = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const fans = slides.length > 1
  const live = open || !fans
  const later = (next, delay) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(next), delay) }
  const top = Math.max(0, slides.findIndex(slide => slide.key === main))
  const running = activeStatuses.has(task.status)
  const laid = depth => ({ transform: `translateX(${depth * PEEK}px) scale(${1 - depth * .06}) rotate(${depth * 4}deg)`, zIndex: 10 - depth })
  return <li className="board-record-row" data-open={open || undefined}>
    <div ref={stack} className="board-record-stack" onPointerEnter={() => { if (fans) later(true, wait.fan) }} onPointerLeave={() => later(false, wait.fold)}
      onFocus={() => { if (fans) later(true, 0) }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) later(false, wait.fold) }}>
      <i aria-hidden="true" style={{ width: open ? slides.length * (CARD + CARD_GAP) - CARD_GAP : CARD + 3 * PEEK }} />
      {slides.length ? slides.map((slide, index) => {
        const depth = index === top ? 0 : index < top ? index + 1 : index
        return <button key={slide.key} type="button" className="board-record-thumb" data-main={slide.key === main ? '' : undefined} data-failed={slide.failure ? '' : undefined} tabIndex={live || !depth ? 0 : -1}
          aria-label={slide.image ? say(isFilm(task) ? 'setMainVideo' : 'setMainOf', { n: index + 1 }) : say(isFilm(task) ? 'videoFailed' : 'pictureFailed', { n: slide.failure.slot + 1 })}
          style={open ? { transform: `translateX(${index * (CARD + CARD_GAP)}px)`, zIndex: 10 - depth } : { ...laid(Math.min(depth, 3)), ...(depth > 3 && { opacity: 0 }) }}
          onPointerEnter={() => { if (live) onLook(stack.current, index, task, slide) }} onPointerLeave={onAway}
          onClick={() => { if (!live) setOpen(true); else if (slide.image) document.updateData(node, { selected: slide.key }) }}>
          {slide.image ? <Shot task={task} image={slide.image} size={256} /> : <Icon name="alert" size={18} />}</button>
      }) : Array.from({ length: askedOf(task) }, (_, depth) => <span key={depth} className="board-record-thumb" data-failed={running ? undefined : ''} style={laid(depth)}>{depth === 0 && (running ? <span className="canvas-field" /> : <Icon name="alert" size={18} />)}</span>)}
    </div>
    <Facts {...{ task, facts }} count={task.images?.length ?? 0}>{running ? <Busy task={task} /> : task.status === 'failed' ? <p className="board-record-why">{say(failureOf(task))}</p> : facts.prompt && <p className="board-record-prompt">{facts.prompt}</p>}</Facts>
  </li>
}
function List({ sheet, ...common }) {
  const { records, factsFor, node, main } = common
  const [look, setLook] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  function onLook(stack, index, task, slide) {
    clearTimeout(timer.current)
    const show = () => {
      const host = sheet.current
      if (!host || !stack.isConnected) return
      const outer = host.getBoundingClientRect()
      const box = stack.getBoundingClientRect()
      const scale = outer.width / host.offsetWidth || 1
      setLook({ id: task.generation_id, key: slide.key, x: (box.left - outer.left) / scale + index * (CARD + CARD_GAP), y: (box.top - outer.top) / scale })
    }
    if (look) show(); else timer.current = setTimeout(show, wait.preview)
  }
  const onAway = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setLook(null), wait.gone) }
  const task = look && records.find(item => item.generation_id === look.id)
  const slide = task && slidesOf(task, common.tasks).find(item => item.key === look.key)
  let preview = null
  if (slide) {
    const ratio = slide.image?.width > 0 && slide.image.height > 0 ? slide.image.width / slide.image.height : 1
    const [w, h] = slide.failure ? [240, 180] : ratio >= 1 ? [PREVIEW, PREVIEW / ratio] : [PREVIEW * ratio, PREVIEW]
    const over = look.y - 10 - h >= -40
    preview = <div className="board-record-look" data-side={over ? 'top' : 'bottom'} style={{ width: w, height: h, left: Math.max(12, Math.min(look.x + CARD / 2 - w / 2, WIDTH - w - 12)), top: over ? look.y - 10 - h : look.y + CARD + 10 }}
      onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={onAway}>
      {slide.image ? <><Shot key={slide.key} task={task} image={slide.image} size={1024} /><Tools {...{ node, task }} image={slide.image} main={slide.key === main} /></> : <Lost {...{ node, task }} failure={slide.failure} />}</div>
  }
  return <><ol className="board-record-list nowheel">{records.map(item => <Row key={item.generation_id} {...{ ...common, onLook, onAway }} task={item} facts={factsFor(item)} />)}</ol>{preview}</>
}

/** @param {{ id: string }} props The node whose records are open. */
export function Records({ id }) {
  const board = useBoard()
  const { document, view, preferences, say } = board
  const data = usePart(document, state => state.nodes.find(node => node.id === id)?.data)
  const settings = usePart(document, state => state.settings)
  const layout = usePart(preferences, state => state.records)
  const x = useStore(state => state.nodeLookup.get(id)?.internals.positionAbsolute.x)
  const y = useStore(state => state.nodeLookup.get(id)?.internals.positionAbsolute.y)
  const beside = useStore(state => state.nodeLookup.get(id)?.measured.width) ?? NODE_WIDTH
  const flow = useReactFlow()
  const store = useStoreApi()
  const sheet = useRef(null)
  const close = () => view.set({ records: null })
  // The board glides until node and records are both in sight, once: from then on it stays where the user takes it.
  useLayoutEffect(() => {
    const { width, height } = store.getState()
    const { offsetHeight } = sheet.current
    const zoom = Math.min(width * .92 / (beside + GAP + WIDTH), height * .86 / offsetHeight, Math.max(flow.getZoom(), .8))
    void flow.setCenter(x + (beside + GAP + WIDTH) / 2, y + offsetHeight / 2, { zoom, duration: still() ? 0 : 420 })
  }, [])
  useEffect(() => {
    const key = event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); event.stopImmediatePropagation(); close() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  if (!data || x === undefined) return null
  const tasks = data.tasks ?? []
  const records = tasks.toReversed()
  const main = mainResult(tasks, data.selected)?.image.file_id
  const factsFor = task => factsOf(task, settings, board)
  const common = { node: id, tasks, records, main, factsFor }
  return <ViewportPortal><section ref={sheet} className="board-records nodrag nopan" role="dialog" aria-label={say('recordsTitle')} style={{ transform: `translate(${x + beside + GAP}px,${y}px)` }}
    onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} onContextMenu={event => event.stopPropagation()}>
    <header><h3>{say('recordsTitle')}<span>{records.length}</span></h3>
      <Segmented label={say('recordsLayout')} value={layout} onValueChange={records => preferences.set({ records })} options={[{ value: 'grid', label: say('recordsGrid') }, { value: 'list', label: say('recordsList') }]} />
      <Tooltip label={say('close')}><button type="button" className="board-chip board-chip-icon" aria-label={say('close')} onClick={close}><Icon name="close" size={16} /></button></Tooltip></header>
    {layout === 'grid' ? <div className="board-record-grid nowheel">{records.map(task => <Card key={task.generation_id} {...common} task={task} facts={factsFor(task)} />)}</div> : <List {...common} sheet={sheet} />}
  </section></ViewportPortal>
}
