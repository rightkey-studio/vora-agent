/** The nodes of a canvas. What a run made is shown; the panel under a node starts one. */
import React, { memo, useEffect, useRef, useState } from 'react'
import { Handle, NodeResizeControl, NodeResizer, Position } from '@xyflow/react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Icon } from '../../../../packages/icons/index.jsx'
import { Tooltip } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { clock } from '../../../../packages/ui/player.jsx'
import { NODE_WIDTH } from './actions.mjs'
import { useBoard, usePart } from './context.jsx'
import { elapsed, failureOf } from './failures.mjs'
import { CutLayer } from './Cut.jsx'
import { UploadFace, UploadStage } from './Files.jsx'
import { Seam, useOriginal } from './generate/Compare.jsx'
import { formatOf, weight } from './generate/words.mjs'
import { NodePicture, NodeSound, NodeVideo, Seen } from './media.jsx'
import { magneticOffset } from './model/graph.mjs'
import { NODE_SIZE_MAX } from './model/nodes.mjs'
import { pixelScale } from './model/scale.mjs'
import { activeStatuses, isVideoFile, mainResult, nodePicture, openFailures, requestedWidth, resultCount, taskAspect, toolResult } from './model/tasks.mjs'
import { compares } from './model/tools.mjs'
import { isVideoGen, progressOf, videoAspect } from './model/video.mjs'

const PORT_HIT = 80
const NOTE_PREVIEW = 60
const STACK = 3
const swings = {
  target: [{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: 'perspective(900px) rotateY(-12deg)', offset: .3 }, { transform: 'perspective(900px) rotateY(4deg)', offset: .65 }, { transform: 'perspective(900px) rotateY(0deg)' }],
  source: [{ transform: 'perspective(900px) rotateY(0deg)' }, { transform: 'perspective(900px) rotateY(8deg)', offset: .35 }, { transform: 'perspective(900px) rotateY(0deg)' }],
}

// The disc leans toward a mouse; what can be hit stays where it is.
function follow(event) {
  if (event.pointerType !== 'mouse' || event.buttons || still()) return
  const box = event.currentTarget.getBoundingClientRect()
  const zoom = box.width / PORT_HIT
  const { x, y } = magneticOffset((event.clientX - box.left - box.width / 2) / zoom, (event.clientY - box.top - box.height / 2) / zoom)
  event.currentTarget.style.setProperty('--port-x', x + 'px')
  event.currentTarget.style.setProperty('--port-y', y + 'px')
}
const settle = event => { event.currentTarget.style.removeProperty('--port-x'); event.currentTarget.style.removeProperty('--port-y') }

function Port({ id, side, name }) {
  const { say, openMenu } = useBoard()
  return <Handle id={side} type={side === 'left' ? 'target' : 'source'} position={side === 'left' ? Position.Left : Position.Right} className={'board-port board-port-' + side}
    aria-label={say(side === 'left' ? 'portIn' : 'portOut', { name })} onPointerMove={follow} onPointerLeave={settle} onPointerCancel={settle}
    onClick={event => { event.stopPropagation(); settle(event); openMenu({ x: event.clientX, y: event.clientY }, { nodeId: id, side }) }}>
    <span className="board-port-face"><Icon name="plus" size={14} /></span>
  </Handle>
}
// A node that takes no input keeps an unseen end for the links that were made into it before.
const Ports = ({ id, name, input = true }) => <>
  {input ? <Port {...{ id, name }} side="left" /> : <Handle id="left" type="target" position={Position.Left} className="board-port board-port-left board-port-end" isConnectable={false} aria-hidden="true" />}
  <Port {...{ id, name }} side="right" />
</>

function LinkFeedback({ id }) {
  const { view } = useBoard()
  const element = useRef(null)
  const answer = usePart(view, ({ target }) => target?.id === id ? target.valid ? 'valid' : 'refused' : undefined)
  const flash = usePart(view, state => state.flashes[id])
  useEffect(() => {
    if (!flash || still()) return
    const swing = element.current.parentElement.animate(swings[flash.role], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' })
    return () => swing.cancel()
  }, [flash])
  return <span ref={element} className="board-feedback" data-answer={answer} aria-hidden="true" />
}

function Name({ id, name, fallback, fixed }) {
  const { actions, view, say } = useBoard()
  const editing = usePart(view, state => state.renaming === id)
  const cancelled = useRef(false)
  const shown = name || fallback
  if (fixed) return <span className="board-name">{shown}</span>
  if (!editing) return <Tooltip label={say('renameHint')}><button type="button" className="board-name nodrag" onDoubleClick={event => { event.stopPropagation(); view.set({ renaming: id }) }}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === 'F2') { event.preventDefault(); event.stopPropagation(); view.set({ renaming: id }) } }}>{shown}</button></Tooltip>
  const close = event => {
    const next = event.currentTarget.value.trim()
    if (!cancelled.current && next !== name) actions.rename(id, next)
    cancelled.current = false
    view.set({ renaming: null })
  }
  return <input className="board-rename nodrag nopan" autoFocus defaultValue={name} placeholder={fallback} maxLength={100} aria-label={say('nodeName')} onFocus={event => event.currentTarget.select()} onBlur={close}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return
      cancelled.current = event.key === 'Escape'
      event.currentTarget.blur()
    }} />
}

function Mark({ mark }) {
  const { say } = useBoard()
  if (mark !== 'ok' && mark !== 'ng') return null
  return <span className="board-mark" data-mark={mark} role="img" aria-label={say('mark', { mark: mark.toUpperCase() })}>{mark.toUpperCase()}</span>
}
function Author({ author }) {
  const { say } = useBoard()
  const label = author?.creator?.kind === 'agent' ? say('agentMade') : author?.editor?.kind === 'agent' ? say('agentEdited') : null
  return label && <Tooltip label={label}><span className="board-author" role="img" aria-label={label}><Icon name="sparkles" size={12} /></span></Tooltip>
}
function Note({ note }) {
  const words = typeof note === 'string' ? note.trim() : ''
  if (!words) return null
  const label = words.length > NOTE_PREVIEW ? words.slice(0, NOTE_PREVIEW) + '…' : words
  return <Tooltip label={label}><span className="board-note" role="img" aria-label={label}><Icon name="note" size={12} /></span></Tooltip>
}

/** The line above a node: what it is, its name, what is marked on it, and its size or how long its run has taken. */
function Caption({ id, icon, iconLabel, lit, name, fallback, fixed, data, children }) {
  const { view } = useBoard()
  return <div className="board-caption" onDoubleClick={event => { event.stopPropagation(); if (!fixed) view.set({ renaming: id }) }}>
    <Icon name={icon} size={12} data-lit={lit || undefined} {...(iconLabel && { role: 'img', 'aria-label': iconLabel, 'aria-hidden': undefined })} />
    <Name {...{ id, name, fallback, fixed }} />
    <Mark mark={data.mark} /><Author author={data.author} /><Note note={data.note} />
    {children && <span className="board-meta">{children}</span>}
  </div>
}

// A node moves many times a second while dragged; what it shows changes only with these.
const settled = (before, after) => before.data === after.data && before.selected === after.selected && before.width === after.width && before.height === after.height
const node = Component => memo(Component, settled)

const MediaNode = node(function MediaNode({ id, data, selected, width }) {
  const { document, say, nameOf } = useBoard()
  const name = data.title || ''
  const kind = data.audio ? 'audio' : data.video ? 'video' : 'image'
  const made = data.asset?.kind === 'generation'
  const coming = Boolean(data.upload)
  const ratio = data.audio ? '5 / 2' : data.width > 0 && data.height > 0 ? data.width + ' / ' + data.height : '3 / 4'
  // A file placed before its size was known learns it here, once.
  const learn = (w, h) => { if (!data.width && w > 0 && h > 0) document.updateData(id, { width: w, height: h }) }
  return <div className="board-node" data-kind={kind} data-selected={selected}>
    <NodeResizer isVisible={selected} keepAspectRatio minWidth={120} minHeight={80} maxWidth={NODE_SIZE_MAX} maxHeight={NODE_SIZE_MAX} handleClassName="board-resize" lineClassName="board-resize-line" />
    <Caption {...{ id, data, name }} fallback={say(kind)} icon={data.audio ? 'music' : data.video ? 'video' : made ? 'generated' : 'imageUpload'} iconLabel={made ? say('generated') : data.audio || data.video ? undefined : say('uploaded')} lit={made}>
      {coming ? <UploadStage id={id} /> : data.duration_ms > 0 ? clock(data.duration_ms / 1000) : data.width > 0 && data.width + '×' + data.height}</Caption>
    <div className="board-face" style={{ aspectRatio: ratio }}>{coming ? <UploadFace id={id} sound={data.audio} /> : <Seen>
      {data.audio ? <NodeSound asset={data.asset} name={name || say('audio')} /> : data.video ? <NodeVideo asset={data.asset} onSize={learn} />
        : <NodePicture asset={data.asset} width={data.width} height={data.height} gif={data.gif} shownWidth={width || NODE_WIDTH} onSize={learn} />}
    </Seen>}{selected && kind === 'image' && <CutLayer id={id} />}</div>
    <LinkFeedback id={id} /><Ports id={id} name={nameOf({ type: 'media', data })} input={false} />
  </div>
})

// Read only: a link would take the press that moves the node, and pictures would come from anywhere.
const plain = { a: ({ children }) => <span>{children}</span>, img: () => null }
const Words = memo(function Words({ children }) { return <div className="board-prose"><Markdown remarkPlugins={[remarkGfm]} components={plain}>{children}</Markdown></div> })

const TextNode = node(function TextNode({ id, data, selected }) {
  const { view, say } = useBoard()
  const gone = Boolean(data.deleted)
  const active = runningOf(data)
  const failed = !active && data.tasks?.at(-1)?.status === 'failed'
  return <div className="board-node board-text" data-selected={selected} onDoubleClick={event => { event.stopPropagation(); if (!gone && !active) view.set({ writing: id }) }}>
    <NodeResizeControl position="bottom-right" minWidth={160} minHeight={96} maxWidth={NODE_SIZE_MAX} maxHeight={NODE_SIZE_MAX} className="board-arc" autoScale={false}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="M21.67 3.82A22 22 0 0 1 3.82 21.67" /></svg></NodeResizeControl>
    <Caption {...{ id, data }} name={data.title || ''} fallback={say('textNode')} fixed={gone} icon="words">
      {active ? <Busy task={active} /> : failed && <span className="board-failed">{say('textFailed')}</span>}</Caption>
    <div className="board-text-body" data-running={active ? '' : undefined}>
      {gone ? <p className="board-hint"><Icon name="trash" size={16} />{say('deleted')}</p> : data.text ? <Words>{data.text}</Words> : <p className="board-hint">{say('write')}</p>}
    </div>
    <LinkFeedback id={id} /><Ports id={id} name={data.title || say('textNode')} />
  </div>
})

const runningOf = data => data.reading ? null : data.tasks?.findLast(task => activeStatuses.has(task.status)) ?? null

/** What a run is doing and for how long, counted each second here alone. */
export function Busy({ task, doing }) {
  const { say, minutes } = useBoard()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const what = task.stage === 'retrying' ? 'retryingRun' : task.status === 'running' && doing || task.status
  const parts = progressOf(task)
  return <span className="board-busy">{say(what)}{parts.length > 0 && <b>{parts.map(part => part + '%').join(' ')}</b>}<time>{minutes(elapsed(task, now))}</time></span>
}
function Failure({ task }) {
  const { say, minutes } = useBoard()
  const took = elapsed(task)
  const after = task.error_code === 'prompt_blocked' ? say('notCharged') : [task.attempts > 1 && say('retriedOnce'), took > 0 && say('took', { time: minutes(took) }), task.tool !== 'convert' && say('refunded')].filter(Boolean).join(say('join'))
  return <div className="board-failure"><Icon name="alert" size={20} /><p>{say(failureOf(task))}</p><small>{after}</small></div>
}

const GenerateNode = node(function GenerateNode({ id, data, selected }) {
  const { document, preferences, view, say, nameOf } = useBoard()
  const resolution = usePart(preferences, state => state.sizing === 'resolution')
  const [size, setSize] = useState(null)
  const video = isVideoGen({ type: 'generate', data })
  const tasks = data.tasks ?? []
  const active = runningOf(data)
  const latest = tasks.at(-1)
  const main = mainResult(tasks, data.selected)
  const file = main && (main.image.width > 0 ? main.image : { ...main.image, ...(size?.id === main.image.file_id && size) })
  const total = resultCount(tasks)
  const lost = tasks.reduce((sum, task) => sum + openFailures(task, tasks).length, 0)
  const width = resolution ? Math.round(NODE_WIDTH * pixelScale(active ? requestedWidth(active) ?? file?.width : main ? file.width : requestedWidth({ input: data.draft }))) : NODE_WIDTH
  const shape = active ? taskAspect(active) ?? (file?.width > 0 ? file.height / file.width : video ? 9 / 16 : 1)
    : main ? isVideoFile(file) ? videoAspect(file, taskAspect(main.task)) : file.width > 0 ? file.height / file.width : 1
    : (latest?.status === 'failed' && taskAspect(latest)) || taskAspect({ input: data.draft }) || (video ? 9 / 16 : 1)
  const failed = !active && !main && latest?.status === 'failed'
  const asset = main && { kind: 'generation', id: main.image.file_id, generation_id: main.task.generation_id }
  const film = main && isVideoFile(main.image)
  const others = !active && total > 1 ? tasks.filter(task => task.status === 'succeeded').reverse().flatMap(task => task.images ?? []) : []
  const at = main ? others.findIndex(image => image.file_id === main.image.file_id) : 0
  return <div className="board-node" data-made="" data-selected={selected} style={{ width }}>
    <Caption {...{ id, data }} name={nameOf({ type: 'generate', data }, true)} fallback={say(video ? 'videoNode' : 'imageNode')} icon={video ? 'video' : 'generated'} lit>
      {active ? <Busy task={active} /> : film && main.image.duration_ms > 0 ? clock(main.image.duration_ms / 1000) : main && !film && main.image.width > 0 && main.image.width + '×' + main.image.height}</Caption>
    <div className="board-stack">
      {others.slice(1, STACK + 1).map((_, index) => {
        const image = others[(at + index + 1) % others.length]
        return <button key={index} type="button" tabIndex={-1} aria-hidden="true" className="board-back nodrag" style={{ '--layer': index + 1, zIndex: -index - 1 }} title={say('setMain')} onClick={() => document.updateData(id, { selected: image.file_id })} />
      })}
      <div className="board-face" data-empty={!main && !active ? '' : undefined} style={failed ? { minHeight: Math.round(width * shape) } : { height: Math.round(width * shape) }}>
        {active ? <span className="canvas-field" /> : main ? <Seen>{film ? <NodeVideo key={asset.id} asset={asset} onSize={(w, h) => { if (!(main.image.width > 0)) setSize({ id: main.image.file_id, width: w, height: h }) }} />
          : <NodePicture key={asset.id} asset={asset} width={main.image.width} height={main.image.height} gif={main.image.content_type === 'image/gif'} shownWidth={width} />}</Seen>
          : data.reading ? null : failed ? <Failure task={latest} /> : <Icon name={video ? 'video' : 'image'} size={28} />}
        {selected && main && !film && <CutLayer id={id} />}
      </div>
      {(tasks.length > 1 || total > 1 || lost > 0) && <Tooltip label={lost ? say(video ? 'someVideosFailed' : 'someFailed', { count: lost }) : say('recordsTitle')}><button type="button" className="board-count nodrag" data-failed={lost ? '' : undefined} aria-label={say('recordsTitle')}
        onClick={() => view.set(({ records }) => ({ records: records === id ? null : id }))}><Icon name="layers" size={12} />{total}</button></Tooltip>}
    </div>
    <LinkFeedback id={id} /><Ports id={id} name={nameOf({ type: 'generate', data })} />
  </div>
})

/** What a conversion made of the file. */
function Made({ asset }) {
  const { generator } = useBoard()
  const fact = usePart(generator, state => state.facts[asset.kind + ':' + asset.id])
  useEffect(() => { generator.learn([{ kind: 'image', asset }]) }, [generator, asset.id])
  return fact ? <><i>{weight(fact.size)}</i><i>{formatOf(fact.type)}</i></> : null
}
function NodeSeam({ id }) {
  const original = useOriginal(id)
  return original && <Seam asset={original} />
}

const ToolNode = node(function ToolNode({ id, type, data, selected }) {
  const { document, preferences, say, nameOf } = useBoard()
  const resolution = usePart(preferences, state => state.sizing === 'resolution')
  const active = runningOf(data)
  const latest = data.tasks?.at(-1)
  const result = toolResult(data.tasks)
  // Before it has a result it stands in the shape of the picture it reads.
  const source = usePart(document, ({ edges, nodes }) => {
    if (result) return ''
    const edge = edges.find(item => item.target === id)
    const picture = edge && nodePicture(nodes.find(item => item.id === edge.source))
    return picture?.width > 0 && picture.height > 0 ? picture.width + ':' + picture.height : ''
  })
  const [w, h] = source ? source.split(':').map(Number) : [result?.width, result?.height]
  const width = resolution ? Math.round(NODE_WIDTH * pixelScale(active?.output_width || w)) : NODE_WIDTH
  const failed = !active && !result && latest?.status === 'failed'
  const height = Math.round(width * (w > 0 && h > 0 ? h / w : 1))
  const factor = result?.task.parameters?.factor
  // The original is read once the pointer first comes over the result, not for every node of the board.
  const [peeked, setPeeked] = useState(false)
  return <div className="board-node" data-made="" data-selected={selected} style={{ width }}>
    <Caption {...{ id, data }} name={data.title || ''} fallback={say(type)} icon={type === 'upscale' ? 'hd' : 'convert'} lit>
      {active ? <Busy task={active} doing={type === 'upscale' ? 'upscaling' : 'converting'} /> : result?.width > 0 && <>{type === 'convert' ? <Made asset={result.asset} /> : factor && <i>{factor}x</i>}{result.width}×{result.height}</>}</Caption>
    <div className="board-face" data-empty={!result && !active ? '' : undefined} style={failed ? { minHeight: height } : { height }} onPointerEnter={result && !active && compares(type) ? () => setPeeked(true) : undefined}>
      {active ? <span className="canvas-field" /> : result ? <Seen><NodePicture key={result.asset.id} asset={result.asset} width={result.width} height={result.height} shownWidth={width} /></Seen>
        : data.reading ? null : failed ? <Failure task={latest} /> : <Icon name={type === 'upscale' ? 'hd' : 'convert'} size={28} />}
      {peeked && result && !active && <NodeSeam key={result.asset.id} id={id} />}
      {selected && result && !active && <CutLayer id={id} />}
    </div>
    <LinkFeedback id={id} /><Ports id={id} name={nameOf({ type, data })} />
  </div>
})

const RunNode = node(function RunNode({ id, data, selected }) {
  const { say } = useBoard()
  return <div className="board-node" data-made="" data-selected={selected} style={{ width: NODE_WIDTH }}>
    <Caption {...{ id, data }} name={data.title || ''} fallback={say('app')} icon="app" lit>{data.width > 0 && data.width + '×' + data.height}</Caption>
    <div className="board-face" data-empty={data.asset ? undefined : ''} style={{ aspectRatio: data.asset && data.width > 0 && data.height > 0 ? data.width + ' / ' + data.height : '3 / 2' }}>
      {data.asset ? <Seen>{data.video ? <NodeVideo asset={data.asset} /> : <NodePicture asset={data.asset} width={data.width} height={data.height} shownWidth={NODE_WIDTH} />}</Seen>
        : <p className="board-hint"><Icon name="app" size={20} />{say('appWeb')}</p>}
    </div>
    <LinkFeedback id={id} /><Ports id={id} name={data.title || say('app')} input={false} />
  </div>
})

const GroupNode = node(function GroupNode({ id, data, selected }) {
  const { say } = useBoard()
  return <div className="board-node board-group" data-selected={selected}><Caption {...{ id, data }} name={data.title || ''} fallback={say('newGroup')} icon="frame" /></div>
})

/** A kind this version does not know: it can be moved, linked and removed, and is written back as it came. */
const UnknownNode = node(function UnknownNode({ id, data, selected }) {
  const { say } = useBoard()
  const name = typeof data.title === 'string' ? data.title : ''
  return <div className="board-node board-unknown" data-selected={selected}>
    <Caption {...{ id }} data={{}} name={name} fallback={say('unknown')} fixed icon="puzzle" />
    <div className="board-face" data-empty=""><Icon name="puzzle" size={24} /></div>
    <LinkFeedback id={id} /><Ports id={id} name={name || say('unknown')} />
  </div>
})

export const nodeTypes = { media: MediaNode, text: TextNode, generate: GenerateNode, upscale: ToolNode, convert: ToolNode, app_run: RunNode, group: GroupNode, default: UnknownNode }
export const UNKNOWN = 'default'
