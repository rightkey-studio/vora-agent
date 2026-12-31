/** Generation history, oldest first. The composer stays in sight while preceding pages load. */
import { useLayoutEffect, useRef, useState } from 'react'
import { Button, ScrollArea } from '../../../packages/ui/index.jsx'
import { Icon } from '../../../packages/icons/index.jsx'
import { RatioIcon } from '../canvas/board/generate/Params.jsx'
import { Notice } from '../canvas/board/generate/Notice.jsx'
import { MediaPicture } from '../canvas/Picture.jsx'
import { Composer } from './Composer.jsx'
import { issueOf } from './flows.mjs'
import { Next, Shot, Small, clock, dayOf, factsOf, givenOf, lasted, ratioOf, useWaited } from './parts.jsx'
import { examples } from './examples/index.mjs'

export const pending = job => ['queued', 'running'].includes(job.status)
const memory = job => /out.of.memory|oom|显存不足|显存用完/i.test(job.error_code + ' ' + job.error_detail)
const output = job => ({ ...job, ...job.asset, id: job.asset_id, job_id: job.id })
export const records = batches => batches.flatMap(batch => batch.jobs.filter(job => job.asset_id && !job.asset?.deleted_at).map(output))

function Cell({ job, act }) {
  const [near, setNear] = useState(false), item = output(job)
  if (job.status === 'succeeded') return <div className="wn-cell" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)}>
    <button type="button" className="wn-open" data-work={item.id} aria-label={item.kind === 'video' ? '查看视频' : '查看图片'} onClick={() => act.look(item.id)}><Shot item={item} original playing={near} /></button>
    <span className="canvas-case-tools">{item.kind === 'image' && <Next {...{ item, act }} size={14} />}<Small icon="folderOpen" size={14} variant="secondary" label="打开文件位置" onClick={() => act.reveal(item)} /></span></div>
  if (job.status === 'failed') return <div className="wn-cell wn-bad"><Icon name="alert" size={18} /><b>{memory(job) ? '显存用完了' : job.error_code === 'job_interrupted' ? '生成中断' : '生成失败'}</b><small>{memory(job) ? '关掉其他占显卡的程序再试' : job.error_detail}</small></div>
  if (job.status === 'canceled') return <div className="wn-cell wn-off"><small>已停止</small></div>
  return <div className="wn-cell canvas-field" />
}

function Doing({ jobs, paused }) {
  const index = jobs.findIndex(job => job.status === 'running'), job = jobs[index]
  const waited = useWaited(job?.started_at ?? jobs[0].created_at)
  if (!job) return <span role="status">{paused ? '队列已暂停' : jobs.find(pending)?.queue_reason || '排队中'}</span>
  const part = job.progress
  return <><i className="wn-bar" data-wait={part == null || undefined} style={{ '--part': part / 100 }} />
    <span role="status">{jobs.length > 1 && '第 ' + (index + 1) + ' 张，'}正在生成{part != null && ' ' + part + '%'}</span><small>已用 {lasted(waited)}</small></>
}

function Batch({ jobs, last, act, paused }) {
  const [changing, setChanging] = useState(false)
  async function change(run) {
    if (changing) return
    setChanging(true)
    try { await run() } finally { setChanging(false) }
  }
  const [open, setOpen] = useState(false), [long, setLong] = useState(false), words = useRef(null)
  const item = jobs[0], { prompt, created_at: at } = item, { title, ratio, rest } = factsOf(item, act.loraName)
  const busy = jobs.some(pending), stopped = jobs.filter(job => ['failed', 'canceled'].includes(job.status))
  const shown = jobs.filter(job => !job.asset?.deleted_at)
  const size = item.workflow.params.find(spec => spec.type === 'ratio')?.options.find(([name]) => name === ratio)
  const shape = shown.find(job => job.asset)?.asset ?? (size && { width: size[1], height: size[2] })
  const took = jobs.reduce((sum, job) => sum + (job.finished_at && job.started_at ? job.finished_at - job.started_at : 0), 0)
  useLayoutEffect(() => {
    const node = words.current
    if (!node || open) return
    const resize = new ResizeObserver(() => setLong(node.scrollHeight > node.clientHeight + 1))
    resize.observe(node)
    return () => resize.disconnect()
  }, [open])
  return <article className="wn-batch" data-last={last || undefined} data-busy={busy || undefined}>
    <div className="wn-asked"><div>{givenOf(item).map(({ key, label, item }) => <button key={key} type="button" className="wn-frame" aria-label={'查看' + label} onClick={() => act.look(item.id)}><Shot item={item} size={256} /></button>)}
      {prompt && <p ref={words} data-open={open || undefined}>{prompt}</p>}{(long || open) && <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? '收起' : '展开'}</Button>}</div>
      <small>{item.source?.by === 'vora' && <span className="wn-by">Vora 提交</span>}<span>{title}</span>{ratio && <span><RatioIcon value={ratio} size={12} />{ratio}</span>}{rest.map((word, index) => <span key={index}>{word}</span>)}<time>{clock(at)}</time></small></div>
    <div className="wn-made" data-count={shown.length} style={{ '--ratio': ratioOf(shape) }}>{shown.map(job => <Cell key={job.id} {...{ job, act }} />)}</div>
    <footer>{busy ? <><Doing {...{ jobs, paused }} /><Button size="sm" variant="ghost" busy={changing} onClick={() => change(() => act.stop(jobs.filter(pending)))}>停止</Button></>
      : <>{took > 0 && !stopped.length && <small>用时 {lasted(Math.round(took))}</small>}
        {stopped.length > 0 && <Button size="sm" busy={changing} onClick={() => change(() => act.retry(stopped, stopped.some(memory)))}>{stopped.some(memory) ? '释放显存并重试' : '重新生成'}</Button>}
        <span className="wn-acts"><Small icon="edit" label="再次编辑" onClick={() => act.again(item)} /><Small icon="refresh" label="再来一次" onClick={() => act.repeat(item)} />{prompt && <Small icon="copy" label="复制提示词" onClick={() => act.copy(prompt)} />}</span></>}</footer>
  </article>
}

export function Create({ history, paused, hint, ...props }) {
  const { act, flow, blocked } = props
  const { batches, cursor, older, loading } = history
  const shown = batches.filter(batch => batch.jobs.some(job => !job.asset?.deleted_at))
  const view = useRef(null), near = useRef(true), [away, setAway] = useState(false)
  const bottom = smooth => { const box = view.current; box?.scrollTo({ top: box.scrollHeight, behavior: smooth ? 'smooth' : 'instant' }) }
  const empty = !shown.length && !cursor
  useLayoutEffect(() => { near.current = true; bottom(false) }, [empty])
  useLayoutEffect(() => {
    const box = view.current
    if (!box) return
    const scroll = () => { near.current = box.scrollHeight - box.scrollTop - box.clientHeight < 120; setAway(!near.current) }
    const grow = new ResizeObserver(() => { if (near.current) bottom(false) })
    grow.observe(box); grow.observe(box.firstElementChild); box.addEventListener('scroll', scroll)
    return () => { grow.disconnect(); box.removeEventListener('scroll', scroll) }
  }, [empty])
  useLayoutEffect(() => { if (near.current) bottom(false) }, [shown.at(-1)?.batch_id])
  const reason = issueOf(flow) || blocked
  const composer = <div className="wn-dock">
    {hint || (away && !empty && <Button className="wn-pill" onClick={() => bottom(true)}><Icon name="chevronDown" size={14} />回到最新</Button>)}
    {reason && <Notice quiet words={reason} action={blocked && !issueOf(flow) ? act.remedy(flow) : undefined} />}
    <Composer {...props} timings={history.timings} />
  </div>
  if (empty) return <div className="wn-start"><h2>想做什么画面？</h2>{composer}
    {Object.hasOwn(examples, flow.id) && !reason && <section><h3>试试这些</h3><div className="wn-examples">{examples[flow.id].map(([src, ratio, prompt]) =>
      <button key={src} type="button" onClick={() => act.send(flow, { prompt, params: { ratio }, inputs: {} })}>
        <span><MediaPicture src={src} /></span><small>{prompt}</small></button>)}</div></section>}
  </div>
  return <div className="wn-create"><ScrollArea ref={view} className="wn-stream"><div className="wn-list">
    {cursor && <Button className="wn-older" busy={loading} onClick={older}>加载更早的记录</Button>}
    {shown.map(({ batch_id, jobs }, index) => <div key={batch_id}>
      {dayOf(jobs[0].created_at) !== dayOf(shown[index - 1]?.jobs[0].created_at ?? 0) && <p className="wn-day">{dayOf(jobs[0].created_at)}</p>}
      <Batch {...{ jobs, act, paused }} last={index === shown.length - 1} />
    </div>)}
  </div></ScrollArea>{composer}</div>
}
