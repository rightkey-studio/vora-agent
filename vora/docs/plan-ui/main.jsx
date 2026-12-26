/** Mock of plan mode. Product components are imported, the workspace among them; `PlanCard`, `StepList` and `PlanChip` are what this proposal adds. */
import { files } from './host.js'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Composer, Message, ScrollArea, Segmented, Tooltip, UIProvider, WorkingLamp } from '../../packages/ui/index.jsx'
import { Icon } from '../../packages/icons/index.jsx'
import { IconButton, PortalContainer, TooltipProvider } from '../../packages/partners/ui/controls.js'
import { AddPicker, ModelControls } from '../../packages/partners/ui/composer-tools.js'
import { CloseIcon } from '../../packages/partners/ui/icons.js'
import { DecisionLine, DisclosureHead, Doing, Elapsed, ExploreStep, HostNote, MessageActions, PartnerSide, QuestionCard, ToolStep } from '../../apps/client/conversation/Cards.mjs'
import { StepCount, StepRows } from '../../apps/client/conversation/Steps.mjs'
import { activity, groupSteps } from '../../apps/client/conversation/work-text.mjs'
import { Splitter } from '../../apps/client/workspace/Splitter.jsx'
import { Workspace } from '../../apps/client/workspace/Workspace.jsx'
import '../../apps/client/shell.css'
import '../../apps/client/conversation/conversation.css'
import '../../apps/client/task.css'
import '../../apps/client/conversation/work.css'
import '../../apps/client/projects/projects.css'
import '../canvas-nav-ui/mock.css'
import './mock.css'
import { PlanIcon } from './icon.js'
import { ANSWER, ASK, LOOK, PLAN, QUESTION, REVISED, SCENES, STEPS } from './data.mjs'

const Text = ({ children }) => <Markdown skipHtml remarkPlugins={[remarkGfm]}>{children}</Markdown>
const later = (work, ms) => { const timer = setTimeout(work, ms); return () => clearTimeout(timer) }

const fileOf = plan => plan.title + '.md'

/** What the plan is about and what can be done with it; the plan itself is a file in the workspace. */
function PlanCard({ plan, waiting, onOpen, onStart }) {
  if (plan.state === 'old') return <div className="pc-work"><div className="pc-work-head" data-static="true"><Doing verb="计划" target={plan.title} /><span className="pc-step-state">已修改</span></div></div>
  if (plan.state === 'approved') return <div className="pc-work"><button type="button" className="pc-work-head pl-line" onClick={onOpen}><Doing verb="计划" target={plan.title} /><span className="pc-step-state">已批准</span></button></div>
  return <section className="pc-card pl-card" aria-label="计划">
    <div className="pl-head"><PlanIcon /><h3>{plan.title}</h3></div>
    <p className="pl-gist">{plan.text.split('\n\n')[0]}</p>
    <div className="pc-card-actions"><Button size="sm" onClick={onOpen}>查看计划</Button>{waiting && <Button size="sm" variant="primary" onClick={onStart}>开始执行</Button>}</div>
  </section>
}

/** The agent's steps where it first wrote them: open while it works, one line once it is done. */
function StepList({ steps, going }) {
  const [open, setOpen] = useState(going)
  useEffect(() => { setOpen(going) }, [going])
  return <div className="pc-work pl-steps"><DisclosureHead className="pc-work-head" open={open} onToggle={() => setOpen(!open)}><Doing verb="步骤" /><StepCount steps={steps} lang="zh" /></DisclosureHead>
    {open && <StepRows steps={steps} lang="zh" />}</div>
}

const PlanChip = ({ onClose }) => <Tooltip label="关闭计划模式"><button type="button" className="pl-chip" aria-label="关闭计划模式" onClick={onClose}><PlanIcon size={14} /><CloseIcon width={14} height={14} />计划</button></Tooltip>

let serial = 0
const call = ([name, args], done) => { const id = 'c' + ++serial; return { kind: 'tool', key: id, use: { id, seq: serial, content: { name, arguments: args } }, result: done ? { id: id + 'r', seq: serial, content: { text: '' } } : null } }
function Work({ tools, live }) {
  const [open, setOpen] = useState(false), [startedAt] = useState(() => Date.now() - 6_000)
  const steps = useMemo(() => tools.map((tool, index) => call(tool, !live || index < tools.length - 1)), [tools.length, live])
  const trace = { live, transcript: 'detailed', codeView: false, lang: 'zh' }
  return <div className="pc-work"><DisclosureHead className="pc-work-head" open={open} onToggle={() => setOpen(!open)}>
    {!live ? <Doing verb={`工作了 ${8 + tools.length * 6} 秒`} /> : open ? <Doing verb="正在工作" /> : <Doing {...activity(steps, false, 'zh')} busy />}
    {live && <Elapsed startedAt={startedAt} lang="zh" />}</DisclosureHead>
    {open && <ol className="pc-work-body">{groupSteps(steps).map(step => step.kind === 'explore' ? <ExploreStep key={step.key} steps={step.steps} {...trace} /> : <ToolStep key={step.key} step={step} {...trace} />)}</ol>}</div>
}

const MODES = [['ask', '请求批准', '工作区内可读写，越界的操作先问你'], ['auto', '帮我批准', '越界的操作交给自动审查，高风险的会被拒绝或再问你'], ['full', '完全访问', '可改任意文件、联网执行命令，不再询问']].map(([id, name, description]) => ({ id, name, description }))
const ROUTES = { codex: { engine: 'codex', provider: 'codex', model: 'gpt-6.3-astra' }, pi: { engine: 'pi', provider: 'pi', model: 'deepseek-flash' } }
const SOURCES = [{ id: 'codex', engine: 'codex', name: 'ChatGPT', models: [{ id: 'gpt-6.3-astra', name: 'GPT-6.3-Astra' }] }, { id: 'pi', engine: 'pi', name: 'Pi', models: [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }] }]
function backend(engine) {
  const view = { route: ROUTES[engine], engine, pending: false }; let mode = 'ask'
  const answers = { 'partners/model': () => ({ ...view, catalog: { sources: SOURCES, failures: [] }, picks: { favorites: [], recent: [] }, workModes: [], permissionModes: { current: mode, options: MODES } }),
    'partners/permission/set': ({ mode: next }) => { mode = next; return { ...view, permissionModes: { current: mode, options: MODES } } },
    'partners/folders': () => ({ folders: [{ name: '示例项目', base: '示例项目/' }] }), 'partners/folders/files': () => ({ files: [] }) }
  return async (method, payload) => answers[method]?.(payload) ?? { efforts: [] }
}

function Talk({ scene, title, auto, open, onPlan, onPanel, onLive }) {
  const [items, setItems] = useState(scene.items), [mode, setMode] = useState(scene.mode), [phase, setPhase] = useState(scene.phase), [at, setAt] = useState(scene.at ?? -1)
  const [layer, setLayer] = useState(null), [text, setText] = useState(''), page = useRef(null), input = useRef(null), request = useMemo(() => backend(scene.engine ?? 'codex'), [])
  const live = phase === 'live', plan = items.findLast(item => item.kind === 'plan' && item.state === 'open')
  const waiting = phase === 'ready' && mode && plan
  window.planNote = scene.engine ? 'Pi 没有计划模式' : undefined
  useEffect(() => onLive(live), [live])
  const view = () => page.current.querySelector('.vora-scroll-view') ?? page.current
  useLayoutEffect(() => { const node = view(); node.scrollTop = node.scrollHeight }, [items, phase])
  // The file is there as soon as the plan is; a plan that was changed is read again where it is open.
  useLayoutEffect(() => { if (plan) { files.set(fileOf(plan), `# ${plan.title}\n\n${plan.text}`); if (waiting && (auto || open)) onPlan(fileOf(plan)) } }, [plan])
  const settle = rows => rows.map(item => item.kind === 'work' ? { ...item, live: false } : item)
  const send = () => {
    const words = text.trim(); if (!words) { setItems(settle(items)); return setPhase('stopped') }
    setText('')
    setItems([...settle(items), { kind: 'user', say: words }, { kind: 'work', tools: LOOK, live: true }]); setPhase('live')
    if (!mode) setAt(-1)
  }
  const start = () => { setItems([...items.map(item => item === plan ? { ...item, state: 'approved' } : item), { kind: 'steps' }, { kind: 'work', tools: [STEPS[0][1]], live: true }]); setMode(false); setPhase('live'); setAt(0) }
  // The agent's side of the story, at a pace one can follow.
  useEffect(() => {
    if (!live) return
    if (at >= 0) return later(() => {
      const next = at + 1
      if (next === STEPS.length) { setItems([...settle(items), { kind: 'say', say: ANSWER, last: true }]); setPhase('idle'); return setAt(-1) }
      setItems(items.map(item => item.live ? { ...item, tools: [...item.tools, STEPS[next][1]] } : item)); setAt(next)
    }, 2600)
    return later(() => {
      if (!mode) { setItems([...settle(items), { kind: 'say', say: '好的。' }]); return setPhase('idle') }
      if (!items.some(item => item.kind === 'plan')) { setItems(settle(items)); return setPhase('asking') }
      setItems([...settle(items).map(item => item.kind === 'plan' && item.state === 'open' ? { ...item, state: 'old' } : item), { kind: 'plan', ...REVISED, state: 'open' }]); setPhase('ready')
    }, 3200)
  }, [live, at, items, mode])
  const done = at < 0
  const steps = STEPS.map(([text], index) => ({ text, state: done || index < at ? 'done' : index === at ? 'doing' : 'todo' }))
  const stop = live && !text.trim()
  const answer = async ({ answers: [given] }) => { setItems([...items, { kind: 'answered', text: QUESTION.questions[0].question, answer: [...given.selected, given.custom].filter(Boolean).join('，') }, { kind: 'plan', ...(given.selected.includes('一起做') ? REVISED : PLAN), state: 'open' }]); setPhase('ready') }
  return <PortalContainer.Provider value={layer}><TooltipProvider><section ref={setLayer} className="task-page" data-task="mock"><header className="content-band mock-band"><h1>{title}</h1>{live && <WorkingLamp label="正在工作" />}{!open && <Tooltip label="打开工作区"><Button className="pl-panel" size="icon" variant="ghost" aria-label="打开工作区" onClick={onPanel}><Icon name="panelRight" size={16} absoluteStrokeWidth={false} /></Button></Tooltip>}</header><div className="task-stage"><ScrollArea ref={page} className="task-scroll" aria-label="消息" role="log"><div className="task-column">
    {items.map((item, index) => item.kind === 'user' ? <div key={index} className="pc-row" data-role="user"><Message role="user"><div className="pc-user-text">{item.say}</div></Message></div>
      : <PartnerSide key={index} className="pc-row" data-role={item.kind === 'say' ? 'assistant' : undefined}>
        {item.kind === 'say' ? <><Message role="assistant"><Text>{item.say}</Text></Message>{phase === 'idle' && index === items.length - 1 && <MessageActions at={Date.now()} onQuote={() => {}} onCopy={() => {}} />}</>
          : item.kind === 'work' ? <Work tools={item.tools} live={item.live && live} />
          : item.kind === 'answered' ? <DecisionLine item={{ kind: 'question', message: { seq: index, content: { outcome: 'answered', questions: [{ id: 'q', question: item.text }], answer: { answers: [{ id: 'q', selected: [item.answer] }] } } } }} />
          : item.kind === 'steps' ? <StepList steps={steps} going={!done} />
          : <div className="pl-place"><PlanCard plan={item} waiting={item === waiting} onOpen={() => { files.set(fileOf(item), `# ${item.title}\n\n${item.text}`); onPlan(fileOf(item)) }} onStart={start} /></div>}
      </PartnerSide>)}
    {phase === 'asking' && <PartnerSide><QuestionCard interaction={QUESTION} onAnswer={answer} /></PartnerSide>}
    {phase === 'stopped' && <HostNote item={{ kind: 'notice', key: 'stop', seqs: [1], message: { id: 'stop', seq: 1, content: { kind: 'interrupted' } } }} />}
  </div></ScrollArea>
  <div className="task-column task-dock">
    <Composer ref={input} value={text} onChange={setText} placeholder={waiting ? '说说计划哪里要改' : mode && !live && phase !== 'asking' ? '说说要做什么，先出计划' : '给 Agent 发消息'} sendDisabled={!stop && !text.trim()}
      sendId={stop ? 'stop' : 'send'} sendLabel={stop ? '停止' : '发送'} onSend={send}
      leading={<><AddPicker call={request} chatId="mock" onInsert={() => {}} onRemoveMention={() => {}} onAttach={() => {}} onClose={() => input.current?.focus()}
        onPickAsset={mode ? undefined : () => { if (!scene.engine) { setMode(true); input.current?.focus() } }} />{mode && <PlanChip onClose={() => setMode(false)} />}</>}>
      <ModelControls call={request} chatId="mock" permission onNotice={() => {}} unavailable={() => null} />
      <Button size="icon" variant="ghost" className="pl-mic" aria-label="语音输入"><Icon name="mic" size={16} /></Button></Composer>
  </div></div></section></TooltipProvider></PortalContainer.Provider>
}

function Rail({ title, live }) {
  return <aside className="side-rail"><ScrollArea className="rail-scroll"><div id="task-create"><Button className="task-new" variant="ghost"><Icon name="addCircle" size={16} />新对话</Button></div>
    <section className="side-group"><Button className="side-group-toggle" variant="ghost">项目<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      <div className="project-item"><div className="project-head"><Button variant="ghost" className="nav-row"><Icon name="folder" size={16} /><span>示例项目</span></Button></div>
        <div className="project-chats"><div className="chat-item"><Button variant="ghost" className="nav-row" aria-current="page"><span>{title}</span>{live && <WorkingLamp label="正在工作" />}</Button></div></div></div></section></ScrollArea></aside>
}

const first = new URLSearchParams(location.search)
function Mock() {
  const [name, setName] = useState(first.get('scene') ?? 'ready'), [theme, setTheme] = useState(first.get('theme') ?? 'dark'), [auto, setAuto] = useState(first.get('open') ?? 'auto')
  const [size, setSize] = useState(first.get('size') ?? 'wide'), [round, setRound] = useState(0), [live, setLive] = useState(false)
  const [open, setOpen] = useState(false), [full, setFull] = useState(false), [wanted, setWanted] = useState(null)
  const context = useMemo(() => ({ chatId: 'mock' + name + round, projectId: 'p', project: { id: 'p', title: '示例项目', projectId: 'p' } }), [name, round])
  const again = next => { setOpen(false); setFull(false); setWanted(null); setName(next); setRound(round + 1) }
  const narrow = size === 'narrow', split = open && !full && !narrow
  const scene = SCENES[name], title = scene.items[0].say
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  return <div className="mock-page"><div className="mock-review">
    <Segmented label="情况" value={name} onValueChange={again} options={Object.entries(SCENES).map(([value, { name }]) => ({ value, label: name }))} />
    <Segmented label="计划写好时" value={auto} onValueChange={next => { setAuto(next); again(name) }} options={[{ value: 'auto', label: '自动打开' }, { value: 'click', label: '点了再开' }]} />
    <Segmented label="宽度" value={size} onValueChange={next => { setSize(next); again(name) }} options={[{ value: 'wide', label: '宽' }, { value: 'narrow', label: '窄' }]} />
    <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
    <Button size="sm" onClick={() => again(name)}>重来</Button></div>
    <div className="mock-window" data-size={size}><div className="mock-lights" aria-hidden="true"><i /><i /><i /></div>
      <div className={'app-shell' + (size === 'narrow' ? ' is-collapsed' : '')}><Rail title={title} live={live} />
        <main className="app-stage" data-split={split} data-full={(open && !split) || undefined} data-banded={open || undefined}>
          <div className="task-holder" hidden={open && !split}><Talk key={name + round} {...{ scene, title, open }} auto={auto === 'auto' && !narrow} onLive={setLive} onPanel={() => setOpen(true)}
            onPlan={path => { setOpen(true); setWanted({ action: 'show', page: { type: 'file', key: path, name: path, shown: path, file: { path } } }) }} /></div>
          {split && <Splitter lang="zh" />}
          <div className="workspace-panel" hidden={!open}><Workspace lang="zh" context={context} visible={open} notify={() => {}} pageRequest={wanted} setEdits={() => {}} consume={setWanted} collapse={() => setOpen(false)} />
            <div className="panel-tools">{!narrow && <Tooltip label={split ? '最大化' : '还原'}><Button size="icon" variant="ghost" aria-label={split ? '最大化' : '还原'} onClick={() => setFull(!full)}><Icon name={split ? 'maximizePanel' : 'restorePanel'} size={16} /></Button></Tooltip>}
              <Tooltip label="收起工作区"><Button size="icon" variant="ghost" aria-label="收起工作区" onClick={() => setOpen(false)}><Icon name="panelRight" size={16} absoluteStrokeWidth={false} /></Button></Tooltip></div></div>
        </main></div></div></div>
}
createRoot(document.getElementById('root')).render(<UIProvider><Mock /></UIProvider>)
