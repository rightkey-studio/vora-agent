/** Mock of the step list an agent keeps while it works. Product components are imported; `Steps` and `Rows` are what this proposal adds. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Composer, Message, ScrollArea, Segmented, UIProvider, WorkingLamp } from '../../packages/ui/index.jsx'
import { still } from '../../packages/ui/motion.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../packages/partners/ui/avatars.js'
import { IconButton } from '../../packages/partners/ui/controls.js'
import { StateGlyph } from '../../packages/app-workbench/ui/icons.js'
import { DisclosureHead, Doing, Elapsed, ExploreStep, HostNote, MessageActions, PartnerSide, QueuePanel, ToolStep } from '../../apps/client/conversation/Cards.mjs'
import { activity, groupSteps } from '../../apps/client/conversation/work-text.mjs'
import '../../apps/client/shell.css'
import '../../apps/client/conversation/conversation.css'
import '../../apps/client/task.css'
import '../../apps/client/conversation/work.css'
import '../../apps/client/projects/projects.css'
import '../canvas-nav-ui/mock.css'
import './mock.css'
import { KAI, SCENES, rewrite } from './data.mjs'

const STATES = { done: '已完成', doing: '进行中', todo: '未开始', dropped: '已取消' }
const countOf = steps => { const kept = steps.filter(step => step.state !== 'dropped'); return [kept.filter(step => step.state === 'done').length, kept.length] }

/** Every step in full. Rows keep their place when the agent changes the list; the current one stays in view. */
function Rows({ id, steps }) {
  const root = useRef(null), before = useRef(null)
  const now = steps.findIndex(step => step.state === 'doing')
  useLayoutEffect(() => {
    const list = root.current, places = new Map([...list.children].map(row => [row.dataset.step, row.offsetTop]))
    if (before.current && !still()) for (const row of list.children) {
      const old = before.current.get(row.dataset.step), at = places.get(row.dataset.step)
      if (old === undefined) row.animate([{ opacity: 0 }, {}], { duration: 200 })
      else if (old !== at) row.animate([{ translate: `0 ${old - at}px` }, {}], { duration: 240, easing: 'cubic-bezier(.25,1,.5,1)' })
    }
    before.current = places
  }, [steps])
  useLayoutEffect(() => {
    const list = root.current, row = list.children[now]
    if (row && (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight + 56 > list.scrollTop + list.clientHeight)) list.scrollTop = row.offsetTop - list.clientHeight / 3
  }, [now])
  return <ol id={id} ref={root} className="st-rows">{steps.map(step => <li key={step.text} data-step={step.text} data-state={step.state} aria-current={step.state === 'doing' ? 'step' : undefined}>
    <StateGlyph state={step.state} label={STATES[step.state]} /><span>{step.text}</span></li>)}</ol>
}

/** One line while closed: the current step and how many are done. The words are the agent's own. */
function Steps({ steps, halted, initial = false }) {
  const [open, setOpen] = useState(initial)
  const doing = steps.filter(step => step.state === 'doing'), [done, total] = countOf(steps)
  const now = doing[0] ?? steps.find(step => step.state === 'todo')
  return <section className="pc-queue st-panel" aria-label="步骤" data-halted={halted || undefined}>
    <DisclosureHead className="st-head" open={open} controls="st-rows" onToggle={() => setOpen(!open)}>
      {open || !now ? <>{!open && <StateGlyph state="done" />}<span className="pc-queue-title">步骤</span></>
        : <span key={now.text} className="st-now"><StateGlyph state={now.state} /><span className="pc-queue-text">{halted && <i>停在</i>}{now.text}</span>{doing.length > 1 && <small>等 {doing.length} 步</small>}</span>}
      <span className="st-count" aria-label={`完成 ${done} 步，共 ${total} 步`}>{done}/{total}</span>
    </DisclosureHead>
    {open && <Rows id="st-rows" steps={steps} />}
  </section>
}

/** Stays mounted while it sinks away. */
function Leaving({ show, children }) {
  const node = useRef(null), last = useRef(null), [mounted, setMounted] = useState(show)
  if (show) last.current = children
  useLayoutEffect(() => {
    if (show) return setMounted(true)
    if (!node.current) return
    if (still()) return setMounted(false)
    const motion = node.current.animate([{}, { opacity: 0, translate: '0 12px' }], { duration: 180, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' })
    motion.finished.then(() => setMounted(false), () => {})
    return () => motion.cancel()
  }, [show])
  return show || mounted ? <div ref={node} className="st-dock">{show ? children : last.current}</div> : null
}

let serial = 0
const call = ([name, args], done) => { const id = 'c' + ++serial; return { kind: 'tool', key: id, use: { id, seq: serial, content: { name, arguments: args } }, result: done ? { id: id + 'r', seq: serial, content: { text: '' } } : null } }

/** A stretch of work in the product's own rows, plus the row that keeps the list. */
function Work({ tools, live, startedAt, seconds, list }) {
  const [open, setOpen] = useState(false), [listed, setListed] = useState(false)
  const steps = useMemo(() => tools.map((tool, index) => call(tool, !live || index < tools.length - 1)), [tools.length, live])
  const trace = { live, transcript: 'detailed', codeView: false, lang: 'zh' }, [done, total] = list ? countOf(list) : []
  return <div className="pc-work">
    <DisclosureHead className="pc-work-head" open={open} onToggle={() => setOpen(!open)}>
      {!live ? <Doing verb={`工作了 ${seconds} 秒`} /> : open ? <Doing verb="正在工作" /> : <Doing {...activity(steps, false, 'zh')} busy />}
      {live && <Elapsed startedAt={startedAt} lang="zh" />}</DisclosureHead>
    {open && <ol className="pc-work-body">
      {list && <li className="pc-step"><DisclosureHead className="pc-step-head" open={listed} onToggle={() => setListed(!listed)}><Doing verb="已列出" target={`${total} 个步骤`} />
        {!live && done < total && <span className="pc-step-state">完成 {done} 个</span>}</DisclosureHead>{listed && <Rows steps={list} />}</li>}
      {groupSteps(steps).map(step => step.kind === 'explore' ? <ExploreStep key={step.key} steps={step.steps} {...trace} /> : <ToolStep key={step.key} step={step} {...trace} />)}
    </ol>}
  </div>
}

/** What the conversation holds so far, told from the steps. */
function historyOf({ intro, steps, tools = [] }, phase) {
  const rows = intro ? [{ say: intro }] : []
  let work = { tools: [...tools], list: steps.length > 0 }
  for (const step of steps) if (['done', 'doing'].includes(step.state)) {
    work.tools.push(...step.tools)
    if (step.state === 'done' && step.say) { rows.push(work, { say: step.say }); work = { tools: [] } }
  }
  if (work.tools.length) rows.push(work)
  if (phase === 'live' && rows.at(-1)?.tools) rows.at(-1).live = true
  return rows
}

function BackgroundTask({ scene, steps, startedAt, onStop }) {
  const [open, setOpen] = useState(false), [done, total] = countOf(steps)
  const now = steps.find(step => step.state === 'doing') ?? steps.at(-1)
  return <section className="pc-queue pc-tasks" aria-label="后台任务"><div className="pc-queue-head"><span className="pc-queue-title">后台任务</span></div>
    <ol className="pc-queue-list"><li><div className="pc-queue-item">
      <DisclosureHead className="pc-task" open={open} onToggle={() => setOpen(!open)}><span className="pc-queue-text">{scene.ask}</span>
        {!open && <span className="pc-task-now"><Doing verb={now.text} busy /></span>}<span className="st-count">{done}/{total}</span><Elapsed startedAt={startedAt} lang="zh" /></DisclosureHead>
      <IconButton label="停止任务" onClick={onStop}><Icon name="stop" size={14} /></IconButton></div>
      {open && <Rows steps={steps} />}</li></ol></section>
}

function Talk({ scene, place, steps, phase, setPhase, startedAt, turns, send, queue, setQueue }) {
  const [text, setText] = useState(''), page = useRef(null)
  const live = phase === 'live', listed = steps.length > 0, side = scene.partner
  const rows = historyOf({ ...scene, steps }, phase)
  // The newest message stays in sight whatever grows below it, unless the user has scrolled up or opened something above.
  useEffect(() => {
    const node = page.current.querySelector('.vora-scroll-view') ?? page.current
    let pinned = true
    const scrolled = () => { pinned = node.scrollHeight - node.scrollTop - node.clientHeight < 80 }
    const opened = event => { if (event.target.closest('[aria-expanded]')) pinned = false }
    const watch = new ResizeObserver(() => { if (pinned) node.scrollTop = node.scrollHeight })
    node.addEventListener('scroll', scrolled); node.addEventListener('click', opened, true)
    watch.observe(node); watch.observe(node.querySelector('.task-column'))
    return () => { watch.disconnect(); node.removeEventListener('scroll', scrolled); node.removeEventListener('click', opened, true) }
  }, [])
  let faced = false
  const face = () => { const first = side && !faced; faced = true; return first ? <PartnerAvatar partner={KAI} /> : null }
  const panel = <Steps steps={steps} halted={['stopped', 'failed'].includes(phase)} initial={place === 'inline'} />
  const note = (kind, content) => ({ kind, key: kind, seqs: [1], message: { id: kind, seq: 1, content } })
  return <section className="task-page" data-task={side ? undefined : 'mock'}>
    <div className="task-stage"><ScrollArea ref={page} className="task-scroll" aria-label="消息" role="log"><div className="task-column">
      <div className="pc-row" data-role="user"><Message role="user"><div className="pc-user-text">{scene.ask}</div></Message><MessageActions at={startedAt} onQuote={() => {}} onCopy={() => {}} /></div>
      {(side && live ? rows.slice(0, 1) : rows).map((row, index) => <React.Fragment key={index}>
        <PartnerSide avatar={face()} className="pc-row" data-role={row.say ? 'assistant' : undefined}>{row.say ? <Message role="assistant"><p>{row.say}</p></Message>
          : <Work {...{ tools: row.tools, live: row.live, startedAt, seconds: 24 + index * 13, list: row.list && steps }} />}</PartnerSide>
        {index === 0 && place === 'inline' && listed && !side && <PartnerSide><div className="st-inline">{panel}</div></PartnerSide>}
      </React.Fragment>)}
      {phase === 'stopped' && <HostNote item={note('notice', { kind: 'interrupted' })} />}
      {phase === 'failed' && <PartnerSide><HostNote item={note('error', { kind: 'turn-failed', message: '网络断开' })} onRetry={() => setPhase('live')} onCopy={() => {}} /></PartnerSide>}
      {phase === 'done' && <PartnerSide avatar={face()} className="pc-row" data-role="assistant"><Message role="assistant"><p>{scene.answer}</p></Message><MessageActions at={startedAt} onQuote={() => {}} onCopy={() => {}} /></PartnerSide>}
      {turns.map((words, index) => <div key={index} className="pc-row" data-role="user"><Message role="user"><div className="pc-user-text">{words}</div></Message></div>)}
      {turns.length > 0 && phase === 'done' && <PartnerSide><div className="pc-pending"><Doing verb="正在回复" busy /></div></PartnerSide>}
    </div></ScrollArea>
    <div className="task-column task-dock">
      {side ? <Leaving show={live}><BackgroundTask {...{ scene, steps, startedAt }} onStop={() => setPhase('stopped')} /></Leaving>
        : <Leaving show={listed && place === 'dock' && phase !== 'done'}>{panel}</Leaving>}
      <QueuePanel chat={{ queue: { paused: phase === 'stopped', steerable: true, inputs: queue.map(words => ({ id: words, content: { text: words } })) } }} live={live} edit={null} chatId="mock"
        store={{ removeQueued: (_, id) => setQueue(queue.filter(words => words !== id)), steerQueued: (_, id) => setQueue(queue.filter(words => words !== id)), startEdit() {}, resumeQueue: () => setPhase('live') }} />
      <Composer value={text} onChange={setText} placeholder={side && live ? '继续聊天，不影响后台任务' : '给 Agent 发消息'} sendDisabled={!text.trim() && (!live || side)}
        sendId={live && !side && !text.trim() ? 'stop' : 'send'} sendLabel={live && !side && !text.trim() ? '停止' : '发送'}
        onSend={() => { if (!text.trim()) return setPhase('stopped'); if (live && !side) setQueue([...queue, text.trim()]); else send(text.trim()); setText('') }}
        leading={<Button size="icon" variant="ghost" aria-label="添加"><Icon name="plus" size={16} /></Button>}>
        <span className="st-gap" /><Button size="icon" variant="ghost" aria-label="语音输入"><Icon name="mic" size={16} /></Button></Composer>
    </div></div>
  </section>
}

function Rail({ title, live }) {
  return <aside className="side-rail"><ScrollArea className="rail-scroll"><div id="task-create"><Button className="task-new" variant="ghost"><Icon name="addCircle" size={16} />新对话</Button></div>
    <section className="side-group"><Button className="side-group-toggle" variant="ghost">项目<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      <div className="project-item"><div className="project-head"><Button variant="ghost" className="nav-row"><Icon name="folder" size={16} /><span>示例项目</span></Button></div>
        <div className="project-chats"><div className="chat-item"><Button variant="ghost" className="nav-row" aria-current="page"><span>{title}</span>{live && <WorkingLamp label="正在工作" />}</Button></div>
          <div className="chat-item"><Button variant="ghost" className="nav-row"><span>整理更新日志</span></Button></div></div></div></section></ScrollArea></aside>
}

const first = new URLSearchParams(location.search)
function Mock() {
  const [name, setName] = useState(first.get('scene') ?? 'going'), [theme, setTheme] = useState(first.get('theme') ?? 'dark')
  const [place, setPlace] = useState(first.get('place') ?? 'dock'), [size, setSize] = useState(first.get('size') ?? 'wide')
  const scene = SCENES[name]
  const [steps, setSteps] = useState(scene.steps), [phase, setPhase] = useState(scene.phase ?? 'live'), [turns, setTurns] = useState([]), [queue, setQueue] = useState(scene.queue ?? [])
  const [startedAt, setStartedAt] = useState(() => Date.now() - 18_000)
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const review = next => { const to = SCENES[next]; setName(next); setSteps(to.steps); setPhase(to.phase ?? 'live'); setTurns([]); setQueue(to.queue ?? []); setStartedAt(Date.now() - 18_000) }
  // One press is one update from the agent: the first running step is ticked and the next one starts. After the last tick it answers.
  const advance = () => {
    const at = steps.findIndex(step => step.state === 'doing')
    if (at === -1) return setPhase('done')
    const next = steps.findIndex(step => step.state === 'todo')
    setStartedAt(Date.now())
    setSteps(steps.map((step, index) => index === at ? { ...step, state: 'done' } : index === next ? { ...step, state: 'doing' } : step))
  }
  const live = phase === 'live'
  return <div className="mock-page"><div className="mock-review">
    <Segmented label="情况" value={name} onValueChange={review} options={Object.entries(SCENES).map(([value, { name }]) => ({ value, label: name }))} />
    <Segmented label="位置" value={place} onValueChange={setPlace} options={[{ value: 'dock', label: '输入框上方' }, { value: 'inline', label: '对话里' }]} />
    <Segmented label="宽度" value={size} onValueChange={setSize} options={[{ value: 'wide', label: '宽' }, { value: 'narrow', label: '窄' }]} />
    <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
    <span className="mock-acts"><Button size="sm" disabled={!live} onClick={advance}>演示：走一步</Button>
      <Button size="sm" disabled={!live || !steps.some(step => step.text === '更新说明文档' && step.state === 'todo') || name === 'many'} onClick={() => setSteps(rewrite(steps))}>演示：改清单</Button>
      <Button size="sm" onClick={() => review(name)}>重来</Button></span>
  </div>
    <div className="mock-window" data-size={size}><div className="mock-lights" aria-hidden="true"><i /><i /><i /></div>
      <div className={'app-shell' + (size === 'narrow' ? ' is-collapsed' : '')}><Rail title={scene.partner ? '登录页改造' : scene.ask} live={live} />
        <div className="mock-area"><main className="mock-main"><div className="content-band mock-band"><h1>{scene.partner ? '陈野' : scene.ask}</h1>{live && <WorkingLamp label="正在工作" />}</div>
          <Talk key={name + place} {...{ scene, place, steps, phase, setPhase, startedAt, turns, queue, setQueue }}
            send={words => { setTurns([...turns, words]); if (phase !== 'done' && !scene.partner) { setPhase('live'); setTurns([]) } }} /></main></div></div></div>
  </div>
}
createRoot(document.getElementById('root')).render(<UIProvider><Mock /></UIProvider>)
