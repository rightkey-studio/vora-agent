/** The shell owns navigation and the companion conversation. The generation page owns only its draft and results. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Segmented, useToast } from '../../../packages/ui/index.jsx'
import { call } from './api.mjs'
import { Intro, Pill, connected, opening, ready, reason } from './Computer.jsx'
import { ConfirmInstall } from './Install.jsx'
import { Place } from './Place.jsx'
import { Prepare } from './Prepare.jsx'
import { installing, useEnvironment } from './environment.mjs'
import { Create, records } from './Create.jsx'
import { useAssets, useComputer } from './data.jsx'
import { current, emptyDraft, issueOf, keep, restore, savedOf, select, shelvesOf, submission, switchTo, withLora } from './flows.mjs'
import { Library } from './Library.jsx'
import { bare } from './loras.mjs'
import { Import } from './Import.jsx'
import { Guide } from './Guide.jsx'
import { Notice } from './Notice.jsx'
import { clock, Small } from './parts.jsx'
import { Look } from './Viewer.jsx'
import { Works, allOf, criteria } from './Works.jsx'
import '../canvas/featured.css'
import '../canvas/board/generate/generate.css'
import './page.css'
import './environment.css'
import './lora.css'

const views = [{ value: 'make', label: '生成' }, { value: 'works', label: '作品' }, { value: 'loras', label: 'LoRA' }]
const requestId = () => 'ui_' + crypto.randomUUID()

/** @param {object} props The shell offers `talk` only while the partner panel is closed. */
export function WinAigc({ visible = true, talk, guide, canvas }) {
  const notify = useToast()
  const { pc, history, refresh, recheck, revision, changeAsset, changeLoras, rescan } = useComputer({ visible, notify })
  const [view, setView] = useState('make'), [draft, setDraft] = useState(emptyDraft), [focus, setFocus] = useState(0)
  const [query, setQuery] = useState(''), [filter, setFilter] = useState(allOf), [gone, setGone] = useState(false)
  const [viewer, setViewer] = useState(null), [hint, setHint] = useState(null)
  const [initial, expand] = useState(null), [confirm, ask] = useState(null), [held, hold] = useState(null)
  const setup = useEnvironment(visible && pc.settings?.supported), { env } = setup
  const [sending, setSending] = useState(false), submitting = useRef(false), timer = useRef(null)
  const [bringing, setBringing] = useState(null)
  const flows = pc.options?.workflows ?? [], loras = pc.options?.loras ?? [], flow = current(flows, draft)
  const shelves = useMemo(() => shelvesOf(pc.options?.workflows ?? []), [pc.options?.workflows])
  const loraInfo = useMemo(() => new Map(pc.options?.lora_info?.map(item => [item.name, item])), [pc.options])
  const enabled = visible && history.loaded
  const filters = useMemo(() => criteria(filter, gone), [filter, gone])
  const page = useAssets({ enabled: enabled && view === 'works', criteria: filters, revision, notify })
  const { items: pictures } = useAssets({ enabled: enabled && view === 'make' && Boolean(bringing || flow?.inputs.length),
    criteria: { kind: 'image', origin: 'generated' }, revision, notify, limit: 24 })
  useEffect(() => {
    const delay = setTimeout(() => setFilter(old => old.q === query.trim() ? old : { ...old, q: query.trim() }), 250)
    return () => clearTimeout(delay)
  }, [query])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (!visible) { setViewer(null); ask(null); setBringing(null) } }, [visible])
  const stamp = env && JSON.stringify([env.comfy, ...Object.values(env.items).map(item => [item.installed, item.installedVersion, item.path])])
  const last = useRef(null)
  useEffect(() => {
    if (visible && stamp && last.current && last.current !== stamp) recheck()
    last.current = stamp
  }, [stamp, visible])
  useEffect(() => { if (installing(env)) ask(null) }, [env?.status])
  useEffect(() => {
    if (held != null || !history.loaded || !pc.doctor || !flow || !env) return
    hold(!ready(pc.doctor) && !history.batches.length && !opening(env))
    if (!pc.doctor.capabilities.image.available && pc.doctor.capabilities.video.available && !opening(env)) {
      const video = current(flows, draft, 'video')
      if (video) setDraft(old => select(old, video))
    }
  }, [held, history.loaded, pc.doctor, flow, env])

  function tell(words, run) {
    clearTimeout(timer.current)
    setHint({ words, run })
    timer.current = setTimeout(() => setHint(null), 6000)
  }
  async function run(action) {
    try { await action(); return true }
    catch (error) { notify(error.message); return false }
  }
  function put(next) {
    setDraft(next)
    setView('make')
    setViewer(null)
    setHint(null)
    setFocus(count => count + 1)
  }
  function again(item) {
    const result = restore(draft, item, flows, loras)
    put(result.draft)
    tell(result.note || '已换成 ' + clock(item.created_at) + ' 那次的设置', () => setDraft(draft))
  }
  async function send(flow, data) {
    if (submitting.current) return false
    submitting.current = true
    setSending(true)
    try {
      const ok = await run(() => call('jobs/submit', { request_id: requestId(), ...submission(flow, data) }))
      if (ok) {
        setViewer(null)
        setHint(null)
        setView('make')
      }
      refresh()
      return ok
    } finally { submitting.current = false; setSending(false) }
  }
  async function change(item, deleted) {
    await run(async () => {
      const { asset } = await call(deleted ? 'assets/delete' : 'assets/restore', { id: item.id })
      changeAsset(asset)
      setViewer(null)
      if (deleted) tell('已移到回收站', () => change(item, false))
    })
  }
  const release = () => run(async () => {
    const result = await call('engines/release', { id: pc.status.engine_mode === 'mock' ? 'mock' : 'comfyui' })
    if (result.ok === false) throw new Error(result.message)
    notify(result.message || '显存已释放')
    refresh()
  })
  const place = id => { expand(id); setView('env') }
  const act = {
    shelves, send, again, notify, release, loraInfo, revision, setup, canvas, guide: talk && guide, place,
    recheck() { void setup.change('refresh'); recheck() },
    confirm: update => ask({ update }),
    make() {
      const kind = pc.doctor.capabilities.image.available ? 'image' : 'video'
      const target = flows.find(item => item.kind === kind && !issueOf(item) && !reason(pc, item, env))
      hold(false)
      put(target ? select(draft, target) : draft)
    },
    remedy(flow) {
      if (flow.engine === 'comfyui' && env?.items.comfy.owned && !connected(pc)) return { label: '打开', run: () => setup.change('launch') }
      return { label: '管理环境', run: () => place(flow.engine === 'comfyui' ? 'comfy' : 'tela') }
    },
    bring: flow => setBringing({ flow }),
    loraName: name => loraInfo.get(name)?.alias || bare(name),
    tune: (names, patch) => run(() => changeLoras(names, patch)),
    sample: (name, file) => run(() => changeLoras([name], null, file)),
    rescan: () => run(rescan),
    revealLora: name => run(() => call('loras/reveal', { name })),
    manage: () => setView('loras'),
    worksOf(name) {
      setFilter({ ...allOf, lora: name })
      setQuery('')
      setGone(false)
      setView('works')
    },
    withLora(row) {
      const next = withLora(draft, flows, row)
      if (next) put(next)
      else notify('没有适用的工作流，请检查模型和工作流')
    },
    folder: (engine, category) => run(async () => {
      try { await call('models/folder', { engine, category }) }
      catch (error) {
        if (['asset_file_missing', 'invalid_params'].includes(error.code)) place(engine === 'comfyui' ? 'comfy' : 'tela')
        throw error
      }
    }),
    pause: paused => run(async () => { await call(paused ? 'queue/pause' : 'queue/resume'); refresh() }),
    stop: async jobs => {
      for (const job of jobs.toReversed()) await run(() => call('jobs/cancel', { id: job.id }))
      refresh()
    },
    retry: async (jobs, free) => {
      if (free && !await release()) return
      for (const job of jobs) await run(() => call('jobs/retry', { id: job.id, request_id: requestId() }))
      refresh()
    },
    repeat: item => {
      const next = restore(draft, item, flows, loras)
      if (next.note) return again(item)
      const target = current(flows, next.draft)
      const { inputs, params } = savedOf(next.draft, target)
      for (const spec of target.params) {
        if (spec.type === 'seed') params[spec.key] = ''
        if (item.job_id && spec.type === 'count') params[spec.key] = spec.min
      }
      void send(target, { prompt: item.prompt, params, inputs })
    },
    use(item, target) {
      const { inputs } = savedOf(draft, target)
      const slot = target.inputs.find(input => !inputs[input.key]) ?? target.inputs[0]
      put(keep(select(draft, target), target, { inputs: { ...inputs, [slot.key]: item } }))
    },
    copy: words => run(async () => { await navigator.clipboard.writeText(words); notify('已复制') }),
    reveal: item => run(() => item ? call('assets/reveal', { id: item.id }) : call('assets/folder')),
    remove: item => change(item, true), restore: item => change(item, false),
    look: id => {
      const items = view === 'make' ? records(history.batches) : page.items
      if (items.some(item => item.id === id)) setViewer({ items, id })
      else void run(async () => {
        const { asset } = await call('assets/get', { id, include_deleted: true })
        setViewer({ items: [asset], id })
      })
    },
  }
  const workflows = [...new Map([...history.batches.map(row => row.jobs[0].workflow), ...flows].map(row => [row.id, row])).values()]
  const undo = hint && <div className={'wn-pill' + (view === 'works' ? ' wn-gone' : '')} role="status"><span>{hint.words}</span>
    <Button size="sm" variant="ghost" onClick={() => { hint.run(); setHint(null) }}>撤销</Button></div>
  const prepared = history.loaded && flow && !held && (ready(pc.doctor) || history.batches.length || opening(env) || held === false)
  return <>
    <header className="content-band wn-band" data-window-drag="" data-vora-band="">
      <h1>本地 AI 创作</h1>
      {!pc.unsupported && <><Segmented className="wn-views" label="看什么" value={view} onValueChange={setView} options={views} />
        <span className="wn-end">{visible && <Notice />}<Pill {...{ pc, act }} />{talk && <Small icon="message" label="对话" onClick={talk} />}</span></>}
    </header>
    <div className="share-stage wn-stage">
      {pc.unsupported ? <Intro canvas={canvas} />
        : view === 'works' && history.loaded ? <><Works {...{ page, act, filter, setFilter, query, setQuery, gone, setGone, workflows }} loras={loras.filter(name => loraInfo.get(name)?.uses)} create={() => setView('make')} />{undo}</>
          : view === 'loras' && history.loaded && pc.options ? <Library rows={pc.options.lora_info} act={act} visible={visible} />
          : view === 'env' && env && pc.doctor ? <Place {...{ pc, act, initial }} />
          : prepared && view === 'make' ? <Create {...{ act, history, flow, flows, draft, setDraft, focus, pictures, loras, sending }} paused={pc.status?.paused} blocked={reason(pc, flow, env)} hint={undo} />
            : <div className="wn-start"><Prepare {...{ pc, act, canvas }} /></div>}
    </div>
    {visible && prepared && view === 'make' && ready(pc.doctor) && !issueOf(flow) && !pc.error && <Guide />}
    {visible && confirm && env && !installing(env) && <ConfirmInstall setup={setup} update={confirm.update} close={() => ask(null)} />}
    {visible && bringing && <Import given={bringing.flow} pictures={pictures} act={act} close={() => setBringing(null)}
      done={next => { setBringing(null); put(switchTo(draft, flow, next)); recheck() }}
      drop={id => {
        setBringing(null)
        recheck()
        tell('已删除「' + bringing.flow.name + '」', () => run(async () => { await call('workflows/undo', { id }); recheck() }))
      }} />}
    {visible && viewer && <Look items={viewer.items} at={viewer.id} go={id => setViewer({ ...viewer, id })} close={() => setViewer(null)} act={act} />}
  </>
}
