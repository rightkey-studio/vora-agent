/** One canvas, opened in the main area. */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import { pictureSource } from '../../../../packages/client-api/canvas.mjs'
import { Button, Dialog, Input, Tooltip, useToast } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { Beta } from '../../beta.jsx'
import { nodesOf } from '../carry.mjs'
import { createActions } from './actions.mjs'
import { BandEnd } from './Band.jsx'
import { pngOf } from './clipboard.mjs'
import { BoardContext, usePart } from './context.jsx'
import { createCut } from './cut.mjs'
import { createDocument } from './document.mjs'
import { Filing, Look, Transfers } from './Files.jsx'
import { Flow } from './Flow.jsx'
import { Compare } from './generate/Compare.jsx'
import { createGenerator } from './generator.mjs'
import { createMaterials } from './materials.mjs'
import { fileOf } from './media.jsx'
import { acceptOf, nodesWithFiles, shownFile } from './model/files.mjs'
import { cutPicture } from './model/cut.mjs'
import { isGroup } from './model/groups.mjs'
import { generationNodeName, isToolType } from './model/nodes.mjs'
import { isVideoGen } from './model/video.mjs'
import { previewOf, sizeOf } from './probe.mjs'
import { createPreferences, createStore } from './store.mjs'
import { speaker, text } from './text.mjs'
import { createTransfers } from './transfers.mjs'
import { createUploads } from './uploads.mjs'
import Writer from './Writer.jsx'
import './board.css'

const preferences = createPreferences()
const request = (operation, payload, id) => window.vora.request(operation, payload, id)

/** Canvases with something still to write, so that leaving the window can wait for them. */
const open = new Set()
let answering = false
/** From the first canvas on: before the app quits it waits for this page's word that everything done has been written, or could not be. */
function answerLeaving() {
  if (answering) return
  answering = true
  window.vora.subscribe(async event => {
    if (event.type !== 'canvas.board' || event.kind !== 'leaving') return
    await Promise.allSettled([...open].map(board => board.flush()))
    await window.vora.request('canvas/board/settled', {})
  })
}

/** What a node is called where its own name is missing. `own`: only the name it was given. */
const namer = say => (node, own = false) => {
  const { type, data } = node
  if (type === 'generate') return generationNodeName(data.title) || (own ? '' : say(isVideoGen(node) ? 'videoNode' : 'imageNode'))
  const kind = type === 'media' ? data.audio ? 'audio' : data.video ? 'video' : 'image' : type === 'text' ? 'textNode' : type === 'group' ? 'newGroup' : type === 'app_run' ? 'app' : isToolType(type) ? type : 'unknown'
  return typeof data.title === 'string' && data.title.trim() || (own ? '' : say(kind))
}

/** What is open over a canvas, and the tool in hand: gone whenever it is left. */
const resting = { tool: 'select', hidden: false, target: null, flashes: {}, guides: [], renaming: null, writing: null, menu: null, press: null, records: null, compare: null, ready: null, spot: null, look: null, filing: null, question: null }

// Canvases left while files or a generation are still under way. Coming back finds them as they are.
const left = new Map()
// What was selected on each canvas when it was last looked at.
const picked = new Map()

/** Everything behind an open canvas, whether or not it is looked at. */
function createBoard({ canvasId, lang, notify, balance }) {
  const words = speaker(lang)
  const say = (kind, values) => notify(words(kind, values))
  const view = createStore(resting)
  const nameOf = namer(words)
  // A run that failed has given its credits back.
  const document = createDocument({ canvasId, untitled: words('textNode'), request, notify: say, view: () => view.get().ready?.viewport() ?? null, still, ended: () => void generator.credits() })
  const generator = createGenerator({ document, request, balance, label: n => words('pictureNumber', { n }) })
  /** Opens where credits or a membership are bought. */
  const account = place => void request('desktop/canvas/account', { place }).catch(() => say('accountFailed'))
  const center = () => view.get().ready?.center() ?? { x: 0, y: 0 }
  const actions = createActions({ document, view, preferences, nameOf, say, ask: question => view.set({ question }), center, reveal: ids => view.get().ready?.reveal(ids) })
  const uploads = createUploads({ document, request, say, place(made, link) { const placed = actions.place(made, link); view.get().ready?.show(placed.map(node => node.id)); return placed }, sizeOf, previewOf })
  const cut = createCut({ document, actions, uploads, request, words, sizing: () => preferences.get().sizing, cut: (asset, boxes) => cutPicture(pictureSource(fileOf(asset)), boxes) })
  const transfers = createTransfers({ request, say })
  const materials = createMaterials({ request, say })
  const files = (ids = actions.chosenIds()) => nodesWithFiles(document.nodes, ids).map(node => ({ ...shownFile(node), name: nameOf(node) }))
  const write = { async flush() { await generator.idle(); await document.flush() } }
  let stop = null
  let turn = null

  /** One still picture is copied as a picture too, for other programs. Until it has been read its name is what they paste. */
  function copyPicture(words) {
    const chosen = document.nodes.filter(node => actions.chosenIds().includes(node.id))
    const file = chosen.length === 1 && shownFile(chosen[0])
    if (file && file.type === 'image') pngOf(pictureSource(fileOf(file.asset))).then(bytes => request('canvas/files/copy', { words, bytes })).catch(() => { /* The nodes are copied all the same. */ })
  }
  /** Something of the library, put beside a node as its reference or at a place. */
  async function bring(tile, link = null) {
    let made
    try { made = await nodesOf(tile, request) } catch { return say('materialFailed', { name: tile.name }) }
    if (!made.length) return say(tile.type === 'subject' ? 'subjectEmpty' : 'materialFailed', { name: tile.name })
    const placed = actions.place(made, link)
    // A reference shows in the panel of the node it is for, so that node stays where it is.
    view.get().ready?.show([...placed.map(node => node.id), ...(link?.nodeId ? [link.nodeId] : [])])
    // The next reference is for the same node.
    if (link?.nodeId) document.select([link.nodeId])
  }
  return { document, request, bring, sayAloud: say, actions, generator, uploads, cut, transfers, materials, account, lang, view, preferences, nameOf, say: words, copyPicture, openMenu: (at, link) => view.get().ready.openMenu(at, link),
    minutes(ms) { const seconds = Math.floor(ms / 1000); return text[lang].minutes(Math.floor(seconds / 60), seconds % 60) },
    copyWords: words => navigator.clipboard.writeText(words).then(() => say('copied'), () => say('copyFailed')),
    copyLink: link => navigator.clipboard.writeText(link).then(() => say('linkCopied'), () => say('copyFailed')),
    copyNodes() { const names = actions.copy(); if (names) navigator.clipboard.writeText(names).then(() => copyPicture(names), () => say('copyFailed')) },
    /** Files chosen in the system's own window, of these kinds only if any are named. A place of its own takes one. */
    pick(link = null, kinds) {
      const to = link ?? { near: center() }
      const input = Object.assign(window.document.createElement('input'), { type: 'file', multiple: !link?.slot, accept: acceptOf(kinds) })
      input.addEventListener('change', () => void uploads.take([...input.files], to))
      input.click()
    },
    download(ids) {
      const chosen = files(ids)
      const group = ids?.length === 1 && document.node(ids[0])
      if (chosen.length) void transfers.download(chosen, group && isGroup(group) ? nameOf(group) : document.getSnapshot().canvas?.name || words('board'))
    },
    file: ids => view.set({ filing: files(ids).map(({ asset }) => ({ kind: asset.kind, id: asset.id })) }),
    enter() {
      turn = null
      left.delete(canvasId)
      open.add(write)
      stop ??= window.vora.subscribe(event => { if (event.type === 'canvas.board') document.receive(event); else if (event.type === 'canvas.transfer') transfers.receive(event) })
      void document.open().then(() => {
        const before = picked.get(canvasId)
        picked.delete(canvasId)
        if (before?.length && !actions.chosenIds().length) document.select(before)
      })
    },
    /** What is under way ends first: a generation finds its node, and a file its place. */
    async leave() {
      const mine = turn = {}
      picked.set(canvasId, actions.chosenIds())
      view.set(resting)
      cut.stop()
      left.set(canvasId, this)
      document.leave()
      await Promise.all([generator.idle(), uploads.idle()])
      if (turn !== mine) return
      if (left.get(canvasId) === this) left.delete(canvasId)
      const lost = uploads.failed()
      uploads.close()
      try { await document.close() } finally { open.delete(write); stop() }
      if (lost) say('uploadsLost', { count: lost })
    },
  }
}

/** @param {{ canvasId: string, lang: 'zh' | 'en', visible: boolean, balance: () => Promise<number | null>, name?: string, rename: (name: string) => Promise<void>, talk: (() => void) | null, back: () => void, lost: () => void }} props `lost` is told when this computer may no longer read canvases, so the page around says what to do; `balance` reads the account's credits now; `name` is the canvas's in the project list, once read. */
export default function Board({ canvasId, lang, visible, balance, name, rename, talk, back, lost }) {
  const notify = useToast()
  const board = useMemo(() => {
    const kept = left.get(canvasId)
    return kept?.lang === lang ? kept : createBoard({ canvasId, lang, notify, balance })
  }, [canvasId, lang, notify, balance])
  const { document, view, actions, generator, say } = board
  useEffect(() => {
    answerLeaving()
    board.enter()
    return () => void board.leave()
  }, [board])
  // Credits and memberships are bought in a browser: what they change is read again on the way back.
  useEffect(() => {
    if (!visible) return
    const back = () => { generator.forgetPrices(); void generator.credits(); void document.readModels(5000) }
    addEventListener('focus', back)
    return () => removeEventListener('focus', back)
  }, [visible, document, generator])
  const phase = usePart(document, state => state.phase)
  const out = usePart(document, state => state.phase === 'failed' && ['signed-out', 'locked'].includes(state.code))
  useEffect(() => { if (out) lost() }, [out])
  const writing = usePart(view, state => state.writing)
  const closeWriter = useCallback(() => view.set({ writing: null }), [view])
  const question = usePart(view, state => state.question)
  const forgo = () => view.set({ question: null })
  const answer = act => () => { forgo(); act() }
  return <BoardContext.Provider value={board}>
    <header className="content-band board-band">
      <Title {...{ rename }} listed={name} /><Beta of="canvas" note={say('beta')} /><Saving /><Transfers /><BandEnd talk={talk} />
    </header>
    <div className="board-page">
      {phase === 'loading' ? <div className="board-wait canvas-field" role="status" aria-label={say('loading')} />
        : phase === 'ready' ? <ReactFlowProvider><Flow key={canvasId} {...{ visible, canvasId }} /></ReactFlowProvider>
        : <div className="share-stage canvas-blank"><p>{say(phase === 'ended' ? 'gone' : out ? 'signedOut' : 'failed')}</p>
          {phase === 'ended' ? <Button onClick={back}>{say('back')}</Button> : <Button onClick={() => document.reload()}>{say('retry')}</Button>}</div>}
    </div>
    {writing && phase === 'ready' && <Writer key={writing} id={writing} onClose={closeWriter} />}
    <Look /><Compare /><Filing />
    {question && <Dialog open title={say('removeGroup', { name: question.name || say('newGroup'), count: question.count })} description={say('removeGroupHint')} closeLabel={say('cancel')} onOpenChange={next => { if (!next) forgo() }}
      footer={<><Button onClick={forgo}>{say('cancel')}</Button><Button onClick={answer(() => actions.ungroup(question.ids))}>{say('ungroupOnly')}</Button>
        <Button variant="danger" onClick={answer(() => actions.removeNow(question.ids))}>{say('removeAll')}</Button></>} />}
  </BoardContext.Provider>
}

function Title({ listed, rename }) {
  const { document, say } = React.useContext(BoardContext)
  const notify = useToast()
  const stored = usePart(document, state => state.canvas?.name ?? '')
  const [given, setGiven] = useState(null)
  const [editing, setEditing] = useState(false)
  // Renamed in the sidebar, it is renamed here too.
  useEffect(() => { if (listed) setGiven(null) }, [listed])
  const name = given ?? listed ?? stored
  if (!editing) return <h1><Tooltip label={say('renameHint')} side="bottom"><button type="button" className="board-title" onDoubleClick={() => setEditing(true)}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === 'F2') { event.preventDefault(); setEditing(true) } }}>{name}</button></Tooltip></h1>
  async function save(event) {
    const next = event.currentTarget.value.trim()
    setEditing(false)
    if (!next || next === name) return
    setGiven(next)
    try { await rename(next) } catch { setGiven(null); notify(say('renameFailed')) }
  }
  return <Input className="board-title-field" autoFocus defaultValue={name} maxLength={100} aria-label={say('name')} onFocus={event => event.currentTarget.select()} onBlur={save}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape') event.currentTarget.value = name
      if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur()
    }} />
}

/** Said only when something is not written. */
function Saving() {
  const { document, say } = React.useContext(BoardContext)
  const save = usePart(document, state => state.save)
  if (save !== 'retrying' && save !== 'failed') return null
  return <span className="board-unsaved" role="status">{say(save === 'retrying' ? 'retrying' : 'unsaved')}{save === 'failed' && <Button size="sm" onClick={() => void document.flush()}>{say('retry')}</Button>}</span>
}
