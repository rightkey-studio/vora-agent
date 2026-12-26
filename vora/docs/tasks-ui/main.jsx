/** Mock of 任务 as one list. Product components and tokens are imported; only layout and new parts are written here. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, ClippedText, Composer, ContextMenu, Input, Keys, Menu, ScrollArea, Segmented, Tooltip, UIProvider, WorkingLamp, useToast } from '../../packages/ui/index.jsx'
import { Viewer, ViewerPicture } from '../../packages/ui/viewer.jsx'
import { still } from '../../packages/ui/motion.mjs'
import { attachMenuHighlight } from '../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../packages/partners/ui/avatars.js'
import { CrewFace } from '../../apps/client/partners/crew.jsx'
import '../../apps/client/shell.css'
import '../../apps/client/conversation/conversation.css'
import '../../apps/client/task.css'
import '../../apps/client/conversation/work.css'
import '../../apps/client/projects/projects.css'
import '../canvas-nav-ui/mock.css'
import './mock.css'
import images from 'mock-images'
import { SAMPLE, TEAM, nameOf, split, tasksOf } from './data.mjs'

const partner = id => TEAM.find(row => row.id === id)
const Face = ({ who }) => <PartnerAvatar partner={partner(who)} />
const Small = ({ icon, label, ...props }) => <Button size="icon" variant="ghost" aria-label={label} {...props}><Icon name={icon} size={14} /></Button>
const PROJECTS = [['agent', 'vora-agent'], ['site', '官网'], ['notes', '小红书选题']]

/** Sidebar of the work mode. A started task is a conversation of its project, so a project already lists its own tasks. */
function Rail({ tasks, view, go }) {
  const layer = useRef(null)
  const [open, setOpen] = useState({ agent: true })
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  const waiting = tasks.filter(row => row.state === 'wait').length
  const working = id => tasks.find(task => task.who === id && task.state === 'doing')
  return <aside className="side-rail"><ScrollArea className="rail-scroll">
    <div id="task-create"><Button id="new" className="task-new" variant="ghost"><Icon name="plus" size={16} />新对话<Keys keys={['⌘', 'N']} /></Button></div>
    <nav className="nav-rows" aria-label="工作"><span ref={layer} className="vora-highlight" aria-hidden="true" />
      <Button variant="ghost" className="nav-row" data-menu-row="" aria-current={view ? undefined : 'page'} onClick={() => go(null)}><Icon name="tasks" size={16} /><span>任务</span>
        {waiting > 0 && <small className="tk-badge" aria-label={waiting + ' 件等你'}>{waiting}</small>}</Button>
      <Button variant="ghost" className="nav-row" data-menu-row=""><Icon name="schedule" size={16} /><span>自动化任务</span></Button>
      <Button variant="ghost" className="nav-row" data-menu-row=""><Icon name="more" size={16} /><span>更多</span></Button>
    </nav>
    <section className="side-group"><Button className="side-group-toggle" variant="ghost">伙伴<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      {TEAM.map(row => { const busy = working(row.id); return <div key={row.id} className="partner-item"><Button variant="ghost" className="partner-row">
        <Face who={row.id} /><span className="partner-label"><span><span>{row.name}</span>{busy ? <WorkingLamp label="正在工作" /> : <small>{row.at}</small>}</span><small>{busy?.title ?? row.last}</small></span></Button></div> })}</section>
    <section className="side-group"><Button className="side-group-toggle" variant="ghost">项目<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
      {PROJECTS.map(([id, name]) => { const own = tasks.filter(row => row.project === id && ['wait', 'doing'].includes(row.state)), shown = open[id] || own.some(row => row.id === view)
        return <div key={id} className="project-item"><div className="project-head"><Button variant="ghost" className="nav-row" aria-expanded={shown} onClick={() => setOpen({ ...open, [id]: !shown })}>
          <Icon name="folder" size={16} /><span>{name}</span><Icon name="chevronDown" size={12} className="project-chevron" /></Button></div>
          {shown && <div className="project-chats">{own.map(row => <div key={row.id} className="chat-item"><Button variant="ghost" className="nav-row" aria-current={view === row.id ? 'page' : undefined} onClick={() => go(row.id)}>
            <CrewFace partner={partner(row.who)} /><span>{row.title}</span>{row.state === 'doing' && <WorkingLamp label="正在工作" />}</Button></div>)}</div>}</div> })}</section>
  </ScrollArea>
    <div className="rail-bottom"><div className="mock-account"><img src={images[1]} alt="" /><b>Castle</b><small>castle@example.com</small></div></div>
  </aside>
}

const whoItems = (now, choose) => TEAM.map(row => ({ id: 'who-' + row.id, label: row.name, icon: <span className="tk-item-face"><Face who={row.id} /></span>, checked: row.id === now, onSelect: () => choose(row.id) }))
const menuOf = (task, act) => [
  ...(task.state === 'next' ? [{ label: '移到最前', onSelect: () => act.move(task.id, 0) }] : []),
  ...(task.state === 'doing' ? [{ label: '停下', onSelect: () => act.stop(task.id) }] : []),
  ...(task.state !== 'done' ? [{ label: '换人', items: whoItems(task.who, who => act.assign(task.id, who)) }, { separator: true }] : []),
  { label: '删除', danger: true, onSelect: () => act.remove(task.id) },
]

/** What the user can settle without opening the task. Handed-in work and approvals are opened: they have to be looked at first. */
function Settle({ task, act }) {
  if (task.kind === 'ask') return task.options.map(option => <Button key={option} size="sm" onClick={() => act.answer(task.id, option)}>{option}</Button>)
  if (task.kind === 'stuck') return <Button size="sm" onClick={() => act.answer(task.id, '继续')}>继续</Button>
  return <Button size="sm" onClick={() => act.open(task.id)}>查看</Button>
}

function Row({ task, act, drag }) {
  const items = menuOf(task, act)
  const { state } = task
  return <ContextMenu items={items}><li className="tk-row" data-state={state} data-flip={task.id} data-dragging={drag?.id === task.id || undefined}>
    {state === 'next' && <span className="tk-grip" aria-hidden="true" onPointerDown={event => drag.start(event, task.id)}><Icon name="grip" size={14} /></span>}
    <button type="button" className="tk-open" aria-label={task.title} onClick={() => act.open(task.id)} />
    <span className="tk-face"><Face who={task.who} /></span>
    <div className="tk-text"><ClippedText className="tk-title" text={task.title} />
      {state === 'wait' && <span className="tk-said"><b>{nameOf(task.who)}</b>{task.said}</span>}
      {state === 'doing' && <span className="tk-said"><b>{nameOf(task.who)}</b>{task.now}</span>}</div>
    {task.pics && state === 'wait' && <span className="tk-pics" aria-hidden="true">{task.pics.map(pic => <img key={pic} src={images[pic]} alt="" />)}</span>}
    {state === 'next' && <span className="tk-note">{task.due && <b>{task.due}</b>}{nameOf(task.who)}</span>}
    {state === 'done' && <span className="tk-note">{task.at}</span>}
    {state === 'doing' && <span className="tk-note tk-live">{task.time}<WorkingLamp label="正在工作" /></span>}
    {state === 'wait' ? <span className="tk-settle"><Settle task={task} act={act} /></span>
      : <span className="tk-more"><Menu align="end" items={items} trigger={<Button size="icon" variant="ghost" aria-label="更多"><Icon name="more" size={14} /></Button>} /></span>}
  </li></ContextMenu>
}

/** Rows glide from where they were when the list changes. */
function useGlide(deps) {
  const root = useRef(null), before = useRef(new Map())
  useLayoutEffect(() => {
    const now = new Map()
    for (const node of root.current?.querySelectorAll('[data-flip]') ?? []) {
      const y = node.offsetTop + (node.offsetParent?.offsetTop ?? 0), old = before.current.get(node.dataset.flip)
      now.set(node.dataset.flip, y)
      if (still() || !before.current.size) continue
      if (old === undefined) node.animate([{ opacity: 0 }, {}], { duration: 200 })
      else if (old !== y) node.animate([{ translate: `0 ${old - y}px` }, {}], { duration: 260, easing: 'cubic-bezier(.25,1,.5,1)' })
    }
    before.current = now
  }, deps)
  return root
}

const GROUPS = [['wait', '等你'], ['doing', '在做'], ['next', '接下来']]
function List({ tasks, act, query }) {
  const [done, setDone] = useState(false), [all, setAll] = useState(false), [drag, setDrag] = useState(null)
  const found = query.trim() ? tasks.filter(row => (row.title + nameOf(row.who)).includes(query.trim())) : tasks
  const root = useGlide([tasks, done, all, query])
  const start = (event, id) => {
    event.preventDefault()
    const list = event.currentTarget.closest('ul'), node = event.currentTarget
    node.setPointerCapture(event.pointerId)
    setDrag(id)
    const move = moved => { const box = list.getBoundingClientRect(); act.move(id, Math.max(0, Math.min(list.children.length - 1, Math.floor((moved.clientY - box.top) / list.firstChild.offsetHeight)))) }
    const end = () => { setDrag(null); node.removeEventListener('pointermove', move) }
    node.addEventListener('pointermove', move)
    node.addEventListener('lostpointercapture', end, { once: true })
  }
  const group = state => found.filter(row => row.state === state)
  const finished = group('done'), open = done || Boolean(query.trim())
  if (!found.length) return <p className="tk-none">没有找到「{query.trim()}」</p>
  return <div ref={root} className="tk-list">
    {GROUPS.map(([state, name]) => { const rows = group(state), few = state === 'next' && !all && !query.trim() && rows.length > 6 ? rows.slice(0, 5) : rows
      return rows.length > 0 && <section key={state} data-group={state} aria-labelledby={'tk-' + state}>
        <h2 id={'tk-' + state}>{name}<small>{rows.length}</small></h2>
        <ul>{few.map(row => <Row key={row.id} task={row} act={act} drag={{ start, id: drag }} />)}</ul>
        {few.length < rows.length && <Button size="sm" variant="ghost" className="tk-rest" onClick={() => setAll(true)}>还有 {rows.length - few.length} 件</Button>}
      </section> })}
    {finished.length > 0 && <section data-group="done"><h2><button type="button" className="tk-fold" aria-expanded={open} onClick={() => setDone(!done)}>已完成<small>{finished.length}</small><Icon name="chevronRight" size={12} /></button></h2>
      {open && <ul>{finished.map(row => <Row key={row.id} task={row} act={act} />)}</ul>}</section>}
  </div>
}

/** What Vora made of one sentence. Nothing starts before 开始. */
function Plan({ plan, setPlan, start }) {
  if (plan === 'busy') return <div className="pc-pending tk-splitting" role="status"><span className="pc-doing" data-busy="true"><span className="pc-doing-verb">Vora 正在拆分</span></span></div>
  const edit = (index, patch) => setPlan(plan.map((row, order) => order === index ? { ...row, ...patch } : row))
  const drop = index => { const left = plan.filter((_, order) => order !== index); setPlan(left.length ? left : null) }
  return <section className="pc-card tk-plan" aria-label="待确认的任务">
    <ol>{plan.map((row, index) => <li key={index}>
      <div className="tk-text"><span className="tk-title">{row.title}</span><span className="tk-said">{row.goal}</span></div>
      <Menu align="end" items={whoItems(row.who, who => edit(index, { who }))} trigger={<Button size="sm" variant="ghost" className="tk-who" aria-label={'由' + nameOf(row.who) + '来做，点击换人'}><Face who={row.who} />{nameOf(row.who)}<Icon name="chevronDown" size={12} /></Button>} />
      <Small icon="close" label="去掉这件" onClick={() => drop(index)} />
    </li>)}</ol>
    <div className="pc-card-actions"><Button onClick={() => setPlan(null)}>取消</Button><Button variant="primary" onClick={start}>开始</Button></div>
  </section>
}

const Dock = React.forwardRef(function Dock({ children, text, setText, ...props }, ref) {
  return <div className="tk-dock task-dock">{children}
    <Composer ref={ref} value={text} onChange={setText} sendDisabled={!text.trim()} {...props}
      leading={<Menu side="top" trigger={<Button size="icon" variant="ghost" aria-label="添加"><Icon name="plus" size={16} /></Button>} items={[{ label: '添加文件、图片或视频…', icon: 'attachment' }]} />}>
      <Button size="icon" variant="ghost" className="mock-mic" aria-label="语音输入"><Icon name="mic" size={16} /></Button>
    </Composer></div>
})

const change = /第\s*([一二三四五1-5])\s*(?:件|个).*?(?:给|让|换成|交给)\s*(\S+)/
function Home({ tasks, act, text, setText, query, failed, retry }) {
  const [plan, setPlan] = useState(null)
  const empty = !tasks.length
  function send() {
    const said = text.trim(), asked = Array.isArray(plan) && said.match(change), who = asked && TEAM.find(row => asked[2].includes(row.name) || asked[2].includes(row.name.slice(-2)))
    setText('')
    const at = asked ? ('一二三四五'.indexOf(asked[1]) + 1 || Number(asked[1])) - 1 : -1
    if (who && plan[at]) return setPlan(plan.map((row, index) => index === at ? { ...row, who: who.id } : row))
    const parts = split(said)
    // One thing for someone named needs no confirmation: it was just said.
    if (!Array.isArray(plan) && parts.length === 1 && parts[0].named) return act.add(parts, said)
    const had = Array.isArray(plan) ? plan : []
    setPlan('busy')
    setTimeout(() => setPlan([...had, ...parts]), 900)
  }
  if (failed) return <div className="tk-blank"><p>任务没有读到</p><Button onClick={retry}>重试</Button></div>
  return <section className="task-page tk-page" data-empty={empty && !plan || undefined}>
    {empty && !plan ? <div className="tk-hello"><Face who="vora" /><h1>有什么要做的？</h1></div>
      : <ScrollArea className="tk-scroll">{!empty && <List {...{ tasks, act, query }} />}</ScrollArea>}
    <Dock text={text} setText={setText} onSend={send} disabled={plan === 'busy'} placeholder={Array.isArray(plan) ? '要改就直接说，比如：第二件给周明澈' : '说说要做什么，Vora 来拆、来派'}>
      {plan && <Plan plan={plan} setPlan={setPlan} start={() => { act.add(plan); setPlan(null) }} />}</Dock>
  </section>
}

/** The work a partner hands in. Code, pictures and texts share this card; only what lies in it differs. */
function Handed({ task, act, others, reply, show }) {
  const { result } = task, passed = task.state === 'done'
  return <section className="pc-card tk-handed" aria-label="交付">
    <h3 className="pc-card-title">{result.text}</h3>
    {task.pics && <div className="tk-gallery">{task.pics.map(pic => <button key={pic} type="button" className="pc-media-open" data-ready="" data-pic={pic} aria-label={'查看第 ' + (pic + 1) + ' 张'} onClick={() => show(pic)}><img src={images[pic]} alt="" /></button>)}</div>}
    <ul className="tk-checks">{result.checks.map(([text, proof]) => <li key={text}><Icon name="check" size={14} data-ok="" /><span>{text}{proof && <button type="button" className="pc-link">{proof}</button>}</span></li>)}
      {result.gap && <li data-gap=""><Icon name="alert" size={14} /><span>{result.gap}</span></li>}
      {result.link && <li><Icon name="link" size={14} /><span><button type="button" className="pc-link">{result.link}</button>{result.linkNote}</span></li>}</ul>
    <div className="pc-card-actions">{passed ? <><span className="tk-passed"><Icon name="check" size={14} />已通过</span>{others > 0 && <Button onClick={act.nextWaiting}>下一件</Button>}</>
      : <><Button onClick={reply}>退回</Button><Button variant="primary" onClick={() => act.pass(task.id)}>通过</Button></>}</div>
  </section>
}

function Talk({ task, act, tasks, text, setText }) {
  const field = useRef(null), end = useRef(null), [back, setBack] = useState(false), [viewed, setViewed] = useState(null)
  const others = tasks.filter(row => row.state === 'wait' && row.id !== task.id).length
  useEffect(() => { setBack(false) }, [task.id, task.state])
  useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [task.id, task.talk.length, task.state])
  const reply = () => { setBack(true); field.current?.focus() }
  const side = (first, key, child) => <div key={key} className="pc-row pc-side" data-role="assistant">{first ? <Face who={first} /> : <span className="pc-side-gap" />}<div className="pc-side-body">{child}</div></div>
  let answered = false
  const face = () => { const first = answered ? null : task.who; answered = true; return first }
  const placeholder = task.state === 'next' ? '补充要求' : back ? '哪里不对？' + nameOf(task.who) + '接着改' : task.state === 'wait' && task.kind === 'deliver' ? '不满意就直接说哪里不对' : task.kind === 'ask' && task.state === 'wait' ? '也可以自己写' : '给 ' + nameOf(task.who) + ' 补充要求'
  return <section className="task-page tk-page">
    <ScrollArea className="tk-scroll"><div className="tk-talk">
      {task.talk.map(([by, words], index) => { if (by === 'me') { answered = false; return <div key={index} className="pc-row" data-role="user"><article className="pc-user"><div className="pc-user-text">{words}</div></article></div> }
        if (by === 'swap') { answered = false; return <div key={index} className="pc-switch"><div className="pc-divider"><span>{words}</span></div></div> }
        if (by === 'returned') return side(face(), index, <div className="pc-decision" data-outcome="cancelled"><Icon name="undo" size={14} /><span>已退回：{words}</span></div>)
        return side(face(), index, by === 'work' ? <span className="pc-work-head">{words}<Icon name="chevronRight" size={12} /></span> : <article className="pc-assistant"><p>{words}</p></article>) })}
      {task.state === 'doing' && side(face(), 'now', <span className="pc-work-head"><span className="pc-doing" data-busy="true"><span className="pc-doing-verb">{task.now}</span></span><span className="pc-elapsed">{task.time}</span></span>)}
      {task.state === 'next' && <div className="pc-divider"><span>{act.ahead(task)}</span></div>}
      {task.state === 'wait' && task.kind === 'ask' && side(face(), 'ask', <section className="pc-card" aria-label="需要回答"><h3 className="pc-card-title">{task.said}</h3>
        <div className="pc-options">{task.options.map(option => <button key={option} type="button" className="pc-option" onClick={() => act.answer(task.id, option)}><span className="pc-option-label">{option}</span></button>)}</div></section>)}
      {task.state === 'wait' && task.kind === 'approve' && side(face(), 'approve', <section className="pc-card" aria-label="等你批准"><h3 className="pc-card-title">{task.said}</h3><pre className="pc-code">{task.command}</pre>
        <div className="pc-card-actions"><Button onClick={() => act.answer(task.id, '拒绝')}>拒绝</Button><Button variant="primary" onClick={() => act.answer(task.id, '批准')}>批准</Button></div></section>)}
      {task.state === 'wait' && task.kind === 'stuck' && side(face(), 'stuck', <div className="pc-error" role="alert"><Icon name="alert" size={16} /><span>{task.said}</span><Button size="sm" onClick={() => act.answer(task.id, '继续')}>继续</Button></div>)}
      {task.result && ['wait', 'done'].includes(task.state) && side(face(), 'result', <Handed {...{ task, act, others, reply }} show={setViewed} />)}
      <div ref={end} />
    </div></ScrollArea>
    <Dock ref={field} text={text} setText={setText} placeholder={placeholder} {...(task.state === 'doing' && !text.trim() ? { sendId: 'stop', sendLabel: '停下', sendDisabled: false, onSend: () => act.stop(task.id) } : { onSend: () => { act.say(task.id, text.trim()); setText('') } })} />
    {viewed !== null && <Viewer items={task.pics.map(pic => ({ key: String(pic), name: '备选 ' + (pic + 1), src: images[pic] }))} at={String(viewed)} go={key => setViewed(Number(key))} close={() => setViewed(null)}
      origin={key => document.querySelector(`.tk-gallery [data-pic="${key}"]`)} draw={item => <ViewerPicture src={item.src} name={item.name} />} t={{ close: '关闭', previous: '上一张', next: '下一张' }} />}
  </section>
}

const RESULT = { text: '改好了', checks: [['按你说的重新检查过', '记录']] }
const first = new URLSearchParams(location.search)
function Mock() {
  const notify = useToast()
  const [scene, setScene] = useState(first.get('scene') ?? 'normal'), [theme, setTheme] = useState(first.get('theme') ?? 'dark')
  const [tasks, setTasks] = useState(() => tasksOf(scene)), [view, setView] = useState(first.get('task')), [text, setText] = useState(''), [query, setQuery] = useState(null)
  const [folded, setFolded] = useState(false), count = useRef(0)
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const go = id => { setView(id); setText('') }
  const patch = (id, next) => setTasks(old => settle(old.map(row => row.id === id ? { ...row, ...(typeof next === 'function' ? next(row) : next) } : row)))
  // A partner starts one new thing at a time; once free it takes the next one by itself.
  function settle(rows) {
    const busy = new Set(rows.filter(row => row.state === 'doing').map(row => row.who))
    return rows.map(row => row.state !== 'next' || row.held || busy.has(row.who) ? row : (busy.add(row.who), { ...row, state: 'doing', now: '正在看要改哪里', time: '刚开始' }))
  }
  // What the user has just answered goes on at once, whatever else its partner is on. Only work not begun yet waits its turn.
  const resume = (id, next) => patch(id, row => ({ ...next(row), held: false, ...(row.state === 'next' && !row.held ? {} : { state: 'doing' }) }))
  const act = {
    open: go,
    add(parts, said) {
      const made = parts.map(({ named, ...part }) => ({ ...part, id: 'n' + ++count.current, project: 'agent', state: 'next', talk: [['me', said ?? part.title]] }))
      setTasks(old => settle([...old.filter(row => row.state !== 'done'), ...made, ...old.filter(row => row.state === 'done')]))
      const ahead = tasks.find(row => row.who === parts[0].who && row.state === 'doing')
      if (said) notify('已交给' + nameOf(parts[0].who) + (ahead ? '，排在「' + ahead.title + '」后面' : ''))
    },
    move: (id, to) => setTasks(old => { const list = old.filter(row => row.state === 'next'), at = list.findIndex(row => row.id === id); if (at === to) return old
      const [row] = list.splice(at, 1); list.splice(to, 0, row); let index = 0; return old.map(item => item.state === 'next' ? list[index++] : item) }),
    assign(id, who) { patch(id, row => row.who === who ? {} : { who, held: false, ...(row.state === 'doing' ? { state: 'next' } : {}), ...(row.talk.length > 1 || row.state !== 'next' ? { talk: [...row.talk, ['swap', '已交给' + nameOf(who)]] } : {}) }) },
    stop: id => patch(id, { state: 'next', held: true }),
    remove(id) { const had = tasks; setTasks(old => old.filter(row => row.id !== id)); if (view === id) go(null)
      notify(<span className="tk-undo">已删除<Button size="sm" variant="ghost" onClick={() => { setTasks(had); notify('已恢复') }}>撤销</Button></span>) },
    answer: (id, words) => resume(id, row => ({ now: '接着做', time: '刚刚', talk: [...row.talk, ...(row.kind === 'ask' ? [['say', row.said]] : []), ['me', words]] })),
    say: (id, words) => resume(id, row => ({ now: row.state === 'doing' ? row.now : '正在按你说的改', time: '刚刚', talk: [...row.talk, ...(row.state === 'wait' && row.result ? [['returned', row.result.text]] : []), ['me', words]] })),
    pass(id) { patch(id, { state: 'done', at: '刚刚' }) },
    nextWaiting: () => go(tasks.find(row => row.state === 'wait' && row.id !== view)?.id ?? null),
    ahead: task => { const own = tasks.find(row => row.who === task.who && row.state === 'doing'); return task.held ? '已停下，补充一句就接着做' : own ? nameOf(task.who) + '做完「' + own.title + '」就开始' : '马上开始' },
  }
  const task = tasks.find(row => row.id === view)
  const review = next => { setScene(next); setTasks(tasksOf(next)); go(null); setQuery(null) }
  const finish = () => patch(tasks.find(row => row.state === 'doing' && (!task || row.id === task.id))?.id, row => ({ state: 'wait', kind: 'deliver', said: '做完了，等你看', result: row.result?.gap ? { ...row.result, gap: undefined, checks: [...row.result.checks, ['Windows 上切换 200 次没有崩', '录屏']] } : row.result ?? RESULT, talk: [...row.talk, ['work', '工作了 5 分钟']] }))
  return <div className="mock-page">
    <div className="mock-review">
      <Segmented label="情况" value={scene} onValueChange={review} options={[['normal', '平时'], ['empty', '第一次用'], ['busy', '忙的时候'], ['failed', '没读到']].map(([value, label]) => ({ value, label }))} />
      <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
      <Button size="sm" disabled={Boolean(task) || scene === 'failed'} onClick={() => setText(SAMPLE)}>演示：填一句话</Button>
      <Button size="sm" disabled={!(task ? task.state === 'doing' : tasks.some(row => row.state === 'doing'))} onClick={finish}>演示：做完一件</Button>
    </div>
    <div className="mock-window"><div className="mock-lights" aria-hidden="true"><i /><i /><i /></div>
      <div className={'app-shell' + (folded ? ' is-collapsed' : '')}>
        <div className="mock-collapse"><Small icon="panelLeft" label={folded ? '展开导航' : '折叠导航'} onClick={() => setFolded(!folded)} /></div>
        <Rail {...{ tasks, view, go }} />
        <div className="mock-area"><main className="mock-main">
          <div className="content-band mock-band">{task ? <><Small icon="chevronLeft" label="返回任务" onClick={() => go(null)} /><h1>{task.title}</h1>{task.goal && <Tooltip label={'做到：' + task.goal} side="bottom"><span className="tk-goal">做到：{task.goal}</span></Tooltip>}
            <div className="mock-band-end"><Menu align="end" items={menuOf(task, act)} trigger={<Button size="icon" variant="ghost" aria-label="更多"><Icon name="more" size={16} /></Button>} /></div></>
            : <><h1>任务</h1>{tasks.length > 0 && <div className="mock-band-end">{query === null ? <Small icon="search" label="搜索任务" onClick={() => setQuery('')} />
              : <Input autoFocus ref={node => node?.focus()} value={query} placeholder="搜索任务或伙伴" aria-label="搜索任务" onChange={event => setQuery(event.target.value)} onBlur={() => { if (!query) setQuery(null) }} onKeyDown={event => { if (event.key === 'Escape') setQuery(null) }} />}</div>}</>}</div>
          <div className="mock-stage">{task ? <Talk key={task.id} {...{ task, act, tasks, text, setText }} /> : <Home key={scene} {...{ tasks, act, text, setText, query: query ?? '', failed: scene === 'failed', retry: () => review('normal') }} />}</div>
        </main></div></div></div>
  </div>
}
createRoot(document.getElementById('root')).render(<UIProvider><Mock /></UIProvider>)
