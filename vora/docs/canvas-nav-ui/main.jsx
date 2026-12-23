/** Navigation mock for the canvas mode. Product components and tokens are imported; only layout and new parts are written here. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { HugeiconsIcon } from '@hugeicons/react'
import { CheckListIcon, FoldersIcon, FrameIcon, GridViewIcon, LaptopIcon, Layers01Icon, StackStarIcon } from '@hugeicons/core-free-icons'
import { Button, Composer, ContextMenu, Dialog, HelpTip, Input, Keys, Menu, ScrollArea, Segmented, Select, Textarea, Tooltip, UIProvider, useToast } from '../../packages/ui/index.jsx'
import { SettingGroup, SettingItem, SettingRow } from '../../packages/ui/settings.jsx'
import { attachMenuHighlight } from '../../packages/ui/menu-highlight.mjs'
import { Icon } from '../../packages/icons/index.jsx'
import { PartnerAvatar } from '../../packages/partners/ui/avatars.js'
import { AvatarStack, EffortSelect, EngineSelect, Identity, LinkChips, ModelSelect } from '../../apps/client/partners/parts.jsx'
import { ModelControls } from '../../packages/partners/ui/composer-tools.js'
import { CrewFace, CrewPicker } from '../../apps/client/partners/crew.jsx'
import '../../apps/client/shell.css'
import '../../apps/client/conversation/conversation.css'
import '../../apps/client/task.css'
import '../../apps/client/conversation/work.css'
import '../../apps/client/projects/projects.css'
import HomeStage from 'website:home'
import HomeBackdrop from 'website:backdrop'
import { useButtonGlow } from 'website:glow'
import { useTooltips } from 'website:tips'
import 'website:css'
import './mock.css'
import images from 'mock-images'
import taskAnswers from 'mock-tasks'
import { createWorkbenchApp } from 'vora-workbench:app'
import { useBand } from '../../apps/client/product/Band.jsx'
import 'vora-workbench:style'

// What the product's own model and approval controls read from the Host.
const route = { engine: 'codex', provider: 'openai', model: 'gpt-5.6-sol', reasoningEffort: 'medium' }
const catalog = { failures: [], fallback: null, sources: [{ id: 'openai', engine: 'codex', name: 'Codex', models: [{ id: 'gpt-5.6-sol', name: 'GPT-5.6 Sol' }, { id: 'gpt-5.6-mini', name: 'GPT-5.6 Mini' }] },
  { id: 'deepseek', engine: 'dsh', name: 'DeepSeek', models: [{ id: 'deepseek-v4', name: 'DeepSeek V4' }] }] }
const efforts = { defaultEffort: 'medium', efforts: [{ id: 'low', name: '低' }, { id: 'medium', name: '中' }, { id: 'high', name: '高' }] }
const permissions = current => ({ current, options: [{ id: 'ask', name: '请求批准', description: '工作区内可读写，越界的操作先问你' }, { id: 'auto', name: '帮我批准', description: '越界的操作交给自动审查，高风险的会被拒绝或再问你' }, { id: 'full', name: '完全访问', description: '可改任意文件、联网执行命令，不再询问' }] })
const answers = { 'partners/model': () => ({ catalog, picks: { favorites: [], recent: [] }, permissionModes: permissions('ask'), route, engine: route.engine, pending: false }),
  'partners/model/describe': () => efforts, 'partners/model/set': ({ chatId, ...next }) => ({ route: next, engine: next.engine, pending: false }),
  'partners/permission/set': ({ mode }) => ({ route, engine: route.engine, pending: false, permissionModes: permissions(mode) }) }
const call = async (operation, payload) => answers[operation]?.(payload) ?? {}

const extra = { tasks: CheckListIcon, canvas: FrameIcon, work: LaptopIcon, assets: FoldersIcon, grid: GridViewIcon, layers: Layers01Icon, featured: StackStarIcon }
function Glyph({ name, size = 16 }) {
  return extra[name] ? <HugeiconsIcon icon={extra[name]} size={size} strokeWidth={1.5} absoluteStrokeWidth color="currentColor" aria-hidden="true" />
    : <Icon name={name} size={size} />
}

const canvasProjects = [
  { id: 'p1', name: '夏季大片', at: '2026-12-23', date: '刚刚', pics: [0, 1, 2], canvases: ['主视觉', '服装搭配', '短视频分镜'] },
  { id: 'p2', name: '咖啡店 Vlog', at: '2026-12-23', date: '2 小时', pics: [3, 4, 5], running: 1, canvases: ['分镜', '成片'] },
  { id: 'p3', name: '未命名项目', at: '2026-12-22', date: '昨天', pics: [6], canvases: ['画布 1'] },
  { id: 'p6', name: '书店人像', at: '2026-12-18', date: '12/18', pics: [9, 2, 6], canvases: ['选角', '定妆', '全身照', '场景'] },
  { id: 'p7', name: '秋冬定妆', at: '2026-12-15', date: '12/15', pics: [5, 0], canvases: ['画布 1'] },
]
const works = [
  { id: 'w1', name: 'vora-agent', folder: '~/github/vora-agent', talks: [['t1', '导航改版方案'], ['t2', '修复视频流崩溃', 'a3']] },
  { id: 'w2', name: '小红书选题', folder: '~/Documents/选题', talks: [['t3', '整理十二月爆款标题', 'a2']] },
]
const talks = [['t4', '帮我写一封合作邮件'], ['t5', '对比三款剪辑软件'], ['t6', '周末去哪拍照']]
// `canvas` and `work` are the projects a partner is linked to; the first canvas project is where it works by default.
// `vora` is its Vora connector: without it a partner has no canvas tools.
const team = [
  { id: 'a1', kind: 'default', avatar: '', vora: true, name: 'Vora', time: '3 分钟', text: '主视觉的三张备选已经放到画布上了', canvas: [{ id: 'p1', at: null }], work: [] },
  { id: 'a2', kind: 'partner', avatar: 'gallery:braid', vora: true, name: '小满', time: '刚刚', text: '好，我在「主视觉」里补，排好了叫你确认', canvas: [{ id: 'p1', at: 0 }, { id: 'p2', at: null }], work: ['w2'] },
  { id: 'a3', kind: 'partner', avatar: 'gallery:earbuds', vora: false, name: '阿哲', time: '周一', text: '测试都过了，等你合并', canvas: [], work: ['w1'] },
]
const title = id => [...works.flatMap(item => item.talks), ...talks].find(item => item[0] === id)?.[1]
const src = pic => images.list[pic % images.list.length]
const RECENT = '最近打开的画布'

function Group({ name, actions, children }) {
  const [open, setOpen] = useState(true)
  return <section className="side-group">
    <Button className="side-group-toggle" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{name}<Icon name="chevronDown" size={12} absoluteStrokeWidth={false} /></Button>
    <div className="mock-group-actions">{actions}</div>
    <div hidden={!open}>{children}</div>
  </section>
}
const Small = ({ icon, label, ...props }) => <Button size="icon" variant="ghost" aria-label={label} {...props}><Glyph name={icon} size={14} /></Button>

function Row({ icon, label, current, onClick, menu, expanded }) {
  const notify = useToast()
  const button = <Button variant="ghost" className="nav-row" data-menu-row="" aria-current={current ? 'page' : undefined} aria-expanded={expanded} onClick={onClick}>
    {typeof icon === 'string' ? <Glyph name={icon} /> : icon}<span>{label}</span>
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

function CanvasProjects({ at, go, data }) {
  const [open, setOpen] = useState({ p1: true })
  // A project opened from the full view also opens here, so the current canvas is always in sight.
  useEffect(() => { if (at.project) setOpen(old => ({ ...old, [at.project]: true })) }, [at.project])
  const say = text => () => data.notify('设计稿：' + text)
  const menu = item => [{ label: '置顶项目', onSelect: say('置顶项目') }, { label: '复制项目名', onSelect: say('复制项目名') },
    { label: '项目设置', onSelect: () => data.dialog({ kind: 'project', id: item.id }) }, { label: '归档项目', onSelect: say('归档项目') },
    { separator: true }, { label: '删除项目', danger: true, onSelect: say('删除项目，并说明会删掉几张画布') }]
  return <Group name="项目" actions={<>
    <Small icon="grid" label="全部项目" aria-pressed={at.kind === 'all'} onClick={() => go({ kind: 'all' })} />
    <Small icon="plus" label="新建项目" disabled={data.failed} onClick={() => data.newProject()} /></>}>
    {data.failed && <p className="no-chats mock-failed">项目没有读到{!['canvas', 'all'].includes(at.kind) && <Button size="sm" onClick={data.retry}>重试</Button>}</p>}
    {!data.failed && !data.projects.length && <p className="no-chats">还没有项目</p>}
    {data.projects.map(item => {
      const expanded = open[item.id] ?? false
      return <div key={item.id} className="project-item">
        <div className="project-head">
          <ContextMenu items={menu(item)}>
            <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={expanded} onClick={() => setOpen({ ...open, [item.id]: !expanded })}>
              {item.pics.length ? <img className="mock-thumb" src={src(item.pics[0])} alt="" /> : <span className="mock-thumb mock-thumb-empty"><Glyph name="layers" size={14} /></span>}
              <span>{item.name}</span><AvatarStack partners={data.crewOf(item.id)} label="伙伴：" /><Icon name="chevronDown" size={12} className="project-chevron" />
            </Button>
          </ContextMenu>
          <div className="project-head-actions">
            <Menu align="end" items={menu(item)} trigger={<Button size="icon" variant="ghost" aria-label="项目操作"><Icon name="more" size={14} /></Button>} />
            <Small icon="plus" label="新建画布" onClick={() => data.newCanvas(item.id)} />
          </div>
        </div>
        {expanded && <div className="project-chats">{item.canvases.map((name, index) =>
          <Row key={index} icon="canvas" label={name} menu={itemMenu('画布')} current={at.kind === 'canvas' && at.project === item.id && at.index === index}
            onClick={() => go({ kind: 'canvas', project: item.id, index })} />)}</div>}
      </div>
    })}
  </Group>
}

function WorkProjects({ at, go, data }) {
  const [folded, setFolded] = useState({})
  const talk = ([id, name, by]) => <Row key={id} icon={by ? <CrewFace partner={data.partners.find(item => item.id === by)} /> : 'message'} label={name} menu={itemMenu('对话')}
    current={at.kind === 'talk' && at.id === id} onClick={() => go({ kind: 'talk', id })} />
  return <>
    <Group name="项目" actions={<Small icon="plus" label="新建项目" onClick={() => data.notify('设计稿：选择本地文件夹')} />}>
      {works.map(item => <div key={item.id} className="project-item">
        <div className="project-head">
          <Button variant="ghost" className="nav-row" data-menu-row="" aria-expanded={!folded[item.id]} onClick={() => setFolded({ ...folded, [item.id]: !folded[item.id] })}>
            <Glyph name="folder" /><span>{item.name}</span><AvatarStack partners={data.partners.filter(row => row.work.includes(item.id))} label="伙伴：" /><Icon name="chevronDown" size={12} className="project-chevron" />
          </Button>
          <div className="project-head-actions">
            <Menu align="end" items={itemMenu('项目')(data.notify)} trigger={<Button size="icon" variant="ghost" aria-label="项目操作"><Icon name="more" size={14} /></Button>} />
            <Small icon="plus" label="新对话" onClick={() => go({ kind: 'new' })} />
          </div>
        </div>
        {!folded[item.id] && <div className="project-chats">{item.talks.map(talk)}</div>}
      </div>)}
    </Group>
    <Group name="对话">{talks.map(talk)}</Group>
  </>
}

/** Icon switch in the window-button row. Names come from the tooltip and the accessible label. */
function ModeIcons({ mode, setMode }) {
  const face = (icon, label) => <Tooltip label={label} side="bottom"><span className="mock-face"><Glyph name={icon} /><b>{label}</b></span></Tooltip>
  return <Segmented className="mock-icons" label="模式" value={mode} onValueChange={setMode}
    options={[{ value: 'canvas', label: face('canvas', '画布') }, { value: 'work', label: face('work', '工作') }]} />
}

/** The canvas mode holds only pages the website has too; 任务 and the apps are in the work mode alone. */
function Rail({ mode, setMode, at, go, data }) {
  const canvas = mode === 'canvas'
  const apps = [['内容运营', 'link'], ['本地生成', 'sparkles'], ['技能地图', 'maps']]
  return <aside className="side-rail">
    <ModeIcons {...{ mode, setMode }} />
    <ScrollArea className="rail-scroll">
      <div id="task-create"><Button id="new" className="task-new" variant="ghost" onClick={() => canvas ? go({ kind: 'home', pick: data.lastProject }) : go({ kind: 'new' })}>
        <Glyph name="plus" />{canvas ? '新建画布' : '新对话'}<Keys keys={['⌘', 'N']} /></Button></div>
      <Rows key={mode} label={canvas ? '画布' : '工作'}>
        {canvas ? <>
          <Row icon="assets" label="资产" expanded={Boolean(data.assets)} onClick={() => data.setAssets(data.assets ? null : 'side')} />
          <Row icon="featured" label="精选" current={at.kind === 'featured'} onClick={() => go({ kind: 'featured' })} />
        </> : <>
          <Row icon="tasks" label="任务" current={at.kind === 'tasks'} onClick={() => go({ kind: 'tasks' })} />
          <Row icon="schedule" label="自动化任务" onClick={() => data.notify('设计稿：打开自动化任务')} />
          <Menu side="right" align="start" trigger={<Button variant="ghost" className="nav-row" data-menu-row=""><Glyph name="more" /><span>更多</span></Button>}
            items={apps.map(([label, icon]) => ({ label, icon, onSelect: () => data.notify('设计稿：打开' + label) }))} />
        </>}
      </Rows>
      <Group name="伙伴" actions={<Small icon="plus" label="新建伙伴" onClick={() => data.dialog({ kind: 'create' })} />}>
        {data.partners.map(item => <div key={item.id} className="partner-item">
          <Button variant="ghost" className="partner-row" aria-current={at.kind === 'partner' && at.id === item.id ? 'page' : undefined} onClick={() => go({ kind: 'partner', id: item.id })}>
            <PartnerAvatar partner={item} />
            <span className="partner-label"><span><span>{item.name}</span><small>{item.time}</small></span><small>{item.text}</small></span>
          </Button>
          <Small icon="settings" label="伙伴设置" onClick={() => data.dialog({ kind: 'partner', id: item.id })} /></div>)}
      </Group>
      <div key={mode + 'list'} className="mock-list">{canvas ? <CanvasProjects {...{ at, go, data }} /> : <WorkProjects {...{ at, go, data }} />}</div>
    </ScrollArea>
    <div className="rail-bottom"><div className="mock-account"><img src={src(1)} alt="" /><b>Castle</b><small>castle@example.com</small></div></div>
  </aside>
}

function Board({ item, index, data }) {
  const added = item.added?.[index] ?? []
  const drawn = item.pics.length > 0 && index < 4 && !item.blank?.includes(index)
  const drop = event => { event.preventDefault(); const box = event.currentTarget.getBoundingClientRect(), pic = event.dataTransfer.getData('mock/pic')
    if (pic) data.place(item.id, index, Number(pic), event.clientX - box.x - 84, event.clientY - box.y - 112) }
  return <div className="mock-board" onDragOver={event => event.preventDefault()} onDrop={drop}>
    {!drawn && !added.length && <p>这张画布还是空的</p>}
    {drawn && <><svg aria-hidden="true"><path d="M262 210 C330 210 330 150 398 150 M262 210 C330 210 330 390 398 390" /></svg>
      <article className="mock-node mock-prompt" style={{ left: 42, top: 130 }}><small>提示词</small>{item.canvases[index]}，午后自然光，胶片质感，人物看向画面外</article>
      {item.pics.slice(0, 2).map((pic, order) => <figure key={pic} className="mock-node" style={{ left: 398, top: 40 + order * 250 }}><img src={src(pic + index)} alt="" /></figure>)}
      {item.pics[2] !== undefined && <figure className="mock-node" style={{ left: 600, top: 120 }}><img src={src(item.pics[2] + index)} alt="" /></figure>}</>}
    {added.map((row, order) => <figure key={'a' + order} className="mock-node" style={{ left: row.x, top: row.y }}><img src={src(row.pic)} alt="" /></figure>)}
    <div className="mock-tools"><Small icon="plus" label="添加" /><Small icon="paint" label="生成" /><Small icon="assets" label="资产" aria-expanded={Boolean(data.assets)} onClick={() => data.setAssets(data.assets ? null : 'side')} /><Small icon="undo" label="撤销" /></div>
  </div>
}

const Face = ({ partner }) => partner ? <PartnerAvatar partner={partner} /> : <CrewFace partner={null} />
/** The composer every conversation has. `project` chats choose a model here; a partner's own chat does not. */
function Dock({ id, project, add, children, ...props }) {
  const notify = useToast()
  const [text, setText] = useState('')
  return <div className="mock-dock task-dock">{children}
    <Composer {...props} value={text} onChange={setText} onSend={() => { props.onSend?.(text.trim()); setText('') }} sendDisabled={!text.trim()}
      leading={<Menu side="top" trigger={<Button size="icon" variant="ghost" aria-label="添加"><Icon name="plus" size={18} /></Button>}
        items={add.map(([label, icon]) => ({ label, icon: <Glyph name={icon} />, onSelect: () => notify(icon === 'assets' ? '设计稿：打开主站同一个资产选择弹窗' : '设计稿：' + label) }))} />}>
      <ModelControls key={id} call={call} chatId={id} picker={project} permission onNotice={notify} onSwitchRegistered={() => {}} />
      <Button size="icon" variant="ghost" className="mock-mic" aria-label="语音输入"><Icon name="mic" size={18} /></Button>
    </Composer></div>
}
/** A switch that is off is no failure, so it is said in the neutral colour. */
const Notice = ({ children, onClick }) => <div className="mock-notice" role="status"><span>{children}</span><Button size="sm" onClick={onClick}>开启</Button></div>
const ATTACH = ['添加文件、图片或视频…', 'attachment']
const Reply = ({ partner, children }) => <div className="mock-reply"><Face partner={partner} /><div>{children}</div></div>
/** Leads to the canvas a partner speaks of. */
const Place = ({ project, index, go }) => <Tooltip label="打开画布"><Button size="sm" variant="ghost" className="mock-place" onClick={() => go({ kind: 'canvas', project: project.id, index }, 'canvas')}>
  <Glyph name="canvas" size={14} /><span>{project.name} / {project.canvases[index]}</span></Button></Tooltip>

/** The conversation beside a canvas. It belongs to that canvas; whoever takes it over goes on in the same one. */
function CanvasChat({ item, index, data, close }) {
  const who = data.crew(item.id), face = id => data.partners.find(row => row.id === id)
  const said = item.said?.[index]
  const [lines, setLines] = useState(said ? [['me', said], [who?.id ?? 'agent', '收到，我在「' + item.canvases[index] + '」里做。']] : index === 0 && item.id === 'p1' ? [['me', '看下这三张，光线太硬了'], ['a2', '好，我把提示词改成傍晚的侧光，三个生成节点已经排好，等你确认再生成。']] : [])
  const last = useRef(who?.id ?? null)
  // Whoever takes over, here or by leaving the project, is told in the conversation once anything was said.
  useEffect(() => {
    const now = who?.id ?? null, from = last.current
    if (now === from) return
    last.current = now
    const left = from && !data.crewOf(item.id).some(row => row.id === from)
    setLines(old => old.length ? [...(old.at(-1)[0] === 'swap' ? old.slice(0, -1) : old), ['swap', left ? face(from).name + ' 已离开项目，之后由 ' + (who?.name ?? 'Agent') + ' 回答' : '已交给 ' + (who?.name ?? 'Agent'), now]] : old)
  }, [who?.id])
  return <section className="mock-chat task-page" data-compact="true">
    <header><CrewPicker lang="zh" partners={data.partners} linked={data.crewOf(item.id)} current={who} onChoose={id => data.setCrew(item.id, id)} onCreate={() => data.dialog({ kind: 'create', project: item.id })} />
      <span className="mock-chat-tools"><Menu align="end" trigger={<Button size="icon" variant="ghost" aria-label="这张画布的对话"><Icon name="history" size={14} /></Button>}
        items={lines.length ? [{ label: '光线太硬', checked: true, onSelect: () => {} }, { separator: true }, { label: '新对话', icon: 'plus', onSelect: () => setLines([]) }] : [{ heading: '还没有对话' }]} />
        <Small icon="close" label="收起" onClick={close} /></span></header>
    <div className="mock-lines">{lines.map(([by, text, to], order) => by === 'swap' ? <div key={order} className="pc-switch"><div className="pc-divider"><span><Face partner={face(to)} />{text}</span></div></div>
      : by === 'me' ? <p key={order} className="mock-mine">{text}</p> : <Reply key={order} partner={face(by)}><p>{text}</p></Reply>)}</div>
    <Dock id={item.id + index + (who?.id ?? '')} project add={[ATTACH, ['从资产里选…', 'assets']]} placeholder={'让 ' + (who?.name ?? 'Agent') + ' 在「' + item.canvases[index] + '」里做什么'}
      disabled={who?.vora === false} onSend={text => setLines(old => [...old, ['me', text], [who?.id ?? 'agent', '收到，我在「' + item.canvases[index] + '」里做。']])}>
      {who?.vora === false && <Notice onClick={() => data.editPartner(who.id, { vora: true })}>{who.name} 的 Vora 连接器关着，改不了画布</Notice>}
    </Dock>
  </section>
}

/** A partner's own chat: the same in both modes. What it does on a canvas shows as its background task. */
function PartnerChat({ partner, go, data }) {
  const [busy, setBusy] = useState(partner.id === 'a2'), [lines, setLines] = useState([])
  const project = data.projects.find(item => item.id === 'p1')
  return <section className="mock-chat task-page">
    <div className="mock-lines">
      {partner.id === 'a2' && <><p className="mock-mine">主视觉再补三张傍晚的备选</p><Reply partner={partner}><p>好，我在「主视觉」里补，排好了叫你确认</p></Reply></>}
      {partner.id === 'a1' && <Reply partner={partner}><p>主视觉的三张备选已经放到画布上了</p>{project && <Place project={project} index={0} go={go} />}</Reply>}
      {partner.id === 'a3' && <Reply partner={partner}><p>{partner.text}</p></Reply>}
      {lines.map((text, order) => <p key={order} className="mock-mine">{text}</p>)}
      {!lines.length && partner.id[0] === 'b' && <p className="mock-swap">和 {partner.name} 说点什么吧</p>}
    </div>
    <Dock id={partner.id} project={false} add={[ATTACH, ['关联项目…', 'folder']]} placeholder={busy ? '继续聊天，不影响后台任务' : '给 ' + partner.name + ' 发消息'} onSend={text => setLines(old => [...old, text])}>
      {busy && <section className="pc-queue pc-tasks" aria-label="后台任务">
        <div className="pc-queue-head"><span className="pc-queue-title">后台任务</span><HelpTip label="后台任务">由工作模型在后台做，做完把结果发到对话里。期间可以继续聊天，也可以补充要求或让它停下。</HelpTip></div>
        <ol className="pc-queue-list"><li><div className="pc-queue-item" data-state="running"><button type="button" className="pc-task">
          <span className="pc-queue-text">主视觉再补三张傍晚的备选</span><span className="pc-task-now">正在编辑画布「夏季大片 / 主视觉」</span><span className="pc-elapsed">20 秒</span></button>
          <Button size="icon" variant="ghost" aria-label="停止任务" onClick={() => setBusy(false)}><Icon name="stop" size={14} /></Button></div></li></ol></section>}
    </Dock>
  </section>
}

function Talk() {
  return <section className="mock-chat task-page"><div className="mock-lines" /><Dock id="talk" project add={[ATTACH]} placeholder="说说要做什么" /></section>
}

/** Where a partner works on canvases when nobody names a place. It opens what it names. */
function Home({ partner, go, data }) {
  const [canvas] = partner.canvas, project = canvas && data.projects.find(item => item.id === canvas.id)
  return project ? <Tooltip label="默认画布，点击打开" side="bottom"><Button size="sm" variant="ghost" className="mock-place" onClick={() => go({ kind: 'canvas', project: project.id, index: canvas.at ?? 0 }, 'canvas')}>
    <Glyph name="canvas" size={14} /><span>{project.name}{canvas.at !== null && ' / ' + project.canvases[canvas.at]}</span></Button></Tooltip> : null
}

/** The product's own page on sample data. It only reads here; changes are answered as not drawn. */
const TaskPage = createWorkbenchApp({
  call: async (endpoint, payload = {}) => {
    const key = endpoint + JSON.stringify(payload)
    if (key in taskAnswers) return structuredClone(taskAnswers[key])
    throw Error('设计稿：这里不能改')
  },
  watchChanges: ({ refresh }) => { const stop = new AbortController(); void refresh(stop.signal, { initial: true }); return () => stop.abort() },
})
function Tasks() {
  const ref = useRef(null)
  useBand(ref)
  return <div ref={ref} className="vora-workbench-page mock-tasks"><TaskPage active /></div>
}

/** Where 新建画布 lands: the website's own home stage, filmstrip and backdrop. Only the composer is this app's. */
function CanvasHome({ view, go, data }) {
  const at = data.projects.some(row => row.id === view.pick) ? view.pick : 'new', item = data.projects.find(row => row.id === at), who = data.crew(at)
  globalThis.mockSite = {
    open: route => go(route.name === 'projects' ? { kind: 'all' } : { kind: 'canvas', project: route.id, index: 0 }),
    preview: id => { const row = data.projects.find(project => project.id === id.split(':')[0])
      return { files: [], nodes: row.pics.slice(0, 3).map(pic => ({ id: 'n' + pic, type: 'media', data: { title: '', asset: { id: pic, src: src(pic) }, width: 3, height: 4 } })), states: row.running ? { ['n' + row.pics[row.running]]: 'running' } : {} } },
  }
  const projects = useMemo(() => data.projects.map(row => ({ id: row.id, name: row.name, revision: 1, updated_at: row.at, canvas_ids: row.canvases.map((_, index) => row.id + ':' + index),
    cover: row.pics.map(pic => ({ id: pic, src: src(pic) })) })), [data.projects])
  return <><div className="content-band mock-band"><h1>新建画布</h1><div className="mock-band-end">
    <CrewPicker lang="zh" partners={data.partners} linked={data.crewOf(at)} current={who} onChoose={id => data.setCrew(at, id)} onCreate={() => data.dialog({ kind: 'create', project: item?.id })} /></div></div>
    <div className="mock-stage"><HomeBackdrop home /><div className="mock-home">
      <HomeStage projects={projects} session create={() => data.newProject()} initial={view.pick} onPick={id => { if (id !== view.pick) go({ kind: 'home', pick: id }) }}>
        <Dock id={'home' + at} project add={[ATTACH, ['从资产里选…', 'assets']]} disabled={who?.vora === false}
          placeholder={item ? '让 ' + (who?.name ?? 'Agent') + ' 在「' + item.name + '」里做一张新画布' : '让 ' + (who?.name ?? 'Agent') + ' 从一张新画布开始'}
          onSend={text => item ? data.newCanvas(item.id, text) : data.newProject(text)}>
          {who?.vora === false && <Notice onClick={() => data.editPartner(who.id, { vora: true })}>{who.name} 的 Vora 连接器关着，改不了画布</Notice>}
          {data.refs.length > 0 && <div className="pc-thumbs mock-refs">{data.refs.map(pic => <span key={pic} className="pc-thumb-slot"><img className="pc-thumb" src={src(pic)} alt="" />
            <Button size="icon" className="mock-unref" aria-label="移除" onClick={() => data.setRefs(data.refs.filter(row => row !== pic))}><Icon name="close" size={12} /></Button></span>)}</div>}
        </Dock>
      </HomeStage>
    </div></div></>
}

const files = ['傍晚侧光', '分镜 03', '海边全身', '花店门口', '花园长椅', '美术馆', '雨天街角', '街拍试光', '天台', '窗边'].map((name, pic) => ({ name, pic, kind: pic % 4 === 1 ? 'video' : 'image' }))
const folders = [['定妆', [0, 4, 9]], ['场景参考', [5, 6, 8, 2]], ['成片', [1]]]
const subjects = [['林夏', '角色', 7], ['旧书店', '场景', 1], ['秋季大衣', '道具', 6]]

/** The user's files beside whatever page is open. It pushes the page aside; 展开 gives it the whole width for sorting. */
function Assets({ view, data }) {
  const [tab, setTab] = useState('files'), [kind, setKind] = useState('all'), [query, setQuery] = useState(''), [folder, setFolder] = useState(null)
  const full = data.assets === 'full', here = view.kind === 'canvas' && data.projects.find(row => row.id === view.project)
  useEffect(() => { if (!here && tab === 'here') setTab('files') }, [here, tab])
  const use = full ? null : here ? ['添加到画布', pic => data.place(here.id, view.index, pic)] : view.kind === 'home' ? ['用作参考', pic => data.setRefs([...new Set([...data.refs, pic])])] : null
  const listed = tab === 'here' ? [...here ? here.pics : [], ...(here && here.added?.[view.index] || []).map(row => row.pic)] : folder ? folders.find(row => row[0] === folder)[1] : null
  const shown = files.filter(row => (!listed || listed.includes(row.pic)) && (kind === 'all' || row.kind === kind) && row.name.includes(query.trim()))
  const turn = next => { setTab(next); setFolder(null) }
  const wall = <ul className="mock-files">{shown.map(row => <li key={row.pic}>
    <button type="button" className="mock-file" draggable={Boolean(here)} onDragStart={event => event.dataTransfer.setData('mock/pic', String(row.pic))} onClick={() => data.notify('设计稿：放大查看')}>
      <img src={src(row.pic)} alt="" draggable={false} />{row.kind === 'video' && <i>0:08</i>}<span>{row.name}</span></button>
    {use && <Button size="icon" aria-label={use[0]} onClick={() => use[1](row.pic)}><Icon name="plus" size={16} /></Button>}</li>)}
    {!shown.length && <li className="mock-none">没有找到文件</li>}</ul>
  return <section className="mock-assets" aria-label="资产" inert={!data.assets} data-open={data.assets ?? undefined}><div className="mock-assets-in">
    <div className="content-band mock-band"><h1>资产</h1><div className="mock-band-end">
      <Small icon="expand" label={full ? '收起到侧栏' : '展开'} aria-pressed={full} onClick={() => data.setAssets(full ? 'side' : 'full')} /><Small icon="close" label="关闭" onClick={() => data.setAssets(null)} /></div></div>
    <div className="mock-stage mock-assets-body">
      <Segmented label="看哪些" value={tab} onValueChange={turn} options={[{ value: 'files', label: '全部文件' }, ...(here ? [{ value: 'here', label: '画布节点' }] : []), { value: 'subjects', label: '主体库' }, { value: 'folders', label: '文件夹' }]} />
      {tab !== 'subjects' && !(tab === 'folders' && !folder) && <div className="mock-find">{folder && <Small icon="chevronLeft" label="返回文件夹" onClick={() => setFolder(null)} />}
        <Input value={query} aria-label="搜索文件" placeholder={folder ? '在「' + folder + '」里搜索' : '搜索文件'} onChange={event => setQuery(event.target.value)} />
        <Select aria-label="类型" value={kind} onValueChange={setKind} options={[{ value: 'all', label: '全部类型' }, { value: 'image', label: '图片' }, { value: 'video', label: '视频' }]} /></div>}
      <ScrollArea className="mock-assets-list">{tab === 'subjects' ? <ul className="mock-files">{subjects.map(([name, type, pic]) => <li key={name}><button type="button" className="mock-file" onClick={() => data.notify('设计稿：打开主体')}>
        <img src={src(pic)} alt="" /><span>{name}<small>{type}</small></span></button></li>)}</ul>
        : tab === 'folders' && !folder ? <Rows label="文件夹">{folders.map(([name, all]) => <Button key={name} variant="ghost" className="nav-row" data-menu-row="" onClick={() => setFolder(name)}><Glyph name="folder" /><span>{name}</span><small className="mock-count">{all.length}</small></Button>)}</Rows> : wall}</ScrollArea>
    </div></div></section>
}

function Main({ view, go, chat, setChat, data }) {
  const [query, setQuery] = useState(''), [sort, setSort] = useState('updated')
  if (['home', 'canvas', 'all'].includes(view.kind) && data.failed) return <><div className="content-band mock-band"><h1>{view.kind === 'all' ? '全部项目' : '新建画布'}</h1></div>
    <div className="mock-stage mock-blank"><p>项目没有读到，检查网络后重试</p><Button onClick={data.retry}>重试</Button></div></>
  if (view.kind === 'home') return <CanvasHome {...{ view, go, data }} />
  if (view.kind === 'canvas') {
    const item = data.projects.find(project => project.id === view.project), who = data.crew(item.id)
    return <><div className="content-band mock-band"><h1>{item.name}</h1><i>/</i><span className="mock-crumb">{item.canvases[view.index]}</span>
      <div className="mock-band-end">{!chat && <Button size="sm" variant="ghost" className="mock-with" aria-label={'和' + (who?.name ?? ' Agent ') + '一起做'} onClick={() => setChat(true)}><CrewFace partner={who} /><span>{who?.name ?? 'Agent'}</span></Button>}</div></div>
      <div className="mock-stage" data-chat={chat}><Board key={view.project + view.index} item={item} index={view.index} data={data} />{chat && <CanvasChat key={view.project + view.index} {...{ item, index: view.index, data }} close={() => setChat(false)} />}</div></>
  }
  if (view.kind === 'all') {
    const shown = data.projects.filter(item => item.name.includes(query.trim()))
    if (sort === 'name') shown.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    return <><div className="content-band mock-band"><h1>全部项目</h1><div className="mock-band-end">
      <Input value={query} aria-label="搜索项目" placeholder="搜索项目" onChange={event => setQuery(event.target.value)} />
      <Select aria-label="排序" value={sort} onValueChange={setSort} options={[{ value: 'updated', label: '最近更新' }, { value: 'name', label: '名称' }]} /></div></div>
      <ScrollArea className="mock-stage"><ul className="mock-grid">
        {!query && <li><button type="button" className="mock-new" onClick={() => data.newProject()}><Icon name="plus" size={20} />新建项目</button></li>}
        {shown.map(item => <li key={item.id}><button type="button" className="mock-card" onClick={() => go({ kind: 'canvas', project: item.id, index: 0 })}>
          <span className="mock-cover" data-count={item.pics.length}>{item.pics.map(pic => <img key={pic} src={src(pic)} alt="" />)}{!item.pics.length && '空画布'}</span>
          <b>{item.name}</b><small>{item.canvases.length} 张画布<time>{item.date}</time></small></button></li>)}
        {query && !shown.length && <li className="mock-none">没有找到「{query}」</li>}
      </ul></ScrollArea></>
  }
  if (view.kind === 'featured') return <><div className="content-band mock-band"><h1>精选</h1></div>
    <ScrollArea className="mock-stage"><div className="mock-wall">{images.list.map((_, index) => <img key={index} src={src(index * 3 + 1)} alt="" />)}</div></ScrollArea></>
  const partner = view.kind === 'partner' && data.partners.find(item => item.id === view.id)
  return <><div className="content-band mock-band"><h1>{partner ? partner.name : view.kind === 'talk' ? title(view.id) : '新对话'}</h1>
    {partner && <div className="mock-band-end"><Home {...{ partner, go, data }} /><Small icon="settings" label="伙伴设置" onClick={() => data.dialog({ kind: 'partner', id: partner.id })} /></div>}</div>
    <div className="mock-stage mock-talk">{partner ? <PartnerChat key={partner.id} {...{ partner, go, data }} /> : <Talk key={view.kind + view.id} />}</div></>
}

const chips = { canvas: item => ({ id: item.id, label: item.name, icon: <Glyph name="canvas" size={14} /> }), work: item => ({ id: item.id, label: item.name, icon: <Glyph name="folder" size={14} /> }) }
const HOME = '没有指定画布时，伙伴默认在这里做。你点名别的项目，TA 也能去做。'

/** The product's form with its one project row split in two. */
function CreatePartner({ project, data, close }) {
  const [form, setForm] = useState({ name: '', about: '', avatar: 'gallery:commander', canvas: project ? [project] : [], work: [], route })
  const change = patch => setForm(old => ({ ...old, ...patch }))
  const field = (kind, label, all) => <SettingRow label={label}><LinkChips addLabel="关联项目" removeLabel="移除" items={form[kind].map(id => chips[kind](all.find(item => item.id === id)))}
    create={{ label: '新建项目…', icon: 'folderAdd', onSelect: () => data.notify('设计稿：新建项目') }}
    options={all.filter(item => !form[kind].includes(item.id)).map(chips[kind])} onAdd={id => change({ [kind]: [...form[kind], id] })} onRemove={id => change({ [kind]: form[kind].filter(item => item !== id) })} /></SettingRow>
  return <Dialog open className="partner-create" closeButton title="新建伙伴" onOpenChange={open => { if (!open) close() }}
    footer={<Button variant="primary" className="partner-submit" disabled={!form.name.trim()} onClick={() => { data.addPartner(form, project); close() }}>创建<Keys keys={['⌘', '↵']} /></Button>}>
    <div className="partner-form">
      <Identity partner={{ kind: 'partner', avatar: form.avatar }} name={form.name} autoFocus onAvatar={async avatar => change({ avatar })} onUpload={async () => {}} onName={name => change({ name })} />
      <Textarea aria-label="它是谁，负责做什么" placeholder="它是谁，负责做什么" value={form.about} onChange={event => change({ about: event.target.value })} />
      <div className="partner-choices">{field('canvas', '画布项目', data.projects)}{field('work', '工作项目', works)}
        <SettingRow label="能力"><Button variant="ghost" className="partner-value" onClick={() => data.notify('设计稿：能力页不变')}>4 个应用、6 项技能、2 个连接器<Icon name="chevronRight" size={14} /></Button></SettingRow>
        <SettingRow label="模型"><EngineSelect catalog={catalog} route={form.route} onChange={route => change({ route })} /><ModelSelect catalog={catalog} route={form.route} onChange={route => change({ route })} />
          <EffortSelect detail={efforts} route={form.route} onChange={route => change({ route })} /></SettingRow></div>
    </div>
  </Dialog>
}

const PAGES = [['资料', 'user'], ['环境', 'folder'], ['能力', 'puzzle'], ['模型', 'aiChip'], ['记忆', 'memory'], ['历史检索', 'history'], ['高级', 'sliders']]

function PartnerPlaces({ partner, data, close }) {
  const save = patch => data.editPartner(partner.id, patch)
  const add = (icon, items) => <Menu align="end" trigger={<Button><Icon name="plus" size={16} />关联项目</Button>}
    items={[...items.map(item => ({ ...item, icon: <Glyph name={icon} /> })), ...(items.length ? [{ separator: true }] : []), { label: '新建项目…', icon: 'folderAdd', onSelect: () => data.notify('设计稿：新建项目') }]} />
  const canvases = data.projects.filter(item => !partner.canvas.some(row => row.id === item.id)), folders = works.filter(item => !partner.work.includes(item.id))
  return <Dialog open className="preferences partner-settings" title="伙伴设置" onOpenChange={open => { if (!open) close() }}>
    <div className="preferences-body">
      <nav aria-label="伙伴设置">{PAGES.map(([label, icon]) => <Button key={label} variant="ghost" aria-pressed={label === '环境'} autoFocus={label === '环境'} onClick={() => label === '环境' || data.notify('设计稿只画了「环境」，其他页不变')}><Icon name={icon} size={16} /><span>{label}</span></Button>)}</nav>
      <ScrollArea className="pref-content"><div className="partner-page" data-page="environment">
        <SettingGroup title="画布项目" help={HOME} action={add('canvas', canvases.map(item => ({ label: item.name, onSelect: () => save({ canvas: [...partner.canvas, { id: item.id, at: null }] }) })))}>
          {!partner.vora && <Notice onClick={() => save({ vora: true })}>Vora 连接器关着，改不了画布</Notice>}
          {partner.canvas.map((row, order) => { const item = data.projects.find(project => project.id === row.id), rest = partner.canvas.filter(other => other !== row)
            return item && <SettingItem key={row.id} mark={<Glyph name="canvas" />} name={<>{item.name}{order === 0 && partner.canvas.length > 1 && <i className="setting-badge">默认</i>}</>} sub={row.at === null ? RECENT : item.canvases[row.at]}
              action={{ label: '移除', run: () => save({ canvas: rest }) }}>
              <SettingRow label="默认画布"><Select aria-label="默认画布" value={String(row.at ?? 'recent')} onValueChange={value => save({ canvas: partner.canvas.map(old => old === row ? { ...row, at: value === 'recent' ? null : Number(value) } : old) })}
                options={[{ value: 'recent', label: RECENT }, ...item.canvases.map((name, index) => ({ value: String(index), label: name }))]} /></SettingRow>
              {order > 0 && <SettingRow label="默认项目"><Button onClick={() => save({ canvas: [row, ...rest] })}>设为默认</Button></SettingRow>}
            </SettingItem> })}
          {!partner.canvas.length && <p className="setting-empty">还没有关联项目</p>}
        </SettingGroup>
        <SettingGroup title="工作项目" hint="可以读写项目里的所有文件夹" action={add('folder', folders.map(item => ({ label: item.name, onSelect: () => save({ work: [...partner.work, item.id] }) })))}>
          {partner.work.map(id => { const item = works.find(work => work.id === id)
            return <SettingItem key={id} mark={<Glyph name="folder" />} name={item.name} sub={item.folder.split('/').at(-1)} action={{ label: '移除', run: () => save({ work: partner.work.filter(row => row !== id) }) }}>
              <div className="partner-path"><span>{item.folder}</span></div></SettingItem> })}
          {!partner.work.length && <p className="setting-empty">还没有关联项目</p>}
        </SettingGroup>
      </div></ScrollArea>
    </div>
  </Dialog>
}

/** As the product's project dialog: nothing changes until it is saved. */
function ProjectSettings({ project, data, close }) {
  const before = data.crewOf(project.id), chip = row => ({ id: row.id, label: row.name, icon: <PartnerAvatar partner={row} /> })
  const [name, setName] = useState(project.name), [ids, setIds] = useState(before.map(row => row.id))
  const working = data.crew(project.id), back = working && !ids.includes(working.id)
  function save() {
    data.rename(project.id, name.trim())
    before.filter(row => !ids.includes(row.id)).forEach(row => data.unlink(row.id, project.id))
    ids.forEach(id => data.link(id, project.id))
    close()
  }
  return <Dialog open className="project-dialog" title="项目设置" onOpenChange={open => { if (!open) close() }}
    footer={<><Button onClick={close}>取消</Button><Button variant="primary" disabled={!name.trim()} onClick={save}>保存</Button></>}>
    <div className="project-dialog-body">
      <label className="project-field"><span>项目名称</span><Input autoFocus value={name} maxLength={80} aria-label="项目名称" onChange={event => setName(event.target.value)} /></label>
      <div className="project-field"><span className="project-field-name">伙伴<HelpTip label="伙伴的说明">关联的伙伴默认在这个项目里做画布上的事。打开画布后在右侧对话里选择 TA。</HelpTip></span>
        <LinkChips addLabel="添加伙伴" removeLabel="移除" items={data.partners.filter(row => ids.includes(row.id)).map(chip)} options={data.partners.filter(row => !ids.includes(row.id)).map(chip)}
          onAdd={id => setIds([...ids, id])} onRemove={id => setIds(ids.filter(row => row !== id))} />
        {back && <p className="project-dialog-hint" role="status">{working.name} 在画布里的对话会改由 {data.partners.find(row => ids.includes(row.id))?.name ?? 'Agent'} 接着做。</p>}</div>
    </div>
  </Dialog>
}

const first = { canvas: { kind: 'home', pick: 'p1' }, work: { kind: 'talk', id: 't1' } }
const narrow = matchMedia('(width < 920px)')
function Mock() {
  useButtonGlow()
  useTooltips()
  const query = new URLSearchParams(location.search)
  const [collapsed, setCollapsed] = useState(false)
  const [system, setSystem] = useState(query.get('system') === 'windows' ? 'windows' : 'mac')
  const [state, setState] = useState(query.get('state') ?? 'normal')
  const [theme, setTheme] = useState(query.get('theme') === 'light' ? 'light' : 'dark')
  const [mode, setModeState] = useState(query.get('mode') === 'work' ? 'work' : 'canvas')
  const [view, setView] = useState(mode === 'work' && query.has('tasks') ? { kind: 'tasks' } : query.has('chat') || query.has('canvas') ? { kind: 'canvas', project: 'p1', index: 0 } : first[mode])
  const [chat, setChat] = useState(query.has('chat'))
  const [projects, setProjects] = useState(canvasProjects)
  const [assets, setAssets] = useState(query.has('assets') ? 'side' : null), [refs, setRefs] = useState([])
  const [partners, setPartners] = useState(team)
  const [chosen, setChosen] = useState({ p1: 'a2' })
  const [dialog, setDialog] = useState(null)
  const last = useRef({ ...first })
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-mac-desktop', system === 'mac')
    document.documentElement.toggleAttribute('data-windows-titlebar', system === 'windows')
  }, [system])
  const small = useSyncExternalStore(change => { narrow.addEventListener('change', change); return () => narrow.removeEventListener('change', change) }, () => narrow.matches)
  // A partner's page belongs to neither mode, so returning to a mode shows the mode's own last page.
  function go(next, to = mode) { if (next.kind !== 'partner') last.current[to] = next; setModeState(to); setView(next); setAssets(old => old && 'side') }
  function setMode(next) { setModeState(next); setView(last.current[next]) }
  const lastProject = last.current.canvas.project ?? 'p1'
  const crewOf = id => partners.filter(row => row.canvas.some(item => item.id === id))
  const editPartner = (id, patch) => setPartners(old => old.map(row => row.id === id ? { ...row, ...patch } : row))
  const link = (id, project) => setPartners(old => old.map(row => row.id === id && !row.canvas.some(item => item.id === project) ? { ...row, canvas: [...row.canvas, { id: project, at: null }] } : row))
  const project = useRef('p1')
  if (view.project) project.current = view.project
  const notify = useToast()
  function review(next) { setState(next); setProjects(next === 'normal' ? canvasProjects : []); setPartners(team); setMode('canvas'); setView(last.current.canvas = { kind: 'home', pick: next === 'normal' ? 'p1' : 'new' }) }
  // Beside both, a canvas under 420px is no use: whichever of the two was opened last stays.
  const area = useRef(null), tight = () => area.current.clientWidth < 400 + 340 + 420
  const showAssets = next => { setAssets(next); if (next === 'side' && view.kind === 'canvas' && tight()) setChat(false) }
  const showChat = next => { setChat(next); if (next && tight()) setAssets(null) }
  const data = { notify, assets, setAssets: showAssets, refs, setRefs, projects, partners, failed: state === 'failed', retry: () => review('normal'), dialog: setDialog, crewOf, editPartner, link, lastProject: view.project ?? project.current ?? lastProject,
    unlink: (id, from) => { editPartner(id, { canvas: partners.find(row => row.id === id).canvas.filter(item => item.id !== from) }); if (chosen[from] === id) setChosen(old => ({ ...old, [from]: undefined })) },
    // Who does the work here: whoever was chosen last, else the first partner of the project, else the plain Agent.
    crew: id => chosen[id] === null ? null : partners.find(row => row.id === chosen[id]) ?? crewOf(id)[0] ?? null,
    setCrew: (at, id) => { if (id && at !== 'new') link(id, at); setChosen(old => ({ ...old, [at]: id })) },
    rename: (id, name) => setProjects(old => old.map(row => row.id === id ? { ...row, name } : row)),
    // Asked for in words, a canvas opens with that conversation beside it and is named after it.
    newCanvas: (id, said) => { const item = projects.find(row => row.id === id), index = item.canvases.length
      setProjects(old => old.map(row => row.id === id ? { ...row, canvases: [...row.canvases, said?.slice(0, 10) ?? '画布 ' + (index + 1)], blank: [...(row.blank ?? []), index], said: { ...row.said, [index]: said } } : row))
      setRefs([]); go({ kind: 'canvas', project: id, index }, 'canvas'); if (said) showChat(true) },
    newProject: said => { const id = 'n' + projects.length, by = chosen.new
      setState('normal'); setProjects(old => [{ id, name: '未命名项目', at: '2026-12-23', date: '刚刚', pics: [], canvases: [said?.slice(0, 10) ?? '画布 1'], said: { 0: said } }, ...old])
      if (by) link(by, id); setChosen(old => ({ ...old, [id]: by, new: undefined }))
      setRefs([]); go({ kind: 'canvas', project: id, index: 0 }, 'canvas'); if (said) showChat(true) },
    place: (id, index, pic, x, y) => setProjects(old => old.map(row => { if (row.id !== id) return row
      const had = row.added?.[index] ?? [], order = had.length
      return { ...row, added: { ...row.added, [index]: [...had, { pic, x: x ?? 60 + order * 40, y: y ?? 300 + order * 30 }] } } })),
    addPartner: (form, at) => { const id = 'b' + partners.length
      setPartners(old => [...old, { id, kind: 'partner', avatar: form.avatar, name: form.name.trim(), time: '刚刚', text: '还没有对话', vora: true, canvas: form.canvas.map(item => ({ id: item, at: null })), work: form.work }])
      if (at && form.canvas.includes(at)) setChosen(old => ({ ...old, [at]: id })); else go({ kind: 'partner', id }) } }
  const close = () => setDialog(null)
  useEffect(() => {
    const key = event => { if ((event.metaKey || event.ctrlKey) && event.key === 'n' && !dialog) { event.preventDefault(); document.getElementById('new')?.click() }
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role=dialog],[role=menu],[role=listbox]')) setAssets(null) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [dialog])
  useEffect(() => { if (state !== 'normal') setProjects([]) }, [])
  const folded = collapsed || small
  return <div className="mock-page">
    <div className="mock-review">
      <Segmented label="情况" value={state} onValueChange={review} options={[{ value: 'normal', label: '平时' }, { value: 'empty', label: '第一次用' }, { value: 'failed', label: '没读到' }]} />
      <Segmented label="系统" value={system} onValueChange={setSystem} options={[{ value: 'mac', label: 'macOS' }, { value: 'windows', label: 'Windows' }]} />
      <Segmented label="主题" value={theme} onValueChange={setTheme} options={[{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }]} />
    </div>
    <div className="mock-window">{system === 'mac' ? <div className="mock-lights" aria-hidden="true"><i /><i /><i /></div> : <div className="mock-caption" aria-hidden="true"><i /><i /><i /></div>}
      <div className={'app-shell' + (folded ? ' is-collapsed' : '')} style={query.get('width') ? { '--nav-width': query.get('width') + 'px' } : undefined}>
        <div className="mock-collapse"><Small icon="panelLeft" label={folded ? '展开导航' : '折叠导航'} onClick={() => setCollapsed(!collapsed)} /></div>
        <Rail {...{ mode, setMode, at: view, go, data }} /><div ref={area} className="mock-area" data-assets={mode === 'canvas' && assets || undefined}>{mode === 'canvas' && <Assets view={view} data={data} />}<main className="mock-main" inert={mode === 'canvas' && assets === 'full'}>{view.kind === 'tasks' ? <Tasks /> : <Main {...{ view, go, chat, setChat: showChat, data }} />}</main></div></div>
    </div>
    {dialog?.kind === 'create' && <CreatePartner project={dialog.project} {...{ data, close }} />}
    {dialog?.kind === 'partner' && <PartnerPlaces partner={partners.find(row => row.id === dialog.id)} {...{ data, close }} />}
    {dialog?.kind === 'project' && <ProjectSettings project={projects.find(row => row.id === dialog.id)} {...{ data, close }} />}
  </div>
}
createRoot(document.getElementById('root')).render(<UIProvider><Mock /></UIProvider>)
