/** 新建画布: the last results of a recent project, or a blank canvas, with the composer that hands a new canvas to a partner. */
import React, { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Button, Composer, Tooltip, useToast } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { AddPicker, ModelControls, SuggestingInput } from '../../../packages/partners/ui/composer-tools.js'
import { PortalContainer, TooltipProvider } from '../../../packages/partners/ui/controls.js'
import { Files } from '../conversation/Cards.mjs'
import { VoiceButton } from '../conversation/VoiceButton.jsx'
import { readAttachment, withoutMeta } from '../conversation/session.mjs'
import { useGeneral } from '../general/index.jsx'
import { session } from '../account/index.jsx'
import { CrewPicker } from '../partners/crew.jsx'
import { Picture } from './Picture.jsx'
import { Face } from './Tile.jsx'
import { Rays } from './Rays.jsx'
import { createDelivery, nameFrom, obstacle, withCanvas } from './handover.mjs'
import { arrange, ratioOf, sideways, stageWidth } from './stage.mjs'

const RECENT = 20
const NEW = 'new'
// How often a preview with something still running is read again.
const RUNNING_MS = 10_000
const request = window.vora.request
const deliver = createDelivery(request)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export const emptyDraft = () => ({ text: localStorage.getItem('canvasDraft') ?? '', files: [], images: [], references: [], select: null, taken: null })

function useSize(ref) {
  const [size, setSize] = useState({ width: 860, height: 380 })
  useLayoutEffect(() => {
    const read = () => { const { clientWidth: width, clientHeight: height } = ref.current; if (width && height) setSize(old => old.width === width && old.height === height ? old : { width, height }) }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [])
  return size
}

/** The newest results of one canvas; read again while one of them is still running. */
function usePreview(canvasId, version, visible) {
  const key = canvasId && canvasId + ':' + version
  const [state, setState] = useState({ key: '', preview: null, done: false })
  const width = useRef(stageWidth(devicePixelRatio)).current
  const moved = useRef(false)
  useEffect(() => {
    if (!canvasId || !visible) return
    let live = true, timer
    async function read() {
      try {
        const preview = await request('canvas/canvases/preview', { canvasId, width })
        if (!live) return
        setState({ key, preview, done: true })
        if (Object.values(preview.states).includes('running')) timer = setTimeout(read, RUNNING_MS)
      } catch { if (live) setState(old => old.key === key ? old : { key, preview: null, done: true }) }
    }
    // Clicking through the projects reads only the one it stops at.
    timer = setTimeout(read, moved.current ? 120 : 0)
    moved.current = true
    return () => { live = false; clearTimeout(timer) }
  }, [key, visible])
  return { width, busy: Boolean(canvasId) && state.key !== key, preview: state.key === key ? state.preview : null }
}

const STATES = { running: 'refresh', failed: 'alert', waiting: 'schedule' }

function Result({ t, node, state, box, size, open }) {
  const label = state && t.states[state]
  return <button type="button" className="canvas-result" data-state={state} data-blank={!node.asset || undefined}
    style={{ left: box.x, top: box.y, width: box.width, height: box.height }} aria-label={[t.enter, node.title, label].filter(Boolean).join(' ')} onClick={open}>
    {node.asset ? <Picture asset={node.asset} size={size} /> : !state && <span className="canvas-result-text">{node.text}</span>}
    {state && <span className="canvas-result-state"><Icon name={STATES[state]} size={13} /><span>{label}</span></span>}
    {!node.asset && state && node.title && <small>{node.title}</small>}
  </button>
}

function Stage({ t, lang, project, blank, actions, create, visible }) {
  const box = useRef(null)
  const stage = useSize(box)
  const { preview, width, busy } = usePreview(project && actions.canvasOf(project), project?.updatedAt, visible)
  const nodes = preview?.nodes ?? []
  const boxes = useMemo(() => arrange((preview?.nodes ?? []).map(ratioOf), stage), [preview, stage])
  const open = () => actions.openProject(project)
  const day = project?.updatedAt && new Date(project.updatedAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en')
  return <div ref={box} className="canvas-stage" aria-busy={busy || blank?.wait || undefined}>
    {!blank?.hold && <button type="button" className="canvas-stage-open" aria-label={project ? project.name + ' ' + t.enter : t.addProject} onClick={project ? open : create} />}
    <div className="canvas-stage-world" key={project?.id ?? NEW}>
      {nodes.map((node, index) => <Result key={node.id} {...{ t, node, open }} state={preview.states[node.id]} box={boxes[index]} size={index ? width / 2 : width} />)}
      {project ? !nodes.length && !busy && <div className="canvas-stage-blank"><strong>{project.name}</strong><span>{preview ? t.blank : t.previewFailed}</span></div>
        : !blank.wait && <div className="canvas-stage-blank">
          {blank.does ? <><strong>{blank.say}</strong><Button onClick={blank.act}>{blank.does}</Button></>
            : <><i aria-hidden="true"><Icon name="plus" size={22} /></i><strong>{t.blankStart}</strong><span>{blank.say}</span></>}
        </div>}
    </div>
    {project && <div className="canvas-stage-top">
      <span className="canvas-stage-name"><b>{project.name}</b><i aria-hidden="true">·</i><span>{t.count(project.canvasIds.length)}</span>{day && <><i aria-hidden="true">·</i><span>{day}</span></>}</span>
      <span className="canvas-stage-enter" aria-hidden="true">{t.enter}<Icon name="expand" size={13} /></span>
    </div>}
  </div>
}

function Strip({ t, projects, picked, pick, actions, create, all }) {
  const track = useRef(null)
  useEffect(() => {
    const node = track.current
    const mark = () => { node.dataset.fade = [node.scrollLeft > 1 && 'start', node.scrollLeft + node.clientWidth < node.scrollWidth - 1 && 'end'].filter(Boolean).join(' ') }
    const turn = event => {
      const by = sideways(event, node)
      if (!by) return
      event.preventDefault()
      node.scrollLeft += by
    }
    mark()
    node.addEventListener('scroll', mark, { passive: true })
    // React listens to the wheel passively, which cannot keep the page still.
    node.addEventListener('wheel', turn, { passive: false })
    const watch = new ResizeObserver(mark)
    watch.observe(node)
    return () => { node.removeEventListener('scroll', mark); node.removeEventListener('wheel', turn); watch.disconnect() }
  }, [projects.length])
  const thumb = (id, label, face, open) => <Tooltip key={id} label={label}><button type="button" className="canvas-strip-item" data-new={id === NEW || undefined} aria-label={label} aria-pressed={picked === id}
    onDoubleClick={open} onClick={event => {
      pick(id)
      event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' })
    }}>{face}</button></Tooltip>
  return <div className="canvas-strip">
    <Button size="sm" variant="ghost" className="canvas-strip-all" onClick={all}><Icon name="chevronLeft" size={13} />{t.all}</Button>
    <div ref={track} className="canvas-strip-track" role="group" aria-label={t.recent}>
      {thumb(NEW, t.addProject, <Icon name="plus" size={18} />, create)}
      {projects.map(project => thumb(project.id, project.name, <span className="canvas-cover" data-count={Math.min(3, project.cover.length)}>
        {project.cover.slice(0, 3).map(asset => <Picture key={asset.file} asset={asset} size={256} fallback={<i />} />)}</span>, () => actions.openProject(project)))}
    </div>
  </div>
}

/** Everyone who can take a canvas, who is chosen, and what that one's Vora connector allows. */
function useCrew(visible) {
  const [partners, setPartners] = useState([])
  const [chosen, setChosen] = useState(() => localStorage.getItem('canvasPartner'))
  const [link, setLink] = useState(null)
  const [reads, setReads] = useState(0)
  const partner = partners.find(item => item.id === chosen) ?? partners.find(item => item.kind === 'default') ?? partners[0] ?? null
  const read = useRef(null)
  read.current = () => {
    if (partner) request('partners/connectors', { partnerId: partner.id }).then(({ connectors }) => setLink({ id: partner.id, row: connectors.find(item => item.id === 'vora') }), () => { /* Sending says what is wrong. */ })
  }
  useEffect(() => {
    if (!visible) return
    const list = () => request('partners/list', {}).then(({ partners: rows }) => { setPartners(rows); setReads(count => count + 1) }, () => { /* The sidebar reads the same list and says so. */ })
    void list()
    window.addEventListener('vora:roster-change', list)
    const off = window.vora.subscribe(event => {
      if (event.type === 'connectors.changed') read.current()
      if (event.type === 'host.status' && event.state === 'ready') { void list(); read.current() }
    })
    return () => { window.removeEventListener('vora:roster-change', list); off() }
  }, [visible])
  useEffect(() => { if (visible) read.current() }, [visible, partner?.id])
  return {
    partners, partner, reads, connector: link?.id === partner?.id ? link?.row : undefined,
    choose(id) { localStorage.setItem('canvasPartner', id); setChosen(id) },
    reload: () => read.current(),
  }
}

/**
 * @param {object} props
 * @param {object} props.state Snapshot of the cloud projects.
 * @param {object} props.actions What the mode does with projects (index.jsx).
 * @param {[object, Function]} props.kept What is typed and attached; the page keeps it while another page is open.
 * @param {(id: string) => void} props.openChat Open a partner's conversation.
 */
export function Home({ lang, state, actions, visible, kept, go, openChat, manage, openProviders, settingsOpen, showAssets }) {
  const { t, stop } = actions
  const notify = useToast()
  const { preferences } = useGeneral()
  const [picked, pick] = useState(null)
  // Settings change what a partner can do, so everything is read again when they close.
  const crew = useCrew(visible && !settingsOpen)
  const [modelMissing, setModelMissing] = useState(false)
  const [models, readModels] = useReducer(count => count + 1, 0)
  useEffect(() => { if (modelMissing) readModels() }, [crew.reads])
  const { partner } = crew
  const [draft, setDraft] = kept
  const draftNow = useRef(draft)
  draftNow.current = draft
  const change = patch => {
    draftNow.current = { ...draftNow.current, ...patch }
    if (patch.text !== undefined) localStorage.setItem('canvasDraft', patch.text)
    setDraft(draftNow.current)
  }
  const [sending, setSending] = useState(false)
  const [mention, setMention] = useState(null)
  const [container, setContainer] = useState(null)
  const input = useRef(null), chooser = useRef(null), page = useRef(null), pointer = useRef(0)
  // The canvas made for a message that did not go out; the next try hands over the same one.
  const made = useRef(null)
  const dropping = useRef(false)

  const projects = state.projects.slice(0, RECENT)
  const project = state.phase !== 'ready' || picked === NEW ? null : projects.find(item => item.id === picked) ?? projects[0] ?? null
  const guest = state.phase === 'guest'
  const create = () => guest ? session.requestSignIn() : actions.createProject()
  const held = stop('home')
  const blank = state.phase === 'loading' ? { hold: true, wait: true }
    : guest ? { say: held.say }
    : held ? { hold: true, ...held }
    : { say: t.blankHint }

  const trouble = partner && obstacle(partner, crew.connector)
  const help = trouble && {
    paused: [t.resume, () => request('partners/pause', { partnerId: partner.id, paused: false }).then(() => window.dispatchEvent(new Event('vora:roster-change')))],
    engine: [t.setUp, openProviders],
    'connector-off': [t.turnOn, () => request('partners/connectors/set', { partnerId: partner.id, connectors: ['vora'], enabled: true }).then(crew.reload)],
    disconnected: [t.connect, () => request('connectors/connect', { id: 'vora' }).then(crew.reload)],
    'connect-failed': [t.retry, () => request('connectors/connect', { id: 'vora' }).then(crew.reload)],
  }[trouble]
  const empty = !draft.text.trim() && !draft.files.length && !draft.images.length && !draft.references.length
  const ready = guest || state.phase === 'ready'

  async function send() {
    if (sending || empty || !partner) return
    if (guest) return session.requestSignIn()
    if (trouble || modelMissing) return
    setSending(true)
    const { text, files, images, references } = draft
    const place = project?.id ?? NEW
    try {
      if (made.current?.place !== place) {
        const canvas = await (project ? actions.addCanvas(project, nameFrom(text, t.canvasName(project.canvasIds.length + 1))) : actions.addProject(nameFrom(text, t.canvasName(1))))
        if (!canvas) return
        made.current = { place, canvas, name: (project?.name ?? t.unnamed) + ' / ' + canvas.name }
      }
      const { canvas, name } = made.current
      await deliver({ chatId: partner.id, text: withCanvas(text, { name, url: canvas.url }, lang, references),
        ...(files.length && { files: files.map(withoutMeta) }), ...(images.length && { images: images.map(withoutMeta) }) })
      made.current = null
      change({ text: '', files: [], images: [], references: [], taken: null })
      openChat(partner.id)
    } catch { notify(made.current ? t.notSent : t.error) }
    finally { setSending(false) }
  }

  const reading = useRef(Promise.resolve())
  function attach(list) {
    reading.current = reading.current.then(async () => {
      for (const file of list) {
        const read = await readAttachment(request, file, () => draftNow.current).catch(() => null)
        if (read) change({ [read.field]: [...draftNow.current[read.field], read.item] })
        else notify(t.tooLarge)
      }
    })
  }
  useEffect(() => window.vora.subscribe(event => {
    if (!['desktop.files', 'desktop.error'].includes(event.type) || !dropping.current) return
    dropping.current = false
    if (event.type === 'desktop.files') attach(event.files)
  }), [])
  function insert(reference, target) {
    const { text } = draftNow.current
    const at = target?.start ?? text.length, before = text.slice(0, at), after = text.slice(target?.end ?? at)
    const added = reference ? (!target && before && !/\s$/u.test(before) ? ' ' : '') + reference + (after.startsWith(' ') ? '' : ' ') : ''
    change({ text: before + added + after })
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(at + added.length, at + added.length) })
  }
  useEffect(() => { if (visible && !document.querySelector('[role="dialog"]')) input.current?.focus({ preventScroll: true }) }, [visible])

  // The partner arrives after the page and brings another input, which takes over from the one just removed.
  const here = Boolean(partner)
  useEffect(() => { if (visible && here && document.activeElement === document.body) input.current?.focus({ preventScroll: true }) }, [here])
  // 做同款 leaves the first part to replace selected, in the input that stays.
  useEffect(() => {
    if (!visible || !draft.select || !here) return
    const { start, end } = draft.select
    change({ select: null })
    requestAnimationFrame(() => { input.current?.setSelectionRange(start, end); input.current?.focus() })
  }, [visible, draft.select, here])

  // The dots and the stage's edge light up around the pointer, and the rays lean towards it.
  function follow(event) {
    if (event.pointerType === 'touch') return
    const node = page.current, box = node.getBoundingClientRect(), stage = node.querySelector('.canvas-stage')?.getBoundingClientRect()
    pointer.current = (event.clientX - box.x) / box.width * 2 - 1
    node.style.setProperty('--at-x', event.clientX - box.x + 'px')
    node.style.setProperty('--at-y', event.clientY - box.y + 'px')
    if (stage) { node.style.setProperty('--edge-x', event.clientX - stage.x + 'px'); node.style.setProperty('--edge-y', event.clientY - stage.y + 'px') }
  }
  const still = reduced.matches || document.documentElement.dataset.motion === 'reduced'
  const who = partner?.name ?? 'Agent'
  return <PortalContainer.Provider value={container}><TooltipProvider>
    <header className="content-band"><h1>{t.create}</h1>
      {partner && <div className="canvas-band-end"><CrewPicker id="canvas-crew" lang={lang} side="bottom" agent={false} partners={crew.partners} linked={crew.partners} current={partner} disabled={sending}
        onChoose={crew.choose} onCreate={() => manage({ createPartner: true })} /></div>}
    </header>
    <div ref={page} className="share-stage canvas-home" data-still={still || undefined} onPointerMove={follow}
      onDropCapture={event => { if (event.nativeEvent.isTrusted && event.dataTransfer.files.length && !sending) dropping.current = true }}>
      <div className="canvas-ground" aria-hidden="true"><Rays moving={visible && !still} pointer={pointer} /><i /><i /><i /></div>
      <div className="canvas-home-scroll"><section className="canvas-home-column" aria-label={t.recent}>
        <Stage {...{ t, lang, project, blank, actions, create, visible }} />
        <div className="task-page canvas-dock"><div className="task-dock">
          <div className="canvas-above">
          {trouble && <div className="canvas-trouble" role="status"><span>{trouble === 'engine' && partner.engine.message || t.trouble[trouble](who)}</span>
            <Button size="sm" onClick={() => Promise.resolve(help[1]()).catch(() => notify(t.error))}>{help[0]}</Button></div>}
          <Files files={draft.files} busy={sending} onRemove={item => change({ files: draft.files.filter(file => file !== item) })} />
          {draft.references.length > 0 && <div className="pc-thumbs">{draft.references.map(tile => <span key={tile.key} className="pc-thumb-slot">
            <Tooltip label={tile.name}><span className="canvas-reference"><Face tile={tile} size={256} /></span></Tooltip>
            <Tooltip label={t.remove}><Button size="icon" className="pc-thumb-remove" aria-label={t.remove + ' ' + tile.name} disabled={sending}
              onClick={() => change({ references: draft.references.filter(item => item !== tile) })}><Icon name="close" size={12} /></Button></Tooltip>
          </span>)}</div>}
          {draft.images.length > 0 && <div className="pc-thumbs">{draft.images.map(item => <span key={item.key} className="pc-thumb-slot">
            <img className="pc-thumb" alt={item.name} src={'data:' + item.mediaType + ';base64,' + item.data} />
            <Tooltip label={t.remove}><Button size="icon" className="pc-thumb-remove" aria-label={t.remove + ' ' + item.name} disabled={sending}
              onClick={() => change({ images: draft.images.filter(image => image !== item) })}><Icon name="close" size={12} /></Button></Tooltip>
          </span>)}</div>}
          </div>
          <input hidden type="file" multiple ref={chooser} onChange={event => { attach([...event.target.files]); event.target.value = '' }} />
          <Composer id="canvas-draft" ref={input} lang={lang} chatId={partner?.id} InputComponent={SuggestingInput} value={draft.text} disabled={sending}
            placeholder={project ? t.askIn(who, project.name) : t.askNew(who)} sendLabel={t.send} sendDisabled={empty || !ready || !partner || !guest && (Boolean(trouble) || modelMissing)}
            expandLabel={t.expand} shrinkLabel={t.shrink} onChange={text => change({ text, select: null })} onSend={send} onNotice={notify}
            onMention={target => setMention({ id: Date.now(), target })}
            onKeyDownCapture={event => {
              if (preferences.sendKey === 'modEnter' && event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey &&
                !event.nativeEvent.isComposing && event.currentTarget.getAttribute('aria-expanded') !== 'true') event.stopPropagation()
            }}
            onPaste={event => { if (event.clipboardData.files.length) { event.preventDefault(); attach([...event.clipboardData.files]) } }}
            leading={partner && <AddPicker key={partner.id} call={request} chatId={partner.id} busy={sending} request={mention} onInsert={insert} onRemoveMention={target => insert('', target)}
              onClose={() => input.current?.focus()} onAttach={() => chooser.current.click()} onPickAsset={() => showAssets('side')} />}>
            {partner && <ModelControls key={partner.id + models} call={request} picker={false} chatId={partner.id} permission onNotice={notify}
              onModelReady={able => setModelMissing(!able)} onOpenEngines={openProviders} onSetup={openProviders}
              unavailable={phase => <Button size="sm" variant="ghost" className="task-choice" disabled={phase === 'loading'}
                onClick={phase === 'error' ? readModels : phase === 'choose' ? () => manage({ managePartner: partner.id, page: 'model' }) : openProviders}>
                {{ loading: t.connecting, error: t.retry, choose: t.pickModel }[phase] ?? t.setUpModel}</Button>} />}
            <VoiceButton {...{ lang, notify, input }} />
          </Composer>
        </div></div>
        {projects.length > 0 && state.phase === 'ready' && <Strip {...{ t, projects, pick, actions, create }} picked={project?.id ?? NEW} all={() => go({ kind: 'all' })} />}
      </section></div>
    </div>
    <div ref={setContainer} className="task-page canvas-portal" />
  </TooltipProvider></PortalContainer.Provider>
}
