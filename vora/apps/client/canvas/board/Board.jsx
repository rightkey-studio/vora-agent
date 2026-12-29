/** One canvas, opened in the main area. */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import { Button, Dialog, Input, Tooltip, useToast } from '../../../../packages/ui/index.jsx'
import { still } from '../../../../packages/ui/motion.mjs'
import { createActions } from './actions.mjs'
import { BoardContext, usePart } from './context.jsx'
import { createDocument } from './document.mjs'
import { Flow } from './Flow.jsx'
import { createGenerator } from './generator.mjs'
import { generationNodeName, isToolType } from './model/nodes.mjs'
import { isVideoGen } from './model/video.mjs'
import { createPreferences, createStore } from './store.mjs'
import { speaker, text } from './text.mjs'
import Writer from './Writer.jsx'
import './board.css'

const preferences = createPreferences()
const request = (operation, payload) => window.vora.request(operation, payload)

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

/** @param {{ canvasId: string, lang: 'zh' | 'en', visible: boolean, balance: () => Promise<number | null>, rename: (name: string) => Promise<void>, back: () => void }} props `balance` reads the account's credits now. */
export default function Board({ canvasId, lang, visible, balance, rename, back }) {
  const notify = useToast()
  const [question, setQuestion] = useState(null)
  const board = useMemo(() => {
    const words = speaker(lang)
    const say = (kind, values) => notify(words(kind, values))
    const view = createStore({ tool: 'select', hidden: false, target: null, flashes: {}, guides: [], renaming: null, writing: null, menu: null, press: null, records: null, ready: null })
    const nameOf = namer(words)
    // A run that failed has given its credits back.
    const document = createDocument({ canvasId, untitled: words('textNode'), request, notify: say, view: () => view.get().ready?.viewport() ?? null, still, ended: () => void generator.credits() })
    const generator = createGenerator({ document, request, balance, label: n => words('pictureNumber', { n }) })
    /** Opens where credits or a membership are bought. */
    const account = place => void request('desktop/canvas/account', { place }).catch(() => say('accountFailed'))
    const actions = createActions({ document, view, preferences, nameOf, say, ask: setQuestion, center: () => view.get().ready.center(), reveal: ids => view.get().ready?.reveal(ids) })
    return { document, actions, generator, account, lang, view, preferences, nameOf, say: words, openMenu: (at, link) => view.get().ready.openMenu(at, link),
      minutes(ms) { const seconds = Math.floor(ms / 1000); return text[lang].minutes(Math.floor(seconds / 60), seconds % 60) },
      copyWords: words => navigator.clipboard.writeText(words).then(() => say('copied'), () => say('copyFailed')),
      copyNodes: () => navigator.clipboard.writeText(actions.copy()).catch(() => say('copyFailed')) }
  }, [canvasId, lang, notify, balance])
  const { document, view, actions, generator, say } = board
  useEffect(() => {
    answerLeaving()
    const leaving = { async flush() { await generator.idle(); await document.flush() } }
    open.add(leaving)
    const stop = window.vora.subscribe(event => { if (event.type === 'canvas.board') document.receive(event) })
    void document.open()
    return () => {
      const done = () => { open.delete(leaving); stop() }
      generator.idle().then(() => document.close()).then(done, done)
    }
  }, [document, generator])
  // Credits and memberships are bought in a browser: what they change is read again on the way back.
  useEffect(() => {
    if (!visible) return
    const back = () => { generator.forgetPrices(); void generator.credits(); void document.readModels(5000) }
    addEventListener('focus', back)
    return () => removeEventListener('focus', back)
  }, [visible, document, generator])
  const phase = usePart(document, state => state.phase)
  const writing = usePart(view, state => state.writing)
  const closeWriter = useCallback(() => view.set({ writing: null }), [view])
  const answer = act => () => { setQuestion(null); act() }
  return <BoardContext.Provider value={board}>
    <header className="content-band board-band">
      <Title {...{ rename }} /><Saving />
    </header>
    <div className="board-page">
      {phase === 'loading' ? <div className="board-wait canvas-field" role="status" aria-label={say('loading')} />
        : phase === 'ready' ? <ReactFlowProvider><Flow key={canvasId} {...{ visible, canvasId }} /></ReactFlowProvider>
        : <div className="share-stage canvas-blank"><p>{say(phase === 'ended' ? 'gone' : 'failed')}</p>
          {phase === 'ended' ? <Button onClick={back}>{say('back')}</Button> : <Button onClick={() => document.reload()}>{say('retry')}</Button>}</div>}
    </div>
    {writing && phase === 'ready' && <Writer key={writing} id={writing} onClose={closeWriter} />}
    {question && <Dialog open title={say('removeGroup', { name: question.name || say('newGroup'), count: question.count })} description={say('removeGroupHint')} closeLabel={say('cancel')} onOpenChange={next => { if (!next) setQuestion(null) }}
      footer={<><Button onClick={() => setQuestion(null)}>{say('cancel')}</Button><Button onClick={answer(() => actions.ungroup(question.ids))}>{say('ungroupOnly')}</Button>
        <Button variant="danger" onClick={answer(() => actions.removeNow(question.ids))}>{say('removeAll')}</Button></>} />}
  </BoardContext.Provider>
}

function Title({ rename }) {
  const { document, say } = React.useContext(BoardContext)
  const notify = useToast()
  const stored = usePart(document, state => state.canvas?.name ?? '')
  const [given, setGiven] = useState(null)
  const [editing, setEditing] = useState(false)
  const name = given ?? stored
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
