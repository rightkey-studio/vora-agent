/** Navigation mock for the canvas mode. Product components and tokens are imported; only layout and new parts are written here. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { HugeiconsIcon } from '@hugeicons/react'
import { CanvasIcon, FoldersIcon, GridViewIcon, Layers01Icon, StackStarIcon, DashboardSquare01Icon } from '@hugeicons/core-free-icons'
import { Button, Composer, ContextMenu, Input, Menu, ScrollArea, Segmented, Select, Tooltip, UIProvider, Keys, useToast } from '../../packages/ui/index.jsx'
import { attachMenuHighlight } from '../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import '../../apps/client/shell.css'
import '../../apps/client/task.css'
import './mock.css'
import images from 'mock-images'

const extra = { canvas: CanvasIcon, assets: FoldersIcon, grid: GridViewIcon, layers: Layers01Icon, featured: StackStarIcon, apps: DashboardSquare01Icon }
function Glyph({ name, size = 16 }) {
  return extra[name] ? <HugeiconsIcon icon={extra[name]} size={size} strokeWidth={1.5} color="currentColor" aria-hidden="true" />
    : <Icon name={name} size={size} absoluteStrokeWidth={false} />
}

const projects = [
  { id: 'p1', name: '夏季大片', date: '刚刚', pics: [0, 1, 2], canvases: ['主视觉', '服装搭配', '短视频分镜'] },
  { id: 'p2', name: '咖啡店 Vlog', date: '2 小时', pics: [3, 4, 5], canvases: ['分镜', '成片'] },
  { id: 'p3', name: '未命名项目', date: '昨天', pics: [6], canvases: ['画布 1'] },
  { id: 'p4', name: '未命名项目', date: '昨天', pics: [7, 8], canvases: ['画布 1', '画布 2'] },
  { id: 'p5', name: '未命名项目', date: '12/20', pics: [], canvases: ['画布 1'] },
  { id: 'p6', name: '书店人像', date: '12/18', pics: [9, 2, 6], canvases: ['选角', '定妆', '全身照', '场景'] },
  { id: 'p7', name: '秋冬定妆', date: '12/15', pics: [5, 0], canvases: ['画布 1'] },
]
const works = [
  { id: 'w1', name: 'vora-agent', tasks: [['t1', '导航改版方案'], ['t2', '修复视频流崩溃']] },
  { id: 'w2', name: '小红书选题', tasks: [['t3', '整理十二月爆款标题']] },
]
const talks = [['t4', '帮我写一封合作邮件'], ['t5', '对比三款剪辑软件'], ['t6', '周末去哪拍照']]
const partners = [
  { id: 'a1', name: 'Vora', time: '3 分钟', text: '主视觉的三张备选已经放到画布上了', pic: 'brand' },
  { id: 'a2', name: '小满', time: '昨天', text: '你：把标题再收短一点', pic: 8 },
]
const title = id => [...works.flatMap(item => item.tasks), ...talks].find(item => item[0] === id)?.[1]
const src = pic => pic === 'brand' ? images.brand : images.list[pic % images.list.length]

function Group({ name, actions, children }) {
  const [open, setOpen] = useState(true)
  return <section className="side-group">
    <Button className="side-group-toggle" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{name}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
    <div className="mock-group-actions">{actions}</div>
    <div hidden={!open}>{children}</div>
  </section>
}
const Small = ({ icon, label, ...props }) => <Button size="icon" variant="ghost" aria-label={label} {...props}><Glyph name={icon} size={14} /></Button>

function Row({ icon, thumb, label, current, onClick, menu, expanded }) {
  const notify = useToast()
  const button = <Button variant="ghost" className="nav-row" data-menu-row="" aria-current={current ? 'page' : undefined} aria-expanded={expanded} onClick={onClick}>
    {thumb !== undefined ? <img className="mock-thumb" src={src(thumb)} alt="" /> : <Glyph name={icon} />}<span>{label}</span>
  </Button>
  if (!menu) return button
  const items = menu(notify)
  return <div className="chat-item"><ContextMenu items={items}>{button}</ContextMenu>
    <Menu align="end" items={items} trigger={<Button size="icon" variant="ghost" aria-label="更多"><Icon name="more" size={14} /></Button>} /></div>
}
const itemMenu = kind => notify => [
  { label: '重命名', onSelect: () => notify('设计稿：重命名') }, { separator: true },
  { label: '删除' + kind, danger: true, onSelect: () => notify('设计稿：删除' + kind) },
]

/** Rows sharing one hover layer. */
function Rows({ children, label }) {
  const layer = useRef(null)
  useLayoutEffect(() => attachMenuHighlight(layer.current.parentElement, layer.current), [])
  return <nav className="nav-rows" aria-label={label}><span ref={layer} className="vora-highlight" aria-hidden="true" />{children}</nav>
}

function CanvasProjects({ view, go }) {
  const [open, setOpen] = useState({ p1: true })
  // A project opened from the full view also opens here, so the current canvas is always in sight.
  useEffect(() => { if (view.project) setOpen(old => ({ ...old, [view.project]: true })) }, [view.project])
  const notify = useToast()
  return <Group name="项目" actions={<>
    <Small icon="grid" label="全部项目" aria-pressed={view.kind === 'all'} onClick={() => go({ kind: 'all' })} />
    <Small icon="plus" label="新建项目" onClick={() => notify('设计稿：新建项目并打开第一张画布')} /></>}>
    {projects.map(item => {
      const expanded = open[item.id] ?? false
      return <div key={item.id} className="project-item">
        <div className="project-head">
          <ContextMenu items={itemMenu('项目')(notify)}>
            <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={expanded} onClick={() => setOpen({ ...open, [item.id]: !expanded })}>
              {item.pics.length ? <img className="mock-thumb" src={src(item.pics[0])} alt="" /> : <span className="mock-thumb mock-thumb-empty"><Glyph name="layers" size={14} /></span>}
              <span>{item.name}</span><Icon name="chevronDown" size={12} className="project-chevron" />
            </Button>
          </ContextMenu>
          <div className="project-head-actions">
            <Menu align="end" items={itemMenu('项目')(notify)} trigger={<Button size="icon" variant="ghost" aria-label="项目操作"><Icon name="more" size={14} /></Button>} />
            <Small icon="plus" label="新建画布" onClick={() => notify('设计稿：在「' + item.name + '」里新建画布')} />
          </div>
        </div>
        {expanded && <div className="project-chats">{item.canvases.map((name, index) =>
          <Row key={index} icon="canvas" label={name} menu={itemMenu('画布')} current={view.kind === 'canvas' && view.project === item.id && view.index === index}
            onClick={() => go({ kind: 'canvas', project: item.id, index })} />)}</div>}
      </div>
    })}
  </Group>
}

function Tasks({ view, go }) {
  const [folded, setFolded] = useState({})
  const notify = useToast()
  const task = ([id, name]) => <Row key={id} icon="message" label={name} menu={itemMenu('任务')} current={view.kind === 'task' && view.id === id} onClick={() => go({ kind: 'task', id })} />
  return <>
    <Group name="项目" actions={<Small icon="plus" label="新建项目" onClick={() => notify('设计稿：选择本地文件夹')} />}>
      {works.map(item => <div key={item.id} className="project-item">
        <div className="project-head">
          <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={!folded[item.id]} onClick={() => setFolded({ ...folded, [item.id]: !folded[item.id] })}>
            <Icon name="folder" size={16} absoluteStrokeWidth={false} /><span>{item.name}</span><Icon name="chevronDown" size={12} className="project-chevron" />
          </Button>
          <div className="project-head-actions">
            <Menu align="end" items={itemMenu('项目')(notify)} trigger={<Button size="icon" variant="ghost" aria-label="项目操作"><Icon name="more" size={14} /></Button>} />
            <Small icon="plus" label="新建会话" onClick={() => go({ kind: 'new' })} />
          </div>
        </div>
        {!folded[item.id] && <div className="project-chats">{item.tasks.map(task)}</div>}
      </div>)}
    </Group>
    <Group name="对话">{talks.map(task)}</Group>
  </>
}

/** Icon switch in the window-button row. Names come from the tooltip and the accessible label. */
function ModeIcons({ mode, setMode }) {
  const face = (icon, label) => <Tooltip label={label} side="bottom"><span className="mock-face"><Glyph name={icon} /><b>{label}</b></span></Tooltip>
  return <Segmented className="mock-icons" label="工作区" value={mode} onValueChange={setMode}
    options={[{ value: 'canvas', label: face('canvas', '画布') }, { value: 'task', label: face('chat', '任务') }]} />
}

function Rail({ scheme, mode, setMode, view, go, newChat }) {
  const notify = useToast()
  const canvas = mode === 'canvas'
  const swap = scheme === 'B'
  const switcher = <Segmented className="mock-mode" label="工作区" value={mode} onValueChange={setMode}
    options={[{ value: 'canvas', label: '画布' }, { value: 'task', label: '任务' }]} />
  const cloud = <>
    <Row icon="assets" label="资产" current={view.kind === 'assets'} onClick={() => go({ kind: 'assets' })} />
    <Row icon="featured" label="精选" current={view.kind === 'featured'} onClick={() => go({ kind: 'featured' })} />
  </>
  const top = scheme === 'C'
  const tucked = [...(top && canvas ? ['自动化任务'] : []), '工作台', '内容运营', '本地生成', '技能地图']
  const glyphs = { 自动化任务: 'schedule', 工作台: 'folder', 内容运营: 'link', 本地生成: 'sparkles', 技能地图: 'maps' }
  const more = <Menu side="right" align="start" trigger={<Button variant="ghost" className="nav-row" data-menu-row=""><Icon name="more" size={16} absoluteStrokeWidth={false} /><span>更多</span></Button>}
    items={tucked.map(label => ({ label, icon: glyphs[label], onSelect: () => notify('设计稿：打开' + label) }))} />
  return <aside className="side-rail">
    {top && <ModeIcons {...{ mode, setMode }} />}
    <ScrollArea className="rail-scroll">
      {swap && switcher}
      <div id="task-create">{swap && canvas
        ? <Button id="new" className="task-new" variant="ghost" onClick={() => notify('设计稿：新建项目')}><Icon name="plus" size={16} absoluteStrokeWidth={false} />新建项目</Button>
        : <Button id="new" className="task-new" variant="ghost" onClick={newChat}><Icon name="plus" size={16} absoluteStrokeWidth={false} />新对话<Keys keys={['⌘', 'N']} /></Button>}</div>
      <Rows key={scheme + (swap || top ? mode : '')} label="应用">
        {top && canvas ? <>{cloud}{more}</> : swap && canvas ? <>{cloud}<Row icon="apps" label="应用" onClick={() => notify('设计稿：打开应用')} /></>
          : <><Row icon="schedule" label="自动化任务" onClick={() => notify('设计稿：打开自动化任务')} />{more}</>}
      </Rows>
      <Group name="伙伴" actions={<Small icon="plus" label="新建伙伴" onClick={() => notify('设计稿：新建伙伴')} />}>
        {partners.map(item => <div key={item.id} className="partner-item">
          <Button variant="ghost" className="partner-row" aria-current={view.kind === 'partner' && view.id === item.id ? 'page' : undefined} onClick={() => go({ kind: 'partner', id: item.id })}>
            <span className="dshp-assistant-avatar"><img src={src(item.pic)} alt="" /></span>
            <span className="partner-label"><span><span>{item.name}</span><small>{item.time}</small></span><small>{item.text}</small></span>
          </Button></div>)}
      </Group>
      {!swap && !top && <div className="mock-switch">{switcher}</div>}
      <div key={mode} className="mock-list">
        {canvas ? <>{!swap && !top && <Rows label="Vora">{cloud}</Rows>}<CanvasProjects {...{ view, go }} /></> : <Tasks {...{ view, go }} />}
      </div>
    </ScrollArea>
    <div className="rail-bottom"><div className="mock-account"><img src={src(1)} alt="" /><b>Castle</b><small>castle@example.com</small></div></div>
  </aside>
}

function Board({ item, index }) {
  const pics = item.pics.length ? item.pics : null
  return <div className="mock-board">
    {!pics && <p>这张画布还是空的</p>}
    {pics && <><svg aria-hidden="true"><path d="M262 210 C330 210 330 150 398 150 M262 210 C330 210 330 390 398 390" /></svg>
      <article className="mock-node mock-prompt" style={{ left: 42, top: 130 }}><small>提示词</small>{item.canvases[index]}，午后自然光，胶片质感，人物看向画面外</article>
      {pics.slice(0, 2).map((pic, order) => <figure key={pic} className="mock-node" style={{ left: 398, top: 40 + order * 250 }}><img src={src(pic + index)} alt="" /></figure>)}
      {pics[2] !== undefined && <figure className="mock-node" style={{ left: 600, top: 120 }}><img src={src(pics[2] + index)} alt="" /></figure>}</>}
    <div className="mock-tools"><Small icon="plus" label="添加" /><Small icon="paint" label="生成" /><Small icon="assets" label="资产" /><Small icon="undo" label="撤销" /></div>
  </div>
}

function Chat({ context, close }) {
  const [text, setText] = useState('')
  return <section className="mock-chat">
    <header><span>新对话</span>{close && <Small icon="close" label="收起对话" onClick={close} />}</header>
    <div className="mock-chat-space" />
    {context && <div className="mock-context"><Glyph name="canvas" size={14} /><span>{context}</span></div>}
    <Composer value={text} onChange={setText} onSend={() => setText('')} sendDisabled={!text.trim()} placeholder={context ? '说说要在这张画布上做什么' : '说说要做什么'} />
  </section>
}

function Main({ view, go, chat, setChat }) {
  const notify = useToast()
  const [query, setQuery] = useState(''), [sort, setSort] = useState('updated')
  if (view.kind === 'canvas') {
    const item = projects.find(project => project.id === view.project)
    return <><div className="content-band mock-band"><h1>{item.name}</h1><i>/</i><span className="mock-crumb">{item.canvases[view.index]}</span>
      <div className="mock-band-end"><Small icon="panelRight" label={chat ? '收起对话' : '展开对话'} aria-pressed={chat} onClick={() => setChat(!chat)} /></div></div>
      <div className="mock-stage" data-chat={chat}><Board key={view.project + view.index} item={item} index={view.index} />{chat && <Chat context={item.name + ' / ' + item.canvases[view.index]} close={() => setChat(false)} />}</div></>
  }
  if (view.kind === 'all') {
    const shown = projects.filter(item => item.name.includes(query.trim()))
    if (sort === 'name') shown.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    return <><div className="content-band mock-band"><h1>全部项目</h1><div className="mock-band-end">
      <Input value={query} aria-label="搜索项目" placeholder="搜索项目" onChange={event => setQuery(event.target.value)} />
      <Select aria-label="排序" value={sort} onValueChange={setSort} options={[{ value: 'updated', label: '最近更新' }, { value: 'name', label: '名称' }]} /></div></div>
      <ScrollArea className="mock-stage"><ul className="mock-grid">
        {!query && <li><button type="button" className="mock-new" onClick={() => notify('设计稿：新建项目')}><Icon name="plus" size={20} />新建项目</button></li>}
        {shown.map(item => <li key={item.id}><button type="button" className="mock-card" onClick={() => go({ kind: 'canvas', project: item.id, index: 0 })}>
          <span className="mock-cover" data-count={item.pics.length}>{item.pics.map(pic => <img key={pic} src={src(pic)} alt="" />)}{!item.pics.length && '空画布'}</span>
          <b>{item.name}</b><small>{item.canvases.length} 张画布<time>{item.date}</time></small></button></li>)}
        {query && !shown.length && <li className="mock-none">没有找到「{query}」</li>}
      </ul></ScrollArea></>
  }
  if (view.kind === 'assets' || view.kind === 'featured') return <><div className="content-band mock-band"><h1>{view.kind === 'assets' ? '资产' : '精选'}</h1></div>
    <ScrollArea className="mock-stage"><div className="mock-wall">{images.list.map((_, index) => <img key={index} src={src(view.kind === 'assets' ? index : index * 3 + 1)} alt="" />)}</div></ScrollArea></>
  const name = view.kind === 'partner' ? partners.find(item => item.id === view.id).name : view.kind === 'task' ? title(view.id) : '新对话'
  return <><div className="content-band mock-band"><h1>{name}</h1></div><div className="mock-stage mock-talk"><Chat key={name} /></div></>
}

const first = { canvas: { kind: 'canvas', project: 'p1', index: 0 }, task: { kind: 'task', id: 't1' } }
function Mock() {
  const query = new URLSearchParams(location.search)
  const [scheme, setScheme] = useState(['A', 'B'].includes(query.get('scheme')) ? query.get('scheme') : 'C')
  const [collapsed, setCollapsed] = useState(false)
  const [theme, setTheme] = useState(query.get('theme') === 'light' ? 'light' : 'dark')
  const [mode, setModeState] = useState(query.get('mode') === 'task' ? 'task' : 'canvas')
  const [view, setView] = useState(query.get('view') ? { kind: query.get('view') } : first[mode])
  const [chat, setChat] = useState(query.has('chat'))
  const last = useRef({ ...first })
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  function go(next) { last.current[mode] = next; setView(next) }
  // A only changes the list below the switch; B and C sit above everything, so the page follows too.
  function setMode(next) { setModeState(next); if (scheme !== 'A') setView(last.current[next]) }
  function newChat() { if (view.kind === 'canvas') { setChat(true); return }
    if (scheme === 'C') setModeState('task')
    setView({ kind: 'new' })
  }
  return <UIProvider><div className="mock-page">
    <div className="mock-review">
      <Segmented label="方案" value={scheme} onValueChange={setScheme} options={[{ value: 'A', label: 'A 只切列表' }, { value: 'B', label: 'B 整体切换' }, { value: 'C', label: 'C 顶部图标' }]} />
      <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
    </div>
    <div className="mock-window"><div className="mock-lights" aria-hidden="true"><i /><i /><i /></div>
      <div className={'app-shell' + (collapsed ? ' is-collapsed' : '')} style={query.get('width') ? { '--nav-width': query.get('width') + 'px' } : undefined}>
        <div className="mock-collapse"><Small icon="panelLeft" label={collapsed ? '展开导航' : '折叠导航'} onClick={() => setCollapsed(!collapsed)} /></div>
        <Rail {...{ scheme, mode, setMode, view, go, newChat }} /><main className="mock-main"><Main {...{ view, go, chat, setChat }} /></main></div>
    </div>
  </div></UIProvider>
}
createRoot(document.getElementById('root')).render(<Mock />)
